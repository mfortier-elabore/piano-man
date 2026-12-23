// Accès au piano par Web MIDI, dans les deux sens.

const FANTOMES = /through|thru|announce/i;

/** Sons du Casio PX-160 : [nom, programme, banque]. Source : liste des sons du guide de l'utilisateur. */
export const INSTRUMENTS = [
  ['Piano', 0, 0], ['Piano doux', 0, 3], ['Cordes', 49, 0], ['Cordes 2', 48, 0], ['Vibraphone', 11, 0], ['Clavecin', 6, 0],
  ['Orgue d’église', 19, 0], ['Orgue jazz', 17, 0], ['Orgue électrique', 16, 0], ['Piano électrique', 4, 0], ['Piano électrique FM', 5, 0],
];

/** Chaque voie a son canal, donc son instrument et ses notes. */
export const VOIES = { accompagnement: 0, mains: 1, piste: (i) => 2 + i };
const CANAUX = [11, 12, 13, 14, 15, 16, 9, 8]; // le 10 sert souvent aux percussions, les 1 à 3 au clavier

export class PianoMidi extends EventTarget {
  constructor() {
    super();
    this.acces = null;
    this.erreur = null;
    this.canal = 11; // canal de l'accompagnement (1 à 16)
    this.instruments = []; // instrument de chaque voie, 0 par défaut
    this.pretes = new Set(); // voies déjà préparées sur la sortie courante
    this.derniereNote = new Map();
  }

  get disponible() { return typeof navigator.requestMIDIAccess === 'function'; }

  async ouvrir() {
    if (this.acces) return true;
    if (!this.disponible) { this.erreur = 'indisponible'; this.prevenir(); return false; }
    try {
      this.acces = await navigator.requestMIDIAccess({ sysex: false });
      this.erreur = null;
    } catch {
      this.erreur = 'refuse';
      this.prevenir();
      return false;
    }
    this.acces.onstatechange = () => { this.brancher(); this.prevenir(); };
    this.brancher();
    this.prevenir();
    return true;
  }

  brancher() {
    const presents = (ports) => [...ports.values()].filter((p) => p.state === 'connected' && !FANTOMES.test(p.name ?? ''));
    this.entrees = presents(this.acces.inputs);
    const sorties = presents(this.acces.outputs);
    for (const e of this.entrees) e.onmidimessage = (m) => this.recevoir(m);
    const sortie = sorties.find((s) => s.name === this.entrees[0]?.name) ?? sorties[0] ?? null;
    if (sortie?.id !== this.sortie?.id) {
      this.sortie = sortie;
      this.preparer();
    }
  }

  get branche() { return !!this.entrees?.length; }
  get nom() { return this.entrees?.[0]?.name ?? ''; }

  prevenir() { this.dispatchEvent(new Event('etat')); }

  canalDe(voie) { return voie ? CANAUX.filter((c) => c !== this.canal)[voie - 1] : this.canal; }

  /** À la connexion ou au changement de canal : chaque voie sera préparée de nouveau. */
  preparer() {
    if (!this.sortie) return; // les voies connues servent encore au retour du câble
    this.toutCouper(); // câble débranché pendant que l'application jouait : rien ne doit rester tenu
    this.pretes.clear();
    this.preparerVoie(0);
  }

  /** Volume plein et choix de l'instrument. */
  preparerVoie(voie) {
    if (!this.sortie) return;
    const [, programme, banque] = INSTRUMENTS[this.instruments[voie] ?? 0] ?? INSTRUMENTS[0];
    this.pretes.add(voie);
    this.message(voie, [0xb0, 7, 100]);
    this.message(voie, [0xb0, 0, banque]);
    this.message(voie, [0xc0, programme]);
  }

  choisirInstrument(voie, instrument) {
    this.instruments[voie] = instrument;
    this.preparerVoie(voie);
  }

  recevoir({ data, timeStamp }) {
    if (!data || data.length < 3) return;
    const genre = data[0] & 0xf0;
    const pedale = genre === 0xb0 && data[1] === 64;
    if (genre !== 0x90 && genre !== 0x80 && !pedale) return;
    // Certains pianos renvoient ce qu'ils reçoivent : on n'écoute pas les canaux où l'application joue.
    if ((data[0] & 15) === this.canal - 1 || [...this.pretes].some((v) => this.canalDe(v) - 1 === (data[0] & 15))) return;
    if (pedale) {
      this.dispatchEvent(new CustomEvent('pedale', { detail: { valeur: data[2], quand: timeStamp || performance.now() } }));
      return;
    }
    const midi = data[1];
    const on = genre === 0x90 && data[2] > 0;
    const quand = timeStamp || performance.now();
    if (on) {
      // Deux sonorités superposées envoient la même touche sur deux canaux.
      const d = this.derniereNote.get(midi);
      if (d && d.canal !== (data[0] & 15) && quand - d.quand < 30) return;
      this.derniereNote.set(midi, { quand, canal: data[0] & 15 });
    }
    this.dispatchEvent(new CustomEvent('note', { detail: { on, midi, velocite: data[2], quand } }));
  }

  message(voie, [statut, ...donnees], quand) {
    if (!this.sortie) return false;
    try { this.sortie.send([statut | (this.canalDe(voie) - 1), ...donnees], quand); return true; } catch { return false; }
  }
  /** quand : heure d'envoi (performance.now), pour un rythme plus régulier que l'écran. */
  jouer(on, midi, velocite = 64, voie = 0, quand = undefined) {
    if (!this.pretes.has(voie)) this.preparerVoie(voie);
    return this.message(voie, [on ? 0x90 : 0x80, midi, on ? Math.max(1, Math.min(127, Math.round(velocite))) : 0], quand);
  }
  /** Pédale de la partie jouée par l'application : 0 relâchée, 127 au fond. */
  pedaler(valeur, voie = 0, quand = undefined) {
    if (!this.pretes.has(voie)) this.preparerVoie(voie);
    return this.message(voie, [0xb0, 64, valeur], quand);
  }
  toutCouper() {
    for (const voie of this.pretes) { this.message(voie, [0xb0, 64, 0]); this.message(voie, [0xb0, 123, 0]); this.message(voie, [0xb0, 120, 0]); }
  }
}

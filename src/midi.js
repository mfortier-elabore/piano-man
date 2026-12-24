// Accès au piano par Web MIDI, dans les deux sens.

const FANTOMES = /through|thru|announce/i;
const SYNTHESE_LOGICIELLE = /wavetable/i; // sortie de Windows : trop lente, le son de l'application est meilleur
const CONTROLEURS = /keystation|oxygen|axiom|launchkey|mpk|minilab|keylab|keystep|nanokey|microkey|impulse|m-audio/i;
const PETIT_MAX = 49;

/** Ce qu'on sait d'un clavier d'après son nom. touches : null pour un piano complet. */
export function decrireClavier(nom = '') {
  const muet = CONTROLEURS.test(nom);
  const n = Number(/(?:^|\D)(25|32|37|49)(?!\d)/.exec(nom)?.[1] ?? (/mpk mini/i.test(nom) ? 25 : 0));
  return { muet, touches: muet && n && n <= PETIT_MAX ? n : null };
}

/** Touche de gauche à viser pour couvrir le plus de notes possible, sans changer le nom des touches (octaves entières). */
export function placerFenetre(notes, touches, gauche = 48) {
  if (!notes.length) return null;
  const dedans = (bas) => notes.filter((m) => m >= bas && m < bas + touches).length;
  const bases = [];
  for (let b = 24 + (gauche % 12); b + touches <= 109; b += 12) bases.push(b);
  const mieux = Math.max(...bases.map(dedans));
  const milieu = (Math.min(...notes) + Math.max(...notes) - touches) / 2;
  const bas = bases.filter((b) => dedans(b) === mieux).reduce((a, b) => (Math.abs(b - milieu) < Math.abs(a - milieu) ? b : a));
  return { bas, haut: bas + touches - 1, complet: mieux === notes.length };
}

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
    this.sons = {}; // choix de l'utilisateur, par nom de clavier : true si l'application joue ses touches
    this.gauches = {}; // petit clavier : numéro envoyé par la touche tout à gauche, selon le nom
    this.vise = null; // numéro que cette touche doit prendre pour l'air en cours
    this.traduites = new Map(); // touche enfoncée → numéro donné, pour relâcher la même
    this.occupes = new Set();
  }

  get disponible() { return typeof navigator.requestMIDIAccess === 'function'; }

  async ouvrir() {
    if (this.branche) return true;
    if (this.acces) this.acces.onstatechange = null; // rien trouvé la dernière fois : on refait la recherche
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
    for (const e of this.entrees) {
      e.onmidimessage = (m) => { this.occupes.delete(e.id); this.recevoir(m, e); };
      // Sous Windows, un autre logiciel de musique peut garder le clavier pour lui.
      if (e.connection !== 'open') e.open?.().then(() => this.occupes.delete(e.id), () => { this.occupes.add(e.id); this.prevenir(); });
    }
    // Un clavier sans son peut quand même annoncer une sortie : y jouer ne ferait rien entendre.
    const sonores = sorties.filter((s) => !SYNTHESE_LOGICIELLE.test(s.name ?? '') && !decrireClavier(s.name ?? '').muet);
    // Dès que l'application joue les touches d'un clavier, elle joue tout le reste : l'étudiant n'écoute qu'à un endroit.
    const parAppli = this.entrees.some((e) => this.sons[e.name ?? ''] ?? decrireClavier(e.name ?? '').muet);
    this.sortiePossible = sonores.length > 0;
    const sortie = parAppli ? null : sonores.find((s) => this.entrees.some((e) => e.name === s.name)) ?? sonores[0] ?? null;
    if (sortie?.id !== this.sortie?.id) {
      this.toutCouper(); // rien ne doit rester tenu sur la sortie qu'on quitte
      this.sortie = sortie;
      this.preparer();
    }
  }

  get branche() { return !!this.entrees?.length; }
  get nom() { return (this.entrees ?? []).map((e) => e.name || 'Clavier MIDI').join(', '); }
  get occupe() { return this.branche && this.entrees.every((e) => this.occupes.has(e.id)); }

  decrire(entree) {
    const nom = entree?.name ?? '';
    const d = decrireClavier(nom);
    return { ...d, muet: this.sons[nom] ?? (d.muet || !this.sortiePossible) };
  }
  /** Claviers branchés : { nom, son }, son vrai si l'application fait entendre leurs touches. */
  get claviers() { return (this.entrees ?? []).map((e) => ({ nom: e.name ?? '', son: this.decrire(e).muet })); }
  choisirSon(nom, oui) { this.sons[nom] = oui; if (this.acces) { this.brancher(); this.prevenir(); } }
  /** Le petit clavier branché, s'il est seul : { nom, touches, gauche }, sinon null. */
  get petit() {
    const claviers = (this.entrees ?? []).map((e) => ({ nom: e.name ?? '', touches: this.decrire(e).touches }));
    if (!claviers.length || claviers.some((c) => !c.touches)) return null;
    return { ...claviers[0], gauche: this.gauches[claviers[0].nom] };
  }
  /** Place un petit clavier sur les notes à jouer. Rend la partie couverte, ou null si le clavier est complet. */
  viser(notes) {
    const { petit } = this;
    const zone = petit && placerFenetre(notes, petit.touches, petit.gauche);
    this.vise = zone?.bas ?? null;
    return zone ?? null;
  }
  traduire(midi, nom, touches) {
    let gauche = this.gauches[nom] ?? 48;
    // Les boutons d'octave ont servi : la note sort de la place connue.
    while (midi < gauche) gauche -= 12;
    while (midi >= gauche + touches) gauche += 12;
    if (this.gauches[nom] !== undefined) this.gauches[nom] = gauche;
    return this.vise === null ? midi : midi - gauche + this.vise;
  }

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

  recevoir({ data, timeStamp }, entree = this.entrees?.[0]) {
    if (!data || data.length < 3) return;
    const genre = data[0] & 0xf0;
    const pedale = genre === 0xb0 && data[1] === 64;
    if (genre !== 0x90 && genre !== 0x80 && !pedale) return;
    // Certains pianos renvoient ce qu'ils reçoivent : on n'écoute pas les canaux où l'application joue.
    const { muet, touches } = this.decrire(entree);
    if (!muet && ((data[0] & 15) === this.canal - 1 || [...this.pretes].some((v) => this.canalDe(v) - 1 === (data[0] & 15)))) return;
    if (pedale) {
      this.dispatchEvent(new CustomEvent('pedale', { detail: { muet, valeur: data[2], quand: timeStamp || performance.now() } }));
      return;
    }
    const brut = data[1];
    const on = genre === 0x90 && data[2] > 0;
    const quand = timeStamp || performance.now();
    const cle = `${entree?.id}:${brut}`;
    const midi = !on && this.traduites.has(cle) ? this.traduites.get(cle) : touches ? this.traduire(brut, entree?.name ?? '', touches) : brut;
    if (on) this.traduites.set(cle, midi); else this.traduites.delete(cle);
    if (on) {
      // Deux sonorités superposées envoient la même touche sur deux canaux.
      const d = this.derniereNote.get(midi);
      if (d && d.canal !== (data[0] & 15) && quand - d.quand < 30) return;
      this.derniereNote.set(midi, { quand, canal: data[0] & 15 });
    }
    this.dispatchEvent(new CustomEvent('note', { detail: { on, midi, brut, muet, velocite: data[2], quand, nom: entree?.name ?? '' } }));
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

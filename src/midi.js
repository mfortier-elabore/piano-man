// Accès au piano par Web MIDI, dans les deux sens.

const FANTOMES = /through|thru|announce/i;

export class PianoMidi extends EventTarget {
  constructor() {
    super();
    this.acces = null;
    this.erreur = null;
    this.canal = 11; // canal de l'accompagnement (1 à 16)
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

  /** Volume plein et première sonorité (piano) sur le canal d'accompagnement. */
  preparer() {
    this.message(0xb0, 7, 100);
    this.message(0xb0, 0, 0);
    this.message(0xc0, 0);
  }

  recevoir({ data, timeStamp }) {
    if (!data || data.length < 3) return;
    const genre = data[0] & 0xf0;
    if (genre !== 0x90 && genre !== 0x80) return;
    // Certains pianos renvoient ce qu'ils reçoivent : on n'écoute pas le canal d'accompagnement.
    if ((data[0] & 15) === this.canal - 1) return;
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

  message(statut, ...donnees) {
    if (!this.sortie) return false;
    try { this.sortie.send([statut | (this.canal - 1), ...donnees]); return true; } catch { return false; }
  }
  jouer(on, midi, velocite = 64) {
    return this.message(on ? 0x90 : 0x80, midi, on ? Math.max(1, Math.min(127, Math.round(velocite))) : 0);
  }
  toutCouper() { this.message(0xb0, 123, 0); this.message(0xb0, 120, 0); }
}

// Son de la tablette : métronome, petits signaux, et piano de secours quand la sortie MIDI manque.

const partie = (cle) => String(cle).split(':')[0];

export class Son {
  constructor() {
    this.voix = new Map();
    this.retenues = new Map(); // partie dont la pédale est enfoncée : touches relâchées qui sonnent encore
  }

  /** À appeler depuis un geste de l'utilisateur. */
  reveiller() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      const compresseur = this.ctx.createDynamicsCompressor();
      this.sortie = this.ctx.createGain();
      this.sortie.gain.value = 0.5;
      this.sortie.connect(compresseur).connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  /** quand : heure (performance.now) si la note est prévue ; cle : distingue deux parties qui jouent la même touche. */
  jouer(on, midi, velocite = 64, quand = 0, cle = midi) {
    if (!this.ctx) return;
    const retenue = this.retenues.get(partie(cle));
    if (retenue && !on) { retenue.add(cle); return; }
    retenue?.delete(cle);
    const t = this.ctx.currentTime + Math.max(0, quand - performance.now()) / 1000;
    const ancienne = this.voix.get(cle);
    if (ancienne) {
      ancienne.gain.gain.cancelScheduledValues(t);
      ancienne.gain.gain.setTargetAtTime(0, t, 0.06);
      ancienne.osc.forEach((o) => o.stop(t + 0.5));
      this.voix.delete(cle);
    }
    if (!on) return;
    const f = 440 * 2 ** ((midi - 69) / 12);
    const gain = this.ctx.createGain();
    const force = (velocite / 127) ** 1.4 * 0.5;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(force, t + 0.005);
    gain.gain.setTargetAtTime(force * 0.25, t + 0.005, 0.25);
    gain.gain.setTargetAtTime(0, t + 0.6, 1.4);
    gain.connect(this.sortie);
    const osc = [[1, 1], [2, 0.35], [3, 0.12], [4, 0.06]].map(([k, a]) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.frequency.value = f * k * (1 + 0.0003 * k * k);
      g.gain.value = a;
      o.connect(g).connect(gain);
      o.start(t);
      o.stop(t + 8);
      return o;
    });
    this.voix.set(cle, { gain, osc });
  }

  /** Pédale d'une partie, dont les clés s'écrivent « partie:touche ». */
  pedaler(valeur, nom, quand = 0) {
    const p = String(nom);
    if (valeur >= 64) { if (!this.retenues.has(p)) this.retenues.set(p, new Set()); return; }
    const retenue = this.retenues.get(p);
    this.retenues.delete(p);
    for (const cle of retenue ?? []) this.jouer(false, 0, 0, quand, cle);
  }

  toutCouper() { this.retenues.clear(); for (const cle of [...this.voix.keys()]) this.jouer(false, 0, 0, 0, cle); }

  bip(frequence, duree = 0.05, force = 0.25, delai = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delai;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = frequence;
    g.gain.setValueAtTime(force, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duree);
    o.connect(g).connect(this.sortie);
    o.start(t);
    o.stop(t + duree + 0.02);
  }
  tic(fort) { this.bip(fort ? 1600 : 1100); }
  bravo() { [523, 659, 784, 1047].forEach((f, i) => this.bip(f, 0.25, 0.25, i * 0.11)); }
}

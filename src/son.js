// Son de l'appareil : métronome, petits signaux, et piano pour les claviers qui n'ont pas de son.

const MAX_VOIX = 48;
const RESERVE = 4;
/** Fidèle à volume normal, puis arrondi : plusieurs notes fortes ne grésillent pas. Sans délai, contrairement à un compresseur. */
const COURBE = Float32Array.from({ length: 4097 }, (_, i) => {
  const x = ((i - 2048) / 2048) * RESERVE;
  const a = Math.abs(x);
  return Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.38 * Math.tanh((a - 0.6) / 0.38));
});

const partie = (cle) => String(cle).split(':')[0];

/**
 * Deux secondes de tonnerre, calculées une fois. Les haut-parleurs d'une tablette ne rendent pas l'extrême grave :
 * le grondement garde donc du bruit moyen, qui s'assombrit en s'éloignant.
 */
function bruitTonnerre(ctx) {
  const f = ctx.sampleRate;
  const tampon = ctx.createBuffer(1, Math.round(f * 2.2), f);
  const d = tampon.getChannelData(0);
  let [grave, moyen, max] = [0, 0, 0];
  const roulements = [[0.05, 1], [0.38, 0.75], [0.8, 0.55], [1.25, 0.3]];
  for (let i = 0; i < d.length; i++) {
    const t = i / f;
    const b = Math.random() * 2 - 1;
    const coupe = 160 + 1100 * Math.exp(-t * 4);
    moyen += (b - moyen) * (1 - Math.exp((-2 * Math.PI * coupe) / f));
    grave += (moyen - grave) * (1 - Math.exp((-2 * Math.PI * 60) / f));
    const roule = roulements.reduce((s, [de, a]) => s + (t > de ? a * Math.min(1, (t - de) / 0.04) * Math.exp(-(t - de) * 3.2) : 0), 0);
    d[i] = (moyen - grave * 0.5) * roule * (1.6 + 3 * Math.min(1, t)) + (t < 0.09 ? b * 0.5 * Math.exp(-t * 45) : 0);
    d[i] *= Math.min(1, (2.2 - t) / 0.4);
    max = Math.max(max, Math.abs(d[i]));
  }
  for (let i = 0; i < d.length; i++) d[i] /= max;
  return tampon;
}

export class Son {
  constructor() {
    this.voix = new Map();
    this.retenues = new Map(); // partie dont la pédale est enfoncée : touches relâchées qui sonnent encore
  }

  /** À appeler depuis un geste de l'utilisateur. */
  reveiller() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.sortie = this.ctx.createGain();
      this.sortie.gain.value = 0.5 / RESERVE;
      const plafond = this.ctx.createWaveShaper();
      plafond.curve = COURBE;
      this.sortie.connect(plafond).connect(this.ctx.destination);
      this.ondes = new Map();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  /** Timbre selon la hauteur : beaucoup d'harmoniques dans le grave, peu dans l'aigu. */
  onde(midi) {
    const zone = Math.min(8, Math.max(1, Math.floor(midi / 12)));
    if (!this.ondes.has(zone)) {
      const n = Math.max(3, 26 - zone * 3);
      const sin = Float32Array.from({ length: n + 1 }, (_, k) => (k ? k ** -(1 + zone * 0.16) * (k % 7 ? 1 : 0.3) : 0));
      this.ondes.set(zone, this.ctx.createPeriodicWave(new Float32Array(n + 1), sin));
    }
    return this.ondes.get(zone);
  }

  /** Temps entre l'ordre de jouer et le son, en ms, ou null si le navigateur ne le dit pas. */
  get delai() { return this.ctx ? Math.round(1000 * ((this.ctx.baseLatency || 0) + (this.ctx.outputLatency || 0))) || null : null; }

  /** quand : heure (performance.now) si la note est prévue ; cle : distingue deux parties qui jouent la même touche. */
  jouer(on, midi, velocite = 64, quand = 0, cle = midi) {
    if (!this.ctx) return;
    const retenue = this.retenues.get(partie(cle));
    if (retenue && !on) { retenue.add(cle); return; }
    retenue?.delete(cle);
    const t = this.ctx.currentTime + Math.max(0, quand - performance.now()) / 1000;
    this.eteindre(cle, t);
    if (!on) return;
    if (this.voix.size >= MAX_VOIX) { // pédale tenue longtemps : la plus vieille note laisse sa place
      const vieille = this.voix.keys().next().value;
      this.retenues.get(partie(vieille))?.delete(vieille);
      this.eteindre(vieille, t);
    }
    const f = 440 * 2 ** ((midi - 69) / 12);
    const vigueur = Math.max(1, Math.min(127, velocite)) / 127;
    const force = vigueur ** 1.1 * 0.6;
    const tenue = 2.6 * 2 ** ((60 - midi) / 24); // le grave résonne plus longtemps
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(force, t + 0.003);
    gain.gain.setTargetAtTime(force * 0.45, t + 0.003, 0.12);
    gain.gain.setTargetAtTime(0, t + 0.3, tenue / 2);
    // Plus la touche est frappée fort, plus le son est brillant ; il s'adoucit ensuite.
    const filtre = this.ctx.createBiquadFilter();
    filtre.type = 'lowpass';
    filtre.frequency.setValueAtTime(Math.min(16000, f * (2 + 9 * vigueur) + 500), t);
    filtre.frequency.setTargetAtTime(Math.min(12000, f * 2 + 300), t, 0.5);
    filtre.connect(gain).connect(this.sortie);
    const osc = [-0.8, 0.8].map((cents) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.setPeriodicWave(this.onde(midi));
      o.frequency.value = f;
      o.detune.value = cents;
      g.gain.value = 0.5;
      o.connect(g).connect(filtre);
      o.start(t);
      o.stop(t + 1 + tenue * 3);
      return o;
    });
    osc[0].onended = () => { gain.disconnect(); if (this.voix.get(cle)?.osc === osc) this.voix.delete(cle); };
    this.voix.set(cle, { gain, osc });
  }

  eteindre(cle, t) {
    const v = this.voix.get(cle);
    if (!v) return;
    this.voix.delete(cle);
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setTargetAtTime(0, t, 0.06);
    v.osc.forEach((o) => o.stop(t + 0.5));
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
  /** Coup de tonnerre : un craquement, puis un grondement qui s'éloigne. force : de 0 à 1. Jamais deux en moins de deux secondes : la musique reste devant. */
  tonnerre(force = 1, delai = 0.22) {
    if (!this.ctx) return false;
    const { ctx } = this;
    const t = ctx.currentTime + delai;
    if (t < (this.finTonnerre ?? 0)) return false;
    this.finTonnerre = t + 2;
    this.orage ??= bruitTonnerre(ctx);
    const source = ctx.createBufferSource();
    source.buffer = this.orage;
    source.playbackRate.value = 0.9 + Math.random() * 0.2; // jamais tout à fait le même
    const g = ctx.createGain();
    g.gain.value = 0.9 * force;
    source.connect(g).connect(this.sortie);
    source.onended = () => g.disconnect();
    source.start(t);
    return true;
  }

  tic(fort) { this.bip(fort ? 1600 : 1100); }
  bravo() { [523, 659, 784, 1047].forEach((f, i) => this.bip(f, 0.25, 0.25, i * 0.11)); }
}

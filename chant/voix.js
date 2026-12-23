// Écoute de la voix : hauteur d'une trame de son, puis pointage d'une phrase chantée. Sans écran ni micro.

const F_MIN = 70;
const F_MAX = 1000;
export const CLARTE_MIN = 0.8; // en dessous, le son n'a pas de hauteur nette
const TOLERANCE = 0.6; // en demi-tons
const PART_JUSTE = 0.35; // part de la note qui doit être juste : les consonnes et les glissés n'en ont pas

/**
 * Hauteur d'une trame (méthode de McLeod) : { midi, clarte, niveau }.
 * midi vaut null sans hauteur ; niveau est en dB sous le maximum.
 */
export function estimer(son, frequence) {
  // Autour de 20 kHz, la voix garde toute sa précision et le calcul reste léger sur une tablette.
  const pas = Math.max(1, Math.floor(frequence / 20000));
  const n = Math.floor(son.length / pas);
  const x = new Float32Array(n);
  let moyenne = 0;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < pas; k++) x[i] += son[i * pas + k] / pas;
    moyenne += x[i] / n;
  }
  let energie = 0;
  for (let i = 0; i < n; i++) { x[i] -= moyenne; energie += x[i] * x[i]; }
  const niveau = 10 * Math.log10(energie / n + 1e-12);
  const rien = { midi: null, clarte: 0, niveau };
  if (niveau < -90) return rien;

  const f = frequence / pas;
  const max = Math.min(Math.ceil(f / F_MIN) + 1, Math.floor(n / 2));
  const nsdf = new Float32Array(max + 1);
  let somme = 2 * energie;
  for (let d = 0; d <= max; d++) {
    if (d) somme -= x[d - 1] ** 2 + x[n - d] ** 2;
    let r = 0;
    for (let i = 0; i < n - d; i++) r += x[i] * x[i + d];
    nsdf[d] = somme > 0 ? (2 * r) / somme : 0;
  }
  // Un sommet par bosse positive, après la première descente sous zéro.
  const sommets = [];
  let d = 1;
  while (d < max && nsdf[d] > 0) d++;
  let meilleur = 0;
  for (; d < max; d++) {
    if (nsdf[d] > 0 && nsdf[d] >= nsdf[d - 1] && nsdf[d] >= nsdf[d + 1] && (!meilleur || nsdf[d] > nsdf[meilleur])) meilleur = d;
    if (meilleur && (nsdf[d + 1] <= 0 || d === max - 1)) { sommets.push(meilleur); meilleur = 0; }
  }
  if (!sommets.length) return rien;
  // Le premier sommet presque aussi haut que le plus haut : évite de tomber une octave trop bas.
  const seuil = 0.9 * Math.max(...sommets.map((s) => nsdf[s]));
  const s = sommets.find((p) => nsdf[p] >= seuil);
  const [a, b, c] = [nsdf[s - 1], nsdf[s], nsdf[s + 1]];
  const creux = a - 2 * b + c;
  const decalage = creux ? (a - c) / (2 * creux) : 0;
  const hz = f / (s + decalage);
  if (hz < F_MIN || hz > F_MAX) return rien;
  return { midi: 69 + 12 * Math.log2(hz / 440), clarte: Math.min(1, b), niveau };
}

/** Écart en demi-tons sans tenir compte de l'octave, de -6 à 6. */
export const ecart = (midi, cible) => { const e = midi - cible; return e - 12 * Math.round(e / 12); };

export function centile(valeurs, p) {
  if (!valeurs.length) return null;
  const tri = [...valeurs].sort((a, b) => a - b);
  return tri[Math.min(tri.length - 1, Math.floor(p * tri.length))];
}

/** Une trame compte si elle a une hauteur nette et dépasse le seuil (dB). */
export const entendue = (trame, seuil) => trame.midi !== null && trame.clarte >= CLARTE_MIN && trame.niveau > seuil;

/**
 * Compare les trames { t, midi, clarte, niveau } aux notes { debut, duree, midi }, en millisecondes.
 * Cherche le retard du micro et du chanteur, le même pour toute la phrase.
 */
export function noter(trames, notes, { seuil = -60, transposition = 0 } = {}) {
  let bilan = null;
  for (let retard = 0; retard <= 400; retard += 50) {
    const ecarts = [];
    let nettete = 0;
    const justes = notes.map((note) => {
      const de = note.debut + retard + note.duree * 0.1;
      const a = note.debut + retard + note.duree * 0.9;
      const dedans = trames.filter((x) => x.t >= de && x.t < a);
      const bons = dedans.filter((x) => entendue(x, seuil)).map((x) => ecart(x.midi, note.midi + transposition)).filter((e) => Math.abs(e) <= TOLERANCE);
      ecarts.push(...bons);
      const part = dedans.length ? bons.length / dedans.length : 0;
      nettete += part;
      return part >= PART_JUSTE;
    });
    const nombre = justes.filter(Boolean).length;
    if (!bilan || nombre > bilan.nombre || (nombre === bilan.nombre && nettete > bilan.nettete + 1e-9)) bilan = { nombre, nettete, retard, justes, justesse: centile(ecarts, 0.5) };
  }
  return bilan;
}

/** Comme noter, mais accepte une mélodie juste chantée plus haut ou plus bas : dit alors de combien. */
export function noterLibre(trames, notes, options = {}) {
  const exact = { ...noter(trames, notes, options), transposition: 0 };
  let mieux = exact;
  for (let t = -5; t <= 6; t++) {
    const b = { ...noter(trames, notes, { ...options, transposition: t }), transposition: t };
    if (b.nombre > mieux.nombre) mieux = b;
  }
  return mieux.nombre >= exact.nombre + 3 ? mieux : exact;
}

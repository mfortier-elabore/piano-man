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
  // Le souffle est surtout dans l'aigu : l'adoucir garde nette la hauteur d'une voix douce.
  const doux = 1 - Math.exp((-2 * Math.PI * 1500 * pas) / frequence);
  let energie = 0;
  let a1 = 0;
  let a2 = 0;
  for (let i = 0; i < n; i++) {
    a1 += doux * (x[i] - moyenne - a1);
    a2 += doux * (a1 - a2);
    x[i] = a2; 
    energie += x[i] * x[i];
  }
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

/** Trames, triées par temps, de l'instant « de » à l'instant « a ». */
function entre(trames, de, a) {
  const rang = (t) => {
    let bas = 0;
    let haut = trames.length;
    while (bas < haut) { const m = (bas + haut) >> 1; if (trames[m].t < t) bas = m + 1; else haut = m; }
    return bas;
  };
  return trames.slice(rang(de), rang(a));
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
 * Réglages pour chanter en apprenant : une note courte ou en retard compte, si ce qu'on entend est surtout juste.
 * La tolérance reste sous un demi-ton : à un demi-ton et plus, une seule note tenue validerait deux notes voisines de l'air.
 */
export const INDULGENT = { tolerance: 0.8, retardMax: 900, courtes: true };
const PART_CHANTEE = 0.3; // part minimale de la note à entendre, avec « courtes »

/** Part de bonnes mesures à atteindre pour valider une note : sur sa durée, ou sur ce qui est chanté. */
const reussie = (bonnes, nettes, toutes, courtes) => toutes > 0
  && (courtes ? bonnes >= 0.55 * Math.max(nettes, PART_CHANTEE * toutes) : bonnes / toutes >= PART_JUSTE);

/**
 * Compare les trames { t, midi, clarte, niveau } aux notes { debut, duree, midi }, en millisecondes.
 * Cherche le retard du micro et du chanteur, le même pour toute la phrase.
 */
export function noter(trames, notes, { seuil = -60, transposition = 0, tolerance = TOLERANCE, retardMin = 0, retardMax = 400, courtes = false } = {}) {
  let bilan = null;
  for (let retard = retardMin; retard <= retardMax; retard += 50) {
    const ecarts = [];
    let nettete = 0;
    const justes = notes.map((note) => {
      const de = note.debut + retard + note.duree * 0.1;
      const a = note.debut + retard + note.duree * 0.9;
      const dedans = entre(trames, de, a);
      const nettes = dedans.filter((x) => entendue(x, seuil));
      const bons = nettes.map((x) => ecart(x.midi, note.midi + transposition)).filter((e) => Math.abs(e) <= tolerance);
      ecarts.push(...bons);
      nettete += dedans.length ? bons.length / dedans.length : 0;
      return reussie(bons.length, nettes.length, dedans.length, courtes);
    });
    const nombre = justes.filter(Boolean).length;
    if (!bilan || nombre > bilan.nombre || (nombre === bilan.nombre && nettete > bilan.nettete + 1e-9)) bilan = { nombre, nettete, retard, justes, justesse: centile(ecarts, 0.5) };
  }
  return bilan;
}

/**
 * Retard entre la musique et la voix mesurée : écouteurs, micro et personne ensemble. Le Bluetooth peut dépasser 300 ms.
 * Rend { retard, part } : part est la part de la voix qui tombe juste avec ce retard.
 */
export function mesurerRetard(trames, notes, { seuil = -60, max = 900 } = {}) {
  const nettes = trames.filter((x) => entendue(x, seuil));
  let mieux = { retard: 0, part: 0 };
  // Une voix qui ne change pas de note tombe juste par hasard : elle ne dit rien du retard.
  const hauteurs = nettes.map((x) => x.midi);
  if (nettes.length < 30 || centile(hauteurs, 0.9) - centile(hauteurs, 0.1) < 1.5) return mieux;
  const parts = [];
  for (let retard = 0; retard <= max; retard += 25) {
    let k = 0;
    let dedans = 0;
    let bons = 0;
    for (const x of nettes) {
      const t = x.t - retard;
      while (k < notes.length && notes[k].debut + notes[k].duree <= t) k++;
      if (k >= notes.length) break;
      if (t < notes[k].debut) continue;
      dedans++;
      if (Math.abs(ecart(x.midi, notes[k].midi)) <= 1) bons++;
    }
    parts.push({ retard, part: dedans > 30 ? bons / dedans : 0 });
  }
  const haut = Math.max(...parts.map((p) => p.part));
  // Le sommet est plat : on prend son milieu.
  const sommet = parts.filter((p) => p.part >= haut - 0.02);
  mieux = { retard: sommet[Math.floor(sommet.length / 2)].retard, part: haut };
  return mieux;
}

/** Hauteur tenue pendant la note, sans l'attaque ; null si on n'a rien entendu. */
export function hauteurTenue(trames, note, retard, seuil) {
  return centile(entre(trames, note.debut + retard + note.duree * 0.35, note.debut + retard + note.duree * 0.9).filter((x) => entendue(x, seuil)).map((x) => x.midi), 0.5);
}

/** Seuil de silence selon le bruit du lieu, en dB : une voix douce compte dans une pièce calme, le souffle d'un ventilateur non. */
export function seuilDe(trames) {
  const fond = centile(trames.map((f) => f.niveau), 0.1) ?? -90;
  const fort = centile(trames.map((f) => f.niveau), 0.9) ?? -30;
  return Math.max(-75, Math.min(-45, fond + 10, fort - 15));
}

/**
 * Comme noter, mais accepte une mélodie juste chantée plus haut ou plus bas.
 * decalage : écart commun à toute la phrase, en demi-tons ; on ne le signale qu'à partir d'un demi-ton.
 */
export function noterLibre(trames, notes, options = {}) {
  const essayer = (d) => ({ ...noter(trames, notes, { ...options, transposition: d }), decalage: d });
  const meilleur = (a, b) => (b.nombre > a.nombre || (b.nombre === a.nombre && b.nettete > a.nettete + 1e-9) ? b : a);
  // Près de la note de départ, on suit la voix sans condition.
  const proche = [0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75].map(essayer).reduce(meilleur);
  // Plus loin, il faut que l'air soit nettement mieux reconnu, sinon on récompenserait le hasard.
  let loin = proche;
  for (let d = -6; d < 6; d += 0.25) if (Math.abs(d) > 0.75) loin = meilleur(loin, essayer(d));
  return loin.nombre >= proche.nombre + 3 ? loin : proche;
}

/**
 * Pour chaque note, ce qui a été entendu : parts de silence, de son sans hauteur nette, de fausse note et de bonne note.
 * ecart : demi-tons entre la voix et la note voulue, une fois le décalage commun retiré.
 */
export function expliquer(trames, notes, { seuil = -60, retard = 0, decalage = 0, tolerance = TOLERANCE, courtes = false } = {}) {
  return notes.map((note) => {
    const de = note.debut + retard + note.duree * 0.1;
    const a = note.debut + retard + note.duree * 0.9;
    const dedans = entre(trames, de, a);
    const part = (test) => (dedans.length ? dedans.filter(test).length / dedans.length : 0);
    const nettes = dedans.filter((x) => entendue(x, seuil));
    const faux = (x) => Math.abs(ecart(x.midi, note.midi + decalage)) > tolerance;
    const r = {
      mesures: dedans.length,
      silence: part((x) => x.niveau <= seuil),
      flou: part((x) => x.niveau > seuil && !entendue(x, seuil)),
      faux: part((x) => entendue(x, seuil) && faux(x)),
      juste: part((x) => entendue(x, seuil) && !faux(x)),
      niveau: centile(dedans.map((x) => x.niveau), 0.5),
      ecart: centile(nettes.map((x) => ecart(x.midi, note.midi + decalage)), 0.5),
    };
    const pires = [['silence', r.silence], ['flou', r.flou], ['faux', r.faux]].sort((x, y) => y[1] - x[1]);
    return { ...r, raison: reussie(dedans.filter((x) => entendue(x, seuil) && !faux(x)).length, nettes.length, dedans.length, courtes) ? null : dedans.length < 5 ? 'mesures' : pires[0][0] };
  });
}

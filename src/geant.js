// Le géant de la semaine : une seule barre de vie pour toute la famille. Chaque étoile gagnée en combat est un coup, peu importe
// la difficulté : un débutant pèse autant que les autres. Chacun écrit sa part dans son profil, et l'application fait la somme.
// Ni serveur, ni changement aux règles : la synchronisation des profils suffit. Un géant qui survit s'en va, sans rien retirer.

import { lundi } from './semaine.js';

/** Dessin, nom et image (images/monstres), à tour de rôle. Aucun n'est déjà un monstre, un boss ou un compagnon. */
export const GEANTS = [
  ['🦣', 'Mammouth des tempêtes', 'mammouth'], ['🦏', 'Rhinocéros de fer', 'rhinoceros'], ['🐋', 'Baleine de brume', 'baleine'], ['🦍', 'Gorille des cavernes', 'gorille'],
  ['🐘', 'Éléphant de pierre', 'elephant'], ['🪼', 'Méduse céleste', 'meduse'], ['🦬', 'Bison du tonnerre', 'bison'], ['🦕', 'Diplodocus des brumes', 'diplodocus'],
];
/** Vie, en étoiles : tant par héros de la famille. */
export const VIE_PAR_HEROS = 12;
const VIE_MIN = 15;
/** Une seule personne ne le bat pas pour tout le monde : au-delà, ses étoiles ne le blessent plus. */
export const PART_MAX = 30;
export const OR_GEANT = 60;
const GARDEES = 2; // la semaine en cours et la précédente : on peut ouvrir son coffre le lundi

export function geantDe(s) {
  const jours = Date.UTC(Math.floor(s / 10000), Math.floor(s / 100) % 100 - 1, s % 100) / 86400000;
  const [dessin, nom] = GEANTS[Math.floor(jours / 7) % GEANTS.length];
  return { dessin, nom };
}

/** Vie d'un géant pour tant de héros. */
export const vieDe = (heros) => Math.max(VIE_MIN, VIE_PAR_HEROS * heros);

const ID = /^[A-Za-z0-9_.-]{1,120}$/;
/** Ce qui est gardé dans le profil : { lundi: { v: la vie connue, e: { combat: étoiles }, coffre } }. */
export function geantsValides(x) {
  const semaines = Object.entries(x && typeof x === 'object' ? x : {})
    .filter(([s, g]) => /^20\d{6}$/.test(s) && g && typeof g === 'object' && Number.isInteger(g.v) && g.v >= VIE_MIN && g.v <= 10000)
    .sort(([a], [b]) => b - a).slice(0, GARDEES);
  return Object.fromEntries(semaines.map(([s, g]) => [s, {
    v: g.v,
    e: Object.fromEntries(Object.entries(g.e && typeof g.e === 'object' ? g.e : {}).filter(([k, n]) => ID.test(k) && Number.isInteger(n) && n >= 1 && n <= 3).slice(0, 300)),
    ...(g.coffre ? { coffre: 1 } : {}),
  }]));
}

/** Deux appareils du même joueur : ses meilleurs combats de chacun. */
export function fusionnerGeants(a, b) {
  const [x, y] = [geantsValides(a), geantsValides(b)];
  const r = { ...x };
  for (const [s, g] of Object.entries(y)) {
    const ici = r[s];
    if (!ici) { r[s] = g; continue; }
    const e = { ...ici.e };
    for (const [k, n] of Object.entries(g.e)) e[k] = Math.max(e[k] ?? 0, n);
    r[s] = { v: Math.min(ici.v, g.v), e, ...(ici.coffre || g.coffre ? { coffre: 1 } : {}) };
  }
  return geantsValides(r);
}

const partDe = (g) => Math.min(PART_MAX, Object.values(g?.e ?? {}).reduce((a, n) => a + n, 0));

/**
 * Où en est le géant de la semaine s. joueurs : [{ id, geants }], toute la famille. heros : combien sont partis à l'aventure.
 * La vie est la plus petite que quelqu'un a notée : un héros arrivé après ne le guérit pas. Un coffre déjà ouvert prouve qu'il est tombé.
 */
export function etatGeant(joueurs, s, heros) {
  const connus = joueurs.map((j) => ({ id: j.id, g: j.geants?.[s] })).filter((j) => j.g);
  const vie = Math.min(...connus.map((j) => j.g.v), vieDe(heros));
  const parts = connus.map((j) => ({ id: j.id, part: partDe(j.g) })).filter((j) => j.part).sort((a, b) => b.part - a.part);
  const coups = parts.reduce((a, j) => a + j.part, 0);
  return { ...geantDe(s), s, vie, coups: Math.min(vie, coups), parts, tombe: coups >= vie || connus.some((j) => j.g.coffre) };
}

/** Un combat gagné : garde les meilleures étoiles de la semaine pour ce combat. Renvoie { geants, coup } ; coup : ce que le géant perd de plus. */
export function frapper(geants, s, vie, cle, etoiles) {
  const n = Math.min(3, Math.floor(etoiles));
  const avant = geants?.[s] ?? { v: vie, e: {} };
  if (n < 1 || !ID.test(cle) || (avant.e[cle] ?? 0) >= n) return { geants: geants ?? {}, coup: 0 };
  const apres = { ...avant, e: { ...avant.e, [cle]: n } };
  return { geants: geantsValides({ ...geants, [s]: apres }), coup: partDe(apres) - partDe(avant) };
}

/** La semaine en cours et la précédente. */
export const semainesOuvertes = (maintenant) => { const d = new Date(maintenant); d.setDate(d.getDate() - 7); return [lundi(maintenant), lundi(d.getTime())]; };

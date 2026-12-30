// Réunir deux versions du même élément, venues de deux appareils ou de deux fenêtres. Ni réseau ni stockage ici.

import { fusionnerSuivi } from './messages.js';
import { fusionnerHeros } from './aventure.js';

/** JSON toujours dans le même ordre, pour comparer deux contenus. */
export function canonique(v) {
  if (Array.isArray(v)) return `[${v.map((x) => canonique(x ?? null)).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonique(v[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}

const meilleures = (a = {}, b = {}) => {
  const r = { ...a };
  for (const [k, v] of Object.entries(b)) r[k] = Math.max(r[k] ?? 0, v);
  return r;
};

/** Changer, jeter ou récupérer : le geste le plus récent gagne. */
const dernierGeste = (x) => Math.max(x.date ?? 0, x.jete ?? 0, x.recupere ?? 0);

/** Un joueur garde les deux dates, jeté et récupéré : la plus récente dit où il est. */
export const joueurJete = (p) => (p.jete ?? 0) > (p.recupere ?? 0);
function gestes(a, b) {
  const r = {};
  for (const c of ['jete', 'recupere']) if (a[c] || b[c]) r[c] = Math.max(a[c] ?? 0, b[c] ?? 0);
  const par = (a.jete ?? 0) >= (b.jete ?? 0) ? a.jetePar : b.jetePar;
  if (r.jete) r.jetePar = par;
  return r;
}

/** Deux versions du même élément. Les étoiles et l'or ne se perdent jamais ; pour le reste, la plus récente gagne. */
export function fusionner(genre, ici, ailleurs) {
  if (!ici) return ailleurs;
  if (genre === 'profil') {
    const recent = (ailleurs.modif ?? 0) >= (ici.modif ?? 0) ? ailleurs : ici;
    return { ...recent, lecons: meilleures(ici.lecons, ailleurs.lecons), morceaux: meilleures(ici.morceaux, ailleurs.morceaux), ...fusionnerSuivi(ici, ailleurs), ...fusionnerHeros(ici, ailleurs), ...gestes(ici, ailleurs) };
  }
  return dernierGeste(ailleurs) >= dernierGeste(ici) ? ailleurs : ici;
}

/** Champs que la fusion réunit ; pour les autres, ce qui vient d'être changé ici l'emporte sur l'autre fenêtre. */
export const REUNIS = new Set(['lecons', 'morceaux', 'envois', 'essais', 'favoris', 'lus', 'anciens', 'heros', 'gains', 'modif', 'jete', 'recupere', 'jetePar']);

// L'or gagné, noté par appareil. Un seul total ne suffit pas : deux appareils hors ligne qui partent de 100 et gagnent 50 chacun
// donnent 150 et 150, et la fusion ne sait plus qu'il fallait additionner. Ici, chaque appareil n'augmente que sa ligne.
//
//   profil.gains : { depart, par: { ligne: or } }   le total des lignes est heros.gagne
//   lignes : un appareil ; « avant » : gagné avant ce registre ; « vieux » : gagné par un appareil à une ancienne version ;
//            « cadeau » : ce qui manquait pour garder tous les achats ; « geant… » : un coffre, le même sur tous les appareils
//
// Ce champ est hors de `heros` : une ancienne version y efface ce qu'elle ne connaît pas, mais garde le reste du profil.

const LIGNE = /^[A-Za-z0-9_-]{1,40}$/;
const entier = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
export const somme = (par) => Object.values(par).reduce((a, v) => a + v, 0);

/** Les lignes d'un profil, ou null s'il n'en a pas, ou si elles datent d'avant un nouveau départ. */
export function lignes(profil) {
  const g = profil?.gains;
  if (!g || typeof g !== 'object' || !g.par || typeof g.par !== 'object' || entier(g.depart) !== entier(profil.heros?.depart)) return null;
  return Object.fromEntries(Object.entries(g.par).filter(([k, v]) => LIGNE.test(k) && entier(v)).map(([k, v]) => [k, entier(v)]));
}

/** Les lignes d'un profil venu d'ailleurs, avec l'or qu'elles n'expliquent pas. */
export function lignesCompletes(profil) {
  const gagne = entier(profil?.heros?.gagne);
  const par = lignes(profil);
  if (!par) return gagne ? { avant: gagne } : {};
  const reste = gagne - somme(par);
  return reste > 0 ? { ...par, vieux: (par.vieux ?? 0) + reste } : par;
}

export function reunirLignes(a, b) {
  const r = { ...a };
  for (const [k, v] of Object.entries(b)) r[k] = Math.max(r[k] ?? 0, v);
  return r;
}

const poser = (profil, par) => { profil.gains = { depart: entier(profil.heros?.depart), par }; };

/** À l'ouverture : l'or d'un profil qui n'a pas encore de registre devient sa première ligne. */
export function ouvrirRegistre(profil) { if (profil.heros && !lignes(profil) && entier(profil.heros.gagne)) poser(profil, lignesCompletes(profil)); }

/** L'or gagné ici depuis la dernière écriture. */
export const nonNote = (profil) => Math.max(0, entier(profil.heros?.gagne) - somme(lignes(profil) ?? {}));

/** Ajoute de l'or à une ligne. Le total du héros le compte déjà. */
export function noterGain(profil, ligne, or) {
  if (!or) return;
  const par = lignes(profil) ?? {};
  poser(profil, { ...par, [ligne]: (par[ligne] ?? 0) + or });
}

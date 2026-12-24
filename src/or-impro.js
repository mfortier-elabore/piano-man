// L'or du combat d'improvisation. Le calcul est celui des morceaux (butin, dans aventure.js) ; ici, on dit ce que vaut
// une grille, et combien d'étoiles vaut une victoire. L'écran montre toujours ce qui sera versé.

import { VITESSE_MAX, butin, heros } from './aventure.js';
import { TEMPO_MAX } from './boss-impro.js';

const NOIRES = [1, 3, 6, 8, 10];
const DIFFICILE = 6; // à partir de là, une grille est difficile : à peu près la moitié d'entre elles
const TRESOR = 'Métronome enchanté';

/** Difficulté d'une grille : ses accords différents, ses touches noires, ses accords par mesure et sa vitesse une fois ralentie. */
export function difficulte(grille) {
  const accords = grille.cases.flat();
  const differents = new Set(accords.map((a) => a.symbole.split('/')[0])).size;
  const classes = new Set([...grille.sures, ...accords.flatMap((a) => a.intervalles.map((i) => (a.racine + i) % 12))]);
  const noires = NOIRES.filter((n) => classes.has(n)).length;
  return differents / 2 + noires + (accords.length / grille.cases.length - 1) * 2 + (Math.min(TEMPO_MAX, grille.tempo) - 80) / 20;
}

/** Les étoiles d'un combat selon l'avantage du héros : trois si le boss tombe, au moins une s'il gagne aux points. */
export const etoilesImpro = (equilibre) => (equilibre <= 0 ? 0 : Math.max(1, 3 * Math.min(1, equilibre)));

// Un combat dure deux ou trois minutes : même une grille simple vaut un monstre de la deuxième rangée. Parer à l'oreille
// fait monter d'une rangée, puis compte comme jouer plus vite. L'oreille a son carnet : elle paie même si la grille est déjà gagnée.
function verser(profil, grille, equilibre, oreille, maintenant) {
  const difficile = difficulte(grille) >= DIFFICILE;
  const monstre = { dessin: 'impro', tresor: TRESOR, rangee: difficile || oreille ? 2 : 1 };
  return butin(profil, `impro-${grille.id}${oreille ? '-oreille' : ''}`, etoilesImpro(equilibre), true, maintenant, monstre, difficile && oreille ? VITESSE_MAX : 1);
}

/** Verse l'or d'une victoire : { or (tout compris), combat (sans trésor ni missions), monte, tresor, missions }. */
export function gagnerImpro(profil, grille, equilibre, oreille = false, maintenant = Date.now()) {
  const b = verser(profil, grille, equilibre, oreille, maintenant);
  return { ...b, combat: b.or - (b.tresor?.or ?? 0) - b.missions.reduce((s, m) => s + m.or, 0) };
}

/** Ce que cette victoire rapporterait, sans trésor ni missions. Ne change rien au profil. */
export const prevoirImpro = (profil, grille, equilibre, oreille = false, maintenant = Date.now()) => (
  heros(profil).actif ? gagnerImpro({ ...profil }, grille, equilibre, oreille, maintenant).combat : 0);

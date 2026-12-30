// Les saisons : un mois, un boss, un souvenir et trois airs. Tout vient de la date, sans serveur.
// Les airs restent au répertoire pour toujours ; le boss et son souvenir reviennent l'année suivante. Rien ne se perd.

/** mois : de 1 à 12. boss : dessin, nom, ce qu'il craint, trésor rare, image. souvenir : un objet de la boutique qui ne s'achète pas. airs : du plus facile au plus difficile. */
export const SAISONS = [
  { cle: 'janvier', mois: 1, dessin: '🛶', nom: 'La chasse-galerie', boss: ['🛶', 'Canot volant', 'feu', 'Boussole des nuages', 'canot-volant'], souvenir: 'aviron', airs: ['guignolee', 'patineurs', 'coin-du-feu'],
    recit: 'La nuit du jour de l’An, un canot enchanté file au-dessus des forêts. Gagne sa course !' },
];
/** Combien d'airs de la saison il faut battre pour que le boss arrive. */
export const AIRS_SAISON = 2;
export const saisonDe = (maintenant = Date.now()) => SAISONS.find((s) => s.mois === new Date(maintenant).getMonth() + 1) ?? null;
/** Jours qui restent, celui-ci compris. */
export function joursDeSaison(maintenant = Date.now()) {
  const d = new Date(maintenant);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate() + 1;
}
/** Le boss apparaît dans un air du milieu, ou dans le plus facile pour les 5 à 7 ans. */
export const airDuBoss = (saison, petit) => saison.airs[petit ? 0 : 1];

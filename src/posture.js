// Rappels de posture : un seul geste à la fois, au début d'une séance puis de temps en temps, toujours avant de jouer.

export const GESTES = [
  { geste: 'dos', titre: 'Le dos', texte: 'Assieds-toi au bord du banc, bien grand.' },
  { geste: 'doigts', titre: 'Les doigts', texte: 'Arrondis ta main, comme si elle tenait une balle.' },
  { geste: 'coudes', titre: 'Les coudes', texte: 'Tes coudes sont à la hauteur des touches. Sinon, change la hauteur du banc.' },
  { geste: 'epaules', titre: 'Les épaules', texte: 'Monte les épaules, puis laisse-les tomber.' },
  { geste: 'pieds', titre: 'Les pieds', texte: 'Pose tes pieds à plat, par terre ou sur un petit banc.' },
];
export const PAUSE_MS = 15 * 60000;

/**
 * Le geste à rappeler maintenant, ou null. suivi : { quand, n } du joueur sur cet appareil.
 * Rend aussi le suivi à garder, pour que le prochain rappel montre un autre geste.
 */
export function rappel(suivi, maintenant) {
  const n = Number.isInteger(suivi?.n) ? suivi.n : 0;
  // Une horloge reculée ne doit pas faire taire les rappels.
  if (suivi?.quand <= maintenant && maintenant - suivi.quand < PAUSE_MS) return null;
  return { ...GESTES[n % GESTES.length], suivi: { quand: maintenant, n: n + 1 } };
}

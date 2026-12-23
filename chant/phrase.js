// La phrase de l'essai : air traditionnel, domaine public. [syllabe, demi-tons au-dessus de la tonique, temps]
const PHRASE = [
  ['Au', 0, 1], ['clair', 0, 1], ['de', 0, 1], ['la', 2, 1], ['lu', 4, 2], ['ne', 2, 2],
  ['mon', 0, 1], ['a', 4, 1], ['mi', 2, 1], ['Pier', 2, 1], ['rot', 0, 4],
];
// Un accord aux deux temps, sous la voix et sans doubler l'air : I I I V I V I I
const TONIQUE = [0, 4, 7];
const DOMINANTE = [-5, -1, 2];
const ACCORDS = [TONIQUE, TONIQUE, TONIQUE, DOMINANTE, TONIQUE, DOMINANTE, TONIQUE, TONIQUE];

export const TEMPS = 750; // ms
export const DUREE = 16 * TEMPS;

export function melodie(tonique) {
  let debut = 0;
  return PHRASE.map(([syllabe, degre, temps]) => {
    const note = { syllabe, midi: tonique + degre, debut, duree: temps * TEMPS };
    debut += note.duree;
    return note;
  });
}

export function accompagnement(tonique) {
  const bas = 48 + (((tonique % 12) + 12) % 12);
  return ACCORDS.map((accord, i) => ({ debut: i * 2 * TEMPS, duree: 1.9 * TEMPS, notes: accord.map((d) => bas + d) }));
}

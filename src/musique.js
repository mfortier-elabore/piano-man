// Théorie musicale de base : noms de notes, orthographe selon l'armure, accords, mesures.

const LETTRES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const SOLFEGE = ['do', 'ré', 'mi', 'fa', 'sol', 'la', 'si'];
const DEMI_TONS = [0, 2, 4, 5, 7, 9, 11];
const ORDRE_DIESES = [3, 0, 4, 1, 5, 2, 6]; // fa do sol ré la mi si

export const estNoire = (midi) => [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12);

/** « F#4 » → 66. Le do du milieu est C4 = 60. */
export function midiDepuisNom(nom) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(nom);
  if (!m) throw new Error(`Note illisible : ${nom}`);
  const alter = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return DEMI_TONS[LETTRES.indexOf(m[1])] + alter + (Number(m[3]) + 1) * 12;
}

/** Altération de chaque degré (do à si) pour une armure donnée en quintes (-7 à 7). */
export function armure(quintes) {
  const alt = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < Math.min(7, Math.abs(quintes)); i++) {
    if (quintes > 0) alt[ORDRE_DIESES[i]] = 1;
    else alt[ORDRE_DIESES[6 - i]] = -1;
  }
  return alt;
}

/** Écrit une note MIDI : degré 0-6, altération et position diatonique (do0 = 0). */
export function epeler(midi, quintes = 0) {
  const pc = ((midi % 12) + 12) % 12;
  const alt = armure(quintes);
  let degre = -1;
  let alter = 0;
  for (let d = 0; d < 7; d++) {
    if ((DEMI_TONS[d] + alt[d] + 12) % 12 === pc) { degre = d; alter = alt[d]; break; }
  }
  if (degre < 0) {
    const naturelle = DEMI_TONS.indexOf(pc);
    if (naturelle >= 0) degre = naturelle;
    else if (quintes >= 0) { degre = DEMI_TONS.indexOf(pc - 1); alter = 1; }
    else { degre = DEMI_TONS.indexOf(pc + 1); alter = -1; }
  }
  const octave = (midi - alter - DEMI_TONS[degre]) / 12 - 1;
  return { degre, alter, octave, position: octave * 7 + degre };
}

/** Nom affiché. systeme : 'solfege', 'lettres' ou 'deux'. */
export function nomNote(midi, quintes = 0, systeme = 'solfege') {
  const { degre, alter } = epeler(midi, quintes);
  const signe = alter > 0 ? '♯' : alter < 0 ? '♭' : '';
  if (systeme === 'lettres') return LETTRES[degre] + signe;
  if (systeme === 'deux') return `${SOLFEGE[degre]}${signe} (${LETTRES[degre]}${signe})`;
  return SOLFEGE[degre] + signe;
}

const QUALITES = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 10], m7: [0, 3, 10] };

/** Accord (C, Am, G7…) serré dans l'octave qui commence à « bas ». */
export function notesAccord(symbole, bas = 48) {
  const m = /^([A-G](?:#|b)?)(m7|m|7)?$/.exec(symbole);
  if (!m) throw new Error(`Accord illisible : ${symbole}`);
  const racine = midiDepuisNom(`${m[1]}4`) % 12;
  return QUALITES[m[2] ?? '']
    .map((i) => bas + ((racine + i - (bas % 12) + 24) % 12))
    .sort((a, b) => a - b);
}

/** Construit la liste des mesures à partir des changements de chiffrage. */
export function construireMesures(longueur, chiffrages = [{ temps: 0, num: 4, den: 4 }], levee = 0) {
  const mesures = [];
  let debut = 0;
  if (levee > 0) {
    const c = chiffrages[0];
    mesures.push({ debut: 0, duree: levee, num: c.num, den: c.den, numero: 0 });
    debut = levee;
  }
  let numero = 1;
  while (debut < longueur - 1e-6 || numero === 1) {
    const c = chiffrages.filter((x) => x.temps <= debut + 1e-6).at(-1) ?? chiffrages[0];
    const duree = (c.num * 4) / c.den;
    mesures.push({ debut, duree, num: c.num, den: c.den, numero });
    debut += duree;
    numero += 1;
  }
  return mesures;
}

export function finMesures(mesures) {
  const m = mesures.at(-1);
  return m.debut + m.duree;
}

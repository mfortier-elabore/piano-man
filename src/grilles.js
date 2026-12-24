// Grilles d'improvisation : suites d'accords, styles d'accompagnement et notes conseillées.
//
// Pour ajouter une grille, copier une entrée de GRILLES :
//   accords    une mesure entre chaque « | » ; deux accords dans une mesure se la partagent
//   temps      nombre de noires par mesure (3, 4 ou 5) ; swing : croches longue-courte
//   sures      notes qui sonnent bien partout ; styles : clés de STYLES, le premier est proposé
//   emotion    clé de EMOTIONS ; instrument : son proposé au départ (sinon, celui des réglages)
//   fin        accord tenu à la fin ; finRemplace : il prend la place de la dernière mesure

import { midiDepuisNom, nomNote } from './musique.js';
import { QUATRE_MAINS } from './quatre-mains.js';

const INTERVALLES = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11],
  m6: [0, 3, 7, 9], '7sus4': [0, 5, 7, 10], 5: [0, 7],
  m5: [0, 7], sus2: [0, 2, 7], sus4: [0, 5, 7], 6: [0, 4, 7, 9], '6(9)': [0, 4, 7, 9, 14], add9: [0, 4, 7, 14], 'm(add9)': [0, 3, 7, 14],
  9: [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14], maj9: [0, 4, 7, 11, 14], 13: [0, 4, 7, 10, 21], '7(b9)': [0, 4, 7, 10, 13], '7(#9)': [0, 4, 7, 10, 15],
  dim: [0, 3, 6], dim7: [0, 3, 6, 9], aug: [0, 4, 8], m7b5: [0, 3, 6, 10],
};
// Nombre de lettres entre la fondamentale et chaque note de l'accord, pour bien l'écrire (la♭ et non sol♯).
const LETTRES = 'CDEFGAB';
const SOLFEGE = ['do', 'ré', 'mi', 'fa', 'sol', 'la', 'si'];
const PAS = { 0: 0, 2: 1, 13: 1, 14: 1, 15: 1, 21: 5, 3: 2, 4: 2, 5: 3, 6: 4, 7: 4, 8: 4, 9: 5, 10: 6, 11: 6 };

const classe = (nom) => midiDepuisNom(`${nom}4`) % 12;
const mod = (n, d) => ((n % d) + d) % d;

export function lireAccord(symbole) {
  const m = /^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/.exec(symbole);
  if (!m || !INTERVALLES[m[2]]) throw new Error(`Accord illisible : ${symbole}`);
  const [, nom, qualite = '', basse] = m;
  return { symbole, nom, racine: classe(nom), basse: classe(basse ?? nom), renverse: !!basse, intervalles: INTERVALLES[qualite] };
}

export const ecrireSymbole = (s) => s.replace('dim7', '°7').replaceAll('b', '♭').replaceAll('#', '♯');

/** Noms des notes de l'accord. systeme : 'lettres', sinon do ré mi. */
export function nomsAccord(accord, systeme = 'solfege') {
  const depart = LETTRES.indexOf(accord.nom[0]);
  return accord.intervalles.map((i) => {
    const pas = i === 9 && accord.intervalles.includes(6) ? 6 : PAS[i];
    let lettre = (depart + pas) % 7;
    const ecartDe = () => mod(accord.racine + i - classe(LETTRES[lettre]) + 6, 12) - 6;
    if (ecartDe() < -1) lettre = mod(lettre - 1, 7); // do plutôt que ré double bémol
    const ecart = ecartDe();
    return (systeme === 'lettres' ? LETTRES[lettre] : SOLFEGE[lettre]) + (ecart > 0 ? '♯' : ecart < 0 ? '♭' : '');
  });
}

/* ---------- Styles ----------
 * Chaque pas : [temps, durée, quoi, force]. quoi :
 *   B basse · O basse en octave · A accord · a accord avec petite note avant · S accord de la mesure suivante
 *   F quinte de l'accord, à la basse · aigu, grave : une seule note de V · V accord doux, plus haut · Q quinte à vide · M marche vers l'accord suivant · un nombre : degré de l'arpège ou de la basse */
const suite = (n, duree, f) => Array.from({ length: n }, (_, i) => [i * duree, duree, ...f(i)]);
export const STYLES = {
  stride: { nom: 'Stride', pas: [[0, 0.9, 'O', 70], [1, 0.5, 'A', 54], [2, 0.9, 'O', 66], [3, 0.5, 'A', 54]] },
  charleston: { nom: 'Charleston', pas: [[0, 0.7, 'B', 66], [0, 0.7, 'A', 60], [1.5, 0.5, 'A', 58]] },
  walking: { nom: 'Walking bass', basse: [1, 3, 5, 6], pas: [[0, 0.5, 'A', 42], ...suite(4, 1, () => ['basse', 68])] },
  boogie: { nom: 'Boogie', basse: [1, 3, 5, 6, 7, 6, 5, 3], pas: [[0, 0.5, 'A', 48], ...suite(8, 0.5, (i) => ['basse', i % 2 ? 56 : 68])] },
  valse: { nom: 'Valse', pas: [[0, 1, 'B', 64], [1, 0.7, 'A', 38], [2, 0.7, 'A', 38]] },
  ondulant: { nom: 'Arpège', lie: true, arpege: [1, 5, 8, 10, 8, 5], pas: suite(6, 0.5, (i) => ['arpege', i ? 44 : 56]) },
  tenu: { nom: 'Accords tenus', lie: true, pas: [[0, 'tout', 'O', 56], [0, 'tout', 'A', 46]] },
  boite: { nom: 'Boîte à musique', pas: [[0, 1, 'B', 46], ...suite(6, 0.5, () => ['V', 34])] },
  backbeat: { nom: 'Soul', pas: [[0, 1.4, 'B', 70], [1, 0.7, 'a', 58], [2.5, 0.5, 'B', 64], [3, 0.7, 'a', 58]] },
  triolets: { nom: 'Triolets gospel', pas: [...suite(4, 1, () => ['O', 62]), ...suite(12, 1 / 3, (i) => ['A', i % 3 ? 40 : 52])] },
  anticipation: { nom: 'Anticipation', pas: [[0, 1.4, 'B', 68], [1.5, 1.4, 'A', 56], [3.5, 0.5, 'S', 58]] },
  walkup: { nom: 'Walk-up', pas: [[0, 2, 'B', 66], [0, 2, 'A', 54], [2, 1, 'M', 60], [3, 1, 'M', 64]] },
  cloche: { nom: 'Pédale de cloche', pas: [[0, 'tout', 'A', 50], ...suite(4, 1, (i) => ['B', i ? 52 : 64])] },
  marche: { nom: 'Marche lente', pas: [[0, 1.8, 'O', 68], [0, 1.8, 'A', 58], [2, 1.8, 'O', 62], [2, 1.8, 'A', 52]] },
  ascendant: { nom: 'Arpège', lie: true, arpege: [1, 5, 8, 10, 12, 10, 8, 5], pas: suite(8, 0.5, (i) => ['arpege', i ? 44 : 56]) },
  galop: { nom: 'Galop', pas: [[0, 'tout', 'A', 44], ...[0, 1, 2, 3].flatMap((t) => [[t, 0.45, 'O', t % 2 ? 60 : 72], [t + 0.5, 0.2, 'B', 50], [t + 0.75, 0.2, 'B', 54]])] },
  tambours: { nom: 'Tambours', pas: [[0, 'tout', 'A', 50], [0, 0.6, 'O', 80], [1.5, 0.4, 'O', 62], [2, 0.6, 'O', 74], [3, 0.4, 'O', 62], [3.5, 0.4, 'O', 66]] },
  pulsation: { nom: 'Cœur battant', pas: [[0, 'tout', 'O', 60], ...suite(8, 0.5, (i) => ['A', i % 2 ? 40 : 50])] },
  tremolo: { nom: 'Trémolo', pas: [[0, 'tout', 'B', 58], ...suite(16, 0.25, (i) => ['A', i % 4 ? 32 : 42])] },
  loup: { nom: 'Pas de loup', pas: [[0, 0.25, 'B', 62], [1, 0.25, 'A', 46], [2, 0.25, 'F', 58], [3, 0.25, 'A', 46]] },
  habanera: { nom: 'Habanera', pas: [[0, 1.4, 'O', 70], [1, 0.4, 'A', 48], [1.5, 0.4, 'F', 58], [2, 0.9, 'B', 62], [2, 0.6, 'A', 50], [3, 0.8, 'F', 60], [3, 0.6, 'A', 50]] },
  bossa: { nom: 'Bossa nova', pas: [[0, 1.4, 'B', 62], [1.5, 0.4, 'F', 52], [2, 1.4, 'F', 60], [3.5, 0.4, 'B', 52], [0, 0.4, 'A', 48], [1, 0.4, 'A', 44], [2.5, 0.4, 'A', 48], [3.5, 0.4, 'A', 44]] },
  rock: { nom: 'Rock', pas: [...suite(8, 0.5, (i) => ['B', i % 2 ? 58 : 72]), [0, 0.9, 'A', 56], [1.5, 0.4, 'A', 50], [3, 0.4, 'A', 56]] },
  funk: { nom: 'Funk', pas: [[0, 0.4, 'O', 74], [0.75, 0.2, 'B', 54], [1, 0.2, 'A', 58], [1.75, 0.2, 'A', 46], [2.5, 0.4, 'B', 62], [3, 0.2, 'A', 58], [3.5, 0.4, 'F', 56]] },
  tango: { nom: 'Tango', pas: [...suite(4, 1, (i) => ['O', i ? 58 : 72]), ...[0, 1, 2, 3].map((t) => [t, 0.4, 'A', t ? 48 : 58]), [3.5, 0.4, 'S', 60]] },
  tictac: { nom: 'Tic-tac', pas: [[0, 1.8, 'B', 56], [2, 1.8, 'F', 50], ...suite(8, 0.5, (i) => [i % 2 ? 'grave' : 'aigu', i % 2 ? 40 : 48])] },
  cascade: { nom: 'Cascade', lie: true, arpege: [1, 5, 8, 10, 12, 10, 8, 5], pas: suite(16, 0.25, (i) => ['arpege', i % 4 ? 40 : 54]) },
  cinq: { nom: 'Cinq temps', pas: [[0, 1.4, 'O', 72], [1.5, 1.4, 'O', 64], [3, 0.9, 'B', 60], [4, 0.9, 'F', 60], [0, 0.4, 'A', 52], [1.5, 0.4, 'A', 48], [3, 0.4, 'A', 50]] },
  contretemps: { nom: 'Contretemps', pas: [[0, 0.8, 'B', 66], [2, 0.8, 'F', 62], ...[0.5, 1.5, 2.5, 3.5].map((t) => [t, 0.3, 'A', 52])] },
  // Rythmes des grilles à quatre mains. H : basse une octave plus haut.
  ostinato: { nom: 'Ostinato', arpege: [1, 5, 8, 5], pas: [[0, 'tout', 'A', 40], ...suite(8, 0.5, (i) => ['arpege', i ? 48 : 62])] },
  timbales: { nom: 'Timbales', pas: [[0, 'tout', 'A', 48], [0, 0.9, 'O', 72], ...suite(8, 0.5, (i) => ['B', 40 + i * 3]).slice(2)] },
  valsedouce: { nom: 'Valse douce', pas: [[0, 1.9, 'B', 58], [1, 0.7, 'A', 36], [2, 0.7, 'A', 36], [2, 0.9, 'F', 46]] },
  valsejazz: { nom: 'Valse jazz', pas: [[0, 1.4, 'B', 66], [1.5, 0.4, 'A', 52], [2, 0.8, 'A', 48]] },
  clap: { nom: 'Gospel', pas: [[0, 1.3, 'B', 70], [1.5, 1.3, 'H', 62], ...[0.5, 1, 2, 2.5].map((t) => [t, 0.4, 'A', t % 1 ? 46 : 54])] },
  assaut: { nom: 'Assaut', pas: [...suite(8, 0.5, (i) => ['O', i === 0 || i === 3 ? 78 : 58]), [1, 0.3, 'A', 66], [3, 0.3, 'A', 66]] },
  stoptime: { nom: 'Stop-time', pas: [[0, 0.5, 'O', 80], [0, 0.5, 'A', 72]] },
  ballade: { nom: 'Ballade', lie: true, pas: [[0, 1.9, 'B', 56], [2, 1.9, 'F', 48], [0, 'tout', 'A', 42]] },
  shuffle: { nom: 'Shuffle', pas: [...suite(8, 0.5, (i) => [i % 2 ? 'H' : 'B', i % 2 ? 50 : 66]), [1, 0.4, 'A', 58], [3, 0.4, 'A', 58]] },
  quintes: { nom: 'Quintes de cloche', pas: [[0, 0.4, 'Q', 66], [1.5, 0.4, 'Q', 56], [3, 0.4, 'Q', 60]] },
};

// Rangs dans la liste INSTRUMENTS de midi.js.
const [PIANO, PIANO_DOUX, CORDES, CORDES_2, VIBRAPHONE, CLAVECIN, ORGUE_EGLISE, ORGUE_JAZZ, ORGUE_ELEC, PIANO_ELEC, PIANO_FM] = Array(11).keys();

/** Émotions proposées, chacune avec son image. */
export const EMOTIONS = [
  ['noel', 'Noël', '🎄', 'vert'], ['joyeux', 'Joyeux', '😄', 'ambre'], ['drole', 'Drôle', '🤪', 'corail'], ['calme', 'Calme', '🍃', 'vert'],
  ['reveur', 'Rêveur', '💭', 'bleu'], ['romantique', 'Romantique', '❤️', 'corail'], ['triste', 'Triste', '😢', 'bleu'], ['mysterieux', 'Mystérieux', '🔮', 'violet'],
  ['inquietant', 'Inquiétant', '😱', 'violet'], ['dramatique', 'Dramatique', '🎭', 'corail'], ['epique', 'Épique', '⚔️', 'ambre'], ['heroique', 'Héroïque', '🦸', 'bleu'],
  ['voyage', 'Voyage', '🧭', 'vert'], ['jazz', 'Jazz et blues', '🎷', 'violet'],
  ['majestueux', 'Majestueux', '👑', 'ambre'], ['suspense', 'Suspense', '⏱️', 'corail'], ['colere', 'Colère', '😡', 'bleu'],
].map(([cle, titre, icone, couleur]) => ({ cle, titre, icone, couleur }));

export const GRILLES = [
  // Grilles de Noël de Marc, pour quatre mains : l'application joue la partie du bas.
  { id: 'traineau', titre: 'Traîneau en fête', emotion: 'noel', icone: '🛷', ton: 'Do majeur', quintes: 0, temps: 4, tempo: 132, swing: true,
    accords: 'C | C | F | C/E | Dm7 | G7 | C | G7 | C | C7 | F | Fm6 | C/G | A7 | Dm7 G7 | C',
    sures: 'C D E G A', styles: ['stride', 'charleston', 'walking', 'boogie'], fin: 'C', finRemplace: true,
    conseil: 'Commence et termine tes phrases sur do, mi ou sol. Répète un petit motif, puis laisse un silence.' },
  { id: 'paisible', titre: 'Nuit paisible', emotion: 'noel', icone: '🌙', ton: 'Fa majeur', quintes: -1, temps: 3, tempo: 66,
    accords: 'F | F/A | Bb | F/C | Gm7 | C7sus4 | C7 | F | Dm | Dm/C | Bb | Gm7 | F/A | Bbm | F/C | C7',
    sures: 'F G A C D', styles: ['valse', 'ondulant', 'tenu', 'boite'], fin: 'F', finRemplace: true,
    conseil: 'Commence sur do, puis descends doucement : do, la, fa. Joue des notes longues.' },
  { id: 'gospel', titre: 'Noël gospel', emotion: 'noel', icone: '👏', ton: 'Sol majeur', quintes: 1, temps: 4, tempo: 84,
    accords: 'G | Em7 | C | D7sus4 | G/B | Am7 | C/D | D7 | G | G7 | C | Cm6 | G/D | E7 | Am7 | D7',
    sures: 'G A B D E', styles: ['backbeat', 'triolets', 'anticipation', 'walkup'], fin: 'G',
    conseil: 'Répète une phrase de deux mesures en la changeant un peu à chaque fois.' },
  { id: 'carillon', titre: 'Carillon de minuit', emotion: 'noel', icone: '🔔', ton: 'La mineur', quintes: 0, temps: 4, tempo: 100,
    accords: 'Am | Am | G | G | F | F | E7 | E7 | Am | Dm | G7 | C | F | Dm | E7sus4 | E7',
    sures: 'A C D E G', styles: ['cloche', 'marche', 'ascendant', 'quintes'], fin: 'A5',
    conseil: 'Joue dans l’aigu, en notes courtes, comme des cloches. Répète trois ou quatre notes.' },

  // Suites courantes.
  { id: 'promenade', titre: 'La promenade', emotion: 'calme', icone: '🚲', ton: 'Do majeur', quintes: 0, temps: 4, tempo: 88,
    accords: 'C | F | C | G | C | F | G | C', sures: 'C D E G A', styles: ['marche', 'ascendant', 'stride', 'tenu'], fin: 'C',
    conseil: 'Joue seulement les touches blanches. Les touches marquées sonnent toujours bien.' },
  { id: 'quatre', titre: 'Les quatre accords', emotion: 'joyeux', icone: '🎸', ton: 'Do majeur', quintes: 0, temps: 4, tempo: 96,
    accords: 'C | G | Am | F | C | G | Am | F', sures: 'C D E G A', styles: ['anticipation', 'backbeat', 'ascendant', 'tenu'], fin: 'C',
    conseil: 'Des centaines de chansons utilisent ces quatre accords. Invente la tienne.' },
  { id: 'pluie', titre: 'Jour de pluie', emotion: 'triste', icone: '🌧️', ton: 'La mineur', quintes: 0, temps: 4, tempo: 72,
    accords: 'Am | F | C | G | Am | F | G | Am', sures: 'A C D E G', styles: ['ascendant', 'tenu', 'cloche', 'anticipation'], fin: 'Am',
    conseil: 'Joue peu de notes et laisse-les sonner.' },
  { id: 'blues', titre: 'Blues en do', emotion: 'jazz', icone: '🎷', ton: 'Do, blues', quintes: 0, temps: 4, tempo: 112, swing: true,
    accords: 'C7 | F7 | C7 | C7 | F7 | F7 | C7 | C7 | G7 | F7 | C7 | G7', sures: 'C D E G A', styles: ['boogie', 'walking', 'charleston', 'stride'], fin: 'C7',
    conseil: 'Glisse de mi♭ à mi pour la couleur blues. Pose une question, puis réponds-y.' },
  { id: 'jazz', titre: 'Jazz tranquille', emotion: 'jazz', icone: '🎩', ton: 'Do majeur', quintes: 0, temps: 4, tempo: 104, swing: true,
    accords: 'Dm7 | G7 | Cmaj7 | A7 | Dm7 | G7 | Cmaj7 | Cmaj7', sures: 'C D E G A', styles: ['walking', 'charleston', 'stride', 'tenu'], fin: 'Cmaj7',
    conseil: 'Vise une note allumée au début de chaque mesure.' },

  // Grilles par émotion. instrument : le son proposé au départ.

  // Joyeux
  { id: 'fete', titre: 'Jour de fête', emotion: 'joyeux', icone: '🎉', ton: 'Sol majeur', quintes: 1, temps: 4, tempo: 132, instrument: PIANO,
    accords: 'G | C | D7 | G | Em | Am | D7 | G', sures: 'G A B D E',
    styles: ['contretemps', 'stride', 'boogie', 'charleston'], fin: 'G', conseil: 'Sautille : des notes courtes, avec des silences entre elles.' },
  { id: 'plage', titre: 'Vacances à la plage', emotion: 'joyeux', icone: '🏖️', ton: 'Fa majeur', quintes: -1, temps: 4, tempo: 108, instrument: ORGUE_ELEC,
    accords: 'F | Dm | Bb | C7 | F | Dm | Gm C7 | F', sures: 'F G A C D',
    styles: ['contretemps', 'bossa', 'anticipation', 'backbeat'], fin: 'F', conseil: 'Balance-toi et joue entre les temps.' },
  { id: 'cirque', titre: 'Le petit cirque', emotion: 'joyeux', icone: '🎪', ton: 'Do majeur', quintes: 0, temps: 3, tempo: 168, instrument: ORGUE_ELEC,
    accords: 'C | G7 | G7 | C | C | A7 | Dm | G7 | C | C7 | F | Fm | C/G | G7 | C | G7', sures: 'C D E G A',
    styles: ['valse', 'boite', 'ondulant', 'tenu'], fin: 'C', conseil: 'Monte et descends vite, comme un acrobate.' },
  { id: 'humeur', titre: 'Bonne humeur', emotion: 'joyeux', icone: '😀', ton: 'Ré majeur', quintes: 2, temps: 4, tempo: 120, instrument: PIANO,
    accords: 'D | A | Bm | G | D | A | G | A', sures: 'D E F# A B',
    styles: ['backbeat', 'anticipation', 'pulsation', 'ascendant'], fin: 'D', conseil: 'Trouve un petit refrain et répète-le.' },

  // Drôle
  { id: 'canard', titre: 'Le canard maladroit', emotion: 'drole', icone: '🦆', ton: 'Do majeur', quintes: 0, temps: 4, tempo: 120, instrument: CLAVECIN,
    accords: 'C | C | G7 | G7 | C | F | G7 | C', sures: 'C D E G A',
    styles: ['loup', 'stride', 'charleston', 'contretemps'], fin: 'C', conseil: 'Joue exprès une fausse note, puis glisse sur sa voisine.' },
  { id: 'monstre', titre: 'Le monstre gentil', emotion: 'drole', icone: '👾', ton: 'Fa majeur', quintes: -1, temps: 4, tempo: 144, instrument: PIANO,
    accords: 'F | D7 | Gm | C7 | F | F7 | Bb | C7', sures: 'F G A C D',
    styles: ['stride', 'loup', 'boogie', 'walking'], fin: 'F', conseil: 'Une phrase dans le grave, une réponse dans l’aigu.' },

  // Triste
  { id: 'adieu', titre: 'L’adieu', emotion: 'triste', icone: '🥀', ton: 'Mi mineur', quintes: 1, temps: 4, tempo: 60, instrument: CORDES,
    accords: 'Em | D | C | B7 | Em | Am | B7 | Em', sures: 'E G A B D',
    styles: ['tenu', 'ascendant', 'marche', 'cloche'], fin: 'Em', conseil: 'Joue peu de notes et laisse-les s’éteindre.' },
  { id: 'souvenir', titre: 'Vieux souvenir', emotion: 'triste', icone: '📷', ton: 'Ré mineur', quintes: -1, temps: 3, tempo: 84, instrument: PIANO_DOUX,
    accords: 'Dm | Gm | C7 | F | Bb | Gm | A7 | Dm', sures: 'D F G A C',
    styles: ['valse', 'ondulant', 'boite', 'tenu'], fin: 'Dm', conseil: 'Descends pas à pas, sans te presser.' },
  { id: 'seul', titre: 'Seul sous la pluie', emotion: 'triste', icone: '☔', ton: 'Do mineur', quintes: -3, temps: 4, tempo: 64, instrument: PIANO,
    accords: 'Cm | Ab | Eb | Bb | Fm | Cm | Ab | G7', sures: 'C Eb F G Bb',
    styles: ['ascendant', 'tenu', 'pulsation', 'marche'], fin: 'Cm', conseil: 'Tiens une note pendant que les accords changent dessous.' },

  // Dramatique
  { id: 'duel', titre: 'Le duel', emotion: 'dramatique', icone: '🤺', ton: 'Sol mineur', quintes: -2, temps: 4, tempo: 112, instrument: CORDES,
    accords: 'Gm | Eb | Cm | D7 | Gm | Bb | Cm | D7', sures: 'G Bb C D F',
    styles: ['habanera', 'tambours', 'tremolo', 'marche'], fin: 'Gm', conseil: 'Frappe une note, attends, puis réponds plus fort.' },
  { id: 'secret', titre: 'Le terrible secret', emotion: 'dramatique', icone: '🗝️', ton: 'Ré mineur', quintes: -1, temps: 4, tempo: 72, instrument: PIANO,
    accords: 'Dm | Dm/C | Bb | A7 | Gm | Dm/F | Em7b5 | A7', sures: 'D F G A C',
    styles: ['pulsation', 'tenu', 'tremolo', 'marche'], fin: 'Dm', conseil: 'Commence tout bas et monte peu à peu.' },
  { id: 'rideau', titre: 'Rideau rouge', emotion: 'dramatique', icone: '🎭', ton: 'Do mineur', quintes: -3, temps: 4, tempo: 84, instrument: CORDES_2,
    accords: 'Cm | G/B | Bb | F/A | Ab | Cm/G | Fm | G7', sures: 'C D Eb F G',
    styles: ['tremolo', 'marche', 'ascendant', 'tambours'], fin: 'Cm', conseil: 'La basse descend : essaie de monter en même temps.' },

  // Épique
  { id: 'bataille', titre: 'La grande bataille', emotion: 'epique', icone: '⚔️', ton: 'Ré mineur', quintes: -1, temps: 4, tempo: 144, instrument: CORDES,
    accords: 'Dm | Dm | Bb | C | F | C | Bb | A7', sures: 'D F G A C',
    styles: ['galop', 'tambours', 'pulsation', 'marche'], fin: 'D5', conseil: 'Joue de longues notes fières par-dessus le galop.' },
  { id: 'dragon', titre: 'Le vol du dragon', emotion: 'epique', icone: '🐉', ton: 'Mi mineur', quintes: 1, temps: 4, tempo: 132, instrument: CORDES,
    accords: 'Em | C | G | D | Em | C | Am | B7', sures: 'E G A B D',
    styles: ['tambours', 'galop', 'pulsation', 'tremolo'], fin: 'E5', conseil: 'Répète trois notes, puis recommence plus haut.' },
  { id: 'conquete', titre: 'Au sommet du monde', emotion: 'epique', icone: '🏔️', ton: 'La mineur', quintes: 0, temps: 4, tempo: 120, instrument: CORDES_2,
    accords: 'Am | F | C | G | Am | F | Dm | G', sures: 'A C D E G',
    styles: ['pulsation', 'tambours', 'galop', 'ascendant'], fin: 'Am', conseil: 'Commence dans le grave et grimpe d’un tour à l’autre.' },
  { id: 'tempete', titre: 'Navire dans la tempête', emotion: 'epique', icone: '🌊', ton: 'Do mineur', quintes: -3, temps: 3, tempo: 138, instrument: CORDES,
    accords: 'Cm | Cm | Ab | Bb | Cm | Fm | Ab | G7', sures: 'C Eb F G Bb',
    styles: ['galop', 'pulsation', 'valse', 'tremolo'], fin: 'C5', conseil: 'Fais des vagues : monte, puis redescends.' },

  // Héroïque
  { id: 'heros', titre: 'L’arrivée du héros', emotion: 'heroique', icone: '🦸', ton: 'Do majeur', quintes: 0, temps: 4, tempo: 116, instrument: CORDES,
    accords: 'C | Bb | F | C | Am | F | G | C', sures: 'C D E G A',
    styles: ['tambours', 'marche', 'galop', 'pulsation'], fin: 'C', conseil: 'Do, sol, do : les grands sauts font les héros.' },
  { id: 'etoiles', titre: 'Voyage dans les étoiles', emotion: 'heroique', icone: '🚀', ton: 'Ré majeur', quintes: 2, temps: 4, tempo: 104, instrument: CORDES_2,
    accords: 'D | E | D | E | G | A | D | D', sures: 'D E F# A B',
    styles: ['pulsation', 'ascendant', 'tenu', 'tambours'], fin: 'D', conseil: 'Des notes longues et hautes, comme une fusée qui s’éloigne.' },
  { id: 'victoire', titre: 'Victoire !', emotion: 'heroique', icone: '🏆', ton: 'Sol majeur', quintes: 1, temps: 4, tempo: 126, instrument: ORGUE_EGLISE,
    accords: 'G | D/F# | Em | C | G/B | C | D7sus4 | D7', sures: 'G A B D E',
    styles: ['marche', 'pulsation', 'tambours', 'backbeat'], fin: 'G', conseil: 'Termine chaque phrase sur sol, bien fort.' },

  // Inquiétant
  { id: 'maison', titre: 'La maison hantée', emotion: 'inquietant', icone: '🏚️', ton: 'La mineur', quintes: 0, temps: 4, tempo: 92, instrument: CLAVECIN,
    accords: 'Am | Bb | Am | E7 | Am | Bdim | E7 | Am', sures: 'A C D E F',
    styles: ['loup', 'tremolo', 'cloche', 'tenu'], fin: 'Am', conseil: 'Avance à pas de loup, puis arrête-toi d’un coup.' },
  { id: 'fantomes', titre: 'La valse des fantômes', emotion: 'inquietant', icone: '👻', ton: 'Mi mineur', quintes: 1, temps: 3, tempo: 144, instrument: ORGUE_EGLISE,
    accords: 'Em | Cm | Em | B7 | Am | F#dim7 | B7 | Em', sures: 'E G A B C',
    styles: ['valse', 'boite', 'tenu', 'tremolo'], fin: 'Em', conseil: 'Deux touches voisines ensemble, ça fait grincer la porte.' },
  { id: 'noir', titre: 'Seul dans le noir', emotion: 'inquietant', icone: '🔦', ton: 'Do mineur', quintes: -3, temps: 4, tempo: 96, instrument: CORDES,
    accords: 'Cm | Cm | Db | Cm | Fm | Db | G7 | Cm', sures: 'C Eb F G Ab',
    styles: ['tremolo', 'loup', 'pulsation', 'tenu'], fin: 'Cm', conseil: 'Joue tout doucement dans le grave, puis surprends.' },

  // Mystérieux
  { id: 'foret', titre: 'La forêt enchantée', emotion: 'mysterieux', icone: '🌲', ton: 'Ré dorien', quintes: 0, temps: 4, tempo: 84, instrument: VIBRAPHONE,
    accords: 'Dm | G | Dm | G | F | C | G | Dm', sures: 'D F G A C',
    styles: ['ascendant', 'boite', 'cloche', 'tenu'], fin: 'Dm', conseil: 'Saute de deux en deux sur les touches marquées.' },
  { id: 'ocean', titre: 'Au fond de l’océan', emotion: 'mysterieux', icone: '🐙', ton: 'Mi mineur', quintes: 1, temps: 4, tempo: 66, instrument: CORDES_2,
    accords: 'Cmaj7 | D | Cmaj7 | D | Bm7 | Em | Cmaj7 | D', sures: 'E G A B D',
    styles: ['ascendant', 'tenu', 'boite', 'pulsation'], fin: 'Em', conseil: 'Laisse flotter chaque note avant la suivante.' },
  { id: 'temple', titre: 'Le temple oublié', emotion: 'mysterieux', icone: '🏛️', ton: 'Mi phrygien', quintes: 0, temps: 4, tempo: 76, instrument: ORGUE_EGLISE,
    accords: 'Em | F | Em | F | Am | G | F | Em', sures: 'E F G A B',
    styles: ['cloche', 'tenu', 'quintes', 'tambours'], fin: 'E5', conseil: 'Tourne autour du mi : fa, mi, sol, mi.' },

  // Romantique
  { id: 'balcon', titre: 'Sous le balcon', emotion: 'romantique', icone: '🌹', ton: 'Fa majeur', quintes: -1, temps: 3, tempo: 92, instrument: CORDES,
    accords: 'F | Dm | Gm | C7 | F | A7 | Bb | C7', sures: 'F G A C D',
    styles: ['valse', 'ondulant', 'tenu', 'boite'], fin: 'F', conseil: 'Chante la mélodie dans ta tête avant de la jouer.' },
  { id: 'lettre', titre: 'La lettre d’amour', emotion: 'romantique', icone: '💌', ton: 'Mi♭ majeur', quintes: -3, temps: 4, tempo: 72, instrument: PIANO_DOUX,
    accords: 'Eb | Bb/D | Cm | Ab | Eb/G | Fm7 | Bb7sus4 | Bb7', sures: 'Eb F G Bb C',
    styles: ['ascendant', 'anticipation', 'tenu', 'backbeat'], fin: 'Eb', conseil: 'Les touches noires sont tes amies : essaie mi bémol et si bémol.' },
  { id: 'rio', titre: 'Un soir à Rio', emotion: 'romantique', icone: '🌴', ton: 'Do majeur', quintes: 0, temps: 4, tempo: 126, instrument: PIANO_ELEC,
    accords: 'Cmaj7 | Cmaj7 | D7 | D7 | Dm7 | G7 | Cmaj7 | G7sus4', sures: 'C D E G A',
    styles: ['bossa', 'anticipation', 'charleston', 'tenu'], fin: 'Cmaj7', conseil: 'Reste léger : deux ou trois notes, puis un silence.' },

  // Rêveur
  { id: 'nuages', titre: 'Dans les nuages', emotion: 'reveur', icone: '☁️', ton: 'Sol majeur', quintes: 1, temps: 4, tempo: 66, instrument: PIANO_ELEC,
    accords: 'Gmaj7 | Cmaj7 | Gmaj7 | Cmaj7 | Em7 | Bm7 | Cmaj7 | D7sus4', sures: 'G A B D E',
    styles: ['tenu', 'ascendant', 'boite', 'bossa'], fin: 'Gmaj7', conseil: 'Rien ne presse. Écoute chaque note jusqu’au bout.' },
  { id: 'lune', titre: 'Marcher sur la Lune', emotion: 'reveur', icone: '🌕', ton: 'La mineur', quintes: 0, temps: 4, tempo: 70, instrument: PIANO_FM,
    accords: 'Fmaj7 | G | Em7 | Am | Fmaj7 | G | Am | Am', sures: 'A C D E G',
    styles: ['boite', 'ascendant', 'tenu', 'pulsation'], fin: 'Am', conseil: 'Fais de grands sauts lents, comme sans gravité.' },
  { id: 'fee', titre: 'La berceuse de la fée', emotion: 'reveur', icone: '🧚', ton: 'Ré majeur', quintes: 2, temps: 3, tempo: 80, instrument: VIBRAPHONE,
    accords: 'D | A/C# | Bm | F#m | G | D/F# | Em7 | A7', sures: 'D E F# A B',
    styles: ['boite', 'ondulant', 'valse', 'tenu'], fin: 'D', conseil: 'Joue dans l’aigu, du bout des doigts.' },

  // Calme
  { id: 'matin', titre: 'Matin tranquille', emotion: 'calme', icone: '🌅', ton: 'Do majeur', quintes: 0, temps: 4, tempo: 72, instrument: PIANO_DOUX,
    accords: 'C | Em | F | C | F | C/E | Dm7 | G', sures: 'C D E G A',
    styles: ['ascendant', 'tenu', 'marche', 'boite'], fin: 'C', conseil: 'Respire entre les phrases.' },
  { id: 'lac', titre: 'Le grand lac', emotion: 'calme', icone: '🏞️', ton: 'La majeur', quintes: 3, temps: 3, tempo: 76, instrument: CORDES_2,
    accords: 'A | E | F#m | D | A | E | D | A', sures: 'A B C# E F#',
    styles: ['ondulant', 'tenu', 'boite', 'valse'], fin: 'A', conseil: 'Une vague monte, une vague descend.' },

  // Voyage
  { id: 'caravane', titre: 'La caravane', emotion: 'voyage', icone: '🐪', ton: 'Ré oriental', quintes: -2, temps: 4, tempo: 100, instrument: CLAVECIN,
    accords: 'D | Eb | D | Eb | Gm | Cm | Eb | D', sures: 'D Eb F# G A',
    styles: ['habanera', 'tambours', 'loup', 'cloche'], fin: 'D', conseil: 'Mi bémol, puis fa dièse : c’est ce grand pas qui sent le désert.' },
  { id: 'espagne', titre: 'Feu d’Espagne', emotion: 'voyage', icone: '💃', ton: 'La mineur', quintes: 0, temps: 4, tempo: 126, instrument: PIANO,
    accords: 'Am | G | F | E | Am | G | F | E', sures: 'A B C D E',
    styles: ['habanera', 'galop', 'marche', 'tremolo'], fin: 'Am', conseil: 'Descends avec la basse : la, sol, fa, mi.' },
  { id: 'cowboy', titre: 'Le cow-boy solitaire', emotion: 'voyage', icone: '🤠', ton: 'Mi mineur', quintes: 1, temps: 4, tempo: 120, instrument: PIANO,
    accords: 'Em | G | D | A | C | G | D | Em', sures: 'E G A B D',
    styles: ['galop', 'anticipation', 'contretemps', 'ascendant'], fin: 'Em', conseil: 'Une longue note, comme un cri dans la plaine.' },
  { id: 'cerisiers', titre: 'Le jardin des cerisiers', emotion: 'voyage', icone: '🌸', ton: 'La, gamme japonaise', quintes: 0, temps: 4, tempo: 70, instrument: VIBRAPHONE,
    accords: 'Am | F | Am | E5 | Dm | Am | F | Am', sures: 'A B C E F',
    styles: ['boite', 'cloche', 'ascendant', 'tenu'], fin: 'A5', conseil: 'Avec la, si, do, mi et fa seulement, tu es au Japon.' },

  // Suspense
  { id: 'mission', titre: 'Mission secrète', emotion: 'suspense', icone: '🕶️', ton: 'Sol mineur, à 5 temps', quintes: -2, temps: 5, tempo: 160, instrument: PIANO,
    accords: 'Gm | Gm | Cm | Gm | Eb | D7 | Gm | D7', sures: 'G Bb C D F',
    styles: ['cinq', 'pulsation', 'tenu', 'loup'], fin: 'Gm', conseil: 'Cinq temps par mesure : compte 1-2-3, 1-2.' },
  { id: 'poursuite', titre: 'La poursuite', emotion: 'suspense', icone: '🏃', ton: 'Mi mineur', quintes: 1, temps: 4, tempo: 168, instrument: PIANO,
    accords: 'Em | Em | Am | Em | C | D | B7 | B7', sures: 'E G A B D',
    styles: ['rock', 'galop', 'walking', 'pulsation'], fin: 'E5', conseil: 'Cours ! Des notes rapides, puis un arrêt net.' },
  { id: 'horloge', titre: 'L’horloge arrêtée', emotion: 'suspense', icone: '🕰️', ton: 'Fa mineur', quintes: -4, temps: 4, tempo: 60, instrument: CLAVECIN,
    accords: 'Fm | Db | Bbm | C7 | Fm | Db | Gm7b5 | C7', sures: 'F G Ab Bb C',
    styles: ['tictac', 'loup', 'boite', 'tenu'], fin: 'Fm', conseil: 'Joue sur le tic, tais-toi sur le tac.' },

  // Colère
  { id: 'volcan', titre: 'Le volcan', emotion: 'colere', icone: '🌋', ton: 'Mi mineur', quintes: 1, temps: 4, tempo: 138, instrument: PIANO,
    accords: 'E5 | G5 | A5 | E5 | C5 | D5 | E5 | B5', sures: 'E G A B D',
    styles: ['rock', 'galop', 'tambours', 'pulsation'], fin: 'E5', conseil: 'Tape fort, à deux notes en même temps.' },
  { id: 'dispute', titre: 'La grosse dispute', emotion: 'colere', icone: '😡', ton: 'Ré mineur', quintes: -1, temps: 4, tempo: 152, instrument: ORGUE_JAZZ,
    accords: 'Dm Gm | A7 Dm | Bb Gm | A7 | Dm C | Bb A7 | Gm A7 | Dm', sures: 'D F G A C',
    styles: ['tambours', 'marche', 'contretemps', 'rock'], fin: 'Dm', conseil: 'Main grave contre main aiguë : elles se coupent la parole.' },
  { id: 'orage', titre: 'Coup de tonnerre', emotion: 'colere', icone: '⛈️', ton: 'Si mineur', quintes: 2, temps: 4, tempo: 108, instrument: ORGUE_EGLISE,
    accords: 'Bm | G | Em | F#7 | Bm | A | G | F#7', sures: 'B D E F# A',
    styles: ['tremolo', 'rock', 'tambours', 'marche'], fin: 'B5', conseil: 'Des grappes de notes graves pour le tonnerre, des notes hautes pour l’éclair.' },

  // Majestueux
  { id: 'roi', titre: 'L’entrée du roi', emotion: 'majestueux', icone: '👑', ton: 'Ré majeur', quintes: 2, temps: 4, tempo: 80, instrument: ORGUE_EGLISE,
    accords: 'D A | Bm F#m | G D | Em A7 | D G | A Bm | Em A7sus4 | D', sures: 'D E F# A B',
    styles: ['marche', 'tenu', 'tambours', 'ascendant'], fin: 'D', conseil: 'Marche lentement sur les touches, la tête haute.' },
  { id: 'aigle', titre: 'L’aigle au-dessus des plaines', emotion: 'majestueux', icone: '🦅', ton: 'Si♭ majeur', quintes: -2, temps: 3, tempo: 88, instrument: CORDES,
    accords: 'Bb | Eb | Bb/D | Eb | Gm | F | Eb | F7', sures: 'Bb C D F G',
    styles: ['ondulant', 'valse', 'tenu', 'cascade'], fin: 'Bb', conseil: 'Une longue note qui plane, puis un petit virage.' },
  { id: 'cathedrale', titre: 'La cathédrale', emotion: 'majestueux', icone: '⛪', ton: 'Do mineur', quintes: -3, temps: 4, tempo: 66, instrument: ORGUE_EGLISE,
    accords: 'Cm | Fm | Bb | Eb | Ab | Fm | G7sus4 | G7', sures: 'C Eb F G Bb',
    styles: ['cascade', 'tenu', 'marche', 'cloche'], fin: 'C', conseil: 'Laisse l’écho remplir la pièce avant de continuer.' },

  // Encore
  { id: 'robot', titre: 'Le robot en panne', emotion: 'drole', icone: '🤖', ton: 'Do, gamme par tons', quintes: 0, temps: 4, tempo: 126, instrument: PIANO_FM,
    accords: 'Caug | Daug | Caug | Daug | Caug | Baug | Bbaug | Caug', sures: 'C D E F# G#',
    styles: ['tictac', 'contretemps', 'rock', 'loup'], fin: 'Caug', conseil: 'Saute sur les touches marquées : tout sonne bizarre, et c’est voulu.' },
  { id: 'pingouins', titre: 'La danse des pingouins', emotion: 'drole', icone: '🐧', ton: 'La majeur', quintes: 3, temps: 4, tempo: 138, swing: true, instrument: VIBRAPHONE,
    accords: 'A | F#7 | B7 | E7 | A | F#7 | B7 E7 | A', sures: 'A B C# E F#',
    styles: ['stride', 'charleston', 'contretemps', 'boite'], fin: 'A', conseil: 'Se dandiner : deux notes voisines, encore et encore.' },
  { id: 'araignee', titre: 'L’araignée au plafond', emotion: 'inquietant', icone: '🕷️', ton: 'Si diminué', quintes: 0, temps: 4, tempo: 80, instrument: VIBRAPHONE,
    accords: 'Bdim7 | Bdim7 | Am | Am | Bdim7 | Ddim7 | E7 | Am', sures: 'A B C D E',
    styles: ['cascade', 'loup', 'tictac', 'tremolo'], fin: 'Am', conseil: 'Grimpe touche par touche, puis laisse-toi tomber.' },
  { id: 'vikings', titre: 'Le bateau des Vikings', emotion: 'epique', icone: '🛡️', ton: 'Ré dorien', quintes: 0, temps: 3, tempo: 120, instrument: CORDES_2,
    accords: 'D5 | C | D5 | C | F | G | Am | D5', sures: 'D F G A C',
    styles: ['tambours', 'galop', 'valse', 'cascade'], fin: 'D5', conseil: 'Rame en cadence : une note forte à chaque mesure.' },
  { id: 'pirates', titre: 'Les pirates à l’abordage', emotion: 'heroique', icone: '⚓', ton: 'La mineur', quintes: 0, temps: 3, tempo: 168, instrument: CORDES,
    accords: 'Am | Am | G | Am | C | G | Dm | E7 | F | C | Dm | Am | F | C | E7 | Am', sures: 'A C D E G',
    styles: ['galop', 'valse', 'tambours', 'pulsation'], fin: 'A5', conseil: 'Rebondis comme sur les vagues : longue-courte, longue-courte.' },
  { id: 'sorciere', titre: 'La potion de la sorcière', emotion: 'mysterieux', icone: '🧪', ton: 'Do lydien', quintes: 1, temps: 4, tempo: 96, instrument: CLAVECIN,
    accords: 'C | D | C | D | Em | D | Bm | C', sures: 'C D E F# G',
    styles: ['tictac', 'cascade', 'boite', 'habanera'], fin: 'C', conseil: 'Essaie do puis fa dièse : c’est l’ingrédient magique.' },
  { id: 'train', titre: 'Le train de nuit', emotion: 'jazz', icone: '🚂', ton: 'Sol, blues', quintes: 1, temps: 4, tempo: 152, swing: true, instrument: PIANO,
    accords: 'G7 | G7 | G7 | G7 | C7 | C7 | G7 | G7 | D7 | C7 | G7 | D7', sures: 'G A B D E',
    styles: ['boogie', 'rock', 'walking', 'stride'], fin: 'G7', conseil: 'Répète deux notes très vite : c’est le sifflet du train.' },
  { id: 'funk', titre: 'Ça groove', emotion: 'jazz', icone: '🕺', ton: 'Ré dorien', quintes: 0, temps: 4, tempo: 100, instrument: ORGUE_JAZZ,
    accords: 'Dm7 | G7 | Dm7 | G7 | Dm7 | G7 | Bbmaj7 | A7sus4', sures: 'D F G A C',
    styles: ['funk', 'backbeat', 'bossa', 'contretemps'], fin: 'Dm7', conseil: 'Peu de notes, bien placées. Le silence fait danser.' },
  { id: 'irlande', titre: 'La fête au village', emotion: 'voyage', icone: '🍀', ton: 'Ré mixolydien', quintes: 1, temps: 3, tempo: 176, instrument: PIANO,
    accords: 'D | D | C | C | D | D | C | D | G | D | C | C | G | D | C | D', sures: 'D E G A B',
    styles: ['valse', 'ondulant', 'cascade', 'quintes'], fin: 'D5', conseil: 'Tourne vite sur trois ou quatre notes, sans t’arrêter.' },
  { id: 'tango', titre: 'Tango rouge', emotion: 'dramatique', icone: '🌶️', ton: 'La mineur', quintes: 0, temps: 4, tempo: 116, instrument: PIANO,
    accords: 'Am | Am | E7 | E7 | Dm | Am | B7 | E7', sures: 'A B C D E',
    styles: ['tango', 'habanera', 'marche', 'loup'], fin: 'Am', conseil: 'Avance, avance, puis arrête-toi avec fierté.' },
  { id: 'feu', titre: 'Autour du feu', emotion: 'calme', icone: '🔥', ton: 'Sol majeur', quintes: 1, temps: 4, tempo: 84, instrument: PIANO_ELEC,
    accords: 'G | G/B | C | G | Em7 | C | D7sus4 | G', sures: 'G A B D E',
    styles: ['cascade', 'ascendant', 'backbeat', 'tenu'], fin: 'G', conseil: 'Raconte une histoire : une phrase, une pause.' },
  { id: 'bulles', titre: 'Les bulles de savon', emotion: 'reveur', icone: '🎈', ton: 'Fa lydien', quintes: 0, temps: 3, tempo: 96, instrument: VIBRAPHONE,
    accords: 'Fmaj7 | G | Fmaj7 | G | Em7 | Am7 | Dm7 | G', sures: 'F G A B D',
    styles: ['cascade', 'boite', 'ondulant', 'valse'], fin: 'Fmaj7', conseil: 'Des notes légères et hautes, qui éclatent aussitôt.' },

  // Jazz et blues
  { id: 'minuit-blues', titre: 'Le blues de minuit', emotion: 'jazz', icone: '🌃', ton: 'La mineur', quintes: 0, temps: 4, tempo: 88, swing: true, instrument: ORGUE_JAZZ,
    accords: 'Am7 | Dm7 | Am7 | Am7 | Dm7 | Dm7 | Am7 | Am7 | F7 | E7 | Am7 | E7', sures: 'A C D E G',
    styles: ['walking', 'charleston', 'boogie', 'tenu'], fin: 'Am7', conseil: 'Pose une question en deux mesures, réponds dans les deux suivantes.' },
  { id: 'detective', titre: 'Le détective', emotion: 'jazz', icone: '🕵️', ton: 'Do mineur', quintes: -3, temps: 4, tempo: 104, swing: true, instrument: VIBRAPHONE,
    accords: 'Cm6 | Fm6 | Cm6 | G7 | Cm6 | Ab7 | G7 | Cm6', sures: 'C D Eb F G',
    styles: ['walking', 'charleston', 'loup', 'stride'], fin: 'Cm6', conseil: 'Glisse de fa à fa dièse, puis sol, comme un espion.' },
  ...QUATRE_MAINS.map((g) => ({ ...g, instrument: { CORDES, CORDES_2, ORGUE_JAZZ, ORGUE_ELEC }[g.instrument] })),
].map((g) => {
  if (g.sections) return partie(g);
  const cases = lireCases(g.accords);
  return { ...g, cases, sures: g.sures.split(' ').map(classe), longueur: cases.length * g.temps };
});

function lireCases(texte) { return texte.split('|').map((m) => m.trim().split(/\s+/).map(lireAccord)); }

/**
 * Grille à quatre mains : la grille à jouer pour une section (null : en entier), avec les accords simples ou enrichis.
 * pages : ce que l'écran montre à la fois, [{ nom, de, a, sures, quintes }], en mesures. Les autres grilles sont rendues telles quelles.
 */
export function partie(grille, { section = null, riche = false } = {}) {
  if (!grille?.sections) return grille;
  const choisies = (section === null ? grille.ordre : [section]).map((i) => grille.sections[i]);
  const pages = [];
  const cases = [];
  const cibles = [];
  for (const s of choisies) {
    const de = cases.length;
    cases.push(...lireCases(riche ? s.riches : s.accords));
    cibles.push(...s.cibles.split('|').map((m) => m.trim().split(/\s+/).map((c) => c.split('.'))));
    pages.push({ nom: s.nom, de, a: cases.length, sures: s.sures.split(' ').map(classe), quintes: s.quintes });
  }
  const { fin } = choisies.at(-1);
  const dernier = cases.at(-1);
  return {
    ...grille, cases, cibles, pages, fin, sures: pages[0].sures, quintes: pages[0].quintes, longueur: cases.length * grille.temps,
    finRemplace: dernier.length === 1 && dernier[0].racine === lireAccord(fin).racine,
  };
}

/** Les deux notes qui disent l'accord : la tierce, puis la septième, la sixte ou la quinte. En lettres. */
export function ciblesDe(accord) {
  const a = accord.intervalles;
  const tierce = a.find((i) => i >= 2 && i <= 5) ?? 0;
  const autre = a.find((i) => i >= 9 && i <= 11) ?? quinteDe(accord);
  const noms = nomsAccord(accord, 'lettres');
  return [tierce, autre].map((i) => noms[a.indexOf(i)].replace('♭', 'b').replace('♯', '#'));
}
/** Nom d'une note écrite en lettres, dans le système voulu. */
export const nomLettre = (n, systeme) => (systeme === 'lettres' ? n[0] : SOLFEGE[LETTRES.indexOf(n[0])]) + n.slice(1).replace('b', '♭').replace('#', '♯');

/** Suite des accords dans le temps : [{ debut, fin, accord }]. */
export const segments = (grille) => grille.cases.flatMap((accords, i) => {
  const duree = grille.temps / accords.length;
  const ecrites = grille.cibles?.[i];
  // La feuille vise l'accord simple : si la version enrichie en met deux dans la mesure, chacun a ses propres notes.
  return accords.map((accord, k) => ({
    debut: i * grille.temps + k * duree, fin: i * grille.temps + (k + 1) * duree, accord, mesure: i,
    cibles: (accords.length === ecrites?.length ? ecrites[k] : null) ?? ciblesDe(accord),
  }));
});

const placer = (pc, bas) => bas + mod(pc - bas, 12);
export const voix = (accord, bas = 50) => {
  // Neuvième, treizième : la main droite joue la tierce, la septième (ou la quinte) et la tension ; la basse suffit pour la fondamentale.
  const tension = accord.intervalles.find((i) => i > 12);
  if (tension) {
    const corps = accord.intervalles.filter((i) => i > 0 && i < 12);
    const garde = (corps.length > 2 ? corps.filter((i) => i !== 7) : corps).map((i) => placer(accord.racine + i, bas));
    let haute = placer(accord.racine + tension, bas);
    if (garde.some((m) => Math.abs(m - haute) === 1)) haute += 12; // jamais un frottement serré
    return [...garde, haute].sort((a, b) => a - b);
  }
  // Quatre notes : la quinte n'apporte rien, la basse la fait déjà entendre.
  const garde = accord.intervalles.length > 3 ? accord.intervalles.filter((i) => i !== 7) : accord.intervalles;
  return garde.map((i) => placer(accord.racine + i, bas)).sort((a, b) => a - b);
};

const quinteDe = (accord) => [6, 8].find((i) => accord.intervalles.includes(i)) ?? 7;

/** Degré 1 à 12 de l'accord, à partir d'une fondamentale placée. */
function degre(accord, racine, d) {
  const quinte = quinteDe(accord);
  const tierce = accord.intervalles.find((i) => i >= 2 && i <= 5) ?? quinte;
  return racine + { 1: 0, 3: tierce, 5: quinte, 6: 9, 7: 10, 8: 12, 10: 12 + tierce, 12: 12 + quinte }[d];
}

/** Les deux dernières notes de la gamme avant la basse de l'accord suivant. */
function montee(grille, depuis, vers) {
  const gamme = [0, 2, 4, 5, 7, 9, 11].map((n) => mod(n + grille.quintes * 7, 12));
  let but = placer(vers, 31);
  if (Math.abs(but + 12 - depuis) < Math.abs(but - depuis)) but += 12;
  const sens = but > depuis || but === depuis ? -1 : 1;
  const notes = [];
  for (let n = but + sens; notes.length < 2; n += sens) if (gamme.includes(mod(n, 12))) notes.unshift(n);
  return notes;
}

export const swinguer = (t) => { const n = Math.floor(t + 1e-9); return Math.abs(t - n - 0.5) < 1e-6 ? n + 2 / 3 : t; };

/** Accompagnement d'un tour complet : [{ debut, duree, midi, velocite }], en temps. */
export function accompagner(grille, cleStyle, { dernier = false } = {}) {
  const style = STYLES[cleStyle];
  const liste = segments(grille);
  const notes = [];
  const ajouter = (debut, duree, midis, velocite) => { for (const midi of [].concat(midis)) notes.push({ debut, duree, midi, velocite }); };
  const nb = grille.cases.length - (dernier && grille.finRemplace ? 1 : 0);
  for (let mesure = 0; mesure < nb; mesure++) {
    const debutMesure = mesure * grille.temps;
    const { quintes } = grille.pages?.find((p) => mesure < p.a) ?? grille;
    for (const [temps, longueur, quoi, force] of style.pas) {
      if (temps >= grille.temps) continue;
      const t = debutMesure + temps;
      const k = liste.findIndex((s) => t < s.fin - 1e-6);
      const { accord, debut, fin } = liste[k];
      const suivant = liste[(k + 1) % liste.length].accord;
      const t1 = grille.swing ? swinguer(t) : t;
      const bout = longueur === 'tout' ? fin : Math.min(t + longueur, quoi === 'S' ? Infinity : fin);
      const duree = Math.max(0.1, (style.lie && quoi === 'arpege' ? fin : grille.swing ? swinguer(bout) : bout) - t1 - 0.04);
      const basse = placer(accord.basse, 31);
      const rang = Math.round((t - debut) / (longueur === 'tout' ? 1 : longueur));
      switch (quoi) {
        case 'B': ajouter(t1, duree, basse, force); break;
        case 'O': ajouter(t1, duree, [basse, basse + 12], force); break;
        case 'H': ajouter(t1, duree, basse + 12, force); break;
        case 'A': ajouter(t1, duree, voix(accord), force); break;
        case 'a': {
          const v = voix(accord);
          ajouter(t1 - 0.12, 0.1, v[1] - 1, force - 16);
          ajouter(t1, duree, v, force);
          break;
        }
        case 'S': ajouter(t1, duree, voix(suivant), force); break;
        case 'F': ajouter(t1, duree, placer(accord.racine + quinteDe(accord), 31), force); break;
        case 'aigu': ajouter(t1, duree * 0.5, voix(accord, 55).at(-1), force); break;
        case 'grave': ajouter(t1, duree * 0.5, voix(accord, 55)[0], force); break;
        case 'V': ajouter(t1, duree, voix(accord, 55), force); break;
        case 'Q': { const r = placer(accord.racine, 45); ajouter(t1, duree, [r, r + quinteDe(accord)], force); break; }
        case 'M': ajouter(t1, duree, montee({ quintes }, basse, suivant.basse)[temps - (grille.temps - 2)], force); break;
        case 'basse': {
          const d = style.basse[rang % style.basse.length];
          // Accord renversé : la basse part de la note demandée et remonte dans l'accord.
          const r = placer(accord.racine, 31);
          const n = d === 1 ? basse : degre(accord, r, d);
          ajouter(t1, duree, d !== 1 && accord.renverse && n <= basse ? n + 12 : n, force);
          break;
        }
        case 'arpege': {
          const d = style.arpege[rang % style.arpege.length];
          ajouter(t1, duree, d === 1 ? placer(accord.basse, 36) : degre(accord, placer(accord.racine, 36), d), force);
          break;
        }
        default: throw new Error(`Style ${cleStyle} : pas « ${quoi} » inconnu`);
      }
    }
  }
  // Une même touche ne peut pas être tenue deux fois : la suivante coupe la précédente.
  notes.sort((a, b) => a.debut - b.debut || a.midi - b.midi);
  const derniere = new Map();
  const propres = notes.filter((n) => {
    const p = derniere.get(n.midi);
    if (p && n.debut - p.debut < 0.02) { p.duree = Math.max(p.duree, n.duree); return false; }
    if (p && p.debut + p.duree > n.debut - 0.03) p.duree = Math.max(0.05, n.debut - p.debut - 0.03);
    derniere.set(n.midi, n);
    return true;
  });
  return propres;
}

/** Accord final tenu, avec sa basse en octave. */
export function accordFinal(grille, debut) {
  const accord = lireAccord(grille.fin);
  const basse = placer(accord.basse, 31);
  return [basse, basse + 12, ...voix(accord)].filter((m, i, l) => l.indexOf(m) === i)
    .map((midi, i) => ({ debut: debut + i * 0.06, duree: grille.temps - 0.4, midi, velocite: 58 }));
}

/**
 * Partie du haut improvisée par l'application quand l'étudiant joue en bas. Aucun air connu : des phrases de deux mesures
 * qui se posent sur les notes à viser, reliées par des notes qui sonnent toujours bien, puis un silence.
 */
export function improviser(grille, { dernier = false } = {}) {
  const notes = [];
  const liste = segments(grille);
  const nb = grille.cases.length - (dernier && grille.finRemplace ? 1 : 0);
  const pres = (pc, de, bas = 67, haut = 88) => [0, 1, 2].map((o) => placer(pc, bas) + 12 * o).filter((m) => m <= haut)
    .reduce((a, b) => (Math.abs(b - de) < Math.abs(a - de) ? b : a));
  const ajouter = (debut, duree, midi, velocite) => notes.push({ debut: grille.swing ? swinguer(debut) : debut, duree, midi, velocite });
  let ici = 74;
  const { temps } = grille;
  for (let m = 0; m < nb; m++) {
    const page = grille.pages?.find((p) => m < p.a) ?? grille;
    const s = liste.filter((x) => x.mesure === m);
    const suivant = liste.find((x) => x.mesure === (m + 1) % grille.cases.length);
    const t = m * temps;
    const phrase = m % 4;
    const but = pres(classe(s[0].cibles[m % 2]), phrase === 0 ? 76 : ici);
    if (phrase === 3) { ajouter(t, temps - 0.6, but, 58); ici = but; continue; }
    ajouter(t, phrase === 1 ? temps / 2 - 0.1 : 0.9, but, 64);
    ici = but;
    const milieu = s[1] ?? s[0];
    const place = s[1] ? temps / 2 : phrase === 1 ? temps / 2 : 1;
    const seconde = pres(classe(milieu.cibles[(m + 1) % 2]), ici + 2);
    ajouter(t + place, Math.max(0.4, temps - place - 1.1), seconde, 56);
    ici = seconde;
    // Deux croches qui marchent vers la note à viser suivante.
    const vers = pres(classe(suivant.cibles[(m + 1) % 2]), ici);
    const pas = [];
    const sens = vers > 80 || (vers > 71 && vers >= ici) ? -1 : 1; // par en dessous si on monte, en restant dans le registre
    for (let n = vers + sens; pas.length < 2; n += sens) if (page.sures.includes(mod(n, 12))) pas.unshift(n);
    if (temps - place > 1.01) pas.forEach((n, i) => { ajouter(t + temps - 1 + i * 0.5, 0.42, n, 48); ici = n; });
  }
  return notes.sort((a, b) => a.debut - b.debut);
}

export const nomsSures = (grille, systeme) => grille.sures.map((pc) => nomNote(60 + pc, grille.quintes, systeme));

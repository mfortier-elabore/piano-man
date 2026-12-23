// Grilles d'improvisation : suites d'accords, styles d'accompagnement et notes conseillées.
//
// Pour ajouter une grille, copier une entrée de GRILLES :
//   accords    une mesure entre chaque « | » ; deux accords dans une mesure se la partagent
//   temps      nombre de noires par mesure (3 ou 4) ; swing : croches longue-courte
//   sures      notes qui sonnent bien partout ; styles : clés de STYLES, le premier est proposé
//   fin        accord tenu à la fin ; finRemplace : il prend la place de la dernière mesure

import { midiDepuisNom, nomNote } from './musique.js';

const INTERVALLES = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11],
  m6: [0, 3, 7, 9], '7sus4': [0, 5, 7, 10], 5: [0, 7],
};
// Nombre de lettres entre la fondamentale et chaque note de l'accord, pour bien l'écrire (la♭ et non sol♯).
const LETTRES = 'CDEFGAB';
const SOLFEGE = ['do', 'ré', 'mi', 'fa', 'sol', 'la', 'si'];
const PAS = { 0: 0, 3: 2, 4: 2, 5: 3, 7: 4, 9: 5, 10: 6, 11: 6 };

const classe = (nom) => midiDepuisNom(`${nom}4`) % 12;
const mod = (n, d) => ((n % d) + d) % d;

export function lireAccord(symbole) {
  const m = /^([A-G][#b]?)(maj7|m7|m6|m|7sus4|7|5)?(?:\/([A-G][#b]?))?$/.exec(symbole);
  if (!m) throw new Error(`Accord illisible : ${symbole}`);
  const [, nom, qualite = '', basse] = m;
  return { symbole, nom, racine: classe(nom), basse: classe(basse ?? nom), renverse: !!basse, intervalles: INTERVALLES[qualite] };
}

export const ecrireSymbole = (s) => s.replaceAll('b', '♭').replaceAll('#', '♯');

/** Noms des notes de l'accord. systeme : 'lettres', sinon do ré mi. */
export function nomsAccord(accord, systeme = 'solfege') {
  const depart = LETTRES.indexOf(accord.nom[0]);
  return accord.intervalles.map((i) => {
    const lettre = (depart + PAS[i]) % 7;
    const ecart = mod(accord.racine + i - classe(LETTRES[lettre]) + 6, 12) - 6;
    return (systeme === 'lettres' ? LETTRES[lettre] : SOLFEGE[lettre]) + (ecart > 0 ? '♯' : ecart < 0 ? '♭' : '');
  });
}

/* ---------- Styles ----------
 * Chaque pas : [temps, durée, quoi, force]. quoi :
 *   B basse · O basse en octave · A accord · a accord avec petite note avant · S accord de la mesure suivante
 *   V accord doux, plus haut · Q quinte à vide · M marche vers l'accord suivant · un nombre : degré de l'arpège ou de la basse */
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
  quintes: { nom: 'Quintes de cloche', pas: [[0, 0.4, 'Q', 66], [1.5, 0.4, 'Q', 56], [3, 0.4, 'Q', 60]] },
};

export const GRILLES = [
  // Grilles de Noël de Marc, pour quatre mains : l'application joue la partie du bas.
  { id: 'traineau', titre: 'Traîneau en fête', groupe: 'noel', icone: '🛷', ton: 'Do majeur', quintes: 0, temps: 4, tempo: 132, swing: true,
    accords: 'C | C | F | C/E | Dm7 | G7 | C | G7 | C | C7 | F | Fm6 | C/G | A7 | Dm7 G7 | C',
    sures: 'C D E G A', styles: ['stride', 'charleston', 'walking', 'boogie'], fin: 'C', finRemplace: true,
    conseil: 'Commence et termine tes phrases sur do, mi ou sol. Répète un petit motif, puis laisse un silence.' },
  { id: 'paisible', titre: 'Nuit paisible', groupe: 'noel', icone: '🌙', ton: 'Fa majeur', quintes: -1, temps: 3, tempo: 66,
    accords: 'F | F/A | Bb | F/C | Gm7 | C7sus4 | C7 | F | Dm | Dm/C | Bb | Gm7 | F/A | Bbm | F/C | C7',
    sures: 'F G A C D', styles: ['valse', 'ondulant', 'tenu', 'boite'], fin: 'F', finRemplace: true,
    conseil: 'Commence sur do, puis descends doucement : do, la, fa. Joue des notes longues.' },
  { id: 'gospel', titre: 'Noël gospel', groupe: 'noel', icone: '👏', ton: 'Sol majeur', quintes: 1, temps: 4, tempo: 84,
    accords: 'G | Em7 | C | D7sus4 | G/B | Am7 | C/D | D7 | G | G7 | C | Cm6 | G/D | E7 | Am7 | D7',
    sures: 'G A B D E', styles: ['backbeat', 'triolets', 'anticipation', 'walkup'], fin: 'G',
    conseil: 'Répète une phrase de deux mesures en la changeant un peu à chaque fois.' },
  { id: 'carillon', titre: 'Carillon de minuit', groupe: 'noel', icone: '🔔', ton: 'La mineur', quintes: 0, temps: 4, tempo: 100,
    accords: 'Am | Am | G | G | F | F | E7 | E7 | Am | Dm | G7 | C | F | Dm | E7sus4 | E7',
    sures: 'A C D E G', styles: ['cloche', 'marche', 'ascendant', 'quintes'], fin: 'A5',
    conseil: 'Joue dans l’aigu, en notes courtes, comme des cloches. Répète trois ou quatre notes.' },

  // Suites courantes.
  { id: 'promenade', titre: 'La promenade', icone: '🚲', ton: 'Do majeur', quintes: 0, temps: 4, tempo: 88,
    accords: 'C | F | C | G | C | F | G | C', sures: 'C D E G A', styles: ['marche', 'ascendant', 'stride', 'tenu'], fin: 'C',
    conseil: 'Joue seulement les touches blanches. Les touches marquées sonnent toujours bien.' },
  { id: 'quatre', titre: 'Les quatre accords', icone: '🎸', ton: 'Do majeur', quintes: 0, temps: 4, tempo: 96,
    accords: 'C | G | Am | F | C | G | Am | F', sures: 'C D E G A', styles: ['anticipation', 'backbeat', 'ascendant', 'tenu'], fin: 'C',
    conseil: 'Des centaines de chansons utilisent ces quatre accords. Invente la tienne.' },
  { id: 'pluie', titre: 'Jour de pluie', icone: '🌧️', ton: 'La mineur', quintes: 0, temps: 4, tempo: 72,
    accords: 'Am | F | C | G | Am | F | G | Am', sures: 'A C D E G', styles: ['ascendant', 'tenu', 'cloche', 'anticipation'], fin: 'Am',
    conseil: 'Joue peu de notes et laisse-les sonner.' },
  { id: 'blues', titre: 'Blues en do', icone: '🎷', ton: 'Do, blues', quintes: 0, temps: 4, tempo: 112, swing: true,
    accords: 'C7 | F7 | C7 | C7 | F7 | F7 | C7 | C7 | G7 | F7 | C7 | G7', sures: 'C D E G A', styles: ['boogie', 'walking', 'charleston', 'stride'], fin: 'C7',
    conseil: 'Glisse de mi♭ à mi pour la couleur blues. Pose une question, puis réponds-y.' },
  { id: 'jazz', titre: 'Jazz tranquille', icone: '🎩', ton: 'Do majeur', quintes: 0, temps: 4, tempo: 104, swing: true,
    accords: 'Dm7 | G7 | Cmaj7 | A7 | Dm7 | G7 | Cmaj7 | Cmaj7', sures: 'C D E G A', styles: ['walking', 'charleston', 'stride', 'tenu'], fin: 'Cmaj7',
    conseil: 'Vise une note allumée au début de chaque mesure.' },
].map((g) => {
  const cases = g.accords.split('|').map((m) => m.trim().split(/\s+/).map(lireAccord));
  return { ...g, cases, sures: g.sures.split(' ').map(classe), longueur: cases.length * g.temps };
});

/** Suite des accords dans le temps : [{ debut, fin, accord }]. */
export const segments = (grille) => grille.cases.flatMap((accords, i) => {
  const duree = grille.temps / accords.length;
  return accords.map((accord, k) => ({ debut: i * grille.temps + k * duree, fin: i * grille.temps + (k + 1) * duree, accord }));
});

const placer = (pc, bas) => bas + mod(pc - bas, 12);
export const voix = (accord, bas = 50) => {
  // Quatre notes : la quinte n'apporte rien, la basse la fait déjà entendre.
  const garde = accord.intervalles.length > 3 ? accord.intervalles.filter((i) => i !== 7) : accord.intervalles;
  return garde.map((i) => placer(accord.racine + i, bas)).sort((a, b) => a - b);
};

/** Degré 1 à 12 de l'accord, à partir d'une fondamentale placée. */
function degre(accord, racine, d) {
  const tierce = accord.intervalles.find((i) => i >= 3 && i <= 5) ?? 7;
  return racine + { 1: 0, 3: tierce, 5: 7, 6: 9, 7: 10, 8: 12, 10: 12 + tierce, 12: 19 }[d];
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

const swinguer = (t) => { const n = Math.floor(t + 1e-9); return Math.abs(t - n - 0.5) < 1e-6 ? n + 2 / 3 : t; };

/** Accompagnement d'un tour complet : [{ debut, duree, midi, velocite }], en temps. */
export function accompagner(grille, cleStyle, { dernier = false } = {}) {
  const style = STYLES[cleStyle];
  const liste = segments(grille);
  const notes = [];
  const ajouter = (debut, duree, midis, velocite) => { for (const midi of [].concat(midis)) notes.push({ debut, duree, midi, velocite }); };
  const nb = grille.cases.length - (dernier && grille.finRemplace ? 1 : 0);
  for (let mesure = 0; mesure < nb; mesure++) {
    const debutMesure = mesure * grille.temps;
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
        case 'A': ajouter(t1, duree, voix(accord), force); break;
        case 'a': {
          const v = voix(accord);
          ajouter(t1 - 0.12, 0.1, v[1] - 1, force - 16);
          ajouter(t1, duree, v, force);
          break;
        }
        case 'S': ajouter(t1, duree, voix(suivant), force); break;
        case 'V': ajouter(t1, duree, voix(accord, 55), force); break;
        case 'Q': { const r = placer(accord.racine, 45); ajouter(t1, duree, [r, r + 7], force); break; }
        case 'M': ajouter(t1, duree, montee(grille, basse, suivant.basse)[temps - (grille.temps - 2)], force); break;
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

export const nomsSures = (grille, systeme) => grille.sures.map((pc) => nomNote(60 + pc, grille.quintes, systeme));

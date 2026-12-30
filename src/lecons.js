// Parcours et morceaux. Toutes les mélodies sont du domaine public ; les arrangements sont écrits pour l'application.
// Une leçon est une suite d'étapes :
//   image   un dessin et une phrase courte
//   trouver appuyer sur les touches demandées, une à la fois
//   jouer   un exercice ou un morceau

import { ecrire } from './partition-texte.js';
import { AIRS } from './repertoire.js';
import { DEFIS } from './defis.js';

export const MORCEAUX = Object.fromEntries([
  // Un vrai air dès la première minute : l'étudiant joue seulement do, le piano chante.
  ecrire({ id: 'ex-do', titre: 'Frère Jacques, avec toi', tempo: 92, posD: 'C4',
    D: 'C4:2 C4:2 | C4:2 C4:2 | C4:2 C4:2 | C4:2 C4:2 | C4:2 C4:2 | C4:2 C4:2 | C4:2 C4:2 | C4:4',
    A: `C5 D5 E5 C5 | C5 D5 E5 C5 | E5 F5 G5:2 | E5 F5 G5:2 |
        G5:.5 A5:.5 G5:.5 F5:.5 E5 C5 | G5:.5 A5:.5 G5:.5 F5:.5 E5 C5 | C5 G4 C5:2 | C5 G4 C5:2` }),
  ecrire({ id: 'ex-doremi', titre: 'L’escalier', tempo: 72, posD: 'C4',
    D: 'C4 D4 E4:2 | E4 D4 C4:2 | C4 D4 E4 D4 | C4:4', accords: 'C C G:2 G7:2 C' }),
  ecrire({ id: 'clair', groupe: 'comptines', niveau: 1, titre: 'Au clair de la lune', tempo: 88, posD: 'C4',
    D: `C4 C4 C4 D4 | E4:2 D4:2 | C4 E4 D4 D4 | C4:4 |
        C4 C4 C4 D4 | E4:2 D4:2 | C4 E4 D4 D4 | C4:4`,
    accords: 'C C:2 G:2 C:2 G:2 C C C:2 G:2 C:2 G:2 C' }),
  ecrire({ id: 'ex-cinq', titre: 'Cinq doigts en promenade', tempo: 80, posD: 'C4',
    D: 'C4 D4 E4 F4 | G4:2 G4:2 | G4 F4 E4 D4 | C4:4 | C4 E4 G4 E4 | F4:2 D4:2 | G4 F4 E4 D4 | C4:4',
    accords: 'C G G7 C C F:2 G:2 G7 C' }),
  ecrire({ id: 'joie', groupe: 'classiques', niveau: 1, titre: 'Ode à la joie', auteur: 'Beethoven', tempo: 96, posD: 'C4',
    D: `E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:.5 D4:2 |
        E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:.5 C4:2`,
    accords: 'C G C G C G C G:2 C:2' }),
  ecrire({ id: 'vent', niveau: 1, titre: 'Vive le vent', auteur: 'Pierpont', groupe: 'noel', icone: '🔔', tempo: 112, posD: 'C4',
    D: `E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:.5 | E4:4 |
        F4 F4 F4:1.5 F4:.5 | F4 E4 E4 E4:.5 E4:.5 | E4 D4 D4 E4 | D4:2 G4:2 |
        E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:.5 | E4:4 |
        F4 F4 F4:1.5 F4:.5 | F4 E4 E4 E4:.5 E4:.5 | G4 G4 F4 D4 | C4:4`,
    accords: 'C C C C F C G G7 C C C C F C G7 C' }),
  ecrire({ id: 'ex-gauche', titre: 'À gauche !', tempo: 72, posG: 'C3', basAccords: 60,
    G: 'C3 D3 E3:2 | E3 F3 G3:2 | G3 F3 E3 D3 | C3:4 | G3 E3 C3:2 | F3 D3 G3:2 | G3 F3 E3 D3 | C3:4',
    accords: 'C C G7 C C G G7 C' }),
  ecrire({ id: 'tabac', groupe: 'comptines', niveau: 1, titre: 'J’ai du bon tabac', tempo: 100, posG: 'C3', basAccords: 60,
    G: `C3 D3 E3 C3 | D3:2 D3 E3 | F3:2 F3:2 | E3:2 E3:2 |
        C3 D3 E3 C3 | D3:2 D3 E3 | F3:2 G3:2 | C3:4`,
    accords: 'C G G7 C C G G7 C' }),
  ecrire({ id: 'ex-lecture', titre: 'Lignes et interlignes', tempo: 66, posD: 'C4',
    D: 'C4:2 D4:2 | E4:2 F4:2 | G4:4 | G4:2 E4:2 | F4:2 D4:2 | C4:4', accords: 'C:2 G:2 C:2 F:2 C C G7 C' }),
  ecrire({ id: 'mouton', groupe: 'comptines', niveau: 1, titre: 'Marie avait un petit mouton', tempo: 100, posD: 'C4',
    D: `E4 D4 C4 D4 | E4 E4 E4:2 | D4 D4 D4:2 | E4 G4 G4:2 |
        E4 D4 C4 D4 | E4 E4 E4 E4 | D4 D4 E4 D4 | C4:4`,
    accords: 'C C G C C C G7 C' }),
  ecrire({ id: 'alouette', groupe: 'ici', niveau: 1, titre: 'Alouette', tempo: 96,
    D: `C4:1.5^2 D4:.5^3 E4^4 E4^4 | D4:.5^3 C4:.5^2 D4:.5^3 E4:.5^4 C4^2 G3^1 |
        C4:1.5^2 D4:.5^3 E4^4 E4^4 | D4:.5^3 C4:.5^2 D4:.5^3 E4:.5^4 C4:2^2`,
    accords: 'C G:2 C:2 C G:2 C:2' }),
  // Position des mains : une place, puis les déplacements. « > » dit où la main se pose.
  ecrire({ id: 'ex-demenage', titre: 'On déménage', tempo: 72, posD: 'C4',
    D: 'C4 D4 E4 F4 | G4:2 R:2 | >G4 G4 A4 B4 C5 | D5:2 R:2 | D5 C5 B4 A4 | G4:2 R:2 | >C4 G4 F4 E4 D4 | C4:4',
    accords: 'C C G G G G G7 C' }),
  ecrire({ id: 'ex-pouce', titre: 'Le pouce passe dessous', tempo: 66,
    D: `C4^1 D4^2 E4:2^3 | F4:4^1 | C4^1 D4^2 E4:2^3 | F4:4^1 | C4^1 D4^2 E4^3 F4^1 | G4^2 A4^3 B4^4 C5^5 |
        C5^5 B4^4 A4^3 G4^2 | F4^1 E4^3 D4^2 C4^1`,
    accords: 'C F C F C G7:2 C:2 C:2 G7:2 F:1 C:3' }),
  ecrire({ id: 'ex-gauche-demenage', titre: 'La gauche déménage', tempo: 72, quintes: -1, posG: 'C3', basAccords: 60,
    G: 'C3 D3 E3 F3 | G3:2 R:2 | >F2 C3 Bb2 A2 G2 | F2:2 R:2 | F2 G2 A2 Bb2 | C3:2 R:2 | >C3 G3 F3 E3 D3 | C3:4',
    accords: 'C C F F F C G7 C' }),
  ecrire({ id: 'ex-deux', titre: 'Chacune son tour', tempo: 76, posD: 'C4', posG: 'C3',
    D: 'C4 D4 E4:2 | R:4 | E4 F4 G4:2 | R:4 | C4:4 | E4:4 | G4:4 | C4:4',
    G: 'R:4 | C3 D3 E3:2 | R:4 | E3 F3 G3:2 | C3:4 | C3:4 | G3:4 | C3:4' }),
  ecrire({ id: 'joie-deux', groupe: 'classiques', niveau: 2, titre: 'Ode à la joie, deux mains', auteur: 'Beethoven', tempo: 84, posD: 'C4', posG: 'C3',
    D: `E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:.5 D4:2 |
        E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:.5 C4:2`,
    G: 'C3:4 | G3:4 | C3:4 | G3:4 | C3:4 | G3:4 | C3:4 | G3:2 C3:2',
    accords: 'C G C G C G C G:2 C:2', accordsMuets: true }),
  ecrire({ id: 'jacques', groupe: 'comptines', niveau: 2, titre: 'Frère Jacques', tempo: 92,
    D: `C4^1 D4^2 E4^3 C4^1 | C4^1 D4^2 E4^3 C4^1 | E4^3 F4^4 G4:2^5 | E4^3 F4^4 G4:2^5 |
        G4:.5^4 A4:.5^5 G4:.5^4 F4:.5^3 E4^2 C4^1 | G4:.5^4 A4:.5^5 G4:.5^4 F4:.5^3 E4^2 C4^1 |
        C4^2 G3^1 C4:2^2 | C4^2 G3^1 C4:2^2`,
    G: `C3:2^2 G2:2^5 | C3:2^2 G2:2^5 | C3:2^2 G2:2^5 | C3:2^2 G2:2^5 |
        C3:2^2 G2:2^5 | C3:2^2 G2:2^5 | C3^2 G2^5 C3:2^2 | C3^2 G2^5 C3:2^2` }),
  ecrire({ id: 'maman', groupe: 'comptines', niveau: 2, titre: 'Ah ! vous dirai-je, maman', tempo: 96,
    D: `C4^1 C4^1 G4^4 G4^4 | A4^5 A4^5 G4:2^4 | F4^3 F4^3 E4^2 E4^2 | D4^1 D4^1 C4:2^1 |
        G4^5 G4^5 F4^4 F4^4 | E4^3 E4^3 D4:2^2 | G4^5 G4^5 F4^4 F4^4 | E4^3 E4^3 D4:2^2 |
        C4^1 C4^1 G4^4 G4^4 | A4^5 A4^5 G4:2^4 | F4^3 F4^3 E4^2 E4^2 | D4^1 D4^1 C4:2^1`,
    posG: 'C3',
    G: `C3:4 | F3:2 C3:2 | F3:2 C3:2 | G3:2 C3:2 | C3:2 F3:2 | C3:2 G3:2 | C3:2 F3:2 | C3:2 G3:2 |
        C3:4 | F3:2 C3:2 | F3:2 C3:2 | G3:2 C3:2`,
    accords: 'C F:2 C:2 F:2 C:2 G:2 C:2 C:2 F:2 C:2 G:2 C:2 F:2 C:2 G:2 C F:2 C:2 F:2 C:2 G:2 C:2', accordsMuets: true }),
  ecrire({ id: 'menuet', groupe: 'classiques', niveau: 3, titre: 'Menuet en sol', auteur: 'Petzold', tempo: 104, quintes: 1, mesure: [3, 4],
    D: `D5^5 G4:.5^1 A4:.5^2 B4:.5^3 C5:.5^4 | D5^5 G4^1 G4^1 | E5^5 C5:.5^1 D5:.5^2 E5:.5^3 F#5:.5^4 | G5^5 G4^1 G4^1 |
        C5^4 D5:.5^5 C5:.5^4 B4:.5^3 A4:.5^2 | B4^3 C5:.5^4 B4:.5^3 A4:.5^2 G4:.5^1 | F#4^2 G4:.5^1 A4:.5^2 B4:.5^3 G4:.5^1 | A4:3^2 |
        D5^5 G4:.5^1 A4:.5^2 B4:.5^3 C5:.5^4 | D5^5 G4^1 G4^1 | E5^5 C5:.5^1 D5:.5^2 E5:.5^3 F#5:.5^4 | G5^5 G4^1 G4^1 |
        C5^4 D5:.5^5 C5:.5^4 B4:.5^3 A4:.5^2 | B4^3 C5:.5^4 B4:.5^3 A4:.5^2 G4:.5^1 | A4^2 B4:.5^3 A4:.5^2 G4:.5^1 F#4:.5^2 | G4:3^1`,
    G: `G3:2 A3 | B3:3 | C4:3 | B3:3 | A3:3 | G3:3 | D4 B3 G3 | D4 D3:.5 C4:.5 B3:.5 A3:.5 |
        B3:2 A3 | G3 B3 G3 | C4:3 | B3 C4:.5 B3:.5 A3:.5 G3:.5 | A3:2 F#3 | G3:2 B3 | C4 D4 D3 | G3:2 G2` }),
  ecrire({ id: 'elise', groupe: 'classiques', niveau: 3, titre: 'Lettre à Élise (début)', auteur: 'Beethoven', tempo: 56, mesure: [3, 8], levee: 0.5,
    D: `E5:.25^5 D#5:.25^4 | E5:.25^5 D#5:.25^4 E5:.25^5 B4:.25^2 D5:.25^4 C5:.25^3 | A4:.5^1 R:.25 C4:.25^1 E4:.25^2 A4:.25^5 |
        B4:.5^5 R:.25 E4:.25^1 G#4:.25^3 B4:.25^5 | C5:.5^5 R:.25 E4:.25^1 E5:.25^5 D#5:.25^4 |
        E5:.25^5 D#5:.25^4 E5:.25^5 B4:.25^2 D5:.25^4 C5:.25^3 | A4:.5^1 R:.25 C4:.25^1 E4:.25^2 A4:.25^5 |
        B4:.5^5 R:.25 E4:.25^1 C5:.25^5 B4:.25^4 | A4:1^3 R:.5`,
    G: `R:.5 | R:1.5 | A2:.25^5 E3:.25^2 A3:.25^1 R:.75 | E2:.25^5 E3:.25^2 G#3:.25^1 R:.75 | A2:.25^5 E3:.25^2 A3:.25^1 R:.75 |
        R:1.5 | A2:.25^5 E3:.25^2 A3:.25^1 R:.75 | E2:.25^5 E3:.25^2 G#3:.25^1 R:.75 | A2:.25^5 E3:.25^2 A3:.25^1 R:.75` }),
  // Noël. Mélodies anciennes : Gruber (1818), Pierpont (1857), Mason (1839) et airs traditionnels.
  ecrire({ id: 'nuit', niveau: 2, titre: 'Douce nuit', auteur: 'Gruber', tempo: 84, mesure: [3, 4], groupe: 'noel', icone: '🌟',
    D: `G4:1.5 A4:.5 G4 | E4:3 | G4:1.5 A4:.5 G4 | E4:3 | D5:2 D5 | B4:3 | C5:2 C5 | G4:3 |
        A4:2 A4 | C5:1.5 B4:.5 A4 | G4:1.5 A4:.5 G4 | E4:3 | A4:2 A4 | C5:1.5 B4:.5 A4 | G4:1.5 A4:.5 G4 | E4:3 |
        D5:2 D5 | F5:1.5 D5:.5 B4 | C5:3 | E5:3 | C5:1.5 G4:.5 E4 | G4:1.5 F4:.5 D4 | C4:3 | C4:3`,
    accords: 'C:3 C:3 C:3 C:3 G7:3 G7:3 C:3 C:3 F:3 F:3 C:3 C:3 F:3 F:3 C:3 C:3 G7:3 G7:3 C:3 C:3 C:3 G7:3 C:3 C:3' }),
  ecrire({ id: 'sapin', niveau: 2, titre: 'Mon beau sapin', auteur: 'Air allemand', tempo: 88, quintes: -1, mesure: [3, 4], levee: 1, groupe: 'noel', icone: '🎄',
    D: `C4 | F4:.75 F4:.25 F4 G4 | A4:.75 A4:.25 A4:1.5 A4:.5 | G4:.5 A4:.5 Bb4 E4 | G4 F4 C4 |
        F4:.75 F4:.25 F4 G4 | A4:.75 A4:.25 A4:1.5 A4:.5 | G4:.5 A4:.5 Bb4 E4 | G4 F4 R:.5 C5:.5 |
        C5:.5 A4:.5 D5:1.5 C5:.5 | C5:.5 Bb4:.5 Bb4:1.5 Bb4:.5 | Bb4:.5 G4:.5 C5:1.5 Bb4:.5 | Bb4:.5 A4:.5 A4 C4 |
        F4:.75 F4:.25 F4 G4 | A4:.75 A4:.25 A4:1.5 A4:.5 | G4:.5 A4:.5 Bb4 E4 | G4 F4 R`,
    accords: 'R:1 F:3 F:3 C7:3 F:3 F:3 F:3 C7:3 F:3 F:3 Gm:3 C7:3 F:3 F:3 F:3 C7:3 F:3' }),
  ecrire({ id: 'souhaits', niveau: 2, titre: 'Joyeux Noël (We Wish You)', auteur: 'Air anglais', tempo: 126, quintes: 1, mesure: [3, 4], levee: 1, groupe: 'noel', icone: '🎁',
    D: `D4 | G4 G4:.5 A4:.5 G4:.5 F#4:.5 | E4 E4 E4 | A4 A4:.5 B4:.5 A4:.5 G4:.5 | F#4 D4 D4 |
        B4 B4:.5 C5:.5 B4:.5 A4:.5 | G4 E4 D4:.5 D4:.5 | E4 A4 F#4 | G4:2 D4 |
        G4 G4 G4 | F#4:2 F#4 | G4 F#4 E4 | D4:2 A4 | B4 A4 G4 | D5 D4 D4:.5 D4:.5 | E4 A4 F#4 | G4:3`,
    accords: 'R:1 G:3 C:3 A7:3 D:3 B7:3 Em:3 Am:1 D7:2 G:3 G:3 D:3 Em:3 D:3 G:3 D:3 Am:1 D7:2 G:3' }),
  ecrire({ id: 'halls', niveau: 2, titre: 'Deck the Halls', auteur: 'Air gallois', tempo: 116, groupe: 'noel', icone: '🌿',
    D: `G4:1.5 F4:.5 E4 D4 | C4 D4 E4 C4 | D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 | C4 B3 C4:2 |
        G4:1.5 F4:.5 E4 D4 | C4 D4 E4 C4 | D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 | C4 B3 C4:2 |
        D4:1.5 E4:.5 F4 D4 | E4:1.5 F4:.5 G4 D4 | E4:.5 F#4:.5 G4 A4:.5 B4:.5 C5 | B4 A4 G4:2 |
        G4:1.5 F4:.5 E4 D4 | C4 D4 E4 C4 | A4:.5 A4:.5 A4:.5 A4:.5 G4:1.5 F4:.5 | E4 D4 C4:2`,
    accords: 'C C G7:2 C:2 G7:2 C:2 C C G7:2 C:2 G7:2 C:2 G7 C G G:1 D7:1 G:2 C C F:2 C:2 C:1 G7:1 C:2' }),
  ecrire({ id: 'monde', niveau: 2, titre: 'Joie au monde', auteur: 'Mason', tempo: 104, groupe: 'noel', icone: '🌍',
    D: `C5:2 B4:1.5 A4:.5 | G4:3 F4 | E4:2 D4:2 | C4:3 G4 | A4:3 A4 | B4:3 B4 | C5:3 C5 |
        C5 B4 A4 G4 | G4:1.5 F4:.5 E4 C5 | C5 B4 A4 G4 | G4:1.5 F4:.5 E4 E4 |
        E4 E4 E4 E4:.5 F4:.5 | G4:3 F4:.5 E4:.5 | D4 D4 D4 D4:.5 E4:.5 | F4:3 E4:.5 D4:.5 |
        C4 C5:2 A4 | G4:1.5 F4:.5 E4 F4 | E4:2 D4:2 | C4:4`,
    accords: 'C:2 G:2 C C:2 G7:2 C F G C C C C C C C G7 G7 C:3 F:1 C C:2 G7:2 C' }),
  ...DEFIS, ...AIRS,
].map((m) => [m.id, m]));

const jouer = (morceau, options = {}) => ({ type: 'jouer', morceau, ...options });

/** Les cinq touches d'une main posée à partir de « bas », du pouce au petit doigt. */
const place = (main, bas) => { const t = [0, 2, 4, 5, 7].map((d) => bas + d); return { main, touches: main === 'D' ? t : t.reverse() }; };
/** L'enfant regarde la main posée, puis compare avec la sienne : le piano ne sait pas quel doigt joue. */
const regarder = (main, bas, texte) => ({ type: 'image', dessin: 'pose', pose: place(main, bas), doigts: [1, 2, 3, 4, 5], texte });
const poser = (main, bas, texte) => { const pose = place(main, bas); return { type: 'trouver', pose, touches: [...pose.touches], texte }; };
// Une leçon de position ne barre jamais la route aux autres (position: true), et s'apprend sans monstre (calme: true).
const calme = (morceau, options) => jouer(morceau, { calme: true, ...options });

export const PARCOURS = [
  { titre: 'Découvrir le clavier', couleur: 'ambre', lecons: [
    { id: 'l01', icone: '🎹', titre: 'Le do du milieu', etapes: [
      { type: 'image', dessin: 'clavier', touches: [60], texte: 'Le do est juste avant les deux touches noires.' },
      { type: 'trouver', touches: [60], texte: 'Trouve le do du milieu.' },
      jouer('ex-do'),
    ] },
    { id: 'l02', icone: '🪜', titre: 'Do, ré, mi', etapes: [
      { type: 'image', dessin: 'pose', pose: place('D', 60), doigts: [1, 2, 3], texte: 'Trois doigts, trois touches voisines.' },
      { type: 'trouver', touches: [60, 62, 64], texte: 'Joue do, ré, mi.' },
      jouer('ex-doremi'),
    ] },
    { id: 'l03', icone: '🌙', titre: 'Au clair de la lune', etapes: [
      jouer('clair', { mode: 'ecoute' }), jouer('clair'), jouer('clair', { mode: 'tempo', vitesse: 0.8 }),
    ] },
  ] },
  { titre: 'Cinq doigts', couleur: 'corail', lecons: [
    { id: 'l04', icone: '🖐️', titre: 'Fa et sol', etapes: [
      { type: 'image', dessin: 'pose', pose: place('D', 60), doigts: [1, 2, 3, 4, 5], texte: 'Cinq doigts, un par touche : do, ré, mi, fa, sol.' },
      { type: 'trouver', touches: [60, 62, 64, 65, 67], texte: 'Joue les cinq touches.' },
      jouer('ex-cinq'),
    ] },
    { id: 'l05', icone: '☀️', titre: 'Ode à la joie', etapes: [jouer('joie', { mode: 'ecoute' }), jouer('joie'), jouer('joie', { mode: 'tempo', vitesse: 0.8 })] },
    { id: 'l06', icone: '🔔', titre: 'Vive le vent', etapes: [jouer('vent', { mode: 'ecoute' }), jouer('vent'), jouer('vent', { mode: 'tempo', vitesse: 0.8 })] },
  ] },
  { titre: 'Les maisons de la main', couleur: 'sable', lecons: [
    { id: 'p01', position: true, icone: '🏠', titre: 'La maison de do', etapes: [
      regarder('D', 60, 'Voici la maison de do : le pouce sur do, un doigt par touche. Pose ta main pareil.'),
      poser('D', 60, 'Joue un doigt à la fois. Les autres restent posés sur leur touche.'),
      calme('saints'),
    ] },
    { id: 'p02', position: true, icone: '🏡', titre: 'La maison de fa', etapes: [
      regarder('D', 65, 'Le pouce va sur fa. Le doigt 4 se pose sur une touche noire.'),
      poser('D', 65, 'Trouve la maison de fa, puis joue ses cinq touches.'),
      calme('fontaine'),
    ] },
    { id: 'p03', position: true, icone: '🏘️', titre: 'La maison de sol', etapes: [
      regarder('D', 67, 'Le pouce va sur sol. Un doigt par touche, sans trou.'),
      poser('D', 67, 'Trouve la maison de sol, puis joue ses cinq touches.'),
      calme('dagobert'),
    ] },
    { id: 'p04', position: true, icone: '🚚', titre: 'On déménage', etapes: [
      poser('D', 60, 'Commence dans la maison de do.'),
      poser('D', 67, 'Déménage : toute la main glisse jusqu’à sol.'),
      calme('ex-demenage', { mode: 'ecoute' }), calme('ex-demenage'),
    ] },
    { id: 'p05', position: true, icone: '🐴', titre: 'Mon âne', etapes: [
      poser('D', 62, 'Le pouce sur ré. C’est la maison du début.'),
      calme('ane', { mode: 'ecoute' }), calme('ane'),
    ] },
  ] },
  { titre: 'La main gauche', couleur: 'bleu', lecons: [
    { id: 'l07', icone: '👋', titre: 'Bonjour, main gauche', etapes: [
      { type: 'image', dessin: 'pose', pose: place('G', 48), doigts: [5], texte: 'À gauche, le petit doigt joue le do.' },
      { type: 'trouver', touches: [48, 50, 52, 53, 55], texte: 'Joue de do à sol, plus bas sur le clavier.' },
      jouer('ex-gauche'),
    ] },
    { id: 'l08', icone: '🎩', titre: 'J’ai du bon tabac', etapes: [jouer('tabac', { mode: 'ecoute' }), jouer('tabac'), jouer('tabac', { mode: 'tempo', vitesse: 0.8 })] },
    { id: 'p06', position: true, icone: '🧳', titre: 'La gauche déménage', etapes: [
      poser('G', 48, 'La main gauche commence dans la maison de do. Le pouce joue en premier.'),
      poser('G', 41, 'Déménage vers la gauche : le petit doigt arrive sur fa.'),
      calme('ex-gauche-demenage', { mode: 'ecoute' }), calme('ex-gauche-demenage'),
    ] },
  ] },
  { titre: 'Lire la partition', couleur: 'vert', lecons: [
    { id: 'l09', icone: '🎼', titre: 'Lignes et interlignes', etapes: [
      { type: 'image', dessin: 'portee', notes: [60, 62, 64, 65, 67], texte: 'Plus la note est haute sur la portée, plus elle est à droite sur le clavier.' },
      jouer('ex-lecture', { vue: 'portee' }),
    ] },
    { id: 'l10', icone: '🐑', titre: 'Marie et son mouton', etapes: [jouer('mouton', { vue: 'portee', mode: 'ecoute' }), jouer('mouton', { vue: 'portee' }), jouer('mouton', { vue: 'portee', mode: 'tempo', vitesse: 0.8 })] },
    { id: 'l11', icone: '🐦', titre: 'Alouette', etapes: [
      { type: 'trouver', touches: [60, 62, 64, 60, 55], texte: 'Pose le doigt 2 sur le do. Le pouce ira chercher le sol.' },
      jouer('alouette', { vue: 'portee' }), jouer('alouette', { vue: 'portee', mode: 'tempo', vitesse: 0.75 }),
    ] },
    { id: 'p07', position: true, icone: '🚇', titre: 'Le pouce passe dessous', etapes: [
      { type: 'trouver', pose: { main: 'D', touches: [60, 62, 64, 65, 67] }, touches: [60, 62, 64], texte: 'Joue do, ré, mi avec 1, 2, 3.' },
      { type: 'trouver', pose: { main: 'D', touches: [65, 67, 69, 71, 72] }, touches: [65], texte: 'Le pouce passe sous le doigt 3 et joue fa. La main le suit.' },
      calme('ex-pouce', { mode: 'ecoute' }), calme('ex-pouce'),
    ] },
    { id: 'p08', position: true, icone: '👑', titre: 'Le bon roi Wenceslas', etapes: [
      poser('D', 60, 'L’air commence dans la maison de do.'),
      poser('D', 65, 'Au milieu, la main monte dans la maison de fa.'),
      calme('wenceslas', { mode: 'ecoute' }), calme('wenceslas'),
    ] },
  ] },
  { titre: 'Les deux mains', couleur: 'violet', lecons: [
    { id: 'l12', icone: '🤝', titre: 'Chacune son tour', etapes: [
      { type: 'image', dessin: 'clavier', touches: [48, 60], texte: 'La main gauche sur le do d’en bas, la droite sur le do du milieu.' },
      jouer('ex-deux', { vue: 'portee' }),
    ] },
    { id: 'l13', icone: '🌞', titre: 'Ode à la joie à deux mains', etapes: [
      jouer('joie-deux', { vue: 'portee', mains: 'G' }), jouer('joie-deux', { vue: 'portee' }), jouer('joie-deux', { vue: 'portee', mode: 'tempo', vitesse: 0.7 }),
    ] },
    { id: 'l14', icone: '🛎️', titre: 'Frère Jacques', etapes: [
      jouer('jacques', { vue: 'portee', mains: 'D' }), jouer('jacques', { vue: 'portee', mains: 'G' }), jouer('jacques', { vue: 'portee' }),
    ] },
  ] },
  { titre: 'Premiers classiques', couleur: 'ambre', lecons: [
    { id: 'l15', icone: '💃', titre: 'Menuet en sol', etapes: [
      { type: 'image', dessin: 'clavier', touches: [66, 78], texte: 'Dans ce morceau, chaque fa se joue sur la touche noire : fa dièse.' },
      jouer('menuet', { vue: 'portee', mains: 'D' }), jouer('menuet', { vue: 'portee', mains: 'G' }), jouer('menuet', { vue: 'portee' }),
    ] },
    { id: 'l16', icone: '💌', titre: 'Lettre à Élise', etapes: [
      jouer('elise', { vue: 'portee', mode: 'ecoute' }), jouer('elise', { vue: 'portee', mains: 'D' }), jouer('elise', { vue: 'portee' }),
    ] },
  ] },
];

export const LECONS = PARCOURS.flatMap((u) => u.lecons);
const ICONES = { maman: '⭐' };
for (const l of LECONS) for (const e of l.etapes) if (e.morceau) ICONES[e.morceau] ??= l.icone;
export const iconeMorceau = (m) => m.icone ?? ICONES[m.id] ?? '🎵';

export const GROUPES = [
  { cle: 'noel', titre: 'Noël', couleur: 'vert', dessins: ['🎁', '🎄', '⭐'] },
  { cle: 'comptines', titre: 'Comptines', couleur: 'ambre', dessins: ['🐑', '🌙', '🚜'] },
  { cle: 'ici', titre: 'Folklore d’ici', couleur: 'bleu', dessins: ['🛶', '🦆', '🍁'] },
  { cle: 'ancienne', titre: 'Ancienne France', couleur: 'sable', dessins: ['👑', '🏰', '🌹'] },
  { cle: 'ailleurs', titre: 'Airs d’ailleurs', couleur: 'corail', dessins: ['🌶️', '🏴‍☠️', '🌺'] },
  { cle: 'classiques', titre: 'Classiques', couleur: 'violet', dessins: ['🩰', '🎻', '🦢'] },
];
export const NIVEAUX = ['Facile', 'Moyen', 'Avancé'];

/** Morceaux proposés dans l'onglet Morceaux (les exercices restent dans les leçons). */
export const REPERTOIRE = Object.values(MORCEAUX).filter((m) => !m.id.startsWith('ex-'))
  .sort((a, b) => a.niveau - b.niveau);

// Répertoire libre : mélodies du domaine public, accords et mise en mesure écrits pour l'application.
// Chaque mélodie a été comparée à une édition ou à une transcription publiée.
// niveau : 1 facile, 2 moyen, 3 avancé (grands déplacements, rythme serré ou deux mains).

import { ecrire } from './partition-texte.js';

const fois = (n, texte) => Array(n).fill(texte).join(' | ');

/** Prélude de Bach : deux notes à gauche, trois à droite, chaque dessin joué deux fois par mesure. */
const PRELUDE = `C4 E4 G4 C5 E5, C4 D4 A4 D5 F5, B3 D4 G4 D5 F5, C4 E4 G4 C5 E5, C4 E4 A4 E5 A5, C4 D4 F#4 A4 D5, B3 D4 G4 D5 G5,
  B3 C4 E4 G4 C5, A3 C4 E4 G4 C5, D3 A3 D4 F#4 C5, G3 B3 D4 G4 B4, G3 Bb3 E4 G4 C#5, F3 A3 D4 A4 D5, F3 Ab3 D4 F4 B4,
  E3 G3 C4 G4 C5, E3 F3 A3 C4 F4, D3 F3 A3 C4 F4, G2 D3 G3 B3 F4, C3 E3 G3 C4 E4`.split(',').map((m) => m.trim().split(/\s+/));
const preludeD = PRELUDE.map(([, , a, b, c]) => fois(1, Array(2).fill(`R:.5 ${`${a}:.25 ${b}:.25 ${c}:.25 `.repeat(2)}`).join(' '))).join(' | ');
const preludeG = PRELUDE.map(([a, b]) => `${a}:.25 ${b}:1.75 ${a}:.25 ${b}:1.75`).join(' | ');

export const AIRS = [
  /* ---------- Comptines ---------- */
  ecrire({ id: 'avignon', titre: 'Sur le pont d’Avignon', groupe: 'comptines', niveau: 1, icone: '🌉', tempo: 84, quintes: -1, mesure: [2, 4], rythme: true,
    D: `F4:.5 F4:.5 F4 | G4:.5 G4:.5 G4 | A4:.75 Bb4:.25 C5:.5 F4:.5 | E4:.75 F4:.25 G4:.5 C4:.5 |
        F4:.5 F4:.5 F4 | G4:.5 G4:.5 G4 | A4:.75 Bb4:.25 C5:.5 F4:.5 | G4:.5 E4:.5 F4:.5 R:.5 |
        F4:.75 F4:.25 F4:.5 F4:.5 | G4 F4:.5 R:.5 | F4:.75 F4:.25 F4:.5 F4:.5 | G4 F4:.5 R:.5 |
        F4:.5 F4:.5 F4 | G4:.5 G4:.5 G4 | A4:.75 Bb4:.25 C5:.5 F4:.5 | E4:.75 F4:.25 G4:.5 C4:.5 |
        F4:.5 F4:.5 F4 | G4:.5 G4:.5 G4 | A4:.75 Bb4:.25 C5:.5 F4:.5 | G4:.5 E4:.5 F4:.5 R:.5`,
    accords: 'F:2 C7:2 F:2 C7:2 F:2 C7:2 F:2 C7:1 F:1 F:2 C7:1 F:1 F:2 C7:1 F:1 F:2 C7:2 F:2 C7:2 F:2 C7:2 F:2 C7:1 F:1' }),
  ecrire({ id: 'choux', titre: 'Savez-vous planter les choux', groupe: 'comptines', niveau: 1, icone: '🥬', tempo: 108, mesure: [6, 8], levee: 1.5, rythme: true,
    D: `C4 E4:.5 | G4 C5:.5 G4 E4:.5 | C4:1.5 B3 C4:.5 | D4 D4:.5 C4 D4:.5 | E4 C4:.5 C4 E4:.5 |
        G4 C5:.5 G4 E4:.5 | C4:1.5 B3 C4:.5 | D4 F4:.5 E4 D4:.5 | C4 R:.5`,
    accords: 'C:1.5 C:3 C:1.5 G7:1.5 G7:3 C:3 C:3 C:1.5 G7:1.5 G7:3 C:1.5' }),
  ecrire({ id: 'navire', titre: 'Il était un petit navire', groupe: 'comptines', niveau: 1, icone: '⛵', tempo: 104, quintes: -1, mesure: [2, 4], levee: 1.5, rythme: true,
    D: `A4:.5 A4:.5 A4:.5 | C4 A4 | Bb4:.5 A4:.5 A4 | G4:.5 G4:.5 G4:.5 G4:.5 | C4 G4 | A4:.5 G4:.5 G4 |
        F4:.5 A4:.5 A4:.5 A4:.5 | A4 A4 | A4:.5 C5:.5 Bb4:.5 A4:.5 | G4:.5 F4:.5 E4:.5 F4:.5 | G4 G4 | G4:.5 Bb4:.5 A4:.5 G4:.5 | F4:2`,
    accords: `R:1.5 F:2 F:2 C7:2 C7:2 C7:2 F:2 F:2 F:2 C7:2 C7:2 C7:2 F:2` }),
  ecrire({ id: 'bergere', titre: 'Il était une bergère', groupe: 'comptines', niveau: 1, icone: '🐈', tempo: 100, quintes: -1, mesure: [6, 8], levee: 0.5, rythme: true,
    D: `C4:.5 | F4 G4:.5 A4 G4:.5 | F4:1.5 F4 C4:.5 | D4 D4:.5 C4:.5 C4:.5 C4:.5 | D4 D4:.5 C4 C4:.5 |
        F4 G4:.5 A4 G4:.5 | F4:1.5 F4 C5:.5 | A4 F4:.5 G4 C4:.5 | F4 F4:.5 F4 C5:.5 | A4 F4:.5 G4 C4:.5 | F4:2 R:.5`,
    accords: 'R:.5 F:3 F:3 Bb:1.5 F:1.5 Bb:1.5 C7:1.5 F:3 F:3 F:1.5 C7:1.5 F:3 F:1.5 C7:1.5 F:2.5' }),
  ecrire({ id: 'mcdonald', titre: 'La ferme de MacDonald', auteur: 'Air américain', groupe: 'comptines', niveau: 1, icone: '🚜', tempo: 132, quintes: 1, rythme: true,
    D: `G4 G4 G4 D4 | E4 E4 D4:2 | B4 B4 A4 A4 | G4:3 D4 | G4 G4 G4 D4 | E4 E4 D4:2 | B4 B4 A4 A4 | G4:3 D4:.5 D4:.5 |
        G4 G4 G4 D4:.5 D4:.5 | G4 G4 G4:2 | G4:.5 G4:.5 G4 G4:.5 G4:.5 G4 | G4:.5 G4:.5 G4:.5 G4:.5 G4 G4 |
        G4 G4 G4 D4 | E4 E4 D4:2 | B4 B4 A4 A4 | G4:4`,
    accords: 'G C:2 G:2 G:2 D7:2 G G C:2 G:2 G:2 D7:2 G G G G G G C:2 G:2 G:2 D7:2 G' }),
  ecrire({ id: 'ane', titre: 'Mon âne', groupe: 'comptines', niveau: 1, icone: '🐴', tempo: 116, quintes: 1, levee: 0.5, posD: 'D4', rythme: true,
    D: `D4:.5 | G4:1.5 G4:.5 G4 R:.5 G4:.5 | A4:.5 G4:.5 F#4:.5 E4:.5 D4 R:.5 D4:.5 | G4:.5 G4:.5 G4:.5 G4:.5 G4 R:.5 G4:.5 |
        A4:.5 G4:.5 F#4:.5 E4:.5 D4 R:.5 >G4 D5:.5 | C5:.5 C5:.5 C5:.5 C5:.5 C5 R:.5 C5:.5 | A4:.5 G4:.5 A4:.5 B4:.5 G4:.5 G4:.5 G4:.5 B4:.5 |
        A4:.5 G4:.5 A4:.5 B4:.5 G4 R:.5`,
    accords: 'R:.5 G D7 G D7 C D7:2 G:2 D7:2 G:1.5' }),

  // Les neuf airs suivants viennent de recueils libres : Weckerlin (Chansons de France, Project Gutenberg) et des transcriptions ABC.
  ecrire({ id: 'dagobert', titre: 'Le bon roi Dagobert', groupe: 'comptines', niveau: 1, icone: '🤴', tempo: 100, quintes: 1, posD: 'G4', mesure: [6, 8], levee: 0.5, rythme: true,
    D: (() => {
      const debut = 'A4:.5 A4 G4:.5 | G4:1.5 A4:1.5 | B4:.5 C5:.5 B4:.5 A4:.5 G4:.5 A4:.5';
      return `B4:.5 | B4 ${debut} | A4:2.5 B4:.5 | B4 ${debut} | G4:2 G4:.5 A4:.5 | B4 B4:.5 B4:.5 C5:.5 D5:.5 | A4 A4:.5 A4:.5 G4:.5 A4:.5 |
        B4 B4:.5 B4:.5 C5:.5 D5:.5 | A4 A4:.5 A4 B4:.5 | B4 ${debut} | G4:2.5`;
    })(),
    accords: 'R:.5 G:1.5 D7:1.5 G:1.5 D7:1.5 G:3 D7:3 G:1.5 D7:1.5 G:1.5 D7:1.5 G:1.5 D7:1.5 G:3 G:3 D7:3 G:3 D7:3 G:1.5 D7:1.5 G:1.5 D7:1.5 G:1.5 D7:1.5 G:2.5' }),
  ecrire({ id: 'cadet', titre: 'Cadet Rousselle', groupe: 'comptines', niveau: 1, icone: '🏠', tempo: 108, quintes: -1, mesure: [6, 8], levee: 1.5, rythme: true,
    D: (() => {
      const vers = 'F4 F4:.5 F4 A4:.5 | F4:1.5 G4:.5 G4:.5 G4:.5 | G4 F4:.5 E4 D4:.5';
      return `C4:.5 D4:.5 E4:.5 | ${vers} | C4:1.5 C4:.5 D4:.5 E4:.5 | ${vers} | C4 R:.5 G4:.5 G4:.5 G4:.5 | G4 A4:.5 Bb4 A4:.5 | A4 G4:.5 G4:.5 G4:.5 G4:.5 |
        G4 A4:.5 Bb4 A4:.5 | A4 G4:.5 F4:1.5 | F4:1.5 F4:.5 E4:.5 D4:.5 | C4:1.5 F4:.5 E4:.5 F4:.5 | G4 G4:.5 F4 E4:.5 | F4 R:.5`;
    })(),
    accords: 'R:1.5 F:3 F:1.5 C:1.5 C:1.5 G7:1.5 C:1.5 F:1.5 F:3 F:1.5 C:1.5 C:1.5 G7:1.5 C:3 C7:3 F:1.5 C7:1.5 C7:3 F:3 F:3 F:3 C7:3 F:1.5' }),
  ecrire({ id: 'coquelicot', titre: 'Gentil coquelicot', groupe: 'comptines', niveau: 1, icone: '🌺', tempo: 100, quintes: -1, posD: 'F4', mesure: [2, 4], levee: 1.5, rythme: true,
    D: `A4:.5 A4:.5 G4:.5 F4 A4 C5:.5 C5:.5 G4:1.5 A4:.5 A4:.5 G4:.5 F4 A4 C5:.5 C5:.5 G4 R:.5 G4:.5 A4:.5 Bb4:.5 C5 C5 Bb4:.5 A4:.5 G4:3
        G4:.75 F4:.25 G4:.5 A4:.5 | F4:.5 F4:.5 F4:.5 F4:.5 | G4:.75 F4:.25 G4:.5 A4:.5 | F4:.5 F4:.5 F4`,
    accords: 'R:1.5 F:3 C7:3 F:3 C7:3 F:3 C7:3 C7:2 F:2 C7:2 F:2' }),
  ecrire({ id: 'guilleri', titre: 'Compère Guilleri', groupe: 'comptines', niveau: 2, icone: '🏹', tempo: 96, quintes: -1, mesure: [2, 4], levee: 0.5, rythme: true,
    D: `C4:.5 | F4:.5 F4:.5 F4:.5 A4:.5 | F4 F4:.5 C4:.5 | F4:.5 F4:.5 F4:.5 A4:.5 | F4:.5 F4:.25 F4:.25 F4:.5 F4:.5 | C5:.5 C5:.5 C5:.5 C5:.5 | D5 Bb4:.5 Bb4:.5 |
        Bb4:.5 Bb4:.5 Bb4:.5 D5:.5 | D5:.5 C5:.25 Bb4:.25 A4:.5 C5:.5 | C5:.5 Bb4:.25 A4:.25 G4:.5 Bb4:.5 | Bb4:.5 A4:.25 G4:.25 F4:.5 F4:.5 |
        G4:.25 F4:.25 E4:.25 D4:.25 C4 | R:.5 C4:.5 F4:.5 F4:.5 | G4:.75 G4:.25 G4:.5 G4:.5 | A4:.75 G4:.25 A4:.5 C5:.5 | Bb4 A4:.5 G4:.5 | F4:1.5`,
    accords: 'R:.5 F:2 F:2 F:2 F:2 F:2 Bb:2 Bb:2 Bb:1 F:1 C7:2 F:2 C7:2 F:2 C7:2 F:2 Bb:1 C7:1 F:1.5' }),
  ecrire({ id: 'tartine', titre: 'Dame Tartine', groupe: 'comptines', niveau: 1, icone: '🍞', tempo: 112, quintes: -1, mesure: [6, 8], levee: 1.5, rythme: true,
    D: (() => {
      const vers = 'C5 C5:.5 Bb4:.5 C5:.5 Bb4:.5';
      const petit = 'A4 A4:.5 A4:.5 Bb4:.5 G4:.5';
      return `F4 A4:.5 | ${vers} | A4 A4:.5 F4 A4:.5 | ${vers} | A4 R:.5 F4 A4:.5 | ${vers} | A4 A4:.5 F4 A4:.5 | ${vers} | ${petit} | ${petit} | ${petit} |
        C5 F4:.5 G4:.5 F4:.5 E4:.5 | F4 R:.5`;
    })(),
    accords: 'R:1.5 F:1.5 C7:1.5 F:3 F:1.5 C7:1.5 F:3 F:1.5 C7:1.5 F:3 F:1.5 C7:1.5 F:1.5 C7:1.5 F:1.5 C7:1.5 F:1.5 C7:1.5 F:1.5 C7:1.5 F:1.5' }),
  ecrire({ id: 'dumollet', titre: 'Bon voyage, Monsieur Dumollet', groupe: 'comptines', niveau: 1, icone: '🧳', tempo: 112, mesure: [6, 8], levee: 1.5, rythme: true,
    D: (() => {
      const vers = 'E4 C4:.5 G4:.5 A4:.5 B4:.5 | C5:1.5 C5:.5 B4:.5 A4:.5 | G4:.5 A4:.5 G4:.5 F4:.5 E4:.5 D4:.5';
      return `C5 G4:.5 | ${vers} | E4 C4:.5 C5 G4:.5 | ${vers} | C4:1.5`;
    })(),
    accords: 'R:1.5 C:1.5 G7:1.5 C:1.5 F:1.5 C:1.5 G7:1.5 C:3 C:1.5 G7:1.5 C:1.5 F:1.5 C:1.5 G7:1.5 C:1.5' }),
  ecrire({ id: 'lapalisse', titre: 'La Palisse', groupe: 'comptines', niveau: 2, icone: '⚔️', tempo: 92, mesure: [2, 4], rythme: true,
    D: (() => {
      const fin = 'F4:.5 F4:.5 D4:.5 D4:.5 | E4:.5 G4:.5 C4:.5 B3:.25 C4:.25 | E4:.5 D4:.5 C4:.5 B3:.5 | D4 C4:.5 R:.5';
      return `C4:.5 E4:.5 E4:.5 G4:.5 | F4:.5 D4:.5 D4:.5 D4:.25 D4:.25 | C4:.5 E4:.5 G4:.5 C5:.5 | A4 G4:.5 R:.5 | ${fin} |
        C5:.5 C5:.5 A4:.5 A4:.5 | B4:.5 D5:.5 G4:.5 F#4:.25 G4:.25 | B4:.5 A4:.5 G4:.5 F#4:.5 | A4 G4:.5 R:.5 | ${fin}`;
    })(),
    accords: 'C:2 G7:2 C:2 F:1 C:1 G7:2 C:2 C:1 G7:1 G7:1 C:1 F:2 G:2 G:1 D7:1 D7:1 G:1 G7:2 C:2 C:1 G7:1 G7:1 C:1' }),
  ecrire({ id: 'bois', titre: 'Nous n’irons plus au bois', groupe: 'comptines', niveau: 1, icone: '🌿', tempo: 96, quintes: -1, mesure: [2, 4], levee: 1.5, rythme: true,
    D: (() => {
      const vers = 'C5 D5 | C5:.75 Bb4:.25 A4:.5 C5:.5 | Bb4 A4:.5 G4:.5';
      return `F4:.5 A4:.5 Bb4:.5 | ${vers} | F4:.5 F4:.5 A4:.5 Bb4:.5 | ${vers} | F4:1.5 R:.5 | F4:.5 F4:.5 F4:.5 G4:.5 | F4 C4:.5 R:.5 | F4:.5 F4:.5 F4:.5 G4:.5 |
        F4 C4:.5 C5:.5 | A4 C5 | A4:.5 Bb4:.5 C5:.5 Bb4:.5 | G4:.5 F4:.5 E4 | F4 R`;
    })(),
    accords: 'R:1.5 F:1 Bb:1 F:2 C7:2 F:2 F:1 Bb:1 F:2 C7:2 F:2 F:2 F:2 F:2 F:2 F:2 F:2 C7:2 F:2' }),
  ecrire({ id: 'blonde', titre: 'Auprès de ma blonde', groupe: 'comptines', niveau: 2, icone: '🌸', tempo: 116, quintes: 1, mesure: [6, 8], levee: 0.5, rythme: true,
    D: (() => {
      const vers = 'B4 C5:.5 B4 A4:.5 | G4:1.5 G4:.5 R:.5 G4:.5 | D5 D5:.5 E5 E5:.5';
      const refrain = 'G4:1.5 A4:.5 B4:.5 C5:.5 | B4:1.5 D5 R:.5 | A4 C5:.5 B4 A4:.5';
      return `B4:.5 | ${vers} | D5:1.5 R B4:.5 | ${vers} | D5:1.5 R D5:.5 | E5 E5:.5 E5 B4:.5 | C5:1.5 C5:.5 R:.5 C5:.5 | D5 D5:.5 D5 A4:.5 | B4:2 R |
        ${refrain} | G4 E4:.5 D4:1.5 | ${refrain} | G4:1.5 R`;
    })(),
    accords: 'R:.5 G:1.5 D7:1.5 G:3 G:1.5 C:1.5 G:3 G:1.5 D7:1.5 G:3 G:1.5 C:1.5 G:3 Em:3 Am:3 D7:3 G:3 G:3 G:3 D7:3 G:1.5 D7:1.5 G:3 G:3 D7:3 G:2.5' }),

  /* ---------- Folklore d'ici ---------- */
  ecrire({ id: 'fontaine', titre: 'À la claire fontaine', groupe: 'ici', niveau: 1, icone: '⛲', tempo: 80, quintes: -1, posD: 'F4', mesure: [2, 4],
    D: `F4 F4:.5 A4:.5 | A4:.5 G4:.5 A4:.5 G4:.5 | F4 F4:.5 A4:.5 | A4:.5 G4:.5 A4 | A4 A4:.5 G4:.5 | F4:.5 A4:.5 C5:.5 A4:.5 |
        C5 C5:.5 A4:.5 | F4:.5 A4:.5 G4 | F4 F4:.5 A4:.5 | A4:.5 G4:.25 F4:.25 A4:.5 F4:.5 | A4 A4:.5 G4:.25 F4:.25 | A4:.5 G4:.5 F4`,
    accords: 'F:2 F:1 C7:1 F:2 C7:1 F:1 F:2 F:2 F:2 F:1 C7:1 F:2 C7:1 F:1 F:2 C7:1 F:1' }),
  ecrire({ id: 'canadienne', titre: 'Vive la Canadienne', groupe: 'ici', niveau: 2, icone: '💃', tempo: 96, mesure: [2, 4], rythme: true,
    D: (() => {
      const debut = `G4:.5 G4:.25 G4:.25 G4:.5 C5:.5 | G4:.75 F4:.25 E4:.5 R:.5 | C4:.75 D4:.25 E4:.5 G4:.5 | G4:.25 F4:.25 E4:.25 F4:.25 D4:.5 R:.5 |
        G4:.5 G4:.25 G4:.25 G4:.5 C4:.5 | G4:.75 F4:.25 E4:.5 C4:.5 | D4:.5 E4:.25 F4:.25 E4:.5 D4:.5`;
      return `${debut} | C4:.75 C4:.25 C4:.5 E4:.5 | G4:.5 G4:.5 G4:.5 A4:.5 | G4:.5 F4:.5 E4:.5 F4:.5 | G4 A4 | G4:.5 R:.25 C4:.25 C4:.5 E4:.5 |
        G4:.5 G4:.5 G4:.5 A4:.5 | G4:.5 F4:.5 E4:.5 F4:.5 | G4 A4 | G4:1.5 R:.5 | ${debut} | C4:2`;
    })(),
    accords: 'C:2 C:2 C:2 G7:2 C:2 C:2 G7:2 C:2 C:2 C:2 C:1 F:1 C:2 C:2 C:2 C:1 F:1 C:2 C:2 C:2 C:2 G7:2 C:2 C:2 G7:2 C:2' }),
  ecrire({ id: 'bonvent', titre: 'V’là l’bon vent', groupe: 'ici', niveau: 2, icone: '🦆', tempo: 100, mesure: [2, 4], rythme: true,
    D: (() => {
      const refrain = `E4:.5 A4:.5 A4 | E4:.5 A4:.25 A4:.25 A4 | E4:.5 A4:.5 A4:.5 A4:.25 B4:.25 | C5:.5 C5:.5 B4:.5 B4:.5 |
        E4:.5 A4:.5 A4 | E4:.5 A4:.25 A4:.25 A4 | E4:.5 A4:.5 A4:.5 A4:.25 B4:.25`;
      return `${refrain} | C5:.5 B4:.5 A4:.5 E4:.5 | A4:.5 C5:.5 B4:.5 A4:.5 | G4:.5 B4:.5 A4:.5 E4:.5 | A4:.5 C5:.5 B4:.5 A4:.5 |
        G4:.5 B4:.5 A4:.5 E4:.5 | A4:.5 C5:.5 B4:.5 A4:.5 | A4:.5 G4:.5 G4 | ${refrain} | C5:.5 B4:.5 A4`;
    })(),
    accords: 'Am:2 Am:2 Am:2 Am:1 Em:1 Am:2 Am:2 Am:2 E7:1 Am:1 Am:2 Em:1 Am:1 Am:2 Em:1 Am:1 Am:2 G:2 Am:2 Am:2 Am:2 Am:1 Em:1 Am:2 Am:2 Am:2 E7:1 Am:1' }),
  ecrire({ id: 'boule', titre: 'En roulant ma boule', groupe: 'ici', niveau: 2, icone: '🎳', tempo: 116, mesure: [6, 8], rythme: true,
    D: (() => {
      const refrain = 'E5 D5:.5 C5 G4:.5 | A4:.5 G4:.5 A4:.5 G4:1.5 | E5 D5:.5 C5 G4:.5 | A4 B4:.5 C5 R:.5';
      return `${refrain} | C5 D5:.5 C5 G4:.5 | A4 A4:.5 G4:1.5 | C5 D5:.5 C5 G4:.5 | A4:1.5 G4 G4:.5 |
        C5 C5:.5 D5 C5:.5 | E5 C5:.5 D5 C5:.5 | E5 C5:.5 D5 C5:.5 | E5:.5 D5:.5 C5:.5 D5:1.5 | ${refrain}`;
    })(),
    accords: 'C:3 F:1.5 C:1.5 C:3 G7:1.5 C:1.5 C:3 F:1.5 C:1.5 C:3 F:1.5 C:1.5 C:1.5 G7:1.5 C:1.5 G7:1.5 C:1.5 G7:1.5 C:1.5 G7:1.5 C:3 F:1.5 C:1.5 C:3 G7:1.5 C:1.5' }),
  ecrire({ id: 'saint-malo', titre: 'À Saint-Malo, beau port de mer', groupe: 'ici', niveau: 1, icone: '⚓', tempo: 92, mesure: [2, 4], posD: 'C4', rythme: true,
    D: `C4:.5 C4:.25 C4:.25 C4:.5 E4:.5 | C4:.5 E4:.5 D4 | C4:.5 C4:.25 C4:.25 C4:.5 E4:.5 | C4:.5 E4:.5 D4 |
        D4:.5 E4:.25 F4:.25 G4:.5 G4:.5 | G4:.5 G4:.5 E4:.5 C4:.25 D4:.25 | E4:.5 E4:.5 E4:.5 D4:.25 C4:.25 |
        D4:.5 D4:.25 E4:.25 D4:.5 C4:.25 D4:.25 | E4:.75 E4:.25 E4:.5 G4:.5 | E4:.5 D4:.5 C4:.5 R:.5`,
    accords: 'C:2 C:1 G7:1 C:2 C:1 G7:1 G7:2 C:2 C:2 G7:2 C:2 G7:1 C:1' }),
  ecrire({ id: 'moine', titre: 'Si mon moine voulait danser', groupe: 'ici', niveau: 2, icone: '🕺', tempo: 100, quintes: -1, mesure: [2, 4], levee: 0.5, rythme: true,
    D: `C4:.5 | F4:.5 A4:.5 A4:.5 G4:.25 F4:.25 | G4:.5 G4:.5 A4:.75 G4:.25 | F4:.5 A4:.5 A4:.5 G4:.25 F4:.25 | G4:.5 A4:.5 F4:.5 R:.25 C4:.25 |
        F4:.5 A4:.5 A4:.5 G4:.25 F4:.25 | G4:.5 G4:.5 A4:.75 G4:.25 | F4:.5 A4:.5 A4:.5 G4:.25 F4:.25 | G4:.5 A4:.5 F4:.5 R:.5 |
        F4:.75 A4:.25 C5:.5 C5:.5 | Bb4 A4:.75 G4:.25 | F4:.75 A4:.25 C5:.5 C5:.5 | Bb4 A4:.75 G4:.25 |
        F4:.5 A4:.5 A4:.5 G4:.25 F4:.25 | G4:.5 G4:.5 A4:.75 G4:.25 | F4:.5 A4:.5 A4:.5 G4:.25 F4:.25 | G4:.5 A4:.5 F4:.5`,
    accords: 'R:.5 F:2 C7:1 F:1 F:2 C7:1 F:1 F:2 C7:1 F:1 F:2 C7:1 F:1 F:2 Bb:1 F:1 F:2 Bb:1 F:1 F:2 C7:1 F:1 F:2 C7:1 F:.5' }),
  ecrire({ id: 'aviron', titre: 'C’est l’aviron', groupe: 'ici', niveau: 1, icone: '🛶', tempo: 100, mesure: [2, 4], rythme: true,
    D: `E4 E4:.5 D4:.5 | C4:1.5 G4:.5 | G4:.5 G4:.5 G4:.5 G4:.5 | A4 G4:.5 R:.5 | G4 G4:.5 G4:.5 | C5:1.5 G4:.5 |
        G4:.5 G4:.5 G4:.5 F4:.5 | E4 D4:.5 R:.5 | C4 C4:.5 D4:.5 | E4 D4:.5 C4:.5 | B3:.5 C4:.5 D4:.5 E4:.5 | F4 D4:.5 R:.5 |
        C4 C4:.5 D4:.5 | E4 D4:.5 C4:.5 | B3 D4 | C4:2`,
    accords: 'C:2 C:2 C:2 F:1 C:1 C:2 C:2 C:1 G7:1 C:1 G7:1 C:2 C:2 G7:2 G7:2 C:2 C:2 G7:2 C:2' }),

  /* ---------- Ancienne France ----------
     Airs relevés dans « Chants et chansons populaires de la France » (Du Mersan, 1848). Les accords sont de nous. */
  ecrire({ id: 'pauvre-jacques', titre: 'Pauvre Jacques', groupe: 'ancienne', niveau: 2, icone: '🐄', histoire: '1789. Loin de sa fiancée, Jacques gardait les vaches de la sœur du roi.',
    tempo: 72, quintes: 1, mesure: [2, 4], rythme: true,
    D: (() => {
      const refrain = `B4:1.5 B4:.5 | D5:.5 C5:.5 C5:.5 C5:.5 | A4:.5 B4:.5 C5:.5 A4:.5 | G4:2 | D4:.5 D4:.5 G4:.5 B4:.5 | A4 A4:.5 A4:.5 | B4:2 | A4:2 |
        B4 B4:.5 B4:.5 | D5:.5 C5:.5 C5:.5 C5:.5 | A4:.5 B4:.5 C5:.5 A4:.5 | G4:2 | D5:.5 D5:.5 C5:.5 B4:.5 | A4 C5:.5 A4:.5 | G4 A4 | B4:2 |
        D5:.5 D5:.5 G5:.5 B4:.5 | A4:.5 C5:.5 E5:.5 C5:.5 | B4 A4 | G4:2`;
      return `${refrain} | B4 A4:.5 C5:.5 | B4 D5:.5 B4:.5 | D5:.5 C5:.5 B4:.5 A4:.5 | G4:2 | G4 G4 | E5:1.5 D5:.5 | E5:.5 D5:.5 C5:.5 B4:.5 | B4 A4 |
        A4 F#5:.5 D5:.5 | D5:.5 C#5:.5 C#5:.5 B4:.5 | C#5 B4:.5 A4:.5 | D5:2 | A4 A4:.5 A4:.5 | A4:.5 G4:.5 B4:.5 G4:.5 | F#4 E4 | D4:2 | ${refrain}`;
    })(),
    accords: (() => {
      const refrain = 'G:2 D7:4 G:4 D7:2 G:2 D7:2 G:2 D7:4 G:4 D7:2 G:1 D7:1 G:4 C:2 G:1 D7:1 G:2';
      return `${refrain} G:1 D7:1 G:2 D7:2 G:4 C:3 G:1 G:1 D:1 D:2 A7:4 D:4 Em:2 D:1 A7:1 D7:2 ${refrain}`;
    })() }),
  ecrire({ id: 'henri-quatre', titre: 'Vive Henri IV', groupe: 'ancienne', niveau: 2, icone: '👑', histoire: 'Vers 1600, pour le bon roi Henri. Les rois en ont fait leur hymne en 1814.',
    tempo: 120, quintes: -1, rythme: true,
    D: (() => {
      const debut = 'D5:2 D5 D5 | C5:2 C5 F5 | E5 D5 C#5 D5 | A4:4';
      return `${debut} | ${debut} | F5:2 E5 D5 | E5:2 E5 E5 | D5 D5 C5 Bb4 | A4 A4:.5 Bb4:.5 C5 C5 | F4:2 F4 F4 | G4 G4 A4 A4 | D5:2 R:2`;
    })(),
    accords: 'Dm:4 F:4 A:3 Dm:1 A:4 Dm:4 F:4 A:3 Dm:1 A:4 Dm:4 A:4 Dm:2 Gm:2 F:4 Dm:4 Gm:2 A:2 Dm:4' }),
  ecrire({ id: 'pleut-bergere', titre: 'Il pleut, il pleut, bergère', groupe: 'ancienne', niveau: 2, icone: '🌧️', histoire: '1780. Paroles de Fabre d’Églantine, musique de Simon.',
    tempo: 92, quintes: 1, mesure: [6, 8], levee: 0.5, rythme: true,
    D: `B4:.5 | D5 B4:.5 D5 B4:.5 | G4:1.5 D4:1.5 | G4:.75 F#4:.25 G4:.5 A4 A4:.5 | B4:3 | B4:.75 A4:.25 B4:.5 C5 C5:.5 | D5:1.5 B4:1.5 |
        D5:.75 E5:.25 D5:.5 D5:.5 C5:.5 B4:.5 | B4:1.5 A4:1.5 | A4:.75 B4:.25 A4:.5 A4 C5:.5 | B4:1.5 D5:1.5 | C5:.75 B4:.25 A4:.5 B4 G4:.5 |
        B4:1.5 A4 B4:.5 | D5 B4:.5 D5 B4:.5 | C5:1.5 E5:1.5 | D5:.75 E5:.25 D5:.5 A4 B4:.5 | G4:2.5`,
    accords: 'R:.5 G:3 G:3 G:1.5 D7:1.5 G:3 G:1.5 D7:1.5 G:3 G:3 G:1.5 D7:1.5 D7:3 G:3 D7:1.5 G:1.5 G:1.5 D7:1.5 G:3 C:3 G:1.5 D7:1.5 G:2.5' }),
  ecrire({ id: 'tour-garde', titre: 'La tour, prends garde', groupe: 'ancienne', niveau: 1, icone: '🏰', histoire: 'Très vieille ronde. Chacun joue un rôle : la tour, le capitaine, le duc.',
    tempo: 126, mesure: [6, 8], levee: 0.5, posD: 'C5', rythme: true,
    D: (() => {
      const vers = 'C5 D5:.5 E5:.5 C5:.5 E5:.5 | C5 D5:.5 E5:.5 C5:.5 E5:.5 | G5:1.5 E5:.5 C5:.5 D5:.5';
      const deux = `${vers} | C5:.5 C5 R E5:.5`; // « a-bat-tre »
      const une = `${vers} | C5:1.5 R E5:.5`; // « Bour-bon »
      return `E5:.5 | ${deux} | ${deux} | ${une} | ${une} | ${une} | ${une} | ${une} | ${vers} | C5:1.5 R`;
    })(),
    accords: `R:.5 ${Array(8).fill('C:7.5 G7:1.5 C:3').join(' ').replace(/3$/, '2.5')}` }),
  ecrire({ id: 'gabrielle', titre: 'Charmante Gabrielle', groupe: 'ancienne', niveau: 2, icone: '🌹', histoire: 'Vers 1600, pour Gabrielle d’Estrées, aimée du roi Henri IV.',
    tempo: 84, mesure: [3, 4], rythme: true,
    D: (() => {
      const debut = 'G4 G4 C5 | B4 A4 G4 | C5 C5 E5 | G5:2 E5 | D5:.25 C5:.25 D5:.5 E5 D5 | C5:3';
      const vers = 'C5 D5 E5 | C5 B4 A4 | D5 B4 C5';
      return `${debut} | ${debut} | ${vers} | D5 F5:2 | E5:2 D5 | ${vers} | D5:2 E5:.25 D5:.25 C5:.25 D5:.25 | C5:3`;
    })(),
    accords: 'C:3 G:3 C:6 G:3 C:3 C:3 G:3 C:6 G:3 C:3 C:3 Am:3 G:2 C:1 Dm:3 C:2 G:1 C:3 Am:3 G:2 C:1 G:3 C:3' }),
  ecrire({ id: 'malbrough', titre: 'Malbrough s’en va-t-en guerre', groupe: 'ancienne', niveau: 2, icone: '🏇', histoire: '18e siècle. Une moquerie du duc de Marlborough, à la mode chez Marie-Antoinette.', tempo: 104, quintes: 1, mesure: [6, 8], levee: 0.5, rythme: true,
    D: (() => {
      const refrain = `B4 B4:.5 B4 A4:.5 | C5:1.5 B4:.75 C5:.25 B4:.5 | A4 A4:.5 A4:.75 G4:.25 A4:.5 | B4:1.5 G4 D4:.5 |
        B4 B4:.5 B4 A4:.5 | C5:1.5 B4 D5:.5 | B4 G4:.5 A4 F#4:.5`;
      return `D4:.5 | ${refrain} | G4:2 R:.5 D5:.5 | D5 B4:.5 E5 E5:.5 | D5:2.5 D5:.5 | D5 B4:.5 E5 E5:.5 | D5:2.5 D4:.5 | ${refrain} | G4:2 R:.5`;
    })(),
    accords: 'R:.5 G:3 C:1.5 G:1.5 D7:3 G:3 G:3 C:1.5 G:1.5 G:1.5 D7:1.5 G:3 G:1.5 C:1.5 G:3 G:1.5 C:1.5 G:3 G:3 C:1.5 G:1.5 D7:3 G:3 G:3 C:1.5 G:1.5 G:1.5 D7:1.5 G:2.5' }),

  /* ---------- Airs d'ailleurs ---------- */
  ecrire({ id: 'saints', titre: 'Oh, When the Saints', auteur: 'Gospel américain', groupe: 'ailleurs', niveau: 1, icone: '🎺', tempo: 144, levee: 3, posD: 'C4', rythme: true,
    D: `C4 E4 F4 | G4:4 | R C4 E4 F4 | G4:4 | R C4 E4 F4 | G4:2 E4:2 | C4:2 E4:2 | D4:4 | R E4 E4 D4 | C4:3 C4 | E4:2 G4:2 |
        G4 F4:3 | R F4 E4 F4 | G4:2 E4:2 | C4:2 D4:2 | C4:4`,
    accords: 'R:3 C C C C C C G7 G7 C C7 F F C C:2 G7:2 C' }),
  ecrire({ id: 'camptown', titre: 'Camptown Races', auteur: 'Foster', groupe: 'ailleurs', niveau: 1, icone: '🐎', tempo: 160, rythme: true,
    D: (() => {
      const vers = 'G4 G4 E4 G4 | A4 G4 E4:2 | E4 D4:3 | E4 D4:3 | G4 G4 E4 G4 | A4 G4 E4:2 | D4:2 E4 D4 | C4:4';
      return `${vers} | ${vers} | C4 C4 E4 G4 | C5:4 | A4 A4 C5 A4 | G4:4 | G4 G4 E4 G4 | A4 G4 E4:2 | D4 F4 E4 D4 | C4:4`;
    })(),
    accords: 'C C G7 G7 C C G7 C C C G7 G7 C C G7 C C C F C C C G7 C' }),
  ecrire({ id: 'susanna', titre: 'Oh! Susanna', auteur: 'Foster', groupe: 'ailleurs', niveau: 1, icone: '🪕', tempo: 144, levee: 1, rythme: true,
    D: `C4:.5 D4:.5 | E4 G4 G4:1.5 A4:.5 | G4 E4 C4:1.5 D4:.5 | E4 E4 D4 C4 | D4:3 C4:.5 D4:.5 | E4 G4 G4:1.5 A4:.5 | G4 E4 C4:1.5 D4:.5 |
        E4 E4 D4 D4 | C4:3 R | F4:2 F4:2 | A4 A4:2 A4 | G4 G4 E4 C4 | D4:3 C4:.5 D4:.5 | E4 G4 G4:1.5 A4:.5 | G4 E4 C4:1.5 D4:.5 | E4 E4 D4 D4 | C4:3`,
    accords: 'R:1 C C C G7 C C C:2 G7:2 C F F C G7 C C C:2 G7:2 C:3' }),
  ecrire({ id: 'yankee', titre: 'Yankee Doodle', auteur: 'Air américain', groupe: 'ailleurs', niveau: 2, icone: '🥁', tempo: 100, quintes: -1, mesure: [2, 4], rythme: true,
    D: `F4:.5 F4:.5 G4:.5 A4:.5 | F4:.5 A4:.5 G4:.5 E4:.5 | F4:.5 F4:.5 G4:.5 A4:.5 | F4 E4:.5 C4:.5 | F4:.5 F4:.5 G4:.5 A4:.5 | Bb4:.5 A4:.5 G4:.5 F4:.5 |
        E4:.5 C4:.5 D4:.5 E4:.5 | F4 F4:.5 R:.5 | D4:.75 E4:.25 D4:.5 C4:.5 | D4:.5 E4:.5 F4 | C4:.75 D4:.25 C4:.5 Bb3:.5 | A3:.5 Bb3:.5 C4 |
        D4:.75 E4:.25 D4:.5 C4:.5 | D4:.5 E4:.5 F4:.5 D4:.5 | C4:.5 F4:.5 E4:.5 G4:.5 | F4 F4:.5 R:.5`,
    accords: 'F:2 F:1 C7:1 F:2 F:1 C7:1 F:2 Bb:2 C7:2 F:2 Bb:2 Bb:1 F:1 F:2 F:2 Bb:2 Bb:2 C7:2 F:2' }),
  ecrire({ id: 'jug', titre: 'Little Brown Jug', auteur: 'Winner', groupe: 'ailleurs', niveau: 1, icone: '🏺', tempo: 160, rythme: true,
    D: `E4 G4 G4 G4 | F4 A4 A4 A4 | B4 B4 A4 B4 | C5 D5 E5:2 | E4 G4 G4 G4 | F4 A4 A4:2 | B4 B4 A4 B4 | D5 C5 C5:2 |
        E4 G4 G4:2 | F4 A4 A4:2 | B4:.5 B4:.5 B4 A4 B4 | C5 D5 E5:2 | E4 G4 G4:2 | F4 A4 A4:2 | B4:.5 B4:.5 B4 A4 B4 | D5 C5 C5:2`,
    accords: 'C F G7 C C F G7 C C F G7 C C F G7 C' }),
  ecrire({ id: 'grace', titre: 'Amazing Grace', auteur: 'Air américain', groupe: 'ailleurs', niveau: 1, icone: '🕊️', tempo: 84, quintes: -1, mesure: [3, 4], levee: 1,
    D: `C4 | F4:2 A4:.5 F4:.5 | A4:2 G4 | F4:2 D4 | C4:2 C4 | F4:2 A4:.5 F4:.5 | A4:2 G4 | C5:3 | R:2 A4 |
        C5:2 A4:.5 F4:.5 | A4:2 G4 | F4:2 D4 | C4:2 C4 | F4:2 A4:.5 F4:.5 | A4:2 G4 | F4:3 | R:2`,
    accords: 'R:1 F:3 F:3 Bb:3 F:3 F:3 F:3 C7:3 C7:3 F:3 F7:3 Bb:3 F:3 F:3 C7:3 F:3 F:2' }),
  ecrire({ id: 'clementine', titre: 'Oh My Darling, Clementine', auteur: 'Montrose', groupe: 'ailleurs', niveau: 1, icone: '⛏️', tempo: 116, quintes: -1, mesure: [3, 4], levee: 1, rythme: true,
    D: (() => {
      const vers = 'F4 C4 A4:.75 A4:.25 | A4 F4 F4:.75 A4:.25 | C5 C5 Bb4:.75 A4:.25 | G4:2 G4:.75 A4:.25 | Bb4 Bb4 A4:.75 G4:.25 | A4 F4 F4:.75 A4:.25 | G4 C4 E4:.75 G4:.25';
      return `F4:.75 F4:.25 | ${vers} | F4:2 F4:.75 F4:.25 | ${vers} | F4:2`;
    })(),
    accords: 'R:1 F:3 F:3 F:3 C7:3 C7:3 F:3 C7:3 F:3 F:3 F:3 F:3 C7:3 C7:3 F:3 C7:3 F:2' }),
  ecrire({ id: 'bonnie', titre: 'My Bonnie', auteur: 'Air écossais', groupe: 'ailleurs', niveau: 2, icone: '🌊', tempo: 144, mesure: [3, 4], levee: 1, rythme: true,
    D: `G4 | E5 D5 C5 | D5 C5 A4 | G4 E4:2 | R:2 G4 | E5 D5 C5 | C5 B4 C5 | D5:3 | R:2 G4 | E5 D5 C5 | D5 C5 A4 | G4 E4:2 | R:2 G4 |
        A4 D5 C5 | B4 A4 B4 | C5:3 | R:3 | G4:3 | C5:3 | A4:3 | D5:2 C5 | B4 B4 B4 | B4 A4 B4 | C5:2 D5 | E5:3 |
        G4:3 | C5:3 | A4:3 | D5:2 C5 | B4 B4 B4 | B4 A4 B4 | C5:3 | R:2`,
    accords: 'R:1 C:3 F:3 C:3 C:3 C:3 D7:3 G7:3 G7:3 C:3 F:3 C:3 C:3 F:3 G7:3 C:3 C:3 C:3 C:3 F:3 D7:3 G7:3 G7:3 C:3 C:3 C:3 C:3 F:3 D7:3 G7:3 G7:3 C:3 C:2' }),
  ecrire({ id: 'riviere', titre: 'Red River Valley', auteur: 'Air nord-américain', groupe: 'ailleurs', niveau: 2, icone: '🤠', tempo: 120, quintes: -1, levee: 2, rythme: true,
    D: `C4 F4 | A4:2 A4 A4 | A4:2 G4 A4 | G4 F4:3 | R:2 C4 F4 | A4:2 F4 A4 | C5:2 Bb4 A4 | G4:4 | R:2 C5 Bb4 | A4:2 A4 G4 | F4:2 G4 A4 |
        C5 Bb4:3 | R:2 D4 C#4 | C4:2 E4 F4 | G4:2 A4 G4 | F4:4 | R:2`,
    accords: 'R:2 F F F F F F C7 C7 F F Bb Bb C7 C7 F F:2' }),
  ecrire({ id: 'greensleeves', titre: 'Greensleeves', auteur: 'Air anglais', groupe: 'ailleurs', niveau: 2, icone: '🏰', tempo: 116, quintes: -1, mesure: [3, 4], levee: 1, rythme: true,
    D: `D4 | F4:2 G4 | A4:1.5 Bb4:.5 A4 | G4:2 E4 | C4:1.5 D4:.5 E4 | F4:2 D4 | D4:1.5 C#4:.5 D4 | E4:2 C#4 | A3:2 D4 |
        F4:2 G4 | A4:1.5 Bb4:.5 A4 | G4:2 E4 | C4:1.5 D4:.5 E4 | F4:1.5 E4:.5 D4 | C#4 B3 C#4 | D4:3 | D4:3 |
        C5:3 | C5 Bb4 A4 | G4:2 E4 | C4:1.5 D4:.5 E4 | F4:3 | D4 C#4 D4 | E4:2 C#4 | A3:3 |
        C5:3 | C5 Bb4 A4 | G4:2 E4 | C4:1.5 D4:.5 E4 | F4:1.5 E4:.5 D4 | C#4 B3 C#4 | D4:3 | D4:2`,
    accords: 'R:1 Dm:3 Dm:3 C:3 C:3 Dm:3 Dm:3 A7:3 A7:3 Dm:3 Dm:3 C:3 C:3 Dm:3 A7:3 Dm:3 Dm:3 F:3 F:3 C:3 C:3 Dm:3 Dm:3 A7:3 A7:3 F:3 F:3 C:3 C:3 Bb:3 A7:3 Dm:3 Dm:2' }),
  ecrire({ id: 'marin', titre: 'Drunken Sailor', auteur: 'Chant de marins', groupe: 'ailleurs', niveau: 2, icone: '🏴‍☠️', tempo: 168, rythme: true,
    D: `A4 A4:.5 A4:.5 A4 A4:.5 A4:.5 | A4 D4 F4 A4 | G4 G4:.5 G4:.5 G4 G4:.5 G4:.5 | G4 C4 E4 G4 | A4 A4:.5 A4:.5 A4 A4:.5 A4:.5 | A4 B4 C5 D5 |
        A4 G4 F4 E4 | D4:2 D4:2 | A4:2 A4:2 | A4 D4 F4 A4 | G4:2 G4:2 | G4 C4 E4 G4 | A4:2 A4:2 | A4 B4 C5 D5 | A4 G4 F4 E4 | D4:2 D4:2`,
    accords: 'Dm Dm C C Dm Dm F:2 C:2 Dm Dm Dm C C Dm Dm F:2 C:2 Dm' }),
  ecrire({ id: 'cucaracha', titre: 'La Cucaracha', auteur: 'Air mexicain', groupe: 'ailleurs', niveau: 2, icone: '🌶️', tempo: 144, mesure: [3, 4], rythme: true,
    D: `G3:.5 G3:.5 C4:.5 C4:.5 E4:.5 E4:.5 | G4 E4:2 | G4:.5 G4:.5 A4:.5 G4:.5 F4:.5 E4:.5 | F4 D4:2 | G3:.5 G3:.5 B3:.5 B3:.5 D4:.5 D4:.5 | F4 D4:2 |
        G4:.5 A4:.5 G4:.5 F4:.5 E4:.5 D4:.5 | E4 C4:.5 G3:.5 G3:.5 G3:.5 | C4 E4:.75 G3:.25 G3:.75 G3:.25 | C4 E4:2 |
        C4:.5 B3:.5 C4:.5 B3:.5 C4:.5 C#4:.5 | D4:1.5 G3:.5 G3:.5 G3:.5 | B3 D4:.75 G3:.25 G3:.75 G3:.25 | B3 D4:2 | G4:.5 A4:.5 G4:.5 F4:.5 E4:.5 D4:.5 | C4:3`,
    accords: 'C:3 C:3 C:3 G7:3 G7:3 G7:3 G7:3 C:3 C:3 C:3 C:3 G7:3 G7:3 G7:3 G7:3 C:3' }),
  ecrire({ id: 'auld', titre: 'Ce n’est qu’un au revoir', auteur: 'Air écossais', groupe: 'ailleurs', niveau: 2, icone: '👋', tempo: 72, quintes: -1, mesure: [2, 4], levee: 0.5, rythme: true,
    D: `C4:.5 | F4:.75 F4:.25 F4:.5 A4:.5 | G4:.75 F4:.25 G4:.5 A4:.5 | F4:.5 F4:.5 A4:.5 C5:.5 | D5:1.5 F5:.5 | C5:.75 A4:.25 A4:.5 F4:.5 |
        G4:.75 F4:.25 G4:.5 A4:.5 | F4:.75 D4:.25 D4:.5 C4:.5 | F4:1.5 D5:.5 | C5:.25 A4:.75 A4:.5 F4:.5 | G4:.75 F4:.25 G4:.5 A4:.5 |
        C5:.25 A4:.75 A4:.5 C5:.5 | D5:1.5 F5:.5 | C5:.75 A4:.25 A4:.5 F4:.5 | G4:.75 F4:.25 G4:.5 A4:.5 | F4:.25 D4:.75 D4:.5 C4:.5 | F4:1.5`,
    accords: 'R:.5 F:2 C7:2 F:2 Bb:2 F:2 C7:2 Bb:1 C7:1 F:2 F:2 C7:2 F:2 Bb:2 F:2 C7:2 Bb:1 C7:1 F:1.5' }),
  ecrire({ id: 'lucia', titre: 'Santa Lucia', auteur: 'Air napolitain', groupe: 'ailleurs', niveau: 3, icone: '🌅', tempo: 126, mesure: [3, 4], rythme: true,
    D: (() => {
      const vers = 'G4 G4:1.5 C5:.5 | C5:.5 B4:.5 B4:2 | F4 F4:1.5 A4:.5 | A4:.5 G4:.5 G4:2 | E4 A4 G4 | G4:.5 F#4:.5 F4:2 | F4 E4 D4 | A4 G4:2';
      const refrain = 'E5 D5 C5 | B4:.5 A4:.5 D5:2 | D5 C5 A4 | F#4:.5 G4:.5 C5:2 | E5:.5 C5:.5 C5:.5 G4:.5 G4:.5 E4:.5 | F4:.5 D5:.5 D5:2';
      return `${vers} | ${vers} | ${refrain} | D5 A4:1.5 B4:.5 | D5 C5:2 | ${refrain} | D5 E5:1.5 D5:.5 | D5 C5:2`;
    })(),
    accords: `C:3 G7:3 G7:3 C:3 C:3 Dm:3 G7:3 C:3 C:3 G7:3 G7:3 C:3 C:3 Dm:3 G7:3 C:3 C:3 Dm:3 F:3 C:3 C:3 Dm:3 G7:3 C:3 C:3 Dm:3 F:3 C:3 C:3 Dm:3 G7:3 C:3` }),
  ecrire({ id: 'blues', titre: 'Le blues du chat gris', auteur: 'Air écrit pour l’application', groupe: 'ailleurs', niveau: 2, icone: '🐱', tempo: 116, quintes: -1, rythme: true,
    D: `C4:.5 Eb4:.5 E4 G4 A4 | G4:2 R:2 | C4:.5 Eb4:.5 E4 G4 A4 | G4:4 | F4:.5 G4:.5 A4 C5 D5 | C5:2 R:2 | C4:.5 Eb4:.5 E4 G4 A4 | G4:4 |
        B4 B4 A4 G4 | A4 A4 G4 F4 | G4 E4 Eb4:.5 D4:.5 C4 | C4:4`,
    accords: 'C7 C7 C7 C7 F7 F7 C7 C7 G7 F7 C7 C7' }),

  /* ---------- Classiques ---------- */
  ecrire({ id: 'largo', titre: 'Symphonie du Nouveau Monde', auteur: 'Dvořák', groupe: 'classiques', niveau: 1, icone: '🌄', tempo: 60,
    D: (() => {
      const theme = 'E4:1.5 G4:.5 G4:2 | E4:1.5 D4:.5 C4:2';
      const milieu = 'A4:1.5 C5:.5 C5:2 | B4 G4 A4:2 | A4:1.5 C5:.5 B4 G4 | A4:4';
      return `${theme} | D4 E4 G4:1.5 E4:.5 | D4:4 | ${theme} | D4 E4 D4:1.5 C4:.5 | C4:4 | ${milieu} |
        ${theme} | D4 E4 G4:1.5 E4:.5 | D4:4 | E4:1.5 G4:.5 G4:2 | C5:1.5 D5:.5 E5:2 | D5 C5 D5:1.5 A4:.5 | C5:4`;
    })(),
    accords: 'C Am F:2 C:2 G7 C Am F:2 G7:2 C F G:2 F:2 F:2 G:2 F C Am F:2 C:2 G7 C Am Dm:2 G7:2 C' }),
  ecrire({ id: 'berceuse', titre: 'Berceuse', auteur: 'Brahms', groupe: 'classiques', niveau: 2, icone: '🌜', tempo: 80, mesure: [3, 4], levee: 1, rythme: true,
    D: `E4:.5 E4:.5 | G4:1.5 E4:.5 E4 | G4:2 E4:.5 G4:.5 | C5 B4:1.5 A4:.5 | A4 G4 D4:.5 E4:.5 | F4 D4 D4:.5 E4:.5 | F4:2 D4:.5 F4:.5 |
        B4:.5 A4:.5 G4 B4 | C5:2 C4:.5 C4:.5 | C5:2 A4:.5 F4:.5 | G4:2 E4:.5 C4:.5 | F4 G4 A4 | G4:2 C4:.5 C4:.5 |
        C5:2 A4:.5 F4:.5 | G4:2 E4:.5 C4:.5 | F4 E4 D4 | C4:2`,
    accords: 'R:1 C:3 C:3 C:3 C:3 G7:3 G7:3 G7:3 C:3 F:3 C:3 G7:3 C:3 F:3 C:3 G7:3 C:2' }),
  ecrire({ id: 'danube', titre: 'Le beau Danube bleu', auteur: 'Strauss', groupe: 'classiques', niveau: 2, icone: '🦢', tempo: 152, mesure: [3, 4], levee: 1, rythme: true,
    D: `C4 | C4 E4 G4 | G4:3 | R:3 | R:2 C4 | C4 E4 G4 | G4:3 | R:3 | R:2 B3 | B3 D4 A4 | A4:3 | R:3 | R:2 B3 | B3 D4 A4 | A4:3 | R:3 | R:2 C4 |
        C4 E4 G4 | C5:3 | R:3 | R:2 C4 | C4 E4 G4 | C5:3 | R:3 | R:2 D4 | D4 F4 A4 | A4:3 | A4 F#4 G4 | E5:3 | E5 C5 E4 | E4:2 D4 | A4:2 G4 | C4:2`,
    A: `R | R:3 | R:2 E5+G5 | E5+G5 R C5+E5 | C5+E5 R:2 | R:3 | R:2 F5+G5 | F5+G5 R B4+F5 | B4+F5 R:2 | R:3 | R:2 F5+A5 | F5+A5 R B4+F5 | B4+F5 R:2 |
        R:3 | R:2 E5+A5 | E5+A5 R C5+E5 | C5+E5 R:2 | R:3 | R:2 G5+C6 | G5+C6 R E5+G5 | E5+G5 R:2 | R:3 | R:2 A5+C6 | A5+C6 R F5+A5 | F5+A5 R:2 |
        R:3 | R:3 | R:3 | R:3 | R:3 | R:3 | R:3 | R:2`,
    accords: 'R:1 C:3 C:3 C:3 C:3 C:3 G7:3 G7:3 G7:3 G7:3 G7:3 G7:3 G7:3 G7:3 C:3 C:3 C:3 C:3 C:3 C:3 C:3 C:3 F:3 F:3 F:3 F:3 F:3 G7:3 C:3 C:3 G7:3 G7:3 C:2' }),
  ecrire({ id: 'cygnes', titre: 'Le lac des cygnes', auteur: 'Tchaïkovski', groupe: 'classiques', niveau: 2, icone: '🩰', tempo: 92,
    D: (() => {
      const theme = 'E5:2 A4:.5 B4:.5 C5:.5 D5:.5 | E5:1.5 C5:.5 E5:1.5 C5:.5 | E5:1.5 A4:.5 C5:.5 A4:.5 F4:.5 C5:.5';
      return `${theme} | A4:2.5 D5:.5 C5:.5 B4:.5 | ${theme} | A4:3 A4 | B4 C5 D5 E5:.5 F5:.5 | G5:1.5 F5:.5 E5 F5:.5 G5:.5 | A5:1.5 G5:.5 F5 G5:.5 A5:.5 |
        B5:1.5 A5:.5 E5:.5 C5:.5 B4:.5 A4:.5 | ${theme} | A4:4`;
    })(),
    accords: 'Am Am Am:2 F:2 Am Am Am Am:2 F:2 Am G C F E7:2 Am:2 Am Am Am:2 F:2 Am' }),
  ecrire({ id: 'laboureur', titre: 'Le gai laboureur', auteur: 'Schumann', groupe: 'classiques', niveau: 2, icone: '🌾', tempo: 108, quintes: -1, levee: 0.5, basAccords: 60,
    G: (() => {
      const phrase = 'F3:1.5 A3:.5 C4:1.5 F3:.5 | Bb3:.5 D4:.5 F4:.5 D4:.5 C4:1.5 A3:.5 | Bb3:.5 G3:.5 C3:.5 Bb3:.5 A3:.5 F3:.5 C3:.5 A3:.5';
      return `C3:.5 | ${phrase} | E3 D3 C3 R:.5 C3:.5 | ${phrase} | E3 D3 C3 R:.5 C3:.5 | G3:1.5 F3:.5 E3:1.5 C3:.5 | G3:.5 F3:.5 E3:.5 D3:.5 E3:1.5 C3:.5 |
        ${phrase} | G3 E3 F3 R:.5`;
    })(),
    accords: 'R:.5 F Bb:2 F:2 C7:2 F:2 C:1 G7:1 C:2 F Bb:2 F:2 C7:2 F:2 C:1 G7:1 C:2 C7 C7 F Bb:2 F:2 C7:2 F:2 C7:2 F:1.5' }),
  ecrire({ id: 'printemps', titre: 'Le printemps', auteur: 'Vivaldi', groupe: 'classiques', niveau: 2, icone: '🌷', tempo: 96, levee: 0.5, rythme: true,
    D: (() => {
      const a = 'E4:.5 E4:.5 E4:.5 D4:.25 C4:.25 G4:1.5 G4:.25 F4:.25';
      const b = 'G4:.5 F4:.25 E4:.25 F4:.5 G4:.5 A4:.5 G4 C4:.5';
      const fin = 'A4:.5 G4 F4:.5 E4:.5 D4:.25 C4:.25 D4';
      return `C4:.5 | ${a} | ${a} | E4:.5 F4:.25 G4:.25 F4:.5 E4:.5 D4:.5 B3:.5 G3:.5 C4:.5 | ${a} | ${a} | E4:.5 F4:.25 G4:.25 F4:.5 E4:.5 D4 R:.5 C4:.5 |
        ${b} | ${b} | ${fin} | C4 R:.5 C4:.5 ${b.split(' ').slice(0, 5).join(' ')} | A4:.5 G4 C4:.5 ${b.split(' ').slice(0, 5).join(' ')} | A4:.5 G4 C4:.5 A4:.5 G4 F4:.5 | E4:.5 D4:.25 C4:.25 D4 C4:1.5`;
    })(),
    accords: 'R:.5 C C C:2 G:2 C C C:2 G:2 C:2 F:1 C:1 C:2 F:1 C:1 F:1 C:1 C:1 G7:1 C F:1 C:1 C:2 F:1 C:1 F:1 C:1 C:1 G7:1 C:1.5' }),
  ecrire({ id: 'cancan', titre: 'Le cancan', auteur: 'Offenbach', groupe: 'classiques', niveau: 3, icone: '👯', tempo: 144, rythme: true,
    D: (() => {
      const a = 'C5:2 D5:.5 F5:.5 E5:.5 D5:.5 | G5 G5 G5:.5 A5:.5 E5:.5 F5:.5 | D5 D5 D5:.5 F5:.5 E5:.5 D5:.5';
      const b = `${a} | C5:.5 C6:.5 B5:.5 A5:.5 G5:.5 F5:.5 E5:.5 D5:.5 | ${a}`;
      return `${b} | C5:.5 G5:.5 D5:.5 E5:.5 C5 C5 | ${b} | C5:.5 G5:.5 D5:.5 E5:.5 C5 R`;
    })(),
    accords: 'C:2 G7:2 C G7 C:2 G7:2 C:2 G7:2 C G7 C:1 G7:1 C:2 C:2 G7:2 C G7 C:2 G7:2 C:2 G7:2 C G7 C:1 G7:1 C:2' }),
  ecrire({ id: 'entertainer', titre: 'The Entertainer', auteur: 'Joplin', groupe: 'classiques', niveau: 3, icone: '🎩', tempo: 144, levee: 1, rythme: true,
    D: (() => {
      const a = 'E4:.5 C5 E4:.5 C5 E4:.5 C5:3 C5:.5 D5:.5 Eb5:.5 | E5:.5 C5:.5 D5:.5 E5 B4:.5 D5';
      const c = 'E5:.5 C5:.5 D5:.5 E5 C5:.5 D5:.5 C5:.5';
      return `D4:.5 Eb4:.5 | ${a} | C5:2 R D4:.5 Eb4:.5 | E4:.5 C5 E4:.5 C5 E4:.5 C5:3.5 A4:.5 G4:.5 | F#4:.5 A4:.5 C5:.5 E5 D5:.5 C5:.5 A4:.5 | D5:3 D4:.5 Eb4:.5 |
        ${a} | C5:2 R C5:.5 D5:.5 | ${c} | ${c} | E5:.5 C5:.5 D5:.5 E5 B4:.5 D5 | C5:3`;
    })(),
    accords: 'R:1 C:2 C7:2 F:2 C:2 C:2 G7:2 C C:2 C7:2 F:2 C:2 D7 G7 C:2 C7:2 F:2 C:2 C:2 G7:2 C C F C:2 G7:2 C:3' }),
  ecrire({ id: 'canon', titre: 'Canon', auteur: 'Pachelbel', groupe: 'classiques', niveau: 3, icone: '🎻', tempo: 76,
    D: `E5:2 D5:2 | C5:2 B4:2 | A4:2 G4:2 | A4:2 B4:2 | C5:2 B4:2 | A4:2 G4:2 | F4:2 E4:2 | F4:2 D4:2 | C4 E4 G4 F4 | E4 C4 E4 D4 | C4 A3 C4 G4 | F4 A4 G4 F4 |
        E4 C4 G4 B4 | C5 E5 G5 G4 | A4 F4 G4 E4 | F4 C5 C5:1.5 B4:.5 | C5:4`,
    G: `${fois(4, 'C3:2 G2:2 | A2:2 E2:2 | F2:2 C2:2 | F2:2 G2:2')} | C3:4`,
    accords: `${'C:2 G:2 Am:2 Em:2 F:2 C:2 F:2 G:2 '.repeat(4)}C:4`, accordsMuets: true }),
  ecrire({ id: 'gymnopedie', titre: 'Gymnopédie n° 1', auteur: 'Satie', groupe: 'classiques', niveau: 3, icone: '🌫️', tempo: 72, quintes: 2, mesure: [3, 4],
    D: (() => {
      const phrase = 'R F#5 A5 | G5 F#5 C#5 | B4 C#5 D5 | A4:3';
      return `R:3 | R:3 | R:3 | R:3 | ${phrase} | F#4:12 | ${phrase} | C#5:3 | F#5:3 | E4:6 | ${phrase} | F#4:12`;
    })(),
    G: (() => {
      const paire = 'G2 B3+D4+F#4:2 | D2 A3+C#4+F#4:2';
      return `${fois(8, paire)} | F#2 A3+C#4+F#4:2 | B2 B3+D4+F#4:2 | E2 G3+B3:2 | E2 B3+D4+G4:2 | ${fois(4, paire)}`;
    })() }),
  ecrire({ id: 'prelude', titre: 'Prélude en do (début)', auteur: 'Bach', groupe: 'classiques', niveau: 3, icone: '🕯️', tempo: 60,
    D: `${preludeD} | C4+E4+G4+C5:4`, G: `${preludeG} | C3:4` }),

  /* ---------- Noël ---------- */
  ecrire({ id: 'anges', titre: 'Les anges dans nos campagnes', auteur: 'Air français', groupe: 'noel', niveau: 2, icone: '👼', tempo: 108, quintes: -1,
    D: (() => {
      const vers = 'A4 A4 A4 C5 | C5:1.5 Bb4:.5 A4:2 | A4 G4 A4 C5 | A4:1.5 G4:.5 F4:2';
      const gloria = 'C5:2 D5:.5 C5:.5 Bb4:.5 A4:.5 | Bb4:2 C5:.5 Bb4:.5 A4:.5 G4:.5 | A4:2 Bb4:.5 A4:.5 G4:.5 F4:.5 | G4:1.5 C4:.5 C4:2 | F4 G4 A4 Bb4';
      return `${vers} | ${vers} | ${gloria} | A4:2 G4:2 | ${gloria} | A4:2 G4:2 | F4:4`;
    })(),
    accords: 'F C7:2 F:2 F C7:2 F:2 F C7:2 F:2 F C7:2 F:2 F:2 D7:2 Gm:2 C7:2 F:2 Bb:2 C7 F F:2 C7:2 F:2 D7:2 Gm:2 C7:2 F:2 Bb:2 C7 F:3 Bb:1 F:2 C7:2 F' }),
  ecrire({ id: 'divin-enfant', titre: 'Il est né le divin enfant', auteur: 'Air français', groupe: 'noel', niveau: 2, icone: '👶', tempo: 104, quintes: -1, mesure: [2, 4], rythme: true,
    D: (() => {
      const refrain = `C4 F4 | F4 A4:.5 F4:.5 | C4 F4 | F4:2 | F4 F4:.5 G4:.5 | A4 Bb4:.5 A4:.5 | G4 F4 | G4 G4 |
        C4 F4 | F4 A4:.5 F4:.5 | C4 F4 | F4:2 | F4 G4 | A4 G4:.5 F4:.5 | G4 E4 | F4:2`;
      const vers = 'A4 C5 | C5 C5:.5 Bb4:.5 | A4 C5 | C5 R | A4 C5 | C5 D5:.5 C5:.5';
      return `${refrain} | ${vers} | Bb4 A4 | A4 G4 | ${vers} | Bb4 A4 | G4 R | ${refrain}`;
    })(),
    accords: (() => {
      const refrain = 'F:2 F:2 F:2 F:2 F:2 F:2 C7:1 F:1 C7:2 F:2 F:2 F:2 F:2 F:1 C7:1 F:2 C7:2 F:2';
      return `${refrain} F:2 F:2 F:2 F:2 F:2 F:2 Bb:1 F:1 F:1 C7:1 F:2 F:2 F:2 F:2 F:2 F:2 Bb:1 F:1 C7:2 ${refrain}`;
    })() }),
  ecrire({ id: 'bergere-noel', titre: 'D’où viens-tu, bergère ?', auteur: 'Air du Québec', groupe: 'noel', niveau: 1, icone: '🐑', tempo: 96, mesure: [2, 4], rythme: true,
    D: `C5 E5 | D5:.5 B4:.5 C5:.5 G4:.5 | C5 E5 | D5 R | G4:.5 G4:.5 A4:.5 B4:.5 | C5 G4 | C5:.5 C5:.5 D5:.5 E5:.5 | D5:2 |
        G4:.5 G4:.5 A4:.5 B4:.5 | C5 G4 | C5:.5 E5:.5 D5:.5 D5:.5 | C5:2`,
    accords: 'C:2 G7:1 C:1 C:2 G7:2 G7:2 C:2 C:2 G7:2 G7:2 C:2 C:1 G7:1 C:2' }),
  ecrire({ id: 'trois-rois', titre: 'Nous sommes trois rois', auteur: 'Hopkins', groupe: 'noel', niveau: 2, icone: '🐫', tempo: 138, quintes: -1, mesure: [3, 4], rythme: true,
    D: `A4:2 G4 | F4:2 D4 | E4 F4 E4 | D4:3 | A4:2 G4 | F4:2 D4 | E4 F4 E4 | D4:3 | F4:2 F4 | G4:2 G4 | A4:2 A4 | C5 Bb4 A4 | G4 A4 G4 | F4:2 E4 | D4:3 |
        E4:2 G4 | F4:2 F4 | F4:2 C4 | F4:2 D4 | F4:3 | F4:2 F4 | F4:2 C4 | F4:2 D4 | F4:3 | F4:2 F4 | G4:2 A4 | Bb4:2 A4 | G4:2 A4 |
        F4:2 F4 | F4:2 C4 | F4:2 D4 | F4:3`,
    accords: 'Dm:3 Dm:3 A7:3 Dm:3 Dm:3 Dm:3 A7:3 Dm:3 F:3 C:3 F:3 F:3 Gm:3 A7:3 Dm:3 C7:3 F:3 F:3 Bb:3 F:3 F:3 F:3 Bb:3 F:3 F:3 C7:3 Bb:3 C7:3 F:3 F:3 Bb:3 F:3' }),
  ecrire({ id: 'wenceslas', titre: 'Le bon roi Wenceslas', auteur: 'Air ancien', groupe: 'noel', niveau: 1, icone: '👑', tempo: 126, quintes: -1, posD: 'C4', rythme: true,
    D: `F4 F4 F4 G4 | F4 F4 C4:2 | D4 C4 D4 E4 | F4:2 F4:2 | F4 F4 F4 G4 | F4 F4 C4:2 | D4 C4 D4 E4 | F4:2 F4:2 |
        >F4 C5 Bb4 A4 G4 | A4 G4 F4:2 | >C4 D4 C4 D4 E4 | F4:2 F4:2 | C4 C4 D4 E4 | F4 F4 G4:2 | >F4 C5 Bb4 A4 G4 | F4:2 Bb4:2 | F4:4`,
    accords: 'F F Bb:2 C7:2 F F F Bb:2 C7:2 F F F Bb:2 C7:2 F F:2 C7:2 F:2 C7:2 F:2 C7:2 F:2 Bb:2 F' }),
  ecrire({ id: 'premier-noel', titre: 'Le premier Noël', auteur: 'Air anglais', groupe: 'noel', niveau: 2, icone: '✨', tempo: 104, mesure: [3, 4], levee: 1, rythme: true,
    D: (() => {
      const vers = 'C4:1.5 D4:.5 E4:.5 F4:.5 | G4:2 A4:.5 B4:.5 | C5 B4 A4 | G4:2 A4:.5 B4:.5 | C5 B4 A4 | G4 A4 B4 | C5 G4 F4 | E4:2 E4:.5 D4:.5';
      return `E4:.5 D4:.5 | ${vers} | ${vers} | C4:1.5 D4:.5 E4:.5 F4:.5 | G4:2 C5:.5 B4:.5 | A4:2 A4 | G4:3 | C5 B4 A4 | G4 A4 B4 | C5 G4 F4 | E4:2`;
    })(),
    accords: (() => {
      const vers = 'C:3 G:3 C:2 F:1 C:3 C:2 F:1 C:1 F:1 G7:1 C:2 G7:1 C:3';
      return `R:1 ${vers} ${vers} C:3 Em:2 C:1 F:3 C:3 Am:2 F:1 C:1 F:1 G7:1 C:2 G7:1 C:2`;
    })() }),
  ecrire({ id: 'marche-rois', titre: 'La marche des rois', auteur: 'Air provençal', groupe: 'noel', niveau: 3, icone: '⭐', tempo: 108, levee: 2, rythme: true,
    D: (() => {
      const a = 'A4:1.75 B4:.25 C5:.75 B4:.25 C5:.75 A4:.25 | E5 R:.5 C5:.5 D5 E5 | F5:.5 E5:.5 D5:.5 C5:.5';
      const b = 'C5 B4:.75 A4:.25 B4 C5 | D5:1.5 C5:.5 D5 E5';
      return `A4 E4 | ${a} B4 E5 | D5:.5 C5:.5 B4:.75 C5:.25 A4 E4 | ${a} C5 B4 | A4 R:.75 B4:.25 B4 B4 | ${b} |
        A4 B4:.5 C5:.5 D5:.5 C5:.5 B4:.5 A4:.5 | A4:.5 G#4:.5 E4:.5 R:.25 B4:.25 B4 B4 | ${b} | F5:.5 E5:.5 D5:.5 C5:.5 C5 B4 | A4:2`;
    })(),
    accords: 'R:2 Am Am Dm:2 E7:2 E7:2 Am:2 Am Am Dm:2 E7:2 Am:2 E7:2 Am:2 E7:1 Am:1 Dm:3 Am:1 Am:2 Dm:2 E7 Am:2 E7:1 Am:1 Dm:3 Am:1 Dm:2 E7:2 Am:2' }),
  ecrire({ id: 'minuit', titre: 'Minuit, chrétiens', auteur: 'Adam', groupe: 'noel', niveau: 3, icone: '🕛', tempo: 72, levee: 2,
    D: `E4 E4:.5 E4:.5 | G4:1.5 G4:.5 A4:.5 A4:.5 F4:.5 A4:.5 | C5:2 G4:.5 G4:.5 E4:.5 D4:.5 | C4 E4:.5 F4:.5 G4 F4:.5 D4:.5 | C4:2 E4 E4:.5 E4:.5 |
        G4:1.5 G4:.5 A4:.5 A4:.5 F4:.5 A4:.5 | C5:2 G4:.5 G4:.5 F#4:.5 E4:.5 | B4 G4:.5 A4:.5 B4 C5:.5 B4:.5 | E4:3 R:.5 G4:.5 |
        G4 A4 D4 G4 | A4:.5 G4:.5 C5:.5 E4:.5 A4 G4:.5 G4:.5 | G4 A4 D4 G4 | A4:.5 G4:.5 C5:.5 E4:.5 G4:2 | C5:3 B4:.5 A4:.5 | B4:3.5 B4:.5 |
        D5:2.5 A4:.5 A4:.5 A4:.5 | C5:2 C5:1.5 C5:.5 | E5:2 D5:1.5 G4:.5 | C5:3 B4:.5 A4:.5 | G4:2.5 G4:.5 A4:.5 G4:.5 | G4:3.5 C5:.5 | D5:3.5 G4:.5 |
        E5:3 D5 | C5:2 B4:.5 B4:.5 C5:.5 D5:.5 | C5:2`,
    accords: 'R:2 C:2 F:2 C C:2 G7:2 C C:2 F:2 C:2 Em:2 Em:2 B7:2 Em G7 C G7 C Am Em Dm Am C:2 G7:2 C:3 F:1 C C G7 C:3 F:1 C:2 G7:2 C:2' }),
];

// Morceaux moyens et avancés, pour ceux qui ont fait le tour des plus faciles. Tous du domaine public.
// Les notes viennent d'éditions anciennes (recueil Ryan de 1883, partitions des compositeurs) ; les accords des airs à une voix sont de nous.

import { ecrire } from './partition-texte.js';

/**
 * defi : le morceau s'ajoute à sa région sans rien y retarder. Son boss sort après autant de victoires qu'avant,
 * et les 5 à 7 ans gardent un boss à leur portée.
 */
export const DEFIS = [
  /* ---------- Folklore d'ici ---------- */
  ecrire({ id: 'money-musk', titre: 'Money Musk', auteur: 'Daniel Dow', groupe: 'ici', niveau: 3, icone: '🪈', histoire: '1776. Un reel venu d’Écosse, que les violoneux d’ici ont adopté.',
    tempo: 76, quintes: 3, mesure: [2, 4], levee: 0.25, rythme: true,
    D: `F#5:.25 | E5:.25 A4:.25 C#5:.25 A4:.25 E5:.25 A4:.25 D5:.25 F#5:.25 | E5:.25 A4:.25 C#5:.25 A4:.25 B4:.25 C#5:.25 D5:.25 F#5:.25 |
      E5:.25 A4:.25 C#5:.25 A4:.25 C#5:.25 D5:.25 E5:.25 A5:.25 | F#5:.25 D5:.25 B4:.25 E5:.25 C#5:.25 A4:.25 A4:.25 F#5:.25 |
      E5:.25 A4:.25 C#5:.25 A4:.25 E5:.25 A4:.25 D5:.25 F#5:.25 | E5:.25 A4:.25 C#5:.25 A4:.25 B4:.25 C#5:.25 D5:.25 F#5:.25 |
      E5:.25 A4:.25 C#5:.25 A4:.25 C#5:.25 D5:.25 E5:.25 A5:.25 | F#5:.25 D5:.25 B4:.25 D5:.25 C#5:.25 A4:.25 A4:.25 G#5:.25 |
      A5:.25 E5:.25 F#5:.25 A5:.25 E5:.25 A5:.25 C#5:.25 A5:.25 | A5:.25 E5:.25 D5:.25 B5:.25 C#5:.25 A5:.25 B4:.25 G#5:.25 |
      A5:.25 E5:.25 F#5:.25 A5:.25 E5:.25 A5:.25 C#5:.25 A5:.25 | F#5:.25 D5:.25 B4:.25 D5:.25 C#5:.25 A4:.25 A4:.25 G#5:.25 |
      A5:.25 E5:.25 F#5:.25 A5:.25 E5:.25 A5:.25 C#5:.25 A5:.25 | A5:.25 E5:.25 D5:.25 B5:.25 C#5:.25 A5:.25 B4:.25 G#5:.25 |
      A5:.25 E5:.25 F#5:.25 A5:.25 E5:.25 A5:.25 C#5:.25 A5:.25 | F#5:.25 D5:.25 B4:.25 E5:.25 C#5:.25 A4:.25 A4:.25`,
    accords: 'R:.25 A:3 E7:1 A:2 D:.5 E7:.5 A:1 A:3 E7:1 A:2 D:.5 E7:.5 A:1 A:3 E7:1 A:2 D:.5 E7:.5 A:1 A:3 E7:1 A:2 D:.5 E7:.5 A:.75' }),
  ecrire({ id: 'reve-diable', titre: 'Le rêve du diable', auteur: 'Reel (Devil’s Dream)', groupe: 'ici', niveau: 3, icone: '😈', histoire: 'Un vieux reel à toute vitesse : les doigts n’arrêtent jamais.',
    tempo: 76, quintes: 3, mesure: [2, 4], levee: 0.5, rythme: true,
    D: `E5:.5 | A5:.25 G#5:.25 A5:.25 E5:.25 A5:.25 G#5:.25 A5:.25 E5:.25 | A5:.25 G#5:.25 A5:.25 E5:.25 F#5:.25 E5:.25 D5:.25 C#5:.25 |
      D5:.25 F#5:.25 B4:.25 F#5:.25 D5:.25 F#5:.25 B4:.25 F#5:.25 | D5:.25 F#5:.25 B4:.25 F#5:.25 A5:.25 G#5:.25 F#5:.25 E5:.25 |
      A5:.25 G#5:.25 A5:.25 E5:.25 A5:.25 G#5:.25 A5:.25 E5:.25 | A5:.25 G#5:.25 A5:.25 E5:.25 F#5:.25 E5:.25 D5:.25 C#5:.25 |
      D5:.25 F#5:.25 E5:.25 D5:.25 C#5:.25 A4:.25 B4:.25 A4:.25 | E4:.5 A4:.5 A4:.5 E5:.5 | C#5:.25 E5:.25 A4:.25 E5:.25 C#5:.25 E5:.25 A4:.25 E5:.25 |
      C#5:.25 E5:.25 A4:.25 E5:.25 F#5:.25 E5:.25 D5:.25 C#5:.25 | D5:.25 F#5:.25 B4:.25 F#5:.25 D5:.25 F#5:.25 B4:.25 F#5:.25 |
      D5:.25 F#5:.25 B4:.25 F#5:.25 A5:.25 G#5:.25 F#5:.25 E5:.25 | C#5:.25 E5:.25 A4:.25 E5:.25 C#5:.25 E5:.25 A4:.25 E5:.25 |
      C#5:.25 E5:.25 A4:.25 E5:.25 F#5:.25 E5:.25 D5:.25 C#5:.25 | D5:.25 F#5:.25 E5:.25 D5:.25 C#5:.25 A4:.25 B4:.25 A4:.25 | E4:.5 A4:.5 A4:.5`,
    accords: 'R:.5 A:4 Bm:3 E7:1 A:4 D:.5 E7:.5 A:1 E7:.5 A:1.5 A:4 Bm:3 E7:1 A:4 D:.5 E7:.5 A:1 E7:.5 A:1' }),
  ecrire({ id: 'bastringue', titre: 'La Bastringue', auteur: 'Danse traditionnelle', groupe: 'ici', niveau: 3, icone: '🎻', histoire: 'La danse des veillées : tout le monde se lève.',
    tempo: 168, quintes: 2, rythme: true,
    D: (() => {
      const a = `F#5 F#5:.5 F#5:.5 F#5 G5:.5 F#5:.5 | E5 E5 D5:2 | C#5:1.5 D5:.5 E5 C#5 | D5 E5 F#5 A5 | F#5 F#5:.5 F#5:.5 F#5 G5:.5 F#5:.5 | E5 E5 D5 A4:.5 D5:.5 |
        G5:1.5 F#5:.5 E5 A4 | B4 C#5 D5:2`;
      const b = 'D5 D5:.5 F#5:.5 A5:.5 F#5:.5 D5:.5 A4:.5 | C5 C5:.5 E5:.5 G5:.5 E5:.5 C5:.5 A4:.5 | D5 D5:.5 F#5:.5 A5:.5 F#5:.5 D5:.5 A4:.5';
      return `${a} | ${a} | ${b} | G5:.5 F#5:.5 E5:.5 C#5:.5 D5:1.5 A4:.5 | ${b} | G5 F#5:.5 E5:.5 D5:2`;
    })(),
    accords: 'D A7:2 D:2 A7 D D A7:2 D:2 G:2 A7:2 A7:2 D:2 D A7:2 D:2 A7 D D A7:2 D:2 G:2 A7:2 A7:2 D:2 D C D A7:2 D:2 D C D A7:2 D:2' }),

  /* ---------- Ancienne France : chansons que Bach a mises en harmonie, à deux mains ---------- */
  ecrire({ id: 'suffit', titre: 'Il me suffit de tous mes maux', auteur: 'Sermisy, harmonie de Bach', groupe: 'ancienne', niveau: 3, icone: '💔', histoire: '1529. Une chanson d’amour de la cour de François Ier, devenue un chant d’église.',
    tempo: 66, quintes: 2, levee: 1,
    D: `D4+F#4:.5 G4:.5 | D4+A4 D4+B4 D4+A4 D4+D5 | F#4+D5 A4+C#5 A4+D5 G#4+D5 | A4+C#5 G4+B4 B4+E5 B4+D5:.5 C#5:.5 | B4+C#5:2 F#4+B4 F#4+B4 |
      E4+B4 G#4+B4 G#4+C#5:.5 B4:.5 F#4+A4 | F#4+A4 E4+G#4 E4+A4 F#4+A4 | F#4+B4 E4+C#5 D4+D5 E4+C#5 | F#4+B4:2 F#4+C#5 F#4:.5 G4:.5 |
      F#4+A4 F#4+B4 F#4+A4 F#4+D5 | E4+D5 F#4+C#5 F#4+D5 F#4+D5 | E4+C#5 G#4+B4 B4+E5 B4+D5:.5 C#5:.5 | B4+C#5:2 F#4+B4`,
    G: `B3 | F#3 G3 D3:.5 E3:.5 F#3:.5 G3:.5 | A3 A2 D3 B2 | A2 E3:.5 F#3:.5 G3:.5 A3:.5 B3 | E3 F#3 B2 B3:.5 A3:.5 | G#3:.5 F#3:.5 E3 E#3 F#3:.5 E3:.5 |
      D#3 E3 A2 D3 | G#2 A#2 B2 C#3 | D3 B2 F#3 B3 | A3 G#3 F#3 B3:.5 A3:.5 | G#3 A3 D3 F#3:.5 G#3:.5 | A3 G#3 G3 F#3 | E#3 F#3 B2` }),
  ecrire({ id: 'fillette', titre: 'Une jeune fillette', auteur: 'Air ancien, harmonie de Bach', groupe: 'ancienne', niveau: 3, icone: '🌷', histoire: 'Vers 1570. L’histoire d’une jeune fille envoyée au couvent malgré elle.',
    tempo: 66, quintes: 2, levee: 1,
    D: `C#4+F#4 | F#4+B4 E4+C#5 D4+D5 B4+E5 | G#4+C#5:1.5 E#4+B4:.5 F#4+A4 F#4+A4 | F#4+B4 E4+B4 E4+C#5:.5 B4:.5 E4+C#5 | D4+F#4:3 B4+F#5 |
      B4+E5 B4+D5 A4+D5 A4+C#5 | A4+D5:3 A4+C#5 | A4+D5 A4+E5 A4+F#5 F#5 | A4+E5:1.5 D5:.5 E4+C#5 F#4+C#5:.5 D5:.25 E5:.25 |
      F#4+D5 F#4+C#5:.75 B4:.25 G4+B4 G4+B4:.5 C#5:.25 D5:.25 | G#4+C#5:1.5 B4:.5 F#4+A4 F#4+G4 | D4+F#4 F#4+B4 F#4+B4:.5 G4+C#5:.5 E4+A#4 | D#4+B4:3`,
    G: `F#3:.5 E3:.5 | D3 C#3 B2:.5 A2:.5 G#2:.5 E3:.5 | A2:.5 B2:.5 C#3 F#2 F#3:.5 E3:.5 | D3:.5 F#3:.5 G3 A#2 A#2 | B2:3 B2:.5 A2:.5 |
      G2:.5 G3:.5 F#3:.5 E3:.5 A3 A2 | D3:3 A3:.5 G3:.5 | F#3:.5 E3:.5 D3:.5 C#3:.5 D3:.5 E3:.25 F#3:.25 B2 | C#3:.5 D3:.5 E3 A2 A#2 |
      B2:.5 B3 A3:.5 G3:.5 A3:.25 B3:.25 E3 | E#3:.5 F#3:.25 G#3:.25 C#3 F#3 B2:.5 C#3:.5 | D3:.5 C#3:.5 D3:.5 E3:.5 F#3:.5 E3:.5 F#3 | B2:3` }),

  /* ---------- Airs d'ailleurs ---------- */
  ecrire({ id: 'aloha', titre: 'Aloha ʻOe', auteur: 'Reine Liliʻuokalani', groupe: 'ailleurs', niveau: 2, icone: '🌺', histoire: 'Écrite par la dernière reine d’Hawaï : « adieu à toi ».',
    tempo: 84, quintes: 1, levee: 1, rythme: true,
    D: `D4:.5 G4:.5 | B4:1.5 A4:.5 G4:.5 F#4:.5 G4:.5 E4:.5 | D4:2 R B4 | A4:1.5 G#4:.5 A4:.5 A4:.5 C5:.5 B4:.5 | A4:3 D4:.5 G4:.5 |
        B4:1.5 A4:.5 G4:.5 F#4:.5 G4:.5 E4:.5 | D4:2 R D4:.5 D4:.5 | E4 A4:.5 G4:.5 F#4:.5 B4:.5 A4:.5 F#4:.5 | G4:2.5 G4:.5 G4:.5 F#4:.5 |
        E4 G4 C5:.5 E4:.5 E4:.5 E4:.5 | D4 G4 B4 G4:.5 G4:.5 | F#4:.5 F#4:.5 F#4:.5 G4:.5 A4:.5 G#4:.5 A4:.5 C5:.5 | B4:2 G4 R:.5 F#4:.5 |
        E4 G4 C5:1.5 E4:.5 | D4:.5 D4:.5 G4:.5 G4:.5 B4:1.5 G4:.5 | F#4:1.5 G4:.5 B4:.5 A4 F#4:.5 | G4:3`,
    accords: 'R:1 G:2 C:2 G D7 D7 G:2 C:2 G C:2 D7:2 G C G D7 G C G D7 G:3' }),
  ecrire({ id: 'soldats', titre: 'La joie du soldat', auteur: 'Soldier’s Joy, air de violon', groupe: 'ailleurs', niveau: 3, icone: '🎖️', tempo: 80, quintes: 2, mesure: [2, 4], levee: 0.5, rythme: true,
    D: `F#4:.25 G4:.25 | A4:.25 F#4:.25 D4:.25 F#4:.25 A4:.25 F#4:.25 D4:.25 F#4:.25 | A4:.5 D5:.5 D5:.5 C#5:.25 B4:.25 |
      A4:.25 F#4:.25 D4:.25 F#4:.25 A4:.25 F#4:.25 D4:.25 F#4:.25 | G4:.5 E4:.5 E4:.5 F#4:.25 G4:.25 |
      A4:.25 F#4:.25 D4:.25 F#4:.25 A4:.25 F#4:.25 D4:.25 F#4:.25 | A4:.5 D5:.5 D5:.5 E5:.25 G5:.25 |
      F#5:.25 A5:.25 F#5:.25 D5:.25 E5:.25 G5:.25 E5:.25 C#5:.25 | D5:.5 D5:.5 D5:.5 D5:.25 E5:.25 |
      F#5:.25 E5:.25 D5:.25 E5:.25 F#5:.25 A5:.25 G5:.25 F#5:.25 | E5:.25 D5:.25 C#5:.25 D5:.25 E5:.25 F#5:.25 G5:.25 E5:.25 |
      F#5:.25 E5:.25 D5:.25 E5:.25 F#5:.25 G5:.25 A5:.25 F#5:.25 | E5:.25 D5:.25 C#5:.25 B4:.25 A4:.5 G5:.5 |
      F#5:.25 E5:.25 D5:.25 E5:.25 F#5:.25 G5:.25 A5:.25 F#5:.25 | E5:.25 D5:.25 C#5:.25 D5:.25 E5:.25 F#5:.25 G5:.25 E5:.25 |
      F#5:.25 A5:.25 F#5:.25 D5:.25 E5:.25 G5:.25 E5:.25 C#5:.25 | D5:.5 D5:.5 D5:.5`,
    accords: 'R:.5 D:6 A7:2 D:4 D:1 A7:1 D:2 D:2 A7:2 D:2 A7:2 D:2 A7:2 D:1 A7:1 D:1.5' }),
  ecrire({ id: 'hirondelle', titre: 'La queue d’hirondelle', auteur: 'Swallowtail Jig, gigue irlandaise', groupe: 'ailleurs', niveau: 3, icone: '🐦', tempo: 144, quintes: 1, mesure: [6, 8], levee: 0.5, rythme: true,
    D: `E4:.25 F#4:.25 | G4:.5 E4:.5 E4:.5 B4:.5 E4:.5 E4:.5 | G4:.5 E4:.5 E4:.5 B4:.5 A4:.5 G4:.5 | F#4:.5 D4:.5 D4:.5 A4:.5 D4:.5 D4:.5 |
      D5:.5 C#5:.5 D5:.5 A4:.5 G4:.5 F#4:.5 | G4:.5 E4:.5 E4:.5 B4:.5 E4:.5 E4:.5 | G4:.5 E4:.5 E4:.5 B4 C#5:.5 | D5:.5 C#5:.5 D5:.5 A4:.5 G4:.5 F#4:.5 |
      G4:.5 E4:.5 E4:.5 E4 B4:.5 | B4:.5 C5:.5 D#5:.5 E5 F#5:.5 | E5 F#5:.5 E5:.5 D5:.5 B4:.5 | B4:.5 C5:.5 D#5:.5 E5 F#5:.5 | E5:.5 D5:.5 B4:.5 D5:1.5 |
      B4:.5 C5:.5 D#5:.5 E5 F#5:.5 | E5 F#5:.5 E5:.5 D5:.5 B4:.5 | E5:.5 C#5:.5 E5:.5 A4:.5 G4:.5 F#4:.5 | G4:.5 E4:.5 E4:.5 E4`,
    accords: 'R:.5 Em:6 D:6 Em:6 D:3 Em:3 Em:9 Em:1.5 G:1.5 Em:6 A:1.5 D:1.5 Em:2.5' }),
  ecrire({ id: 'laveuse', titre: 'La laveuse irlandaise', auteur: 'The Irish Washerwoman, gigue', groupe: 'ailleurs', niveau: 3, icone: '🧺', tempo: 144, quintes: 1, mesure: [6, 8], levee: 0.5, rythme: true,
    D: `D5:.25 C5:.25 | B4:.5 G4:.5 G4:.5 D4:.5 G4:.5 G4:.5 | B4:.5 G4:.5 B4:.5 D5:.5 C5:.5 B4:.5 | C5:.5 A4:.5 A4:.5 D4:.5 A4:.5 A4:.5 |
      C5:.5 A4:.5 C5:.5 E5:.5 D5:.5 C5:.5 | B4:.5 G4:.5 G4:.5 D4:.5 G4:.5 G4:.5 | B4:.5 G4:.5 B4:.5 D5:.5 C5:.5 B4:.5 |
      C5:.5 B4:.5 C5:.5 A4:.5 D5:.5 C5:.5 | B4:.5 G4:.5 G4:.5 G4 G5:.25 A5:.25 | B5:.5 G5:.5 G5:.5 D5:.5 G5:.5 G5:.5 |
      B5:.5 G5:.5 B5:.5 B5:.5 A5:.5 G5:.5 | A5:.5 F#5:.5 F#5:.5 D5:.5 F#5:.5 F#5:.5 | F#5:.5 D5:.5 F#5:.5 A5:.5 G5:.5 F#5:.5 |
      E5:.5 G5:.5 G5:.5 D5:.5 G5:.5 G5:.5 | C5:.5 G5:.5 G5:.5 B4:.5 G5:.5 G5:.5 | D5:.5 C5:.5 B4:.5 A4:.5 D5:.5 C5:.5 | B4:.5 G4:.5 G4:.5 G4`,
    accords: 'R:.5 G:6 D7:6 G:6 Am:1.5 D7:1.5 G:3 G:6 D7:6 C:1.5 G:1.5 C:1.5 G:1.5 D7:3 G:2.5' }),

  /* ---------- Classiques ---------- */
  ecrire({ id: 'lascia', titre: 'Lascia ch’io pianga', auteur: 'Haendel', groupe: 'classiques', niveau: 2, icone: '😢', histoire: '1711. Dans l’opéra Rinaldo, une princesse prisonnière pleure sa liberté.',
    tempo: 66, quintes: 2, mesure: [3, 4],
    // Le petit triolet de la mesure 5 est écrit en croche et deux doubles.
    D: `F#4 F#4 R:.5 F#4:.5 | G4 G4 R | E4 A4:1.5 G4:.5 | G4 F#4 R | B4 B4 C#5:.5 D5:.25 E5:.25 | A4 A4 R:.5 D5:.5 |
      F#4:.75 E4:.25 F#4 E4:.75 D4:.25 | D4:3 | F#4 D5:1.5 B4:.5 | G#4 G#4 R | B4 E5:1.5 C#5:.5 | A4:.5 G#4:.5 A4 R:.5 D5:.5 |
      C#5:.75 B4:.25 C#5 B4:.75 A4:.25 | A4:3 | F#4 F#4 R:.5 F#4:.5 | G4 G4 R | E4 A4:1.5 G4:.5 | G4 F#4 R |
      B4 B4 C#5:.5 D5:.25 E5:.25 | A4 A4 R:.5 D5:.5 | F#4:.75 E4:.25 F#4 E4:.75 D4:.25 | D4:3`,
    G: (() => {
      const debut = 'D3 D3 R:.5 D3:.5 | E3 E3 R | A2 A2 R:.5 A2:.5 | D3 D3:.5 C#3:.5 B2:.5 A2:.5 | G2 G3 R | G3 F#3 R:.5 F#3:.5 | G3 A3 A2 | D3:3';
      return `${debut} | D3 B2:1.5 D3:.5 | E3 E2 R | E3 C#3:1.5 E3:.5 | F#3 D3 R:.5 D3:.5 | E3 E2:2 | A2 A3:.5 G3:.5 F#3:.5 E3:.5 | ${debut}`;
    })() }),
  ecrire({ id: 'sonate-facile', titre: 'Sonate facile (début)', auteur: 'Mozart', groupe: 'classiques', niveau: 3, icone: '🎼', histoire: '1788. Mozart l’a écrite « pour les débutants ». Attends de voir les gammes.',
    tempo: 104,
    D: `C5:2 E5 G5 | B4:1.5 C5:.25 D5:.25 C5 R | A5:2 G5 C6 | G5 F5:.5 E5:.25 F5:.25 E5 R |
      A4:.5 B4:.25 C5:.25 D5:.25 E5:.25 F5:.25 G5:.25 A5:.25 G5:.25 F5:.25 E5:.25 D5:.25 C5:.25 B4:.25 A4:.25 |
      G4:.5 A4:.25 B4:.25 C5:.25 D5:.25 E5:.25 F5:.25 G5:.25 F5:.25 E5:.25 D5:.25 C5:.25 B4:.25 A4:.25 G4:.25 |
      F4:.5 G4:.25 A4:.25 B4:.25 C5:.25 D5:.25 E5:.25 F5:.25 E5:.25 D5:.25 C5:.25 B4:.25 A4:.25 G4:.25 F4:.25 |
      E4:.5 F4:.25 G4:.25 A4:.25 B4:.25 C5:.25 D5:.25 E5:.25 D5:.25 C5:.25 B4:.25 A4:.25 G4:.25 F4:.25 E4:.25 |
      D4:.5 E4:.25 F4:.25 G4:.25 A4:.25 B4:.25 C#5:.25 D5:.25 A4:.25 B4:.25 C#5:.25 D5:.25 E5:.25 F5:.25 G5:.25 |
      A5:.25 B5:.25 C6:.25 B5:.25 A5:.25 G5:.25 F5:.25 E5:.25 F5:.25 G5:.25 A5:.25 G5:.25 F5:.25 E5:.25 D5:.25 C5:.25 |
      B4:.5 G5:.5 E5:.5 C5:.5 D5:.5 G5:.5 E5:.5 C5:.5 | D5 B4+D5+G5 G4 R`,
    G: `C4:.5 G4:.5 E4:.5 G4:.5 C4:.5 G4:.5 E4:.5 G4:.5 | D4:.5 G4:.5 F4:.5 G4:.5 C4:.5 G4:.5 E4:.5 G4:.5 | C4:.5 A4:.5 F4:.5 A4:.5 C4:.5 G4:.5 E4:.5 G4:.5 |
      B3:.5 G4:.5 D4:.5 G4:.5 C4:.5 G4:.5 E4:.5 G4:.5 | F4 R R F3+C4 | E3+C4 R R E3+C4 | D3+B3 R R D3+B3 | C3+C4 R R C3+E3 | F3+A3:4 |
      F3:1.5 G3:.5 A3:1.5 F#3:.5 | G2:.25 B2:.25 D3:.25 G3:.25 G2:.25 C3:.25 E3:.25 G3:.25 G2:.25 B2:.25 D3:.25 G3:.25 G2:.25 C3:.25 E3:.25 G3:.25 |
      G2 G3 G2 R` }),
  ecrire({ id: 'maple-leaf', titre: 'Maple Leaf Rag (début)', auteur: 'Joplin', groupe: 'classiques', niveau: 3, icone: '🍁', histoire: '1899. Le ragtime qui a rendu Joplin célèbre. La main gauche saute sans arrêt.',
    tempo: 72, quintes: -4, mesure: [2, 4], levee: 0.5,
    // La montée en octaves du milieu est raccourcie : l'original dépasse le haut du clavier de l'application.
    D: `R:.5 | R:.25 Ab4:.25 Eb4+Eb5:.25 Ab4:.25 C5:.25 Eb4+Eb5:.5 G4:.25 | Eb4+Eb5:.25 G4:.25 Bb4:.25 Eb4+Eb5:1.25 |
      R:.25 Ab4:.25 Eb4+Eb5:.25 Ab4:.25 C5:.25 Eb4+Eb5:.5 G4:.25 | Eb4+Eb5:.25 G4:.25 Bb4:.25 Eb4+Eb5:.75 R:.25 Eb4+Eb5:.25 |
      R:.25 Ab4:.25 Cb5:.25 Fb4+Fb5:.25 R:.25 Eb4+Eb5:.25 R:.25 Eb4+Eb5:.25 | R:.25 Ab4:.25 Cb5:.25 Fb4+Fb5:.25 R:.25 Eb4+Eb5:.25 R:.5 |
      R:2 | R:.25 Ab4:.25 Cb5:.25 Ab5:.25 R:.75 Ab4+Ab5:.75 Ab4+Ab5:.5 Ab4+Ab5:.5 Ab4+Ab5:.25 Ab4+Ab5:.5 Eb5:.25 Ab4+F5:.25 C5:.25 Eb5:.25 Ab4+F5:.5 Fb4+Ab4:.5
      Bb4:.25 Fb4+Cb5:.25 Ab4:.25 Bb4:.25 Eb4+C5:.5 Ab4:.25 | Eb4+C5:.25 Ab4:.25 Eb4+Bb4:.5 Eb4+Ab4:.5 R:.5`,
    G: `Eb2+Eb3:.5 | Ab2+Ab3:.5 Eb3+Ab3+C4:.5 Eb3+Ab3+C4:.5 A2+A3:.5 | Bb2+Bb3:.5 Eb3+G3+Db4:.5 Eb3+G3+Db4:.5 Eb2+Eb3:.5 |
      Ab2+Ab3:.5 Eb3+Ab3+C4:.5 Eb3+Ab3+C4:.5 A2+A3:.5 | Bb2+Bb3:.5 Eb3+G3+Db4:.5 Eb3+G3+Db4:.5 Eb2+Eb3:.5 | Fb2+Fb3 Eb2+Eb3:.5 Eb2+Eb3:.5 |
      Fb2+Fb3 Eb2+Eb3:.5 R:.5 |
      R:.25 Ab2:.25 Cb3:.25 Ab3:.25 R:.25 Ab3:.25 Cb4:.25 Ab4:.25 | R:2 | D3+F3+Ab3+B3:.5 D3+F3+Ab3+B3:.5 D3+F3+Ab3+B3:.5 D3+F3+Ab3+B3:.5 |
      Eb3+Ab3+C4:.5 Eb3+Ab3+C4:.5 Eb3+Ab3+C4:.5 Eb3+Ab3+C4:.5 | Fb3+Ab3+Cb4:.5 Fb3+Ab3+Cb4:.5 Eb3+Ab3+C4:.5 Eb3+Ab3+C4:.5 | Eb3+G3+C4:.5 Eb3+G3+Db4:.5 Ab3+C4:.5 R:.5` }),

  /* ---------- Noël ---------- */
  ecrire({ id: 'dulci', titre: 'In dulci jubilo', auteur: 'Air ancien, harmonie de Bach', groupe: 'noel', niveau: 3, icone: '🌟', histoire: 'Un chant de Noël du Moyen Âge : on raconte que des anges l’ont dansé.',
    tempo: 120, quintes: -1, mesure: [3, 4], levee: 1,
    D: `C4+F4 | D4+F4:2 D4+F4 | E4+A4:2 E4+Bb4 | F4+C5:2 D5 | F4+C5:3 | F4:2 D4+F4 | C4+A4:2 D4+Bb4 | C4+C5:2 G4+D5 | E4+C5:3 | F4+C5:2 F4+D5 | E4+C5:2 G4+Bb4 |
      C#4+A4:1.5 Bb4:.5 E4+A4:.5 G4:.5 | D4+F4:2 F4 | G4:2 E4+G4 | F4+A4:2 E4+G4 | F4:2 F4+G4 | F4+A4:3 | F4+C5:2 F4+D5 | G4+C5:2 G4+Bb4 |
      G4+A4:1.5 Bb4:.5 E4+A4:.5 G4:.5 | D4+F4:2 F4 | G4:2 E4+G4 | F4+A4:2 E4+G4 | F4:2 D4+G4 | C#4+A4:3 | D4:2 D4 | E4:2 E4 |
      F4:.5 E4:.5 D4+F4:.5 G4:.5 A4:.5 Bb4:.5 | C4+C5:3 | C4+A4:2 F4+A4 | F4+G4:2 E4+G4 | F4:6`,
    G: `F3 | D3 C3 Bb2 | A2 Bb2:.5 A2:.5 G2:.5 A2:.5 | F2:.5 F3:.5 Eb3:.5 D3:.5 C3:.5 Bb2:.5 | F3:3 | D3 C3 Bb2 | F3 E3 D3 | E3 C3 G2 | C3:3 | F3:2 Bb3 |
      Bb3 A3 G3 | G3 F3 E3 | D3:2 A2 | Bb2 G2 C3 | F2:.5 G2:.5 A2:.5 Bb2:.5 C3:.5 Bb2:.5 | A2 F2 C2 | F2:3 | F3 E3 D3 | E3 D3 C3 | F3:.5 G3:.5 A3 A2 |
      D3:2 A2 | Bb2 G2 C3 | F2:.5 G2:.5 A2:.5 Bb2:.5 C3:.5 A2:.5 | D3 C3 Bb2 | A2:3 | Bb2 A2 G2 | C3 Bb2 A2 | D3:.5 C3:.5 D3:.5 E3:.5 F3:.5 D3:.5 | E3:3 |
      F2 G2 A2 | Bb2 G2 C3 | A2 Bb2:2 | F2:3` }),
].map((m) => ({ ...m, defi: true }));

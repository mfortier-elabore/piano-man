// Petit langage pour écrire les morceaux du parcours.
//   C4        noire (durée 1 par défaut)      C4:.5   croche      R:2  silence
//   C3+E3:2   deux notes ensemble             C4^3    doigté 3
//   |         barre de mesure, vérifiée : une erreur de rythme lève une exception

import { construireMesures, finMesures, midiDepuisNom, notesAccord } from './musique.js';

function lireVoix(texte, { main, num, den, levee, titre, doigts }) {
  const notes = [];
  const mesure = (num * 4) / den;
  let t = 0;
  for (const jeton of texte.trim().split(/\s+/)) {
    if (jeton === '|') {
      const reste = (((t - levee) % mesure) + mesure) % mesure;
      if (Math.min(reste, mesure - reste) > 1e-6) {
        throw new Error(`${titre} (${main}) : barre de mesure mal placée au temps ${t}`);
      }
      continue;
    }
    const m = /^([^:^]+)(?::([\d.]+))?(?:\^(\d))?$/.exec(jeton);
    if (!m) throw new Error(`${titre} : « ${jeton} » illisible`);
    const duree = m[2] ? Number(m[2]) : 1;
    if (m[1] !== 'R') {
      for (const nom of m[1].split('+')) {
        const midi = midiDepuisNom(nom);
        const note = { midi, debut: t, duree, main };
        const doigt = m[3] ? Number(m[3]) : doigts?.[midi];
        if (doigt) note.doigt = doigt;
        notes.push(note);
      }
    }
    t += duree;
  }
  return { notes, fin: t };
}

/** Doigtés d'une position fixe de cinq touches blanches à partir de « bas ». */
function position(bas, main) {
  const blanches = [0, 2, 4, 5, 7];
  const depart = midiDepuisNom(bas);
  return Object.fromEntries(blanches.map((d, i) => [depart + d, main === 'D' ? i + 1 : 5 - i]));
}

/**
 * D = main droite, G = main gauche, accords = accompagnement (« C:4 G:4 »).
 * A = mélodie jouée par le piano pendant que l'étudiant joue autre chose.
 * accordsMuets : les accords sont seulement écrits (utile quand la main gauche joue).
 * posD et posG donnent la touche la plus basse de la position de la main.
 */
export function ecrire({ id, titre, auteur, groupe, icone, tempo = 80, quintes = 0, mesure = [4, 4], levee = 0,
  D, G, A, accords, accordsMuets = false, posD, posG, basAccords = 48 }) {
  const [num, den] = mesure;
  const options = { num, den, levee, titre };
  const voix = [];
  if (D) voix.push(lireVoix(D, { ...options, main: 'D', doigts: posD && position(posD, 'D') }));
  if (G) voix.push(lireVoix(G, { ...options, main: 'G', doigts: posG && position(posG, 'G') }));
  if (A) voix.push(lireVoix(A, { ...options, main: 'A' }));
  const longueur = Math.max(...voix.map((v) => v.fin));
  for (const v of voix) {
    if (Math.abs(v.fin - longueur) > 1e-6) throw new Error(`${titre} : les voix n'ont pas la même longueur`);
  }
  const notes = voix.flatMap((v) => v.notes);
  const symboles = [];
  if (accords) {
    let t = 0;
    for (const jeton of accords.trim().split(/\s+/)) {
      const [symbole, duree = '4'] = jeton.split(':');
      if (symbole !== 'R') {
        if (symboles.at(-1)?.symbole !== symbole) symboles.push({ temps: t, symbole });
        for (const midi of accordsMuets ? [] : notesAccord(symbole, basAccords)) {
          notes.push({ midi, debut: t, duree: Number(duree), main: 'A', velocite: 46 });
        }
      }
      t += Number(duree);
    }
    if (Math.abs(t - longueur) > 1e-6) throw new Error(`${titre} : accords (${t}) et mélodie (${longueur}) de longueurs différentes`);
  }
  notes.sort((a, b) => a.debut - b.debut || a.midi - b.midi);
  const mesures = construireMesures(longueur, [{ temps: 0, num, den }], levee);
  return {
    id, titre, auteur, groupe, icone, quintes, notes, mesures, symboles, exact: true,
    tempos: [{ temps: 0, bpm: tempo }],
    longueur: finMesures(mesures),
  };
}

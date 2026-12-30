// Petit langage pour écrire les morceaux du parcours.
//   C4        noire (durée 1 par défaut)      C4:.5   croche      R:2  silence
//   C3+E3:2   deux notes ensemble             C4^3    doigté 3
//   >G4       la main se déplace : sa touche la plus basse devient sol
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
    if (jeton[0] === '>') { doigts = position(jeton.slice(1), main); continue; }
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

/** Doigtés d'une position fixe de cinq touches à partir de « bas » : do ré mi fa sol, ou les mêmes écarts ailleurs. */
function position(bas, main) {
  const ecarts = [0, 2, 4, 5, 7];
  const depart = midiDepuisNom(bas);
  return Object.fromEntries(ecarts.map((d, i) => [depart + d, main === 'D' ? i + 1 : 5 - i]));
}

/** Basse sur les temps forts, accord sur les autres : marche, valse ou 6/8 selon la mesure. */
function basseEtAccords(symbole, debut, duree, { num, den, levee }) {
  const compose = den === 8;
  const pas = compose || num === 2 ? 0.5 : 1;
  const cycle = compose || num === 3 ? 3 : 2;
  const mesure = (num * 4) / den;
  const racine = midiDepuisNom(`${/^[A-G][#b]?/.exec(symbole)[0]}2`);
  const notes = [];
  for (let t = debut; t < debut + duree - 1e-6; t += pas) {
    const place = (((t - levee) % mesure) + mesure) % mesure;
    const ajout = (midi, velocite) => notes.push({ midi, debut: t, duree: pas * 0.9, main: 'A', velocite });
    if (Math.round(place / pas) % cycle === 0 || t === debut) {
      const quinte = place >= mesure / 2 - 1e-6 && t !== debut; // la basse alterne avec la quinte
      ajout(quinte ? racine - 5 + (racine < 41 ? 12 : 0) : racine, 54);
    } else for (const midi of notesAccord(symbole, 48)) ajout(midi, 38);
  }
  return notes;
}

/**
 * D = main droite, G = main gauche, accords = accompagnement (« C:4 G:4 »).
 * A = mélodie jouée par le piano pendant que l'étudiant joue autre chose.
 * D2 = notes tenues par la main droite pendant qu'elle joue D (mélodie au-dessus d'un arpège).
 * accordsMuets : les accords sont seulement écrits (utile quand la main gauche joue).
 * rythme : l'accompagnement alterne basse et accord au lieu de tenir l'accord.
 * histoire : une phrase sur l'origine de l'air, montrée sous son titre.
 * posD et posG donnent la touche la plus basse de la position de la main.
 */
export function ecrire({ id, titre, auteur, histoire, groupe, niveau, icone, tempo = 80, quintes = 0, mesure = [4, 4], levee = 0,
  D, D2, G, A, accords, accordsMuets = false, rythme = false, posD, posG, basAccords = 48 }) {
  const [num, den] = mesure;
  const options = { num, den, levee, titre };
  const voix = [];
  if (D) voix.push(lireVoix(D, { ...options, main: 'D', doigts: posD && position(posD, 'D') }));
  if (D2) voix.push(lireVoix(D2, { ...options, main: 'D' }));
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
        if (rythme) notes.push(...basseEtAccords(symbole, t, Number(duree), options));
        else for (const midi of accordsMuets ? [] : notesAccord(symbole, basAccords)) {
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
    id, titre, auteur, histoire, groupe, niveau, icone, quintes, notes, mesures, symboles, exact: true,
    tempos: [{ temps: 0, bpm: tempo }],
    longueur: finMesures(mesures),
  };
}

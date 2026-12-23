// Transforme un enregistrement du studio en leçon que les autres joueurs peuvent apprendre.

import { STYLES, accompagner, segments } from './grilles.js';
import { assembler, proposerRoles } from './fichier-midi.js';
import { armure } from './musique.js';

export const IMAGES = ['⭐', '🚀', '🦄', '🐉', '🌈', '🌙', '🎪', '🐱', '🚂', '🌊', '🔥', '🍓'];
export const PAS = [[1, 'Noires, très simple'], [0.5, 'Croches'], [0.25, 'Doubles croches, précis']];
const DEMI_TONS = [0, 2, 4, 5, 7, 9, 11];
const EPS = 1e-6;

/** Le pas le plus simple qui garde toutes les notes distinctes et reste proche de ce qui a été joué. */
export function proposerPas(notes) {
  for (const [pas] of PAS.slice(0, -1)) {
    const cases = new Map();
    let ecart = 0;
    let distinctes = true;
    for (const n of notes) {
      const k = Math.round(n.debut / pas);
      ecart += Math.abs(n.debut - k * pas);
      if (cases.has(k) && n.debut - cases.get(k) > 0.17) distinctes = false; // plus long qu'un accord joué un peu étalé
      if (!cases.has(k)) cases.set(k, n.debut);
    }
    if (distinctes && ecart / notes.length < 0.13) return pas;
  }
  return 0.25;
}

/** Première touche de la main droite : là où la coupure gêne le moins de notes, près du do du milieu. */
export function proposerPartage(notes) {
  const touches = notes.map((n) => n.midi);
  if (Math.min(...touches) >= 55) return 53;
  let choix = 60;
  let meilleur = Infinity;
  for (const m of [60, 59, 62, 57, 64, 55, 65, 53]) {
    const gene = touches.filter((t) => Math.abs(t - m + 0.5) < 3).length;
    if (gene < meilleur) { meilleur = gene; choix = m; }
  }
  return choix;
}

/** Réglages de départ : un rôle par piste (null si la piste est vide), partage des mains et arrondi. */
export function proposer(pistes) {
  const pleines = pistes.map((p, i) => i).filter((i) => pistes[i]);
  const notes = pleines.flatMap((i) => pistes[i].notes).sort((a, b) => a.debut - b.debut);
  const roles = pistes.map(() => null);
  proposerRoles(pleines.map((i) => pistes[i])).forEach((r, k) => { roles[pleines[k]] = r; });
  return { roles, partage: proposerPartage(notes), pas: proposerPas(notes) };
}

/** Armure qui demande le moins d'altérations. */
export function devinerArmure(notes) {
  let choix = 0;
  let moins = Infinity;
  for (const q of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
    const alt = armure(q);
    const gamme = DEMI_TONS.map((d, i) => (d + alt[i] + 12) % 12);
    const hors = notes.filter((n) => !gamme.includes(n.midi % 12)).length;
    if (hors < moins) { moins = hors; choix = q; }
  }
  return choix;
}

/** Pose les notes d'une main sur la grille du rythme : accords bien ensemble, durées qui s'écrivent simplement. */
function arrondir(notes, pas, longueur) {
  const posees = new Map();
  for (const n of notes) {
    const debut = (Math.round(n.debut / pas) * pas) % longueur; // juste avant la fin de la boucle : c'est le premier temps
    const duree = Math.max(pas, Math.round(n.duree / pas) * pas);
    const cle = `${debut}:${n.midi}`;
    if (!posees.has(cle) || posees.get(cle).duree < duree) posees.set(cle, { midi: n.midi, velocite: n.velocite, debut, duree });
  }
  const liste = [...posees.values()].sort((a, b) => a.debut - b.debut || a.midi - b.midi);
  const debuts = [...new Set(liste.map((n) => n.debut)), longueur];
  for (const n of liste) {
    const place = debuts.find((d) => d > n.debut + EPS) - n.debut;
    // Un petit silence entre deux notes vient du doigt qui se lève, pas de la mélodie.
    n.duree = place - n.duree <= Math.max(0.5, pas) + EPS ? place : n.duree;
  }
  return liste;
}

/**
 * Pédale de la leçon, pour l'écoute : celle de la piste d'une main (la plus travaillée s'il y en a deux).
 * Chaque mouvement suit la note qui le précède, que l'arrondi a pu déplacer.
 */
function pedaleDe(pistes, roles, pas) {
  const p = pistes.filter((x, i) => x?.pedale?.length && ['D', 'G', 'DG'].includes(roles[i])).sort((a, b) => b.pedale.length - a.pedale.length)[0];
  if (!p) return [];
  const debuts = p.notes.map((n) => n.debut).sort((a, b) => a - b);
  return p.pedale.map((e) => {
    const d = debuts.filter((x) => x <= e.debut + 0.1).at(-1) ?? 0;
    return { temps: Math.max(0, e.debut + Math.round(d / pas) * pas - d), valeur: e.valeur };
  }).sort((a, b) => a.temps - b.temps);
}

/**
 * seance : { grille (ou null), style, bpm, temps, longueur, pistes }
 * choix : { titre, icone, auteur, roles, partage, pas, accompagnement }
 */
export function composerLecon({ grille, style, bpm, temps, longueur, pistes }, { titre, icone, auteur, roles, partage, pas, accompagnement = true }) {
  const mains = { D: [], G: [], A: [] };
  pistes.forEach((p, i) => {
    if (!p || !roles[i] || roles[i] === 'X') return;
    for (const n of p.notes) mains[roles[i] === 'DG' ? (n.midi >= partage ? 'D' : 'G') : roles[i]].push(n);
  });
  const voix = Object.entries(mains).filter(([, notes]) => notes.length).map(([role, notes]) => ({ role, notes: arrondir(notes, pas, longueur) }));
  const eleve = voix.filter((v) => v.role !== 'A').flatMap((v) => v.notes);
  const avecAccords = grille && accompagnement;
  // Le rythme des mains est écrit en croches égales : l'accompagnement aussi.
  if (avecAccords) voix.push({ role: 'A', notes: accompagner({ ...grille, swing: false }, STYLES[style] ? style : grille.styles[0]) });
  const morceau = assembler({
    pistes: voix, tempos: [{ temps: 0, bpm }], chiffrages: [grille?.battue ? { temps: 0, num: temps * 2, den: 8 } : { temps: 0, num: temps, den: 4 }], exact: true,
    quintes: grille ? grille.quintes : devinerArmure(eleve),
    pedale: pedaleDe(pistes, roles, pas),
    symboles: avecAccords ? segments(grille).map((s) => ({ temps: s.debut, symbole: s.accord.symbole })) : [],
  }, voix.map((v) => v.role), titre);
  return { ...morceau, icone, auteur, maison: true };
}

/** Étapes de la leçon : écouter, chaque main, les deux ensemble, puis au tempo. */
export function etapesMaison(morceau) {
  const deux = ['D', 'G'].every((m) => morceau.notes.some((n) => n.main === m));
  return [{ mode: 'ecoute' }, ...(deux ? [{ mains: 'D' }, { mains: 'G' }] : []), {}, { mode: 'tempo', vitesse: 0.8 }];
}

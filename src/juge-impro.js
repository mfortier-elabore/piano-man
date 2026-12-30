// Juge d'improvisation : donne une note de 0 à 100 à quelques mesures jouées au clavier, et compare deux impros.
// Sans écran ni MIDI. Le temps se compte en noires depuis le début de l'impro.
//
// Le juge n'entend pas si c'est beau : il mesure quatre choses qu'on reconnaît dans une impro qui se tient.
//   accords   les notes longues et celles des temps forts vont avec l'accord ; une note étrangère passe si elle se résout
//   rythme    les notes tombent sur une pulsation régulière, avec des durées différentes et un peu d'air
//   melodie   la ligne chante : surtout des petits pas, plusieurs hauteurs, une vraie fin
//   idee      un motif revient, un peu changé ; ni tout pareil, ni tout au hasard
// Jouer vite n'est jamais une faute, ni répéter un motif : une boucle qui tourne sans rien de neuf cesse seulement de rapporter.

import { segments, swinguer } from './grilles.js';

export const POIDS = { accords: 0.3, rythme: 0.22, melodie: 0.23, idee: 0.25 };
export const EGALITE = 11; // points : sous cet écart, personne ne gagne. À l’écoute, 7 et 10 points sonnaient pareil ; 12, non.
export const ENSEMBLE = 0.12; // en temps : des notes aussi proches sont plaquées ensemble, même si les doigts ne tombent pas tout à fait en même temps
export const BONUS_PLAQUE = 0.2; // ce que de bonnes notes plaquées ensemble ajoutent au plus à la note : c'est plus difficile qu'une note seule
const ASSEZ_PLAQUE = 0.4; // part des gestes à plaquer pour recevoir tout le bonus : pas besoin de tout plaquer
const RETARD_MAX = 0.12; // en temps : un retard constant, dû au joueur ou à l'appareil, n'est pas compté
const PAS_RYTHME = [[1 / 2, 1], [1 / 3, 0.95], [1 / 4, 0.95]]; // croches, triolets, doubles
const DUREES = [0.25, 0.5, 1, 1.5, 2, 3, 4];
const BOUCLE_MAX = 4; // coups : une boucle aussi courte qui revient plus de trois fois ne dit plus rien de neuf
const EPS = 1e-6;

export const TEXTES = {
  force: {
    accords: 'Tes notes vont bien avec les accords', rythme: 'Ton rythme est vivant et solide',
    plaque: 'Tes notes plaquées ensemble font la différence',
    melodie: 'Ta mélodie chante', idee: 'Tu as une idée, et tu la fais grandir',
  },
  conseil: {
    vide: 'Joue quelques notes de plus', accords: 'Pose tes notes longues sur les touches allumées', pulsation: 'Écoute la pulsation et joue avec elle',
    durees: 'Mélange des notes courtes et des notes longues', hauteurs: 'Voyage un peu plus sur le clavier', sauts: 'Essaie des notes voisines, avec moins de grands sauts',
    fin: 'Termine sur une note de l’accord', motif: 'Invente un petit motif, puis rejoue-le un peu changé', boucle: 'Garde ton motif, mais change une note',
    copie: 'Trouve une nouvelle idée pour ce tour', bravo: 'Continue comme ça',
  },
};

const pc = (n) => ((n % 12) + 12) % 12;
const borner = (x) => Math.max(0, Math.min(1, x));
/** Ramène x de [bas, haut] à [0, 1]. */
const echelle = (x, bas, haut) => borner((x - bas) / (haut - bas));
const moyenne = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
const notesDe = (accord) => accord.intervalles.map((i) => pc(accord.racine + i));

/** Regroupe les notes jouées ensemble ; la plus haute fait la mélodie. */
function enCoups(notes) {
  const coups = [];
  for (const n of [...notes].sort((a, b) => a.t - b.t)) {
    const c = coups.at(-1);
    if (c && n.t - c.t <= ENSEMBLE) { c.touches.push(n); if (n.midi > c.midi) c.midi = n.midi; } else coups.push({ t: Math.max(0, n.t), midi: n.midi, touches: [n] });
  }
  return coups;
}

/** La pulsation la plus proche de ce qui est joué : son pas, le retard constant, et la régularité (0 au hasard, 1 parfaite). */
function pulsation(coups) {
  let mieux = { pas: 0.5, retard: 0, regularite: 0 };
  for (const [pas, credit] of PAS_RYTHME) {
    for (let retard = -RETARD_MAX; retard <= RETARD_MAX + EPS; retard += 0.02) {
      const ecart = moyenne(coups.map((c) => Math.abs(c.t - retard - Math.round((c.t - retard) / pas) * pas)));
      const regularite = credit * (1 - ecart / (pas / 4));
      if (regularite > mieux.regularite + EPS) mieux = { pas, retard, regularite };
    }
  }
  return mieux;
}

/** Place les coups sur la pulsation et mesure le temps jusqu'au suivant. Une croche swing redevient une croche ; de vraies doubles restent des doubles. */
function placer(coups, { pas, retard }, swing, fin) {
  const cases = coups.map((c) => {
    const u = c.t - retard;
    const dans = u - Math.floor(u);
    return swing && pas > 0.3 && dans > 0.4 && dans < 0.8 ? Math.floor(u) + 0.5 : Math.max(0, Math.round(u / pas) * pas);
  });
  return coups.map((c, i) => {
    const ecart = Math.max(0.2, (cases[i + 1] ?? fin) - cases[i]);
    const proche = DUREES.reduce((a, b) => (Math.abs(Math.log(b / ecart)) < Math.abs(Math.log(a / ecart)) ? b : a));
    return { ...c, place: cases[i], ecart, valeur: proche };
  });
}

/** Les accords possibles au temps t : une note jouée juste avant le changement d'accord appartient souvent au suivant. */
function duAccordEn(t, liste) {
  const k = Math.max(0, liste.findIndex((s) => t < s.fin - EPS));
  return [...notesDe(liste[k].accord), ...(t >= liste[k].fin - 0.5 - EPS && liste[k + 1] ? notesDe(liste[k + 1].accord) : [])];
}

const NOMS = { 0: 'Octave', 3: 'Tierce', 4: 'Tierce', 5: 'Quarte', 7: 'Quinte', 8: 'Sixte', 9: 'Sixte' };
/**
 * Ce que valent des touches plaquées ensemble : { nom, valeur }, ou null si elles ne vont pas bien avec l'accord en cours.
 * Bien : toutes dans l'accord ; ou sans frottement entre elles, dans la gamme de la grille, avec au moins une note de l'accord.
 */
export function plaque(touches, duAccord, gamme) {
  const midis = [...new Set(touches)].sort((a, b) => a - b);
  if (midis.length < 2) return null;
  const doux = midis.every((a, i) => midis.slice(i + 1).every((b) => NOMS[pc(b - a)]));
  if (!midis.every((m) => duAccord.includes(pc(m))) && !(doux && midis.every((m) => gamme.includes(pc(m))) && midis.some((m) => duAccord.includes(pc(m))))) return null;
  const sortes = new Set(midis.map(pc)).size;
  return sortes > 2 ? { nom: 'Accord', valeur: 1 } : { nom: sortes === 1 ? 'Octave' : midis.length === 2 ? NOMS[pc(midis[1] - midis[0])] ?? 'Accord' : 'Accord', valeur: 0.7 };
}

/** La gamme d'une grille : ses notes sûres et celles de ses accords. */
export const gammeDe = (liste, sures) => [...new Set([...sures, ...liste.flatMap((s) => notesDe(s.accord))])];

/** De 0 à 1 : combien de gestes sont de bonnes notes plaquées. Une poignée qui sonne mal retire ce qu'une bonne apporte. */
function jugerPlaque(coups, { liste, sures, debut }) {
  const gamme = gammeDe(liste, sures);
  let bons = 0;
  let mauvais = 0;
  for (const c of coups) {
    const midis = c.touches.map((n) => n.midi);
    if (new Set(midis).size < 2) continue;
    const p = plaque(midis, duAccordEn(debut + c.place, liste), gamme);
    if (p) bons += p.valeur; else mauvais += 1;
  }
  return borner((bons - mauvais) / (ASSEZ_PLAQUE * coups.length));
}

function jugerAccords(coups, { liste, sures, temps, debut }) {
  let somme = 0;
  let poids = 0;
  coups.forEach((c, i) => {
    // Plaquer n'importe quelles notes ensemble ne coûte jamais rien : la mélodie, en haut, compte comme si elle était seule.
    // Les autres notes n'ajoutent rien non plus : une poignée de touches au hasard contient toujours une bonne note.
    const t = debut + c.place;
    const duAccord = duAccordEn(t, liste);
    const suite = coups[i + 1];
    const fort = c.place % temps < EPS || (temps === 4 && c.place % 2 < EPS);
    const appui = Math.min(2, c.ecart) + (fort ? 0.6 : 0);
    const valeurDe = (midi) => {
      if (duAccord.includes(pc(midi))) return 1;
      const resolue = suite && c.ecart <= 1 && Math.abs(suite.midi - midi) <= 2 && suite.midi !== midi;
      if (sures.includes(pc(midi))) return resolue ? 0.85 : 0.55;
      return resolue ? 0.5 : 0;
    };
    somme += appui * valeurDe(c.midi);
    poids += appui;
  });
  return echelle(somme / poids, 0.5, 0.92);
}

function jugerRythme(coups, { regularite }, duree) {
  const solide = borner(regularite / 0.6);
  const sortes = new Set(coups.slice(0, -1).map((c) => c.valeur)).size;
  const variete = [0.3, 0.3, 0.85, 1][Math.min(3, sortes)];
  // De l'air : une note tenue ou un silence d'au moins un temps et demi, à peu près tous les quatre temps.
  const air = borner(coups.filter((c) => c.ecart >= 1.5 - EPS).length / Math.max(1, duree / 8));
  return { note: solide * (0.45 + 0.4 * variete + 0.15 * air), solide, variete };
}

function jugerMelodie(coups, { liste, debut }) {
  const sauts = coups.slice(1).map((c, i) => Math.abs(c.midi - coups[i].midi));
  const bouge = sauts.filter((s) => s > 0);
  // Petits pas d'abord, quelques sauts : au-delà de la quinte, chaque saut coûte.
  const doux = bouge.length ? moyenne(bouge.map((s) => (s <= 4 ? 1 : s <= 7 ? 0.65 : s <= 12 ? 0.2 : 0))) : 0;
  const liee = echelle(doux, 0.45, 0.9);
  const hauteurs = new Set(coups.map((c) => c.midi)).size;
  const voyage = echelle(hauteurs, 1.5, Math.min(5, 2.5 + coups.length / 4));
  // Une ligne change de direction, mais pas à chaque note.
  const sens = coups.slice(1).map((c, i) => Math.sign(c.midi - coups[i].midi)).filter(Boolean);
  const virages = sens.length > 2 ? sens.slice(1).filter((s, i) => s !== sens[i]).length / (sens.length - 1) : 0.5;
  const courbe = virages < 0.1 ? 0.3 : 1 - echelle(virages, 0.7, 1);
  const der = coups.at(-1);
  const t = debut + der.place;
  const { accord } = liste.find((s) => t < s.fin - EPS) ?? liste.at(-1);
  const finit = notesDe(accord).includes(pc(der.midi)) ? 1 : 0.3;
  return { note: voyage * (0.5 * liee + 0.3 * courbe + 0.2 * finit), liee, voyage, finit };
}

const pasDe = (d) => { const a = Math.abs(d); return Math.sign(d) * (a === 0 ? 0 : a <= 2 ? 1 : a <= 5 ? 2 : 3); };

/** Part des coups qui prolongent une boucle courte déjà entendue trois fois, notes et durées pareilles. */
function partBoucle(coups) {
  const cles = coups.map((c) => c.touches.map((n) => n.midi).sort((a, b) => a - b).join(' ')); // la même note sur un autre accord, c'est du neuf
  const suites = Array(BOUCLE_MAX + 1).fill(0);
  let pris = 0;
  coups.forEach((c, i) => {
    let boucle = false;
    for (let p = 1; p <= BOUCLE_MAX; p++) {
      const avant = coups[i - p];
      suites[p] = avant && cles[i - p] === cles[i] && (avant.valeur === c.valeur || i === coups.length - 1) ? suites[p] + 1 : 0;
      if (suites[p] > 2 * p) boucle = true;
    }
    if (boucle) pris += 1;
  });
  return pris / coups.length;
}

/** Part des cellules qui reviennent dans un motif, de 0 à 1. */
function partReprise(cellules) {
  const n = cellules.length;
  const reprise = Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      let l = 0;
      while (j + l < n && i + l < j && cellules[i + l].v === cellules[j + l].v && cellules[i + l].d === cellules[j + l].d) l += 1;
      let r = 0;
      while (j + r < n && i + r < j && cellules[i + r].v === cellules[j + r].v) r += 1;
      const varie = (a, b, quoi = 'v') => new Set(cellules.slice(a, a + b).map((x) => x[quoi])).size > 1;
      // Deux cellules de rythme varié se reconnaissent ; à rythme égal, il en faut trois, et pas un simple bout de gamme.
      // Le rythme seul compte à moitié.
      const valeur = (l >= 3 && (varie(j, l) || varie(j, l, 'd'))) || (l === 2 && varie(j, 2)) ? 1 : r >= 3 && varie(j, r) ? 0.55 : 0;
      const longueur = valeur === 1 ? l : r;
      if (valeur) for (let k = 0; k < longueur; k++) for (const x of [i + k, j + k]) reprise[x] = Math.max(reprise[x], valeur);
    }
  }
  return moyenne(reprise);
}

/** Les mêmes cellules dans un autre ordre, toujours le même : k change le mélange. */
function battre(cellules, k) {
  let graine = 7919 * (k + 1);
  return cellules.map((c) => { graine = (graine * 1103515245 + 12345) % 2147483648; return [graine, c]; }).sort(([a], [b]) => a - b).map(([, c]) => c);
}

function jugerIdee(coups) {
  const boucle = partBoucle(coups);
  // Une cellule : l'écart jusqu'à la note suivante, et le chemin pour y aller.
  const cellules = coups.slice(0, -1).map((c, i) => ({ v: c.valeur, d: pasDe(coups[i + 1].midi - c.midi), exact: coups[i + 1].midi - c.midi }));
  const n = cellules.length;
  // Beaucoup de notes au hasard finissent par se répéter : seul compte ce qui revient plus que dans les mêmes notes mélangées.
  const chance = moyenne([0, 1, 2, 3].map((k) => partReprise(battre(cellules, k))));
  const reprise = Math.max(0, partReprise(cellules) - chance) / Math.max(0.2, 1 - chance);
  const rappel = echelle(reprise, 0, 0.5);
  // Ce qui est neuf : les cellules différentes (chemin exact et durée), pour ne pas récompenser le sur-place.
  const neuf = n ? new Set(cellules.map((c) => `${c.v} ${c.exact}`)).size / Math.min(n, 8) : 0;
  const richesse = echelle(neuf, 0.12, 0.5);
  return { note: richesse * (0.3 + 0.7 * rappel) * (1 - boucle), rappel, boucle };
}

/** Part des coups déjà joués tels quels dans une impro passée : six de suite, notes et durées. */
function partCopie(coups, memoire) {
  const cles = coups.map((c) => `${c.midi}/${c.valeur}`);
  const pris = Array(cles.length).fill(false);
  for (const passee of memoire) {
    const texte = `,${passee.join(',')},`;
    for (let i = 0; i + 6 <= cles.length; i++) if (texte.includes(`,${cles.slice(i, i + 6).join(',')},`)) pris.fill(true, i, i + 6);
  }
  return pris.filter(Boolean).length / Math.max(1, pris.length);
}

/**
 * Juge une impro. notes : [{ t, midi, … }], t en noires depuis le début de l'impro, tel que joué.
 * grille : { cases, temps, sures, swing }, au besoin déroulée ; debut : où l'impro y commence ; mesures : sa longueur.
 * memoire : les « trace » des impros déjà jugées du même joueur.
 * Rend { note, criteres, bonus, force, conseil, trace }. bonus : les points de la note qui viennent des notes plaquées ensemble. force est une clé de TEXTES.force ou null ; conseil, une clé de TEXTES.conseil.
 */
export function juger(notes, { grille, liste = segments(grille), debut = 0, mesures, memoire = [] }) {
  const { temps, sures, swing } = grille;
  const duree = mesures * temps;
  const brut = enCoups(notes.filter((n) => n.t < duree));
  if (brut.length < 3) return { note: Math.round(5 * brut.length), criteres: { accords: 0, rythme: 0, melodie: 0, idee: 0 }, bonus: 0, force: null, conseil: 'vide', trace: [] };
  const battue = pulsation(brut);
  const coups = placer(brut, battue, swing, duree);
  const rythme = jugerRythme(coups, battue, duree);
  const melodie = jugerMelodie(coups, { liste, debut });
  const idee = jugerIdee(coups);
  const criteres = { accords: jugerAccords(coups, { liste, sures, temps, debut }), rythme: rythme.note, melodie: melodie.note, idee: idee.note };
  // Une impro d'une seule mesure n'a pas le temps de reprendre un motif.
  const poids = { ...POIDS, idee: POIDS.idee * (duree <= 4 ? 0.4 : 1) };
  const total = Object.values(poids).reduce((a, b) => a + b, 0);
  const cles = Object.keys(POIDS);
  // Un bon rythme et un motif ne sauvent pas une ligne faite de notes au hasard : accords et mélodie portent le reste.
  const socle = 0.65 + 0.35 * Math.min(1, Math.min(criteres.accords, criteres.melodie) / 0.7);
  const moyen = (socle * cles.reduce((a, c) => a + poids[c] * criteres[c], 0)) / total;
  // Assez de notes, et pas seulement au début ; très peu en demander, pour qu'une impro calme vaille autant qu'une rapide.
  const couvertes = new Set(coups.map((c) => Math.floor(c.place / temps))).size;
  const matiere = Math.min(1, coups.length / Math.max(3, duree * 0.55)) * Math.min(1, couvertes / Math.max(1, mesures * 0.75));
  const copie = partCopie(coups, memoire);
  const nue = 100 * moyen * (0.3 + 0.7 * matiere) * (1 - 0.5 * copie);
  // Le bonus suit la note : plaquer un bel accord sans rien d'autre ne suffit pas, et une boucle ne le gagne pas.
  const note = Math.round(Math.min(100, nue * (1 + BONUS_PLAQUE * jugerPlaque(coups, { liste, sures, debut }) * (1 - idee.boucle))));
  const bonus = note - Math.round(nue);
  const meilleur = cles.reduce((a, b) => (criteres[b] > criteres[a] ? b : a));
  const faible = cles.filter((c) => c !== 'idee' || duree > 4).reduce((a, b) => (criteres[b] < criteres[a] ? b : a));
  const conseils = {
    accords: 'accords',
    rythme: rythme.solide < 0.7 ? 'pulsation' : 'durees',
    melodie: melodie.voyage < 0.6 ? 'hauteurs' : melodie.liee < 0.6 ? 'sauts' : melodie.finit < 1 ? 'fin' : 'sauts',
    idee: idee.boucle > 0.3 ? 'boucle' : 'motif',
  };
  const conseil = copie > 0.5 ? 'copie' : matiere < 0.7 ? 'vide' : criteres[faible] > 0.75 ? 'bravo' : conseils[faible];
  return { note, criteres, bonus, force: criteres[meilleur] >= 0.6 ? meilleur : null, conseil, trace: coups.map((c) => `${c.midi}/${c.valeur}`) };
}

/** Compare deux jugements. gagnant : 0, 1 ou null si c'est trop serré ; raison : le critère qui a fait la différence. */
export function comparer(a, b) {
  const ecart = a.note - b.note;
  if (Math.abs(ecart) < EGALITE) return { gagnant: null, ecart: 0, raison: null };
  const sens = Math.sign(ecart);
  const raison = Object.keys(POIDS).reduce((x, y) => (sens * POIDS[y] * (a.criteres[y] - b.criteres[y]) > sens * POIDS[x] * (a.criteres[x] - b.criteres[x]) ? y : x));
  // Les notes plaquées, si elles pèsent plus que le meilleur critère.
  const parPlaque = sens * (a.bonus - b.bonus);
  if (parPlaque > 100 * sens * POIDS[raison] * (a.criteres[raison] - b.criteres[raison])) return { gagnant: ecart > 0 ? 0 : 1, ecart: Math.abs(ecart), raison: 'plaque' };
  // Le gagnant peut l'emporter par la quantité ou la nouveauté, sans dominer aucun critère.
  return { gagnant: ecart > 0 ? 0 : 1, ecart: Math.abs(ecart), raison: sens * (a.criteres[raison] - b.criteres[raison]) > 0.05 ? raison : null };
}

const RYTHMES = { 3: [[0, 1, 1.5, 2], [0, 0.5, 1, 2], [0, 1.5, 2]], 4: [[0, 1, 1.5, 2], [0, 0.5, 1, 2], [0, 1.5, 2, 3], [0, 0.5, 1.5, 2, 2.5]], 5: [[0, 1, 1.5, 3], [0, 0.5, 1, 3, 4]] };

/** Une impro au hasard, plus ou moins soignée (soin de 0 à 1) : un motif posé sur l'accord, repris et changé, puis une fin. */
function essayer({ grille, liste, debut, mesures }, soin, hasard) {
  const { temps, sures, swing } = grille;
  const [bas, haut] = [60, 81];
  const choix = (l) => l[Math.floor(hasard() * l.length)];
  const accordEn = (t) => (liste.find((s) => debut + t < s.fin - EPS) ?? liste.at(-1)).accord;
  const proche = (vise, classes) => { let m = null; for (let n = bas; n <= haut; n++) if (classes.includes(pc(n)) && (m === null || Math.abs(n - vise) < Math.abs(m - vise))) m = n; return m; };
  const rythmes = RYTHMES[temps] ?? RYTHMES[4].map((r) => r.filter((t) => t < temps));
  const rythme = choix(rythmes);
  const chemin = rythme.map(() => choix([-4, -2, -2, 2, 2, 3, 4]));
  const notes = [];
  let ici = 65 + Math.floor(hasard() * 8);
  for (let m = 0; m < mesures; m++) {
    const derniere = m === mesures - 1 && mesures > 1;
    const repris = hasard() < 0.35 + 0.65 * soin;
    const r = derniere && soin > 0.5 ? [...rythme.filter((t) => t < temps / 2), temps / 2] : repris ? rythme : choix(rythmes);
    r.forEach((t, k) => {
      const temp = m * temps + t;
      const duAccord = notesDe(accordEn(temp));
      const saut = repris ? chemin[k % chemin.length] : choix([-7, -5, -4, -2, 2, 4, 5, 7]);
      const appui = t % 1 < EPS;
      let midi = proche(ici + saut, appui || k === r.length - 1 ? duAccord : [...new Set([...duAccord, ...sures])]);
      if (hasard() > 0.1 + 0.9 * soin) midi = Math.min(haut, Math.max(bas, ici + choix([-11, -8, -6, -3, -1, 1, 3, 6, 8, 11])));
      if (midi === null) midi = ici;
      ici = midi;
      const flotte = (hasard() - 0.5) * 0.5 * (1 - soin);
      notes.push({ t: Math.max(0, (swing ? swinguer(temp) : temp) + flotte), midi });
    });
  }
  notes.sort((a, b) => a.t - b.t);
  return notes.map((n, i) => ({ ...n, duree: Math.max(0.15, Math.min(2, (notes[i + 1]?.t ?? mesures * temps) - n.t) - 0.08) }));
}

/**
 * Une impro pour l'adversaire, dont la note est la plus proche possible de cible (0 à 100, utile de 30 à 90).
 * Mêmes options que juger. Rend { notes, jugement }, avec notes : [{ t, midi, duree }].
 */
export function inventerImpro(options, { cible = 70, hasard = Math.random, essais = 40 } = {}) {
  const liste = options.liste ?? segments(options.grille);
  const o = { debut: 0, ...options, liste };
  let mieux = null;
  let soin = borner(cible / 85);
  for (let i = 0; i < essais; i++) {
    const notes = essayer(o, soin, hasard);
    const jugement = juger(notes, o);
    const ecart = Math.abs(jugement.note - cible);
    if (!mieux || ecart < mieux.ecart) mieux = { notes, jugement, ecart };
    if (ecart <= 2) break;
    soin = borner(soin + (cible - jugement.note) / 250 + (hasard() - 0.5) * 0.1);
  }
  return { notes: mieux.notes, jugement: mieux.jugement };
}

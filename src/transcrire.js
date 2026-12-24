// Un air chanté devient des notes. Rien d'autre n'est gardé : pas de son, seulement des hauteurs et des temps.

import { centile, entendue, seuilDe } from './voix.js';
import { proposerPas } from './lecon-maison.js';

const TROU = 60; // ms : un silence plus long sépare deux notes
const COURTE = 110; // ms : plus bref, c'est un glissé ou une consonne
const CREUX = 9; // dB : une baisse nette au milieu d'une hauteur (« la la »). Une voix d'enfant qui tient une note faiblit déjà de 6 à 8 dB.
// Un « l » chanté sans couper la voix creuse moins, mais il remonte vite et brouille un instant la hauteur et la netteté du son.
// Une note tenue qui faiblit ne fait pas les deux à la fois. Réglé sur de vrais essais.
const LEGER = { creux: 3.5, montee: 5, remous: 0.35, clarte: 0.965 };
const CHANGER = 7; // coût d'une nouvelle note : une glissade d'environ 100 ms coûte moins cher, une vraie note plus

const milieu = (liste) => centile(liste, 0.5);

/** Écart commun à toute la voix, de -0,5 à 0,5 demi-ton : on chante rarement au diapason. */
function accordage(hauteurs) {
  let x = 0;
  let y = 0;
  for (const h of hauteurs) { x += Math.cos(h * 2 * Math.PI); y += Math.sin(h * 2 * Math.PI); }
  return Math.atan2(y, x) / (2 * Math.PI);
}

/**
 * Suite de demi-tons la plus vraisemblable (Viterbi). Suivre la voix de près coûte peu, changer de note coûte CHANGER :
 * l'attaque par en dessous, le vibrato et les glissades restent donc dans la note au lieu d'en créer une autre.
 */
function suivreHauteurs(hauteurs) {
  const bas = Math.floor(Math.min(...hauteurs));
  const n = Math.ceil(Math.max(...hauteurs)) - bas + 1;
  let couts = new Float64Array(n);
  const venu = [];
  for (const h of hauteurs) {
    let m = 0;
    for (let k = 1; k < n; k++) if (couts[k] < couts[m]) m = k;
    const suite = new Float64Array(n);
    const de = new Int16Array(n);
    for (let k = 0; k < n; k++) {
      const change = couts[m] + CHANGER < couts[k];
      de[k] = change ? m : k;
      suite[k] = (change ? couts[m] + CHANGER : couts[k]) + Math.min(2, Math.max(0, Math.abs(h - bas - k) - 0.2));
    }
    venu.push(de);
    couts = suite;
  }
  let k = couts.indexOf(Math.min(...couts));
  const r = new Array(hauteurs.length);
  for (let i = hauteurs.length - 1; i >= 0; i--) { r[i] = bas + k; k = venu[i][k]; }
  return r;
}

/** Endroits où la voix faiblit puis reprend sans changer de hauteur : la reprise commence une nouvelle note. */
function reprises(trames, pas) {
  const niveaux = trames.map((f) => f.niveau);
  const large = Math.round(160 / pas);
  const r = [];
  for (let i = 2; i < niveaux.length - 2; i++) {
    if (niveaux[i] > niveaux[i - 1] || niveaux[i] >= niveaux[i + 1]) continue;
    const avant = Math.max(...niveaux.slice(Math.max(0, i - large), i));
    const apres = Math.max(...niveaux.slice(i + 1, i + 1 + large));
    const creux = Math.min(avant, apres) - niveaux[i];
    if (creux < CREUX && !(creux >= LEGER.creux && consonneChantee(trames, i, pas))) continue;
    if (r.length && (i - r.at(-1)) * pas < COURTE) { if (niveaux[i] < niveaux[r.at(-1)]) r[r.length - 1] = i; } else r.push(i);
  }
  return r;
}

/** Autour de ce petit creux, la voix remonte-t-elle d'un coup, avec une hauteur et une netteté troublées, comme sur « la la » ? */
function consonneChantee(trames, i, pas) {
  const n = (ms) => Math.round(ms / pas);
  let montee = 0;
  for (let k = i; k < Math.min(trames.length - 3, i + n(90)); k++) montee = Math.max(montee, trames[k + n(50)]?.niveau - trames[k].niveau || 0);
  if (montee < LEGER.montee) return false;
  const autour = trames.slice(Math.max(0, i - n(70)), i + n(90));
  if (Math.min(...autour.map((f) => f.clarte)) > LEGER.clarte) return false;
  const apres = trames.slice(i + n(90), i + n(230)).map((f) => f.brut);
  return apres.length > 0 && Math.max(...autour.map((f) => Math.abs(f.brut - milieu(apres)))) >= LEGER.remous;
}

/** Hauteur une fois la note installée : l'attaque et la toute fin glissent souvent. */
const tenue = ({ trames }) => milieu(trames.slice(Math.floor(trames.length * 0.35), Math.max(1, Math.ceil(trames.length * 0.9))).map((f) => f.h));

/** Trames { t, midi, clarte, niveau } → notes { debut, duree, midi } en ms. */
export function notesDeVoix(trames, { seuil = seuilDe(trames) } = {}) {
  const x = trames.map((f) => ({ t: f.t, niveau: f.niveau, clarte: f.clarte, h: entendue(f, seuil) ? f.midi : null }));
  // La médiane sur cinq mesures efface les sauts d'octave d'un instant.
  const lisse = x.map((f, i) => (f.h === null ? null : milieu(x.slice(Math.max(0, i - 2), i + 3).map((v) => v.h).filter((h) => h !== null))));
  const stables = lisse.filter((h, i) => h !== null && i && lisse[i - 1] !== null && Math.abs(h - lisse[i - 1]) < 0.15);
  if (stables.length < 5) return [];
  const accord = accordage(stables);
  const pas = (x.at(-1).t - x[0].t) / (x.length - 1);

  // 1. Souffles : la voix sans interruption.
  const souffles = [];
  x.forEach((f, i) => {
    if (lisse[i] === null) return;
    const s = souffles.at(-1);
    const trame = { t: f.t, niveau: f.niveau, clarte: f.clarte, brut: f.h ?? lisse[i], h: lisse[i] - accord };
    if (s && f.t - s.at(-1).t <= TROU) s.push(trame); else souffles.push([trame]);
  });

  // 2. Dans chaque souffle, une note par hauteur, coupée où la voix reprend.
  const notes = [];
  for (const s of souffles) {
    const hauteurs = suivreHauteurs(s.map((f) => f.h));
    const coupes = new Set(reprises(s, pas));
    const segments = [];
    s.forEach((f, i) => {
      if (!i || hauteurs[i] !== hauteurs[i - 1] || coupes.has(i)) segments.push({ reprise: coupes.has(i), trames: [] });
      segments.at(-1).trames.push(f);
    });
    // Un bout trop court appartient à la note qui suit (attaque), sinon à la précédente (chute).
    const duree = (g) => g.trames.at(-1).t - g.trames[0].t + pas;
    const force = (g) => Math.max(...g.trames.map((f) => f.niveau));
    for (let i = 0; i < segments.length; i++) {
      // Une consonne qui sonne (l, m, n) est bien plus faible que la voyelle, et garde la hauteur d'avant.
      const consonne = segments[i + 1] && !segments[i + 1].reprise && duree(segments[i]) < 2 * COURTE && force(segments[i]) < force(segments[i + 1]) - 6;
      if (duree(segments[i]) >= COURTE && !consonne) continue;
      if (segments[i + 1]) { segments[i + 1].trames.unshift(...segments[i].trames); segments[i + 1].reprise ||= segments[i].reprise; }
      else if (segments[i - 1]) segments[i - 1].trames.push(...segments[i].trames);
      else continue;
      segments.splice(i--, 1);
    }
    // Un glissé lent dans la même note n'en fait pas deux : il faut un vrai pas de hauteur, ou une reprise.
    for (let i = 1; i < segments.length; i++) {
      if (segments[i].reprise || Math.abs(tenue(segments[i]) - tenue(segments[i - 1])) >= 0.7) continue;
      segments[i - 1].trames.push(...segments[i].trames);
      segments.splice(i--, 1);
    }
    for (const g of segments) {
      if (duree(g) < COURTE) continue;
      // La note commence quand la voix prend sa force, pas sur la consonne.
      const fort = force(g);
      const debut = g.trames.find((f) => f.niveau > fort - 10).t;
      notes.push({ debut, duree: g.trames.at(-1).t + pas - debut, midi: tenue(g) });
    }
  }
  return surLaGamme(notes);
}

const MAJEURE = [0, 2, 4, 5, 7, 9, 11];
const HORS_GAMME = 0.3; // une note étrangère à la gamme doit être chantée nettement pour être crue

/** Hauteurs chantées (avec des fractions) → demi-tons, d'après la gamme et l'accord qui expliquent le mieux l'air entier. */
function surLaGamme(notes) {
  let choix = null;
  for (let ton = 0; ton < 12; ton++) {
    for (let accord = -0.5; accord < 0.5; accord += 0.05) {
      let cout = 0.3 * Math.abs(accord) * Math.sqrt(notes.length);
      const midis = notes.map((n) => {
        const h = n.midi - accord;
        let mieux = null;
        for (const m of [Math.floor(h), Math.ceil(h)]) {
          const c = Math.abs(h - m) + (MAJEURE.includes((((m - ton) % 12) + 12) % 12) ? 0 : HORS_GAMME);
          if (!mieux || c < mieux.c) mieux = { m, c };
        }
        cout += mieux.c * Math.min(1, n.duree / 300);
        return mieux.m;
      });
      if (!choix || cout < choix.cout - 1e-9) choix = { cout, midis };
    }
  }
  return notes.map((n, i) => ({ ...n, midi: choix.midis[i] }));
}

const HABITUEL = 150; // ms : retard ordinaire de la voix et du micro sur le compte

/**
 * Suit une vitesse qui s'éloigne du compte ou qui change en route (Viterbi). Pour chaque note, l'état est la vitesse et la
 * place, sur le temps ou entre deux temps. L'écart entre deux départs doit être un nombre entier de croches, et les notes
 * longues tombent plutôt sur le temps. Changer de vitesse coûte, peu si c'est peu.
 * croches : écarts entre les départs ; longues : notes tenues ; depart : la première note est-elle entre deux temps ?
 * Rend les écarts en croches entières et la vitesse de chaque note, en part de la vitesse choisie.
 */
function suivreVitesse(croches, longues, depart) {
  const vitesses = Array.from({ length: 27 }, (_, i) => 0.72 * 1.025 ** i); // de 0,72 à 1,37
  const n = vitesses.length;
  const place = (contretemps, i) => (contretemps && longues[i] ? 0.6 : 0);
  let couts = Array.from({ length: 2 * n }, (_, e) => 3 * Math.log(vitesses[e % n]) ** 2 + (Math.floor(e / n) === depart ? 0 : 0.5) + place(e >= n, 0));
  const venu = croches.map((ecart, i) => {
    const etats = couts.map((_, e) => {
      const v = vitesses[e % n];
      let mieux = { cout: Infinity };
      const proche = Math.round(ecart * v);
      for (const k of [proche - 1, proche, proche + 1]) {
        if (k < 1) continue;
        const juste = Math.min(4, ((ecart * v - k) / (0.16 * Math.sqrt(k))) ** 2 / 2) + 0.02 * k + 0.05 * Math.log(v) ** 2 + place(e >= n, i + 1);
        const avant = ((e >= n ? 1 : 0) + k) % 2 ? n : 0; // place de la note d'avant
        for (let c = 0; c < n; c++) {
          const cout = couts[avant + c] + Math.min(2.5, 0.35 * Math.abs(e % n - c)) + juste;
          if (cout < mieux.cout) mieux = { cout, de: avant + c, k };
        }
      }
      return mieux;
    });
    couts = etats.map((x) => x.cout);
    return etats;
  });
  let e = couts.indexOf(Math.min(...couts));
  const pas = [];
  const allures = [vitesses[e % n]];
  for (let i = venu.length - 1; i >= 0; i--) { pas.unshift(venu[i][e].k); e = venu[i][e].de; allures.unshift(vitesses[e % n]); }
  return { pas, allures, contretemps: e >= n };
}

const HORS_COMPTE = 0.04; // écart moyen à la grille, en croches au carré : au-delà, la personne n'a peut-être pas suivi le compte

/**
 * Met les notes (ms) sur la grille du rythme. Cherche le petit retard et la petite différence de vitesse de la personne.
 * bpm : la vitesse vraiment chantée, si elle s'éloigne de celle du compte.
 * fixe : on chante par-dessus d'autres voix, la vitesse est donc la leur.
 */
export function mettreEnRythme(notes, bpm, pas = null, retard = HABITUEL, { fixe = false } = {}) {
  if (!notes.length) return { notes: [], pas: pas ?? 1, bpm };
  const ms = 60000 / bpm;
  const erreur = (f, o) => {
    let e = 0;
    for (const n of notes) { const b = (n.debut / ms) * f + o; e += (b * 2 - Math.round(b * 2)) ** 2 + 0.25 * (b - Math.round(b)) ** 2; }
    return e / notes.length;
  };
  let choix = null;
  for (let f = fixe ? 1 : 0.88; f <= (fixe ? 1 : 1.1201); f += 0.01) {
    for (let o = -0.5; o < 0.5; o += 0.05) {
      const e = erreur(f, o) + 0.15 * Math.abs(f - 1) + 0.15 * (o + retard / ms) ** 2;
      if (!choix || e < choix.e) choix = { e, f, o };
    }
  }
  let temps = notes.map((n) => ({ midi: n.midi, debut: (n.debut / ms) * choix.f + choix.o, duree: (n.duree / ms) * choix.f }));
  let vitesse = bpm;
  const flou = notes.reduce((s, n) => { const b = ((n.debut / ms) * choix.f + choix.o) * 2; return s + (b - Math.round(b)) ** 2; }, 0) / notes.length;
  if (!fixe && notes.length >= 8 && flou > HORS_COMPTE) {
    const place = ((notes[0].debut - retard) / ms) * 2; // sur le compte, en croches
    const croches = notes.slice(1).map((n, i) => ((n.debut - notes[i].debut) / ms) * 2);
    const { pas: k, allures, contretemps } = suivreVitesse(croches, notes.map((n) => n.duree / ms > 1.3), Math.abs(Math.round(place)) % 2);
    // Un rythme hésitant n'est pas une autre vitesse : on ne la suit que si elle explique nettement mieux les départs.
    const reste = croches.reduce((somme, c, i) => somme + (c * allures[i + 1] - k[i]) ** 2, 0) / croches.length;
    if (reste < 0.8 * flou) {
      let debut = Math.max(0, 2 * Math.round((place - contretemps) / 2) + contretemps) / 2;
      temps = notes.map((n, i) => { if (i) debut += k[i - 1] / 2; return { midi: n.midi, debut, duree: (n.duree / ms) * allures[i] }; });
      vitesse = Math.round(bpm * milieu(allures));
    }
  }
  const p = pas ?? Math.max(0.5, proposerPas(temps));
  const posees = [];
  for (const n of temps) {
    let debut = Math.max(0, Math.round(n.debut / p) * p);
    const avant = posees.at(-1);
    if (avant && debut <= avant.debut) debut = avant.debut + p;
    posees.push({ midi: n.midi, debut, duree: Math.max(p, Math.round(n.duree / p) * p) });
  }
  posees.forEach((n, i) => {
    const place = (posees[i + 1]?.debut ?? Infinity) - n.debut;
    // La respiration entre deux notes ne s'écrit pas ; un vrai silence, oui.
    if (n.duree > place || place - n.duree < 1) n.duree = Number.isFinite(place) ? place : n.duree;
  });
  return { notes: posees, pas: p, bpm: vitesse };
}

/** Change le ton pour rester sur les touches blanches le plus possible, si possible autour de do, près du do du milieu. */
export function rendreFacile(notes) {
  if (!notes.length) return notes;
  const noires = (d) => notes.filter((n) => [1, 3, 6, 8, 10].includes((((n.midi + d) % 12) + 12) % 12)).length;
  // À égalité, l'air qui finit ou commence sur do est le plus simple à lire.
  const cout = (d) => noires(d) * 10 + ((notes.at(-1).midi + d) % 12 ? 2 : 0) + ((notes[0].midi + d) % 12 ? 1 : 0);
  let choix = 0;
  for (const d of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) if (cout(d) < cout(choix)) choix = d;
  const centre = milieu(notes.map((n) => n.midi + choix));
  const octave = 12 * Math.round((66 - centre) / 12);
  return notes.map((n) => ({ ...n, midi: n.midi + choix + octave }));
}

/** Rapproche une voix ajoutée des autres, par octaves entières : une voix grave se chante naturellement sous ce qu'elle entend. */
export function placerOctave(notes, autres) {
  const ecart = milieu(autres.map((n) => n.midi)) - milieu(notes.map((n) => n.midi));
  return notes.map((n) => ({ ...n, midi: n.midi + 12 * Math.round(ecart / 12) }));
}

/* ---------- Corrections à la main : chacune renvoie une nouvelle liste ---------- */

const copier = (notes) => notes.map((n) => ({ ...n }));
/** Plus long ou plus court : la suite de l'air se décale avec la note. */
export function allonger(notes, i, de) {
  const r = copier(notes);
  if (r[i].duree + de < 0.25) return r;
  r[i].duree += de;
  for (let k = i + 1; k < r.length; k++) r[k].debut += de;
  return r;
}
export function monter(notes, i, de) {
  const r = copier(notes);
  r[i].midi = Math.min(84, Math.max(41, r[i].midi + de));
  return r;
}
/** La note effacée laisse sa place à la précédente. */
export function effacer(notes, i) {
  const r = copier(notes);
  const [n] = r.splice(i, 1);
  if (r[i - 1]) r[i - 1].duree = n.debut + n.duree - r[i - 1].debut;
  return r;
}
/** Silence juste avant la note i, en temps. */
export const silenceAvant = (notes, i) => notes[i].debut - (i ? notes[i - 1].debut + notes[i - 1].duree : 0);
/** Ajoute (de > 0) ou enlève (de < 0) du silence avant la note i : elle et la suite se décalent, dans cette voix seulement. */
export function changerSilence(notes, i, de) {
  const decalage = Math.max(de, -Math.max(0, silenceAvant(notes, i)));
  return copier(notes).map((n, k) => (k < i ? n : { ...n, debut: n.debut + decalage }));
}
export function couperEnDeux(notes, i) {
  const r = copier(notes);
  const n = r[i];
  if (n.duree < 0.5) return r;
  n.duree /= 2;
  r.splice(i + 1, 0, { ...n, debut: n.debut + n.duree });
  return r;
}

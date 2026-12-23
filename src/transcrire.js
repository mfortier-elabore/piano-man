// Un air chanté devient des notes. Rien d'autre n'est gardé : pas de son, seulement des hauteurs et des temps.

import { centile, entendue } from './voix.js';
import { proposerPas } from './lecon-maison.js';

const TROU = 70; // ms : un silence plus long sépare deux notes
const TENUE = 80; // ms : la voix doit rester sur la nouvelle hauteur pour qu'on change de note
const COURTE = 120; // ms : plus bref, c'est un glissé ou une consonne
const CREUX = 9; // dB : une baisse nette au milieu d'une hauteur (« la la »)

const milieu = (liste) => centile(liste, 0.5);

/** Écart commun à toute la voix, de -0,5 à 0,5 demi-ton : on chante rarement au diapason. */
function accordage(hauteurs) {
  let x = 0;
  let y = 0;
  for (const h of hauteurs) { x += Math.cos(h * 2 * Math.PI); y += Math.sin(h * 2 * Math.PI); }
  return Math.atan2(y, x) / (2 * Math.PI);
}

/** Trames { t, midi, clarte, niveau } → notes { debut, duree, midi } en ms. */
export function notesDeVoix(trames, { seuil = -60 } = {}) {
  const x = trames.map((f) => ({ t: f.t, niveau: f.niveau, h: entendue(f, seuil) ? f.midi : null }));
  // La médiane sur cinq mesures efface les sauts d'octave d'un instant.
  const lisse = x.map((f, i) => {
    if (f.h === null) return null;
    return milieu(x.slice(Math.max(0, i - 2), i + 3).map((v) => v.h).filter((h) => h !== null));
  });
  const stables = lisse.filter((h, i) => h !== null && i && lisse[i - 1] !== null && Math.abs(h - lisse[i - 1]) < 0.15);
  if (stables.length < 5) return [];
  const accord = accordage(stables);

  const segments = [];
  let courant = null;
  let essai = null; // nouvelle hauteur, pas encore confirmée
  let creux = false;
  const ouvrir = (t, vals) => { courant = { debut: t, fin: t, vals, fort: -Infinity }; segments.push(courant); essai = null; creux = false; };
  x.forEach((f, i) => {
    const h = lisse[i] === null ? null : lisse[i] - accord;
    if (h === null) { if (courant && f.t - courant.fin > TROU) courant = null; return; }
    if (!courant) { ouvrir(f.t, [h]); courant.fort = f.niveau; return; }
    // Même hauteur, mais la voix a faibli puis repris : deux notes.
    if (f.niveau < courant.fort - CREUX) creux = true;
    else if (creux && f.niveau > courant.fort - CREUX / 2) { ouvrir(f.t, [h]); courant.fort = f.niveau; return; }
    courant.fort = Math.max(f.niveau, courant.fort - 0.1);
    const ici = Math.round(milieu(courant.vals.slice(-15)));
    if (Math.abs(h - ici) > 0.65) {
      if (essai && Math.abs(h - milieu(essai.vals)) < 0.8) essai.vals.push(h); else essai = { t: f.t, vals: [h] };
      if (f.t - essai.t >= TENUE) { const e = essai; ouvrir(e.t, e.vals); courant.fort = f.niveau; }
    } else { essai = null; courant.vals.push(h); }
    courant.fin = f.t;
  });

  const notes = [];
  for (const s of segments) {
    const bord = Math.floor(s.vals.length / 5);
    const midi = Math.round(milieu(s.vals.slice(bord, s.vals.length - bord)));
    const avant = notes.at(-1);
    if (s.fin - s.debut < COURTE) continue;
    if (avant) avant.fin = Math.min(avant.fin, s.debut);
    notes.push({ debut: s.debut, fin: s.fin, midi });
  }
  return notes.map((n) => ({ debut: n.debut, duree: n.fin - n.debut, midi: n.midi }));
}

/** Met les notes (ms) sur la grille du rythme. Cherche le petit retard et la petite différence de vitesse de la personne. */
export function mettreEnRythme(notes, bpm, pas = null) {
  if (!notes.length) return { notes: [], pas: pas ?? 1 };
  const ms = 60000 / bpm;
  const poser = (f, o) => notes.map((n) => ({ midi: n.midi, debut: (n.debut / ms) * f + o, duree: (n.duree / ms) * f }));
  let choix = null;
  for (let f = 0.88; f <= 1.1201; f += 0.01) {
    for (let o = -0.5; o < 0.5; o += 0.05) {
      let e = 0;
      for (const n of notes) { const b = (n.debut / ms) * f + o; e += (b * 2 - Math.round(b * 2)) ** 2 + 0.25 * (b - Math.round(b)) ** 2; }
      e = e / notes.length + 0.15 * Math.abs(f - 1) + 0.004 * Math.abs(o);
      if (!choix || e < choix.e) choix = { e, f, o };
    }
  }
  const temps = poser(choix.f, choix.o);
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
  return { notes: posees, pas: p };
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
export function couperEnDeux(notes, i) {
  const r = copier(notes);
  const n = r[i];
  if (n.duree < 0.5) return r;
  n.duree /= 2;
  r.splice(i + 1, 0, { ...n, debut: n.debut + n.duree });
  return r;
}

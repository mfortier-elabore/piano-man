// Clavier éclairé au bas de l'écran, partagé par l'improvisation et le combat d'improvisation.

import { estNoire, nomNote } from './musique.js';

const MILIEU = 60;

/** forme : hauteur divisée par largeur, à l'écran. noms : réglage du profil. sures : notes à marquer d'un point, si pointer(midi). */
export function dessinTouches({ bas, haut, forme, noms, sures = [], pointer = () => true, frontiere = false }) {
  const l = 40;
  let total = 0;
  for (let m = bas; m <= haut; m++) total += estNoire(m) ? 0 : 1;
  const h = total * l * forme;
  let x = 0;
  let blanches = '';
  let noires = '';
  let milieu = 0;
  for (let m = bas; m <= haut; m++) {
    const noire = estNoire(m);
    if (m === MILIEU) milieu = x;
    const [gauche, largeur, creux] = noire ? [x - 12, 24, h * 0.6] : [x + 1, l - 2, h];
    const centre = gauche + largeur / 2;
    const nom = noms === 'aucun' || noire ? '' : `<text x="${centre}" y="${h - 9}" text-anchor="middle">${nomNote(m, 0, noms === 'deux' ? 'solfege' : noms)}</text>`;
    const touche = `<g data-m="${m}" class="${noire ? 'noire' : 'blanche'}"><rect x="${gauche}" y="-6" width="${largeur}" height="${creux + 6}" rx="5"/>
        ${sures.includes(m % 12) && pointer(m) ? `<circle cx="${centre}" cy="${noire ? creux - 13 : h * 0.73}" r="6.500"/>` : ''}${nom}</g>`;
    if (noire) noires += touche; else { blanches += touche; x += l; }
  }
  return `<svg viewBox="0 0 ${x} ${h}" role="img" aria-label="Clavier">${blanches}${noires}${frontiere ? `<path class="frontiere" d="M${milieu} -6V${h}"/>` : ''}</svg>`;
}

/** Sans piano (?essai) : on joue en touchant le clavier dessiné. note : comme l'événement du piano. trouver : la touche sous le doigt. */
export function jouerAuDoigt(zone, { son, note, signal, trouver = (e) => { const g = e.target.closest('[data-m]'); return g ? Number(g.dataset.m) : null; } }) {
  let tenue = null;
  const lacher = () => { if (tenue !== null) { son.jouer(false, tenue); note({ on: false, midi: tenue }); tenue = null; } };
  zone.addEventListener('pointerdown', (e) => {
    const midi = trouver(e);
    if (midi === null) return;
    son.reveiller();
    tenue = midi;
    son.jouer(true, tenue, 80);
    note({ on: true, midi: tenue, velocite: 80, quand: performance.now() });
  }, { signal });
  window.addEventListener('pointerup', lacher, { signal });
  window.addEventListener('pointercancel', lacher, { signal });
}

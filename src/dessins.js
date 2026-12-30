// Dessins vectoriels : clavier, posture, portée, câble et pictogrammes des boutons.

import { epeler, estNoire, nomNote } from './musique.js';
import { COULEURS } from './scene.js';

/** etats : Map midi → 'cible' | 'faite' | 'fausse'. fleche : { de, vers }. */
export function clavier({ bas = 48, haut = 72, etats = new Map(), noms = 'solfege', fleche = null } = {}) {
  const l = 40;
  const h = 170;
  let x = 0;
  const xs = new Map();
  let blanches = '';
  let noires = '';
  const teinte = { cible: COULEURS.D, faite: COULEURS.juste, fausse: '#b9c4bf' };
  for (let m = bas; m <= haut; m++) {
    const e = etats.get(m);
    const classe = e === 'cible' ? ' class="pouls"' : '';
    if (estNoire(m)) {
      xs.set(m, x);
      noires += `<rect x="${x - 12}" y="50" width="24" height="${h * 0.6}" rx="4" fill="#20292a"/>`;
      if (e) noires += `<rect${classe} x="${x - 12}" y="50" width="24" height="${h * 0.6}" rx="4" fill="${teinte[e]}"/>`;
    } else {
      xs.set(m, x + l / 2);
      blanches += `<rect x="${x + 1}" y="50" width="${l - 2}" height="${h}" rx="5" fill="${COULEURS.ivoire}"/>`;
      if (e) blanches += `<rect${classe} x="${x + 1}" y="50" width="${l - 2}" height="${h}" rx="5" fill="${teinte[e]}"/>`;
      if (e && noms !== 'aucun') blanches += `<text x="${x + l / 2}" y="${h + 36}" text-anchor="middle" class="nom">${nomNote(m, 0, noms === 'deux' ? 'solfege' : noms)}</text>`;
      x += l;
    }
  }
  let signe = '';
  if (fleche) {
    const borne = (m) => xs.get(m) ?? (m < bas ? 16 : x - 16);
    const a = borne(fleche.de);
    let b = borne(fleche.vers);
    if (Math.abs(b - a) < 34) b = a + Math.sign(fleche.vers - fleche.de) * 34;
    const s = Math.sign(b - a) || 1;
    signe = `<path d="M${a} 25H${b}M${b - s * 14} 12L${b} 25l${-s * 14} 13" fill="none" stroke="${COULEURS.ivoire}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`;
  } else {
    for (const [m, e] of etats) if (e === 'cible') signe += `<path class="saute" d="M${xs.get(m)} 4v34m-13-13l13 13 13-13" fill="none" stroke="${COULEURS.D}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return `<svg class="dessin" viewBox="0 0 ${x} ${h + 54}" role="img" aria-label="Clavier">
    <rect y="44" width="${x}" height="6" fill="${COULEURS.feutre}"/>${blanches}${noires}${signe}</svg>`;
}

/** Clavier complet de 88 touches : où regarder sur le vrai piano. */
export function apercu(bas, haut) {
  let i = 0;
  let blanches = '';
  let noires = '';
  for (let m = 21; m <= 108; m++) {
    const dedans = m >= bas && m <= haut;
    if (estNoire(m)) noires += `<rect x="${i * 10 - 3}" y="0" width="6" height="26" fill="#15302c"/>`;
    else { blanches += `<rect x="${i * 10}" y="0" width="9" height="44" fill="${dedans ? COULEURS.ivoire : '#49635d'}"/>`; i += 1; }
  }
  return `<svg class="apercu" viewBox="0 0 520 44" role="img" aria-label="Position sur le piano">${blanches}${noires}<circle cx="234.5" cy="36" r="4.5" fill="${COULEURS.feutre}"/></svg>`;
}

/**
 * Un joueur assis au piano, vu de côté. geste : la partie du corps à surveiller, en ambre.
 * Dessin simple, en attendant les images.
 */
export function posture(geste) {
  const trait = (d, cle, l = 20) => `<path d="${d}" fill="none" stroke="${COULEURS.encre}" stroke-width="${l + 8}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${cle === geste ? COULEURS.D : '#9dbab3'}" stroke-width="${l}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const fleche = (d) => `<path class="saute" d="${d}" fill="none" stroke="${COULEURS.D}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (geste === 'doigts') {
    // Une main de côté, ronde comme sur une balle, au bord des touches.
    return `<svg class="dessin" viewBox="0 0 460 300" role="img" aria-label="Main ronde, comme sur une balle">
      <rect x="20" y="236" width="300" height="44" rx="6" fill="${COULEURS.ivoire}"/><path d="M80 236v44M140 236v44M200 236v44M260 236v44" stroke="${COULEURS.encre}" stroke-width="3"/>
      <circle cx="176" cy="182" r="50" fill="${COULEURS.feutre}" stroke="${COULEURS.encre}" stroke-width="5"/>
      <path d="M440 128H300Q240 84 172 92Q106 104 100 220" fill="none" stroke="${COULEURS.encre}" stroke-width="54" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M440 128H300Q240 84 172 92Q106 104 100 220" fill="none" stroke="#ffcf8a" stroke-width="44" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M286 150Q250 168 236 218" fill="none" stroke="${COULEURS.encre}" stroke-width="42" stroke-linecap="round"/><path d="M290 144Q250 168 236 218" fill="none" stroke="#ffcf8a" stroke-width="32" stroke-linecap="round"/></svg>`;
  }
  return `<svg class="dessin" viewBox="0 0 460 360" role="img" aria-label="Joueur assis au piano">
    <path d="M300 172h140v176h-28V212H300z" fill="#20292a"/><rect x="286" y="164" width="104" height="16" rx="4" fill="${COULEURS.ivoire}"/>
    <path d="M78 262h112v18H78zM92 280v68M176 280v68" fill="#8a5a3a" stroke="#8a5a3a" stroke-width="12"/>
    ${trait('M140 248H244V334H276', 'pieds', 24)}${trait('M140 240V118', 'dos', 34)}
    <circle cx="146" cy="58" r="36" fill="${COULEURS.ivoire}" stroke="${COULEURS.encre}" stroke-width="5"/>
    ${trait('M144 122L170 164L296 156', 'coudes', 16)}
    ${geste === 'epaules' ? `<circle cx="142" cy="120" r="24" fill="${COULEURS.D}" stroke="${COULEURS.encre}" stroke-width="5"/>${fleche('M92 84v60m-16-16l16 16 16-16')}` : ''}
    ${geste === 'dos' ? fleche('M84 236V112m-16 16l16-16 16 16') : ''}
    ${geste === 'coudes' ? `<path d="M176 166H430" stroke="${COULEURS.D}" stroke-width="5" stroke-dasharray="4 14" stroke-linecap="round"/>` : ''}</svg>`;
}

/** Notes sur la portée, reliées aux touches du clavier. */
export function portee({ notes, noms }) {
  const sp = 15;
  const pas = 74;
  const y = (m) => 100 - ((epeler(m).position - 30) * sp) / 2;
  const L = 110 + notes.length * pas;
  const lignes = [0, 1, 2, 3, 4].map((i) => `<path d="M0 ${100 - i * sp}H${L}" stroke="#7b8c86" stroke-width="2"/>`).join('');
  const tetes = notes.map((m, i) => {
    const x = 96 + i * pas;
    const sup = epeler(m).position === 28 ? `<path d="M${x - 8} ${y(m)}h34" stroke="#7b8c86" stroke-width="2.5"/>` : '';
    return `${sup}<text x="${x}" y="${y(m)}" class="bravura" font-size="${sp * 4}">\u{E0A4}</text>
      <path d="M${x + sp * 1.1} ${y(m) - 2}v-${sp * 3.4}" stroke="${COULEURS.encre}" stroke-width="2.4"/>
      <text x="${x + 9}" y="156" text-anchor="middle" class="nom">${nomNote(m, 0, noms === 'lettres' ? 'lettres' : 'solfege')}</text>`;
  }).join('');
  return `<svg class="dessin papier" viewBox="-10 0 ${L + 20} 172" role="img" aria-label="Notes sur la portée">
    ${lignes}<text x="6" y="${100 - sp}" class="bravura" font-size="${sp * 4}">\u{E050}</text>${tetes}</svg>`;
}

export const cable = `<svg class="dessin" viewBox="0 0 420 200" role="img" aria-label="Piano relié à la tablette par un câble">
  <rect x="8" y="70" width="190" height="86" rx="10" fill="#20292a"/><rect x="20" y="104" width="166" height="44" rx="3" fill="#fdf8ea"/>
  ${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${43.7 + i * 23.7} 104v44" stroke="#20292a" stroke-width="2"/><rect x="${36 + i * 23.7}" y="104" width="14" height="26" fill="#20292a"/>`).join('')}
  <path class="courant" d="M198 90C250 20 260 180 306 108" fill="none" stroke="#ffb938" stroke-width="9" stroke-linecap="round"/>
  <rect x="306" y="48" width="106" height="124" rx="12" fill="#20292a"/><rect x="316" y="60" width="86" height="100" rx="4" fill="#5cc4f2"/>
  <path d="M348 132V92l28-7v38" fill="none" stroke="#15302c" stroke-width="6"/><ellipse cx="341" cy="133" rx="9" ry="7" fill="#15302c"/><ellipse cx="369" cy="125" rx="9" ry="7" fill="#15302c"/></svg>`;

const trace = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
export const ICONES = {
  retour: trace('<path d="M15 5l-7 7 7 7"/>'),
  oreille: trace('<path d="M7 10a5.5 5.5 0 0 1 11 0c0 3-2 4-3 5.5S14 20 11.500 20 8.500 18 8.500 17M10 10a2.500 2.500 0 0 1 5 0c0 1.500-2 2-2 3.500"/>'),
  main: trace('<path d="M8 12V5.500a1.500 1.500 0 0 1 3 0V11m0-1V4a1.500 1.500 0 0 1 3 0v7m0-5a1.500 1.500 0 0 1 3 0v8c0 4-2 6.500-5.500 6.500S7 19 4.500 14.500c-.8-1.500 1-2.500 2-1.300L8 15"/>'),
  metronome: trace('<path d="M9 3h6l4 18H5zM12 16l5-10M7 16h10"/>'),
  jouer: trace('<path d="M8 5l11 7-11 7z" fill="currentColor"/>'),
  pause: trace('<path d="M8 5v14M16 5v14" stroke-width="4"/>'),
  reprendre: trace('<path d="M5 12a7 7 0 1 0 2.500-5.300M5 4v4.500h4.500"/>'),
  stop: trace('<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>'),
  reculer: trace('<path d="M11 6l-7 6 7 6zM20 6l-7 6 7 6z" fill="currentColor"/>'),
  avancer: trace('<path d="M13 6l7 6-7 6zM4 6l7 6-7 6z" fill="currentColor"/>'),
  drapeau: trace('<path d="M6 21V4m0 1c4-3 7 2 12-1v9c-5 3-8-2-12 1" fill="none"/>'),
  haut: trace('<path d="M4 10v4h4l5 4V6L8 10zM16.500 9a4 4 0 0 1 0 6m2.500-8.500a8 8 0 0 1 0 11"/>'),
  muet: trace('<path d="M4 10v4h4l5 4V6L8 10zM17 10l4 4m0-4l-4 4"/>'),
  micro: trace('<rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21M8.500 21h7"/>'),
  baguette: trace('<path d="M4 20L15 9M13 7l4 4M18 3v4m2-2h-4M7 5v3m1.500-1.500h-3M19 14v3m1.500-1.500h-3"/>'),
  boucle: trace('<path d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4"/>'),
  outils: trace('<path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  reglages: trace('<circle cx="12" cy="12" r="3.200"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.600 5.600l2.100 2.100m8.600 8.600l2.100 2.100M5.600 18.400l2.100-2.100m8.600-8.600l2.100-2.100"/>'),
  envoyer: trace('<path d="M3 6h18v12H3zM3 7l9 7 9-7"/>'),
  corbeille: trace('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>'),
  coeur: trace('<path d="M12 20.5S3 15 3 8.8A4.8 4.8 0 0 1 12 6.5a4.8 4.8 0 0 1 9 2.3C21 15 12 20.5 12 20.5z"/>'),
  plus: trace('<path d="M12 5v14M5 12h14"/>'),
  cadenas: trace('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  portee: trace('<path d="M3 6h18M3 10h18M3 14h18M3 18h18" stroke-width="1.300"/><ellipse cx="9" cy="15.500" rx="2.600" ry="2" fill="currentColor"/><path d="M11.500 15V5"/>'),
  chute: trace('<rect x="4" y="3" width="4" height="8" rx="1.500" fill="currentColor"/><rect x="10" y="8" width="4" height="6" rx="1.500" fill="currentColor"/><rect x="16" y="4" width="4" height="9" rx="1.500" fill="currentColor"/><path d="M3 20h18"/>'),
  piano: trace('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M9 6v7m6-7v7M9 13v5m6-5v5"/>'),
  accords: trace('<circle cx="7" cy="17" r="2.500" fill="currentColor"/><circle cx="17" cy="15" r="2.500" fill="currentColor"/><path d="M9.500 17V6l10-2v11"/>'),
};
export const etoile = (pleine) => `<svg class="etoile${pleine ? ' pleine' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.500l2.900 6.100 6.600.900-4.800 4.700 1.200 6.700L12 17.700 6.100 20.900l1.200-6.700L2.500 9.500l6.600-.900z"/></svg>`;
export const etoiles = (n) => `<span class="etoiles" role="img" aria-label="${n} étoile${n > 1 ? 's' : ''} sur 3">${[1, 2, 3].map((i) => etoile(i <= n)).join('')}</span>`;

/** Le monstre endormi. L'état (dort, oeil, reveille) est donné par data-etat sur l'élément qui le contient. */
export const monstreEndormi = `<svg class="monstre-dort" viewBox="0 0 300 130" role="img" aria-label="Un gros monstre couché">
  <g class="reve"><circle cx="196" cy="52" r="4"/><circle cx="208" cy="40" r="6"/><ellipse cx="252" cy="28" rx="42" ry="24"/><text x="252" y="38" text-anchor="middle">⭐🌙⭐</text></g>
  <g class="corps"><path d="M40 122c-14-52 22-90 78-90s92 38 78 90z" fill="#9d7be0"/><path d="M62 48L50 22l28 14zM174 48l12-26-28 14z" fill="#7a57c4"/>
    <path d="M78 122c0-26 18-40 40-40s40 14 40 40z" fill="#c3a6f5"/><ellipse cx="52" cy="120" rx="20" ry="9" fill="#7a57c4"/><ellipse cx="184" cy="120" rx="20" ry="9" fill="#7a57c4"/>
    <g class="fermes" fill="none" stroke="#15302c" stroke-width="5" stroke-linecap="round"><path class="gauche" d="M82 66q10 9 20 0"/><path class="droit" d="M134 66q10 9 20 0"/></g>
    <g class="ouvert gauche"><circle cx="92" cy="64" r="12" fill="#fff"/><circle cx="92" cy="66" r="5" fill="#15302c"/></g>
    <g class="ouvert droit"><circle cx="144" cy="64" r="12" fill="#fff"/><circle cx="144" cy="66" r="5" fill="#15302c"/></g>
    <path d="M106 88q12 8 24 0" fill="none" stroke="#15302c" stroke-width="5" stroke-linecap="round"/></g>
  <g class="ronfle" fill="#fdf8ea" font-weight="800"><text x="166" y="34" font-size="20">z</text><text x="180" y="20" font-size="26">z</text></g></svg>`;

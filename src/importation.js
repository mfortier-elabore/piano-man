// Fichiers MIDI et MusicXML apportés par la famille : lecture, doublons et préparation du morceau à partager.

import { assembler, lireMidi } from './fichier-midi.js';
import { lireMusicXML, ouvrirMxl } from './musicxml.js';
import { TAILLE_MAX, canonique, empreinte } from './synchro.js';

export const MAX_FICHIERS = 50;
// Android grise souvent un fichier dont il ne connaît pas le type : on accepte aussi « octet-stream ».
export const TYPES = '.mid,.midi,.kar,.musicxml,.xml,.mxl,audio/midi,audio/mid,audio/x-midi,audio/sp-midi,application/octet-stream';

/** Lit un fichier choisi. Lance une erreur en français s'il est inutilisable. */
export async function lireFichier(fichier) {
  if (fichier.size > 8e6) throw new Error('Ce fichier est trop gros');
  const tampon = await fichier.arrayBuffer();
  const [a, b] = new Uint8Array(tampon, 0, Math.min(2, tampon.byteLength));
  const lu = a === 0x4d && b === 0x54 ? lireMidi(tampon)
    : a === 0x50 && b === 0x4b ? lireMusicXML(await ouvrirMxl(tampon))
      : lireMusicXML(new TextDecoder().decode(tampon));
  return { lu, titre: (lu.titre || fichier.name.replace(/\.[^.]+$/, '').replaceAll('_', ' ')).trim().slice(0, 60) || 'Sans titre' };
}

/** Reconnaît le même fichier importé deux fois, même sous un autre titre ou avec d'autres mains. */
export const signature = (lu) => empreinte(JSON.stringify(lu.pistes.flatMap((p) => p.notes.map((n) => [n.midi, Math.round(n.debut * 100)]))));

const arrondi = (x) => Math.round(x * 1e5) / 1e5;

/**
 * Un MIDI joué par quelqu'un tombe un peu à côté du temps. Si presque tout est près des doubles croches ou des triolets,
 * on y replace ces notes : les accords redeviennent des accords. Une interprétation libre reste telle quelle.
 */
export function caler(notes) {
  const cible = (t) => [4, 3].map((q) => Math.round(t * q) / q).find((x) => Math.abs(x - t) < 0.06) ?? null;
  if (notes.filter((n) => cible(n.debut) !== null).length < notes.length * 0.9) return notes;
  return notes.map((n) => {
    const debut = cible(n.debut) ?? n.debut;
    return { ...n, debut, duree: Math.max(0.05, n.duree + n.debut - debut) };
  });
}

/** Sépare les deux mains d'une piste unique : la frontière suit la musique et évite les écarts impossibles. */
export function separerMains(notes) {
  if (Math.min(...notes.map((n) => n.midi)) >= 55) return { D: notes, G: [] };
  const groupes = [];
  for (const n of [...notes].sort((a, b) => a.debut - b.debut)) {
    const g = groupes.at(-1);
    if (g && n.debut - g[0].debut < 0.02) g.push(n); else groupes.push([n]);
  }
  const BAS = 45;
  const NB = 31; // frontière possible : de la 2 à mi bémol 5
  const etendue = (l) => (l.length ? Math.max(0, Math.max(...l) - Math.min(...l) - 12) * 4 + Math.max(0, l.length - 5) * 6 : 0);
  let cout = Array(NB).fill(0);
  const chemins = [];
  for (const g of groupes) {
    const touches = g.map((n) => n.midi);
    // Le meilleur départ pour chaque frontière : la déplacer coûte un peu.
    const depuis = cout.map((c, i) => i);
    const total = [...cout];
    for (let i = 1; i < NB; i++) if (total[i - 1] + 0.5 < total[i]) { total[i] = total[i - 1] + 0.5; depuis[i] = depuis[i - 1]; }
    for (let i = NB - 2; i >= 0; i--) if (total[i + 1] + 0.5 < total[i]) { total[i] = total[i + 1] + 0.5; depuis[i] = depuis[i + 1]; }
    cout = total.map((c, i) => c + Math.abs(BAS + i - 60) * 0.05 + etendue(touches.filter((m) => m < BAS + i)) + etendue(touches.filter((m) => m >= BAS + i)));
    chemins.push(depuis);
  }
  const mains = { D: [], G: [] };
  let i = cout.indexOf(Math.min(...cout));
  for (let k = groupes.length - 1; k >= 0; k--) {
    for (const n of groupes[k]) mains[n.midi >= BAS + i ? 'D' : 'G'].push(n);
    i = chemins[k][i];
  }
  return mains;
}

/** Morceau prêt à garder. horsPartage : trop gros pour aller sur les autres appareils. */
export function preparer(lu, roles, { titre, dossier = '', par = '', parId = '' }) {
  const pistes = [];
  const mains = [];
  lu.pistes.forEach((p, i) => {
    const notes = lu.exact ? p.notes : caler(p.notes);
    const parts = roles[i] === 'DG' ? Object.entries(separerMains(notes)) : [[roles[i], notes]];
    for (const [role, liste] of parts) if (liste.length) { pistes.push({ ...p, notes: liste }); mains.push(role); }
  });
  const m = assembler({ ...lu, pistes }, mains, titre);
  // Un MIDI donne des temps à quinze décimales, qui alourdissent le partage sans rien changer à l'oreille.
  m.notes = m.notes.map((n) => ({ ...n, debut: arrondi(n.debut), duree: arrondi(n.duree) }));
  Object.assign(m, { id: `imp-${crypto.randomUUID()}`, source: signature(lu), date: Date.now() }, dossier && { dossier }, par && { par }, parId && { parId });
  if (canonique(m).length > TAILLE_MAX) m.horsPartage = true;
  return m;
}

/** Morceaux rangés pour l'écran : [[dossier, morceaux], …], ceux sans dossier d'abord, le reste par ordre alphabétique. */
export function ranger(morceaux) {
  const groupes = new Map([['', []]]);
  const parTitre = (a, b) => String(a.titre).localeCompare(String(b.titre), 'fr', { numeric: true });
  for (const m of [...morceaux].sort(parTitre)) {
    const d = typeof m.dossier === 'string' ? m.dossier : '';
    if (!groupes.has(d)) groupes.set(d, []);
    groupes.get(d).push(m);
  }
  return [...groupes].sort(([a], [b]) => a.localeCompare(b, 'fr', { numeric: true }));
}

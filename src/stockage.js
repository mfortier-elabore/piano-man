// Profils et progression (localStorage), morceaux ajoutés et enregistrements (IndexedDB).
// Tout est écrit sur l'appareil ; synchro.js l'échange avec les autres appareils de la famille, si on le demande.

import { fusionnerSuivi } from './messages.js';
import { fusionnerHeros } from './aventure.js';
import { REUNIS, canonique, fusionner, joueurJete } from './fusion.js';
import { nonNote, noterGain, ouvrirRegistre } from './gains.js';

const CLE = 'piano-man:v1';
const REGLAGES = { canal: 11, instrument: 0, volume: 0.8, sonTablette: false, gauches: {}, sonClaviers: {}, touchers: {}, metronome: true, metronomeChant: true, ecouteurs: false, micro: '', retards: {} };

let etat = null;
let connu = null; // le texte que cette fenêtre a lu ou écrit en dernier : s'il a changé, une autre fenêtre a écrit
let prevenir = () => {};
let ailleurs = () => {};
let plein = () => {};
/** Appelle f après chaque changement fait sur cet appareil. */
export const surChangement = (f) => { prevenir = f; };

/** Appelle f quand une autre fenêtre de l'application a changé quelque chose. */
export const surAilleurs = (f) => { ailleurs = f; };
/** Appelle f(true) si l'appareil refuse d'écrire, f(false) quand il accepte. */
export const surPlein = (f) => { plein = f; };

export function lire() {
  if (etat) return etat;
  try { connu = localStorage.getItem(CLE); etat = JSON.parse(connu); } catch { etat = null; }
  if (!etat || !Array.isArray(etat.profils)) etat = { profils: [], reglages: {} };
  if (!Array.isArray(etat.jetes)) etat.jetes = [];
  etat.reglages = { ...REGLAGES, ...etat.reglages };
  tousLesJoueurs().forEach(ouvrirRegistre);
  return etat;
}

/** Renvoie false si l'appareil refuse d'enregistrer (mémoire pleine, navigation privée). */
export function sauver() {
  const ok = ecrire();
  prevenir();
  return ok;
}
function ecrire() {
  lire();
  try {
    const appareil = nomAppareil();
    // L'or gagné ici depuis la dernière écriture est mis de côté pendant la réunion, puis ajouté : l'autre fenêtre a la même ligne.
    const gagnes = tousLesJoueurs().map((p) => [p, nonNote(p)]).filter(([, or]) => or);
    const verser = (p, or) => { p.heros = { ...p.heros, or: (p.heros.or ?? 0) + or, gagne: p.heros.gagne + or }; };
    for (const [p, or] of gagnes) verser(p, -or);
    try { absorber(localStorage.getItem(CLE)); } finally { for (const [p, or] of gagnes) { verser(p, or); noterGain(p, appareil, or); } }
    const texte = JSON.stringify(etat);
    localStorage.setItem(CLE, texte);
    connu = texte;
    plein(false);
    return true;
  } catch { plein(true); return false; }
}

/** Un nom tiré au hasard, gardé sur cet appareil : sa ligne dans le registre de l'or. */
function nomAppareil() {
  let nom = localStorage.getItem('piano-man:appareil');
  if (!nom) { nom = `a${crypto.randomUUID().slice(0, 8)}`; localStorage.setItem('piano-man:appareil', nom); }
  return nom;
}

/* ---------- Joueurs, présents ou dans la corbeille ---------- */

const tousLesJoueurs = () => [...etat.profils, ...etat.jetes];
const joueur = (id) => { lire(); return tousLesJoueurs().find((p) => p.id === id); };
function classer(tous = tousLesJoueurs()) {
  etat.profils = tous.filter((p) => !joueurJete(p));
  etat.jetes = tous.filter(joueurJete);
}

/* ---------- Deux fenêtres sur le même appareil ---------- */

/**
 * Une autre fenêtre a écrit depuis notre dernière lecture : on réunit son contenu au nôtre, dans les mêmes objets.
 * `connu` sert de point de départ commun : ce qui y était et manque d'un côté a été supprimé de ce côté.
 */
function absorber(texte) {
  if (texte === null || texte === connu) return false;
  let autre;
  try { autre = JSON.parse(texte); } catch { return false; }
  if (!Array.isArray(autre?.profils)) return false;
  const avant = JSON.parse(connu ?? '{"profils":[]}');
  const parId = (e) => new Map([...e.profils, ...(e.jetes ?? [])].map((p) => [p.id, p]));
  const [base, la] = [parId(avant), parId(autre)];
  const ici = tousLesJoueurs().filter((p) => la.has(p.id) || !base.has(p.id));
  for (const p of ici) {
    const x = la.get(p.id);
    if (!x) continue;
    const b = base.get(p.id);
    const f = fusionner('profil', p, x);
    for (const k of new Set([...Object.keys(p), ...Object.keys(b ?? {})])) if (b && !REUNIS.has(k) && canonique(p[k]) !== canonique(b[k])) f[k] = p[k];
    Object.assign(p, f);
  }
  const presents = new Set(tousLesJoueurs().map((p) => p.id));
  classer([...ici, ...[...la.values()].filter((p) => !presents.has(p.id) && !base.has(p.id))]);
  const [ra, rb] = [{ ...REGLAGES, ...autre.reglages }, { ...REGLAGES, ...avant.reglages }];
  for (const k of new Set([...Object.keys(ra), ...Object.keys(rb)])) if (canonique(etat.reglages[k]) === canonique(rb[k])) etat.reglages[k] = ra[k];
  const [ea, eb, ei] = [autre.effaces ?? [], avant.effaces ?? [], etat.effaces ?? []];
  etat.effaces = [...new Set([...ei.filter((c) => ea.includes(c) || !eb.includes(c)), ...ea.filter((c) => !eb.includes(c))])];
  return true;
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== CLE || !etat) return;
    const texte = localStorage.getItem(CLE);
    if (!absorber(texte)) return;
    connu = texte;
    ailleurs();
  });
}

export function creerProfil({ nom, avatar, petit }) {
  const profil = {
    id: crypto.randomUUID(), nom, avatar, petit,
    notes: 'solfege', toutOuvert: false, lecons: {}, morceaux: {}, modif: Date.now(),
  };
  lire().profils.push(profil);
  sauver();
  return profil;
}

/** Le joueur va à la corbeille, avec tout ce qu'il a gagné. Ses enregistrements l'attendent. */
export function supprimerProfil(id, par = '') {
  const p = joueur(id);
  if (!p) return;
  jeterJoueur(p, par);
  sauver();
}
function jeterJoueur(p, par = '') {
  const quand = Math.max(Date.now(), (p.recupere ?? 0) + 1);
  Object.assign(p, { jete: quand, jetePar: par || undefined, modif: Math.max(quand, p.modif ?? 0) });
  classer();
}
export const joueursJetes = () => [...lire().jetes].sort((a, b) => b.jete - a.jete);
export function recupererProfil(id) {
  const p = joueur(id);
  if (!p) return;
  const quand = Math.max(Date.now(), (p.jete ?? 0) + 1);
  Object.assign(p, { recupere: quand, modif: Math.max(quand, p.modif ?? 0) });
  classer();
  sauver();
}

/** Pour de bon, sur tous les appareils. */
export function oublierProfil(id) {
  classer(tousLesJoueurs().filter((p) => p.id !== id));
  noterEffacement(`profil-${id}`);
  sauver();
  return tout('seances').then((liste) => Promise.all(liste.filter((s) => s.profil === id).map((s) => oublierSeance(s.id)))).catch(() => {});
}

/** Garde le meilleur résultat. genre : 'lecons' ou 'morceaux'. */
export function noter(profil, genre, id, etoiles) {
  profil[genre][id] = Math.max(profil[genre][id] ?? 0, etoiles);
  sauver();
}

function base() {
  return new Promise((ok, non) => {
    const r = indexedDB.open('piano-man', 2);
    r.onupgradeneeded = () => {
      for (const n of ['morceaux', 'seances']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: 'id' });
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = r.onblocked = () => non(r.error);
  });
}
async function operation(magasin, mode, action) {
  const db = await base();
  try {
    return await new Promise((ok, non) => {
      const tx = db.transaction(magasin, mode);
      const r = action(tx.objectStore(magasin));
      tx.oncomplete = () => ok(r.result);
      tx.onerror = tx.onabort = () => non(tx.error);
    });
  } finally { db.close(); }
}
const tout = (magasin) => operation(magasin, 'readonly', (s) => s.getAll());
export const morceauxImportes = async () => (await tout('morceaux')).filter((m) => !m.jete);
const garder = (magasin, x) => operation(magasin, 'readwrite', (s) => s.put(x)).finally(prevenir);
const oublier = (magasin, genre, id) => { noterEffacement(`${genre}-${id}`); return operation(magasin, 'readwrite', (s) => s.delete(id)).finally(prevenir); };
export const garderMorceau = (m) => garder('morceaux', m);
export const oublierMorceau = (id) => oublier('morceaux', 'morceau', id);

/** Enregistrements d'un joueur, du plus récent au plus ancien. */
export const seances = async (profil) => (await tout('seances'))
  .filter((s) => !s.jete && (!profil || s.profil === profil)).sort((a, b) => b.date - a.date);
export const garderSeance = (s) => garder('seances', s);
export const oublierSeance = (id) => oublier('seances', 'seance', id);

/* ---------- Corbeille ---------- */

// Un élément jeté reste à sa place, avec la date et le nom de qui l'a jeté : la corbeille se partage donc comme le reste.
export const JOURS_CORBEILLE = 30;
export async function jeter(genre, id, par = '') {
  const x = await element(genre, id);
  if (x) await garder(MAGASINS[genre], { ...x, jete: Date.now(), ...(par && { jetePar: par }) });
}
export async function recuperer(genre, id) {
  const x = await element(genre, id);
  if (!x) return;
  const { jete: _, jetePar: __, ...reste } = x;
  await garder(MAGASINS[genre], { ...reste, recupere: Date.now() });
}
/** Morceaux jetés par la famille et enregistrements jetés par ce joueur, les derniers d'abord. */
export async function corbeille(profil) {
  const [morceaux, siennes] = await Promise.all([tout('morceaux'), tout('seances')]);
  return [...morceaux.map((x) => ({ genre: 'morceau', x })), ...siennes.filter((s) => s.profil === profil).map((x) => ({ genre: 'seance', x }))]
    .filter(({ x }) => x.jete).sort((a, b) => b.x.jete - a.x.jete);
}
/** Vide ce qui attend depuis plus de trente jours. */
export async function viderAncienne(maintenant = Date.now()) {
  const limite = maintenant - JOURS_CORBEILLE * 86400000;
  for (const p of joueursJetes()) if (p.jete < limite) await oublierProfil(p.id);
  for (const m of await tout('morceaux')) if (m.jete < limite) await oublierMorceau(m.id);
  for (const s of await tout('seances')) if (s.jete < limite) await oublierSeance(s.id);
}

/* ---------- Pour la synchronisation ---------- */

const MAGASINS = { morceau: 'morceaux', seance: 'seances' };

/** Suppressions à annoncer aux autres appareils. */
export const effacements = () => [...(lire().effaces ?? [])];
function noterEffacement(cle) { lire().effaces = [...new Set([...(lire().effaces ?? []), cle])]; ecrire(); }
export function oublierEffacements(cle = null) { lire().effaces = cle ? effacements().filter((c) => c !== cle) : []; ecrire(); }

/** Tout ce qui se partage : [[« genre-id », contenu], …]. Les réglages du son restent propres à l'appareil. */
export async function elements() {
  return [
    ...[...lire().profils, ...lire().jetes].map((p) => [`profil-${p.id}`, p]),
    ...(await tout('morceaux')).map((m) => [`morceau-${m.id}`, m]),
    ...(await tout('seances')).map((s) => [`seance-${s.id}`, s]),
  ];
}
export const element = async (genre, id) => (genre === 'profil' ? joueur(id)
  : operation(MAGASINS[genre], 'readonly', (s) => s.get(id)));

/** Range un contenu reçu, sans l'annoncer comme un changement. Un joueur déjà ouvert garde le même objet. */
export async function ranger(genre, contenu) {
  if (genre !== 'profil') { await operation(MAGASINS[genre], 'readwrite', (s) => s.put(contenu)); return; }
  const ici = joueur(contenu.id);
  if (ici) Object.assign(ici, contenu); else etat.profils.push(contenu);
  ouvrirRegistre(ici ?? contenu);
  classer();
  if (!ecrire()) throw new Error('Mémoire pleine');
}

/**
 * Supprime ce qui a été supprimé ailleurs. Renvoie true s'il y avait quelque chose.
 * Un joueur encore présent ici passe d'abord par la corbeille : une ancienne version, ou un appareil longtemps éteint, ne l'efface pas d'un coup.
 */
export async function retirer(genre, id) {
  if (!await element(genre, id)) return false;
  if (genre === 'profil') {
    const p = joueur(id);
    if (joueurJete(p)) classer(tousLesJoueurs().filter((x) => x !== p)); else jeterJoueur(p);
    if (!ecrire()) throw new Error('Mémoire pleine');
  } else await operation(MAGASINS[genre], 'readwrite', (s) => s.delete(id));
  return true;
}

/** Réunit deux joueurs créés sur deux appareils : meilleures étoiles, tous les enregistrements. */
export async function reunirProfils(garde, autre) {
  for (const genre of ['lecons', 'morceaux']) for (const [k, v] of Object.entries(autre[genre])) garde[genre][k] = Math.max(garde[genre][k] ?? 0, v);
  Object.assign(garde, fusionnerSuivi(garde, { ...autre, anciens: [...(autre.anciens ?? []), autre.id] }), fusionnerHeros(garde, autre));
  for (const s of (await tout('seances')).filter((x) => x.profil === autre.id)) await garderSeance({ ...s, profil: garde.id });
  classer(tousLesJoueurs().filter((p) => p.id !== autre.id));
  noterEffacement(`profil-${autre.id}`);
  sauver();
}

/** Un joueur réuni avec un autre sur un autre appareil : ce qu'il a encore gagné ici rejoint le joueur gardé. */
export async function rattacher() {
  for (const p of [...lire().profils]) for (const q of tousLesJoueurs()) if (q !== p && p.anciens?.includes(q.id)) await reunirProfils(p, q);
}

/** Copie des joueurs avant le premier branchement, au cas où. */
export function copieDeSecours() {
  try { localStorage.setItem('piano-man:avant-synchro', JSON.stringify(lire())); } catch { /* sans gravité */ }
}

/** Sauvegarde complète, à garder hors de la tablette. */
export async function exporter() {
  return JSON.stringify({ format: 'piano-man', version: 1, etat: lire(), morceaux: await tout('morceaux'), seances: await tout('seances') });
}

/** Remplace le contenu de l'appareil par celui d'une sauvegarde. */
export async function restaurer(texte) {
  let d;
  try { d = JSON.parse(texte); } catch { d = null; }
  const profilValide = (p) => p && typeof p.id === 'string' && typeof p.nom === 'string' && p.lecons && p.morceaux;
  if (d?.format !== 'piano-man' || !Array.isArray(d.etat?.profils) || !d.etat.profils.every(profilValide)) {
    throw new Error('Ce fichier n’est pas une sauvegarde de l’application');
  }
  for (const m of d.morceaux ?? []) if (typeof m?.id === 'string' && Array.isArray(m.notes)) await garderMorceau(m);
  for (const s of d.seances ?? []) if (typeof s?.id === 'string' && Array.isArray(s.pistes)) await garderSeance(s);
  // Un joueur qu'on restaure sort de la corbeille, partout.
  const maintenant = Date.now();
  const jetes = (Array.isArray(d.etat.jetes) ? d.etat.jetes : []).filter(profilValide);
  etat = { profils: d.etat.profils.map((p) => ({ ...p, recupere: maintenant })), jetes, reglages: { ...REGLAGES, ...d.etat.reglages } };
  tousLesJoueurs().forEach(ouvrirRegistre);
  if (!sauver()) throw new Error('La tablette refuse d’enregistrer la sauvegarde');
}

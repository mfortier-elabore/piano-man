// Profils et progression (localStorage), morceaux ajoutés et enregistrements (IndexedDB).
// Tout est écrit sur l'appareil ; synchro.js l'échange avec les autres appareils de la famille, si on le demande.

import { fusionnerSuivi } from './messages.js';
import { fusionnerHeros } from './aventure.js';

const CLE = 'piano-man:v1';
const REGLAGES = { canal: 11, instrument: 0, volume: 0.8, sonTablette: false, gauches: {}, sonClaviers: {}, touchers: {}, metronome: true, metronomeChant: true, ecouteurs: false, micro: '', retards: {} };

let etat = null;
let prevenir = () => {};
/** Appelle f après chaque changement fait sur cet appareil. */
export const surChangement = (f) => { prevenir = f; };

export function lire() {
  if (etat) return etat;
  try { etat = JSON.parse(localStorage.getItem(CLE)); } catch { etat = null; }
  if (!etat || !Array.isArray(etat.profils)) etat = { profils: [], reglages: {} };
  etat.reglages = { ...REGLAGES, ...etat.reglages };
  return etat;
}

/** Renvoie false si l'appareil refuse d'enregistrer (mémoire pleine, navigation privée). */
export function sauver() {
  const ok = ecrire();
  prevenir();
  return ok;
}
function ecrire() {
  try { localStorage.setItem(CLE, JSON.stringify(etat)); return true; } catch { return false; }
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

export function supprimerProfil(id) {
  lire().profils = lire().profils.filter((p) => p.id !== id);
  noterEffacement(`profil-${id}`);
  sauver();
  tout('seances').then((liste) => Promise.all(liste.filter((s) => s.profil === id).map((s) => oublierSeance(s.id)))).catch(() => {});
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
    ...lire().profils.map((p) => [`profil-${p.id}`, p]),
    ...(await tout('morceaux')).map((m) => [`morceau-${m.id}`, m]),
    ...(await tout('seances')).map((s) => [`seance-${s.id}`, s]),
  ];
}
export const element = async (genre, id) => (genre === 'profil' ? lire().profils.find((p) => p.id === id)
  : operation(MAGASINS[genre], 'readonly', (s) => s.get(id)));

/** Range un contenu reçu, sans l'annoncer comme un changement. Un joueur déjà ouvert garde le même objet. */
export async function ranger(genre, contenu) {
  if (genre !== 'profil') { await operation(MAGASINS[genre], 'readwrite', (s) => s.put(contenu)); return; }
  const ici = lire().profils.find((p) => p.id === contenu.id);
  if (ici) Object.assign(ici, contenu); else lire().profils.push(contenu);
  if (!ecrire()) throw new Error('Mémoire pleine');
}

/** Supprime ce qui a été supprimé ailleurs. Renvoie true s'il y avait quelque chose. */
export async function retirer(genre, id) {
  if (!await element(genre, id)) return false;
  if (genre === 'profil') { lire().profils = lire().profils.filter((p) => p.id !== id); ecrire(); } else await operation(MAGASINS[genre], 'readwrite', (s) => s.delete(id));
  return true;
}

/** Réunit deux joueurs créés sur deux appareils : meilleures étoiles, tous les enregistrements. */
export async function reunirProfils(garde, autre) {
  for (const genre of ['lecons', 'morceaux']) for (const [k, v] of Object.entries(autre[genre])) garde[genre][k] = Math.max(garde[genre][k] ?? 0, v);
  Object.assign(garde, fusionnerSuivi(garde, { ...autre, anciens: [...(autre.anciens ?? []), autre.id] }), fusionnerHeros(garde, autre));
  for (const s of (await tout('seances')).filter((x) => x.profil === autre.id)) await garderSeance({ ...s, profil: garde.id });
  lire().profils = lire().profils.filter((p) => p.id !== autre.id);
  noterEffacement(`profil-${autre.id}`);
  sauver();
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
  etat = { profils: d.etat.profils, reglages: { ...REGLAGES, ...d.etat.reglages } };
  if (!sauver()) throw new Error('La tablette refuse d’enregistrer la sauvegarde');
}

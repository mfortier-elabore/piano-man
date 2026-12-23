// Profils et progression (localStorage), morceaux importés (IndexedDB). Tout reste sur l'appareil.

const CLE = 'piano-man:v1';
const REGLAGES = { canal: 11, instrument: 0, volume: 0.8, sonTablette: false, metronome: true };

let etat = null;

export function lire() {
  if (etat) return etat;
  try { etat = JSON.parse(localStorage.getItem(CLE)); } catch { etat = null; }
  if (!etat || !Array.isArray(etat.profils)) etat = { profils: [], reglages: {} };
  etat.reglages = { ...REGLAGES, ...etat.reglages };
  return etat;
}

/** Renvoie false si l'appareil refuse d'enregistrer (mémoire pleine, navigation privée). */
export function sauver() {
  try { localStorage.setItem(CLE, JSON.stringify(etat)); return true; } catch { return false; }
}

export function creerProfil({ nom, avatar, petit }) {
  const profil = {
    id: crypto.randomUUID(), nom, avatar, petit,
    notes: 'solfege', toutOuvert: false, lecons: {}, morceaux: {},
  };
  lire().profils.push(profil);
  sauver();
  return profil;
}

export function supprimerProfil(id) {
  lire().profils = lire().profils.filter((p) => p.id !== id);
  sauver();
  seances(id).then((liste) => Promise.all(liste.map((s) => oublierSeance(s.id)))).catch(() => {});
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
export const morceauxImportes = () => operation('morceaux', 'readonly', (s) => s.getAll());
export const garderMorceau = (m) => operation('morceaux', 'readwrite', (s) => s.put(m));
export const oublierMorceau = (id) => operation('morceaux', 'readwrite', (s) => s.delete(id));

/** Enregistrements d'un joueur, du plus récent au plus ancien. */
export const seances = async (profil) => (await operation('seances', 'readonly', (s) => s.getAll()))
  .filter((s) => !profil || s.profil === profil).sort((a, b) => b.date - a.date);
export const garderSeance = (s) => operation('seances', 'readwrite', (m) => m.put(s));
export const oublierSeance = (id) => operation('seances', 'readwrite', (m) => m.delete(id));

/** Sauvegarde complète, à garder hors de la tablette. */
export async function exporter() {
  return JSON.stringify({ format: 'piano-man', version: 1, etat: lire(), morceaux: await morceauxImportes(), seances: await seances() });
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

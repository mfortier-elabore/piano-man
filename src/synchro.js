// Partage entre les appareils de la famille, par Firestore (Google). L'application reste utilisable sans Internet :
// tout est d'abord écrit sur l'appareil, puis échangé dès que c'est possible.
//
// Un document par joueur, morceau ajouté ou enregistrement : { contenu (JSON), efface, maj (heure du serveur) }.
// Le code familial, gardé seulement sur les appareils et dans les règles de Firestore, donne accès aux documents.

import * as stock from './stockage.js';
import { fusionnerSuivi, verifierSuivi } from './messages.js';
import { fusionnerHeros, heros } from './aventure.js';

// Ces deux valeurs sont publiques par nature : ce sont les règles et le code qui protègent les données.
const CLE_API = 'AIzaSyAl-N4dvw3O6WMGEuc5v5h1WCOiD7QEl9g';
const PROJET = 'piano-man-6f5a1';
const BASE = `projects/${PROJET}/databases/(default)/documents`;
const FIRESTORE = 'https://firestore.googleapis.com/v1/';
const RANGEMENT = 'piano-man:synchro';
const PAGE = 30;
export const TAILLE_MAX = 850000;
const RECOUVREMENT_MS = 60000; // deux écritures presque simultanées peuvent apparaître dans le désordre

/* ---------- Fusion (sans réseau) ---------- */

/** JSON toujours dans le même ordre, pour comparer deux contenus. */
export function canonique(v) {
  if (Array.isArray(v)) return `[${v.map((x) => canonique(x ?? null)).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonique(v[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}

export function empreinte(texte) {
  let a = 0x811c9dc5;
  let b = 5381;
  for (let i = 0; i < texte.length; i++) {
    a = Math.imul(a ^ texte.charCodeAt(i), 0x01000193);
    b = (Math.imul(b, 33) + texte.charCodeAt(i)) | 0;
  }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${texte.length.toString(36)}`;
}

const meilleures = (a = {}, b = {}) => {
  const r = { ...a };
  for (const [k, v] of Object.entries(b)) r[k] = Math.max(r[k] ?? 0, v);
  return r;
};

/** Changer, jeter ou récupérer : le geste le plus récent gagne. */
const dernierGeste = (x) => Math.max(x.date ?? 0, x.jete ?? 0, x.recupere ?? 0);

/** Deux versions du même élément. Les étoiles et l'or ne se perdent jamais ; pour le reste, la plus récente gagne. */
export function fusionner(genre, ici, ailleurs) {
  if (!ici) return ailleurs;
  if (genre === 'profil') {
    const recent = (ailleurs.modif ?? 0) >= (ici.modif ?? 0) ? ailleurs : ici;
    return { ...recent, lecons: meilleures(ici.lecons, ailleurs.lecons), morceaux: meilleures(ici.morceaux, ailleurs.morceaux), ...fusionnerSuivi(ici, ailleurs), ...fusionnerHeros(ici, ailleurs) };
  }
  return dernierGeste(ailleurs) >= dernierGeste(ici) ? ailleurs : ici;
}

const etoilesValides = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => Number.isFinite(v)).map(([k, v]) => [k, Math.min(3, Math.max(0, v))]));

/** Vérifie ce qui vient du réseau avant de le garder. Renvoie null si le contenu est inutilisable. */
export function verifier(genre, id, texte) {
  let c;
  try { c = JSON.parse(texte); } catch { return null; }
  if (!c || typeof c !== 'object' || c.id !== id) return null;
  if (genre === 'profil') {
    if (typeof c.nom !== 'string' || typeof c.avatar !== 'string') return null;
    return { ...c, lecons: etoilesValides(c.lecons), morceaux: etoilesValides(c.morceaux), ...verifierSuivi(c), ...(c.heros === undefined ? {} : { heros: heros(c) }) };
  }
  if (genre === 'morceau') return Array.isArray(c.notes) && Array.isArray(c.mesures) && Array.isArray(c.tempos) ? c : null;
  if (genre === 'seance') return Array.isArray(c.pistes) && typeof c.profil === 'string' ? c : null;
  return null;
}

/** Joueurs de même nom créés sur deux appareils : [[premier, second], …]. */
export function doublons(profils) {
  const parNom = new Map();
  for (const p of [...profils].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const nom = p.nom.trim().toLocaleLowerCase('fr');
    parNom.set(nom, [...(parNom.get(nom) ?? []), p]);
  }
  return [...parNom.values()].filter((l) => l.length > 1).map((l) => l.slice(0, 2));
}

export const lireCode = (texte) => texte.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const ecrireCode = (code) => code.match(/.{1,4}/g)?.join('-') ?? '';

/* ---------- Échange ---------- */

export class ErreurSynchro extends Error {}

class Synchro extends EventTarget {
  constructor() {
    super();
    try { this.etat = JSON.parse(localStorage.getItem(RANGEMENT)) ?? {}; } catch { this.etat = {}; }
    this.erreur = null;
    this.travail = null;
  }

  get active() { return !!this.etat.code; }
  get code() { return this.etat.code ?? ''; }
  get derniere() { return this.etat.derniere ?? null; }
  sauver() { try { localStorage.setItem(RANGEMENT, JSON.stringify(this.etat)); } catch { /* on réessaiera */ } }

  /** À appeler une fois au démarrage : suit les changements, le retour d'Internet et le réveil de la tablette. */
  suivre() {
    stock.surChangement(() => this.bientot());
    window.addEventListener('online', () => this.bientot(500));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.bientot(500); else if (this.minuterie) this.bientot(0); });
    setInterval(() => { if (!document.hidden) this.bientot(0); }, 60000);
    this.bientot(500);
  }

  bientot(ms = 3000) {
    if (!this.active) return;
    clearTimeout(this.minuterie);
    this.minuterie = setTimeout(() => { this.minuterie = 0; this.echanger().catch(() => {}); }, ms);
  }

  /** Premier branchement de cet appareil. Rien n'est effacé : les deux contenus sont réunis. */
  async brancher(texte) {
    const code = lireCode(texte);
    if (code.length !== 20) throw new ErreurSynchro('Le code a 20 lettres et chiffres');
    const { jetons } = this.etat;
    this.etat = { jetons, code, vus: {}, curseur: null };
    try {
      await this.requete('GET', `${BASE}/familles/${code}/elements?pageSize=1`);
      stock.copieDeSecours();
      stock.oublierEffacements(); // les anciennes suppressions ne concernent que cet appareil
      await this.echanger();
    } catch (e) {
      this.etat = { jetons: this.etat.jetons };
      this.sauver();
      throw e;
    }
  }

  /** Après une restauration : on relit tout, et ce qui avait été supprimé puis restauré est partagé de nouveau. */
  apresRestauration() {
    if (!this.active) return;
    this.etat.vus = Object.fromEntries(Object.entries(this.etat.vus).filter(([, x]) => x.h === 'efface'));
    this.etat.curseur = null;
    this.sauver();
  }

  debrancher() {
    clearTimeout(this.minuterie);
    this.etat = { jetons: this.etat.jetons };
    this.erreur = null;
    this.sauver();
  }

  /** Un seul échange à la fois ; une demande pendant un échange en relance un autre ensuite. */
  echanger() {
    if (!this.active) return Promise.resolve();
    if (this.travail) { this.encore = true; return this.travail; }
    this.travail = this.toutEchanger()
      .then(() => { this.erreur = null; this.etat.derniere = Date.now(); this.sauver(); })
      .catch((e) => { this.erreur = e instanceof ErreurSynchro ? e.message : 'La synchronisation a échoué'; throw e; })
      .finally(() => {
        this.travail = null;
        this.dispatchEvent(new Event('etat'));
        if (this.encore) { this.encore = false; this.bientot(); }
      });
    return this.travail;
  }

  async toutEchanger() {
    const { code } = this.etat;
    const recus = await this.recevoir();
    await this.envoyer();
    if (recus && this.etat.code === code) this.dispatchEvent(new Event('recu'));
  }

  async recevoir() {
    const { etat } = this;
    let depuis = etat.curseur ? new Date(Date.parse(etat.curseur) - RECOUVREMENT_MS).toISOString() : null;
    let apres = null;
    let recus = 0;
    for (;;) {
      const requete = {
        from: [{ collectionId: 'elements' }], limit: PAGE,
        orderBy: [{ field: { fieldPath: 'maj' }, direction: 'ASCENDING' }, { field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
      };
      if (apres) requete.startAt = { before: false, values: [{ timestampValue: apres.maj }, { referenceValue: apres.nom }] };
      else if (depuis) requete.startAt = { before: true, values: [{ timestampValue: depuis }] };
      const lignes = await this.requete('POST', `${BASE}/familles/${etat.code}:runQuery`, { structuredQuery: requete });
      const documents = lignes.map((l) => l.document).filter(Boolean);
      for (const d of documents) if (await this.appliquer(d)) recus += 1;
      this.sauver();
      if (documents.length < PAGE) return recus;
      depuis = null;
      apres = { nom: documents.at(-1).name, maj: documents.at(-1).fields.maj.timestampValue };
    }
  }

  /** Range un document reçu. Renvoie true si l'appareil a changé. */
  async appliquer(d) {
    const { vus } = this.etat;
    const cle = d.name.split('/').at(-1);
    const maj = d.fields.maj?.timestampValue;
    if (maj && (!this.etat.curseur || Date.parse(maj) > Date.parse(this.etat.curseur))) this.etat.curseur = maj;
    if (vus[cle]?.v === d.updateTime) return false;
    const [, genre, id] = /^(profil|morceau|seance)-(.+)$/.exec(cle) ?? [];
    if (!genre) return false;
    if (d.fields.efface?.booleanValue) {
      vus[cle] = { v: d.updateTime, h: 'efface' };
      return stock.retirer(genre, id);
    }
    const ailleurs = verifier(genre, id, d.fields.contenu?.stringValue ?? '');
    vus[cle] = { v: d.updateTime, h: ailleurs ? empreinte(canonique(ailleurs)) : 'illisible' };
    if (!ailleurs || stock.effacements().includes(cle)) return false;
    const ici = await stock.element(genre, id);
    const ensemble = fusionner(genre, ici, ailleurs);
    if (ici && canonique(ici) === canonique(ensemble)) return false;
    await stock.ranger(genre, ensemble);
    return true;
  }

  async envoyer() {
    const { vus, code } = this.etat;
    for (const cle of stock.effacements()) {
      if (vus[cle] && vus[cle].h !== 'efface') {
        const r = await this.ecrire(cle, '', true, null);
        vus[cle] = { v: r, h: 'efface' };
      }
      stock.oublierEffacements(cle);
      this.sauver();
    }
    this.tropGros = 0;
    for (const [cle, element] of await stock.elements()) {
      if (!/^[a-z]+-[A-Za-z0-9_.-]{1,100}$/.test(cle)) continue;
      let texte = canonique(element);
      if (texte.length > TAILLE_MAX) { this.tropGros += 1; continue; }
      if (vus[cle]?.h === empreinte(texte)) continue;
      for (let essai = 0; ; essai++) {
        if (this.etat.code !== code) return;
        try {
          vus[cle] = { v: await this.ecrire(cle, texte, false, vus[cle]?.v ?? null), h: empreinte(texte) };
          break;
        } catch (e) {
          if (!e.conflit || essai === 3) throw e;
          // Un autre appareil a écrit entre-temps : on réunit les deux versions avant de recommencer.
          await this.appliquer(await this.requete('GET', `${BASE}/familles/${code}/elements/${cle}`));
          const [, genre, id] = /^([a-z]+)-(.+)$/.exec(cle);
          const nouveau = await stock.element(genre, id);
          if (!nouveau) break;
          texte = canonique(nouveau);
          if (vus[cle].h === empreinte(texte)) break;
        }
      }
      this.sauver();
    }
  }

  /** Écrit un document, seulement s'il n'a pas changé depuis la version connue. Renvoie sa nouvelle version. */
  async ecrire(cle, contenu, efface, version) {
    const r = await this.requete('POST', `${BASE}:commit`, { writes: [{
      update: { name: `${BASE}/familles/${this.etat.code}/elements/${cle}`, fields: { contenu: { stringValue: contenu }, efface: { booleanValue: efface } } },
      updateTransforms: [{ fieldPath: 'maj', setToServerValue: 'REQUEST_TIME' }],
      ...(efface ? {} : { currentDocument: version ? { updateTime: version } : { exists: false } }),
    }] });
    return r.writeResults[0].updateTime ?? r.commitTime;
  }

  /* ---------- Réseau ---------- */

  async requete(methode, chemin, corps) {
    const jeton = await this.jeton();
    const r = await this.appel(FIRESTORE + chemin, {
      method: methode, headers: { authorization: `Bearer ${jeton}`, 'content-type': 'application/json' }, body: corps && JSON.stringify(corps),
    });
    if (r.ok) return r.json();
    const e = new ErreurSynchro(r.status === 403 ? 'Ce code familial n’est pas accepté'
      : r.status === 429 ? 'La limite gratuite du jour est atteinte, la suite viendra demain' : `Le service de synchronisation ne répond pas bien (${r.status})`);
    e.conflit = r.status === 409 || (r.status === 400 && /FAILED_PRECONDITION/.test(await r.text()));
    if (r.status === 401 && this.etat.jetons) this.etat.jetons.expire = 0;
    throw e;
  }

  async appel(url, options) {
    try { return await fetch(url, { ...options, signal: AbortSignal.timeout(30000) }); } catch { throw new ErreurSynchro('Pas d’Internet pour le moment'); }
  }

  /** Connexion anonyme : aucun compte ni adresse courriel. */
  async jeton() {
    const j = this.etat.jetons;
    if (j && j.expire > Date.now() + 60000) return j.id;
    if (j?.suite) {
      const r = await this.appel(`https://securetoken.googleapis.com/v1/token?key=${CLE_API}`, {
        method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(j.suite)}`,
      });
      if (r.ok) { const d = await r.json(); return this.garderJeton(d.id_token, d.refresh_token, d.expires_in); }
      if (r.status >= 500) throw new ErreurSynchro('Le service de synchronisation ne répond pas');
    }
    const r = await this.appel(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${CLE_API}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"returnSecureToken":true}',
    });
    if (!r.ok) throw new ErreurSynchro('La connexion au service de synchronisation est refusée');
    const d = await r.json();
    return this.garderJeton(d.idToken, d.refreshToken, d.expiresIn);
  }

  garderJeton(id, suite, duree) {
    this.etat.jetons = { id, suite, expire: Date.now() + Number(duree) * 1000 };
    this.sauver();
    return id;
  }
}

export const synchro = typeof localStorage === 'undefined' ? null : new Synchro();

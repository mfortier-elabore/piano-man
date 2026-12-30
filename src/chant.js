// Écran de chant : les paroles défilent, l'appareil accompagne et suit la hauteur de la voix.
// Le son du micro est analysé ici même. Il n’est ni envoyé, ni enregistré, sauf si la personne coche « Enregistrer mon essai » (voir essai.js).

import { Ambiance } from './ambiance.js';
import { Arene, Geant } from './arene.js';
import { assaille, declencher } from './eclats.js';
import { Combat, OR_NIVEAU, PARFAIT_MS, SEUILS, etoilesContinues, partGagnee } from './aventure.js';
import { allure, transposer } from './chansons.js';
import { COULEURS } from './scene.js';
import { ICONES, etoiles } from './dessins.js';
import { VOIES } from './midi.js';
import { composerEssai, enregistrer, telecharger } from './essai.js';
import { nomNote } from './musique.js';
import { INDULGENT, centile, ecart, entendue, estimer, expliquer, hauteurTenue, mesurerRetard, noterLibre, seuilDe } from './voix.js';

const SEUIL = -60; // dB : plus faible, on considère que c'est du silence
const RETARD = 150; // ms entre la musique et la voix mesurée, tant qu'on ne l'a pas mesuré
const PAS = 1000 / 60; // ms entre deux mesures du micro
const TAMPON = 250; // ms de son encore disponible pour rattraper une image lente
const SANS_FIL = /bluetooth|airpods|buds|hands-?free|mains libres/i;
const REFERENCE = 1700; // ms : la note de départ
const JUGEMENT = 120; // ms à laisser après une note, retard compris, avant de la juger en combat
const TRAINE = 700; // ms d'écoute après la dernière note
const REPRISES = 2; // en apprenant : essais de plus sur une phrase, puis on avance quand même
const COURTE = 260; // ms : une note plus brève ne compte pas, la consonne la couvre
const TEMPO = { min: 0.5, max: 1.5 }; // part du tempo du morceau
const borner = (part) => Math.min(TEMPO.max, Math.max(TEMPO.min, Math.round(part * 100) / 100));
const CONSONNES = 130; // ms : ce que les consonnes prennent à une note, même très bien tenue
/**
 * Niveaux du chant. justesse : écart permis avec la note, en demi-tons ; tenue : part de la note à tenir, consonnes à part. L'or de chaque niveau : OR_NIVEAU.
 * Réglé sur de vrais essais : le micro se trompe de 0,2 demi-ton au plus sur neuf notes sur dix. Demander moins de 0,35 punirait l'appareil, pas la voix.
 */
export const EXIGENCES = [
  { nom: 'Facile' },
  { nom: 'Moyen', justesse: 0.5, tenue: 0.6 },
  { nom: 'Difficile', justesse: 0.35, tenue: 0.8 },
];
export const RATEES = { haut: 'Trop haut', bas: 'Trop bas', lachee: 'Pas assez tenue' };
const POLICE = "'Baloo 2', sans-serif";
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/* ---------- Micro ---------- */

export class Micro {
  get ouvert() { return !!this.flux; }
  /** Nom du micro en service, et tous ceux qu'on peut choisir : [{ id, nom }]. */
  get nom() { return this.flux?.getAudioTracks()[0]?.label ?? ''; }
  choix = [];

  /** Lève une erreur dont le message se montre tel quel. */
  async ouvrir(ctx, prefere = '') {
    if (this.flux) return;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Ce navigateur ne donne pas accès au micro. Ouvre l’application dans Chrome.');
    let flux;
    try {
      // Les traitements prévus pour les appels déforment le chant et effacent les notes tenues.
      const demander = (id) => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, ...(id && { deviceId: { exact: id } }) } });
      flux = await demander(prefere).catch((e) => { if (prefere && e.name !== 'NotAllowedError') return demander(''); throw e; });
      await this.lister();
      // Le micro d'écouteurs sans fil coupe les aigus, retarde le son et baisse la qualité de la musique : celui de l'appareil est meilleur.
      if (!prefere && SANS_FIL.test(flux.getAudioTracks()[0]?.label)) {
        const autre = this.choix.find((m) => !SANS_FIL.test(m.nom));
        const mieux = autre && await demander(autre.id).catch(() => null);
        if (mieux) { flux.getTracks().forEach((p) => p.stop()); flux = mieux; }
      }
    } catch (e) {
      throw new Error(e.name === 'NotFoundError' ? 'Aucun micro trouvé sur cet appareil.' : 'Le micro est bloqué. Permets-le dans les autorisations du site, puis réessaie.');
    }
    this.flux = flux;
    this.ctx = ctx;
    this.analyseur = ctx.createAnalyser();
    this.analyseur.fftSize = 16384; // environ 0,3 s
    this.son = new Float32Array(16384);
    this.vu = null;
    this.source = ctx.createMediaStreamSource(flux); // gardée : Firefox peut détruire une source sans référence
    this.source.connect(this.analyseur);
    flux.getAudioTracks()[0].onended = () => { this.fermer(); this.surPerte?.(); };
  }

  async lister() {
    const tous = await navigator.mediaDevices.enumerateDevices?.().catch(() => []) ?? [];
    this.choix = tous.filter((d) => d.kind === 'audioinput' && d.label && !['default', 'communications'].includes(d.deviceId)).map((d) => ({ id: d.deviceId, nom: d.label }));
  }

  /**
   * Mesures depuis le dernier appel, 60 par seconde même si l'écran rame : [{ t, midi, clarte, niveau }].
   * maintenant et t sont sur l'horloge de performance.now().
   */
  mesurer(maintenant) {
    this.vu = Math.max(this.vu ?? maintenant - PAS, maintenant - TAMPON);
    if (this.vu + PAS > maintenant) return [];
    this.analyseur.getFloatTimeDomainData(this.son);
    const trames = [];
    while (this.vu + PAS <= maintenant) {
      this.vu += PAS;
      const fin = this.son.length - Math.round(((maintenant - this.vu) / 1000) * this.ctx.sampleRate);
      trames.push({ t: this.vu, ...estimer(this.son.subarray(fin - 2048, fin), this.ctx.sampleRate) });
    }
    return trames;
  }

  /** Ce qui explique la qualité du son, sans le nom des écouteurs, qui contient souvent celui d'une personne. */
  get details() {
    const { sampleRate, channelCount, latency } = this.flux?.getAudioTracks()[0]?.getSettings?.() ?? {};
    return { sansFil: SANS_FIL.test(this.nom), choix: this.choix.length, frequence: sampleRate, canaux: channelCount, latence: latency, contexte: this.ctx?.sampleRate, sortie: this.ctx?.outputLatency };
  }

  /** En pause, le micro reste permis mais n'entend plus rien. */
  taire(oui) { this.flux?.getAudioTracks().forEach((p) => { p.enabled = !oui; }); }

  fermer() {
    this.source?.disconnect();
    this.flux?.getTracks().forEach((p) => { p.onended = null; p.stop(); });
    this.flux = this.source = this.analyseur = null;
  }
}

/* ---------- Pointage, sans écran ---------- */

/**
 * Le micro entend aussi l'accompagnement. Un accord n'a pas de hauteur nette, mais une basse seule en a une :
 * on écarte ce qui est loin de la voix de la personne, et la basse qui sonne à cet instant.
 */
export function ecarter(trame, voix, basses) {
  if (trame.midi === null) return trame;
  const loin = Number.isFinite(voix) && (trame.midi < voix - 12 || trame.midi > voix + 19);
  const basse = trame.midi < 48.5 && basses.some((m) => Math.abs(m - trame.midi) < 0.5);
  return loin || basse ? { ...trame, midi: null, clarte: 0 } : trame;
}

/**
 * Notes que la basse joue en même temps, à la même hauteur : impossible de savoir qui chante.
 * Elles ne comptent donc pas, au lieu de compter fausses.
 */
export const doublees = (notes, accompagnement) => new Set(notes.filter((n) => n.midi < 48.5
  && accompagnement.some((a) => a.midi === n.midi && a.debut < n.debut + n.duree && a.debut + a.duree > n.debut)));

/**
 * Pointe une ligne chantée. notes et trames en ms depuis le début de la chanson.
 * retard : celui déjà mesuré dans cette chanson, s'il est connu ; la ligne peut s'en écarter un peu.
 * niveau : rang dans EXIGENCES. Une note ratée dit pourquoi : 'haut', 'bas' ou 'lachee' dans « defaut », sinon null.
 */
export function pointer(trames, notes, ignorees = new Set(), options = {}) {
  const points = pointerAir(trames, notes, ignorees, options);
  // Dans un accord, chanter une autre de ses notes compte aussi. midi : la note de l'accord qui a été chantée.
  points.forEach((p, i) => {
    if (p.raison !== 'faux') return;
    for (const midi of notes[i].autres ?? []) {
      const q = pointerAir(trames, notes.map((n, k) => (k === i ? { ...n, midi } : n)), ignorees, options)[i];
      if (q.juste) { points[i] = { ...q, midi }; return; }
    }
  });
  return points.map((p, i) => exiger(p, trames, notes[i], options));
}

function pointerAir(trames, notes, ignorees, { retard = null, seuil = SEUIL }) {
  const marge = retard === null ? {} : { retardMin: Math.max(0, retard - 200), retardMax: retard + 250 };
  const options = { ...INDULGENT, ...marge, seuil };
  const r = noterLibre(trames, notes, options);
  const detail = expliquer(trames, notes, { ...options, retard: r.retard, decalage: r.decalage });
  // L'air bouge et la voix reste sur la même note : tomber juste au passage n'est pas suivre l'air.
  const tenues = notes.map((n) => hauteurTenue(trames, n, r.retard, seuil));
  let figee = false;
  notes.forEach((n, i) => {
    if (!i || tenues[i] === null || tenues[i - 1] === null) { figee = false; return; }
    const bouge = Math.abs(tenues[i] - tenues[i - 1]) >= 0.35;
    if (bouge) figee = false; else if (n.midi !== notes[i - 1].midi) figee = true;
    if (figee && r.justes[i]) { r.justes[i] = false; detail[i].raison = 'faux'; }
  });
  return notes.map((n, i) => ({ juste: r.justes[i], compte: n.duree >= COURTE && !ignorees.has(n), duree: n.duree, raison: r.justes[i] ? null : detail[i].raison, retard: r.retard }));
}

/** Passe une note bonne au niveau facile par les exigences du niveau choisi, et dit ce qui a manqué. */
function exiger({ retard: mesure, ...p }, trames, n, { retard = null, seuil = SEUIL, niveau = 0 }) {
  const cible = p.midi ?? n.midi;
  const tenue = hauteurTenue(trames, n, mesure, seuil);
  const e = tenue === null ? null : ecart(tenue, cible);
  const cote = e > 0 ? 'haut' : 'bas';
  if (!p.juste) return { ...p, defaut: p.raison === 'faux' && e !== null && Math.abs(e) > 0.5 ? cote : null };
  const { justesse, tenue: part } = EXIGENCES[niveau];
  if (!part || !p.compte) return { ...p, defaut: null };
  if (e === null || Math.abs(e) > justesse) return { ...p, juste: false, raison: 'exigence', defaut: e === null ? 'lachee' : cote };
  // Tenue autour de sa propre hauteur, pour ne pas punir un vibrato. Le retard mesuré peut être un peu court : on prend le plus favorable.
  const duree = Math.max(...[mesure, retard ?? mesure].map((d) => {
    const dedans = trames.filter((x) => x.t >= n.debut + d && x.t < n.debut + d + n.duree);
    return dedans.filter((x) => entendue(x, seuil) && Math.abs(ecart(x.midi, tenue)) <= 1).length / Math.max(1, dedans.length) * n.duree;
  }));
  return duree >= part * (n.duree - CONSONNES) ? { ...p, defaut: null } : { ...p, juste: false, raison: 'exigence', defaut: 'lachee' };
}

const RECUL_VOIX = 0.35; // la voix est moins précise que le piano : le monstre avance moins à chaque erreur
const TRES_JUSTE = 0.3; // demi-ton : sous cet écart, la note chantée vaut une attaque parfaite au piano

/** Combat chanté. Sans écouteurs, le micro entend aussi la musique et peut se tromper : on ne peut alors pas perdre. */
export function combatChante(total, { petit, ecouteurs, bonus = 0, pouvoirs = {}, rage = 1 }) {
  const c = new Combat(total, !petit && !!ecouteurs, bonus, pouvoirs, rage);
  c.recul = rage / Math.max(5, Math.ceil(c.total * RECUL_VOIX));
  return c;
}

/**
 * Juge la note i dès qu'elle est finie : { verdict, defaut }. verdict : 'critique', 'juste', 'faux', ou null si on ne peut rien en dire.
 * Une voix absente, couverte ou brouillée n'est jamais une faute, ni une note trop brève pour être bien entendue.
 * Une note presque juste, refusée par le niveau choisi, ne frappe pas le monstre, mais ne lui donne pas l'avantage.
 */
export function jugerNote(trames, notes, i, ignorees, options) {
  const p = pointer(trames, notes.slice(Math.max(0, i - 3), i + 1), ignorees, options).at(-1);
  const { defaut } = p;
  if (!p.compte) return { verdict: null, defaut: null };
  if (!p.juste) return { verdict: p.raison === 'faux' ? 'faux' : null, defaut };
  const { retard, seuil } = options;
  const tenue = hauteurTenue(trames, notes[i], retard, seuil);
  return { verdict: tenue !== null && Math.abs(ecart(tenue, p.midi ?? notes[i].midi)) < TRES_JUSTE ? 'critique' : 'juste', defaut: null };
}

/**
 * Une note chantée frappe comme une note jouée : très juste, elle vaut une attaque parfaite ;
 * une note longue se tient, donc elle frappe aussi pour sa tenue. Renvoie { special, critique, degats }.
 */
export function coupChante(combat, verdict, note) {
  const parfait = verdict === 'critique';
  const coup = combat.coup(parfait ? 0 : PARFAIT_MS + 1, note.duree, note);
  const tenue = coup.tenir ? combat.relache(note.duree, note.duree, parfait, note) : { mot: '', degats: 0 };
  return { special: coup.special, critique: coup.mot === 'critique' || tenue.mot === 'critique', parfait, degats: coup.degats + tenue.degats };
}

/** Bilan indulgent : terminer en chantant vaut une étoile. etoiles vaut null si la voix n'a pas pu être suivie. */
export function bilan(points) {
  const comptent = points.filter((p) => p.compte);
  const somme = (liste) => liste.reduce((s, p) => s + p.duree, 0);
  const total = somme(comptent) || 1;
  const part = somme(comptent.filter((p) => p.juste)) / total;
  const cause = (nom) => somme(comptent.filter((p) => p.raison === nom)) / total;
  const r = { justes: comptent.filter((p) => p.juste).length, total: comptent.length, part };
  if (cause('sautee') >= 0.49) return { ...r, etoiles: null, raison: 'sautee' };
  if (part < 0.5 && cause('silence') + cause('mesures') > 0.5) return { ...r, etoiles: null, raison: 'silence' };
  if (part < 0.5 && cause('flou') > 0.35 && cause('flou') >= cause('faux')) return { ...r, etoiles: null, raison: 'couverte' };
  return { ...r, etoiles: part >= 0.75 ? 3 : part >= 0.5 ? 2 : 1, raison: null };
}

/* ---------- Écran ---------- */

/**
 * options : chanson, profil, piano, son, reglages, garderReglages(), garderVoix(midi), surFin(etoiles), surRetour(),
 *   surSuite() facultatif : la chanson du monstre suivant, aventure facultatif : voir LecteurMorceau,
 *   melodies facultatif : { choix: [[clé, nom], …], voie, changer(clé) }, pour choisir la partie à chanter
 */
export class LecteurChant {
  constructor(racine, options) {
    Object.assign(this, options);
    this.racine = racine;
    this.micro = new Micro();
    this.micro.surPerte = () => { this.arreter(); this.accueil('Le micro s’est arrêté.'); };
    this.ecouteurs = new AbortController();
    this.jeu = null; // chanson en cours
    this.ecoute = null; // recherche de la hauteur en cours
    this.cleTempo = `${this.profil.id}|${this.chanson.id}`;
    // Le tempo choisi est retenu pour ce joueur et cette chanson. Au départ, les petits ont plus de temps.
    this.part = borner(this.reglages.tempos?.[this.cleTempo] ?? allure(this.chanson.id) * (this.profil.petit ? 0.75 : 1));
    this.monter();
    this.preparer();
    this.accueil();
    this.image = requestAnimationFrame(() => this.trame());
  }

  monter() {
    this.racine.innerHTML = `<main class="jeu chant">
      <header class="barre">
        <button class="rond" data-a="retour" aria-label="Retour">${ICONES.retour}</button>
        <h1>${esc(this.chanson.titre)}</h1>
        <span class="temoin" hidden>${ICONES.micro}<span>Le micro écoute</span></span>
        <span class="deplacer" hidden><button class="rond" data-a="reculer" aria-label="Phrase précédente">${ICONES.reculer}</button>
          <button class="rond" data-a="pause" aria-label="Pause">${ICONES.pause}</button>
          <button class="rond" data-a="avancer" aria-label="Phrase suivante">${ICONES.avancer}</button></span>
        <button class="rond" data-a="reprendre" aria-label="Recommencer" disabled>${ICONES.reprendre}</button>
      </header>
      ${Arene.html(this.aventure, this.profil)}${Arene.pointage(this.aventure, this.profil)}
      <div class="scene"><canvas role="img" aria-label="Mélodie et tracé de la voix"></canvas><div class="decompte" hidden></div><div class="voile" hidden></div></div>
      <div class="paroles"><p class="ligne-chant"></p><p class="ligne-suivante"></p></div>
    </main>`;
    this.$ = (s) => this.racine.querySelector(s);
    if (this.aventure) this.arene = new Arene(this.racine, this.aventure);
    this.canvas = this.$('canvas');
    this.c = this.canvas.getContext('2d');
    this.voile = this.$('.voile');
    const { signal } = this.ecouteurs;
    this.$('.chant').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.disabled) this.clic(b); }, { signal });
    this.$('.chant').addEventListener('change', (e) => this.regler(e.target), { signal });
    // Écran caché : le micro se ferme, pour ne jamais écouter à l'insu de la famille.
    const cacher = () => { if (!this.micro.ouvert && !this.jeu) return; this.arreter(); this.fermerMicro(); this.accueil(); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) cacher(); else this.garderAllume(); }, { signal });
    window.addEventListener('pagehide', cacher, { signal });
    this.observateur = new ResizeObserver(() => this.taille());
    this.observateur.observe(this.canvas);
    this.taille();
    this.garderAllume();
  }

  async garderAllume() {
    try { this.verrou = await navigator.wakeLock?.request('screen'); } catch { /* sans gravité */ }
    if (this.ecouteurs.signal.aborted) this.verrou?.release();
  }

  taille() {
    const r = this.canvas.getBoundingClientRect();
    const d = Math.min(window.devicePixelRatio || 1, 2);
    this.L = r.width;
    this.H = r.height;
    this.canvas.width = Math.round(r.width * d);
    this.canvas.height = Math.round(r.height * d);
    this.c.setTransform(d, 0, 0, d, 0, 0);
  }

  get voix() { return this.profil.voix; }
  get fantome() { return this.aventure?.fantome ?? null; }
  /** Vitesse de la musique. Un duel se chante à celle du fantôme. */
  get vitesse() { return this.fantome ? this.fantome.vitesse / 100 : this.part; }
  /** Vitesse qui compte pour l'or : la plus lente depuis le début du combat. */
  get vitesseCombat() { return Math.min(this.vitesse, this.plusLent ?? Infinity); }
  /** Rang dans EXIGENCES. Un duel se chante au niveau du fantôme. Pour les petits, ou sans écouteurs, toujours facile. */
  get niveau() {
    if (this.fantome) return this.fantome.niveau ?? 0;
    return this.profil.petit || !this.reglages.ecouteurs ? 0 : this.reglages.exigences?.[this.profil.id] ?? 0;
  }
  htmlNiveau() {
    if (this.profil.petit || this.fantome) return '';
    const or = (i) => (this.aventure && i ? ` (or × ${String(OR_NIVEAU[i]).replace('.', ',')})` : '');
    return `<label>Niveau <select name="niveau" ${this.reglages.ecouteurs ? '' : 'disabled'}>${EXIGENCES.map((e, i) => `<option value="${i}" ${i === this.niveau ? 'selected' : ''}>${e.nom}${or(i)}</option>`).join('')}</select></label>`;
  }
  /** Temps battus à la minute, comme sur un métronome. */
  get battements() { return Math.round(60000 / this.pulsation); }
  htmlTempo() {
    return this.fantome ? '' : `<span class="tempo" role="group" aria-label="Tempo">Tempo
      <button class="rond" data-a="tempo-moins" aria-label="Moins vite" ${this.part <= TEMPO.min ? 'disabled' : ''}>−</button><output>${this.battements}</output>
      <button class="rond" data-a="tempo-plus" aria-label="Plus vite" ${this.part >= TEMPO.max ? 'disabled' : ''}>+</button></span>`;
  }

  /** Change le tempo d'un cran. En pause, la chanson commencée continue au nouveau tempo, avec ses notes déjà pointées. */
  changerTempo(pas) {
    if (this.fantome) return;
    const avant = this.part;
    this.part = borner(this.part + pas);
    this.reglages.tempos = { ...this.reglages.tempos, [this.cleTempo]: this.part };
    this.garderReglages();
    const { jeu } = this;
    if (!jeu) { this.preparer(); return; }
    const k = avant / this.part;
    for (const n of new Set([...this.notes, ...this.accompagnement, ...this.air])) { n.debut *= k; n.duree *= k; }
    for (const nom of ['ms', 'duree', 'pulsation']) this[nom] *= k;
    // Ce qui a été entendu à l'autre tempo est déjà pointé ; son retard reste bon.
    jeu.trames = [];
    this.trace = [];
    jeu.pause = this.lignes[jeu.ligne][0].debut;
    this.plusLent = Math.min(this.plusLent ?? 1.5, avant, this.part);
  }
  /** Retard de la voix sur la musique, mesuré pendant les chansons et gardé pour l'appareil. */
  get retard() { return this.reglages.retards?.[this.reglages.ecouteurs ? 'ecouteurs' : 'haut'] ?? RETARD; }

  /** Met la chanson au ton de la voix et à la vitesse choisie ; tout est ensuite en millisecondes. */
  preparer() {
    const c = transposer(this.chanson, this.voix);
    this.ms = 60000 / (c.bpm * this.vitesse);
    const enMs = (n) => ({ ...n, debut: n.debut * this.ms, duree: n.duree * this.ms });
    this.lignes = c.lignes.map((l) => l.map(enMs));
    this.notes = this.lignes.flat();
    this.accompagnement = c.accompagnement.map(enMs);
    this.air = c.air?.map(enMs) ?? this.notes; // ce que l'application joue pour guider : l'air au complet, accords compris
    this.duree = c.longueur * this.ms;
    const m = c.mesures.at(-1);
    this.pulsation = (m.den === 8 ? 1.5 : 1) * this.ms;
    this.compte = m.num === 3 ? 3 : 4;
    this.ignorees = this.reglages.ecouteurs ? new Set() : doublees(this.notes, this.accompagnement);
    const hauteurs = this.notes.map((n) => n.midi);
    this.bas = Math.min(...hauteurs) - 3;
    this.haut = Math.max(...hauteurs) + 3;
    this.trace = [];
    this.points = new Map(); // note → bilan de la note
    this.montrerParoles(0);
  }

  /* Voiles */

  montrer(html, classe = '') { this.voile.className = `voile ${classe}`; this.voile.innerHTML = html; this.voile.hidden = false; }
  cacher() { this.voile.hidden = true; this.voile.innerHTML = ''; }

  accueil(message = '') {
    this.engager(false);
    const connue = Number.isFinite(this.voix);
    const { melodies } = this;
    this.montrer(`<div class="accueil-chant">
      ${message ? `<p class="avis-chant" role="alert">${esc(message)}</p>` : ''}
      ${connue ? `<div class="rang"><button class="gros second" data-a="ecouter" aria-label="Écouter la chanson">${ICONES.haut}</button>
        <button class="gros" data-a="chanter" aria-label="Chanter">${ICONES.micro}</button></div>
        <p>Écoute la chanson, ou chante-la.</p>
        ${this.annonceCombat()}
        ${this.chanson.histoire ? `<p class="discret-chant histoire">${esc(this.chanson.histoire)}</p>` : ''}
        <button class="principal" data-a="apprendre">Apprendre phrase par phrase</button>`
    : `<button class="gros" data-a="hauteur" aria-label="Trouver ma voix">${ICONES.micro}</button>
        <p>Trouvons d’abord ta voix.<br>Chante un long « la », sans forcer.</p>`}
      <div class="rang options-chant">
        <label><input type="checkbox" name="ecouteurs" ${this.reglages.ecouteurs ? 'checked' : ''}> J’ai des écouteurs</label>
        ${this.htmlTempo()}
        ${this.htmlNiveau()}
        <label><input type="checkbox" name="garder" ${this.garderEssai ? 'checked' : ''}> Enregistrer mon essai</label>
        ${melodies?.choix.length > 1 ? `<label>Je chante <select name="melodie">${melodies.choix.map(([v, n]) => `<option value="${v}" ${v === melodies.voie ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` : ''}
        ${this.micro.choix.length > 1 ? `<label>Micro <select name="micro"><option value="">Automatique</option>${this.micro.choix.map((m) => `<option value="${esc(m.id)}" ${m.id === this.reglages.micro ? 'selected' : ''}>${esc(m.nom)}</option>`).join('')}</select></label>` : ''}
        ${connue ? '<button class="simple" data-a="hauteur">Changer ma hauteur</button>' : ''}
      </div>
      <p class="discret-chant">${this.niveau ? 'Il faut chanter plus juste et tenir chaque note jusqu’au bout.' : this.reglages.ecouteurs ? 'Branche tes écouteurs là où sort la musique. L’air joue doucement pour te guider.' : 'Sans écouteurs, la musique joue moins fort pour laisser entendre ta voix.'} ${this.garderEssai ? 'Ta voix sera enregistrée sur cet appareil. Rien n’est envoyé.' : 'Ta voix n’est ni enregistrée ni envoyée.'}</p>
    </div>`);
    this.$('[data-a=reprendre]').disabled = true;
  }

  regler({ name, checked, value }) {
    if (name === 'ecouteurs') { this.reglages.ecouteurs = checked; this.garderReglages(); }
    if (name === 'niveau') { this.reglages.exigences = { ...this.reglages.exigences, [this.profil.id]: Number(value) }; this.garderReglages(); }
    if (name === 'garder') this.garderEssai = checked;
    if (name === 'melodie') { this.melodies.changer(value); return; }
    if (name === 'micro') { this.reglages.micro = value; this.garderReglages(); this.fermerMicro(); }
    this.accueil();
  }

  clic(b) {
    this.son.reveiller();
    switch (b.dataset.a) {
      case 'retour': return this.surRetour();
      case 'hauteur': return this.trouverHauteur();
      case 'chanter': return this.demarrer(true);
      case 'ralentir': this.changerTempo(-0.2); return this.demarrer(true);
      case 'tempo-moins': case 'tempo-plus': {
        this.changerTempo(b.dataset.a === 'tempo-plus' ? 0.1 : -0.1);
        if (this.jeu) this.montrerPause(); else this.accueil();
        this.$(`[data-a=${b.dataset.a}]:not(:disabled)`)?.focus();
        return undefined;
      }
      case 'suite': return this.surSuite();
      case 'lancer-defi': return this.aventure.surDefier();
      case 'apprendre': return this.apprendre();
      case 'ecouter': return this.demarrer(false);
      case 'pause': return this.jeu?.pause === undefined ? this.pauser() : this.aller(this.jeu.ligne);
      case 'reculer': return this.sauter(-1);
      case 'avancer': return this.sauter(1);
      case 'phrase': return this.aller(Number(b.dataset.i));
      case 'garder': return this.garderFichier(b);
      case 'reprendre': this.arreter(); this.preparer(); return this.accueil();
      default: return undefined;
    }
  }

  async garderFichier(bouton) {
    const { prise, zero, trames, details } = this.essai;
    bouton.disabled = true;
    telecharger(await composerEssai({ prise: await prise, zero, trames, ...details }), `essai-${this.chanson.id}`);
    bouton.textContent = 'Enregistrement gardé';
  }

  async ouvrirMicro() {
    if (this.enAttente) return false;
    this.enAttente = true;
    try { await this.micro.ouvrir(this.son.ctx, this.reglages.micro); } catch (e) { if (!this.ferme) this.accueil(e.message); return false; } finally { this.enAttente = false; }
    // L'écran a pu être quitté pendant que le navigateur demandait la permission.
    if (this.ferme || document.hidden) { this.fermerMicro(); return false; }
    this.$('.temoin').hidden = false;
    return true;
  }
  fermerMicro() { this.micro.fermer(); this.ecoute = null; const t = this.$('.temoin'); if (t) t.hidden = true; }

  /* Hauteur de la voix */

  async trouverHauteur() {
    if (!await this.ouvrirMicro()) return;
    this.montrer(`<div class="accueil-chant"><p class="grand-la">« laaaaa »</p><div class="jauge" role="progressbar" aria-label="Voix entendue"><i></i></div><p>Tiens la note jusqu’au bout.</p></div>`);
    this.$('[data-a=reprendre]').disabled = false;
    this.ecoute = { justes: [], depuis: performance.now() };
  }

  chercherHauteur(trame, t) {
    const e = this.ecoute;
    if (entendue(trame, SEUIL)) e.justes.push(trame.midi);
    const assez = 75;
    const jauge = this.$('.jauge i');
    if (jauge) jauge.style.transform = `scaleX(${Math.min(1, e.justes.length / assez)})`;
    if (e.justes.length >= assez) {
      this.ecoute = null;
      this.garderVoix(Math.round(centile(e.justes, 0.5) * 10) / 10);
      this.son.bravo();
      this.preparer();
      this.accueil(`Ta note : ${nomNote(Math.round(this.voix))}. La chanson est à ta hauteur.`);
    } else if (t - e.depuis > 12000) {
      this.ecoute = null;
      this.accueil('Je n’ai pas bien entendu. Approche-toi du micro et recommence.');
    }
  }

  /* Musique */

  force() { return this.reglages.volume * (this.reglages.ecouteurs || !this.jeu?.chante ? 1 : 0.6); }

  jouer(on, n, melodie = false) {
    const force = melodie ? (this.jeu.chante ? 50 : 78) * this.reglages.volume : (n.velocite ?? 50) * this.force();
    // piano.sortie est vide quand l'application joue elle-même les touches du clavier.
    if (this.reglages.sonTablette || !this.piano.sortie) this.son.jouer(on, n.midi, melodie ? force : force * 1.3, 0, `${melodie ? 'melodie' : 'accompagnement'}:${n.midi}`);
    else this.piano.jouer(on, n.midi, force, melodie ? VOIES.mains : VOIES.accompagnement);
  }

  /** Note de départ, assez riche pour un petit haut-parleur même si la voix est grave. */
  donnerDepart(on) {
    const { midi } = this.lignes[this.jeu.depart][0];
    for (const m of midi < 57 ? [midi, midi + 12] : [midi]) this.son.jouer(on, m, 95, 0, `depart:${m}`);
    if (!this.reglages.sonTablette && this.piano.sortie) this.piano.jouer(on, midi, 85, VOIES.mains);
  }

  /** Une phrase à la fois : l'application la joue, puis la personne la chante seule. */
  async apprendre() {
    if (!await this.ouvrirMicro()) return;
    this.preparer();
    this.engager(false);
    this.cacher();
    this.lancer(false, { ligne: 0, essai: 0, texte: 'Écoute…' });
  }

  async demarrer(chante) {
    // Sans écouteurs, le micro entend aussi la musique : le duel ne serait pas juste.
    if (chante && this.fantome && !this.reglages.ecouteurs) { this.accueil('Pour un défi, mets des écouteurs et coche « J’ai des écouteurs ».'); return; }
    if (chante && !await this.ouvrirMicro()) return;
    if (!chante) this.fermerMicro();
    this.preparer();
    this.engager(chante);
    this.cacher();
    this.lancer(chante);
  }

  /* ---------- Aventure : la chanson est un monstre ---------- */

  annonceCombat() {
    if (!this.aventure) return '';
    const { monstre: { dessin, nom }, fantome } = this.aventure;
    if (fantome) return `<p class="annonce-combat"><b>👻</b> Le fantôme de ${esc(fantome.nom)} t’attend : ${fantome.score} dégâts à dépasser.${this.reglages.ecouteurs ? '' : ' Mets des écouteurs pour l’affronter.'}</p>`;
    const regle = this.profil.petit || this.reglages.ecouteurs ? 'Chaque note juste le frappe.' : 'Combat doux. Avec des écouteurs, il riposte et laisse tout son or.';
    return `<p class="annonce-combat"><b>${esc(dessin)}</b> ${esc(nom)} t’attend ! ${regle}</p>`;
  }

  /** Part de la chanson déjà chantée juste ; ce qui n'est pas encore jugé ne compte pas. */
  partJuste() { return bilan(this.notes.map((n) => this.points.get(n) ?? { juste: false, compte: n.duree >= COURTE, duree: n.duree, raison: 'attente' })).part; }

  /** On se bat seulement en chantant la chanson complète. Le même combat continue après une pause. */
  engager(oui) {
    if (!this.arene) return;
    const { bonus, pouvoirs, rage } = this.aventure;
    this.comptees = this.notes.filter((n) => n.duree >= COURTE && !this.ignorees.has(n));
    this.combat = oui ? combatChante(this.comptees.length, { petit: this.profil.petit, ecouteurs: this.reglages.ecouteurs, bonus, pouvoirs, rage }) : null;
    this.geant = oui ? new Geant(this.aventure.monstre.dessin, this.profil.petit) : null;
    this.ambiance = oui ? Ambiance.pour(this.aventure.element, { calme: matchMedia('(prefers-reduced-motion: reduce)').matches }) : null;
    this.suiteCritiques = 0;
    this.plusLent = null; // le tempo le plus lent de ce combat, s'il a changé en route : c'est lui qui compte pour l'or
    this.arene.preparer(this.combat, () => ({ etoiles: etoilesContinues(this.partJuste(), SEUILS.voix), vitesse: this.combat?.feroce ? this.vitesseCombat : null, exigence: this.niveau }));
    this.duel = this.fantome && this.combat?.feroce ? { affiche: '' } : null;
    this.$('.pointage').hidden = !this.duel;
    this.montrerDuel(0);
  }

  /** Mon pointage, sur la même échelle que celui du fantôme : une mélodie a moins de notes qu'un morceau à deux mains. */
  get score() { return Math.round((this.combat.score * this.fantome.forces.length) / Math.max(1, this.comptees.length)); }

  /** Le fantôme marque ses points à mesure que la chanson avance. */
  montrerDuel(t) {
    const d = this.duel;
    if (!d) return;
    const passees = this.comptees.filter((n) => n.debut + n.duree <= t).length;
    const [moi, lui] = [this.score, Math.round(partGagnee(this.fantome.forces, passees / Math.max(1, this.comptees.length)) * 10)];
    if (d.affiche === `${moi}/${lui}`) return;
    d.affiche = `${moi}/${lui}`;
    this.$('[data-moi]').textContent = moi;
    this.$('[data-lui]').textContent = lui;
    this.$('.pointage').classList.toggle('devant', moi > lui);
  }

  finirDuel() {
    if (!this.duel) return '';
    const { nom, score } = this.fantome;
    const moi = this.score;
    this.$('[data-moi]').textContent = moi;
    this.$('[data-lui]').textContent = score;
    return Arene.issueDuel(nom, moi, score, this.aventure.finDuel(moi));
  }

  /** Juge les notes dès qu'elles sont finies, retard de la voix compris. Renvoie true si le monstre a gagné. */
  combattre(t) {
    const j = this.jeu;
    const retard = j.retard ?? this.retard;
    const connu = j.retard !== null || Number.isFinite(this.reglages.retards?.[this.reglages.ecouteurs ? 'ecouteurs' : 'haut']);
    for (; j.jugees < this.notes.length; j.jugees++) {
      const n = this.notes[j.jugees];
      if (t < n.debut + n.duree + retard + JUGEMENT) return false;
      const recentes = j.trames.filter((x) => x.t > t - 8000);
      const { verdict, defaut } = jugerNote(recentes, this.notes, j.jugees, this.ignorees, { retard, seuil: seuilDe(j.trames), niveau: this.niveau });
      // Tant que le retard de l'appareil n'est pas mesuré, la première phrase ne peut pas compter contre la personne.
      if (verdict && (verdict !== 'faux' || connu || j.jugees >= this.lignes[0].length)) this.frapper(verdict, n, defaut);
      else if (!verdict && defaut) this.arene.animer('esquive', `${RATEES[defaut]} !`);
      if (this.combat.perdu) { this.perdre(); return true; }
    }
    return false;
  }

  frapper(verdict, n, defaut) {
    const { combat, arene, geant } = this;
    const maintenant = performance.now();
    if (verdict === 'faux') {
      const recus = combat.erreur();
      this.suiteCritiques = 0;
      arene.riposter(RATEES[defaut] ?? 'Fausse note');
      if (combat.feroce && combat.aide !== 'pare') geant.reagir('riposte', maintenant);
      if (recus) arene.degats(recus, 'heros');
    } else {
      const { special, critique, parfait, degats } = coupChante(combat, verdict, n);
      const fort = special || critique;
      arene.animer(fort ? 'special' : 'touche', !combat.feroce ? '' : special ? 'Coup spécial !' : critique ? 'COUP CRITIQUE !' : parfait ? 'Parfait !' : 'Juste !');
      arene.degats(degats, 'monstre', fort);
      if (fort) {
        this.suiteCritiques += 1;
        const { mot, montrer, tonnerre } = declencher(this.aventure.eclats, special, critique);
        geant.critique(this.xIci, this.yDe(n.midi), maintenant, mot ?? (special ? 'COUP SPÉCIAL !' : 'COUP CRITIQUE !'), this.suiteCritiques, montrer);
        // Sans écouteurs, le micro prendrait le tonnerre pour la voix.
        if (tonnerre && this.reglages.ecouteurs) this.son.tonnerre(tonnerre);
      } else { this.suiteCritiques = 0; geant.reagir('touche', maintenant); }
      const { attaque } = this.aventure.aides ?? {};
      if (attaque && assaille(combat.serie)) geant.assaut(attaque, maintenant);
    }
    arene.montrerVie();
  }

  /** Le héros n'a plus de vie : rien n'est noté, on recommence. */
  perdre() {
    this.arreter();
    this.montrer(`<div class="resultat">${this.arene.perdre()}
      ${this.part <= TEMPO.min || this.fantome ? '' : '<button class="ligne" data-a="ralentir"><b>🐢</b> Plus lentement</button>'}
      <button class="ligne" data-a="apprendre">${ICONES.micro} Apprendre phrase par phrase</button>
      <div class="rang"><button class="gros" data-a="chanter" aria-label="Recommencer le combat">${ICONES.reprendre}</button></div></div>`);
  }

  /* Pause et choix d'un endroit : on repart toujours au début d'une phrase, avec sa note de départ et un décompte. */

  /** Ce qui vient d'être chanté est pointé, sauf la phrase interrompue, qu'on reprendra. */
  pauser() {
    const { jeu } = this;
    if (!jeu || jeu.pause !== undefined) return;
    const t = performance.now() - jeu.zero;
    if (jeu.chante && !jeu.lecon) while (jeu.pointees < this.lignes.length && t > this.finLigne(jeu.pointees)) this.pointerLigne(jeu.pointees++);
    jeu.pause = t;
    jeu.prise?.oublier(); // un enregistrement coupé ne servirait pas
    jeu.prise = null;
    this.taire();
    this.micro.taire(true);
    this.$('.temoin').hidden = true;
    this.$('.decompte').hidden = true;
    this.montrerParoles(jeu.ligne);
    this.montrerPause();
  }

  montrerPause() {
    const { ligne } = this.jeu;
    const texte = (l) => l.map((n) => n.texte + (n.finMot ? ' ' : '')).join('');
    this.$('[data-a=pause]').innerHTML = ICONES.jouer;
    this.$('[data-a=pause]').setAttribute('aria-label', 'Continuer');
    this.montrer(`<div class="pause-chant"><button class="gros" data-a="pause" aria-label="Continuer">${ICONES.jouer}</button>
      <p>Choisis une phrase, ou continue.</p>${this.htmlTempo()}
      <div class="phrases">${this.lignes.map((l, i) => `<button data-a="phrase" data-i="${i}" aria-pressed="${i === ligne}">${esc(texte(l))}</button>`).join('')}</div></div>`);
    this.$('.phrases [aria-pressed=true]').scrollIntoView({ block: 'center' });
  }

  /** Phrase voisine. Bien avancé dans une phrase, reculer revient d'abord à son début. */
  sauter(pas) {
    const { jeu } = this;
    if (!jeu) return;
    const t = jeu.pause ?? performance.now() - jeu.zero;
    const dedans = pas < 0 && t > this.lignes[jeu.ligne][0].debut + 1500;
    const i = Math.min(this.lignes.length - 1, Math.max(0, jeu.ligne + (dedans ? 0 : pas)));
    if (jeu.pause === undefined) { this.aller(i); return; }
    jeu.ligne = i;
    if (jeu.lecon) jeu.lecon.ligne = i;
    jeu.pause = this.lignes[i][0].debut;
    this.montrerParoles(i);
    this.montrerPause();
  }

  aller(i) {
    const { jeu } = this;
    if (!jeu) return;
    if (jeu.pause === undefined && jeu.chante && !jeu.lecon) {
      const t = performance.now() - jeu.zero;
      while (jeu.pointees < i && t > this.finLigne(jeu.pointees)) this.pointerLigne(jeu.pointees++);
    }
    jeu.prise?.oublier();
    this.taire();
    this.cacher();
    this.micro.taire(false);
    this.$('.temoin').hidden = !this.micro.ouvert;
    if (jeu.lecon) { this.lancer(false, { ligne: i, essai: 0, texte: 'Écoute…' }); return; }
    // Ce qu'on va rechanter remplace ce qui était pointé ; le reste est gardé.
    const refaites = this.lignes.slice(i).flat();
    refaites.forEach((n) => this.points.delete(n));
    this.combat?.oublier(refaites);
    this.lancer(jeu.chante, null, i);
    const avant = this.jeu.de - 200;
    this.jeu.trames = jeu.trames.filter((x) => x.t < avant);
    this.jeu.retard = jeu.retard;
  }

  taire() { this.piano.toutCouper(); this.son.toutCouper(); }

  /** lecon : { ligne, essai, texte } pour une seule phrase, sans accompagnement ; sinon la chanson à partir de la phrase « depart ». */
  lancer(chante, lecon = null, depart = lecon?.ligne ?? 0) {
    const phrase = lecon && this.lignes[lecon.ligne];
    const de = phrase || depart ? this.lignes[depart][0].debut : 0;
    const fin = phrase ? this.finLigne(lecon.ligne) : this.duree;
    const evenements = [];
    const ajouter = (n, melodie) => { evenements.push({ t: n.debut, on: true, n, melodie }, { t: n.debut + n.duree * 0.96, on: false, n, melodie }); };
    if (!lecon) this.accompagnement.forEach((n) => ajouter(n, false));
    // Avec des écouteurs, le micro n'entend pas l'air : on peut le jouer doucement pour guider la voix.
    if (!chante || this.reglages.ecouteurs) (phrase ?? this.air).forEach((n) => ajouter(n, true));
    // Une note déjà commencée à cet endroit ne se joue pas.
    const entendus = evenements.filter((e) => e.n.debut >= de - 1);
    // À la même heure, on relâche avant de rejouer.
    entendus.sort((a, b) => a.t - b.t || a.on - b.on);
    // En apprenant, on vient d'entendre la phrase : pas de note de départ, et un décompte plus court.
    const compte = lecon ? (chante ? 2 * this.pulsation : 700) : this.compte * this.pulsation;
    const reference = chante && !lecon;
    this.jeu = { chante, lecon, depart, de, fin, reference, zero: performance.now() + (reference ? REFERENCE : 0) + compte + 100 - de, compte, evenements: entendus, k: 0, trames: [], sonnent: new Map(), retard: null, ligne: depart, pointees: depart, jugees: this.lignes.slice(0, depart).flat().length };
    this.$('.deplacer').hidden = false;
    this.$('[data-a=pause]').innerHTML = ICONES.pause;
    this.$('[data-a=pause]').setAttribute('aria-label', 'Pause');
    this.montrerParoles(depart);
    this.trace = [];
    this.essai = null;
    if (chante && !lecon && !depart && this.garderEssai) this.jeu.prise = enregistrer(this.micro.flux);
    if (reference) this.donnerDepart(true);
    if (lecon) this.consigner(lecon.texte);
    this.$('[data-a=reprendre]').disabled = false;
  }

  arreter() {
    this.ecoute = null;
    if (!this.jeu) return;
    this.jeu.prise?.oublier();
    this.jeu = null;
    this.taire();
    this.micro.taire(false);
    this.$('.deplacer').hidden = true;
    this.$('.decompte').hidden = true;
  }

  avancer(maintenant, mesures) {
    const j = this.jeu;
    const t = maintenant - j.zero;
    if (j.reference && !j.lache && t >= j.de - j.compte - 100) { j.lache = true; this.donnerDepart(false); }
    while (j.k < j.evenements.length && j.evenements[j.k].t <= t) {
      const { on, n, melodie } = j.evenements[j.k++];
      this.jouer(on, n, melodie);
      if (!melodie) { if (on) j.sonnent.set(n.midi, n); else j.sonnent.delete(n.midi); }
    }
    const d = this.$('.decompte');
    d.hidden = t >= j.de || (j.reference && t < j.de - j.compte) || (j.lecon && !j.chante);
    if (!d.hidden) d.textContent = Math.max(1, Math.ceil((j.de - t) / this.pulsation));
    if (!j.lecon) this.consigner(j.reference && t < j.de - j.compte ? `♪ Écoute ta note : ${nomNote(this.lignes[j.depart][0].midi)}` : '');
    for (const mesure of j.chante ? mesures : []) {
      const quand = mesure.t - j.zero;
      if (quand < j.de - 200) continue;
      const trame = { ...ecarter(mesure, this.voix, this.reglages.ecouteurs ? [] : [...j.sonnent.keys()]), t: quand };
      j.trames.push(trame);
      const chantee = quand - this.retard;
      const cible = this.noteA(chantee);
      // Une autre note de l'accord est bonne aussi.
      const vise = cible && trame.midi !== null ? [cible.midi, ...(cible.autres ?? [])].reduce((a, b) => (Math.abs(ecart(trame.midi, b)) < Math.abs(ecart(trame.midi, a)) ? b : a)) : null;
      this.trace.push({ t: chantee, midi: vise !== null && entendue(trame, SEUIL) ? vise + ecart(trame.midi, vise) : null, juste: vise !== null && Math.abs(ecart(trame.midi, vise)) <= 1 });
    }
    // Pendant le décompte, on montre déjà la phrase où l'on repart.
    const i = this.lignes.findIndex((l) => Math.max(t, j.de) < l.at(-1).debut + l.at(-1).duree);
    if (!j.lecon && i >= 0 && i !== j.ligne) { j.ligne = i; this.montrerParoles(i); }
    this.suivreSyllabe(t);
    if (j.chante && !j.lecon) while (j.pointees < this.lignes.length && t > this.finLigne(j.pointees) + this.attente) this.pointerLigne(j.pointees++);
    if (this.combat && j.chante && this.combattre(t)) return;
    this.montrerDuel(t - this.retard);
    if (t > j.fin + (j.chante ? Math.max(TRAINE, this.attente) : j.lecon ? 150 : TRAINE)) { if (j.lecon) this.suivreLecon(); else this.terminer(); }
  }

  /** Temps à laisser après une ligne pour que la fin de la voix arrive, retard compris. */
  get attente() { return Math.max(600, this.retard + 300); }
  finLigne(i) { const n = this.lignes[i].at(-1); return n.debut + n.duree; }
  noteA(t) { return this.notes.find((n) => t < n.debut + n.duree) ?? null; }

  pointerLigne(i) {
    const notes = this.lignes[i];
    const { jeu } = this;
    // En apprenant, une phrase seule ne suffit pas toujours : on garde alors le dernier retard connu.
    const faites = this.jeu.lecon ? notes : this.lignes.slice(0, i + 1).flat();
    const seuil = seuilDe(jeu.trames);
    const r = mesurerRetard(jeu.trames, faites, { seuil });
    if (r.part >= 0.6) {
      jeu.retard = r.retard;
      if (faites.length >= 8) { this.reglages.retards = { ...this.reglages.retards, [this.reglages.ecouteurs ? 'ecouteurs' : 'haut']: r.retard }; this.retenu = true; }
    }
    pointer(jeu.trames, notes, this.ignorees, { retard: jeu.retard, seuil, niveau: jeu.lecon ? 0 : this.niveau }).forEach((p, k) => this.points.set(notes[k], p));
  }

  /** Après l'exemple, c'est à la personne ; après son essai, on refait la phrase ou on passe à la suivante. */
  suivreLecon() {
    const { chante, lecon: { ligne, essai } } = this.jeu;
    if (!chante) {
      this.lignes[ligne].forEach((n) => this.points.delete(n));
      this.lancer(true, { ligne, essai, texte: 'À toi !' });
      return;
    }
    this.pointerLigne(ligne);
    const reussi = bilan(this.lignes[ligne].map((n) => this.points.get(n))).part >= 0.5;
    if (!reussi && essai < REPRISES) { this.lancer(false, { ligne, essai: essai + 1, texte: 'Presque ! Écoute encore…' }); return; }
    if (reussi) this.son.tic(true);
    if (ligne + 1 < this.lignes.length) { this.lancer(false, { ligne: ligne + 1, essai: 0, texte: reussi ? 'Bravo ! Écoute la suite…' : 'On continue. Écoute…' }); return; }
    this.arreter();
    this.son.bravo();
    this.preparer();
    this.accueil('Tu as chanté toutes les phrases. Essaie la chanson au complet !');
  }

  terminer() {
    const { chante, pointees, prise, trames, zero, retard } = this.jeu;
    if (prise) {
      this.jeu.prise = null;
      const notes = this.notes.map((n) => [Math.round(n.debut), Math.round(n.duree), n.midi, n.texte]);
      this.essai = { prise: prise.finir(), zero, trames, details: { genre: 'chanson', chanson: this.chanson.id, ms: this.ms, voix: this.voix, ecouteurs: this.reglages.ecouteurs, retard, notes, micro: this.micro.details } };
    }
    if (chante) for (let i = pointees; i < this.lignes.length; i++) this.pointerLigne(i);
    this.arreter();
    if (this.retenu) { this.retenu = false; this.garderReglages(); }
    if (!chante) { this.preparer(); this.accueil(); return; }
    // Les phrases sautées ne donnent pas d'étoiles, mais ne comptent pas comme mal chantées.
    const r = bilan(this.notes.map((n) => this.points.get(n) ?? { juste: false, compte: n.duree >= COURTE, duree: n.duree, raison: 'sautee' }));
    const avant = this.precedent;
    this.precedent = r.justes;
    this.geant?.reagir(r.etoiles ? 'vaincu' : 'fuite', performance.now());
    const vrai = r.etoiles && this.combat?.feroce;
    const trace = vrai ? { s: this.combat.trace(this.comptees), v: Math.round(this.vitesseCombat * 100), n: this.niveau } : null;
    const butin = this.combat ? this.arene.finir(r.etoiles, { trace, duel: () => this.finirDuel() }) : ''; // avant de noter les étoiles
    if (r.etoiles) { this.surFin?.(r.etoiles); this.son.bravo(); }
    const message = { sautee: 'Chante-la au complet pour les gagner.', silence: 'Je n’ai presque pas entendu ta voix. Approche-toi du micro et recommence.',
      couverte: this.reglages.ecouteurs ? 'Le micro entend mal ta voix. Approche-toi, ou cherche un coin plus calme.' : 'La musique couvre ta voix. Des écouteurs aideraient, ou approche-toi du micro.' }[r.raison];
    const defauts = Object.entries(RATEES).map(([cle, nom]) => [nom.toLowerCase(), [...this.points.values()].filter((p) => p.compte && p.defaut === cle).length]).filter(([, k]) => k);
    this.montrer(`<div class="resultat">
      ${r.etoiles ? `${etoiles(r.etoiles)}${this.profil.petit ? '' : `<p>${r.justes} note${r.justes > 1 ? 's' : ''} juste${r.justes > 1 ? 's' : ''} sur ${r.total}${r.justes > avant ? `, ${avant} la dernière fois` : ''}</p>${defauts.length ? `<p class="defauts">${defauts.map(([nom, k]) => `${nom} : ${k}`).join(' · ')}</p>` : ''}`}` : `<p class="avis-chant">Belle chanson ! Pas d’étoiles cette fois :<br>${message}</p>`}
      ${butin}
      ${vrai && this.aventure.surDefier ? '<button class="ligne" data-a="lancer-defi"><b>✉️</b> Défier quelqu’un sur ce morceau</button>' : ''}
      <div class="rang"><button class="gros second" data-a="reprendre" aria-label="Rechanter">${ICONES.reprendre}</button>
      <button class="gros" data-a="${butin && r.etoiles && this.surSuite ? 'suite' : 'retour'}" aria-label="Continuer">${ICONES.jouer}</button></div>
      ${r.part < 0.75 ? `<div class="rang"><button class="principal" data-a="apprendre">Apprendre phrase par phrase</button>
        ${['silence', 'sautee'].includes(r.raison) ? '' : '<button class="simple" data-a="hauteur">Trop haut ou trop bas ?</button>'}</div>` : ''}
      ${this.essai ? '<div class="rang"><button class="simple" data-a="garder">Garder l’enregistrement</button></div>' : ''}</div>`);
  }

  /* Paroles */

  montrerParoles(i) {
    const mots = (l) => l.map((n, k) => `<span data-k="${k}">${esc(n.texte)}</span>${n.finMot ? ' ' : ''}`).join('');
    this.ligne = this.lignes[i];
    this.$('.ligne-chant').innerHTML = mots(this.ligne);
    this.$('.ligne-suivante').textContent = (this.lignes[i + 1] ?? []).map((n) => n.texte + (n.finMot ? ' ' : '')).join('');
    this.syllabes = [...this.racine.querySelectorAll('.ligne-chant span')];
    this.consigne = '';
  }

  /** Remplace la ligne suivante par une consigne, le temps de la note de départ. */
  consigner(texte) {
    if (texte === this.consigne) return;
    if (texte) this.$('.ligne-suivante').textContent = texte; else this.montrerParoles(this.jeu.ligne);
    this.$('.ligne-suivante').classList.toggle('consigne', !!texte);
    this.consigne = texte;
  }

  suivreSyllabe(t) {
    let courante = -1;
    this.ligne.forEach((n, k) => { if (t >= n.debut && n.texte) courante = k; });
    if (this.marquee === courante && this.marqueeDans === this.ligne) return;
    this.marquee = courante;
    this.marqueeDans = this.ligne;
    this.syllabes.forEach((s, k) => { s.className = k < courante ? 'dite' : k === courante ? 'ici' : ''; });
  }

  /* Dessin */

  trame() {
    if (this.ferme) return;
    this.image = requestAnimationFrame(() => this.trame());
    const maintenant = performance.now();
    const mesures = this.micro.ouvert && (this.ecoute || (this.jeu?.chante && this.jeu.pause === undefined)) ? this.micro.mesurer(maintenant) : [];
    for (const m of mesures) if (this.ecoute) this.chercherHauteur(m, maintenant);
    if (this.jeu && this.jeu.pause === undefined) this.avancer(maintenant, mesures);
    this.dessiner(this.jeu ? this.jeu.pause ?? maintenant - this.jeu.zero : this.points.size ? this.duree : 0);
  }

  get xIci() { return this.L * 0.28; }
  yDe(midi) { return this.H - 12 - (midi - this.bas) * (this.H - 24) / (this.haut - this.bas); }

  dessiner(t) {
    const { c, L, H } = this;
    c.fillStyle = COULEURS.fond;
    c.fillRect(0, 0, L, H);
    const parMs = Math.max(70, L / 12) / 1000 * (1.4 / Math.max(0.7, this.ms / 700));
    const { xIci } = this;
    const maintenant = performance.now();
    const place = { x: L * 0.74, y: H * 0.52, taille: Math.min(H * 0.78, L * 0.34) };
    this.ambiance?.dessiner(c, { x: 0, y: 0, l: L, h: H }, maintenant);
    this.geant?.dessiner(c, place, maintenant, 0.2);
    const x = (ms) => xIci + (ms - t) * parMs;
    const pas = (H - 24) / (this.haut - this.bas);
    const y = (midi) => this.yDe(midi);
    const h = Math.min(40, Math.max(18, pas * 1.5));
    for (const n of this.notes) {
      const x1 = x(n.debut);
      const x2 = x(n.debut + n.duree);
      if (x2 < 0 || x1 > L) continue;
      const p = this.points.get(n);
      c.fillStyle = p?.juste ? COULEURS.juste : p ? '#5f857c' : this.aventure?.teintes?.D ?? COULEURS.D;
      c.beginPath();
      c.roundRect(x1 + 2, y(n.midi) - h / 2, Math.max(6, x2 - x1 - 4), h, h / 2.5);
      c.fill();
      if (p?.defaut && p.compte && !this.profil.petit) {
        c.fillStyle = COULEURS.ivoire;
        c.font = `700 16px ${POLICE}`;
        c.textAlign = 'left';
        c.fillText({ haut: '↓ trop haut', bas: '↑ trop bas', lachee: '→ à tenir' }[p.defaut], x1 + 4, y(n.midi) + (y(n.midi) + h / 2 + 18 < H ? h / 2 + 16 : -h / 2 - 5));
      }
      if (n.texte && this.profil.notes !== 'aucun' && x2 - x1 > 34 && h >= 24) {
        c.fillStyle = COULEURS.encre;
        c.font = `700 18px ${POLICE}`;
        c.textAlign = 'center';
        c.fillText(nomNote(n.midi, 0, this.profil.notes === 'deux' ? 'solfege' : this.profil.notes), (x1 + x2) / 2, y(n.midi) + 6);
      }
    }
    c.fillStyle = COULEURS.ivoire;
    c.fillRect(xIci - 2, 0, 4, H);
    // La boule montre quelle hauteur chanter, et grossit quand c'est le moment.
    const cible = this.noteA(Math.max(0, t));
    if (cible) {
      const pendant = t >= cible.debut;
      c.fillStyle = COULEURS.ivoire;
      c.beginPath();
      c.arc(xIci, y(cible.midi), pendant ? h * 0.62 : h * 0.35, 0, 7);
      c.fill();
    }
    c.lineWidth = 7;
    c.lineCap = c.lineJoin = 'round';
    let avant = null;
    for (let i = this.trace.length - 1; i >= 0; i--) {
      const p = this.trace[i];
      if (x(p.t) < 0) break;
      if (p.midi !== null && avant && avant.midi !== null && Math.abs(avant.midi - p.midi) < 3) {
        c.strokeStyle = p.juste ? COULEURS.ivoire : COULEURS.G;
        c.beginPath();
        c.moveTo(x(avant.t), y(avant.midi));
        c.lineTo(x(p.t), y(p.midi));
        c.stroke();
      }
      avant = p;
    }
    this.geant?.dessinerCoups(c, place, L, maintenant);
  }

  fermer() {
    this.arreter();
    this.fermerMicro();
    this.ferme = true;
    cancelAnimationFrame(this.image);
    this.ecouteurs.abort();
    this.observateur.disconnect();
    this.verrou?.release?.();
  }
}

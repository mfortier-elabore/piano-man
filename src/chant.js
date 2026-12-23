// Écran de chant : les paroles défilent, l'appareil accompagne et suit la hauteur de la voix.
// Le son du micro est analysé ici même : il n'est ni enregistré ni envoyé.

import { transposer } from './chansons.js';
import { COULEURS } from './scene.js';
import { ICONES, etoiles } from './dessins.js';
import { VOIES } from './midi.js';
import { nomNote } from './musique.js';
import { INDULGENT, centile, ecart, entendue, estimer, expliquer, noterLibre } from './voix.js';

const SEUIL = -60; // dB : plus faible, on considère que c'est du silence
const RETARD = 150; // ms entre la voix et sa mesure, pour placer le tracé
const REFERENCE = 1700; // ms : la note de départ
const TRAINE = 700; // ms d'écoute après la dernière note
const REPRISES = 2; // en apprenant : essais de plus sur une phrase, puis on avance quand même
const COURTE = 260; // ms : une note plus brève ne compte pas, la consonne la couvre
const POLICE = "'Baloo 2', sans-serif";
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/* ---------- Micro ---------- */

export class Micro {
  get ouvert() { return !!this.flux; }

  /** Lève une erreur dont le message se montre tel quel. */
  async ouvrir(ctx) {
    if (this.flux) return;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Ce navigateur ne donne pas accès au micro. Ouvre l’application dans Chrome.');
    let flux;
    try {
      // Les traitements prévus pour les appels déforment le chant et effacent les notes tenues.
      flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) {
      throw new Error(e.name === 'NotFoundError' ? 'Aucun micro trouvé sur cet appareil.' : 'Le micro est bloqué. Permets-le dans les autorisations du site, puis réessaie.');
    }
    this.flux = flux;
    this.ctx = ctx;
    this.analyseur = ctx.createAnalyser();
    this.analyseur.fftSize = 2048;
    this.tampon = new Float32Array(2048);
    this.source = ctx.createMediaStreamSource(flux); // gardée : Firefox peut détruire une source sans référence
    this.source.connect(this.analyseur);
    flux.getAudioTracks()[0].onended = () => { this.fermer(); this.surPerte?.(); };
  }

  mesurer() {
    this.analyseur.getFloatTimeDomainData(this.tampon);
    return estimer(this.tampon, this.ctx.sampleRate);
  }

  /** Garde environ 0,3 s de son, pour mesurer après coup ce qu'un appareil lent a laissé passer. */
  retenir() {
    this.analyseur.fftSize = 16384;
    this.long = new Float32Array(16384);
  }

  /** Mesures faites il y a « retards » ms, dans l'ordre reçu. */
  mesurerAvant(retards) {
    this.analyseur.getFloatTimeDomainData(this.long);
    return retards.map((ms) => {
      const fin = this.long.length - Math.round((ms / 1000) * this.ctx.sampleRate);
      return estimer(this.long.subarray(fin - 2048, fin), this.ctx.sampleRate);
    });
  }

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

/** Pointe une ligne chantée. notes et trames en ms depuis le début de la chanson. */
export function pointer(trames, notes, ignorees = new Set()) {
  const r = noterLibre(trames, notes, { ...INDULGENT, seuil: SEUIL });
  const detail = expliquer(trames, notes, { ...INDULGENT, seuil: SEUIL, retard: r.retard, decalage: r.decalage });
  return notes.map((n, i) => ({ juste: r.justes[i], compte: n.duree >= COURTE && !ignorees.has(n), duree: n.duree, raison: r.justes[i] ? null : detail[i].raison }));
}

/** Bilan indulgent : terminer en chantant vaut une étoile. etoiles vaut null si la voix n'a pas pu être suivie. */
export function bilan(points) {
  const comptent = points.filter((p) => p.compte);
  const somme = (liste) => liste.reduce((s, p) => s + p.duree, 0);
  const total = somme(comptent) || 1;
  const part = somme(comptent.filter((p) => p.juste)) / total;
  const cause = (nom) => somme(comptent.filter((p) => p.raison === nom)) / total;
  const r = { justes: comptent.filter((p) => p.juste).length, total: comptent.length, part };
  if (part < 0.5 && cause('silence') + cause('mesures') > 0.5) return { ...r, etoiles: null, raison: 'silence' };
  if (part < 0.5 && cause('flou') > 0.35 && cause('flou') >= cause('faux')) return { ...r, etoiles: null, raison: 'couverte' };
  return { ...r, etoiles: part >= 0.75 ? 3 : part >= 0.5 ? 2 : 1, raison: null };
}

/* ---------- Écran ---------- */

/** options : chanson, profil, piano, son, reglages, garderReglages(), garderVoix(midi), surFin(etoiles), surRetour() */
export class LecteurChant {
  constructor(racine, options) {
    Object.assign(this, options);
    this.racine = racine;
    this.micro = new Micro();
    this.micro.surPerte = () => { this.arreter(); this.accueil('Le micro s’est arrêté.'); };
    this.ecouteurs = new AbortController();
    this.jeu = null; // chanson en cours
    this.ecoute = null; // recherche de la hauteur en cours
    this.lent = this.profil.petit; // les petits ont besoin de plus de temps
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
        <button class="rond" data-a="reprendre" aria-label="Recommencer" disabled>${ICONES.reprendre}</button>
      </header>
      <div class="scene"><canvas role="img" aria-label="Mélodie et tracé de la voix"></canvas><div class="decompte" hidden></div><div class="voile" hidden></div></div>
      <div class="paroles"><p class="ligne-chant"></p><p class="ligne-suivante"></p></div>
    </main>`;
    this.$ = (s) => this.racine.querySelector(s);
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

  /** Met la chanson au ton de la voix et à la vitesse choisie ; tout est ensuite en millisecondes. */
  preparer() {
    const c = transposer(this.chanson, this.voix);
    this.ms = 60000 / (c.bpm * (this.lent ? 0.75 : 1));
    const enMs = (n) => ({ ...n, debut: n.debut * this.ms, duree: n.duree * this.ms });
    this.lignes = c.lignes.map((l) => l.map(enMs));
    this.notes = this.lignes.flat();
    this.accompagnement = c.accompagnement.map(enMs);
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
    const connue = Number.isFinite(this.voix);
    this.montrer(`<div class="accueil-chant">
      ${message ? `<p class="avis-chant" role="alert">${esc(message)}</p>` : ''}
      ${connue ? `<div class="rang"><button class="gros second" data-a="ecouter" aria-label="Écouter la chanson">${ICONES.haut}</button>
        <button class="gros" data-a="chanter" aria-label="Chanter">${ICONES.micro}</button></div>
        <p>Écoute la chanson, ou chante-la.</p>
        ${this.chanson.histoire ? `<p class="discret-chant histoire">${esc(this.chanson.histoire)}</p>` : ''}
        <button class="principal" data-a="apprendre">Apprendre phrase par phrase</button>`
    : `<button class="gros" data-a="hauteur" aria-label="Trouver ma voix">${ICONES.micro}</button>
        <p>Trouvons d’abord ta voix.<br>Chante un long « la », sans forcer.</p>`}
      <div class="rang options-chant">
        <label><input type="checkbox" name="ecouteurs" ${this.reglages.ecouteurs ? 'checked' : ''}> J’ai des écouteurs</label>
        <label><input type="checkbox" name="lent" ${this.lent ? 'checked' : ''}> Plus lentement</label>
        ${connue ? '<button class="simple" data-a="hauteur">Changer ma hauteur</button>' : ''}
      </div>
      <p class="discret-chant">${this.reglages.ecouteurs ? 'Branche tes écouteurs là où sort la musique. L’air joue doucement pour te guider.' : 'Sans écouteurs, la musique joue moins fort pour laisser entendre ta voix.'} Ta voix n’est ni enregistrée ni envoyée.</p>
    </div>`);
    this.$('[data-a=reprendre]').disabled = true;
  }

  regler({ name, checked }) {
    if (name === 'ecouteurs') { this.reglages.ecouteurs = checked; this.garderReglages(); }
    if (name === 'lent') { this.lent = checked; this.preparer(); }
    this.accueil();
  }

  clic(b) {
    this.son.reveiller();
    switch (b.dataset.a) {
      case 'retour': return this.surRetour();
      case 'hauteur': return this.trouverHauteur();
      case 'chanter': return this.demarrer(true);
      case 'apprendre': return this.apprendre();
      case 'ecouter': return this.demarrer(false);
      case 'reprendre': this.arreter(); this.preparer(); return this.accueil();
      default: return undefined;
    }
  }

  async ouvrirMicro() {
    if (this.enAttente) return false;
    this.enAttente = true;
    try { await this.micro.ouvrir(this.son.ctx); } catch (e) { if (!this.ferme) this.accueil(e.message); return false; } finally { this.enAttente = false; }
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
    const { midi } = this.notes[0];
    for (const m of midi < 57 ? [midi, midi + 12] : [midi]) this.son.jouer(on, m, 95, 0, `depart:${m}`);
    if (!this.reglages.sonTablette && this.piano.sortie) this.piano.jouer(on, midi, 85, VOIES.mains);
  }

  /** Une phrase à la fois : l'application la joue, puis la personne la chante seule. */
  async apprendre() {
    if (!await this.ouvrirMicro()) return;
    this.preparer();
    this.cacher();
    this.lancer(false, { ligne: 0, essai: 0, texte: 'Écoute…' });
  }

  async demarrer(chante) {
    if (chante && !await this.ouvrirMicro()) return;
    if (!chante) this.fermerMicro();
    this.preparer();
    this.cacher();
    this.lancer(chante);
  }

  /** lecon : { ligne, essai, texte } pour une seule phrase, sans accompagnement ; sinon toute la chanson. */
  lancer(chante, lecon = null) {
    const phrase = lecon && this.lignes[lecon.ligne];
    const de = phrase ? phrase[0].debut : 0;
    const fin = phrase ? this.finLigne(lecon.ligne) : this.duree;
    const evenements = [];
    const ajouter = (n, melodie) => { evenements.push({ t: n.debut, on: true, n, melodie }, { t: n.debut + n.duree * 0.96, on: false, n, melodie }); };
    if (!lecon) this.accompagnement.forEach((n) => ajouter(n, false));
    // Avec des écouteurs, le micro n'entend pas l'air : on peut le jouer doucement pour guider la voix.
    if (!chante || this.reglages.ecouteurs) (phrase ?? this.notes).forEach((n) => ajouter(n, true));
    // À la même heure, on relâche avant de rejouer.
    evenements.sort((a, b) => a.t - b.t || a.on - b.on);
    // En apprenant, on vient d'entendre la phrase : pas de note de départ, et un décompte plus court.
    const compte = lecon ? (chante ? 2 * this.pulsation : 700) : this.compte * this.pulsation;
    const reference = chante && !lecon;
    this.jeu = { chante, lecon, de, fin, reference, zero: performance.now() + (reference ? REFERENCE : 0) + compte + 100 - de, compte, evenements, k: 0, trames: [], sonnent: new Map(), ligne: lecon?.ligne ?? 0, pointees: 0 };
    this.trace = [];
    if (reference) this.donnerDepart(true);
    if (lecon) { this.montrerParoles(lecon.ligne); this.consigner(lecon.texte); }
    this.$('[data-a=reprendre]').disabled = false;
  }

  arreter() {
    this.ecoute = null;
    if (!this.jeu) return;
    this.jeu = null;
    this.piano.toutCouper();
    this.son.toutCouper();
    this.$('.decompte').hidden = true;
  }

  avancer(maintenant, mesure) {
    const j = this.jeu;
    const t = maintenant - j.zero;
    if (j.reference && !j.lache && t >= -j.compte - 100) { j.lache = true; this.donnerDepart(false); }
    while (j.k < j.evenements.length && j.evenements[j.k].t <= t) {
      const { on, n, melodie } = j.evenements[j.k++];
      this.jouer(on, n, melodie);
      if (!melodie) { if (on) j.sonnent.set(n.midi, n); else j.sonnent.delete(n.midi); }
    }
    const d = this.$('.decompte');
    d.hidden = t >= j.de || (j.reference && t < -j.compte) || (j.lecon && !j.chante);
    if (!d.hidden) d.textContent = Math.max(1, Math.ceil((j.de - t) / this.pulsation));
    if (!j.lecon) this.consigner(t < -j.compte ? `♪ Écoute ta note : ${nomNote(this.notes[0].midi)}` : '');
    if (mesure && j.chante && t >= j.de - 200) {
      const trame = { ...ecarter(mesure, this.voix, this.reglages.ecouteurs ? [] : [...j.sonnent.keys()]), t };
      j.trames.push(trame);
      const cible = this.noteA(t - RETARD);
      this.trace.push({ t: t - RETARD, midi: cible && entendue(trame, SEUIL) ? cible.midi + ecart(trame.midi, cible.midi) : null, juste: !!cible && trame.midi !== null && Math.abs(ecart(trame.midi, cible.midi)) <= 1 });
    }
    const i = this.lignes.findIndex((l) => t < l.at(-1).debut + l.at(-1).duree);
    if (!j.lecon && i >= 0 && i !== j.ligne) { j.ligne = i; this.montrerParoles(i); }
    this.suivreSyllabe(t);
    if (j.chante && !j.lecon) while (j.pointees < this.lignes.length && t > this.finLigne(j.pointees) + INDULGENT.retardMax + 50) this.pointerLigne(j.pointees++);
    if (t > j.fin + (j.chante || !j.lecon ? TRAINE : 150)) { if (j.lecon) this.suivreLecon(); else this.terminer(); }
  }

  finLigne(i) { const n = this.lignes[i].at(-1); return n.debut + n.duree; }
  noteA(t) { return this.notes.find((n) => t < n.debut + n.duree) ?? null; }

  pointerLigne(i) {
    const notes = this.lignes[i];
    pointer(this.jeu.trames, notes, this.ignorees).forEach((p, k) => this.points.set(notes[k], p));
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
    const { chante, pointees } = this.jeu;
    if (chante) for (let i = pointees; i < this.lignes.length; i++) this.pointerLigne(i);
    this.arreter();
    if (!chante) { this.preparer(); this.accueil(); return; }
    const r = bilan([...this.points.values()]);
    const avant = this.precedent;
    this.precedent = r.justes;
    if (r.etoiles) { this.surFin?.(r.etoiles); this.son.bravo(); }
    const message = { silence: 'Je n’ai presque pas entendu ta voix. Approche-toi du micro et recommence.',
      couverte: this.reglages.ecouteurs ? 'Le micro entend mal ta voix. Approche-toi, ou cherche un coin plus calme.' : 'La musique couvre ta voix. Des écouteurs aideraient, ou approche-toi du micro.' }[r.raison];
    this.montrer(`<div class="resultat">
      ${r.etoiles ? `${etoiles(r.etoiles)}${this.profil.petit ? '' : `<p>${r.justes} note${r.justes > 1 ? 's' : ''} juste${r.justes > 1 ? 's' : ''} sur ${r.total}${r.justes > avant ? `, ${avant} la dernière fois` : ''}</p>`}` : `<p class="avis-chant">Belle chanson ! Pas d’étoiles cette fois :<br>${message}</p>`}
      <div class="rang"><button class="gros second" data-a="reprendre" aria-label="Rechanter">${ICONES.reprendre}</button>
      <button class="gros" data-a="retour" aria-label="Continuer">${ICONES.jouer}</button></div>
      ${r.part < 0.75 ? `<div class="rang"><button class="principal" data-a="apprendre">Apprendre phrase par phrase</button>
        ${r.raison === 'silence' ? '' : '<button class="simple" data-a="hauteur">Trop haut ou trop bas ?</button>'}</div>` : ''}</div>`);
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
    const mesure = this.micro.ouvert && (this.ecoute || this.jeu?.chante) ? this.micro.mesurer() : null;
    if (this.ecoute && mesure) this.chercherHauteur(mesure, maintenant);
    if (this.jeu) this.avancer(maintenant, mesure);
    this.dessiner(this.jeu ? maintenant - this.jeu.zero : this.points.size ? this.duree : 0);
  }

  dessiner(t) {
    const { c, L, H } = this;
    c.fillStyle = COULEURS.fond;
    c.fillRect(0, 0, L, H);
    const parMs = Math.max(70, L / 12) / 1000 * (1.4 / Math.max(0.7, this.ms / 700));
    const xIci = L * 0.28;
    const x = (ms) => xIci + (ms - t) * parMs;
    const pas = (H - 24) / (this.haut - this.bas);
    const y = (midi) => H - 12 - (midi - this.bas) * pas;
    const h = Math.min(40, Math.max(18, pas * 1.5));
    for (const n of this.notes) {
      const x1 = x(n.debut);
      const x2 = x(n.debut + n.duree);
      if (x2 < 0 || x1 > L) continue;
      const p = this.points.get(n);
      c.fillStyle = p?.juste ? COULEURS.juste : p ? '#5f857c' : COULEURS.D;
      c.beginPath();
      c.roundRect(x1 + 2, y(n.midi) - h / 2, Math.max(6, x2 - x1 - 4), h, h / 2.5);
      c.fill();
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

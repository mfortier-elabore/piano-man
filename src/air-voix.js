// Inventer un air en chantant : on chante, l'application écrit les notes, on corrige, on garde.
// L'air gardé est une leçon maison ordinaire : il se joue au piano, se chante et se partage comme les autres.

import { Micro } from './chant.js';
import { composerEssai, enregistrer, telecharger } from './essai.js';
import { ICONES } from './dessins.js';
import { IMAGES, composerLecon } from './lecon-maison.js';
import { VOIES } from './midi.js';
import { nomNote } from './musique.js';
import { allonger, couperEnDeux, effacer, mettreEnRythme, monter, notesDeVoix, rendreFacile } from './transcrire.js';

const VITESSES = [[70, 'Lent'], [90, 'Moyen'], [120, 'Vif']];
const MAX = 90000; // ms : assez pour une chanson, sans oublier un micro ouvert
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** options : { profil, piano, son, reglages, garder(morceau) → Promise, surRetour() } */
export class AirVoix {
  constructor(racine, options) {
    Object.assign(this, options);
    this.racine = racine;
    this.micro = new Micro();
    this.micro.surPerte = () => this.accueil('Le micro s’est arrêté.');
    this.bpm = 90;
    this.notes = [];
    this.ecouteurs = new AbortController();
    const { signal } = this.ecouteurs;
    racine.addEventListener('click', (e) => { const b = e.target.closest('button[data-a]'); if (b && !b.disabled) this.clic(b); }, { signal });
    racine.addEventListener('change', ({ target }) => { if (target.name === 'garder') { this.garderEssai = target.checked; this.accueil(); } if (target.name !== 'ecouteurs') return; this.reglages.ecouteurs = target.checked; this.garderReglages?.(); this.accueil(); }, { signal });
    const cacher = () => { this.taire(); if (this.micro.ouvert) this.accueil(); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) cacher(); }, { signal });
    window.addEventListener('pagehide', cacher, { signal });
    this.accueil();
  }

  $(s) { return this.racine.querySelector(s); }

  ecrire(corps) {
    this.racine.innerHTML = `<main class="jeu air"><header class="barre">
      <button class="rond" data-a="retour" aria-label="Retour">${ICONES.retour}</button><h1>Inventer un air</h1>
      ${this.micro.ouvert ? `<span class="temoin">${ICONES.micro}<span>Le micro écoute</span></span>` : ''}</header>${corps}</main>`;
  }

  clic(b) {
    this.son.reveiller();
    const { a } = b.dataset;
    const i = this.choisie;
    const modifier = (f) => { this.taire(); this.notes = f(this.notes); this.choisie = Math.min(i, this.notes.length - 1); this.dessiner(); this.entendre(); };
    switch (a) {
      case 'retour': return this.surRetour();
      case 'vitesse': this.bpm = Number(b.dataset.v); this.accueil(); return undefined;
      case 'chanter': return this.chanter();
      case 'fini': return this.finir();
      case 'recommencer': this.taire(); return this.accueil();
      case 'ecouter': return this.lecture ? this.taire() : this.ecouter();
      case 'note': this.choisie = Number(b.dataset.i); this.dessiner(); return this.entendre();
      case 'haut': return modifier((n) => monter(n, i, 1));
      case 'bas': return modifier((n) => monter(n, i, -1));
      case 'long': return modifier((n) => allonger(n, i, this.pas));
      case 'court': return modifier((n) => allonger(n, i, -this.pas));
      case 'couper': return modifier((n) => couperEnDeux(n, i));
      case 'effacer': if (this.notes.length > 1) modifier((n) => effacer(n, i)); return undefined;
      case 'garder': return this.garderFichier(b);
      case 'nommer': this.taire(); return this.nommer();
      case 'corriger': this.lireFiche(); return this.corriger();
      case 'image': this.lireFiche(); this.icone = b.dataset.v; return this.nommer();
      default: return undefined;
    }
  }

  /* 1. Chanter */

  accueil(message = '') {
    this.arreterMicro();
    this.ecrire(`<div class="scene"><div class="voile"><div class="accueil-chant">
      ${message ? `<p class="avis-chant" role="alert">${esc(message)}</p>` : ''}
      <button class="gros" data-a="chanter" aria-label="Chanter mon air">${ICONES.micro}</button>
      <p>Chante ton air sur « la la la ».<br>L’application écrit les notes.</p>
      <div class="choix" role="group" aria-label="Vitesse">${VITESSES.map(([v, n]) => `<button data-a="vitesse" data-v="${v}" aria-pressed="${v === this.bpm}">${n}</button>`).join('')}</div>
      <div class="rang options-chant"><label><input type="checkbox" name="ecouteurs" ${this.reglages.ecouteurs ? 'checked' : ''}> J’ai des écouteurs</label>
        <label><input type="checkbox" name="garder" ${this.garderEssai ? 'checked' : ''}> Enregistrer mon essai</label></div>
      <p class="discret-chant">Quatre coups donnent la vitesse${this.reglages.ecouteurs ? ', puis continuent dans tes écouteurs' : ''}. Chante chaque note bien détachée. ${this.garderEssai ? 'Ta voix sera enregistrée sur cet appareil. Rien n’est envoyé.' : 'Seules les notes sont gardées, pas ta voix.'}</p>
    </div></div></div>`);
  }

  async chanter() {
    if (this.enAttente) return;
    this.enAttente = true;
    try { await this.micro.ouvrir(this.son.ctx, this.reglages.micro); } catch (e) { if (!this.ferme) this.accueil(e.message); return; } finally { this.enAttente = false; }
    if (this.ferme || document.hidden) { this.arreterMicro(); return; }
    this.trames = [];
    this.essai = null;
    this.prise = this.garderEssai ? enregistrer(this.micro.flux) : null;
    const temps = 60000 / this.bpm;
    this.zero = performance.now() + 4 * temps + 200;
    this.ecrire(`<div class="scene"><canvas role="img" aria-label="Tracé de la voix"></canvas><div class="decompte">4</div></div>
      <div class="paroles"><div class="battement" aria-hidden="true"><i></i><i></i><i></i><i></i></div><button class="principal" data-a="fini">J’ai fini</button></div>`);
    let coup = -4;
    const boucle = () => {
      if (!this.micro.ouvert) return;
      this.image = requestAnimationFrame(boucle);
      const t = performance.now() - this.zero;
      while (coup * temps <= t) {
        if (coup < 0) { this.son.tic(coup === -4); this.$('.decompte').textContent = -coup; } else { this.$('.decompte').hidden = true; if (this.reglages.ecouteurs) this.son.tic(coup % 4 === 0); }
        const place = ((coup % 4) + 4) % 4;
        this.racine.querySelectorAll('.battement i').forEach((e, k) => e.classList.toggle('ici', k === place));
        coup += 1;
      }
      // Le dernier coup du décompte ne doit pas devenir une note.
      for (const m of this.micro.mesurer(performance.now())) if (m.t - this.zero > -100) this.trames.push({ ...m, t: m.t - this.zero });
      this.tracer(t);
      if (t > MAX) this.finir();
    };
    boucle();
  }

  tracer(t) {
    const toile = this.$('canvas');
    const r = toile.getBoundingClientRect();
    if (toile.width !== Math.round(r.width) || toile.height !== Math.round(r.height)) { toile.width = Math.round(r.width); toile.height = Math.round(r.height); }
    const c = toile.getContext('2d');
    c.clearRect(0, 0, toile.width, toile.height);
    const vues = this.trames.filter((f) => f.t > t - 6000 && f.midi !== null && f.niveau > -60);
    if (!vues.length) return;
    const centre = [...vues].map((f) => f.midi).sort((a, b) => a - b)[vues.length >> 1];
    c.fillStyle = '#ffb937';
    for (const f of vues) {
      c.beginPath();
      c.arc(toile.width * (1 - (t - f.t) / 6000), toile.height / 2 - (f.midi - centre) * (toile.height / 30), 5, 0, 7);
      c.fill();
    }
  }

  finir() {
    const lues = notesDeVoix(this.trames);
    if (lues.length < 2) { this.accueil('Je n’ai pas bien entendu. Approche-toi du micro et chante un peu plus longtemps.'); return; }
    if (this.prise) this.essai = { prise: this.prise.finir(), zero: this.zero, trames: this.trames, details: { genre: 'air', bpm: this.bpm, ecouteurs: this.reglages.ecouteurs, lues, micro: this.micro.details } };
    this.prise = null;
    this.arreterMicro();
    const r = mettreEnRythme(lues, this.bpm, null, this.reglages.ecouteurs ? this.reglages.retards?.ecouteurs : undefined);
    this.pas = r.pas;
    this.notes = rendreFacile(r.notes);
    this.choisie = 0;
    this.corriger();
    this.ecouter();
  }

  async garderFichier(bouton) {
    const { prise, zero, trames, details } = this.essai;
    bouton.disabled = true;
    telecharger(await composerEssai({ prise: await prise, zero, trames, corrigees: this.notes, ...details }), 'essai-air');
    bouton.textContent = 'Enregistrement gardé';
  }

  arreterMicro() { cancelAnimationFrame(this.image); this.prise?.oublier(); this.prise = null; this.micro.fermer(); }

  /* 2. Réécouter et corriger */

  corriger() {
    this.ecrire(`<div class="scene rouleau"><div class="piste-air"></div></div>
      <div class="outils-air"><div class="rang"><button class="principal" data-a="ecouter"></button><button class="simple" data-a="recommencer">Rechanter</button>${this.essai ? '<button class="simple" data-a="garder">Garder l’enregistrement</button>' : ''}<button class="principal" data-a="nommer">C’est bon</button></div>
      <div class="rang" role="group" aria-label="Corriger la note choisie">
        <button class="simple" data-a="haut">Plus haut</button><button class="simple" data-a="bas">Plus bas</button>
        <button class="simple" data-a="long">Plus long</button><button class="simple" data-a="court">Plus court</button>
        <button class="simple" data-a="couper">Couper en deux</button><button class="simple" data-a="effacer">Effacer</button></div></div>`);
    this.dessiner();
  }

  dessiner() {
    const p = this.$('.piste-air');
    const bas = Math.min(...this.notes.map((n) => n.midi)) - 1;
    const haut = Math.max(...this.notes.map((n) => n.midi)) + 1;
    const large = 76 / Math.min(1, this.pas * 1.2);
    const fin = this.notes.at(-1);
    p.style.width = `${(fin.debut + fin.duree) * large + 40}px`;
    const systeme = this.profil.notes === 'lettres' ? 'lettres' : 'solfege';
    p.innerHTML = this.notes.map((n, i) => `<button data-a="note" data-i="${i}" aria-pressed="${i === this.choisie}" aria-label="Note ${i + 1} : ${nomNote(n.midi, 0, systeme)}"
      style="left:${n.debut * large + 20}px;width:${n.duree * large - 4}px;top:${((haut - n.midi) / (haut - bas + 1)) * 100}%">${nomNote(n.midi, 0, systeme)}</button>`).join('');
    this.bouton();
  }
  bouton() { const b = this.$('[data-a=ecouter]'); if (b) b.textContent = this.lecture ? 'Arrêter' : 'Écouter'; }

  jouer(on, midi) {
    if (this.reglages.sonTablette || !this.piano.sortie) this.son.jouer(on, midi, 80, 0, `air:${midi}`); else this.piano.jouer(on, midi, 78, VOIES.mains);
  }
  entendre() {
    const { midi } = this.notes[this.choisie];
    this.jouer(true, midi);
    clearTimeout(this.lache);
    this.lache = setTimeout(() => this.jouer(false, midi), 400);
  }

  ecouter() {
    this.taire();
    const ms = 60000 / this.bpm;
    const evenements = this.notes.flatMap((n, i) => [{ t: n.debut * ms, on: true, n, i }, { t: (n.debut + n.duree * 0.94) * ms, on: false, n, i }]).sort((a, b) => a.t - b.t || a.on - b.on);
    const zero = performance.now() + 250 - this.notes[0].debut * ms;
    let k = 0;
    const boucle = () => {
      const t = performance.now() - zero;
      while (k < evenements.length && evenements[k].t <= t) {
        const { on, n, i } = evenements[k++];
        this.jouer(on, n.midi);
        const b = this.$(`.piste-air [data-i="${i}"]`);
        b?.classList.toggle('sonne', on);
        if (on) b?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
      }
      if (k < evenements.length) this.lecture = requestAnimationFrame(boucle); else { this.lecture = null; this.bouton(); }
    };
    this.lecture = requestAnimationFrame(boucle);
    this.bouton();
  }
  taire() {
    clearTimeout(this.lache);
    if (this.lecture) cancelAnimationFrame(this.lecture);
    this.lecture = null;
    this.piano.toutCouper();
    this.son.toutCouper();
    this.racine.querySelectorAll('.sonne').forEach((e) => e.classList.remove('sonne'));
    this.bouton();
  }

  /* 3. Garder */

  nommer(message = '') {
    this.icone ??= IMAGES[0];
    this.titre ??= `L’air de ${this.profil.nom}`;
    this.racine.innerHTML = `<main class="page centre"><form class="fiche large" novalidate><h1>Mon air</h1>
      <label>Nom <input name="titre" maxlength="40" autocomplete="off" value="${esc(this.titre)}"></label>
      <div class="avatars images" role="group" aria-label="Image">${IMAGES.map((i) => `<button type="button" data-a="image" data-v="${i}" aria-pressed="${i === this.icone}" aria-label="Image ${i}">${i}</button>`).join('')}</div>
      <p class="alerte" role="alert">${esc(message)}</p>
      <div class="rang"><button type="button" class="simple" data-a="corriger">Retour</button><button class="principal">Garder</button></div></form></main>`;
    this.$('form').addEventListener('submit', (e) => { e.preventDefault(); this.enregistrer(); }, { signal: this.ecouteurs.signal });
  }
  lireFiche() { const c = this.$('[name=titre]'); if (c) this.titre = c.value.trim(); }

  async enregistrer() {
    this.lireFiche();
    if (!this.titre) { this.nommer('Donne un nom à ton air.'); return; }
    if (this.garde) return;
    this.garde = true;
    try { await this.garder(this.composer()); } catch { this.garde = false; this.nommer('L’appareil refuse d’enregistrer cet air.'); }
  }

  composer() {
    // Le plus grand pas qui garde les corrections telles quelles.
    const pas = [1, 0.5, 0.25].find((p) => this.notes.every((n) => n.debut % p === 0 && n.duree % p === 0)) ?? 0.25;
    const fin = this.notes.at(-1);
    return composerLecon({
      grille: null, style: null, bpm: this.bpm, temps: 4, longueur: Math.ceil((fin.debut + fin.duree) / 4) * 4,
      pistes: [{ notes: this.notes.map((n) => ({ ...n, velocite: 72 })) }],
    }, { titre: this.titre, icone: this.icone, auteur: this.profil.nom, roles: ['D'], partage: 0, pas });
  }

  fermer() {
    this.ferme = true;
    this.arreterMicro();
    this.taire();
    this.ecouteurs.abort();
  }
}

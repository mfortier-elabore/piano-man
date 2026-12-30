// Inventer un air en chantant : on chante, l'application écrit les notes, on corrige, on garde.
// On peut chanter d'autres voix par-dessus les notes des premières, ou par-dessus un air déjà gardé.
// L'air gardé est une leçon maison ordinaire : il se joue au piano, se chante et se partage comme les autres.

import { Micro } from './chant.js';
import { composerEssai, enregistrer, telecharger } from './essai.js';
import { ICONES } from './dessins.js';
import { IMAGES, composerLecon } from './lecon-maison.js';
import { VOIES } from './midi.js';
import { nomNote } from './musique.js';
import { allonger, changerSilence, couperEnDeux, effacer, mettreEnRythme, monter, notesDeVoix, placerOctave, rendreFacile, silenceAvant } from './transcrire.js';

const LENT = 50; // coups par minute
const VIF = 160;
const MAX_VOIX = 5;
const MAX = 90000; // ms : assez pour une chanson, sans oublier un micro ouvert
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** options : { profil, piano, son, reglages, airs (leçons maison), garder(morceau) → Promise, garderReglages(), surRetour() } */
export class AirVoix {
  constructor(racine, options) {
    Object.assign(this, options);
    this.racine = racine;
    this.micro = new Micro();
    this.micro.surPerte = () => this.accueil('Le micro s’est arrêté.');
    this.bpm = 90;
    this.voix = []; // une liste de notes par voix
    this.courante = 0; // la voix qu'on corrige
    this.fond = null; // l'air déjà gardé par-dessus lequel on chante
    this.ecouteurs = new AbortController();
    const { signal } = this.ecouteurs;
    racine.addEventListener('click', (e) => { const b = e.target.closest('button[data-a]'); if (b && !b.disabled) this.clic(b); }, { signal });
    racine.addEventListener('change', ({ target }) => { this.regler(target); }, { signal });
    const cacher = () => { this.taire(); if (this.micro.ouvert) this.accueil(); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) cacher(); }, { signal });
    window.addEventListener('pagehide', cacher, { signal });
    this.accueil();
  }

  $(s) { return this.racine.querySelector(s); }

  get notes() { return this.voix[this.courante]; }
  set notes(n) { this.voix[this.courante] = n; }
  /** Ce qu'on entend en chantant : l'air de départ et les voix déjà faites. */
  get autres() { return [...(this.fond?.notes ?? []), ...this.voix.flat()]; }

  regler({ name, checked, value }) {
    if (name === 'garder') this.garderEssai = checked;
    else if (name === 'ecouteurs' || name === 'metronomeChant') { this.reglages[name] = checked; this.garderReglages?.(); }
    else if (name === 'fond') { this.fond = this.airs.find((m) => m.id === value) ?? null; if (this.fond) this.bpm = this.fond.tempos[0].bpm; }
    else return;
    this.accueil();
  }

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
      case 'retour': return this.reculer();
      case 'vitesse': this.bpm = Math.min(VIF, Math.max(LENT, this.bpm + Number(b.dataset.v))); this.accueil(); this.$(`[data-v="${b.dataset.v}"]`).focus(); return undefined;
      case 'ajouter': this.taire(); this.retiree = null; return this.accueil();
      case 'voix': this.courante = Number(b.dataset.i); this.choisie = 0; return this.corriger();
      case 'retirer': this.taire(); this.voix.splice(this.courante, 1); this.courante = 0; this.choisie = 0; return this.corriger();
      case 'octave': return modifier((n) => n.map((x) => ({ ...x, midi: x.midi + Number(b.dataset.v) })));
      case 'chanter': return this.chanter();
      case 'fini': return this.finir();
      case 'recommencer': this.taire(); [this.retiree] = this.voix.splice(this.courante, 1); return this.accueil();
      case 'ecouter': return this.lecture ? this.taire() : this.ecouter();
      case 'note': this.choisie = Number(b.dataset.i); this.dessiner(); return this.entendre();
      case 'haut': return modifier((n) => monter(n, i, 1));
      case 'bas': return modifier((n) => monter(n, i, -1));
      case 'long': return modifier((n) => allonger(n, i, this.pas));
      case 'court': return modifier((n) => allonger(n, i, -this.pas));
      case 'couper': return modifier((n) => couperEnDeux(n, i));
      case 'silence': return modifier((n) => changerSilence(n, i, Number(b.dataset.v) * this.pas));
      case 'effacer': if (this.notes.length > 1) modifier((n) => effacer(n, i)); return undefined;
      case 'garder': return this.garderFichier(b);
      case 'nommer': this.taire(); return this.nommer();
      case 'corriger': this.lireFiche(); return this.corriger();
      case 'image': this.lireFiche(); this.icone = b.dataset.v; return this.nommer();
      default: return undefined;
    }
  }

  /** Depuis l'écran de départ d'une voix de plus, on revient aux voix déjà faites. */
  reculer() {
    if (this.enCorrection || !(this.voix.length || this.retiree)) { this.surRetour(); return; }
    this.arreterMicro();
    this.taire();
    if (this.retiree) this.voix.splice(this.courante, 0, this.retiree);
    this.retiree = null;
    this.courante = Math.min(this.courante, this.voix.length - 1);
    this.corriger();
  }

  /* 1. Chanter */

  accueil(message = '') {
    this.arreterMicro();
    this.enCorrection = false;
    const dessus = this.autres.length > 0;
    const { ecouteurs, metronomeChant } = this.reglages;
    // Sans écouteurs, le micro entendrait les autres voix et les écrirait avec la nouvelle.
    const pret = ecouteurs || !dessus;
    const airs = this.voix.length ? [] : this.airs ?? [];
    const aide = dessus ? (pret ? 'Tu entendras les autres voix dans tes écouteurs.' : 'Pour chanter par-dessus, mets des écouteurs et coche la case.')
      : `Le métronome donne quatre coups${metronomeChant ? (ecouteurs ? ', puis continue dans tes écouteurs' : ', puis continue à l’écran seulement, pour ne pas gêner le micro') : ' et s’arrête'}.`;
    this.ecrire(`<div class="scene"><div class="voile"><div class="accueil-chant">
      ${message ? `<p class="avis-chant" role="alert">${esc(message)}</p>` : ''}
      <button class="gros" data-a="chanter" aria-label="${dessus ? 'Chanter une autre voix' : 'Chanter mon air'}" ${pret ? '' : 'disabled'}>${ICONES.micro}</button>
      <p>${dessus ? 'Chante une autre voix par-dessus.' : 'Chante ton air sur « la la la ».'}<br>L’application écrit les notes.</p>
      <div class="rang options-chant">${dessus ? '' : `<div class="tempo" role="group" aria-label="Vitesse"><button data-a="vitesse" data-v="-5" aria-label="Plus lent">−</button><output>${this.bpm}</output><button data-a="vitesse" data-v="5" aria-label="Plus vite">+</button></div>`}
        <label><input type="checkbox" name="metronomeChant" ${metronomeChant ? 'checked' : ''}> Métronome</label>
        <label><input type="checkbox" name="ecouteurs" ${ecouteurs ? 'checked' : ''}> J’ai des écouteurs</label>
        <label><input type="checkbox" name="garder" ${this.garderEssai ? 'checked' : ''}> Enregistrer mon essai</label>
        ${airs.length ? `<label>Par-dessus <select name="fond"><option value="">rien</option>${airs.map((m) => `<option value="${esc(m.id)}" ${m === this.fond ? 'selected' : ''}>${esc(m.titre)}</option>`).join('')}</select></label>` : ''}</div>
      <p class="discret-chant">${aide} Chante chaque note bien détachée. ${this.garderEssai ? 'Ta voix sera enregistrée sur cet appareil. Rien n’est envoyé.' : 'Seules les notes sont gardées, pas ta voix.'}</p>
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
    const evenements = this.evenements(this.autres.map((n) => ({ n, voie: 'autre' })), temps);
    const bout = this.fond ? this.fond.longueur * temps + 1000 : MAX;
    const { ecouteurs, metronomeChant } = this.reglages;
    let coup = -4;
    let k = 0;
    const boucle = () => {
      if (!this.micro.ouvert) return;
      this.image = requestAnimationFrame(boucle);
      const t = performance.now() - this.zero;
      while (k < evenements.length && evenements[k].t <= t) { const { on, n, voie } = evenements[k++]; this.jouer(on, n.midi, voie, 60); }
      while (coup * temps <= t) {
        this.$('.decompte').hidden = coup >= 0;
        if (coup < 0) this.$('.decompte').textContent = -coup;
        // Assez fort pour rester audible pendant qu'on chante.
        if (coup < 0 || (ecouteurs && metronomeChant)) this.son.bip(coup % 4 ? 1100 : 1600, 0.07, 0.5);
        const place = ((coup % 4) + 4) % 4;
        if (coup < 0 || metronomeChant) this.racine.querySelectorAll('.battement i').forEach((e, k) => e.classList.toggle('ici', k === place));
        coup += 1;
      }
      // Le dernier coup du décompte ne doit pas devenir une note.
      for (const m of this.micro.mesurer(performance.now())) if (m.t - this.zero > -100) this.trames.push({ ...m, t: m.t - this.zero });
      this.tracer(t);
      if (t > Math.min(MAX, bout)) this.finir();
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
    this.taire();
    const lues = notesDeVoix(this.trames);
    if (lues.length < 2) { this.accueil('Je n’ai pas bien entendu. Approche-toi du micro et chante un peu plus longtemps.'); return; }
    const { autres } = this;
    if (this.prise) this.essai = { prise: this.prise.finir(), zero: this.zero, trames: this.trames, details: { genre: 'air', bpm: this.bpm, ecouteurs: this.reglages.ecouteurs, metronome: this.reglages.metronomeChant, autres: autres.length, lues, micro: this.micro.details } };
    this.prise = null;
    this.arreterMicro();
    const r = mettreEnRythme(lues, this.bpm, null, this.reglages.ecouteurs ? this.reglages.retards?.ecouteurs : undefined, { fixe: autres.length > 0 });
    this.bpm = r.bpm;
    this.pas = Math.min(r.pas, this.voix.length ? this.pas : 1);
    this.courante = this.voix.push(autres.length ? placerOctave(r.notes, autres) : rendreFacile(r.notes)) - 1;
    this.retiree = null;
    this.choisie = 0;
    this.corriger();
    this.ecouter();
  }

  async garderFichier(bouton) {
    const { prise, zero, trames, details } = this.essai;
    bouton.disabled = true;
    telecharger(await composerEssai({ prise: await prise, zero, trames, corrigees: this.voix.at(-1), ...details }), 'essai-air');
    bouton.textContent = 'Enregistrement gardé';
  }

  arreterMicro() { cancelAnimationFrame(this.image); this.prise?.oublier(); this.prise = null; this.micro.fermer(); }

  /* 2. Réécouter et corriger */

  corriger() {
    this.enCorrection = true;
    const plusieurs = this.voix.length > 1;
    this.ecrire(`<div class="scene rouleau"><div class="piste-air"></div></div>
      <div class="outils-air">${plusieurs ? `<div class="rang" role="group" aria-label="Voix à corriger">${this.voix.map((_, i) => `<button class="simple" data-a="voix" data-i="${i}" aria-pressed="${i === this.courante}">Voix ${i + 1}</button>`).join('')}<button class="simple" data-a="retirer">Retirer cette voix</button></div>` : ''}
      <div class="rang"><button class="principal" data-a="ecouter"></button><button class="simple" data-a="recommencer">Rechanter</button>${this.voix.length < MAX_VOIX ? '<button class="simple" data-a="ajouter">Ajouter une voix</button>' : ''}${this.essai ? '<button class="simple" data-a="garder">Garder l’enregistrement</button>' : ''}<button class="principal" data-a="nommer">C’est bon</button></div>
      <div class="rang" role="group" aria-label="Corriger la note choisie">
        <button class="simple" data-a="haut">Plus haut</button><button class="simple" data-a="bas">Plus bas</button>
        <button class="simple" data-a="long">Plus long</button><button class="simple" data-a="court">Plus court</button>
        <button class="simple" data-a="couper">Couper en deux</button><button class="simple" data-a="effacer">Effacer</button>
        <button class="simple" data-a="silence" data-v="1">Ajouter un silence avant</button><button class="simple" data-a="silence" data-v="-1">Enlever le silence</button>
        ${plusieurs || this.fond ? '<button class="simple" data-a="octave" data-v="12">Octave plus haut</button><button class="simple" data-a="octave" data-v="-12">Octave plus bas</button>' : ''}</div></div>`);
    this.dessiner();
  }

  dessiner() {
    const p = this.$('.piste-air');
    const toutes = this.autres;
    const bas = Math.min(...toutes.map((n) => n.midi)) - 1;
    const haut = Math.max(...toutes.map((n) => n.midi)) + 1;
    const large = 76 / Math.min(1, this.pas * 1.2);
    p.style.width = `${Math.max(...toutes.map((n) => n.debut + n.duree)) * large + 40}px`;
    const place = (n) => `left:${n.debut * large + 20}px;width:${n.duree * large - 4}px;top:${((haut - n.midi) / (haut - bas + 1)) * 100}%`;
    const systeme = this.profil.notes === 'lettres' ? 'lettres' : 'solfege';
    const silences = this.notes.map((n, i) => ({ debut: n.debut - silenceAvant(this.notes, i), duree: silenceAvant(this.notes, i) })).filter((s) => s.duree > 0.01);
    this.$('[data-a=silence][data-v="-1"]').disabled = silenceAvant(this.notes, this.choisie) < 0.01;
    p.innerHTML = silences.map((s) => `<s aria-label="Silence" style="left:${s.debut * large + 20}px;width:${s.duree * large - 4}px"></s>`).join('') + toutes.filter((n) => !this.notes.includes(n)).map((n) => `<i style="${place(n)}"></i>`).join('') + this.notes.map((n, i) => `<button data-a="note" data-i="${i}" aria-pressed="${i === this.choisie}" aria-label="Note ${i + 1} : ${nomNote(n.midi, 0, systeme)}"
      style="${place(n)}">${nomNote(n.midi, 0, systeme)}</button>`).join('');
    this.bouton();
  }
  bouton() { const b = this.$('[data-a=ecouter]'); if (b) b.textContent = this.lecture ? 'Arrêter' : 'Écouter'; }

  jouer(on, midi, voie = 'air', force = 80) {
    if (this.reglages.sonTablette || !this.piano.sortie) this.son.jouer(on, midi, force, 0, `${voie}:${midi}`); else this.piano.jouer(on, midi, force, voie === 'air' ? VOIES.mains : VOIES.accompagnement);
  }
  /** Départs et fins des notes { n, voie, i }, dans l'ordre. */
  evenements(liste, ms) {
    return liste.flatMap((x) => [{ ...x, t: x.n.debut * ms, on: true }, { ...x, t: (x.n.debut + x.n.duree * 0.94) * ms, on: false }]).sort((a, b) => a.t - b.t || a.on - b.on);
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
    const evenements = this.evenements([...this.notes.map((n, i) => ({ n, i, voie: 'air' })), ...this.autres.filter((n) => !this.notes.includes(n)).map((n) => ({ n, voie: 'autre' }))], ms);
    const zero = performance.now() + 250 - evenements[0].t;
    let k = 0;
    const boucle = () => {
      const t = performance.now() - zero;
      while (k < evenements.length && evenements[k].t <= t) {
        const { on, n, i, voie } = evenements[k++];
        this.jouer(on, n.midi, voie, voie === 'air' ? 80 : 60);
        if (i === undefined) continue;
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
      <div class="rang"><button type="button" class="simple" data-a="corriger" data-retour>Retour</button><button class="principal">Garder</button></div></form></main>`;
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
    const notes = this.voix.flat();
    const choix = { titre: this.titre, icone: this.icone, auteur: this.profil.nom };
    if (this.fond) {
      // L'air de départ reste tel quel ; les nouvelles voix s'ajoutent à son accompagnement.
      const { quintes, mesures, tempos, symboles, exact, longueur, pedale, paroles } = this.fond;
      const voix = notes.filter((n) => n.debut < longueur).map((n) => ({ ...n, duree: Math.min(n.duree, longueur - n.debut), main: 'A', velocite: 60 }));
      return { ...choix, maison: true, quintes, mesures, tempos, symboles, exact, longueur, ...(pedale && { pedale }), ...(paroles && { paroles }),
        notes: [...this.fond.notes, ...voix].sort((a, b) => a.debut - b.debut || a.midi - b.midi) };
    }
    // Le plus grand pas qui garde les corrections telles quelles.
    const pas = [1, 0.5, 0.25].find((p) => notes.every((n) => n.debut % p === 0 && n.duree % p === 0)) ?? 0.25;
    return composerLecon({
      grille: null, style: null, bpm: this.bpm, temps: 4, longueur: Math.ceil(Math.max(...notes.map((n) => n.debut + n.duree)) / 4) * 4,
      pistes: this.voix.map((v) => ({ notes: v.map((n) => ({ ...n, velocite: 72 })) })),
      // La première voix est l'air à apprendre ; l'application joue les autres.
    }, { ...choix, roles: this.voix.map((_, i) => (i ? 'A' : 'D')), partage: 0, pas });
  }

  fermer() {
    this.ferme = true;
    this.arreterMicro();
    this.taire();
    this.ecouteurs.abort();
  }
}

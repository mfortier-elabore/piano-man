// Écran d'improvisation et d'enregistrement : grille d'accords, clavier éclairé et cinq pistes.

import { MAX_PISTES, Seance } from './seance.js';
import { STYLES, ecrireSymbole, nomLettre, nomsAccord, partie, segments } from './grilles.js';
import { INSTRUMENTS, VOIES } from './midi.js';
import { estNoire, midiDepuisNom, nomNote } from './musique.js';
import { ICONES, cable } from './dessins.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const CLAVIERS = { haut: [48, 84], bas: [36, 72], deux: [36, 84] }; // touches montrées selon la place de l'étudiant
const ROLES = [['haut', 'Je joue en haut'], ['bas', 'Je joue en bas'], ['deux', 'À deux au piano']];
const MILIEU = 60;
const marquerPage = (racine, page) => racine.querySelectorAll('[data-page]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.page) === page)));
const pcDe = (nom) => (midiDepuisNom(`${nom}4`) + 12) % 12;

/**
 * options : grille (ou null pour enregistrer sans accords), sauvegarde (séance déjà enregistrée ou null),
 *   profil, piano, son, reglages, essai, garder(seance), surRetour(), surLecon(seance), surEnvoyer(seance) facultatif
 */
export class Studio {
  constructor(racine, options) {
    Object.assign(this, { sauvegarde: null }, options);
    this.racine = racine;
    this.ecouteurs = new AbortController();
    const s = this.sauvegarde;
    this.source = this.grille; // la grille complète ; this.grille est la section choisie
    this.section = s?.section ?? null;
    this.riche = s?.riche ?? false;
    this.role = (this.grille && s?.role) || 'haut';
    this.grille = partie(this.source, this);
    this.seance = new Seance({
      grille: this.grille, role: this.role, style: s?.style, tempo: s?.bpm, temps: this.grille ? undefined : s?.temps ?? 4, longueur: s?.longueur ?? null,
      pistes: s?.pistes ?? [],
      envoyer: (...a) => this.envoyer(...a), pedaler: (...a) => this.pedaler(...a), signaler: (e) => this.evenement(e),
    });
    this.id = s?.id ?? crypto.randomUUID();
    // Chaque grille propose son instrument ; un autre choix est retenu pour cette grille.
    this.instrument = this.reglages.instrumentsGrilles?.[this.grille?.id] ?? this.grille?.instrument ?? this.reglages.instrument;
    this.piano.choisirInstrument(VOIES.accompagnement, this.instrument);
    this.metronome = true;
    if (this.role === 'deux') this.seance.accompagnement = false;
    this.page = null;
    this.segments = this.grille ? segments(this.grille) : [];
    this.seance.pistes.forEach((p, i) => { if (p) this.piano.choisirInstrument(VOIES.piste(i), p.instrument ?? 0); });
    this.monter();
    this.placerClavier();
    this.surveillerPiano();
    this.image = requestAnimationFrame(() => this.trame());
  }

  /* ---------- Écran ---------- */

  monter() {
    const { grille, seance } = this;
    this.racine.innerHTML = `<main class="jeu studio">
      <header class="barre">
        <button class="rond" data-a="retour" aria-label="Retour">${ICONES.retour}</button>
        <h1>${esc(grille?.titre ?? 'Mon enregistrement')}${grille?.sections ? '<small data-section></small>' : ''}</h1>
        ${grille ? `<button class="finir" data-a="finir" hidden>${ICONES.drapeau}<span>Finir</span></button>` : ''}
        <button class="finir" data-a="lecon" hidden>${ICONES.piano}<span>En faire une leçon</span></button>
        <button class="rond" data-a="envoyer" aria-label="Envoyer à quelqu’un" hidden>${ICONES.envoyer}</button>
        <button class="rond discret" data-a="recommencer" aria-label="Revenir au début">${ICONES.reprendre}</button>
        <button class="rond" data-a="reculer" aria-label="Reculer d’une mesure">${ICONES.reculer}</button>
        <button class="rond" data-a="jouer"></button>
        <button class="rond" data-a="avancer" aria-label="Avancer d’une mesure">${ICONES.avancer}</button>
      </header>
      <section class="outils" aria-label="Accompagnement">
        ${grille ? `<div class="choix" role="group" aria-label="Style" data-styles>${grille.styles.map((s) => `<button data-style="${s}">${STYLES[s].nom}</button>`).join('')}</div>`
    : `<div class="choix" role="group" aria-label="Temps par mesure"><button data-temps="4">4 temps</button><button data-temps="3">3 temps</button></div>`}
        <label class="vitesse"><span data-v></span><input type="range" min="40" max="180" step="2" value="${seance.bpm}" aria-label="Tempo, en battements par minute"></label>
        ${grille ? `<label class="instrument"><select name="instrument" aria-label="Instrument de l’accompagnement">${this.choixInstrument(this.instrument)}</select></label>
          <select name="role" aria-label="Ta place au piano">${ROLES.map(([v, n]) => `<option value="${v}" ${v === this.role ? 'selected' : ''}>${n}</option>`).join('')}</select>
          ${grille.sections ? `<select name="section" aria-label="Partie de la grille"><option value="">En entier</option>${grille.sections.map((x, i) => `<option value="${i}" ${i === this.section ? 'selected' : ''}>${x.nom}</option>`).join('')}</select>
          <div class="choix"><button data-a="riche">${ICONES.baguette}<span>Enrichis</span></button></div>` : ''}
          <div class="choix"><button data-a="accompagnement">${ICONES.accords}<span>Accords</span></button></div>`
    : ''}
        <div class="choix" data-metronome><button data-a="metronome">${ICONES.metronome}<span>Métronome</span></button></div>
      </section>
      <section class="grille ${grille ? '' : 'libre'}" aria-label="${grille ? 'Suite d’accords' : 'Position'}">${grille ? '<div class="cases"></div>' : '<p data-position></p>'}
        <div class="decompte" hidden></div><div class="voile" hidden></div></section>
      ${grille ? '<p class="suite"></p><div class="endroits" role="group" aria-label="Aller à une partie" hidden></div>' : ''}
      <section class="pistes" aria-label="Pistes enregistrées"></section>
      <div class="touches"></div>
    </main>`;
    this.$ = (s) => this.racine.querySelector(s);
    this.voile = this.$('.voile');
    // Le clavier est redessiné à la forme de l'écran, pour ne pas étirer les noms.
    this.observateur = new ResizeObserver(() => {
      const { width, height } = this.$('.touches').getBoundingClientRect();
      this.forme = height / Math.max(1, width);
      this.redessinerClavier();
    });
    this.touches = new Map();
    this.observateur.observe(this.$('.touches'));
    const { signal } = this.ecouteurs;
    this.$('.studio').addEventListener('click', (e) => this.clic(e), { signal });
    this.$('.studio').addEventListener('change', (e) => this.changement(e.target), { signal });
    this.$('input').addEventListener('input', (e) => { this.seance.changerTempo(Number(e.target.value), performance.now()); this.afficher(); }, { signal });
    this.piano.addEventListener('note', (e) => this.note(e.detail), { signal });
    this.piano.addEventListener('pedale', ({ detail }) => {
      this.seance.pedale(detail);
      this.$('.touches').classList.toggle('pedale', detail.valeur >= 64);
    }, { signal });
    this.piano.addEventListener('etat', () => this.surveillerPiano(), { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.suspendre(); else this.garderAllume(); }, { signal });
    window.addEventListener('pagehide', () => this.arreter(), { signal });
    if (this.essai) this.clavierTactile(signal);
    this.garderAllume();
    this.inviter();
    this.afficher();
  }

  /** Grande étendue de l'étudiant : un petit clavier se place dessus. */
  placerClavier() {
    const [bas, haut] = CLAVIERS[this.role];
    this.piano.viser([bas, haut - 12]);
  }

  redessinerClavier() {
    if (!this.forme) return;
    this.$('.touches').innerHTML = this.dessinClavier(this.forme);
    this.touches = new Map([...this.racine.querySelectorAll('[data-m]')].map((e) => [Number(e.dataset.m), e]));
    this.segment = null;
    if (!this.seance.enCours) this.placerCurseur(this.seance.repere);
  }

  /** Montre une section : ses mesures, son nom, et les notes qui y sonnent bien. */
  montrerPage(i) {
    const { grille, profil } = this;
    if (!grille || this.page === i) return;
    this.page = i;
    const { nom, de, a } = grille.pages?.[i] ?? { de: 0, a: grille.cases.length };
    this.premier = this.segments.findIndex((s) => s.mesure === de);
    const systeme = profil.notes === 'lettres' ? 'lettres' : 'solfege';
    const vises = grille.sections && this.role !== 'bas';
    this.$('.cases').innerHTML = grille.cases.slice(de, a).map((accords, k) => `<div class="case" data-case="${de + k}">${accords.map((x, j) => {
      const segment = this.segments.filter((s) => s.mesure === de + k)[j];
      const aide = vises ? `<small class="but">${segment.cibles.map((c) => nomLettre(c, systeme)).join(' ')}</small>`
        : accords.length > 1 ? '' : `<small>${nomsAccord(x, systeme).join(' ')}</small>`;
      return `<span><b>${ecrireSymbole(x.symbole)}</b>${profil.petit ? '' : aide}</span>`;
    }).join('')}</div>`).join('');
    const titre = this.$('[data-section]');
    if (titre) titre.textContent = nom;
    this.redessinerClavier();
  }

  /** Dernier passage de la dernière page : après, c'est l'accord final. */
  get acheve() { return this.seance.finir !== null && this.seance.tour >= this.seance.finir; }

  /** Sous la grille : ce qui vient après cette page, pour ne pas découvrir le premier accord en y arrivant. */
  annoncer() {
    const { grille } = this;
    const pages = grille.pages ?? [{ de: 0, a: grille.cases.length }];
    const derniere = this.page === pages.length - 1;
    const suite = pages[derniere ? 0 : this.page + 1];
    const [premier, ...autres] = derniere && this.acheve ? [grille.fin] : grille.cases.slice(suite.de, Math.min(suite.a, suite.de + 4)).flat().map((x) => x.symbole);
    const nom = derniere && this.acheve ? 'Pour finir' : pages.length > 1 ? `Ensuite, ${suite.nom}` : 'Et on recommence';
    this.$('.suite').innerHTML = `<span>${esc(nom)}</span> <b>${ecrireSymbole(premier)}</b> ${autres.map((x) => `<span>${ecrireSymbole(x)}</span>`).join(' ')}`;
  }

  /** Autre section, autres accords ou autre place : la grille à jouer change. */
  regler(change) {
    const { seance } = this;
    const jouait = seance.enCours;
    const suivante = partie(this.source, { section: this.section, riche: this.riche, ...change });
    if (!seance.changerGrille(suivante)) return;
    Object.assign(this, change);
    this.grille = suivante;
    this.segments = segments(suivante);
    this.page = null;
    this.montrerPage(0);
    if (!seance.vide) this.enregistrerSeance();
    if (jouait && !seance.enCours) this.partir();
    this.afficher();
  }

  changerRole(role) {
    this.role = role;
    this.seance.changerRole(role);
    // À deux, les deux personnes font toute la musique ; le métronome garde le tempo.
    if (this.seance.accompagnement === (role === 'deux')) this.seance.basculerAccompagnement();
    this.placerClavier();
    this.page = null;
    this.montrerPage(0);
    if (this.invite) this.inviter();
    if (!this.seance.vide) this.enregistrerSeance();
    this.afficher();
  }

  choixInstrument(choisi) {
    return INSTRUMENTS.map(([n], i) => `<option value="${i}" ${Number(choisi) === i ? 'selected' : ''}>${n}</option>`).join('');
  }

  /** forme : hauteur du clavier divisée par sa largeur, à l'écran. */
  dessinClavier(forme) {
    const l = 40;
    const [BAS, HAUT] = CLAVIERS[this.role];
    let total = 0;
    for (let m = BAS; m <= HAUT; m++) total += estNoire(m) ? 0 : 1;
    const h = total * l * forme;
    let x = 0;
    let blanches = '';
    let noires = '';
    const sures = this.grille?.pages?.[this.page ?? 0]?.sures ?? this.grille?.sures ?? [];
    let milieu = 0;
    for (let m = BAS; m <= HAUT; m++) {
      const noire = estNoire(m);
      if (m === MILIEU) milieu = x;
      const [gauche, largeur, haut] = noire ? [x - 12, 24, h * 0.6] : [x + 1, l - 2, h];
      const centre = gauche + largeur / 2;
      const nom = this.profil.notes === 'aucun' || noire ? '' : `<text x="${centre}" y="${h - 9}" text-anchor="middle">${nomNote(m, 0, this.profil.notes === 'deux' ? 'solfege' : this.profil.notes)}</text>`;
      const touche = `<g data-m="${m}" class="${noire ? 'noire' : 'blanche'}"><rect x="${gauche}" y="-6" width="${largeur}" height="${haut + 6}" rx="5"/>
        ${sures.includes(m % 12) && this.enHaut(m) ? `<circle cx="${centre}" cy="${noire ? haut - 13 : h * 0.73}" r="6.500"/>` : ''}${nom}</g>`;
      if (noire) noires += touche; else { blanches += touche; x += l; }
    }
    return `<svg viewBox="0 0 ${x} ${h}" role="img" aria-label="Clavier">${blanches}${noires}${this.role === 'haut' ? '' : `<path class="frontiere" d="M${milieu} -6V${h}"/>`}</svg>`;
  }

  /** Cette touche appartient-elle à la partie du haut ? */
  enHaut(m) { return this.role === 'haut' || (this.role === 'deux' && m >= MILIEU); }

  inviter() {
    if (!this.grille || this.debranche || this.seance.repere !== null) return;
    const { conseil, bas, sections } = this.source;
    const trait = '<i class="accord"></i> notes de l’accord';
    const legende = this.role === 'bas' ? `<i class="but"></i> basse, main gauche ${trait}, main droite` : `${sections ? '<i class="but"></i> à viser ' : ''}${trait} <i class="sure"></i> sonne toujours bien`;
    const texte = this.role === 'haut' ? conseil : this.role === 'bas' ? bas ?? 'Joue la basse à gauche et l’accord à droite. L’application invente la mélodie.'
      : 'L’un joue à gauche de la ligne rouge, l’autre à droite. Le métronome garde le tempo.';
    this.montrerVoile(`<div class="depart"><button class="gros" data-a="jouer" aria-label="Partir">${ICONES.jouer}</button>
      <p>Joue une note pour partir.</p>${this.profil.petit ? '' : `<small>${esc(texte)}</small>`}
      <small class="legende">${legende}</small></div>`);
    this.invite = true;
  }

  montrerVoile(html) { this.voile.innerHTML = html; this.voile.hidden = false; }
  cacherVoile() { this.voile.hidden = true; this.voile.innerHTML = ''; this.invite = false; }

  afficher() {
    const { seance } = this;
    const marquer = (sel, actif) => this.racine.querySelectorAll(sel).forEach((b) => b.setAttribute('aria-pressed', String(actif(b))));
    marquer('[data-style]', (b) => b.dataset.style === seance.style);
    marquer('[data-temps]', (b) => Number(b.dataset.temps) === seance.temps);
    this.racine.querySelectorAll('[data-temps]').forEach((b) => { b.disabled = !!seance.longueur || !!seance.prise; });
    marquer('[data-a=accompagnement]', () => seance.accompagnement);
    if (this.grille) this.$('[data-a=accompagnement] span').textContent = this.role === 'bas' ? 'Mélodie' : 'Accords';
    marquer('[data-a=metronome]', () => this.metronome);
    marquer('[data-a=riche]', () => this.riche);
    // La basse d'une piste enregistrée suit une section : on n'en change plus.
    const section = this.$('[name=section]');
    if (section) section.disabled = !seance.vide || !!seance.prise;
    if (this.grille) this.$('[data-styles]').hidden = this.role === 'bas';
    this.$('[data-metronome]').hidden = !!this.grille && this.role !== 'deux';
    this.$('[data-v]').textContent = `${seance.battue === 1 ? '♩' : '♩.'} ${Math.round(seance.bpm / seance.battue)}`;
    const jouer = this.$('.barre [data-a=jouer]');
    jouer.innerHTML = seance.prise ? ICONES.stop : seance.enCours ? ICONES.pause : ICONES.jouer;
    jouer.setAttribute('aria-label', seance.prise ? 'Arrêter' : seance.enCours ? 'Pause' : 'Jouer');
    for (const a of ['recommencer', 'reculer', 'avancer']) this.$(`[data-a=${a}]`).disabled = !seance.longueur || !!seance.prise;
    const pause = !seance.enCours && seance.repere !== null;
    this.$('.studio').classList.toggle('pause', pause);
    // En pause, les parties de la grille remplacent l'annonce : on touche celle où aller.
    const endroits = this.$('.endroits');
    if (endroits) {
      endroits.hidden = !pause || (this.grille.pages?.length ?? 1) < 2;
      this.$('.suite').hidden = !endroits.hidden;
      endroits.innerHTML = endroits.hidden ? '' : this.grille.pages.map((p, i) => `<button data-page="${i}" aria-pressed="${i === this.page}">${esc(p.nom)}</button>`).join('');
    }
    jouer.disabled = !this.grille && seance.vide && !seance.enCours;
    this.$('[data-a=envoyer]').hidden = !this.surEnvoyer || seance.vide || !!seance.prise || seance.enCours;
    this.$('[data-a=lecon]').hidden = seance.vide || !!seance.prise || seance.enCours;
    const finir = this.$('[data-a=finir]');
    if (finir) { finir.hidden = !seance.enCours || !!seance.prise; finir.setAttribute('aria-pressed', String(seance.finir !== null)); }
    this.$('.pistes').innerHTML = this.dessinPistes();
    if (!seance.enCours) this.placerCurseur(seance.repere);
  }

  dessinPistes() {
    const { seance, ouverte } = this;
    const pistes = seance.pistes.map((p, i) => {
      const enPrise = seance.prise?.piste === i;
      if (enPrise) return `<div class="piste-c prise"><button data-piste="${i}">${ICONES.stop}<span>${seance.longueur ? 'Annuler' : 'Terminer'}</span></button></div>`;
      if (!p) return `<div class="piste-c vide"><button data-piste="${i}" aria-label="Enregistrer la piste ${i + 1}" ${seance.prise || this.debranche ? 'disabled' : ''}><i></i><span>${i + 1}</span></button></div>`;
      return `<div class="piste-c pleine p${i}" ${p.muette ? 'data-muette' : ''}><button data-piste="${i}" aria-pressed="${!p.muette}" aria-label="Piste ${i + 1}, ${p.muette ? 'muette' : 'audible'}">${p.muette ? ICONES.muet : ICONES.haut}<span>${i + 1}</span></button>
        <button data-options="${i}" aria-label="Options de la piste ${i + 1}" aria-expanded="${ouverte === i}">${ICONES.outils}</button></div>`;
    }).join('');
    const p = seance.pistes[ouverte];
    return pistes + (p ? `<div class="options-piste"><b>Piste ${ouverte + 1}${p.pedale ? ', avec pédale' : ''}</b><select name="instrument-piste" aria-label="Instrument de la piste">${this.choixInstrument(p.instrument)}</select>
      <button class="ligne" data-effacer="${ouverte}">Effacer</button></div>` : '');
  }

  /** Éclaire la case et les touches de l'accord en cours. */
  placerCurseur(pos) {
    const { seance } = this;
    if (pos !== null && !seance.prise && seance.longueur) pos = Math.max(pos, seance.enCours ? seance.depart : 0);
    if (!this.grille) {
      const p = this.$('[data-position]');
      const texte = seance.prise && pos !== null && pos >= seance.prise.debut ? `Enregistrement : mesure ${Math.floor((pos - seance.prise.debut) / seance.temps) + 1}${seance.longueur ? ` sur ${seance.longueur / seance.temps}` : ''}`
        : seance.prise ? 'Prépare-toi…'
          : pos !== null && pos >= 0 ? `Mesure ${Math.floor((pos % seance.longueur) / seance.temps) + 1} sur ${seance.longueur / seance.temps}`
            : seance.vide ? 'Touche un rond rouge, puis joue après le décompte.' : 'Touche un rond rouge pour jouer par-dessus.';
      if (p.textContent !== texte) p.textContent = texte;
      return;
    }
    const t = pos === null || pos < 0 ? null : pos % this.grille.longueur;
    const k = t === null ? (pos === null ? -1 : 0) : this.segments.findIndex((s) => t < s.fin);
    if (k === this.segment) return;
    const mesure = this.segments[Math.max(0, k)].mesure;
    if (this.grille.pages) this.montrerPage(k < 0 ? this.page ?? 0 : this.grille.pages.findIndex((p) => mesure < p.a)); else this.montrerPage(0);
    this.segment = k;
    marquerPage(this.racine, this.page);
    this.racine.querySelectorAll('.case span').forEach((e, i) => {
      e.classList.toggle('ici', i + this.premier === k);
      e.classList.toggle('suivant', k >= 0 && i + this.premier === k + 1);
    });
    this.annoncer();
    // Dernière mesure de la page : l'annonce s'allume.
    const fin = this.grille.pages?.[this.page].a ?? this.grille.cases.length;
    this.$('.suite').classList.toggle('proche', k >= 0 && mesure === fin - 1);
    const accord = this.segments[k]?.accord;
    const cibles = accord?.intervalles.map((i) => (accord.racine + i) % 12) ?? [];
    const vises = this.source.sections ? (this.segments[k]?.cibles ?? []).map(pcDe) : [];
    for (const [m, e] of this.touches) {
      const enHaut = this.enHaut(m);
      e.classList.toggle('cible', cibles.includes(m % 12));
      e.classList.toggle('but', enHaut ? vises.includes(m % 12) : !!accord && m < 48 && m % 12 === accord.basse);
    }
  }

  /* ---------- Commandes ---------- */

  clic(e) {
    const b = e.target.closest('button');
    const place = e.target.closest('[data-case]');
    if (!b && place) return this.deplacer(() => this.seance.allerA(Number(place.dataset.case) * this.seance.temps, performance.now()));
    if (!b || b.disabled) return undefined;
    this.son.reveiller();
    const { seance } = this;
    const maintenant = performance.now();
    if (b.dataset.style) { seance.changerStyle(b.dataset.style); this.enregistrerSeance(); return this.afficher(); }
    if (b.dataset.temps) { seance.temps = Number(b.dataset.temps); return this.afficher(); }
    if (b.dataset.page) return this.deplacer(() => seance.allerA(this.grille.pages[b.dataset.page].de * seance.temps, maintenant));
    if (b.dataset.options) { this.ouverte = this.ouverte === Number(b.dataset.options) ? null : Number(b.dataset.options); return this.afficher(); }
    if (b.dataset.effacer) return this.effacer(b);
    if (b.dataset.piste) return this.toucherPiste(Number(b.dataset.piste), maintenant);
    switch (b.dataset.a) {
      case 'retour': return this.surRetour();
      case 'jouer': return seance.enCours ? this.suspendre() : this.partir();
      case 'reculer': return this.deplacer(() => seance.bouger(-1, maintenant));
      case 'avancer': return this.deplacer(() => seance.bouger(1, maintenant));
      case 'recommencer': return this.deplacer(() => seance.recommencer(maintenant));
      case 'envoyer': return this.surEnvoyer(this.contenu());
      case 'lecon': return this.surLecon(this.contenu());
      case 'finir': seance.terminerBientot(); this.annoncer(); return this.afficher();
      case 'riche': return this.regler({ riche: !this.riche });
      case 'accompagnement': seance.basculerAccompagnement(); return this.afficher();
      case 'metronome': this.metronome = !this.metronome; return this.afficher();
      default: return undefined;
    }
  }

  changement(champ) {
    if (champ.name === 'instrument') {
      this.instrument = Number(champ.value);
      this.reglages.instrumentsGrilles = { ...this.reglages.instrumentsGrilles, [this.grille.id]: this.instrument };
      this.piano.choisirInstrument(VOIES.accompagnement, this.instrument);
      this.garderReglages();
    } else if (champ.name === 'section') this.regler({ section: champ.value === '' ? null : Number(champ.value) });
    else if (champ.name === 'role') this.changerRole(champ.value);
    else if (champ.name === 'instrument-piste') {
      this.seance.pistes[this.ouverte].instrument = Number(champ.value);
      this.piano.choisirInstrument(VOIES.piste(this.ouverte), Number(champ.value));
      this.enregistrerSeance();
    } else if (champ.type === 'range') this.enregistrerSeance();
  }

  partir() {
    if (!this.grille && this.seance.vide) return;
    this.cacherVoile();
    this.seance.demarrer(performance.now());
    this.afficher();
  }

  arreter() {
    if (!this.seance.enCours) return;
    this.seance.arreter();
    this.$('.decompte').hidden = true;
    this.afficher();
  }

  /** Pause : la grille reste à l'écran, on repart du début de la mesure ou d'un accord qu'on touche. */
  suspendre() {
    if (!this.seance.enCours) return;
    this.seance.suspendre();
    this.$('.decompte').hidden = true;
    this.afficher();
  }

  deplacer(bouger) {
    if (this.seance.prise) return;
    if (this.invite) this.cacherVoile();
    bouger();
    this.afficher();
    if (this.seance.enCours) this.placerCurseur(this.seance.depart);
  }

  toucherPiste(i, maintenant) {
    const { seance } = this;
    if (seance.prise?.piste === i) {
      seance.arreterPrise(maintenant);
      if (!this.grille && seance.vide) this.arreter();
    } else if (seance.pistes[i]) {
      seance.basculer(i);
      this.enregistrerSeance();
    } else if (!this.debranche) {
      this.cacherVoile();
      this.ouverte = null;
      this.piano.choisirInstrument(VOIES.piste(i), 0);
      seance.enregistrer(i, maintenant);
    }
    this.afficher();
  }

  effacer(b) {
    if (!b.dataset.sur) { b.dataset.sur = '1'; b.textContent = 'Effacer pour de bon ?'; return; }
    this.seance.effacer(Number(b.dataset.effacer));
    this.ouverte = null;
    this.enregistrerSeance();
    this.afficher();
  }

  contenu() {
    const { style, bpm, temps, longueur, pistes } = this.seance;
    return { id: this.id, profil: this.profil.id, grille: this.grille?.id ?? null, role: this.role, section: this.section, riche: this.riche, style, bpm, temps, longueur, pistes, date: Date.now() };
  }

  enregistrerSeance() { this.garder(this.contenu(), this.seance.vide); }

  /* ---------- Musique ---------- */

  envoyer(on, midi, velocite, voie, ms) {
    const force = velocite * (voie === 'accompagnement' ? this.reglages.volume : 1);
    if (this.reglages.sonTablette || !this.piano.sortie) this.son.jouer(on, midi, force, ms, `${voie}:${midi}`);
    else this.piano.jouer(on, midi, force, voie === 'accompagnement' ? VOIES.accompagnement : VOIES.piste(voie), ms);
  }

  pedaler(valeur, voie, ms) {
    if (this.reglages.sonTablette || !this.piano.sortie) this.son.pedaler(valeur, voie, ms);
    else this.piano.pedaler(valeur, VOIES.piste(voie), ms);
  }

  note({ on, midi, velocite, quand }) {
    this.touches.get(midi)?.classList.toggle('jouee', on);
    if (on && this.invite) { this.partir(); return; }
    this.seance.note({ on, midi, velocite, quand: quand ?? performance.now() });
  }

  evenement(e) {
    if (e.type === 'pulsation') {
      const prise = this.seance.prise;
      const avantPrise = prise ? prise.debut - e.temps : 0;
      if (e.decompte || ((!this.grille || this.role === 'deux') && this.metronome) || (avantPrise > 0 && avantPrise <= this.seance.temps)) this.son.tic(e.fort);
      const reste = e.decompte ? e.reste : avantPrise > 0 && avantPrise <= this.seance.temps ? avantPrise : 0;
      const d = this.$('.decompte');
      d.hidden = !reste;
      d.textContent = Math.round(reste / this.seance.battue) || '';
      return;
    }
    if (e.type === 'gardee') this.enregistrerSeance();
    queueMicrotask(() => { if (!this.ecouteurs.signal.aborted) this.afficher(); });
  }

  surveillerPiano() {
    if (this.essai) return;
    if (!this.piano.branche) {
      this.debranche = true;
      this.suspendre();
      // Sans piano, on peut quand même écouter la grille et les pistes ; l'appareil joue.
      const ecouter = this.grille || !this.seance.vide;
      this.montrerVoile(`${cable}<p>Branche le piano et allume-le.</p>${ecouter ? `<button class="ligne" data-a="jouer">${ICONES.oreille}<span>Écouter sans piano</span></button>` : ''}`);
      this.afficher();
    } else if (this.debranche) {
      this.debranche = false;
      this.placerClavier();
      this.son.toutCouper();
      if (!this.seance.enCours) { this.cacherVoile(); this.inviter(); }
      this.afficher();
    }
  }

  clavierTactile(signal) {
    let tenue = null;
    const lacher = () => { if (tenue !== null) { this.son.jouer(false, tenue); this.note({ on: false, midi: tenue }); tenue = null; } };
    this.$('.touches').addEventListener('pointerdown', (e) => {
      const g = e.target.closest('[data-m]');
      if (!g) return;
      this.son.reveiller();
      tenue = Number(g.dataset.m);
      this.son.jouer(true, tenue, 80);
      this.note({ on: true, midi: tenue, velocite: 80, quand: performance.now() });
    }, { signal });
    window.addEventListener('pointerup', lacher, { signal });
    window.addEventListener('pointercancel', lacher, { signal });
  }

  async garderAllume() {
    try { this.verrou = await navigator.wakeLock?.request('screen'); } catch { /* sans gravité */ }
    if (this.ecouteurs.signal.aborted) this.verrou?.release();
  }

  trame() {
    this.image = requestAnimationFrame(() => this.trame());
    const maintenant = performance.now();
    this.seance.avancer(maintenant);
    if (this.seance.enCours) this.placerCurseur(this.seance.position(maintenant));
  }

  fermer() {
    cancelAnimationFrame(this.image);
    this.observateur.disconnect();
    this.ecouteurs.abort();
    this.seance.arreter();
    // Les dernières notes ont pu être envoyées un peu d'avance.
    setTimeout(() => {
      this.piano.toutCouper();
      this.piano.choisirInstrument(VOIES.accompagnement, this.reglages.instrument);
    }, 120);
    this.son.toutCouper();
    this.verrou?.release?.();
  }
}

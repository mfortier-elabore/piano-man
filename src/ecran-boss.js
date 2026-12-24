// Écran du combat d'improvisation. Les règles sont dans boss-impro.js, la musique passe par Seance.

import { Seance } from './seance.js';
import { BOSS, CombatImpro, TEMPO_MAX } from './boss-impro.js';
import { ecrireSymbole } from './grilles.js';
import { Arene } from './arene.js';
import { imageDe } from './aventure.js';
import { VOIES } from './midi.js';
import { nomNote } from './musique.js';
import { ICONES, cable } from './dessins.js';
import { dessinTouches, jouerAuDoigt } from './touches.js';

const [BAS, HAUT] = [48, 84];
const VOIX_BOSS = 0; // la piste de Seance où le boss joue
const CLAVECIN = 5; // rang dans INSTRUMENTS : on distingue le boss des cordes et du piano
const JUGEMENTS = { fort: ['special', 'Coup fort !'], accord: ['touche', 'Touché !'], sure: ['touche', 'Bien'], faux: ['rate', 'Ça glisse…'], vite: ['rate', 'Trop vite : esquivé !'], varie: ['rate', 'Déjà vu : esquivé !'] };
const mesures = (n) => `${n} mesure${n > 1 ? 's' : ''}`;

/** options : grille, profil, piano, son, reglages, essai, garderReglages(), surRetour(), surRejouer() */
export class EcranBoss {
  constructor(racine, options) {
    Object.assign(this, options);
    this.racine = racine;
    this.ecouteurs = new AbortController();
    this.oreille = !!this.reglages.combatOreille;
    this.combat = new CombatImpro(this.grille, { signaler: (e) => this.reagir(e) });
    this.seance = new Seance({
      grille: this.combat.grille, tempo: Math.min(TEMPO_MAX, this.grille.tempo), pistes: [{ notes: this.combat.partition, muette: false }],
      envoyer: (...a) => this.envoyer(...a), signaler: (e) => this.evenement(e),
    });
    this.piano.choisirInstrument(VOIES.accompagnement, this.grille.instrument ?? this.reglages.instrument);
    this.piano.choisirInstrument(VOIES.piste(VOIX_BOSS), CLAVECIN);
    this.monter();
    this.piano.viser([BAS, HAUT - 12]);
    this.surveillerPiano();
    this.image = requestAnimationFrame(() => this.trame());
  }

  /* ---------- Écran ---------- */

  monter() {
    const aventure = { monstre: BOSS };
    const image = imageDe(BOSS.dessin);
    this.racine.innerHTML = `<main class="jeu studio combat-impro">
      <header class="barre">
        <button class="rond" data-a="retour" aria-label="Retour">${ICONES.retour}</button>
        <h1>${this.grille.titre}</h1>
        <span class="mode-oreille" hidden>👂 À l’oreille</span>
        <button class="rond" data-a="jouer"></button>
      </header>
      ${Arene.html(aventure, this.profil)}
      <section class="duel-impro">
        <div class="boss" aria-hidden="true">${image ? `<img src="${image}" alt="">` : BOSS.dessin}</div>
        <div class="tour-impro">
          <p class="annonce" role="status"></p>
          <div class="cases"></div>
          <div class="motif"><i class="curseur"></i></div>
          <p class="ensuite"></p>
          <div class="puissance" role="img" aria-label="Puissance de ton attaque"><i></i></div>
        </div>
        <div class="decompte" hidden></div><div class="voile" hidden></div>
      </section>
      <div class="touches"></div>
    </main>`;
    this.$ = (s) => this.racine.querySelector(s);
    this.arene = new Arene(this.racine, aventure);
    this.arene.preparer(this.combat);
    this.observateur = new ResizeObserver(() => {
      const { width, height } = this.$('.touches').getBoundingClientRect();
      this.$('.touches').innerHTML = dessinTouches({ bas: BAS, haut: HAUT, forme: height / Math.max(1, width), noms: this.profil.notes, sures: this.grille.sures });
      this.touches = new Map([...this.racine.querySelectorAll('[data-m]')].map((e) => [Number(e.dataset.m), e]));
      this.eclairage = null;
    });
    this.touches = new Map();
    this.observateur.observe(this.$('.touches'));
    const { signal } = this.ecouteurs;
    this.$('.combat-impro').addEventListener('click', (e) => this.clic(e.target.closest('button')), { signal });
    this.piano.addEventListener('note', (e) => this.note(e.detail), { signal });
    this.piano.addEventListener('etat', () => this.surveillerPiano(), { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.suspendre(); else this.garderAllume(); }, { signal });
    window.addEventListener('pagehide', () => this.suspendre(), { signal });
    if (this.essai) jouerAuDoigt(this.$('.touches'), { son: this.son, note: (n) => this.note(n), signal });
    this.garderAllume();
    this.inviter();
  }

  /** Avant de partir, ou en pause : comment on joue, et le choix de parer à l'oreille. */
  inviter() {
    const { oreille } = this;
    const reprise = this.combat.index > 0;
    this.montrerVoile(`<div class="depart">
      <p>${reprise ? 'Joue une note pour reprendre.' : 'Joue une note pour commencer.'}</p>
      <ol><li><b>Écoute</b> le motif du boss.</li><li><b>Pare</b> : après « 3, 2, 1 », rejoue-le sur les mêmes accords.</li><li><b>Attaque</b> : improvise ! Les notes de l’accord <i class="accord"></i> frappent fort, les <i class="sure"></i> sonnent toujours bien, et reprendre un motif donne un combo. Trop vite ou toujours pareil, le boss esquive !</li></ol>
      <div class="choix" role="group" aria-label="Comment parer">
        <button data-a="allumees" aria-pressed="${!oreille}">💡<span>Touches allumées</span></button><button data-a="oreille" aria-pressed="${oreille}">👂<span>À l’oreille</span></button></div>
      <small>${oreille ? 'Seule la première note du motif est montrée.' : 'Les touches du motif s’allument.'}</small></div>`);
    this.invite = true;
    this.afficher();
  }

  montrerVoile(html) { const v = this.$('.voile'); v.innerHTML = html; v.hidden = false; }
  cacherVoile() { const v = this.$('.voile'); v.hidden = true; v.innerHTML = ''; this.invite = false; }

  afficher() {
    const { enCours } = this.seance;
    const jouer = this.$('.barre [data-a=jouer]');
    jouer.innerHTML = enCours ? ICONES.pause : ICONES.jouer;
    jouer.setAttribute('aria-label', enCours ? 'Pause' : 'Jouer');
    jouer.disabled = this.combat.gagne !== null || (this.debranche && !this.essai);
    this.$('.mode-oreille').hidden = !this.oreille;
  }

  nom(midi) { return this.profil.notes === 'aucun' ? '♪' : nomNote(midi, this.grille.quintes, this.profil.notes === 'lettres' ? 'lettres' : 'solfege'); }

  /** Une partie de l'échange commence : son titre, ses accords et sa ligne de temps. */
  montrerPhase({ phase, echange }) {
    const place = echange[phase];
    this.phase = phase;
    this.$('.combat-impro').dataset.phase = phase;
    const annonce = this.$('.annonce');
    annonce.textContent = phase === 'boss' ? (this.combat.vole ? 'Il te vole ton motif !' : 'Le boss attaque : écoute !')
      : phase === 'souffle' ? 'Prépare-toi…' : phase === 'parade' ? (this.oreille ? 'Pare à l’oreille !' : 'Pare ! Rejoue son motif') : `Impro : ${mesures(place.mesures)} !`;
    annonce.classList.remove('pop');
    void annonce.offsetWidth;
    annonce.classList.add('pop');
    this.$('.ensuite').textContent = phase === 'parade' ? `Ensuite, impro : ${mesures(echange.impro.mesures)}` : phase === 'souffle' ? 'Place tes doigts' : '';
    const debut = place.debut / this.combat.temps;
    const cases = this.$('.cases');
    cases.style.gridTemplateColumns = `repeat(${place.mesures}, 1fr)`;
    cases.innerHTML = this.combat.grille.cases.slice(debut, debut + place.mesures)
      .map((accords) => `<div class="case">${accords.map((x) => `<span><b>${ecrireSymbole(x.symbole)}</b></span>`).join('')}</div>`).join('');
    // Pendant le souffle, le motif reste écrit tel qu'il sera à rejouer.
    this.duree = phase === 'souffle' ? echange.parade.fin - echange.parade.debut : place.fin - place.debut;
    this.$('.motif').querySelectorAll('b').forEach((b) => b.remove());
    if (phase !== 'impro') this.combat.motif.forEach((n, i) => this.poserNote(n.t, this.oreille && i ? '?' : this.nom(n.midi)));
    this.montrerPuissance();
    this.eclairage = null;
  }

  poserNote(t, nom, genre = '') {
    const b = document.createElement('b');
    b.textContent = nom;
    b.className = genre;
    b.style.left = `${(t / this.duree) * 100}%`;
    this.$('.motif').append(b);
    return b;
  }

  montrerPuissance() { this.$('.puissance i').style.width = `${Math.min(1, this.combat.puissance / 1.5) * 100}%`; }

  /** Curseur, accord en cours et touches éclairées. */
  placer(t) {
    const { combat, phase } = this;
    if (!phase || combat.gagne !== null) return;
    const place = combat.echange[phase];
    if (phase === 'souffle') {
      const texte = `Prépare-toi… ${Math.max(1, Math.ceil(place.fin - t - 1e-6))}`;
      if (this.$('.annonce').textContent !== texte) { this.$('.annonce').textContent = texte; this.son.tic(false); }
    }
    this.$('.curseur').style.left = phase === 'souffle' ? '0%' : `${Math.max(0, Math.min(1, (t - place.debut) / this.duree)) * 100}%`;
    const dedans = Math.max(place.debut, Math.min(t, place.fin - 1e-3));
    const k = combat.segments.findIndex((s) => dedans < s.fin);
    const premier = combat.segments.findIndex((s) => s.fin > place.debut + 1e-6);
    let but = null;
    let rang = -1;
    if (phase === 'boss') {
      rang = combat.motif.findIndex((n) => t >= place.debut + n.t && t < place.debut + n.t + n.duree);
      if (rang >= 0) but = combat.motif[rang].midi;
    } else if (phase === 'souffle') {
      rang = 0;
      but = combat.motif[0].midi;
    } else if (phase === 'parade') {
      rang = combat.attendues.findIndex((n) => !n.faite && t < place.debut + n.t + 0.35);
      if (rang >= 0) but = combat.attendues[rang].midi;
    }
    const cle = `${phase} ${k} ${rang}`;
    if (cle === this.eclairage) return;
    this.eclairage = cle;
    if (this.oreille && rang > 0) but = null;
    this.racine.querySelectorAll('.cases span').forEach((e, i) => e.classList.toggle('ici', i + premier === k));
    if (phase !== 'impro') this.racine.querySelectorAll('.motif b').forEach((b, i) => b.classList.toggle('ici', i === rang));
    const { accord } = combat.segments[k];
    const cibles = phase === 'impro' ? accord.intervalles.map((i) => (accord.racine + i) % 12) : [];
    for (const [m, e] of this.touches) {
      e.classList.toggle('cible', cibles.includes(m % 12));
      e.classList.toggle('but', m === but);
    }
  }

  /* ---------- Combat ---------- */

  secouer(classe) {
    const b = this.$('.boss');
    b.classList.remove('frappe', 'encaisse');
    void b.offsetWidth;
    b.classList.add(classe);
  }

  reagir(e) {
    const { arene } = this;
    switch (e.type) {
      case 'phase': this.montrerPhase(e); break;
      case 'juste': {
        const b = this.racine.querySelectorAll('.motif b')[e.rang];
        b.classList.add('juste');
        b.textContent = this.nom(this.combat.motif[e.rang].midi);
        arene.animer('esquive', 'Oui !');
        break;
      }
      case 'faux': arene.animer('rate', 'Raté…'); break;
      case 'note': {
        const n = this.combat.jouees.at(-1);
        this.poserNote(n.t, this.nom(n.midi), e.esquive ? 'esquivee' : n.genre ?? 'fausse');
        arene.animer(...JUGEMENTS[e.esquive ?? n.genre ?? 'faux']);
        this.montrerPuissance();
        break;
      }
      case 'combo': arene.animer('special', `Combo ! Motif repris`); break;
      case 'parade': {
        const recus = Math.round((1 - e.part) * 30);
        if (e.parfaite) arene.animer('garde', 'Parade parfaite !');
        else { arene.animer('riposte', e.part > 0 ? 'Coup en partie paré' : 'Aïe !'); arene.degats(recus, 'heros', e.part < 0.5); this.secouer('frappe'); }
        arene.montrerVie();
        break;
      }
      case 'coup': {
        const force = Math.round(e.valeur * 100);
        if (e.riposte) { arene.animer('riposte', 'Il esquive et riposte !'); arene.degats(12, 'heros'); this.secouer('frappe'); }
        else if (force) { arene.animer('special', force >= 100 ? 'Attaque géante !' : 'Attaque !'); arene.degats(force, '', force >= 60); this.secouer('encaisse'); } else arene.animer('rate', 'Dans le vide…');
        arene.montrerVie();
        break;
      }
      case 'fin': this.conclure(e.gagne); break;
      default:
    }
  }

  /** La musique saute à l'accord final ; le résultat suit. */
  conclure(gagne) {
    this.$('.annonce').textContent = gagne ? 'Le boss tombe !' : 'Le boss garde l’avantage…';
    this.$('.ensuite').textContent = '';
    this.$('.combat-impro').dataset.phase = 'fin';
    this.arene.el.classList.add(gagne ? 'vaincu' : 'defaite');
    this.$('.boss').classList.toggle('tombe', gagne);
    for (const e of this.touches.values()) e.classList.remove('cible', 'but');
    this.seance.allerA(this.combat.finale, performance.now());
    this.seance.finir = 0;
    this.afficher();
  }

  montrerResultat() {
    const { gagne } = this.combat;
    if (gagne) this.son.bravo();
    this.montrerVoile(`<div class="resultat"><p class="butin">${gagne ? `${BOSS.dessin} ${BOSS.nom} est battu !` : `${BOSS.dessin} ${BOSS.nom} a gagné cette fois…`}</p>
      ${gagne && this.oreille ? '<p>👂 Et tu as paré à l’oreille !</p>' : ''}
      <div class="rang"><button class="ligne" data-a="fini">Retour</button><button class="ligne" data-a="rejouer">${ICONES.reprendre}<span>Rejouer</span></button></div></div>`);
    this.afficher();
  }

  /* ---------- Commandes ---------- */

  clic(b) {
    if (!b || b.disabled) return;
    this.son.reveiller();
    switch (b.dataset.a) {
      case 'retour': case 'fini': this.surRetour(); break;
      case 'rejouer': this.surRejouer(); break;
      case 'jouer': if (this.seance.enCours) this.suspendre(); else this.partir(); break;
      case 'allumees': case 'oreille':
        this.oreille = b.dataset.a === 'oreille';
        this.reglages.combatOreille = this.oreille;
        this.garderReglages();
        this.inviter();
        break;
      default:
    }
  }

  partir() {
    if (this.combat.gagne !== null) return;
    this.cacherVoile();
    // Après une pause, l'échange en cours recommence avec un nouveau motif.
    if (this.parti) this.combat.reprendre();
    this.parti = true;
    this.arene.montrerVie();
    this.seance.repere = this.combat.debut;
    this.seance.demarrer(performance.now());
    this.seance.finir = 0;
    this.afficher();
  }

  suspendre() {
    if (!this.seance.enCours) return;
    this.seance.suspendre();
    this.$('.decompte').hidden = true;
    if (this.combat.gagne !== null) this.montrerResultat(); else if (!this.debranche) this.inviter();
  }

  note({ on, midi, quand }) {
    this.touches.get(midi)?.classList.toggle('jouee', on);
    if (!on) return;
    if (this.invite) { this.partir(); return; }
    if (this.seance.enCours) this.combat.note(midi, this.seance.position(quand ?? performance.now()));
  }

  envoyer(on, midi, velocite, voie, ms) {
    const accompagnement = voie === 'accompagnement';
    const force = velocite * (accompagnement ? this.reglages.volume : 1);
    if (this.reglages.sonTablette || !this.piano.sortie) this.son.jouer(on, midi, force, ms, `${voie}:${midi}`);
    else this.piano.jouer(on, midi, force, accompagnement ? VOIES.accompagnement : VOIES.piste(voie), ms);
  }

  evenement(e) {
    if (e.type === 'fin') { this.montrerResultat(); return; }
    if (e.type !== 'pulsation') return;
    if (e.decompte) this.son.tic(e.fort);
    const d = this.$('.decompte');
    d.hidden = !e.decompte;
    d.textContent = e.decompte ? Math.round(e.reste) : '';
  }

  surveillerPiano() {
    if (this.essai) return;
    if (!this.piano.branche) {
      this.debranche = true;
      this.suspendre();
      if (this.combat.gagne === null) { this.montrerVoile(`${cable}<p>Branche le piano et allume-le.</p>`); this.invite = false; }
      this.afficher();
    } else if (this.debranche) {
      this.debranche = false;
      this.piano.viser([BAS, HAUT - 12]);
      if (this.combat.gagne === null) this.inviter();
    }
  }

  async garderAllume() {
    try { this.verrou = await navigator.wakeLock?.request('screen'); } catch { /* sans gravité */ }
    if (this.ecouteurs.signal.aborted) this.verrou?.release();
  }

  trame() {
    this.image = requestAnimationFrame(() => this.trame());
    if (!this.seance.enCours) return;
    const maintenant = performance.now();
    // Le combat d'abord : le motif qu'il prépare part avec la musique.
    this.combat.avancer(this.seance.position(maintenant));
    this.seance.avancer(maintenant);
    if (this.seance.enCours) this.placer(this.seance.position(maintenant));
  }

  fermer() {
    cancelAnimationFrame(this.image);
    this.observateur.disconnect();
    this.ecouteurs.abort();
    this.seance.arreter();
    setTimeout(() => {
      this.piano.toutCouper();
      this.piano.choisirInstrument(VOIES.accompagnement, this.reglages.instrument);
    }, 120);
    this.son.toutCouper();
    this.verrou?.release?.();
  }
}

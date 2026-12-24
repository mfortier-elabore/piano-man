// Écran de jeu : relie le moteur, la scène, le piano et les commandes.

import { Moteur } from './moteur.js';
import { Scene } from './scene.js';
import { ICONES, cable, etoiles } from './dessins.js';
import { VOIES } from './midi.js';
import { Combat } from './aventure.js';

const MODES = [['ecoute', 'oreille', 'Écouter'], ['attente', 'main', 'À mon rythme'], ['tempo', 'metronome', 'Au tempo']];
// En aventure, les mêmes façons de jouer portent le nom du combat, le vrai combat en premier.
const COMBATS = [['tempo', '⚔️', 'Combat'], ['attente', '🛡️', 'Combat doux'], ['ecoute', 'oreille', 'Écouter']];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const DO = 60;
const MOTS = { critique: 'COUP CRITIQUE !', parfait: 'Parfait !', tot: 'Un peu tôt', tard: 'Un peu tard', tenue: 'Bien tenue', court: 'Trop court', long: 'Trop long' };

/**
 * options : morceau, mode, mains, vitesse, vue, titre, profil, piano, son, reglages, essai,
 *   guide (étape de leçon : { index, total }), surFin(bilan), surRetour(), surSuite(), surEnvoyer() facultatif,
 *   aventure facultatif : { monstre: { dessin, nom }, gagner(etoiles, feroce) → { or, monte }, suivant: { dessin, nom } ou null,
 *     attirail: dessins de ce que porte le héros, bonus de son arme, teintes des notes,
 *     gagner reçoit aussi la trace du combat { s, v } quand elle peut servir de fantôme,
 *     fantome facultatif : { nom, avatar, forces: force de chaque note, score, vitesse en % }, avec finDuel(score) → { gagne, or } }
 */
export class LecteurMorceau {
  constructor(racine, options) {
    Object.assign(this, { mode: 'attente', vitesse: 1, vue: 'chute', guide: null }, options);
    this.racine = racine;
    this.complet = this.morceau;
    const presentes = ['D', 'G'].filter((m) => this.morceau.notes.some((n) => n.main === m));
    this.presentes = presentes.join('');
    this.mains = options.mains ?? this.presentes;
    this.modeEtape = this.mode;
    this.debranche = false;
    this.boucle = null;
    this.accompagnement = true;
    this.outils = !this.profil.petit;
    this.ecouteurs = new AbortController();
    this.monter();
    this.nouveau();
    this.image = requestAnimationFrame(() => this.trame());
  }

  monter() {
    const { guide } = this;
    this.racine.innerHTML = `<main class="jeu">
      <header class="barre">
        <button class="rond" data-a="retour" aria-label="Retour">${ICONES.retour}</button>
        <h1>${esc(this.titre ?? this.morceau.titre)}</h1>
        ${guide ? `<span class="points" role="img" aria-label="Étape ${guide.index + 1} sur ${guide.total}">${Array.from({ length: guide.total }, (_, i) => `<i class="${i < guide.index ? 'fait' : i === guide.index ? 'ici' : ''}"></i>`).join('')}</span>` : ''}
        ${this.surEnvoyer ? `<button class="rond discret" data-a="envoyer" aria-label="Envoyer à quelqu’un">${ICONES.envoyer}</button>` : ''}
        <button class="rond" data-a="reprendre" aria-label="Recommencer">${ICONES.reprendre}</button>
        <button class="rond" data-a="pause" aria-label="Pause">${ICONES.pause}</button>
        <button class="rond discret" data-a="outils" aria-label="Outils de pratique" aria-expanded="false">${ICONES.outils}</button>
      </header>
      <section class="outils" aria-label="Outils de pratique">
        <div class="choix" role="group" aria-label="Façon de jouer">${(this.aventure ? COMBATS : MODES).map(([m, i, n]) => `<button data-mode="${m}" aria-label="${n}">${ICONES[i] ?? `<b>${i}</b>`}<span>${n}</span></button>`).join('')}</div>
        ${this.presentes.length > 1 ? `<div class="choix" role="group" aria-label="Mains"><button data-mains="G">Gauche</button><button data-mains="D">Droite</button><button data-mains="DG">Les deux</button></div>` : ''}
        <label class="vitesse"><span data-v></span><input type="range" min="30" max="120" step="5" value="${this.vitesse * 100}" aria-label="Vitesse, en pourcentage"></label>
        <div class="choix">
          <button data-a="vue" ></button>
          <button data-a="accompagnement" >${ICONES.accords}<span>Accompagnement</span></button>
          <button data-a="boucle" >${ICONES.boucle}<span>Répéter</span></button>
        </div>
        <div class="mesures" hidden aria-label="Choisir les mesures à répéter"></div>
      </section>
      <p class="avis" role="status" hidden></p>
      ${this.aventure ? `<div class="arene" hidden><b class="heros">${esc(this.profil.avatar)}<small>${esc((this.aventure.attirail ?? []).join(''))}</small></b>
        <em class="mot"></em><div class="vie" role="img"><i></i></div><span>${esc(this.aventure.monstre.nom)}</span><b class="monstre">${esc(this.aventure.monstre.dessin)}</b></div>
        <p class="pointage" hidden><span><b>${esc(this.profil.avatar)}</b> <i data-moi>0</i></span><span>👻 <b>${esc(this.aventure.fantome?.avatar ?? '')}</b> ${esc(this.aventure.fantome?.nom ?? '')} <i data-lui>0</i></span></p>` : ''}
      <div class="scene"><canvas></canvas><div class="decompte" hidden></div><div class="voile" hidden></div></div>
    </main>`;
    this.$ = (s) => this.racine.querySelector(s);
    this.canvas = this.$('canvas');
    this.voile = this.$('.voile');
    const signal = this.ecouteurs.signal;
    this.racine.querySelector('.jeu').addEventListener('click', (e) => this.clic(e), { signal });
    this.$('input').addEventListener('input', (e) => {
      this.vitesse = e.target.value / 100;
      this.moteur.vitesse = this.vitesse;
      this.afficherCommandes();
    }, { signal });
    this.voile.addEventListener('input', (e) => { if (e.target.name === 'place') this.deplacer(Number(e.target.value)); }, { signal });
    this.piano.addEventListener('note', (e) => this.note(e.detail), { signal });
    this.piano.addEventListener('etat', () => this.surveillerPiano(), { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.suspendre(); else this.garderAllume();
    }, { signal });
    window.addEventListener('pagehide', () => this.moteur.pause(), { signal });
    this.observateur = new ResizeObserver(() => this.scene?.taille());
    this.observateur.observe(this.canvas);
    this.barreMesures();
    if (this.essai) this.clavierTactile(signal);
    this.garderAllume();
  }

  clavierTactile(signal) {
    let tenue = null;
    const lacher = () => { if (tenue !== null) { this.note({ on: false, midi: tenue }); this.son.jouer(false, tenue); tenue = null; } };
    this.canvas.addEventListener('pointerdown', (e) => {
      const r = this.canvas.getBoundingClientRect();
      const midi = this.scene.toucheA(e.clientX - r.left, e.clientY - r.top);
      if (midi === null) return;
      this.toucheTactile = true;
      tenue = midi;
      this.son.jouer(true, midi, 80);
      this.note({ on: true, midi, velocite: 80, quand: performance.now() });
    }, { signal });
    window.addEventListener('pointerup', lacher, { signal });
    window.addEventListener('pointercancel', lacher, { signal });
  }

  async garderAllume() {
    try { this.verrou = await navigator.wakeLock?.request('screen'); } catch { /* sans gravité */ }
    if (this.ecouteurs.signal.aborted) this.verrou?.release();
  }

  /** Sur un petit clavier : une main à la fois si les deux dépassent, et l'appareil joue les notes hors d'atteinte. */
  adapter() {
    const { complet } = this;
    this.morceau = complet;
    const viser = () => this.piano.viser(complet.notes.filter((n) => n.main !== 'A' && this.mains.includes(n.main)).map((n) => n.midi));
    this.zone = this.essai ? null : viser();
    let avis = '';
    if (this.zone && !this.zone.complet && this.mains.length > 1) {
      this.mains = 'D';
      this.zone = viser();
      avis = 'Les deux mains dépassent ton clavier. Joue une main à la fois, l’autre joue toute seule.';
    }
    if (this.zone && !this.zone.complet) {
      const { bas, haut } = this.zone;
      this.morceau = { ...complet, notes: complet.notes.map((n) => (this.mains.includes(n.main) && (n.midi < bas || n.midi > haut) ? { ...n, main: 'A' } : n)) };
      avis = 'Quelques notes dépassent ton clavier : elles jouent toutes seules.';
    }
    this.$('.avis').textContent = avis;
    this.$('.avis').hidden = !avis;
  }

  nouveau() {
    this.moteur?.pause();
    // Un duel se joue dans les conditions du fantôme : vrai combat, tout le morceau, à sa vitesse.
    if (this.aventure?.fantome) Object.assign(this, { mode: 'tempo', mains: this.presentes, boucle: null, vitesse: this.aventure.fantome.vitesse / 100 });
    this.adapter();
    this.moteur = new Moteur(this.morceau, {
      mode: this.mode, mains: this.mains, vitesse: this.vitesse, boucle: this.boucle,
      // On entend la musique avec un léger retard : la marge est plus large après la note qu'avant.
      fenetreMs: this.profil.petit ? 320 : 220, apresMs: this.profil.petit ? 600 : 400, elanMs: this.profil.petit ? 200 : 140,
      envoyer: (on, midi, velocite, n) => this.accompagner(on, midi, velocite, n),
      pedaler: (valeur) => {
        if (this.reglages.sonTablette || !this.piano.sortie) this.son.pedaler(valeur, 'mains'); else this.piano.pedaler(valeur, VOIES.mains);
      },
      signaler: (e) => this.evenement(e),
    });
    this.scene = new Scene(this.canvas, this.morceau, this.optionsScene());
    this.fini = false;
    this.preparerCombat();
    this.cacherVoile();
    this.$('.decompte').hidden = true;
    // Au tempo, la première note de l'étudiant donne le départ : ses mains restent sur le piano.
    this.pret = this.mode === 'tempo';
    if (this.pret) this.montrerDepart(); else this.partir();
    this.afficherCommandes();
    this.surveillerPiano();
  }

  /** En aventure, le monstre se tient derrière les notes pendant le combat. */
  optionsScene() {
    const enCombat = this.aventure && this.mode !== 'ecoute' && !this.boucle;
    return {
      vue: this.vue, noms: this.profil.notes, mains: this.mains, grandes: this.profil.petit, zone: this.zone,
      teintes: this.aventure?.teintes, monstre: enCombat ? this.aventure.monstre.dessin : null,
    };
  }

  /* ---------- Aventure : le morceau est un monstre ---------- */

  /** Coup critique ou coup spécial : l'effet part de la touche jouée et grandit quand ils se suivent. */
  eclater(midi, mot) {
    this.suiteCritiques = (this.suiteCritiques ?? 0) + 1;
    this.scene.critique(midi, performance.now(), mot, this.suiteCritiques);
  }

  /** Pas de combat en écoutant ni en répétant un passage. Au tempo, le combat est féroce : on peut perdre, sauf les 5 à 7 ans. */
  preparerCombat() {
    this.perdu = false;
    this.tenues = new Map(); // notes justes encore enfoncées : touche → { debut, dureeMs, parfaite }
    this.suiteCritiques = 0;
    if (!this.aventure) return;
    this.combat = this.mode === 'ecoute' || this.boucle ? null : new Combat(this.moteur.eleve.length, this.mode === 'tempo' && !this.profil.petit, this.aventure.bonus ?? 0);
    const arene = this.$('.arene');
    arene.hidden = !this.combat;
    arene.className = `arene ${this.combat?.feroce ? 'feroce' : ''}`;
    this.$('.mot').textContent = '';
    arene.querySelectorAll('.degats').forEach((u) => u.remove());
    this.calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.montrerVie();
    this.preparerDuel();
  }

  /** Défi en différé : le fantôme refait son combat pendant le mien. Il faut le même morceau, note pour note. */
  preparerDuel() {
    const { fantome } = this.aventure;
    this.duel = fantome && this.combat?.feroce && fantome.forces.length === this.moteur.eleve.length ? { suivant: 0, somme: 0, affiche: '' } : null;
    this.racine.querySelector('.jeu').classList.toggle('en-duel', !!fantome);
    this.$('.pointage').hidden = !this.duel;
    if (fantome && !this.duel && this.combat) { this.$('.avis').textContent = 'Ce morceau a changé depuis le combat du fantôme : pas de duel cette fois.'; this.$('.avis').hidden = false; }
    this.montrerDuel();
  }

  /** Le fantôme marque ses points au moment où ses notes passent. */
  montrerDuel() {
    const d = this.duel;
    if (!d) return;
    const { eleve, pos } = this.moteur;
    while (d.suivant < eleve.length && eleve[d.suivant].debut <= pos + 1e-6 && this.moteur.enCours) d.somme += this.aventure.fantome.forces[d.suivant++];
    const [moi, lui] = [this.combat.score, Math.round(d.somme * 10)];
    if (d.affiche === `${moi}/${lui}`) return;
    d.affiche = `${moi}/${lui}`;
    this.$('[data-moi]').textContent = moi;
    this.$('[data-lui]').textContent = lui;
    this.$('.pointage').classList.toggle('devant', moi > lui);
  }

  /** Une trace ne sert de fantôme que pour un vrai combat sur tout le morceau, les deux mains s'il y en a deux. */
  traceDuCombat() {
    if (!this.combat.feroce || this.mains !== this.presentes || this.morceau !== this.complet) return null;
    return { s: this.combat.trace(this.moteur.eleve), v: Math.round(this.vitesse * 100) };
  }

  finirDuel() {
    if (!this.duel) return '';
    const { nom, score } = this.aventure.fantome;
    this.$('[data-lui]').textContent = score;
    const { gagne, or } = this.aventure.finDuel(this.combat.score);
    return gagne ? `<p class="promotion">👻 Tu bats le fantôme de ${esc(nom)} : ${this.combat.score} contre ${score} !${or ? ` <b>💰 +${or}</b>` : ''}</p>`
      : `<p class="prochain">👻 Le fantôme de ${esc(nom)} garde l’avantage : ${score} contre ${this.combat.score}.</p>`;
  }

  /** Combat doux : la vie du monstre. Combat féroce : la ligne part du centre et penche vers celui qui perd. */
  montrerVie() {
    const { vie = 1, equilibre = 0, feroce = false } = this.combat ?? {};
    const barre = this.$('.vie i');
    if (!feroce) {
      Object.assign(barre.style, { left: '', width: `${vie * 100}%` });
      this.$('.vie').setAttribute('aria-label', `Vie du monstre : ${Math.round(vie * 100)} %`);
      return;
    }
    Object.assign(barre.style, { left: `${50 + Math.min(0, equilibre) * 50}%`, width: `${Math.abs(equilibre) * 50}%` });
    barre.classList.toggle('recule', equilibre < 0);
    this.$('.vie').setAttribute('aria-label', equilibre < 0 ? `Le monstre a l’avantage : ${Math.round(-equilibre * 100)} %` : `Tu as l’avantage : ${Math.round(equilibre * 100)} %`);
  }

  /** Relance une petite animation de l'arène : touche, special, esquive ou riposte. */
  animer(geste, mot = '') {
    const arene = this.$('.arene');
    arene.classList.remove('touche', 'special', 'esquive', 'riposte', 'rate');
    void arene.offsetWidth;
    arene.classList.add(geste);
    const serie = this.combat.serie >= 3 ? ` ×${this.combat.serie}` : '';
    this.$('.mot').textContent = mot ? `${mot}${serie}` : '';
    this.$('.mot').dataset.genre = geste;
  }

  /** Fait monter un chiffre de dégâts au-dessus du monstre, ou du héros quand le monstre riposte. */
  degats(nombre, cible, fort = false) {
    if (this.calme) return;
    const arene = this.$('.arene');
    const u = document.createElement('u');
    u.className = `degats ${cible} ${fort ? 'fort' : ''}`;
    u.textContent = `-${nombre}`;
    // Les chiffres ne tombent pas tous au même endroit.
    u.style.marginInline = `${Math.round(Math.random() * 36 - 18)}px`;
    u.addEventListener('animationend', () => u.remove());
    arene.append(u);
    while (arene.querySelectorAll('.degats').length > 8) arene.querySelector('.degats').remove();
  }

  /** Combat féroce : la durée compte aussi. La touche se relève, on juge la tenue de la note. */
  lacher(midi) {
    const tenue = this.tenues?.get(midi);
    if (!tenue) return;
    this.tenues.delete(midi);
    if (!this.combat?.feroce || this.fini || !this.moteur.enCours) return;
    const { mot, degats } = this.combat.relache(performance.now() - tenue.debut, tenue.dureeMs, tenue.parfaite, tenue.note);
    this.animer(mot === 'critique' ? 'special' : degats ? 'touche' : 'rate', MOTS[mot]);
    if (mot === 'critique') this.eclater(midi, MOTS.critique); else this.suiteCritiques = 0;
    if (degats) this.degats(degats, 'monstre', mot === 'critique');
    this.montrerVie();
  }

  /** Ce que le moteur vient de juger : bonne note, fausse note ou note manquée. */
  frapper(e) {
    if (!this.combat || this.fini) return;
    const { feroce } = this.combat;
    if (e.type === 'jouee') {
      const dureeMs = this.moteur.enMs(e.note.duree);
      const { mot, special, degats, tenir } = this.combat.coup(e.ecartMs, dureeMs, e.note);
      this.animer(special || mot === 'critique' ? 'special' : 'touche', !feroce ? '' : special ? 'Coup spécial !' : MOTS[mot]);
      this.degats(degats, 'monstre', special || mot === 'critique');
      if (special || mot === 'critique') this.eclater(e.note.midi, special ? 'COUP SPÉCIAL !' : MOTS.critique);
      else { this.scene.reagir('touche', performance.now()); if (!tenir) this.suiteCritiques = 0; }
      if (tenir) this.tenues.set(e.note.midi, { debut: performance.now(), dureeMs, parfaite: mot === 'parfait', note: e.note });
    } else {
      const recus = this.combat.erreur();
      this.animer(feroce ? 'riposte' : 'esquive', !feroce ? '' : e.type === 'manquee' ? 'Manqué' : 'Fausse note');
      this.suiteCritiques = 0;
      if (feroce) this.scene.reagir('riposte', performance.now());
      if (recus) this.degats(recus, 'heros');
    }
    this.montrerVie();
    // On quitte la boucle du moteur avant d'arrêter la musique.
    if (this.combat.perdu) queueMicrotask(() => this.perdre());
  }

  /** Combat féroce : le héros n'a plus de vie. Rien n'est noté, on recommence. */
  perdre() {
    if (this.fini || this.ecouteurs.signal.aborted) return;
    this.fini = performance.now();
    this.perdu = true;
    this.moteur.pause();
    this.piano.toutCouper();
    this.son.toutCouper();
    this.$('.arene').classList.add('defaite');
    this.$('.mot').textContent = '';
    const { dessin, nom } = this.aventure.monstre;
    this.montrerVoile(`<div class="resultat"><p class="butin">${esc(dessin)} ${esc(nom)} a gagné cette fois…</p>
      <button class="ligne" data-a="ralentir"><b>🐢</b> Plus lentement</button>
      <button class="ligne" data-a="doux"><b>🛡️</b> Combat doux : la musique t’attend</button>
      <div class="rang"><button class="gros" data-a="reprendre" aria-label="Recommencer le combat">${ICONES.reprendre}<small>${touchDo}</small></button></div></div>`);
    this.afficherCommandes();
  }

  /** Fin du morceau : le monstre tombe et laisse son or, ou se sauve s'il n'y a aucune étoile. */
  finirCombat(bilan) {
    if (!this.combat) return '';
    const arene = this.$('.arene');
    arene.classList.remove('touche', 'special', 'esquive', 'riposte');
    this.$('.mot').textContent = '';
    if (!bilan.etoiles) { arene.classList.add('fuite'); this.scene.reagir('fuite', performance.now()); return '<p class="butin">Le monstre s’est sauvé…</p>'; }
    this.scene.reagir('vaincu', performance.now());
    this.combat.achever();
    this.montrerVie();
    arene.classList.add('vaincu');
    const { or, monte } = this.aventure.gagner(bilan.etoiles, this.combat.feroce, this.traceDuCombat());
    const { suivant } = this.aventure;
    const duel = this.finirDuel();
    return `<p class="butin">${esc(this.aventure.monstre.dessin)} battu !${or ? ` <b>💰 +${or}</b>` : ''}${this.combat.meilleure >= 8 ? ` <span>Série de ${this.combat.meilleure}</span>` : ''}</p>
      ${monte ? `<p class="promotion">${esc(monte.dessin)} Te voilà ${esc(monte.nom)} !</p>` : ''}
      ${duel}${suivant ? `<p class="prochain">Prochain monstre : ${esc(suivant.dessin)} ${esc(suivant.nom)}</p>` : ''}`;
  }

  montrerDepart() {
    this.montrerVoile(`<div class="depart"><button class="gros" data-a="partir" aria-label="Partir">${ICONES.metronome}</button>
      <p>Joue la première note, puis suis le décompte.</p></div>`, 'leger');
  }

  partir() {
    this.pret = false;
    this.cacherVoile();
    this.moteur.demarrer(performance.now());
    this.afficherCommandes();
  }

  suspendre() {
    if (this.fini || this.pret || !this.moteur.enCours) return;
    this.moteur.pause();
    this.montrerPause();
    this.afficherCommandes();
  }

  /** En pause : reprendre, reculer, avancer ou choisir une mesure. Pas dans une leçon guidée, dont les étapes sont courtes. */
  montrerPause() {
    const { mesures } = this.moteur;
    const place = this.guide || mesures.length < 2 ? '' : `<div class="place">
      <button class="rond" data-a="reculer" aria-label="Reculer d’une mesure">${ICONES.reculer}</button>
      <label><span data-place></span><input type="range" name="place" min="0" max="${mesures.length - 1}" step="1" aria-label="Choisir une mesure"></label>
      <button class="rond" data-a="avancer" aria-label="Avancer d’une mesure">${ICONES.avancer}</button></div>`;
    this.montrerVoile(`<button class="gros" data-a="partir" aria-label="Continuer">${ICONES.jouer}</button>${place}`, 'leger');
    this.montrerPlace();
  }

  montrerPlace() {
    const curseur = this.$('[name=place]');
    if (!curseur) return;
    const { mesures, mesure } = this.moteur;
    curseur.value = mesure;
    this.$('[data-place]').textContent = mesures[mesure].numero ? `Mesure ${mesures[mesure].numero}` : 'Début';
  }

  deplacer(i) {
    if (this.moteur.enCours || this.fini) return;
    this.moteur.allerA(i);
    this.montrerPlace();
  }

  /** Il faut un piano pour jouer, pas pour écouter. */
  get bloque() { return this.debranche && this.mode !== 'ecoute'; }

  surveillerPiano() {
    if (this.essai || this.fini) return;
    if (this.mode === 'ecoute') {
      // Pas besoin de piano pour écouter : l'appareil joue. S'il arrive en route, la suite sort du piano.
      if (this.debranche !== !this.piano.branche) this.son.toutCouper();
      this.debranche = !this.piano.branche;
    } else if (!this.piano.branche) {
      this.moteur.pause();
      this.debranche = true;
      this.montrerVoile(`${cable}<p>Branche le piano et allume-le.</p><button class="ligne" data-a="ecouter">${ICONES.oreille}<span>Écouter sans piano</span></button>`);
    } else if (this.debranche) {
      this.debranche = false;
      // Le clavier rebranché n'est peut-être pas le même.
      if (!!this.zone !== !!this.piano.petit) { this.nouveau(); return; }
      if (this.pret) this.montrerDepart();
      else this.montrerPause();
    }
    this.afficherCommandes();
  }

  montrerVoile(html, classe = '') { this.voile.className = `voile ${classe}`; this.voile.innerHTML = html; this.voile.hidden = false; }
  cacherVoile() { this.voile.hidden = true; this.voile.innerHTML = ''; }

  /** L'accompagnement prend l'instrument choisi ; la partie des mains reste au piano. */
  accompagner(on, midi, velocite, n) {
    if (on && !this.accompagnement && this.mode !== 'ecoute') return;
    const force = velocite * this.reglages.volume;
    // Les accords graves s'entendent moins dans des écouteurs que sur le piano : on les joue un peu plus fort.
    if (this.reglages.sonTablette || !this.piano.sortie) this.son.jouer(on, midi, n?.main === 'A' ? force * 1.3 : force, 0, `${n?.main === 'A' ? 'accompagnement' : 'mains'}:${midi}`);
    else this.piano.jouer(on, midi, force, n?.main === 'A' ? VOIES.accompagnement : VOIES.mains);
  }

  note({ on, midi, quand }) {
    if (!on) { this.scene.relacher(midi); this.lacher(midi); return; }
    const maintenant = performance.now();
    if (this.fini) {
      if ((midi === DO || (this.zone && midi % 12 === 0)) && maintenant - this.fini > 1500) { if (this.perdu) this.nouveau(); else this.suite(); }
      else this.scene.enfoncer(midi, 'libre');
      return;
    }
    if (this.bloque) return;
    if (this.pret) {
      this.scene.enfoncer(midi, 'libre');
      if (this.moteur.groupes[0]?.notes.some((n) => n.midi === midi)) this.partir();
      return;
    }
    if (!this.moteur.enCours) return;
    const attendues = this.moteur.attendues();
    const r = this.moteur.noteJouee(midi, maintenant, maintenant - (quand ?? maintenant));
    this.scene.enfoncer(midi, r?.type === 'jouee' ? 'juste' : 'libre');
    if (r?.type === 'jouee') this.scene.feter(midi, maintenant);
    else if (r?.type === 'fausse' && this.mode === 'attente' && attendues.length) {
      const vers = attendues.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a)).midi;
      if (vers !== midi) this.scene.guider(midi, vers, maintenant);
    }
  }

  evenement(e) {
    if (e.type === 'pulsation') {
      const audible = this.reglages.metronome && (this.mode === 'tempo' || e.decompte);
      if (audible && this.mode !== 'attente') this.son.tic(e.fort);
      const d = this.$('.decompte');
      if (this.mode === 'tempo' && e.decompte) {
        d.hidden = false;
        d.textContent = Math.max(1, Math.round((this.moteur.origine - e.temps) / this.moteur.pulsation));
      } else d.hidden = true;
    } else if (e.type === 'jouee' || e.type === 'fausse' || e.type === 'manquee') {
      this.frapper(e);
    } else if (e.type === 'fin') {
      // On quitte la boucle du moteur avant de changer d'écran.
      queueMicrotask(() => this.terminer(e));
    }
  }

  terminer(bilan) {
    if (this.ecouteurs.signal.aborted) return;
    this.fini = performance.now();
    // Avant de noter les étoiles : le butin dépend de celles qu'on avait déjà.
    const butin = this.mode === 'ecoute' ? '' : this.finirCombat(bilan);
    this.surFin?.(bilan, this.mode);
    if (this.mode === 'ecoute') {
      // Écouter pendant une étape à jouer ne la fait pas passer.
      if (this.guide && this.modeEtape === 'ecoute') return this.suite();
      this.mode = this.modeEtape === 'ecoute' ? 'attente' : this.modeEtape;
      return this.nouveau();
    }
    const faibles = this.mesuresFaibles();
    this.son.bravo();
    this.montrerVoile(`<div class="resultat">
      ${bilan.etoiles ? etoiles(bilan.etoiles) : '<button class="ligne" data-a="ralentir"><b>🐢</b> Plus lentement</button>'}
      ${butin}
      ${this.profil.petit ? '' : `<p>${Math.round(bilan.precision * 100)} % des notes ${this.mode === 'attente' ? 'justes du premier coup' : 'jouées à temps'}</p>`}
      ${!this.profil.petit && faibles ? `<button class="ligne" data-a="revoir">${ICONES.boucle} Revoir ${faibles.nom}</button>` : ''}
      <div class="rang"><button class="gros second" data-a="reprendre" aria-label="Rejouer">${ICONES.reprendre}</button>
      <button class="gros" data-a="suite" aria-label="Continuer">${ICONES.jouer}<small>${touchDo}</small></button></div></div>`);
    this.afficherCommandes();
  }

  /** Mesure la plus ratée, avec sa voisine, pour proposer une boucle. */
  mesuresFaibles() {
    const { mesures } = this.morceau;
    const fautes = mesures.map((m) => {
      const dans = (t) => t >= m.debut - 1e-6 && t < m.debut + m.duree - 1e-6;
      return this.moteur.groupes.filter((g) => dans(g.temps) && (g.faute || g.notes.some((n) => n.etat === 'manquee'))).length;
    });
    const pire = fautes.indexOf(Math.max(...fautes));
    if (!fautes[pire] || mesures.length < 4) return null;
    const fin = Math.min(pire + 1, mesures.length - 1);
    this.passage = [Math.min(pire, fin - 1), fin];
    return { nom: `les mesures ${mesures[this.passage[0]].numero} et ${mesures[fin].numero}` };
  }

  suite() {
    // Le monstre s'est sauvé : on le rattrape avant de passer au suivant.
    if (this.combat && this.aventure.suivant && this.combat.vie > 0) return this.nouveau();
    if (this.surSuite) this.surSuite(); else this.surRetour();
  }

  clic(e) {
    const b = e.target.closest('button');
    if (!b) {
      if (e.target === this.canvas) {
        if (this.toucheTactile) { this.toucheTactile = false; return; }
        this.suspendre();
      }
      return;
    }
    this.son.reveiller();
    if (b.dataset.mode) { this.mode = b.dataset.mode; return this.nouveau(); }
    if (b.dataset.mains) { this.mains = b.dataset.mains; return this.nouveau(); }
    if (b.dataset.mesure) return this.choisirMesure(Number(b.dataset.mesure));
    switch (b.dataset.a) {
      case 'retour': return this.surRetour();
      case 'envoyer': return this.surEnvoyer();
      case 'reprendre': return this.nouveau();
      case 'pause': return this.moteur.enCours ? this.suspendre() : !this.fini && !this.bloque ? this.partir() : undefined;
      case 'reculer': return this.deplacer(this.moteur.mesure - 1);
      case 'avancer': return this.deplacer(this.moteur.mesure + 1);
      case 'partir': return this.bloque ? undefined : this.partir();
      case 'ecouter': this.mode = 'ecoute'; return this.nouveau();
      case 'doux': this.mode = 'attente'; return this.nouveau();
      case 'ralentir':
        this.vitesse = Math.max(0.4, this.vitesse - 0.2);
        this.$('input').value = this.vitesse * 100;
        return this.nouveau();
      case 'suite': return this.suite();
      case 'outils': this.outils = !this.outils; return this.afficherCommandes();
      case 'vue': this.vue = this.vue === 'chute' ? 'portee' : 'chute'; return this.changerVue();
      case 'accompagnement':
        this.accompagnement = !this.accompagnement;
        if (!this.accompagnement) this.moteur.silence();
        return this.afficherCommandes();
      case 'boucle': return this.basculerBoucle();
      case 'revoir': return this.boucler(...this.passage);
      default: return undefined;
    }
  }

  changerVue() {
    this.scene = new Scene(this.canvas, this.morceau, this.optionsScene());
    this.afficherCommandes();
  }

  basculerBoucle() {
    if (this.boucle) { this.boucle = null; this.passage = null; return this.nouveau(); }
    const i = Math.max(0, this.morceau.mesures.findLastIndex((m) => m.debut <= this.moteur.pos + 1e-6));
    const de = Math.min(i, Math.max(0, this.morceau.mesures.length - 2));
    return this.boucler(de, Math.min(de + 1, this.morceau.mesures.length - 1));
  }

  boucler(de, a) {
    const m = this.morceau.mesures;
    this.passage = [de, a];
    this.boucle = { de: m[de].debut, a: m[a].debut + m[a].duree };
    this.ancre = null;
    this.outils = true;
    this.nouveau();
  }

  /** Premier appui : début du passage. Deuxième appui : fin. */
  choisirMesure(i) {
    if (this.ancre === null || this.ancre === undefined) { this.boucler(i, i); this.ancre = i; } else {
      const [de, a] = [Math.min(this.ancre, i), Math.max(this.ancre, i)];
      this.boucler(de, a);
    }
  }

  barreMesures() {
    this.$('.mesures').innerHTML = `<p>Touche la première mesure, puis la dernière.</p>${this.morceau.mesures
      .map((m, i) => `<button data-mesure="${i}" aria-label="Mesure ${m.numero}">${m.numero}</button>`).join('')}`;
  }

  afficherCommandes() {
    const marquer = (sel, actif) => this.racine.querySelectorAll(sel).forEach((b) => b.setAttribute('aria-pressed', String(actif(b))));
    marquer('[data-mode]', (b) => b.dataset.mode === this.mode);
    marquer('[data-mains]', (b) => b.dataset.mains === this.mains);
    marquer('[data-a=accompagnement]', () => this.accompagnement);
    marquer('[data-a=boucle]', () => !!this.boucle);
    marquer('[data-mesure]', (b) => !!this.boucle && Number(b.dataset.mesure) >= this.passage[0] && Number(b.dataset.mesure) <= this.passage[1]);
    this.$('.mesures').hidden = !this.boucle;
    this.$('[data-a=vue]').innerHTML = this.vue === 'chute' ? `${ICONES.portee}<span>Partition</span>` : `${ICONES.chute}<span>Notes</span>`;
    this.$('[data-v]').textContent = `${Math.round(this.vitesse * 100)} %`;
    this.$('.outils').hidden = !this.outils;
    this.$('[data-a=outils]').setAttribute('aria-expanded', String(this.outils));
    const p = this.$('[data-a=pause]');
    p.innerHTML = this.moteur.enCours ? ICONES.pause : ICONES.jouer;
    p.setAttribute('aria-label', this.moteur.enCours ? 'Pause' : 'Jouer');
    p.disabled = !!this.fini;
  }

  trame() {
    this.image = requestAnimationFrame(() => this.trame());
    const maintenant = performance.now();
    this.moteur.avancer(maintenant);
    if (this.duel && !this.fini) this.montrerDuel();
    this.scene.dessiner(this.moteur, maintenant, this.pret ? this.moteur.groupes[0]?.notes : null);
  }

  fermer() {
    cancelAnimationFrame(this.image);
    this.ecouteurs.abort();
    this.observateur.disconnect();
    this.moteur.pause();
    this.piano.toutCouper();
    this.son.toutCouper();
    this.verrou?.release?.();
  }
}

const touchDo = '<svg viewBox="0 0 60 40" role="img" aria-label="ou joue le do du milieu"><path d="M2 2h56v36H2z" fill="#fdf8ea"/><path d="M2 2h18.700v36H2z" fill="#ffb938"/><path d="M20.700 2v36M39.300 2v36" stroke="#15302c" stroke-width="2"/><path d="M15 2h11v22H15zM34 2h11v22H34z" fill="#15302c"/></svg>';
export { touchDo };

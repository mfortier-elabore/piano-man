// Écran de jeu : relie le moteur, la scène, le piano et les commandes.

import { Moteur } from './moteur.js';
import { Scene } from './scene.js';
import { placer } from './mains.js';
import { ICONES, cable, etoiles } from './dessins.js';
import { VOIES } from './midi.js';
import { Arene } from './arene.js';
import { Combat, etaler, etoilesContinues } from './aventure.js';
import { assaille, declencher } from './eclats.js';
import { Dormeur, Ruban, mesurer, reperesDe, reprendreA } from './toucher.js';
import { monstreEndormi } from './dessins.js';

const MODES = [['ecoute', 'oreille', 'Écouter'], ['attente', 'main', 'À mon rythme'], ['tempo', 'metronome', 'Au tempo']];
// En aventure, les mêmes façons de jouer portent le nom du combat, le vrai combat en premier.
const COMBATS = [['tempo', '⚔️', 'Combat'], ['attente', '🛡️', 'Combat doux'], ['ecoute', 'oreille', 'Écouter']];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Ce que le clavier montre des mains, dans l'ordre du bouton. */
const AFFICHAGES = { main: ['✋', 'Main'], doigts: ['👆', 'Doigts'], non: ['🚫', 'Sans mains'] };
const DO = 60;
const MOTS = { critique: 'COUP CRITIQUE !', parfait: 'Parfait !', tot: 'Un peu tôt', tard: 'Un peu tard', tenue: 'Bien tenue', court: 'Trop court', long: 'Trop long' };

/**
 * options : morceau, mode, mains, vitesse, vue, titre, profil, piano, son, reglages, essai,
 *   guide (étape de leçon : { index, total }), surFin(bilan), surRetour(), surSuite(), surEnvoyer() facultatif,
 *   aventure facultatif : { monstre: { dessin, nom }, gagner(etoiles, feroce) → { or, monte }, suivant: { dessin, nom } ou null,
 *     attirail: dessins de ce que porte le héros, bonus de son arme, teintes des notes,
 *     gagner reçoit aussi la trace du combat { s, v } quand elle peut servir de fantôme,
 *     fantome facultatif : { nom, avatar, forces: force de chaque note, score, vitesse en % }, avec finDuel(score) → { gagne, or } }
 *   endormi facultatif : (etoiles) → { or, monte } ; le morceau se joue tout doucement, sans réveiller le monstre,
 *   surRuban(id, liens) facultatif → { or, monte } : le plus long ruban de notes liées de la partie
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
    this.outils = !this.profil.petit && !this.endormi;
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
          <button data-a="ruban"><b>🎀</b><span>Notes liées</span></button>
          <button data-a="montrer-mains"></button>
        </div>
        <div class="mesures" hidden aria-label="Choisir les mesures à répéter"></div>
      </section>
      <p class="avis" role="status" hidden></p>
      ${Arene.html(this.aventure, this.profil)}
      ${Arene.pointage(this.aventure, this.profil)}
      ${this.endormi ? `<div class="dormeur" data-etat="dort">${monstreEndormi}<p role="status"></p></div>` : ''}
      <div class="scene"><canvas></canvas><b class="longueur-ruban" hidden></b><div class="decompte" hidden></div><div class="voile" hidden></div></div>
    </main>`;
    this.$ = (s) => this.racine.querySelector(s);
    if (this.aventure) this.arene = new Arene(this.racine, this.aventure);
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
    this.replies = false;
    // Un duel se joue dans les conditions du fantôme : vrai combat, tout le morceau, à sa vitesse.
    if (this.aventure?.fantome) Object.assign(this, { mode: 'tempo', mains: this.presentes, boucle: null, vitesse: this.aventure.fantome.vitesse / 100 });
    this.adapter();
    this.moteur = new Moteur(this.morceau, {
      mode: this.mode, mains: this.mains, vitesse: this.vitesse, boucle: this.boucle,
      // On entend la musique avec un léger retard : la marge est plus large après la note qu'avant.
      ...(this.aventure?.fantome?.direct ? { gelMaxMs: 10000 } : {}),
      fenetreMs: this.profil.petit ? 320 : 220, apresMs: this.profil.petit ? 600 : 400, elanMs: this.profil.petit ? 200 : 140,
      envoyer: (on, midi, velocite, n) => this.accompagner(on, midi, velocite, n),
      pedaler: (valeur) => {
        if (this.reglages.sonTablette || !this.piano.sortie) this.son.pedaler(valeur, 'mains'); else this.piano.pedaler(valeur, VOIES.mains);
      },
      signaler: (e) => this.evenement(e),
    });
    this.scene = new Scene(this.canvas, this.morceau, this.optionsScene());
    this.fini = false;
    this.preparerToucher();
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
      teintes: this.aventure?.teintes, ambiance: this.aventure?.element, montrerMains: this.affichageMains(), monstre: enCombat ? this.aventure.monstre.dessin : null,
    };
  }

  affichageMains() { return AFFICHAGES[this.profil.montrerMains] ? this.profil.montrerMains : 'main'; }

  /* ---------- Le toucher : notes liées et monstre endormi ---------- */

  preparerToucher() {
    this.ruban = this.mode === 'ecoute' || this.profil.ruban === false ? null : new Ruban(this.moteur.eleve, { toleranceMs: this.profil.petit ? 120 : 50 });
    this.dormeur = this.endormi && this.mode !== 'ecoute' ? new Dormeur() : null;
    this.montrerRuban();
    this.montrerDormeur();
  }

  montrerRuban() {
    this.scene.ruban = this.ruban;
    const n = this.ruban?.longueur ?? 0;
    const b = this.$('.longueur-ruban');
    b.hidden = n < 2;
    b.textContent = `🎀 ${n + 1}`;
  }

  montrerDormeur(genre = null) {
    if (!this.endormi) return;
    const { etat = 'dort', plumes = 0 } = this.dormeur ?? {};
    const el = this.$('.dormeur');
    el.dataset.etat = etat;
    // Le rêve s'embellit à chaque note douce : c'est le sommeil qui est beau à voir, pas le réveil.
    el.style.setProperty('--reve', Math.min(1, plumes / Math.max(8, this.moteur.groupes.length * 0.75)));
    el.querySelector('p').textContent = etat === 'reveille' ? 'Oh ! Joue tout doucement, il va se rendormir.' : etat === 'oeil' ? 'Chut… il ouvre un œil.'
      : genre === 'plume' ? '🪶 Tout doux' : genre ? 'Plus doucement…' : 'Joue sans réveiller le monstre.';
  }

  /** Fin de la partie : le ruban le plus long, et l'or d'un nouveau record. */
  finirRuban() {
    const r = this.ruban;
    if (!r || this.boucle || r.record < 2) return '';
    const { or = 0, monte = null } = this.surRuban?.(this.morceau.id, r.record) ?? {};
    return `<p class="bilan-ruban">🎀 Ruban de ${r.record + 1} notes liées${or ? ` <b>💰 +${or}</b>` : ''}</p>${this.promotion(monte)}`;
  }

  promotion(monte) { return monte ? `<p class="promotion">${esc(monte.dessin)} Te voilà ${esc(monte.nom)} !</p>` : ''; }

  /** Fin du monstre endormi. Sauter une grande partie de l'air ne compte pas. */
  finirDormeur() {
    const joues = this.moteur.eleve.filter((n) => n.etat === 'jouee').length;
    if (this.boucle || joues < this.moteur.eleve.length * 0.6) return '<p class="butin">Joue l’air au complet pour gagner des étoiles.</p>';
    const { etoiles: gagnees, reveils } = this.dormeur;
    const { or, monte } = this.endormi(gagnees);
    const phrase = gagnees === 3 ? 'Il a dormi jusqu’au bout !' : reveils ? 'Il s’est rendormi. Essaie de jouer encore plus doucement.' : 'Il a dormi, mais d’un œil. Encore plus doucement ?';
    return `${etoiles(gagnees)}<p class="butin">😴 ${phrase}${or ? ` <b>💰 +${or}</b>` : ''}</p>${this.promotion(monte)}`;
  }

  /* ---------- Aventure : le morceau est un monstre ---------- */

  /** Coup critique ou coup spécial : l'effet part de la touche jouée et grandit quand ils se suivent. */
  eclater(midi, special = false) {
    const { mot, montrer, tonnerre } = declencher(this.aventure.eclats, special, !special);
    this.suiteCritiques = (this.suiteCritiques ?? 0) + 1;
    this.scene.critique(midi, performance.now(), mot ?? (special ? 'COUP SPÉCIAL !' : MOTS.critique), this.suiteCritiques, montrer);
    if (tonnerre) this.son.tonnerre(tonnerre);
  }

  /** Pas de combat en écoutant ni en répétant un passage. Au tempo, le combat est féroce : on peut perdre, sauf les 5 à 7 ans. */
  preparerCombat() {
    this.perdu = false;
    this.tenues = new Map(); // notes justes encore enfoncées : touche → { debut, dureeMs, parfaite }
    this.suiteCritiques = 0;
    if (!this.aventure) return;
    this.combat = this.mode === 'ecoute' || this.boucle ? null : new Combat(this.moteur.eleve.length, this.mode === 'tempo' && !this.profil.petit, this.aventure.bonus ?? 0, this.aventure.pouvoirs ?? {}, this.aventure.rage ?? 1);
    this.arene.preparer(this.combat, () => ({ etoiles: etoilesContinues(this.moteur.bilan().precision), vitesse: this.toutJoue ? this.vitesse : null }));
    this.preparerDuel();
  }

  /** Défi en différé : le fantôme refait son combat pendant le mien. Il faut le même morceau, note pour note. */
  preparerDuel() {
    const { fantome } = this.aventure;
    // fantome.direct : un joueur en direct. Son pointage arrive par le réseau (direct.lui) au lieu d'une trace.
    this.duel = fantome && this.combat?.feroce && (fantome.direct || fantome.chante || fantome.forces.length === this.moteur.eleve.length) ? { suivant: 0, somme: 0, affiche: '' } : null;
    if (this.duel && fantome.chante) {
      // Le combat chanté est étalé sur mes notes, sans changer son total.
      const n = this.moteur.eleve.length;
      this.duel.forces = etaler(fantome.forces, n);
      fantome.echelle = fantome.forces.length / n;
    }
    this.racine.querySelector('.jeu').classList.toggle('en-duel', !!fantome);
    this.$('.pointage').hidden = !this.duel;
    if (fantome && !this.duel && this.combat) { this.$('.avis').textContent = 'Ce morceau a changé depuis le combat du fantôme : pas de duel cette fois.'; this.$('.avis').hidden = false; }
    this.montrerDuel();
  }

  /** Mon pointage. echelle : contre le fantôme d'une voix, dont la mélodie a moins de notes que le piano. */
  get score() { return Math.round(this.combat.score * (this.aventure.fantome.echelle ?? 1)); }

  /** Le fantôme marque ses points au moment où ses notes passent. */
  montrerDuel() {
    const d = this.duel;
    if (!d) return;
    const { eleve, pos } = this.moteur;
    const { direct, forces } = { ...this.aventure.fantome, ...(d.forces ? { forces: d.forces } : {}) };
    while (!direct && d.suivant < eleve.length && eleve[d.suivant].debut <= pos + 1e-6 && this.moteur.enCours) d.somme += forces[d.suivant++];
    const [moi, lui] = [this.score, direct ? direct.lui : Math.round(d.somme * 10)];
    if (d.affiche === `${moi}/${lui}`) return;
    d.affiche = `${moi}/${lui}`;
    direct?.marquer(moi);
    this.$('[data-moi]').textContent = moi;
    this.$('[data-lui]').textContent = lui;
    this.$('.pointage').classList.toggle('devant', moi > lui);
  }

  /** Vrai combat sur le morceau au complet. */
  get toutJoue() { return this.combat.feroce && this.mains === this.presentes && this.morceau === this.complet; }

  /** Une trace ne sert de fantôme que pour un vrai combat sur tout le morceau, les deux mains s'il y en a deux. */
  traceDuCombat() {
    if (!this.toutJoue) return null;
    return { s: this.combat.trace(this.moteur.eleve), v: Math.round(this.vitesse * 100) };
  }

  finirDuel() {
    if (!this.duel) return '';
    // En direct, le résultat dépend aussi de la fin de l'autre joueur : l'application le compose.
    if (this.aventure.fantome.direct) return this.aventure.finDuel(this.combat.score);
    const { nom, score } = this.aventure.fantome;
    this.$('[data-lui]').textContent = score;
    return Arene.issueDuel(nom, this.score, score, this.aventure.finDuel(this.score));
  }

  /** Combat féroce : la durée compte aussi. La touche se relève, on juge la tenue de la note. */
  lacher(midi) {
    const tenue = this.tenues?.get(midi);
    if (!tenue) return;
    this.tenues.delete(midi);
    if (!this.combat?.feroce || this.fini || !this.moteur.enCours) return;
    const { mot, degats } = this.combat.relache(performance.now() - tenue.debut, tenue.dureeMs, tenue.parfaite, tenue.note);
    this.arene.animer(mot === 'critique' ? 'special' : degats ? 'touche' : 'rate', MOTS[mot]);
    if (mot === 'critique') this.eclater(midi); else this.suiteCritiques = 0;
    if (degats) this.arene.degats(degats, 'monstre', mot === 'critique');
    this.arene.montrerVie();
  }

  /** Ce que le moteur vient de juger : bonne note, fausse note ou note manquée. */
  frapper(e) {
    if (!this.combat || this.fini) return;
    const { feroce } = this.combat;
    if (e.type === 'jouee') {
      const dureeMs = this.moteur.enMs(e.note.duree);
      const { mot, special, degats, tenir } = this.combat.coup(e.ecartMs, dureeMs, e.note);
      this.arene.animer(special || mot === 'critique' ? 'special' : 'touche', !feroce ? '' : special ? 'Coup spécial !' : MOTS[mot]);
      this.arene.degats(degats, 'monstre', special || mot === 'critique');
      if (special || mot === 'critique') this.eclater(e.note.midi, special);
      else { this.scene.reagir('touche', performance.now()); if (!tenir) this.suiteCritiques = 0; }
      const { attaque } = this.aventure.aides ?? {};
      if (attaque && assaille(this.combat.serie)) this.scene.assaut(attaque, performance.now());
      if (tenir) this.tenues.set(e.note.midi, { debut: performance.now(), dureeMs, parfaite: mot === 'parfait', note: e.note });
    } else {
      const recus = this.combat.erreur();
      const { aide } = this.combat;
      this.arene.riposter(e.type === 'manquee' ? 'Manqué' : 'Fausse note');
      this.suiteCritiques = 0;
      if (feroce && aide !== 'pare') this.scene.reagir('riposte', performance.now());
      if (recus) this.arene.degats(recus, 'heros');
    }
    this.arene.montrerVie();
    // On quitte la boucle du moteur avant d'arrêter la musique.
    if (this.combat.perdu) queueMicrotask(() => this.perdre());
  }

  /** Combat féroce : le héros n'a plus de vie. Rien n'est noté, on recommence. */
  perdre() {
    if (this.fini || this.ecouteurs.signal.aborted) return;
    this.fini = performance.now();
    this.replies = true; // les outils laissent la place au résumé, jusqu'à la prochaine partie
    this.perdu = true;
    this.moteur.pause();
    this.piano.toutCouper();
    this.son.toutCouper();
    this.montrerVoile(`<div class="resultat">${this.arene.perdre()}${this.duel ? this.aventure.fantome.direct?.tomber(this.combat.score) ?? '' : ''}
      <button class="ligne" data-a="ralentir"><b>🐢</b> Plus lentement</button>
      <button class="ligne" data-a="doux"><b>🛡️</b> Combat doux : la musique t’attend</button>
      <div class="rang"><button class="gros" data-a="reprendre" aria-label="Recommencer le combat">${ICONES.reprendre}<small>${touchDo}</small></button></div></div>`);
    this.afficherCommandes();
  }

  /** Fin du morceau : le monstre tombe et laisse son or, ou se sauve s'il n'y a aucune étoile. */
  finirCombat(bilan) {
    if (!this.combat) return '';
    this.scene.reagir(bilan.etoiles ? 'vaincu' : 'fuite', performance.now());
    const fin = this.arene.finir(bilan.etoiles, { trace: bilan.etoiles ? this.traceDuCombat() : null, duel: () => this.finirDuel() });
    // En direct, l'autre joueur attend ma fin même si le monstre s'est sauvé.
    return !bilan.etoiles && this.aventure.fantome?.direct ? fin + this.finirDuel() : fin;
  }

  montrerDepart() {
    const depart = this.aventure?.fantome?.direct?.depart;
    if (depart > performance.now()) return this.compterDepart(depart);
    this.montrerVoile(`<div class="depart"><button class="gros" data-a="partir" aria-label="Partir">${ICONES.metronome}</button>
      <p>Joue la première note, puis suis le décompte.</p></div>`, 'leger');
  }

  /** À deux en direct : les deux appareils partent au même instant, sans attendre une première note. */
  compterDepart(depart) {
    this.departFixe = true;
    const montrer = () => {
      const reste = depart - performance.now();
      if (!this.pret || this.ecouteurs.signal.aborted) return;
      if (reste <= 0) { this.departFixe = false; this.partir(depart); return; }
      this.montrerVoile(`<div class="depart"><p class="compte-depart">${Math.ceil(reste / 1000)}</p><p>Les deux joueurs partent ensemble. Mains sur le piano !</p></div>`, 'leger');
      setTimeout(montrer, Math.min(250, reste));
    };
    montrer();
  }

  /** quand : l'instant exact du départ, s'il est fixé d'avance. */
  partir(quand = performance.now()) {
    this.pret = false;
    this.cacherVoile();
    this.moteur.demarrer(quand);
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
    if (this.ruban) { reprendreA(this.ruban, this.moteur.origine); this.montrerRuban(); }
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

  note({ on, midi, quand, velocite = 80, nom = '' }) {
    if (!on) { this.scene.relacher(midi); this.lacher(midi); this.ruban?.relacher(midi, quand ?? performance.now()); return; }
    const maintenant = performance.now();
    if (this.fini) {
      if ((midi === DO || (this.zone && midi % 12 === 0)) && maintenant - this.fini > 1500) { if (this.perdu) this.nouveau(); else this.suite(); }
      else this.scene.enfoncer(midi, 'libre');
      return;
    }
    if (this.bloque) return;
    if (this.pret) {
      this.scene.enfoncer(midi, 'libre');
      if (!this.departFixe && this.moteur.groupes[0]?.notes.some((n) => n.midi === midi)) this.partir();
      return;
    }
    if (!this.moteur.enCours) return;
    const attendues = this.moteur.attendues();
    const r = this.moteur.noteJouee(midi, maintenant, maintenant - (quand ?? maintenant));
    this.scene.enfoncer(midi, r?.type === 'jouee' ? 'juste' : 'libre');
    // Le clavier à l'écran n'a pas de force : ses notes sont toujours douces.
    if (this.dormeur) this.montrerDormeur(this.dormeur.entendre(this.essai && !nom ? 0 : mesurer(velocite, reperesDe(this.reglages.touchers, nom))));
    if (r?.type === 'jouee' && this.ruban) { this.ruban.jouer(r.note, quand ?? maintenant); this.montrerRuban(); }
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
      if (e.type === 'manquee' && this.ruban) { this.ruban.couper(); this.montrerRuban(); }
    } else if (e.type === 'tour') {
      if (this.ruban) reprendreA(this.ruban, this.moteur.debutPassage);
    } else if (e.type === 'fin') {
      // On quitte la boucle du moteur avant de changer d'écran.
      queueMicrotask(() => this.terminer(e));
    }
  }

  terminer(bilan) {
    if (this.ecouteurs.signal.aborted) return;
    this.fini = performance.now();
    this.replies = true; // les outils laissent la place au résumé, jusqu'à la prochaine partie
    // Avant de noter les étoiles : le butin dépend de celles qu'on avait déjà.
    // Le ruban est payé d'abord, pour que la bourse montrée à la fin du combat soit la vraie.
    const ruban = this.mode === 'ecoute' ? '' : this.finirRuban();
    const butin = this.mode === 'ecoute' ? '' : this.finirCombat(bilan);
    const dormeur = this.dormeur ? this.finirDormeur() : '';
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
      ${dormeur || bilan.etoiles ? dormeur || etoiles(bilan.etoiles) : '<button class="ligne" data-a="ralentir"><b>🐢</b> Plus lentement</button>'}
      ${butin}
      ${ruban}
      ${this.profil.petit || dormeur ? '' : `<p>${Math.round(bilan.precision * 100)} % des notes ${this.mode === 'attente' ? 'justes du premier coup' : 'jouées à temps'}</p>`}
      ${bilan.etoiles && this.combat?.feroce && this.aventure?.surDefier ? '<button class="ligne" data-a="lancer-defi"><b>✉️</b> Défier quelqu’un sur ce morceau</button>' : ''}
      ${bilan.etoiles && this.combat && !this.combat.feroce && !this.profil.petit && !this.guide ? '<button class="ligne" data-a="vrai-combat"><b>⚔️</b> Vrai combat : tout l’or, mais le monstre riposte</button>' : ''}
      ${!this.profil.petit && !dormeur && faibles ? `<button class="ligne" data-a="revoir">${ICONES.boucle} Revoir ${faibles.nom}</button>` : ''}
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
      case 'lancer-defi': return this.aventure.surDefier();
      case 'reprendre': return this.nouveau();
      case 'pause': if (this.aventure?.fantome?.direct && !this.fini) return undefined; // à deux, on ne s'arrête pas : l'autre continuerait seul
        return this.moteur.enCours ? this.suspendre() : !this.fini && !this.bloque ? this.partir() : undefined;
      case 'reculer': return this.deplacer(this.moteur.mesure - 1);
      case 'avancer': return this.deplacer(this.moteur.mesure + 1);
      case 'partir': return this.bloque || this.departFixe ? undefined : this.partir();
      case 'ecouter': this.mode = 'ecoute'; return this.nouveau();
      case 'vrai-combat': this.mode = 'tempo'; return this.nouveau();
      case 'doux': this.mode = 'attente'; return this.nouveau();
      case 'ralentir':
        this.vitesse = Math.max(0.4, this.vitesse - 0.2);
        this.$('input').value = this.vitesse * 100;
        return this.nouveau();
      case 'suite': return this.suite();
      case 'outils': this.outils = this.replies || !this.outils; this.replies = false; return this.afficherCommandes();
      case 'vue': this.vue = this.vue === 'chute' ? 'portee' : 'chute'; return this.changerVue();
      case 'accompagnement':
        this.accompagnement = !this.accompagnement;
        if (!this.accompagnement) this.moteur.silence();
        return this.afficherCommandes();
      case 'boucle': return this.basculerBoucle();
      case 'ruban':
        this.profil.ruban = this.profil.ruban === false;
        this.profil.modif = Date.now();
        this.surReglage?.();
        this.ruban = this.profil.ruban && this.mode !== 'ecoute' ? new Ruban(this.moteur.eleve, { toleranceMs: this.profil.petit ? 120 : 50 }) : null;
        this.montrerRuban();
        return this.afficherCommandes();
      case 'montrer-mains': {
        const choix = Object.keys(AFFICHAGES);
        this.profil.montrerMains = choix[(choix.indexOf(this.affichageMains()) + 1) % choix.length];
        this.profil.modif = Date.now();
        this.surReglage?.();
        return this.changerVue();
      }
      case 'revoir': return this.boucler(...this.passage);
      default: return undefined;
    }
  }

  changerVue() {
    this.scene = new Scene(this.canvas, this.morceau, this.optionsScene());
    this.scene.ruban = this.ruban;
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
    marquer('[data-a=ruban]', () => this.profil.ruban !== false);
    marquer('[data-mesure]', (b) => !!this.boucle && Number(b.dataset.mesure) >= this.passage[0] && Number(b.dataset.mesure) <= this.passage[1]);
    this.$('.mesures').hidden = !this.boucle;
    this.$('[data-a=vue]').innerHTML = this.vue === 'chute' ? `${ICONES.portee}<span>Partition</span>` : `${ICONES.chute}<span>Notes</span>`;
    const mains = this.$('[data-a=montrer-mains]');
    mains.hidden = !['D', 'G'].some((m) => placer(this.complet.notes, m));
    mains.innerHTML = `<b>${AFFICHAGES[this.affichageMains()][0]}</b><span>${AFFICHAGES[this.affichageMains()][1]}</span>`;
    this.$('[data-v]').textContent = `${Math.round(this.vitesse * 100)} %`;
    const ouverts = this.outils && !this.replies;
    this.$('.outils').hidden = !ouverts;
    this.$('[data-a=outils]').setAttribute('aria-expanded', String(ouverts));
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

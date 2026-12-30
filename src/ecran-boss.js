// Écran du combat d'improvisation. Les règles sont dans boss-impro.js, la musique passe par Seance.

import { Seance } from './seance.js';
import { BOSS, CombatImpro, MARGE_REPRISE, TEMPO_MAX } from './boss-impro.js';
import { EGALITE, TEXTES } from './juge-impro.js';
import { declencher, Eclats } from './eclats.js';
import { ecrireSymbole } from './grilles.js';
import { Arene } from './arene.js';
import { attirail, heros, imageObjet, objet, vignettes } from './aventure.js';
import { VOIES } from './midi.js';
import { ICONES, cable } from './dessins.js';
import { Scene } from './scene.js';
import { jouerAuDoigt } from './touches.js';

const ETENDUE = { bas: 48, haut: 84 }; // touches montrées avec un grand clavier
const VISE = [60, 77]; // où tombent les motifs du boss, pour placer un petit clavier
const RETARD_MS = 210; // une note reste sur la ligne tant qu'elle peut encore compter
const RETARD_SON_MAX = 300; // ms : au-delà, le navigateur se trompe
const CORAIL = '#ff9b7a'; // les notes du boss
const VOIX_BOSS = 0; // la piste de Seance où le boss joue
const CLAVECIN = 5; // rang dans INSTRUMENTS : on distingue le boss des cordes et du piano
const JUGEMENTS = { fort: ['special', 'Coup fort !'], accord: ['touche', 'Touché !'], sure: ['touche', 'Bien'], passage: ['touche', 'De passage'], faux: ['rate', 'Ça glisse…'], vite: ['rate', 'Facile pour lui…'], varie: ['rate', 'Facile pour lui : varie !'] };
const points = (n) => `${n} point${n > 1 ? 's' : ''}`;
const pourcent = (x) => `${Math.round(Math.abs(x) * 100)} %`;
/** Le tableau après deux solos : une barre et une note par joueur, le meilleur en avant. lignes : [{ dessin, nom, note, gagne }] */
export const tableau = (titre, lignes, phrases) => `<p class="qui-gagne">${titre}</p>
  ${lignes.map((l) => `<div class="note-solo ${l.gagne ? 'gagne' : ''}"><span>${l.dessin} ${l.nom}</span><i><b style="width:${Math.max(2, l.note)}%"></b></i><strong>${l.note}</strong>${l.bonus > 0 ? `<small>🎹 Notes plaquées : +${l.bonus}</small>` : ''}</div>`).join('')}
  ${phrases.filter(Boolean).map((p) => `<p>${p}</p>`).join('')}`;
export const TROP_PROCHE = `Il faut ${EGALITE} points d’écart pour frapper.`;
const mesures = (n) => `${n} mesure${n > 1 ? 's' : ''}`;

/**
 * options : grille, profil, piano, son, reglages, essai, garderReglages(), surRetour(), surRejouer()
 *   or : null hors de l'aventure, sinon { prevoir(equilibre, oreille), gagner(equilibre, oreille), bourse() }
 */
export class EcranBoss {
  constructor(racine, options) {
    Object.assign(this, options);
    this.racine = racine;
    this.ecouteurs = new AbortController();
    this.oreille = !!this.reglages.combatOreille;
    // L'attirail de l'aventure suit le héros ici aussi ; son compagnon le défend contre le boss.
    const porte = heros(this.profil).actif ? heros(this.profil).porte : {};
    this.attirail = heros(this.profil).actif ? attirail(this.profil) : { dessins: [], teintes: null, eclats: [], pouvoirs: {} };
    this.compagnon = objet(porte.compagnon);
    this.combat = this.creerCombat();
    this.seance = new Seance({
      grille: this.combat.grille, tempo: Math.min(TEMPO_MAX, this.grille.tempo), pistes: [{ notes: this.combat.partition, muette: false }],
      envoyer: (...a) => this.envoyer(...a), signaler: (e) => this.evenement(e),
    });
    this.piano.choisirInstrument(VOIES.accompagnement, this.grille.instrument ?? this.reglages.instrument);
    this.piano.choisirInstrument(VOIES.piste(VOIX_BOSS), CLAVECIN);
    this.monter();
    this.surveillerPiano();
    this.image = requestAnimationFrame(() => this.trame());
  }

  creerCombat() { return new CombatImpro(this.grille, { signaler: (e) => this.reagir(e), pouvoirs: this.attirail.pouvoirs }); }

  /* ---------- Écran ---------- */

  /** Le bandeau du haut, pour Arene. */
  bandeau() {
    return { monstre: BOSS, attirail: this.attirail.dessins, ...(this.or && {
      gagner: this.or.gagner, bourse: this.or.bourse, prevoir: (etoiles) => this.or.prevoir(etoiles / 3, this.toutOreille),
    }) };
  }

  /** Les personnages, à gauche des notes. */
  camp() {
    const { compagnon } = this;
    return `<div class="boss"><img src="${BOSS.image}" alt=""></div>
          ${compagnon ? `<div class="compagnon">${imageObjet(compagnon) ? `<img src="${imageObjet(compagnon)}" alt="">` : compagnon.dessin}</div>` : ''}`;
  }

  monter() {
    const aventure = this.bandeau();
    this.racine.innerHTML = `<main class="jeu studio combat-impro">
      <header class="barre">
        <button class="rond" data-a="retour" aria-label="Retour">${ICONES.retour}</button>
        <h1>${this.grille.titre}</h1>
        <span class="mode-oreille" hidden>👂 À l’oreille</span>
        <button class="rond" data-a="jouer"></button>
      </header>
      ${Arene.html(aventure, this.profil)}
      <section class="duel-impro">
        <div class="camp" aria-hidden="true">${this.camp()}</div>
        <div class="tour-impro">
          <p class="annonce" role="status"></p>
          <p class="ensuite"></p>
          <div class="puissance" role="img" aria-label="Puissance de ton attaque"><i></i></div>
          <div class="piste-impro"><canvas></canvas><div class="verdict" role="status" hidden></div></div>
        </div>
        <div class="decompte" hidden></div><div class="voile" hidden></div>
        <canvas class="eclats-impro" aria-hidden="true"></canvas>
      </section>
    </main>`;
    this.$el = this.racine.querySelector('.combat-impro');
    this.$el.ecran = this; // pour les essais
    this.$ = (s) => this.racine.querySelector(s);
    this.arene = new Arene(this.racine, aventure);
    // Le tas montre ce que le héros recevrait si le combat finissait maintenant.
    this.arene.preparer(this.combat, this.or && (() => ({ etoiles: 3 * Math.max(0, this.combat.equilibre), vitesse: 1 })));
    this.poserScene();
    this.eclats = new Eclats(matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.solos = []; // le résultat de chaque manche solo
    this.observateur = new ResizeObserver(() => this.scene.taille());
    this.observateur.observe(this.$('canvas'));
    const { signal } = this.ecouteurs;
    this.$el.addEventListener('click', (e) => this.clic(e.target.closest('button')), { signal });
    this.piano.addEventListener('note', (e) => this.note(e.detail), { signal });
    this.piano.addEventListener('etat', () => this.surveillerPiano(), { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.suspendre(); else this.garderAllume(); }, { signal });
    window.addEventListener('pagehide', () => this.suspendre(), { signal });
    if (this.essai) {
      const trouver = (e) => { const r = this.$('canvas').getBoundingClientRect(); return this.scene.toucheA(e.clientX - r.left, e.clientY - r.top); };
      jouerAuDoigt(this.$('canvas'), { son: this.son, note: (n) => this.note(n), signal, trouver });
    }
    this.garderAllume();
    this.inviter();
  }

  /** Les notes tombent comme dans un morceau : la scène lit la grille du combat et ce que moteur() lui donne. */
  poserScene() {
    const { combat } = this;
    const { grille } = combat;
    const mesures = grille.cases.map((_, i) => ({ debut: i * grille.temps, duree: grille.temps, num: grille.temps, den: 4, numero: i + 1 }));
    const symboles = combat.segments.map((s) => ({ temps: s.debut, symbole: ecrireSymbole(s.accord.symbole) }));
    const morceau = { notes: [], mesures, symboles, quintes: grille.quintes, longueur: grille.longueur, tempos: [{ temps: 0, bpm: this.seance.bpm }] };
    this.scene = new Scene(this.$('canvas'), morceau, {
      noms: this.profil.notes, zone: this.piano.viser(VISE) ?? ETENDUE, teintes: { ...this.attirail.teintes, G: CORAIL }, temps: 5, mini: false,
    });
  }

  /** Ce que la scène dessine : les notes à venir et celles que le combat a jugées. D : le héros, G : le boss. */
  moteur(pos) {
    const { combat, oreille } = this;
    const { boss, parade, impro, essai, solo, replique } = combat.echange;
    const { phase } = combat;
    const fini = combat.gagne !== null;
    const notes = [];
    const poser = (place, main, l, etat) => l.forEach((n, i) => notes.push({ midi: n.midi, debut: place.debut + n.t, duree: n.duree ?? 0.5, main, etat: etat(n, i) }));
    if (solo && !fini) {
      const lui = phase === 'replique' ? combat.defi : [];
      return this.enSolo(pos, [...this.monterNotes(pos, solo, combat.jouees, 'D'), ...this.monterNotes(pos, replique, lui, 'G')], lui.filter((n) => pos >= replique.debut + n.t && pos < replique.debut + n.t + n.duree));
    }
    if (!fini) {
      if (!oreille) poser(boss, 'G', combat.motif, () => 'attente');
      // À l'oreille, seule la première note est montrée ; les autres apparaissent une fois trouvées.
      poser(parade, 'D', combat.attendues.filter((n, i) => !oreille || !i || n.faite), (n) => (n.faite ? 'jouee' : pos > parade.debut + n.t + MARGE_REPRISE ? 'manquee' : 'attente'));
      // Les notes de l'impro partent vers le boss : on les voit revenir pour son essai.
      const defi = phase === 'essai' ? combat.defi : combat.apercuDefi();
      poser(essai, 'G', defi, (n) => (!n.faite ? 'attente' : n.reussie ? 'jouee' : 'ratee'));
    }
    const actives = new Map();
    const sonne = (place, l) => l.forEach((n) => { if (pos >= place.debut + n.t && pos < place.debut + n.t + n.duree) actives.set(n.midi, { midi: n.midi, main: 'G' }); });
    if (!fini && phase === 'boss' && !oreille) sonne(boss, combat.motif);
    if (!fini && phase === 'essai') sonne(essai, combat.defi.filter((n) => n.reussie));
    return {
      pos, notes, actives, mode: 'tempo', apresMs: RETARD_MS, vitesse: 1, enAttente: false,
      deLEtudiant: () => true, attendues: () => (fini ? [] : this.aJouer(pos)),
    };
  }

  /** Pendant un solo rien ne tombe : ce qui vient d'être joué monte du clavier, comme une fumée. */
  monterNotes(pos, place, notes, main) {
    return notes.filter((n) => place.debut + n.t <= pos).map((n) => {
      const debut = place.debut + n.t;
      const fin = Math.max(debut + 0.12, Math.min(pos, debut + (n.duree ?? 8)));
      return { midi: n.midi, debut: 2 * pos - fin, duree: fin - debut, main, etat: 'attente' };
    });
  }

  enSolo(pos, notes, sonnent = []) {
    return {
      pos, notes, actives: new Map(sonnent.map((n) => [n.midi, { midi: n.midi, main: 'G' }])), mode: 'tempo', apresMs: RETARD_MS, vitesse: 1, enAttente: false,
      deLEtudiant: () => true, attendues: () => this.aJouer(pos),
    };
  }

  /** Touches éclairées : la prochaine note du motif à parer, ou les notes de l'accord pendant l'impro. */
  aJouer(pos) {
    const { combat } = this;
    const { phase } = combat;
    if (phase === 'souffle') return combat.motif.slice(0, 1).map(({ midi }) => ({ midi, main: 'D' }));
    if (phase === 'parade') {
      const k = combat.attendues.findIndex((n) => !n.faite && pos < combat.echange.parade.debut + n.t + MARGE_REPRISE);
      return k < 0 || (this.oreille && k > 0) ? [] : [{ midi: combat.attendues[k].midi, main: 'D' }];
    }
    if (!combat.libre) return [];
    const { debut, fin } = combat.place;
    const t = Math.max(debut, Math.min(pos, fin - 1e-3));
    const { accord } = combat.segments.find((s) => t < s.fin);
    const classes = accord.intervalles.map((i) => (accord.racine + i) % 12);
    return [...this.scene.touches.keys()].filter((m) => classes.includes(m % 12)).map((midi) => ({ midi, main: 'D' }));
  }

  /** Avant de partir, ou en pause : comment on joue, et le choix de parer à l'oreille. */
  inviter() {
    const { oreille } = this;
    const reprise = this.combat.index > 0;
    const jusqua = this.or?.prevoir(1, this.toutOreille);
    this.montrerVoile(`<div class="depart">
      <p>${reprise ? 'Joue une note pour reprendre.' : 'Joue une note pour commencer.'}</p>
      <ol><li><b>Séquence</b> : rejoue le motif du boss pour le parer, puis envoie-lui ton impro. S’il trébuche, il a mal${this.compagnon ? `, et ${vignettes([this.compagnon.dessin])} l’embête` : ''}.</li><li><b>Solo</b> : improvise librement, le boss répond sur les mêmes accords. Le meilleur solo frappe !</li><li>Les notes de l’accord <i class="accord"></i> et les <i class="sure"></i> sonnent bien.</li></ol>
      <div class="choix" role="group" aria-label="Comment parer">
        <button data-a="allumees" aria-pressed="${!oreille}">💡<span>Touches allumées</span></button><button data-a="oreille" aria-pressed="${oreille}">👂<span>À l’oreille</span></button></div>
      <small>${oreille ? 'Seule la première note du motif est montrée.' : 'Les touches du motif s’allument.'}${jusqua ? ` <b class="or-promis">Jusqu’à 💰 ${jusqua}</b>` : ''}</small></div>`);
    this.arene.montrerVie();
    this.invite = true;
    this.afficher();
  }

  montrerVoile(html) { const v = this.$('.voile'); v.innerHTML = html; v.hidden = false; }
  /** L'oreille ne paie que si toutes les parades ont été faites ainsi. */
  get toutOreille() { return this.oreille && !this.touchesVues; }

  cacherVoile() { const v = this.$('.voile'); v.hidden = true; v.innerHTML = ''; this.invite = false; }

  afficher() {
    const { enCours } = this.seance;
    const jouer = this.$('.barre [data-a=jouer]');
    jouer.innerHTML = enCours ? ICONES.pause : ICONES.jouer;
    jouer.setAttribute('aria-label', enCours ? 'Pause' : 'Jouer');
    jouer.disabled = this.combat.gagne !== null || (this.debranche && !this.essai);
    this.$('.mode-oreille').hidden = !this.oreille;
  }

  /** Une partie de l'échange commence : son titre, et ce qui vient après. */
  montrerPhase({ phase, echange }) {
    this.$el.dataset.phase = phase;
    if (phase !== 'verdict') this.$('.verdict').hidden = true;
    const { solo } = echange;
    this.annoncer({
      solo: solo && `Ton solo : ${mesures(solo.mesures)} !`, replique: 'Le solo du boss…', verdict: '',
      boss: this.combat.renvoi ? 'Il te renvoie ton motif !' : 'Le boss attaque : écoute !', souffle: 'Prépare-toi…', parade: this.oreille ? 'Pare à l’oreille !' : 'Pare ! Rejoue son motif',
      impro: !solo && `Impro : ${mesures(echange.impro.mesures)} !`, essai: this.combat.riposte ? 'Trop facile pour lui…' : this.combat.defi.length ? 'Le boss essaie ton impro…' : 'Rien à rejouer…',
    }[phase]);
    this.$('.ensuite').textContent = { parade: !solo && `Ensuite, impro : ${mesures(echange.impro.mesures)}`, souffle: solo ? 'Manche solo : invente ce que tu veux' : 'Place tes doigts', solo: 'Libre ! Le meilleur solo frappe', replique: 'Mêmes accords que toi' }[phase] ?? '';
    if (phase === 'souffle' && !solo && !this.oreille) this.touchesVues = true;
    this.scene.points = this.combat.libre ? this.grille.sures : [];
    this.montrerPuissance();
  }

  /** Le tableau du verdict, à la place des notes. */
  montrerVerdict(html) { const v = this.$('.verdict'); v.innerHTML = html; v.hidden = false; }

  /** Les effets de l'arme et du compagnon frappent le boss. Renvoie le mot de l'arme, s'il y en a un. */
  frapper() {
    const { mot, montrer, tonnerre } = declencher(this.attirail.eclats, true);
    for (const e of montrer) this.eclats.lancer(e, performance.now());
    if (tonnerre) this.son.tonnerre(tonnerre);
    return mot;
  }

  annoncer(texte) {
    const annonce = this.$('.annonce');
    annonce.textContent = texte;
    annonce.classList.remove('pop');
    void annonce.offsetWidth;
    annonce.classList.add('pop');
  }

  montrerPuissance() { this.$('.puissance i').style.width = `${Math.min(1, this.combat.puissance / 1.5) * 100}%`; }

  get preparation() { return this.combat.echange.solo ? 'À toi le solo…' : 'Prépare-toi…'; }

  /** Le décompte du souffle, un battement à la fois. */
  compter(t) {
    const { combat } = this;
    if (combat.phase !== 'souffle' || combat.gagne !== null) return;
    const texte = `${this.preparation} ${Math.max(1, Math.ceil(combat.place.fin - t - 1e-6))}`;
    if (this.$('.annonce').textContent !== texte) { this.$('.annonce').textContent = texte; this.son.tic(false); }
  }

  /* ---------- Combat ---------- */

  /** Relance une animation sur le boss ou le compagnon. */
  secouer(classe, qui = '.boss') {
    const b = this.$(qui);
    if (!b) return;
    b.classList.remove('frappe', 'encaisse', 'joue', 'bondit');
    void b.offsetWidth;
    b.classList.add(classe);
  }

  reagir(e) {
    const { arene } = this;
    switch (e.type) {
      case 'phase': this.montrerPhase(e); break;
      case 'juste': arene.animer('esquive', e.decalee ? 'Bonne note, décalée' : 'Oui !'); break;
      case 'faux': arene.animer('rate', 'Raté…'); break;
      case 'note':
        if (e.plaque && !e.esquive) { arene.animer('special', `${e.plaque} !`); this.montrerPuissance(); break; }
        if (e.solo) { if (e.genre) arene.animer('touche', { fort: 'Oui !', accord: 'Bien !' }[e.genre] ?? ''); break; }
        arene.animer(...JUGEMENTS[e.esquive ?? e.genre ?? 'faux']);
        this.montrerPuissance();
        break;
      case 'combo': arene.animer('special', 'Combo ! Motif repris'); break;
      case 'parade':
        if (e.parfaite) arene.animer('garde', 'Parade parfaite !');
        else { arene.animer('riposte', e.part > 0 ? 'Coup en partie paré' : 'Aïe !'); arene.degats(Math.round((1 - e.part) * 30), 'heros', e.part < 0.5); this.secouer('frappe'); }
        arene.montrerVie();
        break;
      case 'defi': if (e.valeur >= 1) arene.animer('special', 'Défi géant !'); else if (e.notes) arene.animer('touche', 'Défi lancé !'); break;
      case 'essai':
        if (e.reussie) { arene.animer('esquive', 'Il l’a eue…'); this.secouer('joue'); break; }
        if (e.bond) arene.animer('special', `${this.compagnon?.dessin ?? ''} le fait rater !`); else if (e.couac) arene.animer('special', this.frapper() ?? 'Couac ! Il trébuche !');
        if (e.degats) arene.degats(Math.max(1, Math.round(e.degats * 100)), '', e.bond);
        this.secouer('encaisse');
        if (e.bond) this.secouer('bondit', '.compagnon');
        arene.montrerVie();
        break;
      case 'riposte': arene.animer('riposte', 'Facile ! Il va te le renvoyer…'); this.secouer('frappe'); break;
      case 'releve': arene.animer('garde', `${this.compagnon?.dessin ?? ''} te relève !`); break;
      case 'verdict': {
        this.solos.push(e);
        const ecart = Math.abs(e.moi - e.lui);
        const heros = e.gagnant === 'heros';
        this.montrerVerdict(tableau(
          !e.gagnant ? 'Égalité !' : `${heros ? 'Tu gagnes' : `${BOSS.nom} gagne`} de ${points(ecart)} !`,
          [{ dessin: this.profil.avatar, nom: 'Toi', note: e.moi, bonus: e.bonus, gagne: heros }, { dessin: `<img src="${BOSS.image}" alt="">`, nom: BOSS.nom, note: e.lui, gagne: e.gagnant === 'boss' }],
          [!e.gagnant ? TROP_PROCHE : heros && TEXTES.force[e.raison], !heros && `💡 ${TEXTES.conseil[e.conseil]}.`],
        ));
        if (heros) { arene.animer('special', this.frapper() ?? 'Ton solo frappe !'); arene.degats(Math.round(e.coup * 100), '', true); this.secouer('encaisse'); }
        if (e.gagnant === 'boss') { arene.animer('riposte', 'Son solo frappe !'); arene.degats(Math.round(e.lui - e.moi), 'heros', true); this.secouer('frappe'); }
        arene.montrerVie();
        break;
      }
      case 'fin': this.conclure(e.gagne); break;
      default:
    }
  }

  /** La musique saute à l'accord final ; le résultat suit. */
  conclure(gagne) {
    this.arene.montrerVie();
    // Versé tout de suite : quitter pendant l'accord final ne fait rien perdre.
    if (gagne && this.or) this.butin = this.or.gagner(this.combat.equilibre, this.toutOreille);
    this.$('.verdict').hidden = true;
    this.$('.annonce').textContent = gagne ? 'Le boss tombe !' : 'Le boss garde l’avantage…';
    this.$('.ensuite').textContent = '';
    this.$el.dataset.phase = 'fin';
    this.scene.points = [];
    this.arene.el.classList.add(gagne ? 'vaincu' : 'defaite');
    this.$('.boss').classList.toggle('tombe', gagne);
    this.seance.allerA(this.combat.finale, performance.now());
    this.seance.finir = 0;
    this.afficher();
  }

  /** Qui a gagné, et de combien. */
  bilan() {
    const { equilibre } = this.combat;
    const gagnes = (qui) => this.solos.filter((s) => s.gagnant === qui).length;
    return `<p class="bilan">${equilibre >= 1 - 1e-6 ? 'Victoire totale' : equilibre <= -1 + 1e-6 ? 'Le boss l’emporte complètement' : equilibre > 0 ? `Tu gagnes avec ${pourcent(equilibre)} d’avance` : `Le boss a ${pourcent(equilibre)} d’avance`}${this.solos.length ? `<br>Solos : toi ${gagnes('heros')}, le boss ${gagnes('boss')}${gagnes(null) ? `, égalité ${gagnes(null)}` : ''}` : ''}</p>`;
  }

  montrerResultat() {
    const { gagne } = this.combat;
    if (gagne) this.son.bravo();
    const perdu = !gagne && this.or?.prevoir(1, this.toutOreille);
    this.montrerVoile(`<div class="resultat"><p class="butin"><img src="${BOSS.image}" alt=""> ${gagne ? `${BOSS.nom} est battu !` : `${BOSS.nom} a gagné cette fois…${perdu ? ` <span>Il garde ses ${perdu} pièces d’or. Bats-le pour les avoir !</span>` : ''}`}${this.butin?.combat ? ` <b>💰 +${this.butin.combat}</b>` : ''}</p>
      ${this.bilan()}
      ${this.butin?.tresor ? `<p class="tresor-rare">💎 Trésor rare : ${this.butin.tresor.nom} ! <b>+${this.butin.tresor.or}</b></p>` : ''}
      ${(this.butin?.missions ?? []).map((m) => `<p class="tresor-rare mission">📜 ${m.nom} <b>+${m.or}</b></p>`).join('')}
      ${this.butin?.monte ? `<p class="promotion">${this.butin.monte.dessin} Te voilà ${this.butin.monte.nom} !</p>` : ''}
      ${this.butin ? `<p class="bourse-finale">Dans ta bourse : 💰 ${this.or.bourse()}${this.butin.geant ? ` <span>${this.butin.geant}</span>` : ''}</p>` : ''}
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

  /** Quand c'est l'application qui joue, sa musique sort un peu après l'heure prévue : on juge et on dessine d'après ce qu'on entend. */
  get retard() {
    if (this.piano.sortie && !this.reglages.sonTablette) return 0;
    return this.seance.enTemps(Math.min(RETARD_SON_MAX, this.son.delai ?? 0));
  }

  note({ on, midi, velocite, quand }) {
    const t = this.seance.enCours ? this.seance.position(quand ?? performance.now()) - this.retard : null;
    if (!on) { this.scene.relacher(midi); if (t !== null) this.combat.relacher(midi, t); return; }
    if (this.invite) { this.partir(); return; }
    const avant = this.combat.attendues.filter((n) => n.faite).length + this.combat.jouees.filter((n) => n.genre).length;
    if (t !== null) this.combat.note(midi, t, velocite);
    const juste = this.combat.attendues.filter((n) => n.faite).length + this.combat.jouees.filter((n) => n.genre).length > avant;
    this.scene.enfoncer(midi, juste ? 'juste' : 'libre');
    if (juste) this.scene.feter(midi, performance.now());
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
      this.poserScene();
      if (this.combat.gagne === null) this.inviter();
    }
  }

  async garderAllume() {
    try { this.verrou = await navigator.wakeLock?.request('screen'); } catch { /* sans gravité */ }
    if (this.ecouteurs.signal.aborted) this.verrou?.release();
  }

  trame() {
    this.image = requestAnimationFrame(() => this.trame());
    const maintenant = performance.now();
    if (this.seance.enCours) {
      // Le combat d'abord : le motif qu'il prépare part avec la musique.
      this.combat.avancer(this.seance.position(maintenant));
      this.seance.avancer(maintenant);
    }
    const pos = this.seance.enCours ? this.seance.position(maintenant) : this.combat.debut - this.combat.temps;
    if (this.seance.enCours) this.compter(pos);
    this.scene.dessiner(this.moteur(this.seance.enCours ? pos - this.retard : pos), maintenant);
    this.dessinerEclats(maintenant);
  }

  /** La foudre, le feu… sur le boss. Les effets sont dessinés pour un monstre à droite : ici il est à gauche, donc en miroir. */
  dessinerEclats(maintenant) {
    if (!this.eclats.liste.length && !this.eclatsVus) return;
    const toile = this.$('.eclats-impro');
    const cadre = toile.getBoundingClientRect();
    const boss = this.$('.boss')?.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const [l, h] = [Math.round(cadre.width * dpr), Math.round(cadre.height * dpr)];
    if (toile.width !== l || toile.height !== h) Object.assign(toile, { width: l, height: h });
    const c = toile.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, l, h);
    // Sur un petit écran le boss n'est que dans le bandeau : l'effet tombe en haut à droite, sans miroir.
    const m = boss?.width ? { x: boss.left + boss.width / 2 - cadre.left, y: boss.top + boss.height / 2 - cadre.top, taille: Math.min(boss.width, boss.height) } : { x: cadre.width - 70, y: 90, taille: 130 };
    if (boss?.width) { c.setTransform(-dpr, 0, 0, dpr, 2 * m.x * dpr, 0); } else c.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.eclats.dessiner(c, m, maintenant, false);
    this.eclats.dessiner(c, m, maintenant, true);
    this.eclatsVus = this.eclats.liste.length > 0;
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

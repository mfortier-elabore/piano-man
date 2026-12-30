// Duel d'improvisation à deux, chacun son tour au même piano : l'un invente, on change de place, l'autre rejoue sur les
// mêmes accords, puis invente à son tour. Sans écran ni MIDI. Le temps se compte en noires depuis le début du duel.
// Les notes sont jugées comme dans le combat contre le boss (boss-impro.js).

import { lireAccord } from './grilles.js';
import { comparer } from './juge-impro.js';
import { AVANCE, Jeu, LIRE_S, MARGE, MARGE_REPRISE, PARFAITE, esquives, forceDe, forceSolo, mesuresPour, puissance, relever, souvenir } from './boss-impro.js';

/**
 * Les tours. Un nombre : une séquence de tant de mesures, que l'autre rejoue. solo : chacun son solo sur les mêmes accords.
 * Celui qui finit un tour au piano commence le suivant ; chacun invente autant que l'autre.
 */
export const TOURS = [2, 2, { solo: 2 }, 2, 2, { solo: 4 }];
const CHANGER_S = 5; // secondes, au moins, pour changer de place
const FORCE = 0.4; // recul de celui qui n'a rien su rejouer d'une impro complète
const INVENTION = 0.08; // ce que gagne une bonne impro, même bien rejouée
const PENALITE = 0.15; // recul de celui qui n'a rien inventé de jouable
const DERNIERE = 0.4; // en temps : on attend un peu la toute dernière note, qui peut arriver en retard
const EGALITE = 0.03; // sous cet avantage, personne ne gagne
const EPS = 1e-6;

/** Écrit tout le duel : la grille déroulée et ses tours. Les accords de l'impro reviennent pour la reprise. */
export function deroulerDuel(grille, tours = TOURS) {
  const { temps } = grille;
  const cases = [];
  const poser = (de, n) => {
    const debut = cases.length * temps;
    for (let i = 0; i < n; i++) cases.push(grille.cases[(de + i) % grille.cases.length]);
    return { debut, fin: cases.length * temps, mesures: n, de };
  };
  const pause = Math.max(2, mesuresPour(CHANGER_S, grille));
  let curseur = 0;
  const echanges = tours.map((tour, i) => {
    const n = tour.solo ?? tour;
    const e = { auteur: i % 2, solo: !!tour.solo, impro: poser(curseur, n), souffle: poser(curseur, pause), parade: poser(curseur, n) };
    curseur += n;
    if (tour.solo) { const lire = mesuresPour(LIRE_S, grille); e.verdict = poser(curseur, lire); curseur += lire; }
    return e;
  });
  const finale = cases.length * temps;
  cases.push([lireAccord(grille.fin)]);
  return { grille: { ...grille, cases, pages: null, cibles: null, longueur: cases.length * temps, finRemplace: true }, echanges, finale };
}

/**
 * Le duel. Les joueurs sont 0 et 1 ; equilibre va de -1 (le joueur 1 l'emporte) à 1 (le joueur 0).
 * gagne : null pendant le duel, puis true (joueur 0), false (joueur 1) ou 'egalite'.
 * signaler(e) : { type: 'phase', phase, echange } · 'note', genre, esquive · 'combo' (impro) · 'invention', valeur, notes
 *   · 'juste', 'faux' (reprise) · 'reprise', part, parfaite · 'verdict', gagnant (0, 1 ou null), notes, raison, conseils, coup (un solo chacun) · 'fin', gagne
 */
export class DuelImpro extends Jeu {
  constructor(grille, { tours = TOURS, signaler = () => {} } = {}) {
    super();
    Object.assign(this, deroulerDuel(grille, tours), { signaler });
    this.lireGrille(grille);
    this.partition = []; // l'application ne joue que l'accompagnement
    Object.assign(this, { feroce: true, pouvoirs: {}, points: 0, total: 1, serie: 0, equilibre: 0, vie: 1, gagne: null });
    this.memoires = [[], []];
    this.traces = [[], []]; // les impros déjà jugées de chacun
    this.index = 0;
    this.reprendre();
  }

  get echange() { return this.echanges[this.index]; }
  /** Où repartir après une pause : le tour en cours se rejoue au complet. */
  get debut() { return this.echange.impro.debut; }
  get place() { return this.echange[this.phase]; }
  get auteur() { return this.echange.auteur; }
  /** Qui est au piano, ou doit s'y asseoir. */
  get joueur() { return this.phase === 'impro' ? this.auteur : 1 - this.auteur; }
  /** Vrai quand celui qui est au piano improvise. */
  get libre() { return this.phase === 'impro' || (this.echange.solo && this.phase === 'parade'); }
  get memoire() { return this.memoires[this.auteur]; }
  get puissance() { return this.phase === 'impro' ? puissance(this.jouees, this.echange.impro.mesures, this.temps, this.memoire).valeur : 0; }

  reprendre() {
    if (this.avant !== undefined) this.equilibre = this.avant;
    this.avant = this.equilibre;
    Object.assign(this, { jouees: [], tenues: new Map(), combos: 0, motif: [], attendues: [], fautes: 0, geste: null, phase: 'impro', pret: false, premier: null, verdict: null });
  }

  note(midi, t, velocite = 88) {
    if (this.gagne !== null) return;
    const { impro, parade, solo } = this.echange;
    if (solo) {
      const place = this.phase === 'impro' ? impro : parade;
      if (!this.libre && t < parade.debut - MARGE) return; // on change de place
      if (this.phase === 'verdict' || t < place.debut - MARGE || t >= place.fin) return;
      const n = this.garder(midi, t, place.debut, velocite);
      this.signaler({ type: 'note', genre: n.genre, plaque: n.plaque, esquive: null, solo: true });
      return;
    }
    if (this.phase === 'impro') {
      if (t < impro.debut - MARGE || t >= impro.fin) return;
      const n = this.garder(midi, t, impro.debut, velocite);
      const { combos } = puissance(this.jouees, impro.mesures, this.temps, this.memoire);
      this.signaler({ type: 'note', genre: n.genre, plaque: n.plaque, esquive: esquives(this.jouees, this.memoire).at(-1) });
      if (combos > this.combos) this.signaler({ type: 'combo', combos });
      this.combos = combos;
      return;
    }
    // Pendant le changement de place, on peut essayer les touches sans que cela compte.
    if (t < parade.debut - MARGE_REPRISE || !this.attendues.length) return;
    if (!this.rejouer(midi, t, parade.debut) && t >= parade.debut - EPS) this.manquer(midi, t, parade.debut);
  }

  /** À appeler souvent, avec le temps qu'il est. */
  avancer(t) {
    if (this.gagne !== null) return;
    const { impro, parade, solo, verdict } = this.echange;
    if (!this.pret) { this.pret = true; this.annoncer(); }
    if (this.phase === 'impro' && t >= impro.fin + DERNIERE) { this.inventer(); if (this.gagne === null) { this.phase = 'souffle'; this.annoncer(); } }
    if (solo) {
      if (this.phase === 'souffle' && t >= parade.debut) { this.phase = 'parade'; this.annoncer(); }
      if (this.phase === 'parade' && t >= parade.fin + DERNIERE) { this.comparer(); this.phase = 'verdict'; this.annoncer(); }
      if (this.phase === 'verdict' && t >= verdict.fin - AVANCE) this.suivre();
      return;
    }
    if (this.phase === 'souffle' && t >= parade.debut) { this.phase = 'parade'; this.annoncer(); }
    // Le tour suivant commence tout de suite après : on juge juste avant la fin.
    if (this.phase === 'parade' && t >= parade.fin - AVANCE) this.jugerReprise();
  }

  annoncer() { this.signaler({ type: 'phase', phase: this.phase, echange: this.echange }); }

  /** Ce que l'autre aura à rejouer si l'impro s'arrête là. */
  apercuDefi() {
    const { impro } = this.echange;
    const esquivees = esquives(this.jouees, this.memoire); // ce qui est martelé ne se rejoue pas
    return relever(this.jouees.filter((_, i) => !esquivees[i]), impro.fin - impro.debut);
  }

  /** Avance (ou recule, si combien est négatif) l'avantage d'un joueur. */
  pousser(joueur, combien) { this.equilibre = Math.max(-1, Math.min(1, this.equilibre + (joueur ? -combien : combien))); }

  /** Les deux solos sont jugés : le meilleur avance. Trop proches, personne ne recule. */
  comparer() {
    const { auteur, impro, parade } = this.echange;
    const notes = [];
    [[auteur, this.premier, impro], [1 - auteur, this.jouees, parade]].forEach(([joueur, jouees, place]) => {
      notes[joueur] = this.juger(jouees, place, this.traces[joueur]);
      this.traces[joueur].push(notes[joueur].trace);
    });
    const { gagnant, ecart, raison } = comparer(...notes);
    const coup = gagnant === null ? 0 : forceSolo(ecart);
    if (coup) this.pousser(gagnant, coup);
    this.verdict = { gagnant, notes: notes.map((n) => n.note), bonus: notes.map((n) => n.bonus), raison, conseils: notes.map((n) => n.conseil), coup };
    this.signaler({ type: 'verdict', ...this.verdict });
  }

  inventer() {
    if (this.echange.solo) { this.premier = this.jouees; this.jouees = []; this.tenues = new Map(); return; }
    const jugement = this.juger(this.jouees, this.echange.impro, this.traces[this.auteur]);
    this.traces[this.auteur].push(jugement.trace);
    this.valeur = forceDe(jugement.note);
    this.motif = this.apercuDefi();
    this.attendues = this.motif.map((n) => ({ ...n, faite: false }));
    this.pousser(this.auteur, this.motif.length ? INVENTION * this.valeur : -PENALITE);
    this.signaler({ type: 'invention', valeur: this.valeur, notes: this.motif.length });
    if (Math.abs(this.equilibre) >= 1 - EPS) this.terminer();
  }

  jugerReprise() {
    if (this.motif.length) {
      const part = this.partRejouee;
      this.pousser(this.auteur, FORCE * (0.4 + 0.6 * Math.min(1, this.valeur)) * (1 - part));
      this.signaler({ type: 'reprise', part, parfaite: part >= PARFAITE });
    }
    this.suivre();
  }

  suivre() {
    if (Math.abs(this.equilibre) >= 1 - EPS || this.index === this.echanges.length - 1) { this.terminer(); return; }
    if (!this.echange.solo) this.memoire.push(souvenir(this.jouees));
    this.index += 1;
    this.avant = undefined;
    this.reprendre();
    this.pret = true;
    this.annoncer();
  }

  terminer() {
    this.gagne = Math.abs(this.equilibre) < EGALITE ? 'egalite' : this.equilibre > 0;
    this.signaler({ type: 'fin', gagne: this.gagne });
  }
}

// Séance d'improvisation : l'application joue une grille en boucle et enregistre jusqu'à cinq pistes.
// Comme le moteur de leçon, elle ignore l'écran et le MIDI : on lui donne l'heure et les notes jouées.
//
// Le temps se compte en noires depuis le départ. Tout se répète à chaque « tour » (la grille au complet,
// ou la première prise quand on enregistre sans grille).

import { accompagner, accordFinal, improviser } from './grilles.js';

export const MAX_PISTES = 5;
const AVANCE_MS = 90; // notes envoyées un peu d'avance, avec leur heure exacte
const MARGE_DEPART = 0.4; // une note jouée juste avant le premier temps compte pour le premier temps
const MAX_MESURES_LIBRES = 128;
const EPS = 1e-6;

export class Seance {
  /**
   * envoyer(on, midi, velocite, voie, heureMs) ; voie : 'accompagnement' ou le numéro de la piste.
   * pedaler(valeur, voie, heureMs) : pédale d'une piste, de 0 à 127.
   */
  constructor({ grille = null, style = null, role = 'haut', tempo, temps, longueur = null, pistes = [], envoyer = () => {}, pedaler = () => {}, signaler = () => {} }) {
    this.grille = grille;
    this.role = role; // ce que joue l'étudiant : 'haut', 'bas' ou 'deux' (deux personnes au même piano)
    this.battue = grille?.battue ?? 1; // durée d'un battement, en noires : 1,5 en 6/8
    this.style = style ?? grille?.styles[0] ?? null;
    this.temps = temps ?? grille?.temps ?? 4;
    this.bpm = tempo ?? grille?.tempo ?? 90;
    this.longueur = grille?.longueur ?? longueur; // null : pas encore connue (première prise libre)
    this.pistes = Array.from({ length: MAX_PISTES }, (_, i) => pistes[i] ?? null);
    Object.assign(this, { envoyer, pedaler, signaler });
    this.pedaleJouee = 0; // position de la pédale de l'étudiant
    this.pedales = new Map(); // pédales tenues par les pistes : voie → heure du dernier envoi
    this.accompagnement = true;
    this.enCours = false;
    this.prise = null;
    this.arrets = [];
    this.composer();
  }

  composer() {
    const { grille } = this;
    const jouer = (o) => (this.role === 'bas' ? improviser(grille, o) : accompagner(grille, this.style, o));
    this.boucle = grille ? jouer() : [];
    const fin = grille ? accordFinal(grille, this.longueur - (grille.finRemplace ? this.temps : 0)) : [];
    this.sortie = grille ? [
      ...jouer({ dernier: true }),
      ...(this.role === 'bas' ? fin.slice(-3).map((n) => ({ ...n, midi: n.midi + 24 })) : fin),
    ] : [];
  }

  enMs(temps) { return (temps * 60000) / this.bpm; }
  enTemps(ms) { return (ms * this.bpm) / 60000; }
  position(maintenant) { return this.enTemps(maintenant - this.origine); }
  heure(temps) { return this.origine + this.enMs(temps); }
  get tour() { return this.longueur ? Math.max(0, Math.floor((this.vu + EPS) / this.longueur)) : 0; }
  get vide() { return this.pistes.every((p) => !p); }

  changerTempo(bpm, maintenant) {
    if (this.enCours) this.origine = maintenant - (this.position(maintenant) * 60000) / bpm;
    this.bpm = bpm;
  }
  /** Autre section ou accords enrichis. La longueur ne change pas quand des pistes existent. */
  changerGrille(grille) {
    if (!this.vide && grille.longueur !== this.longueur) return false;
    if (grille.longueur !== this.longueur) this.arreter();
    this.grille = grille;
    this.longueur = grille.longueur;
    this.couper('accompagnement');
    this.composer();
    return true;
  }
  changerRole(role) { this.role = role; this.couper('accompagnement'); this.composer(); }
  changerStyle(style) { this.style = style; this.composer(); }

  /** Départ avec une mesure de décompte. */
  demarrer(maintenant) {
    this.enCours = true;
    this.origine = maintenant + this.enMs(this.temps) + 60;
    this.fait = 0; // notes déjà envoyées jusqu'à ce temps
    this.vu = -this.temps; // position annoncée à l'écran
    this.battu = -this.temps;
    this.finir = null;
  }

  arreter() {
    if (this.prise) this.annulerPrise();
    this.enCours = false;
    this.finir = null;
    const maintenant = this.dernier ?? 0;
    for (const a of this.arrets) this.envoyer(false, a.midi, 0, a.voie, Math.max(a.ms, maintenant));
    this.arrets = [];
    for (const voie of [...this.pedales.keys()]) this.relacherPedale(voie);
  }

  /** Finit la grille en beauté : ce tour devient le dernier, ou le suivant s'il s'achève déjà. */
  terminerBientot() {
    if (!this.enCours || !this.grille || this.prise) return;
    const reste = (this.tour + 1) * this.longueur - this.vu;
    this.finir = this.tour + (reste < this.temps + 1 ? 1 : 0);
  }

  /* ---------- Enregistrement ---------- */

  /** La prise commence à la prochaine mesure (ou après le décompte), dure un tour complet et s'arrête seule. */
  enregistrer(piste, maintenant) {
    if (this.prise || this.pistes[piste]) return false;
    this.finir = null;
    if (!this.enCours) this.demarrer(maintenant);
    const pos = this.position(maintenant);
    const debut = pos < 0 ? 0 : (Math.floor((pos + 1) / this.temps) + 1) * this.temps; // au moins un temps pour se placer
    this.prise = { piste, debut, notes: [], tenues: new Map(), pedale: [{ debut: -Infinity, valeur: this.pedaleJouee }] };
    this.signaler({ type: 'prise' });
    return true;
  }

  note({ on, midi, velocite = 64, quand }) {
    const p = this.prise;
    if (!p || !this.enCours) return;
    let t = this.position(quand) - p.debut;
    if (!on) {
      const n = p.tenues.get(midi);
      if (n) { n.duree = Math.max(0.08, t - n.debut); p.tenues.delete(midi); }
      return;
    }
    if (t < -MARGE_DEPART || (this.longueur && t >= this.longueur)) return;
    t = Math.max(0, t);
    const ancienne = p.tenues.get(midi);
    if (ancienne) ancienne.duree = Math.max(0.08, t - ancienne.debut);
    const n = { debut: t, duree: null, midi, velocite };
    p.notes.push(n);
    p.tenues.set(midi, n);
  }

  /** La pédale de l'étudiant bouge. valeur : 0 à 127, avec les positions intermédiaires si le piano les envoie. */
  pedale({ valeur, quand }) {
    const avant = this.pedaleJouee;
    if (valeur === avant || (valeur > 0 && valeur < 127 && Math.abs(valeur - avant) < 4)) return;
    this.pedaleJouee = valeur;
    if (this.prise && this.enCours) this.prise.pedale.push({ debut: this.position(quand) - this.prise.debut, valeur });
  }

  /** Mouvements de pédale de la prise : l'état au départ, puis relâchée avant que la boucle recommence. */
  pedaleGardee({ pedale, debut }) {
    const fin = this.longueur - 0.03;
    const depart = pedale.filter((e) => e.debut <= 0).at(-1).valeur;
    const liste = [{ debut: 0, valeur: depart }, ...pedale.filter((e) => e.debut > 0 && e.debut < fin)];
    if (liste.length === 1 && !depart) return [];
    liste.push({ debut: fin, valeur: 0 });
    return liste.map((e) => ({ debut: (debut + e.debut) % this.longueur, valeur: e.valeur })).sort((a, b) => a.debut - b.debut);
  }

  /** Prise libre : l'arrêt fixe la longueur de la boucle, arrondie à la mesure. */
  arreterPrise(maintenant) {
    const p = this.prise;
    if (!p) return;
    if (this.longueur || !p.notes.length) { this.annulerPrise(); return; }
    const joue = this.position(maintenant) - p.debut;
    // On appuie souvent un peu après le premier temps de la mesure suivante.
    this.longueur = Math.max(1, Math.ceil((joue - 1) / this.temps - EPS)) * this.temps;
    this.garder();
  }

  garder() {
    const { piste, notes, debut } = this.prise;
    const pedale = this.pedaleGardee(this.prise);
    this.prise = null;
    const propres = notes.filter((n) => n.debut < this.longueur - 0.02).map((n) => ({
      ...n, debut: (debut + n.debut) % this.longueur, duree: Math.min(n.duree ?? Infinity, this.longueur - n.debut),
    })).sort((a, b) => a.debut - b.debut);
    if (propres.length) {
      this.pistes[piste] = { notes: propres, muette: false, instrument: 0, ...(pedale.length ? { pedale } : {}) };
      this.rattraper(piste);
    }
    this.signaler({ type: propres.length ? 'gardee' : 'annulee', piste });
  }

  /** Remet la pédale d'une piste où elle doit être quand la piste entre en cours de route. */
  rattraperPedale(piste) {
    const liste = this.pistes[piste].pedale;
    if (!liste?.length || !this.enCours) return;
    const t = ((this.fait % this.longueur) + this.longueur) % this.longueur;
    this.actionner(piste, (liste.filter((e) => e.debut < t).at(-1) ?? liste.at(-1)).valeur, this.dernier ?? 0);
  }

  actionner(voie, valeur, ms) {
    if (!valeur && !this.pedales.has(voie)) return;
    this.pedaler(valeur, voie, ms);
    if (valeur) this.pedales.set(voie, ms); else this.pedales.delete(voie);
  }
  relacherPedale(voie) {
    const ms = this.pedales.get(voie);
    if (ms !== undefined) this.actionner(voie, 0, Math.max(ms, this.dernier ?? 0));
  }

  /** L'envoi a un peu d'avance : on ajoute les toutes premières notes de la piste qui vient d'entrer. */
  rattraper(piste) {
    this.rattraperPedale(piste);
    const pos = this.position(this.dernier);
    for (const n of this.pistes[piste].notes) {
      const t = Math.floor((this.fait - n.debut) / this.longueur) * this.longueur + n.debut;
      if (t >= pos - 0.1 && t < this.fait) this.allumer(n, piste, Math.max(this.dernier, this.heure(t)));
    }
  }

  annulerPrise() {
    const { piste } = this.prise;
    this.prise = null;
    this.signaler({ type: 'annulee', piste });
  }

  basculer(piste) {
    const p = this.pistes[piste];
    p.muette = !p.muette;
    if (p.muette) this.couper(piste); else this.rattraperPedale(piste);
  }

  basculerAccompagnement() {
    this.accompagnement = !this.accompagnement;
    if (!this.accompagnement) this.couper('accompagnement');
  }

  effacer(piste) {
    this.pistes[piste] = null;
    this.couper(piste);
    if (!this.grille && this.vide) { this.longueur = null; this.arreter(); }
  }

  couper(voie) {
    this.relacherPedale(voie);
    this.arrets = this.arrets.filter((a) => {
      if (a.voie !== voie) return true;
      this.envoyer(false, a.midi, 0, voie, this.dernier ?? 0);
      return false;
    });
  }

  /* ---------- Lecture ---------- */

  avancer(maintenant) {
    if (!this.enCours) return;
    this.dernier = maintenant;
    const pos = this.position(maintenant);
    if (this.prise && this.longueur && pos >= this.prise.debut + this.longueur) this.garder();
    if (this.prise && !this.longueur && pos >= MAX_MESURES_LIBRES * this.temps) this.arreterPrise(maintenant);

    const limite = pos + this.enTemps(AVANCE_MS);
    if (limite > this.fait) { this.envoyerEntre(this.fait, limite); this.fait = limite; }
    this.arrets = this.arrets.filter((a) => {
      if (a.ms > maintenant + AVANCE_MS) return true;
      this.envoyer(false, a.midi, 0, a.voie, a.ms);
      return false;
    });

    for (; this.battu <= pos + EPS; this.battu += this.battue) {
      this.signaler({ type: 'pulsation', temps: this.battu, decompte: this.battu < 0, fort: Math.abs(this.battu % this.temps) < EPS });
    }
    this.vu = pos;
    if (this.finir !== null && pos >= (this.finir + 1) * this.longueur + (this.grille.finRemplace ? 0 : this.temps)) {
      this.arreter();
      this.signaler({ type: 'fin' });
    }
  }

  envoyerEntre(de, a) {
    if (!this.longueur) return;
    const premier = Math.max(0, Math.floor((de + EPS) / this.longueur) - 1);
    for (let tour = premier; tour * this.longueur <= a + 1; tour++) {
      const debut = tour * this.longueur;
      const jouer = (notes, voie) => {
        for (const n of notes) {
          const t = debut + n.debut;
          if (t >= de && t < a) this.allumer(n, voie, this.heure(t));
        }
      };
      const apresFin = this.finir !== null && tour > this.finir;
      if (apresFin) break;
      if (this.accompagnement) jouer(tour === this.finir ? this.sortie : this.boucle, 'accompagnement');
      this.pistes.forEach((p, i) => {
        if (!p || p.muette) return;
        for (const e of p.pedale ?? []) if (debut + e.debut >= de && debut + e.debut < a) this.actionner(i, e.valeur, this.heure(debut + e.debut));
        jouer(p.notes, i);
      });
    }
  }

  allumer(n, voie, ms) {
    const ancienne = this.arrets.findIndex((a) => a.voie === voie && a.midi === n.midi);
    if (ancienne >= 0) {
      const [a] = this.arrets.splice(ancienne, 1);
      this.envoyer(false, a.midi, 0, voie, Math.min(a.ms, ms));
    }
    this.envoyer(true, n.midi, n.velocite, voie, ms);
    this.arrets.push({ midi: n.midi, voie, ms: ms + this.enMs(n.duree) });
  }
}

// Moteur de pratique. Il ne connaît ni l'écran ni le MIDI : on lui donne l'heure et les
// notes jouées, il répond par des notes d'accompagnement (envoyer) et des événements (signaler).
//
// Modes :
//   attente  le morceau s'arrête à chaque note jusqu'à ce que l'étudiant la joue
//   tempo    le morceau avance sans attendre, les notes manquées sont comptées
//   ecoute   démonstration : le piano joue tout

const EPS = 1e-6;
const RETARD_ENTREE_MS = 100; // une note arrive jusqu'à 100 ms après la frappe : on attend un peu avant de la dire manquée
const SUR_LE_TEMPS_MS = 80;
const FENETRE_AVANCE_TEMPS = 1.25; // en attente, l'étudiant peut devancer d'un peu plus d'un temps

export class Moteur {
  constructor(morceau, {
    mode = 'attente', mains = 'DG', vitesse = 1, boucle = null, accompagnement = true,
    fenetreMs = 220, apresMs = 380, elanMs = 0, gelMaxMs = 250, envoyer = () => {}, pedaler = () => {}, signaler = () => {},
  } = {}) {
    Object.assign(this, { morceau, mode, mains, vitesse, boucle, accompagnement, fenetreMs, apresMs, elanMs, gelMaxMs, envoyer, pedaler, signaler });
    // La pédale d'un enregistrement s'entend à l'écoute ; on ne la demande jamais à l'étudiant.
    this.pedale = mode === 'ecoute' ? morceau.pedale ?? [] : [];
    this.pedaleBasse = false;
    this.notes = morceau.notes.map((n, i) => ({ ...n, i, etat: 'attendue' }));
    this.deLEtudiant = (n) => mode !== 'ecoute' && n.main !== 'A' && mains.includes(n.main);
    this.eleve = this.notes.filter(this.deLEtudiant);
    this.groupes = [];
    for (const n of this.eleve) {
      const g = this.groupes.at(-1);
      if (g && Math.abs(g.temps - n.debut) < 0.02) g.notes.push(n);
      else this.groupes.push({ temps: n.debut, notes: [n], faute: false, compte: false });
    }
    this.evenements = [];
    for (const n of this.notes) {
      if (this.deLEtudiant(n)) continue;
      const joue = mode === 'ecoute' || this.accompagnement;
      if (!joue) continue;
      this.evenements.push({ temps: n.debut, on: true, n });
      // Un léger détaché permet de rejouer la même touche.
      this.evenements.push({ temps: n.debut + Math.max(n.duree * 0.95, 0.05), on: false, n });
    }
    this.evenements.sort((a, b) => a.temps - b.temps || Number(a.on) - Number(b.on));
    this.actives = new Map();
    const m = morceau.mesures.at(-1);
    this.pulsation = m.den === 8 ? (m.num >= 6 ? 1.5 : 0.5) : 4 / m.den;
    this.fausses = 0;
    this.tours = 0;
    this.enCours = false;
    this.termine = false;
    this.placer(this.debutPassage);
  }

  get debutPassage() { return this.boucle ? this.boucle.de : 0; }
  get finPassage() { return this.boucle ? this.boucle.a : this.morceau.longueur; }

  /** Replace le curseur avant « temps », avec un décompte. */
  placer(temps) {
    this.silence();
    const mesure = this.morceau.mesures.find((m) => m.debut + m.duree > temps + EPS) ?? this.morceau.mesures[0];
    const pleine = (mesure.num * 4) / mesure.den;
    const levee = temps === 0 && mesure.numero === 0 ? pleine - mesure.duree : pleine;
    this.pos = temps - (this.mode === 'tempo' ? levee : Math.min(1, pleine));
    for (const n of this.eleve) if (n.debut >= temps - EPS && n.debut < this.finPassage - EPS) n.etat = 'attendue';
    for (const g of this.groupes) if (g.temps >= temps - EPS && g.temps < this.finPassage - EPS) g.faute = false;
    this.ig = this.groupes.findIndex((g) => g.temps >= temps - EPS);
    if (this.ig < 0) this.ig = this.groupes.length;
    this.ie = this.evenements.findIndex((e) => e.temps >= temps - EPS && e.on);
    if (this.ie < 0) this.ie = this.evenements.length;
    this.ip = this.pedale.findIndex((e) => e.temps >= temps - EPS);
    if (this.ip < 0) this.ip = this.pedale.length;
    this.prochainePulsation = Math.ceil((this.pos - temps) / this.pulsation - EPS) * this.pulsation + temps;
    this.origine = temps;
    this.enAttente = false;
  }

  /** Mesures où l'on peut aller : tout le morceau, ou le passage répété. */
  get mesures() { return this.morceau.mesures.filter((m) => m.debut >= this.debutPassage - EPS && m.debut < this.finPassage - EPS); }
  get mesure() {
    const pos = Math.max(this.pos, this.origine);
    return Math.max(0, this.mesures.findLastIndex((m) => m.debut <= pos + EPS));
  }
  /** Va au début d'une mesure, sans changer la pause ou la lecture en cours. */
  allerA(i) {
    const { mesures } = this;
    this.placer(mesures[Math.max(0, Math.min(i, mesures.length - 1))].debut);
  }

  demarrer(maintenant) { this.enCours = true; this.dernier = maintenant; }
  pause() { this.enCours = false; this.silence(); }
  arreter() { this.pause(); }

  silence() {
    for (const [midi, n] of this.actives ?? []) this.envoyer(false, midi, 0, n);
    this.actives?.clear();
    if (this.pedaleBasse) { this.pedaler(0); this.pedaleBasse = false; }
  }

  bpm(pos = this.pos) {
    let bpm = this.morceau.tempos[0].bpm;
    for (const t of this.morceau.tempos) { if (t.temps <= pos + EPS) bpm = t.bpm; else break; }
    return bpm * this.vitesse;
  }
  enTemps(ms) { return (ms / 60000) * this.bpm(); }
  enMs(temps) { return (temps / this.bpm()) * 60000; }

  get groupeCourant() {
    const g = this.groupes[this.ig];
    return g && g.temps < this.finPassage - EPS ? g : null;
  }

  /** Notes que l'étudiant doit jouer maintenant (pour éclairer les touches). */
  attendues() {
    if (this.mode === 'ecoute') return [];
    if (this.mode === 'attente') return this.groupeCourant?.notes.filter((n) => n.etat === 'attendue') ?? [];
    return this.eleve.filter((n) => n.etat === 'attendue' && n.debut >= this.origine - EPS && n.debut - this.pos <= this.enTemps(this.fenetreMs) && this.pos - n.debut <= this.enTemps(this.apresMs));
  }

  avancer(maintenant) {
    if (!this.enCours || this.termine) return;
    // Un gel de l'écran ne fait pas sauter le morceau. À deux en direct, gelMaxMs est grand : mieux vaut sauter que se décaler de l'autre.
    const dt = Math.max(0, Math.min(maintenant - this.dernier, this.gelMaxMs));
    this.dernier = maintenant;
    let cible = this.pos + this.enTemps(dt);
    this.enAttente = false;
    if (this.mode === 'attente') {
      const g = this.groupeCourant;
      if (g && cible >= g.temps - EPS) { cible = Math.max(this.pos, Math.min(cible, g.temps + this.elan(g))); this.enAttente = true; }
    }
    this.pos = cible;
    this.battre();
    this.jouerJusqua(this.enAttente ? this.groupeCourant.temps - 2 * EPS : this.pos);

    if (this.mode === 'tempo') {
      const w = this.enTemps(this.apresMs + RETARD_ENTREE_MS);
      for (const n of this.eleve) {
        if (n.debut > this.pos - w || n.debut >= this.finPassage - EPS) break;
        if (n.etat === 'attendue' && n.debut >= this.origine - EPS) {
          n.etat = 'manquee';
          this.signaler({ type: 'manquee', note: n });
        }
      }
    }

    const reste = this.mode === 'tempo' ? this.enTemps(this.apresMs + RETARD_ENTREE_MS) : 0; // la dernière note aussi peut venir en retard
    if (this.boucle && this.pos >= this.finPassage + reste - EPS) {
      this.tours += 1;
      this.signaler({ type: 'tour', tours: this.tours });
      this.placer(this.debutPassage);
    } else if (!this.boucle && this.pos >= this.finPassage + reste) {
      this.termine = true;
      this.pause();
      this.signaler({ type: 'fin', ...this.bilan() });
    }
  }

  /** « À mon rythme » : la musique garde un court élan après la note attendue, pour ne pas hoqueter au moindre retard. */
  elan(g) {
    if (g.temps <= this.origine + EPS) return 0;
    const suivant = this.groupes[this.ig + 1]?.temps ?? this.finPassage;
    return Math.max(0, Math.min(this.enTemps(this.elanMs), (Math.min(suivant, this.finPassage) - g.temps) / 2));
  }

  battre() {
    while (this.prochainePulsation <= this.pos + EPS) {
      const t = this.prochainePulsation;
      const decompte = t < this.origine - EPS;
      const fort = this.morceau.mesures.some((m) => Math.abs(m.debut - t) < EPS && m.numero > 0);
      this.signaler({ type: 'pulsation', temps: t, decompte, fort });
      this.prochainePulsation += this.pulsation;
    }
  }

  jouerJusqua(limite) {
    // Dans une boucle, l'accord qui suit le passage ne doit pas s'entendre.
    const max = this.boucle ? Math.min(limite, this.finPassage - 2 * EPS) : limite;
    while (this.ip < this.pedale.length && this.pedale[this.ip].temps <= max) {
      const { valeur } = this.pedale[this.ip++];
      this.pedaler(valeur);
      this.pedaleBasse = valeur > 0;
    }
    while (this.ie < this.evenements.length && this.evenements[this.ie].temps <= max) {
      const { on, n } = this.evenements[this.ie++];
      if (n.debut < this.origine - EPS) continue; // note commencée avant la boucle
      if (on) {
        if (this.actives.has(n.midi)) this.envoyer(false, n.midi, 0, n);
        this.actives.set(n.midi, n);
        this.envoyer(true, n.midi, n.velocite ?? 64, n);
      } else if (this.actives.get(n.midi) === n) {
        this.actives.delete(n.midi);
        this.envoyer(false, n.midi, 0, n);
      }
    }
  }

  /** L'étudiant enfonce une touche. ageMs : délai déjà écoulé depuis la frappe. */
  noteJouee(midi, maintenant, ageMs = 0) {
    if (!this.enCours || this.termine || this.mode === 'ecoute') return null;
    this.avancer(maintenant);
    if (this.termine) return null;
    return this.mode === 'attente' ? this.jugerAttente(midi) : this.jugerTempo(midi, ageMs);
  }

  jugerAttente(midi) {
    const g = this.groupeCourant;
    if (!g) return null;
    const note = g.notes.find((n) => n.midi === midi && n.etat === 'attendue');
    if (!note) {
      if (g.notes.some((n) => n.midi === midi)) return null; // déjà jouée dans cet accord
      return this.fausse(midi, g);
    }
    const avance = g.temps - this.pos;
    if (avance > FENETRE_AVANCE_TEMPS) return { type: 'tot', midi };
    note.etat = 'jouee';
    this.signaler({ type: 'jouee', note, ecartMs: -this.enMs(avance) });
    if (g.notes.every((n) => n.etat === 'jouee')) {
      this.ig += 1;
      // L'accompagnement suit l'étudiant : s'il devance nettement, le morceau le rejoint.
      if (this.enMs(avance) > 150) { this.pos = g.temps; this.battre(); }
      if (this.pos >= g.temps - EPS) this.jouerJusqua(this.pos + EPS);
      this.enAttente = false;
    }
    return { type: 'jouee', note };
  }

  jugerTempo(midi, ageMs) {
    const pos = this.pos - this.enTemps(Math.max(0, Math.min(ageMs, 100)));
    const avant = this.enTemps(this.fenetreMs);
    const apres = this.enTemps(this.apresMs);
    let note = null;
    let enRetard = false;
    for (const n of this.eleve) {
      if (n.debut > pos + avant) break;
      if (n.midi !== midi || n.debut < this.origine - EPS || pos - n.debut > 2 * apres) continue;
      if (n.etat === 'manquee' || (n.etat === 'attendue' && pos - n.debut > apres)) enRetard = true;
      if (n.etat !== 'attendue' || pos - n.debut > apres) continue;
      // Note répétée : une frappe en retard compte pour la première, sauf si elle tombe juste sur la suivante.
      if (!note || Math.abs(n.debut - pos) <= Math.min(this.enTemps(SUR_LE_TEMPS_MS), Math.abs(note.debut - pos))) note = n;
    }
    if (!note) {
      // Déjà comptée comme manquée : on ne pénalise pas une deuxième fois.
      if (enRetard) return { type: 'tard', midi };
      return pos < this.origine - avant ? null : this.fausse(midi, null);
    }
    note.etat = 'jouee';
    this.signaler({ type: 'jouee', note, ecartMs: this.enMs(pos - note.debut) });
    return { type: 'jouee', note };
  }

  fausse(midi, groupe) {
    this.fausses += 1;
    if (groupe) groupe.faute = true;
    const evenement = { type: 'fausse', midi };
    this.signaler(evenement);
    return evenement;
  }

  bilan() {
    if (this.mode === 'ecoute') return { precision: 1, etoiles: 0, fausses: 0, manquees: 0 };
    const manquees = this.eleve.filter((n) => n.etat === 'manquee').length;
    let precision;
    let saute = false;
    if (this.mode === 'attente') {
      // Les notes sautées en avançant ne comptent pas comme réussies.
      const faits = this.groupes.filter((g) => g.notes.every((n) => n.etat === 'jouee'));
      saute = faits.length < this.groupes.length / 2;
      precision = this.groupes.length ? faits.filter((g) => !g.faute).length / this.groupes.length : 1;
    } else {
      const total = Math.max(1, this.eleve.length);
      precision = Math.max(0, (this.eleve.filter((n) => n.etat === 'jouee').length - this.fausses * 0.5) / total);
    }
    const etoiles = precision >= 0.9 ? 3 : precision >= 0.7 ? 2 : (this.mode === 'attente' && !saute) || precision >= 0.4 ? 1 : 0;
    return { precision, etoiles, fausses: this.fausses, manquees };
  }
}

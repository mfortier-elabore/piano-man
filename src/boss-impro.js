// Combat d'improvisation : le boss joue un motif, le héros le pare en le rejouant, puis il improvise ; le boss essaie
// à son tour de rejouer cette impro, et chaque note qu'il rate lui fait mal.
// Sans écran ni MIDI. Le temps se compte en noires depuis le début du combat.
//
// Tout le combat est écrit d'avance comme une longue grille d'accords. Un motif rejoué l'est toujours sur les accords
// où il a été joué : la grille les répète pour la parade du héros et pour l'essai du boss.
// Entre le motif et la parade, une mesure de souffle laisse le temps de se placer.

import { lireAccord, segments, swinguer } from './grilles.js';

export const BOSS = { dessin: '🐉', nom: 'Dragon virtuose', faiblesse: null };
export const TEMPO_MAX = 100; // les grilles rapides sont ralenties : il faut le temps d'écouter et de répondre

/** Chaque échange : mesures du motif du boss, puis mesures d'impro du héros. */
export const ECHANGES = [
  { motif: 1, impro: 2 }, { motif: 1, impro: 2 }, { motif: 2, impro: 4 }, { motif: 1, impro: 1 },
  { motif: 2, impro: 4 }, { motif: 2, impro: 2 }, { motif: 1, impro: 1 }, { motif: 2, impro: 4 },
];
const ESSAI_MAX = 2; // mesures : le boss rejoue le début d'une longue impro

export const MARGE = 0.35; // en temps : écart permis pour une parade, et pour entrer un peu avant la mesure
const SUR_LE_TEMPS = 0.2;
const FORCE_BOSS = 0.3; // recul du héros quand rien n'est paré
const FORCE_HEROS = 0.36; // avance quand le boss rate toute une impro complète
/** Part des notes que le boss rate selon la puissance de l'impro (0 à PUISSANCE_MAX) : une impro géante, il rate tout. */
const partRatee = (puissance) => Math.min(1, 0.25 + 0.5 * puissance);
const BONDS_PAR_COUP = 2; // un compagnon qui arrête un coup dans les morceaux bondit deux fois sur le boss pendant le combat
const COMBO = 0.2; // ce qu'un motif repris ajoute à la puissance
const PUISSANCE_MAX = 1.5;
const RIPOSTE = 0.12; // recul du héros quand le boss a esquivé la moitié de l'attaque ou plus
const ENSEMBLE = 0.08; // en temps : des notes aussi proches forment un accord
const BOUCLE_MAX = 8;
const DEJA_VU = 6; // autant de coups de suite pareils à ceux d'une attaque passée : le boss les connaît
const VITE = 6; // au-delà, en deux temps, c'est du martelage : des triolets passent, un trait rapide aussi
const VALEURS = { fort: 1.3, accord: 0.85, sure: 0.5 };
const FORTS = { 5: [0, 3], 3: [0], 4: [0, 2], '6/8': [0, 1.5] }; // les temps forts selon la mesure
export const PARFAITE = 0.99;
export const AVANCE = 0.25; // une partie est jugée juste avant sa fin : la musique et le motif suivant sont envoyés un peu d'avance
const RYTHMES = [[0, 1, 2], [0, 1.5, 2], [0, 1, 2, 2.5], [0, 0.5, 1, 2]]; // le dernier temps reste libre, pour se préparer
const RYTHMES_6_8 = [[0, 1.5], [0, 1, 1.5], [0, 0.5, 1, 1.5], [0, 1.5, 2]];
const [BAS, HAUT] = [60, 77];
const EPS = 1e-6;

const pc = (n) => ((n % 12) + 12) % 12;
const notesDe = (accord) => accord.intervalles.map((i) => pc(accord.racine + i));

/** Écrit tout le combat : la grille déroulée et les échanges, avec le début de chaque partie. */
export function derouler(grille, echanges = ECHANGES) {
  const cases = [];
  const { temps } = grille;
  let curseur = 0;
  const poser = (de, n) => {
    const debut = cases.length * temps;
    for (let i = 0; i < n; i++) cases.push(grille.cases[(de + i) % grille.cases.length]);
    return { debut, fin: cases.length * temps, mesures: n, de };
  };
  const suite = [];
  for (const { motif, impro } of echanges) {
    const de = curseur;
    const e = { boss: poser(de, motif), souffle: poser(de, 1), parade: poser(de, motif), impro: poser(de + motif, impro) };
    e.essai = poser(e.impro.de, Math.min(ESSAI_MAX, impro));
    curseur += motif + impro;
    suite.push(e);
  }
  const finale = cases.length * temps;
  cases.push([lireAccord(grille.fin)]);
  const deroulee = { ...grille, cases, pages: null, cibles: null, longueur: cases.length * temps, finRemplace: true };
  return { grille: deroulee, echanges: suite, finale };
}

/** Un motif qui sonne bien : il part d'une note de l'accord et avance par petits pas. Notes en temps depuis le début du motif. */
export function inventerMotif(liste, sures, { debut, mesures }, temps, hasard = Math.random, rythmes = RYTHMES) {
  const notes = [];
  let ici = null;
  for (let m = 0; m < mesures; m++) {
    const rythme = rythmes[Math.floor(hasard() * rythmes.length)].filter((t) => t < temps - 0.5);
    rythme.forEach((t, k) => {
      const { accord } = liste.find((s) => debut + m * temps + t < s.fin - EPS);
      const duAccord = notesDe(accord);
      // Pas de note sûre qui frotte à un demi-ton au-dessus d'une note de l'accord.
      const permises = k === 0 ? duAccord : [...new Set([...duAccord, ...sures.filter((n) => !duAccord.includes(pc(n - 1)))])];
      const touches = [];
      for (let n = BAS; n <= HAUT; n++) if (permises.includes(pc(n))) touches.push(n);
      if (ici === null) ici = touches[Math.floor(hasard() * touches.length)];
      else {
        // Un accord de deux notes n'a pas toujours de voisine toute proche : on prend alors la moins loin.
        const autres = touches.filter((n) => n !== ici);
        const portee = Math.max(5, Math.min(...autres.map((n) => Math.abs(n - ici))));
        const pres = autres.filter((n) => Math.abs(n - ici) <= portee);
        ici = pres[Math.floor(hasard() * pres.length)];
      }
      const suivant = rythme[k + 1] ?? t + 1;
      notes.push({ t: m * temps + t, midi: ici, duree: suivant - t - 0.08 });
    });
  }
  return notes;
}

/** Regroupe les notes jouées ensemble. cles : les touches de chaque coup ; rangs : le coup de chaque note. */
function enCoups(notes) {
  const coups = [];
  const rangs = notes.map((n) => {
    if (coups.length && n.t - coups.at(-1).t <= ENSEMBLE) coups.at(-1).touches.push(pc(n.midi)); else coups.push({ t: n.t, touches: [pc(n.midi)] });
    return coups.length - 1;
  });
  return { coups, rangs, cles: coups.map((c) => c.touches.sort((a, b) => a - b).join(' ')) };
}
/** Une attaque, telle que le boss s'en souvient. */
export const souvenir = (notes) => `,${enCoups(notes).cles.join(',')},`;

/**
 * Les notes que le boss esquive, dans l'ordre joué : 'vite' quand elles pleuvent sans arrêt, 'varie' quand la même
 * courte boucle (une à huit notes) revient une troisième fois, ou qu'une phrase
 * d'une attaque passée revient telle quelle (memoire : les souvenirs de ces attaques). Null pour les autres.
 * Un accord compte pour un seul coup.
 */
export function esquives(notes, memoire = []) {
  const { coups, rangs, cles } = enCoups(notes);
  const suites = Array(BOUCLE_MAX + 1).fill(0); // pour chaque longueur de boucle, combien de coups de suite la répètent
  const verdicts = coups.map((c, i) => {
    let boucle = false;
    for (let p = 1; p <= BOUCLE_MAX; p++) {
      suites[p] = i >= p && cles[i] === cles[i - p] ? suites[p] + 1 : 0;
      if (suites[p] > Math.max(p, 3)) boucle = true;
    }
    if (coups.filter((x, k) => k <= i && x.t > c.t - 2 + EPS).length > VITE) return 'vite';
    const phrase = i + 1 >= DEJA_VU && `,${cles.slice(i + 1 - DEJA_VU, i + 1).join(',')},`;
    return boucle || (phrase && memoire.some((m) => m.includes(phrase))) ? 'varie' : null;
  });
  return rangs.map((k) => verdicts[k]);
}

/** Ce que le boss retient d'une impro : une seule note valide à la fois, à la croche, sans les derniers temps (silence). Vide s'il n'y a rien de bon. */
export function retenir(notes, mesures, temps, memoire = [], silence = 1) {
  const cases = new Map();
  const esquivees = esquives(notes, memoire);
  for (const n of notes.filter((_, i) => !esquivees[i])) {
    const t = Math.max(0, Math.round(n.t * 2) / 2);
    if (!n.genre || t > mesures * temps - silence) continue;
    if (!cases.has(t) || cases.get(t) < n.midi) cases.set(t, n.midi);
  }
  // Au plus quatre notes par mesure ; les temps passent avant les contretemps.
  const garde = [];
  for (let m = 0; m < mesures; m++) {
    garde.push(...[...cases].filter(([t]) => Math.floor(t / temps) === m).sort(([a], [b]) => (a % 1) - (b % 1) || a - b).slice(0, 4));
  }
  garde.sort(([a], [b]) => a - b);
  return garde.map(([t, midi], i) => ({ t, midi, duree: Math.min(1, (garde[i + 1]?.[0] ?? t + 1) - t) - 0.08 }));
}

/** Dessin d'une mesure : où tombent ses notes, et si elles montent ou descendent. Null sous trois notes ou au-dessus de six. */
function dessinMesure(notes, m, temps) {
  const cases = new Map();
  for (const n of notes) {
    const t = Math.round(n.t * 2) / 2;
    if (n.genre && Math.floor(t / temps) === m && !cases.has(t)) cases.set(t, n.midi);
  }
  if (cases.size < 3 || cases.size > 6) return null;
  const l = [...cases].sort(([a], [b]) => a - b);
  return l.map(([t, midi], i) => `${t - m * temps}${i ? Math.sign(midi - l[i - 1][1]) : ''}`).join(' ');
}

/**
 * Puissance d'une impro. Chaque temps vaut sa meilleure note, et rien s'il contient une fausse note : jouer plus de notes
 * n'aide pas, taper au hasard non plus. Un temps où le boss a esquivé ne vaut rien. Un temps sur quatre peut rester silencieux. Un motif repris ajoute un combo.
 */
export function puissance(notes, mesures, temps, memoire = []) {
  const parTemps = new Map();
  const esquivees = esquives(notes, memoire);
  for (const [i, n] of notes.entries()) {
    const b = Math.floor(Math.max(0, n.t) + SUR_LE_TEMPS);
    const v = n.genre && !esquivees[i] ? VALEURS[n.genre] : -Infinity;
    parTemps.set(b, v === -Infinity || parTemps.get(b) === -Infinity ? -Infinity : Math.max(v, parTemps.get(b) ?? 0));
  }
  const somme = [...parTemps.values()].reduce((a, v) => a + Math.max(0, v), 0);
  const vus = new Set();
  let combos = 0;
  for (let m = 0; m < mesures; m++) {
    const d = notes.some((n, i) => esquivees[i] && Math.floor(n.t / temps) === m) ? null : dessinMesure(notes, m, temps);
    if (d && vus.has(d)) combos += 1;
    if (d) vus.add(d);
  }
  const base = Math.min(1, somme / (0.75 * mesures * temps));
  return { valeur: Math.min(PUISSANCE_MAX, base + (base > 0 ? combos * COMBO : 0)), combos };
}

/** Ce qu'un combat et un duel d'impro ont en commun : lire la grille déroulée et juger une note. */
export class Jeu {
  lireGrille(grille) {
    this.temps = grille.temps;
    this.balancee = grille.battue === 1.5; // 6/8 : deux battements par mesure
    this.forts = FORTS[this.balancee ? '6/8' : grille.temps];
    this.segments = segments(this.grille);
  }

  /** Genre d'une note d'impro : 'fort' (de l'accord, sur un temps fort), 'accord', 'sure', ou null si elle est fausse. */
  genre(midi, t) {
    const k = this.segments.findIndex((s) => t < s.fin - EPS);
    const { accord, fin } = this.segments[k];
    // Juste avant un changement d'accord, la note peut déjà appartenir au suivant.
    const accords = [accord, ...(t > fin - MARGE && this.segments[k + 1] ? [this.segments[k + 1].accord] : [])];
    if (accords.some((a) => notesDe(a).includes(pc(midi)))) {
      const dans = t % this.temps;
      return [...this.forts, this.temps].some((b) => Math.abs(dans - b) <= SUR_LE_TEMPS) ? 'fort' : 'accord';
    }
    return this.grille.sures.includes(pc(midi)) ? 'sure' : null;
  }

  /** Sur une grille swing, les croches du boss balancent avec l'accompagnement. */
  balancer(notes) { return this.grille.swing ? notes.map((n) => { const t = swinguer(n.t); return { ...n, t, duree: Math.max(0.2, swinguer(n.t + n.duree + 0.08) - t - 0.08) }; }) : notes; }

  /** Quelle note du motif cette touche rejoue, s'il y en a une. debut : celui de la reprise. */
  attendue(midi, t, debut) { return this.attendues.find((n) => !n.faite && pc(n.midi) === pc(midi) && Math.abs(debut + n.t - t) <= MARGE); }

  /** Part du motif rejouée, de 0 à 1 ; deux fausses notes en annulent une bonne. */
  get partRejouee() { return Math.max(0, Math.min(1, (this.attendues.filter((n) => n.faite).length - this.fautes / 2) / this.attendues.length)); }
}

/**
 * Le combat. Il a les champs que lit Arene (feroce, equilibre, serie…).
 * signaler(e) : { type: 'phase', phase, echange } · 'juste', 'faux' (parade) · 'note', genre, esquive (impro) · 'combo'
 *   · 'parade', part · 'defi', valeur, notes (l'impro part vers le boss) · 'essai', rang, reussie, bond (une note du boss)
 *   · 'riposte' · 'fin', gagne
 * pouvoirs : ceux du compagnon du héros (voir BOUTIQUE dans aventure.js) ; pardons dit combien de fois il bondit.
 */
export class CombatImpro extends Jeu {
  constructor(grille, { echanges = ECHANGES, hasard = Math.random, signaler = () => {}, pouvoirs = {} } = {}) {
    super();
    Object.assign(this, derouler(grille, echanges), { hasard, signaler });
    this.lireGrille(grille);
    /** Les notes que l'application joue pour le boss, dans le temps du combat. */
    this.partition = [];
    Object.assign(this, { feroce: true, pouvoirs: {}, bonds: (pouvoirs.pardons ?? 0) * BONDS_PAR_COUP, points: 0, total: 1, serie: 0, equilibre: 0, vie: 1, gagne: null });
    this.memoire = [];
    this.index = 0;
    this.reprendre();
  }

  get echange() { return this.echanges[this.index]; }
  /** Où repartir après une pause : au début de l'échange en cours. */
  get debut() { return this.echange.boss.debut; }
  get place() { return this.echange[this.phase]; }
  get perdu() { return this.gagne === false; }

  /** Commence, ou recommence, l'échange en cours. */
  reprendre() {
    if (this.avant) Object.assign(this, this.avant);
    this.avant = { equilibre: this.equilibre, serie: this.serie, bonds: this.bonds };
    const { boss } = this.echange;
    this.motif = this.balancer(inventerMotif(this.segments, this.grille.sures, boss, this.temps, this.hasard, this.balancee ? RYTHMES_6_8 : RYTHMES));
    this.partition.length = 0;
    this.partition.push(...this.motif.map((n) => ({ debut: boss.debut + n.t, duree: n.duree, midi: n.midi, velocite: 96 })));
    this.attendues = this.motif.map((n) => ({ ...n, faite: false }));
    this.fautes = 0;
    this.jouees = [];
    this.combos = 0;
    this.defi = []; // ce que le boss essaie de rejouer : { t, midi, duree, reussie, bond, faite }
    this.riposte = false;
    this.phase = 'boss';
    this.pret = false;
  }

  /** Le héros joue une touche au temps t. */
  note(midi, t) {
    if (this.gagne !== null) return;
    const { parade, impro } = this.echange;
    if (t < parade.debut - MARGE || t >= impro.fin) return;
    const attendue = this.attendue(midi, t, parade.debut);
    if (attendue) { attendue.faite = true; this.signaler({ type: 'juste', rang: this.attendues.indexOf(attendue) }); return; }
    if (t < impro.debut - MARGE) {
      // Entrer juste avant la mesure n'est pas une faute.
      if (t >= parade.debut - EPS) { this.fautes += 1; this.signaler({ type: 'faux' }); }
      return;
    }
    const u = Math.max(t, impro.debut);
    const n = { t: u - impro.debut, midi, genre: this.genre(midi, u) };
    this.jouees.push(n);
    const { combos } = puissance(this.jouees, impro.mesures, this.temps, this.memoire);
    this.signaler({ type: 'note', genre: n.genre, esquive: esquives(this.jouees, this.memoire).at(-1) });
    if (combos > this.combos) this.signaler({ type: 'combo', combos });
    this.combos = combos;
  }

  /** Puissance de l'attaque en préparation, de 0 à PUISSANCE_MAX. */
  get puissance() { return puissance(this.jouees, this.echange.impro.mesures, this.temps, this.memoire).valeur; }

  /** À appeler souvent, avec le temps qu'il est. */
  avancer(t) {
    if (this.gagne !== null) return;
    const { souffle, parade, impro, essai } = this.echange;
    if (this.phase === 'boss' && !this.pret) { this.pret = true; this.annoncer(); }
    if (this.phase === 'boss' && t >= souffle.debut) { this.phase = 'souffle'; this.annoncer(); }
    if (this.phase === 'souffle' && t >= parade.debut) { this.phase = 'parade'; this.annoncer(); }
    if (this.phase === 'parade' && t >= impro.debut - AVANCE) { this.parer(); if (this.gagne === null) { this.phase = 'impro'; this.annoncer(); } }
    if (this.phase === 'impro' && t >= impro.fin - AVANCE) { this.attaquer(); this.phase = 'essai'; this.annoncer(); }
    if (this.phase !== 'essai') return;
    this.essayer(t - essai.debut);
    if (this.gagne === null && t >= essai.fin - AVANCE) this.suivre();
  }

  annoncer() { this.signaler({ type: 'phase', phase: this.phase, echange: this.echange }); }

  parer() {
    const part = this.partRejouee;
    this.equilibre = Math.max(-1, this.equilibre - FORCE_BOSS * (1 - part));
    this.serie = part >= PARFAITE ? this.serie + 1 : 0;
    this.signaler({ type: 'parade', part, parfaite: part >= PARFAITE });
    if (this.equilibre <= -1 + EPS) this.terminer(false);
  }

  /** Pendant l'impro : ce que le boss aura à rejouer si elle s'arrête là. */
  apercuDefi() { return this.phase === 'impro' ? this.balancer(retenir(this.jouees, this.echange.essai.mesures, this.temps, this.memoire)) : []; }


  /** L'impro part vers le boss : on décide ici des notes qu'il ratera ; le compagnon lui en fait rater une de plus. */
  attaquer() {
    const { essai } = this.echange;
    const valeur = this.puissance;
    const ratees = esquives(this.jouees, this.memoire).filter(Boolean).length;
    this.riposte = ratees > 0 && ratees >= this.jouees.length / 2;
    this.defi = this.balancer(retenir(this.jouees, essai.mesures, this.temps, this.memoire)).map((n) => ({ ...n, reussie: true, bond: false, faite: false }));
    // Une impro martelée ne lui fait pas peur : il la rejoue sans faute.
    if (!this.riposte) {
      this.melanger(this.defi).slice(0, Math.round(this.defi.length * partRatee(valeur))).forEach((n) => { n.reussie = false; });
      const cible = this.bonds > 0 && this.melanger(this.defi.filter((n) => n.reussie))[0];
      if (cible) { this.bonds -= 1; cible.reussie = false; cible.bond = true; }
    }
    this.degats = this.defi.length ? (FORCE_HEROS * Math.min(1, valeur)) / this.defi.length : 0;
    // Une note ratée s'entend : à côté, ou pas du tout quand le compagnon s'en mêle.
    this.partition.push(...this.defi.filter((n) => !n.bond).map((n) => ({ debut: essai.debut + n.t, duree: n.reussie ? n.duree : 0.3, midi: n.midi + (n.reussie ? 0 : 1), velocite: n.reussie ? 92 : 76 })));
    this.signaler({ type: 'defi', valeur, notes: this.defi.length });
  }

  melanger(liste) { return liste.map((n) => [this.hasard(), n]).sort(([a], [b]) => a - b).map(([, n]) => n); }

  /** Le boss rejoue l'impro : u, temps depuis le début de son essai. */
  essayer(u) {
    for (const [rang, n] of this.defi.entries()) {
      if (n.faite || u < n.t || this.gagne !== null) continue;
      n.faite = true;
      if (!n.reussie) this.equilibre = Math.min(1, this.equilibre + this.degats);
      this.signaler({ type: 'essai', rang, reussie: n.reussie, bond: n.bond });
      if (this.equilibre >= 1 - EPS) this.terminer(true);
    }
  }

  suivre() {
    if (this.riposte) {
      this.equilibre = Math.max(-1, this.equilibre - RIPOSTE);
      this.signaler({ type: 'riposte' });
      if (this.equilibre <= -1 + EPS) { this.terminer(false); return; }
    }
    if (this.index === this.echanges.length - 1) { this.terminer(this.equilibre > 0); return; }
    this.memoire.push(souvenir(this.jouees));
    this.index += 1;
    this.avant = null;
    this.reprendre();
    this.pret = true;
    this.annoncer();
  }

  terminer(gagne) { this.gagne = gagne; this.signaler({ type: 'fin', gagne }); }
}

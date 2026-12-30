// Combat d'improvisation : le boss joue un motif, le héros le pare en le rejouant, puis il improvise ; le boss essaie
// à son tour de rejouer cette impro, et chaque note qu'il rate lui fait mal.
// Sans écran ni MIDI. Le temps se compte en noires depuis le début du combat.
//
// Tout le combat est écrit d'avance comme une longue grille d'accords. Un motif rejoué l'est toujours sur les accords
// où il a été joué : la grille les répète pour la parade du héros et pour l'essai du boss.
// Entre le motif et la parade, une mesure de souffle laisse le temps de se placer.

import { EGALITE, ENSEMBLE, comparer, gammeDe, inventerImpro, juger, plaque } from './juge-impro.js';
import { lireAccord, segments, swinguer } from './grilles.js';

export const BOSS = { dessin: '🐉', nom: 'Dragon virtuose', faiblesse: null, image: 'images/monstres/dragon-virtuose.webp' };
export const TEMPO_MAX = 100; // les grilles rapides sont ralenties : il faut le temps d'écouter et de répondre

/** Chaque échange : mesures du motif du boss, puis mesures d'impro du héros. */
/** Les manches alternent : une séquence (parer le motif du boss, puis lui en envoyer une), et un solo chacun sur les mêmes accords. */
export const ECHANGES = [
  { motif: 1, impro: 2 }, { solo: 2, niveau: 42 }, { motif: 1, impro: 2 }, { solo: 4, niveau: 48 },
  { motif: 2, impro: 4 }, { solo: 4, niveau: 54 }, { motif: 2, impro: 2 }, { solo: 4, niveau: 60 },
];

export const MARGE = 0.35; // en temps : pour entrer un peu avant la mesure, ou devancer un changement d'accord
export const MARGE_REPRISE = 0.45; // écart permis pour rejouer une note
const DECALEE = 1; // jusque-là, la bonne note jouée trop tôt ou trop tard compte pour la moitié
const SUR_LE_TEMPS = 0.2;
const FORCE_BOSS = 0.3; // recul du héros quand rien n'est paré
const FORCE_HEROS = 0.36; // avance quand le boss rate toute une impro complète
/** Part de l'impro où le boss trébuche, à la fin, selon la puissance (0 à PUISSANCE_MAX). Il en rejoue toujours une bonne partie telle quelle. */
const partRatee = (puissance) => 0.2 + 0.2 * puissance;
/** Et ce que cela lui coûte, en part de FORCE_HEROS. */
const chute = (puissance) => Math.min(1, puissance) * Math.min(1, 0.25 + 0.5 * puissance);
const BOND = FORCE_HEROS / 7; // ce que vaut le bond du compagnon, pour une impro complète
const BONDS_PAR_COUP = 2; // un compagnon qui arrête un coup dans les morceaux bondit deux fois sur le boss pendant le combat
const FORCE_SOLO = 0.3; // ce que vaut un solo qui l'emporte nettement
const RELEVE = -0.7; // où un compagnon gardien relève le héros qui allait perdre
const COMBO = 0.2; // ce qu'un motif repris ajoute à la puissance
const PUISSANCE_MAX = 1.5;
const PLAQUEES_MAX = 6; // autant de touches ensemble au plus pour accompagner la note à parer : au-delà, c'est taper partout
const MELODIE = 0.6; // dans un accord à rejouer, ce que vaut la note du haut ; les autres se partagent le reste
const BOUCLE_MAX = 8;
// Le dosage de l'antimartelage. Un trait de doubles croches, un motif repris ou une phrase déjà entendue passent.
const DEJA_VU = 12; // autant de coups de suite pareils à ceux d'une attaque passée : le boss les connaît
const VITE = 10; // plus de coups que cela en deux temps : personne ne joue si vite, sauf en martelant
const RAPIDE = 0.3; // en temps, entre deux coups : une boucle aussi serrée lasse après quatre passages
const POSEE = 0.55; // une boucle de trois notes au plus, à la croche, lasse après quatre ou cinq passages
const VALEURS = { fort: 1.3, accord: 0.85, sure: 0.5, passage: 0.2 };
const FORTS = { 5: [0, 3], 3: [0], 4: [0, 2], '6/8': [0, 1.5] }; // les temps forts selon la mesure
export const PARFAITE = 0.99;
export const AVANCE = 0.25; // une partie est jugée juste avant sa fin : la musique et le motif suivant sont envoyés un peu d'avance
const RYTHMES = [[0, 1, 2], [0, 1.5, 2], [0, 1, 2, 2.5], [0, 0.5, 1, 2]]; // le dernier temps reste libre, pour se préparer
const RYTHMES_6_8 = [[0, 1.5], [0, 1, 1.5], [0, 0.5, 1, 1.5], [0, 1.5, 2]];
const [BAS, HAUT] = [60, 77];
const EPS = 1e-6;

const pc = (n) => ((n % 12) + 12) % 12;
const notesDe = (accord) => accord.intervalles.map((i) => pc(accord.racine + i));

/** Combien de mesures il faut pour laisser au moins tant de secondes. */
export const mesuresPour = (secondes, { temps, tempo }) => Math.ceil(secondes / ((temps * 60) / Math.min(TEMPO_MAX, tempo)));
export const LIRE_S = 5; // secondes, au moins, pour lire le verdict

/** Écrit tout le combat : la grille déroulée et les échanges, avec le début de chaque partie. */
export function derouler(grille, echanges = ECHANGES) {
  const cases = [];
  const { temps } = grille;
  const verdictMesures = mesuresPour(LIRE_S, grille);
  let curseur = 0;
  const poser = (de, n) => {
    const debut = cases.length * temps;
    for (let i = 0; i < n; i++) cases.push(grille.cases[(de + i) % grille.cases.length]);
    return { debut, fin: cases.length * temps, mesures: n, de };
  };
  const suite = [];
  for (const { motif, impro, solo, niveau } of echanges) {
    if (solo) {
      suite.push({ niveau, souffle: poser(curseur, 1), solo: poser(curseur, solo), replique: poser(curseur, solo), verdict: poser(curseur + solo, verdictMesures) });
      curseur += solo + verdictMesures;
      continue;
    }
    const de = curseur;
    const e = { boss: poser(de, motif), souffle: poser(de, 1), parade: poser(de, motif), impro: poser(de + motif, impro) };
    e.essai = poser(e.impro.de, impro);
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
 * Les notes que le boss esquive, dans l'ordre joué : 'vite' quand elles pleuvent sans arrêt, 'varie' quand une courte
 * boucle tourne sans jamais changer, ou qu'une longue phrase d'une attaque passée revient telle quelle (memoire : les
 * souvenirs de ces attaques). Null pour les autres. Un accord compte pour un seul coup.
 */
export function esquives(notes, memoire = []) {
  const { coups, rangs, cles } = enCoups(notes);
  const verdicts = coups.map((c, i) => {
    if (coups.filter((x, k) => k <= i && x.t > c.t - 2 + EPS).length > VITE) return 'vite';
    const phrase = i + 1 >= DEJA_VU && `,${cles.slice(i + 1 - DEJA_VU, i + 1).join(',')},`;
    return phrase && memoire.some((m) => m.includes(phrase)) ? 'varie' : null;
  });
  for (let p = 1; p <= BOUCLE_MAX; p++) {
    for (let i = p, de = 0; i <= coups.length; i++) {
      if (i < coups.length && cles[i] === cles[i - p]) continue;
      // La boucle de p coups a tourné de « de » jusqu'à i - 1 : on la juge au complet.
      const n = i - de;
      const ecart = n > 1 ? (coups[i - 1].t - coups[de].t) / (n - 1) : Infinity;
      const connue = n >= 6 && memoire.some((m) => m.includes(`,${cles.slice(de, de + 3 * p).join(',')},`)); // la même boucle qu'à une attaque passée
      const longue = connue || n >= Math.max(10, 4 * p) || (p <= 2 && n >= 6 && n >= 0.8 * coups.length); // deux notes en va-et-vient pendant toute l'impro
      if ((ecart <= RAPIDE && n >= Math.max(8, 4 * p)) || (p <= 3 && ecart <= POSEE && longue)) for (let k = de; k < i; k++) verdicts[k] ??= 'varie';
      de = i - p + 1;
    }
  }
  return rangs.map((k) => verdicts[k]);
}

/** Une impro telle qu'elle a été jouée : chaque note, son moment, sa durée et sa force. Une touche encore tenue l'est jusqu'à la fin. */
export function relever(notes, longueur) {
  return notes.filter((n) => n.t < longueur).map((n) => ({ t: n.t, midi: n.midi, duree: Math.max(0.1, Math.min(n.duree ?? 1, longueur - n.t)), velocite: Math.max(45, Math.min(112, n.velocite ?? 88)), source: n })).sort((a, b) => a.t - b.t);
}

/** Dessin d'une mesure : où tombent ses notes, et si elles montent ou descendent. Null sous trois notes ou au-dessus de six. */
function dessinMesure(notes, m, temps) {
  const cases = new Map();
  for (const n of notes) {
    const t = Math.round(n.t * 2) / 2;
    if (n.genre && Math.floor(t / temps) === m) cases.set(t, Math.max(n.midi, cases.get(t) ?? 0)); // d'un accord, la note du haut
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

/** Force d'une impro d'après sa note sur 100 : rien pour des notes au hasard ou martelées, 1 pour une bonne impro. */
export const forceDe = (note) => Math.max(0, Math.min(PUISSANCE_MAX, (note - 32) / 35));
/** Ce que pousse un solo gagné : la moitié pour un petit écart, tout pour un grand. */
export const forceSolo = (ecart) => FORCE_SOLO * Math.min(1, 0.5 + (ecart - EGALITE) / 50);
/**
 * Ce que l'attirail de l'aventure ajoute aux coups du héros : au plus la moitié. longues : part de notes tenues au moins un temps.
 * Une impro sans valeur ne frappe pas plus fort avec une arme.
 */
export const forceArmes = (p, longues = 0) => 1 + Math.min(0.5, 0.5 * (p.force ?? 0) + 0.05 * (p.specialFort ?? 0) + 0.05 * (p.critique ?? 0) + 0.2 * (p.tenue ?? 0) * longues);

/** Ce qu'un combat et un duel d'impro ont en commun : lire la grille déroulée et juger une note. */
export class Jeu {
  lireGrille(grille) {
    this.temps = grille.temps;
    this.balancee = grille.battue === 1.5; // 6/8 : deux battements par mesure
    this.forts = FORTS[this.balancee ? '6/8' : grille.temps];
    this.segments = segments(this.grille);
    this.gamme = gammeDe(this.segments, this.grille.sures);
  }

  /** L'accord en cours. Juste avant un changement, la note peut déjà appartenir au suivant. */
  accordsEn(t) {
    const k = this.segments.findIndex((s) => t < s.fin - EPS);
    const { accord, fin } = this.segments[k];
    return [accord, ...(t > fin - MARGE && this.segments[k + 1] ? [this.segments[k + 1].accord] : [])];
  }

  /** Genre d'une note d'impro : 'fort' (de l'accord, sur un temps fort), 'accord', 'sure', 'passage' (elle relie par un petit pas), ou null si elle tombe à côté. */
  genre(midi, t, avant = []) {
    if (this.accordsEn(t).some((a) => notesDe(a).includes(pc(midi)))) {
      const dans = t % this.temps;
      return [...this.forts, this.temps].some((b) => Math.abs(dans - b) <= SUR_LE_TEMPS) ? 'fort' : 'accord';
    }
    if (this.grille.sures.includes(pc(midi))) return 'sure';
    return [avant].flat().some((n) => n.genre && n.genre !== 'passage' && n.midi !== midi && Math.abs(n.midi - midi) <= 2 && t - n.quand <= 1.1) ? 'passage' : null;
  }

  /** Sur une grille swing, les croches du boss balancent avec l'accompagnement. */
  balancer(notes) { return this.grille.swing ? notes.map((n) => { const t = swinguer(n.t); return { ...n, t, duree: Math.max(0.2, swinguer(n.t + n.duree + 0.08) - t - 0.08) }; }) : notes; }

  /** Le jugement d'une impro jouée à cette place. */
  juger(notes, { debut, mesures }, memoire) { return juger(notes, { grille: this.grille, liste: this.segments, debut, mesures, memoire }); }

  /** Garde une note d'impro telle que jouée. t : temps du combat ; debut : celui de l'impro. */
  garder(midi, t, debut, velocite) {
    const u = Math.max(t, debut);
    // Les notes plaquées avec celle-ci, et le geste d'avant, qu'une note de passage peut prolonger.
    const geste = this.jouees.filter((x) => u - x.quand <= ENSEMBLE);
    const debutGeste = geste[0]?.quand ?? u;
    const dernier = this.jouees.findLast((x) => x.quand < debutGeste)?.quand;
    const avant = this.jouees.filter((x) => x.quand < debutGeste && dernier - x.quand <= ENSEMBLE);
    const n = { t: u - debut, quand: u, midi, velocite, duree: null, genre: this.genre(midi, u, avant) };
    this.jouees.push(n);
    // Toutes les combinaisons sont permises : une note qui sonne bien porte celles qui sont plaquées avec elle.
    if ([...geste, n].some((x) => x.genre)) for (const x of [...geste, n]) x.genre ??= 'passage';
    n.plaque = geste.length ? plaque([...geste, n].map((x) => x.midi), this.accordsEn(u).flatMap(notesDe), this.gamme)?.nom ?? null : null;
    this.tenues.set(midi, n);
    return n;
  }

  /** La touche remonte : la note de l'impro connaît sa durée. */
  relacher(midi, t) {
    const n = this.tenues.get(midi);
    if (!n) return;
    this.tenues.delete(midi);
    n.duree = Math.max(0.1, t - n.quand);
    this.allonger?.(n);
  }

  /** Quelle note du motif cette touche rejoue, s'il y en a une : la plus proche dans le temps. debut : celui de la reprise. */
  attendue(midi, t, debut, marge = MARGE_REPRISE) {
    const ecart = (n) => Math.abs(debut + n.t - t);
    // Une note déjà comptée à moitié, parce qu'elle a sonné trop tôt, peut encore être jouée au bon moment.
    const libre = (n) => !n.faite || (n.decalee && marge === MARGE_REPRISE);
    // Dans un même geste, la même note à une autre octave ne prend pas la place d'une note qui vient plus tard.
    const deja = this.geste?.justes.find((n) => pc(n.midi) === pc(midi));
    const possibles = this.attendues.filter((n) => libre(n) && pc(n.midi) === pc(midi) && ecart(n) <= marge && (!deja || Math.abs(n.t - deja.t) <= ENSEMBLE)).sort((a, b) => ecart(a) - ecart(b));
    // Dans un accord avec une octave, la touche exacte passe avant l'autre octave.
    return possibles.find((n) => n.midi === midi && ecart(n) - ecart(possibles[0]) <= ENSEMBLE) ?? possibles[0];
  }

  /** Les touches enfoncées ensemble forment un seul geste. */
  suivreGeste(t) {
    if (!this.geste || Math.abs(t - this.geste.t) > ENSEMBLE) this.geste = { t, touches: 0, justes: [], autres: 0, cout: 0 };
    return this.geste;
  }

  /** Accompagner la bonne note avec d'autres ne coûte rien, sauf si on tape partout. */
  compterGeste() {
    const g = this.geste;
    const cout = g.justes.length && g.touches <= PLAQUEES_MAX ? 0 : g.autres;
    const plus = cout - g.cout;
    this.fautes += plus;
    g.cout = cout;
    return plus > 0;
  }

  /** Le héros rejoue le motif. large : une bonne note décalée peut encore compter. Renvoie vrai si la note a servi. */
  rejouer(midi, t, debut, large = true) {
    const g = this.suivreGeste(t);
    const juste = this.attendue(midi, t, debut);
    // Une note plaquée avec la bonne n'est pas une note en avance.
    const n = juste ?? (large && !g.justes.length ? this.attendue(midi, t, debut, DECALEE) : null);
    if (!n) return false;
    g.touches += 1;
    if (juste) g.justes.push(n);
    this.compterGeste();
    Object.assign(n, { faite: true, decalee: !juste });
    this.signaler({ type: 'juste', rang: this.attendues.indexOf(n), decalee: n.decalee });
    return true;
  }

  /** Une touche qui n'était pas attendue. Redoubler une note qu'on vient de réussir ne compte pas. */
  manquer(midi, t, debut) {
    const g = this.suivreGeste(t);
    g.touches += 1;
    if (!this.attendues.some((n) => n.faite && pc(n.midi) === pc(midi) && Math.abs(debut + n.t - t) <= DECALEE)) g.autres += 1;
    if (this.compterGeste()) this.signaler({ type: 'faux' });
  }

  /** Part du motif rejouée, de 0 à 1 ; deux fausses notes en annulent une bonne, une note décalée en vaut la moitié. Un accord compte pour un coup, surtout par sa note du haut. */
  get partRejouee() {
    const coups = [];
    for (const n of this.attendues) if (coups.length && n.t - coups.at(-1)[0].t <= ENSEMBLE) coups.at(-1).push(n); else coups.push([n]);
    const valeur = (n) => (n.faite ? (n.decalee ? 0.5 : 1) : 0);
    const bonnes = coups.reduce((somme, c) => {
      const haut = c.reduce((a, b) => (b.midi > a.midi ? b : a));
      const reste = c.filter((n) => n !== haut);
      return somme + (reste.length ? MELODIE * valeur(haut) + ((1 - MELODIE) * reste.reduce((s, n) => s + valeur(n), 0)) / reste.length : valeur(haut));
    }, 0);
    return Math.max(0, Math.min(1, (bonnes - this.fautes / 2) / coups.length));
  }
}

/**
 * Le combat. Il a les champs que lit Arene (feroce, equilibre, serie…).
 * signaler(e) : { type: 'phase', phase, echange } · 'juste', 'faux' (parade) · 'note', genre, plaque (nom des notes plaquées, ou null), esquive (impro) · 'combo'
 *   · 'parade', part · 'defi', valeur, notes (l'impro part vers le boss) · 'essai', rang, reussie, bond (une note du boss)
 *   · 'riposte' · 'verdict', gagnant ('heros', 'boss' ou null), moi, lui, raison, conseil, coup (un solo chacun) · 'releve' · 'fin', gagne
 * pouvoirs : ceux de l'attirail du héros (voir BOUTIQUE dans aventure.js) ; pardons dit combien de fois le compagnon bondit.
 */
export class CombatImpro extends Jeu {
  constructor(grille, { echanges = ECHANGES, hasard = Math.random, signaler = () => {}, pouvoirs = {} } = {}) {
    super();
    Object.assign(this, derouler(grille, echanges), { hasard, signaler });
    this.lireGrille(grille);
    /** Les notes que l'application joue pour le boss, dans le temps du combat. */
    this.partition = [];
    Object.assign(this, { feroce: true, pouvoirs: {}, armes: pouvoirs, bonds: (pouvoirs.pardons ?? 0) * BONDS_PAR_COUP, chances: pouvoirs.chances ?? 0, points: 0, total: 1, serie: 0, equilibre: 0, vie: 1, gagne: null });
    this.memoire = [];
    this.traces = []; // les impros déjà jugées : les refaire telles quelles rapporte moins
    // Les solos du boss sont prêts d'avance : les inventer pendant la musique ferait une saccade.
    for (const e of this.echanges) if (e.solo) Object.assign(e, { lui: inventerImpro({ grille: this.grille, liste: this.segments, debut: e.replique.debut, mesures: e.replique.mesures }, { cible: e.niveau, hasard, essais: 15 }) });
    this.renvoi = null; // le motif martelé que le boss renvoie
    this.index = 0;
    this.reprendre();
  }

  get echange() { return this.echanges[this.index]; }
  /** Où repartir après une pause : au début de l'échange en cours. */
  get debut() { return (this.echange.boss ?? this.echange.souffle).debut; }
  /** Vrai quand le héros improvise. */
  get libre() { return this.phase === 'impro' || this.phase === 'solo'; }
  get place() { return this.echange[this.phase]; }
  get perdu() { return this.gagne === false; }

  /** Commence, ou recommence, l'échange en cours. */
  reprendre() {
    if (this.avant) Object.assign(this, this.avant);
    this.avant = { equilibre: this.equilibre, serie: this.serie, bonds: this.bonds, chances: this.chances };
    const { boss, solo } = this.echange;
    Object.assign(this, { fautes: 0, geste: null, jouees: [], tenues: new Map(), combos: 0, riposte: false, pret: false, verdict: null });
    this.defi = []; // ce que le boss joue après le héros : { t, midi, duree, velocite, reussie, couac, bond, faite, degats }
    if (solo) {
      const { notes } = this.echange.lui;
      Object.assign(this, { motif: [], attendues: [], phase: 'souffle' });
      this.defi = notes.map((n) => ({ ...n, reussie: true }));
      this.partition.length = 0;
      this.partition.push(...notes.map((n) => ({ debut: this.echange.replique.debut + n.t, duree: n.duree, midi: n.midi, velocite: 96 })));
      return;
    }
    this.motif = this.renvoi?.length ? this.renvoi : this.balancer(inventerMotif(this.segments, this.grille.sures, boss, this.temps, this.hasard, this.balancee ? RYTHMES_6_8 : RYTHMES));
    this.partition.length = 0;
    this.partition.push(...this.motif.map((n) => ({ debut: boss.debut + n.t, duree: n.duree, midi: n.midi, velocite: 96 })));
    this.attendues = this.motif.map((n) => ({ ...n, faite: false }));
    this.phase = 'boss';
  }

  /** Le héros joue une touche au temps t. */
  note(midi, t, velocite = 88) {
    if (this.gagne !== null) return;
    const { parade, impro, solo } = this.echange;
    if (solo) {
      if (t < solo.debut - MARGE || t >= solo.fin) return;
      const n = this.garder(midi, t, solo.debut, velocite);
      this.signaler({ type: 'note', genre: n.genre, plaque: n.plaque, esquive: null, solo: true });
      return;
    }
    if (t < parade.debut - MARGE_REPRISE || t >= impro.fin) return;
    const avant = t < impro.debut - MARGE;
    if (this.phase !== 'essai' && this.rejouer(midi, t, parade.debut, avant)) return;
    if (avant) {
      // Entrer juste avant la mesure n'est pas une faute.
      if (t >= parade.debut - EPS) this.manquer(midi, t, parade.debut);
      return;
    }
    const n = this.garder(midi, t, impro.debut, velocite);
    // Le boss se prépare un peu avant la fin de l'impro : une toute dernière note s'ajoute à ce qu'il doit rejouer.
    if (this.phase === 'essai') this.ajouter(relever([n], impro.fin - impro.debut)[0]);
    const { combos } = puissance(this.jouees, impro.mesures, this.temps, this.memoire);
    this.signaler({ type: 'note', genre: n.genre, plaque: n.plaque, esquive: esquives(this.jouees, this.memoire).at(-1) });
    if (combos > this.combos) this.signaler({ type: 'combo', combos });
    this.combos = combos;
  }

  /** Puissance de l'attaque en préparation, de 0 à PUISSANCE_MAX. */
  get puissance() { return !this.echange.impro ? 0 : puissance(this.jouees, this.echange.impro.mesures, this.temps, this.memoire).valeur; }

  /** À appeler souvent, avec le temps qu'il est. */
  avancer(t) {
    if (this.gagne !== null) return;
    const { souffle, parade, impro, essai, solo } = this.echange;
    if (!this.pret) { this.pret = true; this.annoncer(); }
    if (solo) { this.avancerSolo(t); return; }
    if (this.phase === 'boss' && t >= souffle.debut) { this.phase = 'souffle'; this.annoncer(); }
    if (this.phase === 'souffle' && t >= parade.debut) { this.phase = 'parade'; this.annoncer(); }
    if (this.phase === 'parade' && t >= impro.debut - AVANCE) { this.parer(); if (this.gagne === null) { this.phase = 'impro'; this.annoncer(); } }
    if (this.phase === 'impro' && t >= impro.fin - AVANCE) { this.attaquer(); this.phase = 'essai'; this.annoncer(); }
    if (this.phase !== 'essai') return;
    this.essayer(t - essai.debut);
    if (this.gagne === null && t >= essai.fin - AVANCE) this.suivre();
  }

  avancerSolo(t) {
    const { solo, replique, verdict } = this.echange;
    const passer = (de, a, quand) => { if (this.phase !== de || t < quand) return false; this.phase = a; return true; };
    if (passer('souffle', 'solo', solo.debut)) this.annoncer();
    if (passer('solo', 'replique', replique.debut)) this.annoncer();
    // Toutes les notes sont arrivées depuis longtemps quand on compare les deux solos.
    if (passer('replique', 'verdict', verdict.debut)) { this.comparer(); this.annoncer(); }
    if (this.phase === 'verdict' && t >= verdict.fin - AVANCE) this.suivre();
  }

  /** Les deux solos sont jugés : le meilleur frappe. Trop proches, personne ne recule. */
  comparer() {
    const { solo, lui } = this.echange;
    const moi = this.juger(this.jouees, solo, this.traces);
    this.traces.push(moi.trace);
    const { gagnant, ecart, raison } = comparer(moi, lui.jugement);
    const force = gagnant === null ? 0 : forceSolo(ecart);
    const coup = gagnant === 0 ? force * forceArmes(this.armes, this.longues) : 0;
    if (gagnant === 0) this.equilibre = Math.min(1, this.equilibre + coup); else if (gagnant === 1) this.reculer(force);
    this.verdict = { gagnant: gagnant === null ? null : gagnant === 0 ? 'heros' : 'boss', moi: moi.note, lui: lui.jugement.note, bonus: moi.bonus, raison, conseil: moi.conseil, coup };
    this.signaler({ type: 'verdict', ...this.verdict });
  }

  /** Part des notes de l'impro tenues au moins un temps. */
  get longues() { return this.jouees.length ? this.jouees.filter((n) => n.duree >= 1).length / this.jouees.length : 0; }

  /** Le boss frappe : l'armure amortit, un gardien peut relever le héros. */
  reculer(force) {
    this.equilibre = Math.max(-1, this.equilibre - force * (this.armes.recul ?? 1));
    if (this.equilibre > -1 + EPS || !this.chances) return;
    this.chances -= 1;
    this.equilibre = RELEVE;
    this.signaler({ type: 'releve' });
  }

  annoncer() { this.signaler({ type: 'phase', phase: this.phase, echange: this.echange }); }

  parer() {
    const part = this.partRejouee;
    this.reculer(FORCE_BOSS * (1 - part));
    this.serie = part >= PARFAITE ? this.serie + 1 : 0;
    this.signaler({ type: 'parade', part, parfaite: part >= PARFAITE });
    if (this.equilibre <= -1 + EPS) this.terminer(false);
  }

  /** Pendant l'impro : ce que le boss aura à rejouer si elle s'arrête là. */
  apercuDefi() { return this.phase === 'impro' ? relever(this.jouees, this.echange.impro.fin - this.echange.impro.debut) : []; }

  /**
   * L'impro part vers le boss. Il la rejoue telle qu'elle a été jouée, puis trébuche vers la fin : plus elle est forte,
   * plus il s'arrête tôt. Le compagnon lui fait rater une note de plus.
   */
  attaquer() {
    const { impro } = this.echange;
    const jugement = this.juger(this.jouees, impro, this.traces);
    this.traces.push(jugement.trace);
    const valeur = forceDe(jugement.note);
    const armes = forceArmes(this.armes, this.longues);
    const ratees = esquives(this.jouees, this.memoire).filter(Boolean).length;
    this.riposte = ratees > 0 && ratees >= this.jouees.length / 2;
    this.defi = relever(this.jouees, impro.fin - impro.debut).map((n) => ({ ...n, reussie: true, bond: false, faite: false, degats: 0 }));
    // Une impro martelée ne lui fait pas peur : il la rejoue sans faute. Une impro sans une seule bonne note non plus.
    if (!this.riposte && valeur > 0) {
      const combien = Math.max(1, Math.round(this.defi.length * partRatee(valeur)));
      // Les notes d'un même accord tombent ensemble.
      let de = this.defi.length - combien;
      while (de > 0 && this.defi[de].t - this.defi[de - 1].t <= ENSEMBLE) de -= 1;
      const tombees = this.defi.slice(de);
      tombees.forEach((n, i) => Object.assign(n, { reussie: false, couac: !i, degats: (armes * FORCE_HEROS * chute(valeur)) / tombees.length }));
      const cible = this.bonds > 0 && this.melanger(this.defi.filter((n) => n.reussie))[0];
      if (cible) { this.bonds -= 1; Object.assign(cible, { reussie: false, bond: true, degats: BOND * Math.min(1, valeur) * (1 + (this.armes.serie ?? 0)) }); }
    }
    this.defi.forEach((n) => this.sonner(n));
    this.signaler({ type: 'defi', valeur, notes: this.defi.length });
  }

  /** Le boss joue cette note. Quand il trébuche, on entend un seul couac, grave et court, puis plus rien. */
  sonner(n) {
    const debut = this.echange.essai.debut + n.t;
    if (n.reussie) { n.sortie = { debut, duree: n.duree, midi: n.midi, velocite: n.velocite }; this.partition.push(n.sortie); }
    if (n.couac) this.partition.push(...[36, 37, 42].map((midi) => ({ debut, duree: 0.25, midi, velocite: 84 })));
  }

  ajouter(n) {
    Object.assign(n, { reussie: !this.defi.some((x) => x.couac), bond: false, faite: false, degats: 0 });
    this.defi.push(n);
    this.sonner(n);
  }

  /** Une note relâchée après le départ du défi : le boss la tiendra aussi longtemps. */
  allonger(n) {
    const { impro } = this.echange;
    const d = this.defi.find((x) => x.source === n);
    if (!d) return;
    d.duree = Math.max(0.1, Math.min(n.duree, impro.fin - impro.debut - n.t));
    if (d.sortie) d.sortie.duree = d.duree;
  }

  melanger(liste) { return liste.map((n) => [this.hasard(), n]).sort(([a], [b]) => a - b).map(([, n]) => n); }

  /** Le boss rejoue l'impro : u, temps depuis le début de son essai. */
  essayer(u) {
    for (const [rang, n] of this.defi.entries()) {
      if (n.faite || u < n.t || this.gagne !== null) continue;
      n.faite = true;
      if (!n.reussie) this.equilibre = Math.min(1, this.equilibre + n.degats);
      this.signaler({ type: 'essai', rang, reussie: n.reussie, bond: n.bond, couac: !!n.couac, degats: n.degats });
      if (this.equilibre >= 1 - EPS) this.terminer(true);
    }
  }

  suivre() {
    if (this.riposte) this.signaler({ type: 'riposte' });
    if (Math.abs(this.equilibre) >= 1 - EPS) { this.terminer(this.equilibre > 0); return; }
    if (this.index === this.echanges.length - 1) { this.terminer(this.equilibre > 0); return; }
    this.memoire.push(souvenir(this.jouees));
    // Un motif martelé est facile pour le boss : il le garde et le renvoie à sa prochaine attaque ; au héros de le parer.
    const attaque = this.echanges.slice(this.index + 1).find((e) => e.boss);
    if (this.echange.boss) this.renvoi = this.riposte && attaque ? this.defi.filter((n) => n.t < attaque.boss.mesures * this.temps - 0.5).map(({ t, midi, duree: d }) => ({ t, midi, duree: d })) : null;
    this.index += 1;
    this.avant = null;
    this.reprendre();
    this.pret = true;
    this.annoncer();
  }

  terminer(gagne) { this.gagne = gagne; this.signaler({ type: 'fin', gagne }); }
}

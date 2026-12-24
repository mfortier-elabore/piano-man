/**
 * Jeu à deux en direct : les messages échangés, l'horloge commune et le pointage à deux.
 * Sans écran ni réseau : src/reseau.js porte ces messages d'un appareil à l'autre.
 *
 * Un message est un petit tableau, écrit en JSON :
 *   ['n', midi, force, t]   une touche enfoncée, à l'instant t de l'horloge commune
 *   ['r', midi, t]          une touche relâchée
 *   ['c', points, serie]    mon pointage après un coup
 *   ['h', t0]               « quelle heure as-tu ? »
 *   ['H', t0, t1]           « tu demandais à t0, il est t1 chez moi »
 *   ['p', proposition]      morceau, vitesse, mode et instant du départ
 *   ['o']                   d'accord
 *   ['f', points]           j'ai fini, voici mon pointage
 */

export const MODES = ['coop', 'bataille'];
export const DELAI_DEPART_MS = 4000; // le temps que la proposition arrive et que chacun se place
const TAILLE_MAX = 600;

const nombre = (x, min, max) => Number.isFinite(x) && x >= min && x <= max;
const entier = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;
const INSTANT = 1e13; // bien au-delà de toute horloge en millisecondes

const FORMES = {
  n: (m) => m.length === 4 && entier(m[1], 0, 127) && entier(m[2], 1, 127) && nombre(m[3], 0, INSTANT),
  r: (m) => m.length === 3 && entier(m[1], 0, 127) && nombre(m[2], 0, INSTANT),
  c: (m) => m.length === 3 && nombre(m[1], 0, 1e7) && entier(m[2], 0, 1e5),
  h: (m) => m.length === 2 && nombre(m[1], 0, INSTANT),
  H: (m) => m.length === 3 && nombre(m[1], 0, INSTANT) && nombre(m[2], 0, INSTANT),
  p: (m) => m.length === 2 && proposition(m[1]) !== null,
  o: (m) => m.length === 1,
  f: (m) => m.length === 2 && nombre(m[1], 0, 1e7),
};

/** Une proposition de partie, vérifiée : rien d'autre que ces quatre champs ne passe. */
export function proposition(p) {
  if (!p || typeof p !== 'object') return null;
  const { id, vitesse, mode, depart } = p;
  if (typeof id !== 'string' || !/^[A-Za-z0-9_.-]{1,100}$/.test(id)) return null;
  if (!entier(vitesse, 30, 150) || !MODES.includes(mode) || !nombre(depart, 0, INSTANT)) return null;
  return { id, vitesse, mode, depart };
}

export const ecrire = (message) => JSON.stringify(message);

/** Lit un message reçu. Tout ce qui n'a pas exactement la forme attendue donne null. */
export function lire(texte) {
  if (typeof texte !== 'string' || texte.length > TAILLE_MAX) return null;
  let m;
  try { m = JSON.parse(texte); } catch { return null; }
  if (!Array.isArray(m) || typeof m[0] !== 'string' || !Object.hasOwn(FORMES, m[0])) return null;
  if (!FORMES[m[0]](m)) return null;
  return m[0] === 'p' ? ['p', proposition(m[1])] : m;
}

/**
 * L'horloge commune est celle de l'hôte. L'invité mesure l'écart avec la sienne par des allers-retours
 * et garde la mesure faite avec le trajet le plus court, qui est la plus sûre.
 */
export class Horloge {
  constructor(hote) {
    this.hote = hote;
    this.ecart = 0;
    this.trajet = hote ? 0 : Infinity;
    this.mesures = 0;
  }

  get prete() { return this.trajet < Infinity; }

  /** t0 : mon heure à la demande ; t1 : l'heure de l'hôte dans sa réponse ; t2 : mon heure au retour. */
  mesurer(t0, t1, t2) {
    if (this.hote) return;
    const trajet = t2 - t0;
    if (trajet >= 0) this.mesures += 1;
    if (trajet < 0 || trajet >= this.trajet) return;
    this.trajet = trajet;
    this.ecart = t1 - (t0 + trajet / 2);
  }

  commune(local) { return local + this.ecart; }
  locale(commune) { return commune - this.ecart; }
}

/** Le pointage d'une partie à deux. `objectif` : les points d'un combat réussi par un seul joueur. */
export class Partie {
  constructor(mode, objectif) {
    this.mode = MODES.includes(mode) ? mode : 'coop';
    this.objectif = Math.max(1, objectif);
    this.moi = 0;
    this.lui = 0;
    this.fini = { moi: false, lui: false };
  }

  marquer(qui, points) { this[qui] = Math.max(this[qui], points); }
  finir(qui, points) { this.marquer(qui, points); this.fini[qui] = true; }

  get terminee() { return this.fini.moi && this.fini.lui; }

  /** En coop, la vie du monstre : il faut les efforts des deux pour la vider. De 1 (intact) à 0. */
  get vieMonstre() { return Math.max(0, 1 - (this.moi + this.lui) / (2 * this.objectif)); }

  /** 'ensemble' ou 'sauve' en coop ; 'moi', 'lui' ou 'egal' en bataille. */
  get issue() {
    if (this.mode === 'coop') return this.vieMonstre <= 0 ? 'ensemble' : 'sauve';
    return this.moi > this.lui ? 'moi' : this.lui > this.moi ? 'lui' : 'egal';
  }
}

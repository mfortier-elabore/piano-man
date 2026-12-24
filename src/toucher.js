// Le toucher : force des notes et notes liées. Sans écran, pour l'essayer facilement.
//
// Deux claviers n'envoient pas les mêmes chiffres pour le même geste : la force est donc toujours ramenée aux repères
// du clavier, pris avec quelques notes douces et quelques notes fortes (reglages.touchers, par nom de clavier).

/** Repères d'un clavier jamais réglé. */
export const REPERES = { doux: 45, fort: 100 };
/** Notes demandées de chaque sorte pour régler un clavier. */
export const NOTES_REGLAGE = 4;
const ECART_MIN = 12; // en dessous, le clavier envoie presque toujours la même force

const valide = (r) => Number.isFinite(r?.doux) && Number.isFinite(r?.fort) && r.fort - r.doux >= ECART_MIN;
/** Repères du clavier qui porte ce nom. */
export const reperesDe = (touchers, nom = '') => (valide(touchers?.[nom]) ? touchers[nom] : REPERES);

const mediane = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
/** Repères tirés des essais de l'étudiant, ou null si doux et fort se ressemblent trop. */
export function regler(douces, fortes) {
  const r = { doux: mediane(douces), fort: mediane(fortes) };
  return valide(r) ? r : null;
}

/** 0 : aussi doux que les notes douces du réglage ; 1 : aussi fort que les fortes. */
export const mesurer = (velocite, { doux, fort } = REPERES) => (velocite - doux) / (fort - doux);
/** 'plume', 'moyen' ou 'marteau'. */
export const genreDeToucher = (force) => (force <= 0.4 ? 'plume' : force <= 0.75 ? 'moyen' : 'marteau');

/* ---------- Le monstre endormi ---------- */

/** Airs calmes à jouer tout doucement, du plus simple au plus long. */
export const BERCEUSES = ['clair', 'fontaine', 'largo', 'grace', 'berceuse', 'nuit'];
export const cleEndormi = (id) => `endormi-${id}`;

const EFFET = { plume: -0.15, moyen: 0.12, marteau: 0.4 };
const OEIL = 0.4;

/** Le monstre qui dort. eveil : 0 dort profondément, 1 réveillé. Il se rendort toujours si on joue doucement. */
export class Dormeur {
  constructor() { Object.assign(this, { eveil: 0, reveils: 0, plumes: 0, notes: 0, reveille: false }); }

  /** Une touche vient d'être jouée, juste ou non. Renvoie son genre. */
  entendre(force) {
    const genre = genreDeToucher(force);
    this.notes += 1;
    if (genre === 'plume') this.plumes += 1;
    this.eveil = Math.min(1, Math.max(0, this.eveil + EFFET[genre]));
    if (this.eveil >= 1 && !this.reveille) { this.reveille = true; this.reveils += 1; }
    if (this.eveil < OEIL) this.reveille = false;
    return genre;
  }

  /** 'dort', 'oeil' (il ouvre un œil) ou 'reveille'. */
  get etat() { return this.reveille ? 'reveille' : this.eveil >= OEIL ? 'oeil' : 'dort'; }
  /** Part des notes jouées doucement. */
  get douceur() { return this.notes ? this.plumes / this.notes : 0; }
  /** Finir vaut toujours une étoile. */
  get etoiles() { return !this.reveils && this.douceur >= 0.75 ? 3 : this.reveils <= 1 && this.douceur >= 0.5 ? 2 : 1; }
}

/* ---------- Le ruban des notes liées ---------- */

const TROU_MAX = 0.26; // en temps : au-delà, un silence est écrit et la phrase respire
const EPS = 1e-6;

/**
 * Suit les notes liées, chaque main à part. Deux notes sont liées quand la première reste enfoncée jusqu'à la suivante.
 * Une note répétée ou un silence écrit ne compte pas et ne coupe pas le ruban.
 * toleranceMs : petit trou qu'on n'entend presque pas.
 */
export class Ruban {
  constructor(notes, { toleranceMs = 50 } = {}) {
    this.toleranceMs = toleranceMs;
    this.groupeDe = new Map();
    for (const main of ['D', 'G']) {
      let avant = null;
      for (const n of notes.filter((x) => x.main === main)) {
        if (!avant || Math.abs(avant.debut - n.debut) >= 0.02) {
          const g = { debut: n.debut, notes: [], avant, apres: null, juge: false };
          if (avant) avant.apres = g;
          avant = g;
        }
        avant.notes.push(n);
        this.groupeDe.set(n.i, avant);
      }
    }
    this.possibles = [...new Set(this.groupeDe.values())].filter((g) => this.aLier(g).length).length;
    this.touches = new Map(); // touche → { note, fin } : fin est null tant qu'elle est enfoncée
    this.liens = []; // liens du ruban en cours, pour le dessin
    this.longueur = 0;
    this.record = 0;
    this.lies = 0;
  }

  /** Notes du groupe précédent qui doivent tenir jusqu'à celui-ci. */
  aLier(g) {
    if (!g.avant) return [];
    return g.avant.notes.filter((n) => !g.notes.some((x) => x.midi === n.midi) && g.debut - (n.debut + n.duree) < TROU_MAX);
  }

  /** Une note juste. Renvoie le lien { de, vers, quand } si elle prolonge le ruban, sinon null. */
  jouer(note, quand) {
    const g = this.groupeDe.get(note.i);
    let lien = null;
    if (g && !g.juge) {
      g.juge = true;
      const liables = this.aLier(g);
      if (liables.length) {
        const tenue = liables.find((n) => {
          const t = this.touches.get(n.midi);
          return t?.note === n && (t.fin === null || quand - t.fin <= this.toleranceMs);
        });
        // Garder toutes les touches enfoncées n'est pas lier : celle d'avant doit être relevée.
        const colle = [...this.touches.values()].some((t) => t.fin === null && t.note.main === note.main && !g.avant.notes.includes(t.note) && t.note.debut + t.note.duree <= g.avant.debut + TROU_MAX);
        if (tenue && !colle) {
          lien = { de: tenue.midi, vers: note.midi, quand };
          this.liens.push(lien);
          if (this.liens.length > 8) this.liens.shift();
          this.longueur += 1;
          this.lies += 1;
          this.record = Math.max(this.record, this.longueur);
        } else this.couper();
      }
    }
    this.touches.set(note.midi, { note, fin: null });
    return lien;
  }

  relacher(midi, quand) {
    const t = this.touches.get(midi);
    if (t && t.fin === null) t.fin = quand;
  }

  couper() { this.longueur = 0; this.liens = []; }

  /** Brins tendus : { de, vers } pour chaque main dont la dernière touche attend encore la suivante. */
  get brins() {
    const brins = [];
    for (const { note, fin } of this.touches.values()) {
      const suite = this.groupeDe.get(note.i)?.apres;
      if (fin === null && suite && !suite.juge && this.aLier(suite).includes(note)) brins.push({ de: note.midi, vers: suite.notes[0].midi });
    }
    return brins;
  }

  /** Part des notes liées parmi celles qui pouvaient l'être. */
  get part() { return this.possibles ? this.lies / this.possibles : 0; }
}

/** On change de place dans le morceau : les groupes à venir se jugent de nouveau. */
export function reprendreA(ruban, temps) {
  for (const g of ruban.groupeDe.values()) if (g.debut >= temps - EPS) g.juge = false;
  ruban.touches.clear();
  ruban.couper();
}

// Mode aventure : chaque morceau est un monstre, les bonnes notes sont des coups, les étoiles rapportent de l'or.
// Chaque joueur l'active pour lui-même. Sans écran ni piano : on lui dit ce qui a été joué.
//
// Deux combats. Féroce (au tempo) : la musique n'attend pas, le moment de chaque note compte, le monstre riposte
// aux erreurs et peut gagner. Doux (à mon rythme) : la musique attend, on ne peut pas perdre ; il rapporte tout
// l'or aux 5 à 7 ans, la moitié aux autres.

/** Du plus doux au plus coriace : le niveau du morceau choisit la rangée. */
export const MONSTRES = [
  [['🦇', 'Chauve-souris'], ['🕷️', 'Araignée'], ['🐀', 'Rat des caves'], ['🍄', 'Champignon grognon'], ['🐌', 'Limace géante'], ['🦂', 'Scorpion']],
  [['👺', 'Gobelin'], ['💀', 'Squelette'], ['🐺', 'Loup gris'], ['👻', 'Fantôme'], ['🧟', 'Zombi'], ['🐊', 'Croco des marais']],
  [['👹', 'Ogre'], ['🐉', 'Dragon'], ['🧌', 'Troll'], ['🦑', 'Kraken'], ['🧛', 'Vampire'], ['🦖', 'Tyran']],
];
export const RANGS = [[0, 'Apprenti', '🗡️'], [100, 'Aventurier', '🛡️'], [300, 'Chevalier', '⚔️'], [700, 'Légende', '👑']];
export const OR_PAR_ETOILE = 10;
export const OR_DOUX = 5;
export const OR_REJOUER = 2;
/** Tant de bonnes notes de suite : un coup spécial, qui frappe deux fois plus fort. */
export const SERIE_SPECIALE = 8;
/** Écart, en millisecondes, sous lequel une note est parfaite. */
export const PARFAIT_MS = 80;
const COUP_BIEN = 0.7;
/** Une note plus courte que cela est jugée sur son attaque seulement. */
export const TENUE_MIN_MS = 350;
/** La note est bien tenue si on la relâche entre ces parts de sa durée, avec un quart de seconde de grâce à la fin. */
const TENUE = { de: 0.6, a: 1.4, graceMs: 250 };

/** Toujours le même monstre pour le même morceau. niveau : 1 à 3. */
export function monstreDe(id, niveau = 1) {
  const rangee = MONSTRES[Math.min(3, Math.max(1, Math.round(niveau) || 1)) - 1];
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.codePointAt(0)) >>> 0;
  const [dessin, nom] = rangee[h % rangee.length];
  return { dessin, nom };
}

const entier = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
/** L'aventure d'un joueur, même s'il ne l'a jamais ouverte. Ce qui est étrange est corrigé. */
export function heros(profil) {
  const h = profil?.heros;
  const propre = (o) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([, v]) => Number.isFinite(v)));
  return { actif: h?.actif === true, or: entier(h?.or), gagne: entier(h?.gagne), battus: propre(h?.battus), pleins: propre(h?.pleins), demis: propre(h?.demis), modif: entier(h?.modif) };
}

/** Rang selon tout l'or gagné, et ce qui manque pour le suivant. */
export function rang(gagne) {
  const i = RANGS.findLastIndex(([seuil]) => gagne >= seuil);
  const [seuil, nom, dessin] = RANGS[i];
  const suivant = RANGS[i + 1] ?? null;
  return { numero: i, nom, dessin, suivant: suivant && { nom: suivant[1], manque: suivant[0] - gagne, part: (gagne - seuil) / (suivant[0] - seuil) } };
}

export function activer(profil, actif, maintenant = Date.now()) {
  profil.heros = { ...heros(profil), actif, modif: maintenant };
}

const jour = (ms) => { const d = new Date(ms); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

/**
 * Le monstre est battu : range le butin dans le profil et dit ce qui a été gagné.
 * plein : combat féroce, ou joueur de 5 à 7 ans. Chaque nouvelle étoile rapporte, comptée à part pour les deux
 * combats ; rejouer sans faire mieux rapporte un peu, une fois par jour et par morceau.
 */
export function butin(profil, id, etoiles, plein = true, maintenant = Date.now()) {
  const h = heros(profil);
  if (!h.actif || etoiles < 1) return { or: 0, monte: null };
  const carnet = plein ? h.pleins : h.demis;
  const neuves = Math.max(0, etoiles - (carnet[id] ?? 0));
  const aujourdhui = jour(maintenant);
  const or = neuves ? neuves * (plein ? OR_PAR_ETOILE : OR_DOUX) : h.battus[id] === aujourdhui ? 0 : OR_REJOUER;
  const ancien = rang(h.gagne);
  carnet[id] = Math.max(carnet[id] ?? 0, etoiles);
  h.battus[id] = aujourdhui;
  h.or += or;
  h.gagne += or;
  h.modif = maintenant;
  profil.heros = h;
  const nouveau = rang(h.gagne);
  return { or, monte: nouveau.numero > ancien.numero ? nouveau : null };
}

/** Deux appareils : l'aventure la plus avancée gagne, la plus récente si elles sont égales. Rien si personne n'a commencé. */
export function fusionnerHeros(a, b) {
  if (!a?.heros && !b?.heros) return {};
  const [x, y] = [heros(a), heros(b)];
  const garde = x.gagne !== y.gagne ? (x.gagne > y.gagne ? x : y) : x.modif >= y.modif ? x : y;
  const recent = x.modif >= y.modif ? x : y;
  const plusGrand = (c) => { const r = { ...x[c] }; for (const [k, v] of Object.entries(y[c])) r[k] = Math.max(r[k] ?? 0, v); return r; };
  return { heros: { ...garde, actif: recent.actif, modif: recent.modif, battus: plusGrand('battus'), pleins: plusGrand('pleins'), demis: plusGrand('demis') } };
}

/**
 * Un combat. Doux : la vie du monstre descend avec les bonnes notes. Féroce : une seule ligne part du centre ;
 * les bonnes notes la poussent vers le monstre, les erreurs vers le héros, qui perd si elle arrive au bout.
 */
export class Combat {
  constructor(total, feroce = false) {
    this.total = Math.max(1, total);
    this.feroce = feroce;
    this.points = 0;
    this.serie = 0;
    this.meilleure = 0;
    /** De -1 (le héros est battu) à 1 (le monstre est acculé). */
    this.equilibre = 0;
    // Des attaques parfaites acculent le monstre vers la fin du morceau ; bien tenir les notes y mène plus vite.
    this.poussee = 1 / (0.9 * this.total);
    // Du centre, environ une erreur sur quatre notes mène à la défaite, jamais moins de quatre erreurs.
    this.recul = 1 / Math.max(4, Math.ceil(this.total * 0.25));
  }

  /** Part de vie qui reste au monstre, de 1 à 0. */
  get vie() { return Math.max(0, 1 - this.points / this.total); }

  get perdu() { return this.feroce && this.equilibre <= -1 + 1e-9; }

  frapper(force) {
    this.equilibre = Math.min(1, this.equilibre + force * this.poussee);
    return Math.round(force * (10 + Math.min(10, this.serie)));
  }

  /**
   * Bonne note, attaquée avec tant de millisecondes d'écart. dureeMs : durée écrite de la note.
   * Renvoie { mot, special, degats, tenir } : les dégâts à montrer, et s'il reste à bien la relâcher.
   * Une note courte attaquée au bon moment est déjà un coup critique.
   */
  coup(ecartMs = 0, dureeMs = 0) {
    const parfait = !this.feroce || Math.abs(ecartMs) <= PARFAIT_MS;
    this.serie += 1;
    this.meilleure = Math.max(this.meilleure, this.serie);
    const special = this.serie % SERIE_SPECIALE === 0;
    const tenir = this.feroce && dureeMs >= TENUE_MIN_MS;
    const critique = this.feroce && parfait && !tenir;
    this.points += parfait ? 1 : COUP_BIEN;
    const degats = this.frapper((parfait ? 1 : COUP_BIEN) * (special ? 2 : 1) * (critique ? 1.5 : 1));
    return { mot: critique ? 'critique' : parfait ? 'parfait' : ecartMs < 0 ? 'tot' : 'tard', special, degats, tenir };
  }

  /**
   * La note est relâchée après tenueMs, pour une durée écrite de dureeMs. Bien tenue, elle frappe encore ;
   * attaquée et relâchée au bon moment, c'est un coup critique. Trop courte ou trop longue : rien de plus, rien de moins.
   */
  relache(tenueMs, dureeMs, attaqueParfaite) {
    if (tenueMs < dureeMs * TENUE.de) return { mot: 'court', degats: 0 };
    if (tenueMs > dureeMs * TENUE.a + TENUE.graceMs) return { mot: 'long', degats: 0 };
    return { mot: attaqueParfaite ? 'critique' : 'tenue', degats: this.frapper(attaqueParfaite ? 1 : 0.5) };
  }

  /** Fausse note ou note manquée : la série repart de zéro et, en combat féroce, le monstre riposte. Renvoie les dégâts reçus. */
  erreur() {
    this.serie = 0;
    if (!this.feroce) return 0;
    this.equilibre = Math.max(-1, this.equilibre - this.recul);
    return 12;
  }

  /** Coup de grâce, quand le morceau finit avec au moins une étoile. */
  achever() { this.points = this.total; this.equilibre = 1; }
}

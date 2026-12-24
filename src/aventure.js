// Mode aventure : chaque morceau est un monstre, les bonnes notes sont des coups, les étoiles rapportent de l'or.
// Chaque joueur l'active pour lui-même. Sans écran ni piano : on lui dit ce qui a été joué.

/** Du plus doux au plus coriace : le niveau du morceau choisit la rangée. */
export const MONSTRES = [
  [['🦇', 'Chauve-souris'], ['🕷️', 'Araignée'], ['🐀', 'Rat des caves'], ['🍄', 'Champignon grognon'], ['🐌', 'Limace géante'], ['🦂', 'Scorpion']],
  [['👺', 'Gobelin'], ['💀', 'Squelette'], ['🐺', 'Loup gris'], ['👻', 'Fantôme'], ['🧟', 'Zombi'], ['🐊', 'Croco des marais']],
  [['👹', 'Ogre'], ['🐉', 'Dragon'], ['🧌', 'Troll'], ['🦑', 'Kraken'], ['🧛', 'Vampire'], ['🦖', 'Tyran']],
];
export const RANGS = [[0, 'Apprenti', '🗡️'], [100, 'Aventurier', '🛡️'], [300, 'Chevalier', '⚔️'], [700, 'Légende', '👑']];
export const OR_PAR_ETOILE = 10;
export const OR_REJOUER = 2;
/** Tant de bonnes notes de suite : un coup spécial. */
export const SERIE_SPECIALE = 8;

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
  return { actif: h?.actif === true, or: entier(h?.or), gagne: entier(h?.gagne), battus: propre(h?.battus), modif: entier(h?.modif) };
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
 * avant : meilleur nombre d'étoiles obtenu jusque-là pour ce morceau. Chaque nouvelle étoile rapporte ;
 * rejouer sans faire mieux rapporte un peu, une fois par jour et par morceau.
 */
export function butin(profil, id, etoiles, avant = 0, maintenant = Date.now()) {
  const h = heros(profil);
  if (!h.actif || etoiles < 1) return { or: 0, monte: null };
  const neuves = Math.max(0, etoiles - avant);
  const aujourdhui = jour(maintenant);
  const or = neuves ? neuves * OR_PAR_ETOILE : h.battus[id] === aujourdhui ? 0 : OR_REJOUER;
  const ancien = rang(h.gagne);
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
  const battus = { ...x.battus };
  for (const [k, v] of Object.entries(y.battus)) battus[k] = Math.max(battus[k] ?? 0, v);
  return { heros: { ...garde, actif: recent.actif, modif: recent.modif, battus } };
}

/** Un combat : la vie du monstre descend avec les bonnes notes. */
export class Combat {
  constructor(total) {
    this.total = Math.max(1, total);
    this.coups = 0;
    this.serie = 0;
    this.speciaux = 0;
  }

  /** Part de vie qui reste, de 1 à 0. */
  get vie() { return Math.max(0, 1 - this.coups / this.total); }

  /** Bonne note. Renvoie true si c'est un coup spécial. */
  coup() {
    this.coups += 1;
    this.serie += 1;
    if (this.serie % SERIE_SPECIALE) return false;
    this.speciaux += 1;
    return true;
  }

  /** Fausse note : le monstre esquive, la série repart de zéro. */
  esquive() { this.serie = 0; }
}

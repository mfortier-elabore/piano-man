// L'ambiance d'un effet acheté en aventure : la glace fait neiger, le feu lance des braises, la magie allume des étoiles.
// Toujours derrière les notes, pâle et lente : on lit d'abord la musique. Aucun clignotement rapide.

const NOMBRE = 34;
/** Sous cette cadence (durée moyenne d'une image, en ms), l'appareil peine : on allège. */
const LENT_MS = 40;
const MESURE = 45; // images par mesure

/* fond : sur le fond foncé des notes qui tombent ; papier : sur la portée, claire. */
const GENRES = {
  glace: { fond: ['#ffffff', 0.55], papier: ['#5b9dbb', 0.6], taille: [9, 22], traverseeS: [11, 20], sens: 1, forme: 'flocon' },
  feu: { fond: ['#ff9a4a', 0.6], papier: ['#e0702a', 0.5], taille: [8, 18], traverseeS: [7, 14], sens: -1, forme: 'braise' },
  magie: { fond: ['#e6ccff', 0.65], papier: ['#8a5cb8', 0.5], taille: [12, 26], traverseeS: [50, 90], sens: -1, forme: 'etoile' },
};
export const AMBIANCES = Object.keys(GENRES);

/** Suite régulière entre 0 et 1, toujours la même : une ambiance n'a pas besoin de vrai hasard. */
const part = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const entre = ([a, b], p) => a + (b - a) * p;

/** Où se trouve la particule i au temps t (ms), en parts du cadre, avec son opacité de 0 à 1. */
export function particule(genre, i, t) {
  const g = GENRES[genre];
  const s = t / 1000;
  const avance = (part(i, 1) + s / entre(g.traverseeS, part(i, 2))) % 1;
  const y = g.sens > 0 ? avance : 1 - avance;
  const x = part(i, 3) + Math.sin(s * (0.35 + part(i, 4) * 0.4) + i) * 0.015;
  const bord = Math.min(1, avance * 8, (1 - avance) * (g.forme === 'braise' ? 1.6 : 8));
  // Une étoile s'allume et s'éteint en quatre à sept secondes.
  const lueur = g.forme === 'etoile' ? 0.5 + 0.5 * Math.sin((s * 2 * Math.PI) / (4 + part(i, 5) * 3) + i * 2) : 1;
  return { x, y, taille: entre(g.taille, part(i, 6)), opacite: bord * lueur };
}

/** Le dessin est préparé une seule fois ; chaque image n'en fait que des copies. */
function tamponner(forme, couleur) {
  const toile = document.createElement('canvas');
  toile.width = toile.height = 48;
  const c = toile.getContext('2d');
  c.translate(24, 24);
  c.fillStyle = c.strokeStyle = couleur;
  if (forme === 'flocon') {
    c.lineWidth = 4; c.lineCap = 'round';
    for (let k = 0; k < 6; k++) {
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -20); c.moveTo(-6, -17); c.lineTo(0, -11); c.lineTo(6, -17); c.stroke();
      c.rotate(Math.PI / 3);
    }
  } else if (forme === 'etoile') {
    c.beginPath(); c.moveTo(0, -23);
    for (let k = 0; k < 4; k++) { c.quadraticCurveTo(0, 0, 23, 0); c.rotate(Math.PI / 2); }
    c.fill();
  } else {
    const d = c.createRadialGradient(0, 0, 3, 0, 0, 23);
    d.addColorStop(0, couleur); d.addColorStop(0.35, couleur); d.addColorStop(1, `${couleur}00`);
    c.fillStyle = d; c.fillRect(-24, -24, 48, 48);
  }
  return toile;
}

export class Ambiance {
  /** calme : le joueur a demandé moins d'animations, tout reste immobile. */
  constructor(genre, { calme = false } = {}) {
    Object.assign(this, { genre, calme, nombre: NOMBRE, images: 0, depuis: null, avant: null, tampons: {} });
  }

  /** Une ambiance par élément connu, sinon rien. */
  static pour(genre, options) { return Object.hasOwn(GENRES, genre ?? '') ? new Ambiance(genre, options) : null; }

  /** Un appareil qui peine perd la moitié de l'ambiance, puis toute l'ambiance : la musique passe avant. */
  surveiller(maintenant) {
    // Une longue pause (écran caché) n'est pas un ralentissement.
    if (this.avant === null || maintenant - this.avant > 1000) { this.depuis = maintenant; this.images = 0; } else this.images += 1;
    this.avant = maintenant;
    if (this.images < MESURE) return;
    if ((maintenant - this.depuis) / this.images > LENT_MS) this.nombre = this.nombre === NOMBRE ? NOMBRE / 2 : 0;
    this.depuis = maintenant;
    this.images = 0;
  }

  /** Dans le cadre { x, y, l, h } ; papier : fond clair de la portée. */
  dessiner(c, { x, y, l, h }, maintenant, papier = false) {
    this.surveiller(maintenant);
    if (!this.nombre) return;
    const g = GENRES[this.genre];
    const [couleur, force] = papier ? g.papier : g.fond;
    const tampon = this.tampons[papier] ??= tamponner(g.forme, couleur);
    for (let i = 0; i < this.nombre; i++) {
      const p = particule(this.genre, i, this.calme ? 0 : maintenant);
      if (p.opacite < 0.03) continue;
      c.globalAlpha = force * p.opacite;
      c.drawImage(tampon, x + p.x * l - p.taille / 2, y + p.y * (h - p.taille), p.taille, p.taille);
    }
    c.globalAlpha = 1;
  }
}

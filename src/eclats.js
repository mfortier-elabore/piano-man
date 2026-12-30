// Ce qu'on voit des armes et des compagnons pendant un combat : foudre, feu, étoile filante…
// Tout se dessine autour du monstre, en moins d'une seconde. Seuls la foudre et l'étoile, fines et brèves, passent devant les notes.

import { imageDuDessin } from './aventure.js';

/** L'effet de chaque objet (champ eclat de BOUTIQUE) : le mot écrit au-dessus de la note, et s'il fait un éclair. */
export const ECLATS = {
  foudre: { mot: 'COUP DE TONNERRE !', eclair: true, tonnerre: 1 },
  tempete: { mot: 'TEMPÊTE !', eclair: true, tonnerre: 0.6 },
  etoile: { mot: 'ÉTOILE FILANTE !' },
  magie: { mot: 'SORTILÈGE !' },
  accords: { mot: 'ACCORD ENCHANTÉ !' },
  flammes: { mot: 'JET DE FEU !' },
};
const DUREE = { foudre: 520, tempete: 800, etoile: 760, magie: 700, accords: 700, flammes: 760, assaut: 620 };
/** Le compagnon attaque dès 8 bonnes notes de suite, puis une note sur quatre : à chaque note, on ne verrait plus que lui. */
export const ASSAUT = { des: 8, toutes: 4 };

/**
 * Ce qu'un coup déclenche. eclats : [{ genre, dessin }] de l'attirail. La foudre tombe aussi sur un coup critique,
 * le reste seulement sur un coup spécial. Renvoie { mot, montrer, tonnerre } : le mot (null : celui du jeu), les effets et la force du tonnerre.
 */
export function declencher(eclats = [], special = false, critique = false) {
  const montrer = eclats.filter((e) => ECLATS[e.genre] && (special || (critique && e.genre === 'foudre')));
  return { mot: montrer.length ? ECLATS[montrer[0].genre].mot : null, montrer, tonnerre: Math.max(0, ...montrer.map((e) => ECLATS[e.genre].tonnerre ?? 0)) };
}

export const assaille = (serie) => serie >= ASSAUT.des && serie % ASSAUT.toutes === 0;

/** Les images des compagnons, chargées une fois. Tant qu'une image n'est pas prête, on montre le dessin. */
const IMAGES = new Map();
function charger(dessin) {
  const source = imageDuDessin(dessin);
  if (!source || typeof Image === 'undefined') return null;
  if (!IMAGES.has(source)) IMAGES.set(source, Object.assign(new Image(), { src: source }));
  const i = IMAGES.get(source);
  return i.complete && i.naturalWidth ? i : null;
}

const TOUR = Math.PI * 2;
const ENCRE = '#15302c';
const DEVANT = ['foudre', 'etoile'];

/** Trace en zigzag, de 0 (en haut) à 1 (sur le monstre), avec deux branches. */
function zigzag(hasard) {
  const points = Array.from({ length: 7 }, (_, i) => ({ x: i === 6 ? 0 : (i % 2 ? 1 : -1) * (0.05 + hasard() * 0.13), y: i / 6 }));
  const branches = [2, 4].map((i) => { const s = i % 4 ? 1 : -1; return [points[i], { x: points[i].x + s * 0.16, y: points[i].y + 0.09 }, { x: points[i].x + s * 0.2, y: points[i].y + 0.2 }]; });
  return [points, ...branches];
}

export class Eclats {
  /** calme : appareil réglé pour réduire les animations. L'éclair se montre alors sans bouger, le reste se lit dans le mot. */
  constructor(calme = false, hasard = Math.random) { Object.assign(this, { calme, hasard, liste: [] }); }

  lancer({ genre, dessin = '' }, maintenant) {
    if (!DUREE[genre] || (this.calme && !ECLATS[genre]?.eclair)) return;
    const h = this.hasard;
    charger(dessin);
    this.liste.push({ genre, dessin, debut: maintenant, trace: ECLATS[genre]?.eclair ? zigzag(h) : null, grains: Array.from({ length: 16 }, () => [h(), h(), h()]) });
    if (this.liste.length > 5) this.liste.shift();
  }

  /** m : place et taille du monstre. devant : par-dessus les notes, ou derrière. */
  dessiner(c, m, maintenant, devant) {
    this.liste = this.liste.filter((e) => maintenant - e.debut < DUREE[e.genre]);
    for (const e of this.liste) {
      if (DEVANT.includes(e.genre) !== devant) continue;
      const p = Math.max(0, (maintenant - e.debut) / DUREE[e.genre]);
      c.save();
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      this[e.genre](c, m, p, e);
      c.restore();
    }
  }

  eclair(c, m, e, alpha, gros) {
    const bas = m.y - m.taille * 0.1;
    c.beginPath();
    for (const ligne of e.trace) ligne.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](m.x + q.x * m.taille * 0.9, q.y * bas));
    for (const [couleur, l, a] of [['#7fb4ff', 20, 0.35], [ENCRE, 11, 1], ['#ffe27a', 7, 1], ['#fffdf0', 3, 1]]) {
      c.strokeStyle = couleur;
      c.lineWidth = l * gros;
      c.globalAlpha = a * alpha;
      c.stroke();
    }
  }

  foudre(c, m, p, e) {
    if (this.calme) { this.eclair(c, m, e, 0.8, 1); return; }
    // Il tombe d'un coup, puis s'éteint une seule fois, sans clignoter.
    this.eclair(c, m, e, p < 0.25 ? 1 : 1 - (p - 0.25) / 0.75, 1.15);
    // Des étincelles sautent du monstre.
    c.strokeStyle = '#ffe27a';
    c.lineWidth = 4;
    c.globalAlpha = 1 - p;
    c.beginPath();
    for (const [a, v] of e.grains) {
      const [r, angle] = [m.taille * (0.15 + p * (0.3 + v * 0.35)), a * TOUR];
      c.moveTo(m.x + Math.cos(angle) * r, m.y + Math.sin(angle) * r);
      c.lineTo(m.x + Math.cos(angle) * (r + 14), m.y + Math.sin(angle) * (r + 14));
    }
    c.stroke();
  }

  tempete(c, m, p, e) {
    if (this.calme) { this.eclair(c, m, e, 0.8, 0.8); return; }
    if (p < 0.6) this.eclair(c, m, e, 1 - p / 0.6, 0.8);
    // Un tourbillon de vent autour du monstre.
    c.strokeStyle = '#6db3f2';
    c.lineWidth = 5;
    c.globalAlpha = 0.75 * Math.sin(Math.min(1, p) * Math.PI);
    for (let i = 0; i < 5; i++) {
      const debut = p * 9 + i * 1.3;
      c.beginPath();
      c.ellipse(m.x, m.y + (i - 2) * m.taille * 0.18, m.taille * (0.26 + i * 0.07), m.taille * 0.09, 0, debut, debut + 3.6);
      c.stroke();
    }
  }

  etoile(c, m, p, e) {
    const vol = Math.min(1, p / 0.45);
    const a = (q) => [m.x - m.taille * 1.3 * (1 - q), m.y * q - 10 * (1 - q)];
    if (p < 0.6) {
      const [x, y] = a(vol);
      const [qx, qy] = a(Math.max(0, vol - 0.45));
      const queue = c.createLinearGradient(qx, qy, x, y);
      queue.addColorStop(0, 'rgba(255,226,122,0)');
      queue.addColorStop(1, '#ffe27a');
      c.strokeStyle = queue;
      c.lineWidth = 12;
      c.globalAlpha = p < 0.45 ? 1 : 1 - (p - 0.45) / 0.15;
      c.beginPath(); c.moveTo(qx, qy); c.lineTo(x, y); c.stroke();
      etoiler(c, x, y, m.taille * 0.12, p * 8, '#fff6cf');
    }
    if (p > 0.42) this.gerbe(c, m, (p - 0.42) / 0.58, e, '#ffe27a');
  }

  gerbe(c, m, q, e, ...couleurs) {
    c.globalAlpha = 1 - q;
    e.grains.slice(0, 10).forEach(([a, v, g], i) => {
      const r = m.taille * (0.1 + q * (0.25 + v * 0.35));
      etoiler(c, m.x + Math.cos(a * TOUR) * r, m.y + Math.sin(a * TOUR) * r, 6 + g * 9, a * 6 + q * 3, couleurs[i % couleurs.length]);
    });
  }

  magie(c, m, p, e) {
    // Un anneau d'étoiles se referme sur le monstre, puis éclate.
    if (p >= 0.5) { this.gerbe(c, m, (p - 0.5) / 0.5, e, '#d3a6ff', '#ff9bd2'); return; }
    const q = p / 0.5;
    c.globalAlpha = Math.min(1, q * 3);
    for (let i = 0; i < 10; i++) {
      const [angle, r] = [(i / 10) * TOUR + q * 2.5, m.taille * (0.7 - 0.55 * q)];
      etoiler(c, m.x + Math.cos(angle) * r, m.y + Math.sin(angle) * r, 11, q * 4, i % 2 ? '#d3a6ff' : '#ff9bd2');
    }
  }

  accords(c, m, p, e) {
    c.fillStyle = '#ffe27a';
    c.strokeStyle = ENCRE;
    c.lineWidth = 4;
    c.font = `800 ${Math.max(26, m.taille * 0.16)}px sans-serif`;
    e.grains.slice(0, 6).forEach(([a, v], i) => {
      const q = Math.min(1, Math.max(0, p * 1.5 - i * 0.09));
      if (!q || q >= 1) return;
      const [x, y] = [m.x - m.taille * (0.95 - 0.95 * q), m.y + (a - 0.5) * m.taille * 0.8 * (1 - q) + Math.sin(q * 7 + v * 6) * 16];
      c.globalAlpha = q < 0.7 ? 1 : (1 - q) / 0.3;
      c.strokeText('♪♫'[i % 2], x, y);
      c.fillText('♪♫'[i % 2], x, y);
    });
  }

  flammes(c, m, p, e) {
    // Le compagnon se place devant le monstre et souffle.
    const [x, y] = [m.x - m.taille * 0.85, m.y - m.taille * 0.1];
    e.grains.forEach(([a, v, g], i) => {
      const q = Math.min(1, Math.max(0, (p * 1.7 - (i / 16) * 0.7)));
      if (!q || q >= 1) return;
      c.globalAlpha = 0.8 * (1 - q * q);
      c.fillStyle = q < 0.3 ? '#ffe27a' : q < 0.65 ? '#ff9d3c' : '#f2542d';
      c.beginPath();
      c.arc(x + 20 + (m.taille * 0.95) * q, y + (a - 0.5) * m.taille * 0.55 * q - v * 10, 5 + q * m.taille * (0.05 + g * 0.05), 0, TOUR);
      c.fill();
    });
    this.compagnon(c, e.dessin, x, y, m.taille * 0.3, p > 0.8 ? (1 - p) / 0.2 : 1);
  }

  /** Le compagnon fond sur le monstre et revient. */
  assaut(c, m, p, e) {
    const q = Math.sin(p * Math.PI);
    this.compagnon(c, e.dessin, m.x - m.taille * (0.95 - 0.85 * q), m.y - m.taille * (0.55 - 0.5 * q), m.taille * 0.3, Math.min(1, q * 3));
    if (p <= 0.42 || p >= 0.75) return;
    // Trois coups de griffe.
    c.strokeStyle = '#ffb02e';
    c.lineWidth = 6;
    c.globalAlpha = 1 - (p - 0.42) / 0.33;
    c.beginPath();
    for (const k of [-1, 0, 1]) { c.moveTo(m.x + k * 20 + 18, m.y - m.taille * 0.18); c.lineTo(m.x + k * 20 - 18, m.y + m.taille * 0.14); }
    c.stroke();
  }

  compagnon(c, dessin, x, y, taille, alpha) {
    c.globalAlpha = alpha;
    const image = charger(dessin);
    if (image) {
      // Les images regardent déjà à droite, vers le monstre.
      const k = (taille * 1.5) / Math.max(image.width, image.height);
      c.drawImage(image, x - (image.width * k) / 2, y - (image.height * k) / 2, image.width * k, image.height * k);
      return;
    }
    c.fillStyle = '#000';
    c.font = `${taille}px sans-serif`;
    // Ces dessins regardent à gauche ; le monstre est à droite.
    c.save();
    c.translate(x, y);
    c.scale(-1, 1);
    c.fillText(dessin, 0, 0);
    c.restore();
  }
}

function etoiler(c, x, y, r, tourne, couleur) {
  c.fillStyle = couleur;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const [a, l] = [tourne + (i / 10) * TOUR, i % 2 ? r * 0.45 : r];
    c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
  }
  c.closePath();
  c.strokeStyle = ENCRE;
  c.lineWidth = 3;
  c.stroke();
  c.fill();
}

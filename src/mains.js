// Les mains montrées sur le clavier pendant qu'on joue : où elles se posent d'après les doigtés, quand elles se déplacent, et leur dessin.
// placer() et lieu() sont sans écran. Une main n'est montrée que si toutes ses notes ont un doigté.

const BLANCHES = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];
const estNoire = (m) => [1, 3, 6, 8, 10].includes(m % 12);
/** Milieu d'une touche, compté en touches blanches depuis le do le plus grave. */
export const milieu = (m) => 7 * Math.floor(m / 12) + BLANCHES[m % 12] + (estNoire(m) ? 0 : 0.5);

/** Deux doigts d'une même main peuvent-ils tenir ces deux touches ensemble ? */
function compatibles(f1, m1, f2, m2, main) {
  if (f1 === f2 || m1 === m2) return f1 === f2 && m1 === m2;
  const ecart = (main === 'D' ? 1 : -1) * (f2 > f1 ? 1 : -1) * (milieu(m2) - milieu(m1));
  const n = Math.abs(f2 - f1);
  return ecart >= n * 0.45 && ecart <= n + (f1 === 1 || f2 === 1 ? 2.1 : 1.1);
}

/** Place des cinq doigts, du pouce au petit doigt. Un doigt qui n'a rien à jouer attend entre ses voisins. */
function bouts(tenues, main) {
  const sens = main === 'D' ? 1 : -1;
  const connus = [...tenues].map(([f, m]) => ({ f, x: milieu(m) })).sort((a, b) => a.f - b.f);
  return [1, 2, 3, 4, 5].map((f) => {
    if (tenues.has(f)) return { x: milieu(tenues.get(f)), midi: tenues.get(f), noire: estNoire(tenues.get(f)) };
    const avant = connus.filter((c) => c.f < f).at(-1);
    const apres = connus.find((c) => c.f > f);
    const x = avant && apres ? avant.x + ((apres.x - avant.x) * (f - avant.f)) / (apres.f - avant.f)
      : avant ? avant.x + sens * (f - avant.f) : apres.x - sens * (apres.f - f);
    return { x, midi: null, noire: false };
  });
}

/** Les places successives d'une main : { debut, dernier (début de la dernière note), fin, bouts }. null si un doigté manque. */
export function placer(notes, main) {
  const siennes = notes.filter((n) => n.main === main).sort((a, b) => a.debut - b.debut);
  if (!siennes.length || siennes.some((n) => !(n.doigt >= 1 && n.doigt <= 5))) return null;
  const places = [];
  let tenues = null;
  for (const n of siennes) {
    if (!tenues || ![...tenues].every(([f, m]) => compatibles(f, m, n.doigt, n.midi, main))) {
      tenues = new Map();
      places.push({ debut: n.debut, dernier: n.debut, fin: n.debut, tenues });
    }
    tenues.set(n.doigt, n.midi);
    const p = places.at(-1);
    p.dernier = n.debut;
    p.fin = Math.max(p.fin, n.debut + n.duree);
  }
  return places.map(({ debut, dernier, fin, tenues: t }) => ({ debut, dernier, fin, bouts: bouts(t, main) }));
}

const doux = (x) => x * x * (3 - 2 * x);

/** Où est la main au temps t : ses bouts, si elle bouge, et la place suivante quand il est temps de la montrer. */
export function lieu(places, t) {
  const i = Math.max(0, places.findLastIndex((p) => t >= p.debut - 1e-6));
  const [ici, suivante] = [places[i], places[i + 1]];
  if (!suivante) return { bouts: ici.bouts, part: 0, suivante: null };
  // Elle part vers la fin de sa dernière note, et arrive juste avant la suivante.
  const libre = suivante.debut - ici.dernier;
  const arrivee = suivante.debut - Math.min(0.08, libre * 0.2);
  const depart = Math.min(arrivee - Math.min(0.05, libre * 0.2), Math.max(ici.dernier, Math.min(ici.fin, suivante.debut) - 0.35, suivante.debut - 2));
  const part = doux(Math.max(0, Math.min(1, (t - depart) / (arrivee - depart))));
  const loin = Math.abs(suivante.bouts[2].x - ici.bouts[2].x) >= 0.9;
  // Dans un trait rapide, la main change de place trop souvent pour qu'une main pâle aide.
  const annoncer = loin && suivante.debut - ici.debut >= 3 && suivante.debut - t < 3 && part < 0.98;
  return {
    bouts: ici.bouts.map((a, d) => ({ ...a, x: a.x + (suivante.bouts[d].x - a.x) * part, versNoire: suivante.bouts[d].noire })),
    part, suivante: annoncer ? suivante.bouts : null,
  };
}

/* ---------- Dessin ---------- */

const ENCRE = '#15302c';
const PEAU = '#ffcf8a';
const LARGEURS = [0.6, 0.54, 0.56, 0.54, 0.46];
const POUCE = [[1.3, 2.6], [0.72, 2.2], [0.2, 1.42], [0.02, 1.05], [-0.1, 0.72], [-0.2, 0.4], [-0.27, 0.06], [-0.2, -0.17], [0, -0.27], [0.2, -0.17],
  [0.28, 0.05], [0.34, 0.32], [0.46, 0.58], [0.66, 0.8], [0.92, 0.84], [1.2, 0.5]];
// Quand le pouce s'écarte ou se rapproche, sa racine reste à la paume : part de l'écart suivie par chaque point.
const RACINE = [1, 0.75, 0.3, 0.1, 0, 0, 0, 0, 0, 0, 0, 0, 0.15, 0.45, 0.8, 1];

/** Une main droite vue du dessus. bouts : cinq points à l'écran, du pouce au petit doigt ; l : largeur d'une touche blanche. La gauche est dessinée en miroir. */
export function dessinerMain(c, points, l) {
  const cx = (points[1].x + points[4].x) / 2 - l / 2;
  const cy = Math.max(points[4].y, points[1].y) + l * 1.02;
  const X = (k) => cx + k * l;
  const Y = (k) => cy + k * l;
  const pieds = [null, [-0.86, 0.12], [-0.14, 0], [0.56, 0.1], [1.18, 0.36]].map((p) => p && { x: X(p[0]), y: Y(p[1]) });
  const ecart = cx - points[0].x - 2 * l;
  const pouce = POUCE.map(([x, y], i) => [points[0].x + x * l + ecart * RACINE[i], points[0].y + y * l]);

  const tracerPouce = (plus) => {
    c.lineWidth = plus * 2 + 1;
    c.beginPath(); c.moveTo(...pouce[0]);
    for (let i = 0; i < pouce.length - 1; i++) {
      const [a, b, d, e] = [pouce[Math.max(0, i - 1)], pouce[i], pouce[i + 1], pouce[Math.min(pouce.length - 1, i + 2)]];
      c.bezierCurveTo(b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6, d[0] - (e[0] - b[0]) / 6, d[1] - (e[1] - b[1]) / 6, ...d);
    }
    c.closePath(); c.fill(); c.stroke();
  };
  const tracerPaume = (plus) => {
    c.lineWidth = plus * 2 + l * 0.12;
    c.beginPath(); c.moveTo(X(-1.08), Y(0.1));
    c.quadraticCurveTo(X(0), Y(-0.28), X(1.32), Y(0.3));
    c.quadraticCurveTo(X(1.62), Y(1.5), X(1.08), Y(2.5));
    c.lineTo(X(1.02), Y(4)); c.lineTo(X(-0.72), Y(4)); c.lineTo(X(-0.78), Y(2.4));
    c.quadraticCurveTo(X(-1.3), Y(1.2), X(-1.08), Y(0.1));
    c.closePath(); c.fill(); c.stroke();
  };
  const tracerDoigt = (d, plus) => {
    const [p, n] = [points[d], pieds[d]];
    const w = (l * LARGEURS[d]) / 2 + plus;
    const q = Math.hypot(p.x - n.x, p.y - n.y) || 1;
    const [ux, uy] = [(p.x - n.x) / q, (p.y - n.y) / q];
    const [nx, ny] = [-uy, ux];
    const [bx, by] = [p.x - ux * w * 0.1, p.y - uy * w * 0.1];
    const [mx, my] = [(n.x + bx) / 2, (n.y + by) / 2];
    const angle = Math.atan2(uy, ux);
    c.beginPath(); c.moveTo(n.x - nx * w * 1.12, n.y - ny * w * 1.12);
    c.quadraticCurveTo(mx - nx * w * 1.06, my - ny * w * 1.06, bx - nx * w * 0.92, by - ny * w * 0.92);
    c.arc(bx, by, w * 0.92, angle - Math.PI / 2, angle + Math.PI / 2);
    c.quadraticCurveTo(mx + nx * w * 1.06, my + ny * w * 1.06, n.x + nx * w * 1.12, n.y + ny * w * 1.12);
    c.closePath(); c.fill();
  };
  // Même silhouette deux fois : plus large et foncée pour le contour, puis la peau.
  c.lineJoin = c.lineCap = 'round';
  for (const [couleur, plus] of [[ENCRE, l * 0.035], [PEAU, 0]]) {
    c.fillStyle = c.strokeStyle = couleur;
    tracerPouce(plus); tracerPaume(plus);
    for (let d = 1; d < 5; d++) tracerDoigt(d, plus);
  }
  c.strokeStyle = '#c98f52'; c.lineWidth = l * 0.03;
  for (let d = 1; d < 5; d++) { c.beginPath(); c.arc(pieds[d].x, pieds[d].y + l * 0.2, l * 0.15, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }
  points.forEach((p, d) => { // ongles
    const w = l * LARGEURS[d] * (d ? 0.29 : 0.27);
    const n = d ? pieds[d] : { x: p.x + l * 0.14, y: p.y + l * 0.6 };
    c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(p.x - n.x, n.y - p.y));
    c.fillStyle = '#fff6e6'; c.strokeStyle = '#d99a63'; c.lineWidth = l * 0.02;
    c.beginPath(); c.roundRect(-w, -w * 0.75, w * 2, w * 1.9, [w, w, w * 0.5, w * 0.5]); c.fill(); c.stroke();
    c.restore();
  });
}

/**
 * Image d'une main posée sur le clavier, pour les leçons. pose : { main, touches } du pouce au petit doigt.
 * doigts : ceux à montrer en grand ; cible : la touche à jouer ; faites : les touches déjà jouées ; fausse : la dernière erreur.
 */
export function peindrePose(canvas, { pose, doigts = [], cible = null, faites = [], fausse = null, nommer = null }) {
  const { width: L, height: H } = canvas.getBoundingClientRect();
  if (!L || !H) return;
  const d = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(L * d); canvas.height = Math.round(H * d);
  const c = canvas.getContext('2d');
  c.scale(d, d);
  const bas = Math.floor(Math.min(...pose.touches.map(milieu)) / 7) * 7 - (pose.main === 'G' ? 1 : 0);
  const haut = Math.max(bas + 14, Math.ceil(Math.max(...pose.touches.map(milieu)) + 1.5));
  const l = Math.min(L / (haut - bas), H / 4.9);
  const marge = (L - l * (haut - bas)) / 2;
  c.translate(0, Math.max(0, (H - l * 4.9) / 2));
  const X = (m) => marge + (milieu(m) - bas) * l;
  const [y0, h] = [l * 0.12, l * 3];
  const TEINTES = { cible: pose.main === 'D' ? '#ffb938' : '#5cc4f2', faite: '#7ddc6f', fausse: '#b9c4bf' };
  const etat = (m) => (m === cible ? 'cible' : m === fausse ? 'fausse' : faites.includes(m) ? 'faite' : null);
  const premiere = 12 * Math.floor(bas / 7);
  const touches = [];
  for (let m = premiere - 12; milieu(m) < haut; m++) if (milieu(m) > bas) touches.push(m);
  c.fillStyle = '#c2303b'; c.fillRect(marge, 0, l * (haut - bas), y0);
  for (const m of touches.filter((x) => !estNoire(x))) {
    c.fillStyle = TEINTES[etat(m)] ?? '#fdf8ea';
    c.beginPath(); c.roundRect(X(m) - l / 2 + 1, y0, l - 2, h, [0, 0, 6, 6]); c.fill();
    if (nommer) {
      c.fillStyle = ENCRE; c.font = `700 ${l * 0.27}px 'Baloo 2', sans-serif`; c.textAlign = 'center';
      if (!pose.touches.includes(m)) c.globalAlpha = 0.45;
      c.fillText(nommer(m), X(m), y0 + h * 0.955); c.globalAlpha = 1;
    }
  }
  for (const m of touches.filter(estNoire)) {
    c.fillStyle = TEINTES[etat(m)] ?? '#20292a';
    c.beginPath(); c.roundRect(X(m) - l * 0.31, y0, l * 0.62, h * 0.6, [0, 0, 5, 5]); c.fill();
  }
  const points = pose.touches.map((m, i) => ({ x: X(m), y: y0 + h * (estNoire(m) ? 0.42 : [0.8, 0.5, 0.42, 0.48, 0.62][i]) }));
  c.save(); c.globalAlpha = 0.92;
  if (pose.main === 'G') { c.translate(L, 0); c.scale(-1, 1); }
  dessinerMain(c, pose.main === 'G' ? points.map((p) => ({ x: L - p.x, y: p.y })) : points, l);
  c.restore();
  const sens = pose.main === 'D' ? 1 : -1;
  points.forEach((p, i) => {
    const actif = pose.touches[i] === cible;
    const r = l * (actif ? 0.27 : doigts.includes(i + 1) ? 0.23 : 0.17);
    const [x, y] = [p.x + (i ? 0 : l * 0.12 * sens), p.y + l * (i ? 0.56 : 0.5)];
    c.fillStyle = actif ? '#c2303b' : ENCRE;
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    if (actif) { c.strokeStyle = '#fdf8ea'; c.lineWidth = 3; c.stroke(); }
    c.fillStyle = '#fdf8ea'; c.font = `800 ${r * 1.35}px 'Baloo 2', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(i + 1, x, y + r * 0.1); c.textBaseline = 'alphabetic';
  });
}

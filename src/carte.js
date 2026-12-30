// La carte du royaume : un dessin à nous, des territoires aux frontières communes, et le chemin de campagne d'une région.
// Rien que du texte SVG et HTML : l'écran est dans app.js, les règles dans aventure.js.

import { portrait } from './aventure.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const LARGEUR = 1200;
export const HAUTEUR = 720;

/** Les coins des territoires. Deux voisins nomment les mêmes coins : leur frontière est exactement la même ligne. */
const P = {
  a: [70, 390], b: [110, 570], c: [265, 660], d: [450, 632], e: [462, 478], f: [292, 372], g: [92, 205], h: [235, 78], i: [432, 62],
  j: [452, 236], k: [655, 276], l: [690, 470], m: [592, 610], n: [620, 34], o: [815, 62], p: [842, 226], q: [1000, 92], r: [1112, 232], s: [1072, 372], t: [895, 432],
  u: [790, 560], v: [885, 520], w: [945, 585], x: [880, 660], y: [800, 640], z: [1000, 505], aa: [1090, 478], ab: [1135, 550], ac: [1050, 585], ad: [990, 650], ae: [1075, 635], af: [1100, 685], ag: [1010, 700],
};
/** Chaque région : le contour de ses terres, sa couleur, où va son nom, où se dresse le repaire du boss, et ce qui pousse là. */
const TERRES = {
  comptines: { contours: ['abcdef'.split('')], teinte: '#b9d77a', nom: [268, 470], repaire: [385, 560], decor: [['🌼', 170, 445], ['🌻', 200, 575], ['🐑', 320, 612], ['🏡', 130, 500], ['🌷', 400, 465]] },
  ici: { contours: [['a', 'g', 'h', 'i', 'j', 'f']], teinte: '#7fb48a', nom: [255, 205], repaire: [368, 125], decor: [['🌲', 150, 235], ['🌲', 180, 270], ['🌲', 235, 135], ['🍁', 125, 320], ['🌲', 300, 300], ['🦫', 390, 255], ['🌲', 205, 325]] },
  ancienne: { contours: [['f', 'j', 'k', 'l', 'm', 'd', 'e']], teinte: '#d9c39a', nom: [548, 398], repaire: [612, 520], decor: [['🏛️', 420, 335], ['🏺', 505, 560], ['🌿', 500, 300], ['⛲', 640, 330]] },
  noel: { contours: [['i', 'n', 'o', 'p', 'k', 'j']], teinte: '#dfe9ee', nom: [650, 165], repaire: [775, 120], decor: [['🏔️', 520, 110], ['🏔️', 565, 85], ['❄️', 690, 85], ['🎄', 510, 220], ['🏔️', 745, 230], ['🎄', 600, 235]] },
  classiques: { contours: [['o', 'q', 'r', 's', 't', 'l', 'k', 'p']], teinte: '#c9b1d8', nom: [930, 270], repaire: [1030, 180], decor: [['🌳', 890, 150], ['🌹', 780, 390], ['🌳', 990, 360], ['🎼', 755, 310], ['🌳', 880, 375]] },
  ailleurs: { contours: [['u', 'v', 'w', 'x', 'y'], ['z', 'aa', 'ab', 'ac'], ['ad', 'ae', 'af', 'ag']], teinte: '#f0cf8b', nom: [885, 618], repaire: [1070, 528], decor: [['🌴', 830, 572], ['🌴', 1010, 545], ['🐚', 1035, 672], ['🌴', 1072, 660]] },
};
/** Le chemin de campagne, d'un repaire à l'autre ; le dernier bout se fait en bateau. */
const ROUTE = 'M150 545C230 500 240 575 385 560S180 420 160 380 250 230 368 125 350 330 470 340 560 480 612 520 560 330 590 290 700 200 775 120 800 330 850 330 980 260 1030 180';
const TRAVERSEE = 'M720 505C760 480 770 520 790 545M940 545C970 520 985 520 1000 525';

/** Un hasard toujours pareil : la même frontière à chaque visite. */
const hasard = (graine) => { let h = 2166136261; for (const c of graine) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5 | 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; }; };

/** Une ligne accidentée d'un coin à l'autre. Dans l'autre sens, ce sont les mêmes points à l'envers. */
export function frontiere(de, a) {
  const [x, y] = de < a ? [de, a] : [a, de];
  const tirer = hasard(`${x}-${y}`);
  let ligne = [P[x], P[y]];
  while (Math.hypot(ligne[1][0] - ligne[0][0], ligne[1][1] - ligne[0][1]) > 16) {
    ligne = ligne.flatMap((p, i) => {
      if (!i) return [p];
      const q = ligne[i - 1];
      const [dx, dy] = [p[0] - q[0], p[1] - q[1]];
      const ecart = (tirer() - 0.5) * 0.36;
      return [[Math.round((q[0] + dx / 2 - dy * ecart) * 10) / 10, Math.round((q[1] + dy / 2 + dx * ecart) * 10) / 10], p];
    });
  }
  return de < a ? ligne : ligne.reverse();
}

const trace = (coins) => `M${coins.flatMap((c, i) => frontiere(c, coins[(i + 1) % coins.length]).slice(0, -1)).map((p) => p.join(' ')).join('L')}Z`;
const formes = (cle) => TERRES[cle].contours.map(trace).join('');
const place = ([x, y]) => `left:${(x / LARGEUR) * 100}%;top:${(y / HAUTEUR) * 100}%`;

/**
 * La carte entière. regions : [{ cle, nom, etat: { battus, total, ouvert, libere }, chef: { dessin, nom } }], dans l'ordre de la campagne.
 * ici : la région où se trouve le héros, avatar : son dessin. envahie : la région de la semaine.
 */
export function carteMonde(regions, ici, avatar, envahie = null) {
  const connues = regions.filter((r) => TERRES[r.cle]);
  const vagues = Array.from({ length: 26 }, (_, i) => { const t = hasard(`vague${i}`); return `<path d="M${Math.round(t() * 1160)} ${Math.round(t() * 700)}q7-7 14 0t14 0"/>`; }).join('');
  const terre = (r) => {
    const { teinte, decor } = TERRES[r.cle];
    const d = formes(r.cle);
    return `<g class="terre ${r.etat.libere ? 'libre' : r.etat.battus ? '' : 'inconnue'}" data-a="region" data-cle="${r.cle}"><path d="${d}" fill="${teinte}"/>
      <g class="decor">${decor.map(([e, x, y]) => `<text x="${x}" y="${y}">${e}</text>`).join('')}</g><path class="frontiere" d="${d}"/></g>`;
  };
  const cote = connues.map((r) => formes(r.cle)).join('');
  const repaire = (r) => `<button class="repaire ${r.etat.libere ? 'libre' : r.etat.ouvert ? 'ouvert' : ''}" style="${place(TERRES[r.cle].repaire)}" data-a="region" data-cle="${r.cle}" tabindex="-1" aria-hidden="true">${r.etat.libere ? '🚩' : r.etat.ouvert ? portrait(r.chef.dessin) : '🏰'}</button>`;
  const nom = (r) => `<button class="nom-region ${r.etat.libere ? 'libre' : ''}" style="${place(TERRES[r.cle].nom)}" data-a="region" data-cle="${r.cle}"><b>${esc(r.nom)}</b>
      <small>${r.etat.libere ? 'Région libérée' : r.etat.ouvert ? '⚔️ Le boss t’attend' : `${r.etat.battus} sur ${r.etat.total}`}</small>${r.cle === envahie ? '<small class="envahie">🔥 Envahie cette semaine</small>' : ''}${r.cle === ici ? `<i class="heros-carte" aria-label="Tu es ici">${esc(avatar)}</i>` : ''}</button>`;
  return `<div class="carte-monde"><div class="parchemin"><svg viewBox="0 0 ${LARGEUR} ${HAUTEUR}" aria-hidden="true">
    <rect width="${LARGEUR}" height="${HAUTEUR}" fill="#8fc1c9"/><g class="vagues">${vagues}</g>
    <path class="bas-fond" d="${cote}"/><path class="cote" d="${cote}"/>${connues.map(terre).join('')}
    <path class="route" d="${ROUTE}"/><path class="route mer" d="${TRAVERSEE}"/>
    <g class="decor"><text x="745" y="525">⛵</text><text x="560" y="690">🐋</text><text x="40" y="690" class="rose">🧭</text></g></svg>
    ${connues.map(repaire).join('')}${connues.map(nom).join('')}</div></div>`;
}

/** Combien d'étapes par rangée quand il y a la place pour max : celle qui laisse le moins de vide à la fin. */
export function colonnesPour(n, max) {
  const vide = (c) => (c - (n % c)) % c;
  const rangees = (c) => Math.ceil(n / c);
  return Array.from({ length: max }, (_, i) => max - i).filter((c) => c > 1 && c >= max - 2).sort((a, b) => vide(a) + rangees(a) * 1.5 - vide(b) - rangees(b) * 1.5)[0] ?? max;
}

/** Le chemin d'une région : la place de chaque étape, en serpentant de gauche à droite puis de droite à gauche. n compte le boss. */
export function chemin(n, colonnes) {
  const rangees = Math.ceil(n / colonnes);
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / colonnes);
    const k = i % colonnes;
    const c = r % 2 ? colonnes - 1 - k : k;
    return { x: ((c + 0.5) / colonnes) * 100, y: ((r + 0.5 + (c % 2 ? 0.1 : -0.1)) / rangees) * 100, rangees };
  });
}

/**
 * La campagne d'une région. etapes : [{ id, titre, monstre, image, etoiles, gain, connu }] dans l'ordre ; prochaine : l'indice de celle à faire.
 * boss : { dessin, nom, etat, texte }. place : combien d'étapes tiennent sur une rangée.
 */
export function carteRegion(cle, etapes, prochaine, boss, avatar, place) {
  const colonnes = colonnesPour(etapes.length + 1, place);
  const places = chemin(etapes.length + 1, colonnes);
  const { teinte, decor } = TERRES[cle] ?? { teinte: '#d9c39a', decor: [] };
  const haut = places[0].rangees * 172;
  const points = places.map((p) => [p.x * 10, (p.y / 100) * haut]);
  const d = points.map(([x, y], i) => {
    if (!i) return `M${x} ${y}`;
    const [px, py] = points[i - 1];
    // En bout de rangée, le chemin tourne vers l'extérieur.
    if (Math.abs(y - py) > 90) { const bord = x > 500 ? Math.min(996, x + 70) : Math.max(4, x - 70); return `C${bord} ${py + 20} ${bord} ${y - 20} ${x} ${y}`; }
    return `C${(px + x) / 2} ${py} ${(px + x) / 2} ${y} ${x} ${y}`;
  }).join('');
  const t = hasard(cle);
  const flore = Array.from({ length: places[0].rangees * 7 }, (_, i) => `<i style="left:${Math.round(t() * 96)}%;top:${Math.round(((Math.floor(i / 7) + (t() < 0.5 ? 0.01 : 0.86)) / places[0].rangees) * 100)}%">${decor[i % (decor.length || 1)]?.[0] ?? ''}</i>`).join('');
  const etape = (e, i) => `<button class="halte ${e.etoiles ? 'faite' : ''} ${i === prochaine ? 'prochaine' : ''} ${e.connu ? '' : 'cachee'}" style="left:${places[i].x}%;top:${places[i].y}%" data-a="halte" data-id="${esc(e.id)}" ${i === prochaine ? 'aria-current="step"' : ''}>
      <b>${e.image ? `<img src="${e.image}" alt="">` : esc(e.monstre)}</b>${i === prochaine ? `<em aria-hidden="true">${esc(avatar)}</em>` : ''}<span>${esc(e.titre)}</span>
      <small>${e.etoiles ? `<u aria-label="${e.etoiles} étoile${e.etoiles > 1 ? 's' : ''}">${'★'.repeat(e.etoiles)}${'☆'.repeat(3 - e.etoiles)}</u> ` : ''}${e.gain ? `💰 ${e.gain}` : ''}</small></button>`;
  const fin = places.at(-1);
  return `<div class="campagne" style="background-color:${teinte}"><div class="chemin" style="height:${haut}px"><div class="flore" aria-hidden="true">${flore}</div>
    <svg viewBox="0 0 1000 ${haut}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>${etapes.map(etape).join('')}
    <button class="halte chef ${boss.etat}" style="left:${fin.x}%;top:${fin.y}%" data-a="boss" data-cle="${cle}" ${boss.etat === 'cache' ? 'disabled' : ''}><b>${boss.etat === 'cache' ? '🏰' : portrait(boss.dessin)}</b><span>${esc(boss.nom)}</span><small>${esc(boss.texte)}</small></button></div></div>`;
}

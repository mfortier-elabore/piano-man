import test from 'node:test';
import assert from 'node:assert/strict';
import { BOUTIQUE, attirail } from '../src/aventure.js';
import { ECLATS, Eclats, assaille, declencher } from '../src/eclats.js';

/** Un faux dessin qui note les couleurs et vérifie que chaque nombre est utilisable. */
function toile() {
  const traits = [];
  const c = { traits, createLinearGradient: () => ({ addColorStop() {} }) };
  return new Proxy(c, { get: (o, k) => k in o ? o[k] : (...a) => { a.forEach((x) => typeof x === 'number' && assert.ok(Number.isFinite(x), `${String(k)} ${a}`)); if (k === 'stroke') traits.push(o.strokeStyle); if (k === 'fill' || k === 'fillText') traits.push(o.fillStyle); } });
}
const M = { x: 700, y: 200, taille: 240 };

test('boutique : un texte qui promet un effet a un effet qui se voit', () => {
  for (const o of BOUTIQUE) {
    if (o.eclat) assert.ok(ECLATS[o.eclat], o.id);
    if (/foudre|tonnerre|crache|sortilège|enchanté\b.*lance|filante|tempête/i.test(`${o.nom} ${o.effet}`)) assert.ok(o.eclat, `${o.id} promet un effet`);
  }
  assert.doesNotMatch(BOUTIQUE.find((o) => o.id === 'marteau').effet, /la plus forte/, 'deux armes frappent plus fort');
});

test('éclats : le marteau tonne au coup spécial et au coup critique, les autres au coup spécial', () => {
  const porter = (...objets) => attirail({ heros: { actif: true, gagne: 9999, objets, porte: Object.fromEntries(objets.map((id) => { const o = BOUTIQUE.find((x) => x.id === id); return [o.genre, id]; })) } });
  const { eclats, aides } = porter('marteau', 'dragonnet');
  assert.deepEqual(eclats, [{ genre: 'foudre', dessin: '🔨' }, { genre: 'flammes', dessin: '🐲' }]);
  assert.equal(aides.attaque, '🐲');
  const special = declencher(eclats, true);
  assert.deepEqual([special.mot, special.montrer.length, special.tonnerre], ['COUP DE TONNERRE !', 2, 1]);
  assert.deepEqual(declencher(eclats, false, true).montrer.map((e) => e.genre), ['foudre']);
  assert.deepEqual(declencher(porter('dague').eclats, true, true), { mot: null, montrer: [], tonnerre: 0 });
  assert.equal(porter('chat').aides.attaque, null);
  assert.deepEqual([4, 7, 8, 9, 12].filter(assaille), [8, 12]);
});

test('éclats : chacun se dessine du début à la fin, puis disparaît', () => {
  for (const genre of [...Object.keys(ECLATS), 'assaut']) {
    const e = new Eclats();
    e.lancer({ genre, dessin: '🐲' }, 0);
    const c = toile();
    for (let t = 0; t < 700; t += 40) { e.dessiner(c, M, t, true); e.dessiner(c, M, t, false); }
    assert.ok(c.traits.length > 5, genre);
    e.dessiner(c, M, 1000, true);
    assert.equal(e.liste.length, 0, genre);
  }
});

test('éclats : animations réduites, la foudre se montre sans bouger et le reste ne bouge pas', () => {
  const e = new Eclats(true);
  for (const genre of ['flammes', 'etoile', 'assaut']) e.lancer({ genre }, 0);
  assert.equal(e.liste.length, 0);
  e.lancer({ genre: 'foudre' }, 0);
  const c = toile();
  e.dessiner(c, M, 100, true);
  assert.equal(c.traits.length, 4);
});

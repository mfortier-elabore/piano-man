import test from 'node:test';
import assert from 'node:assert/strict';
import { basculerFavori, estFavori, favoris, fusionnerFavoris, niveauPour, ordonner, raccourcis } from '../src/rayons.js';
import { fusionner, verifier } from '../src/synchro.js';
import { GROUPES, REPERTOIRE, iconeMorceau } from '../src/lecons.js';
import { REGIONS } from '../src/aventure.js';

const noms = (l) => l.map((x) => `${x.quoi} ${x.m.id}`);
const m = (id, groupe, niveau) => ({ id, groupe, niveau });
const repertoire = [m('a', 'x', 1), m('b', 'x', 1), m('c', 'y', 1), m('d', 'z', 1), m('e', 'y', 2)];

test('Noël en premier du 1er décembre au 6 janvier, en dernier le reste de l’année', () => {
  const cles = (...d) => ordonner(GROUPES, new Date(...d)).map((g) => g.cle);
  for (const d of [[2026, 11, 1], [2027, 0, 6]]) assert.equal(cles(...d)[0], 'noel');
  for (const d of [[2027, 0, 7], [2026, 10, 30]]) assert.equal(cles(...d).at(-1), 'noel');
  assert.equal(cles(2027, 5, 1).length, GROUPES.length);
});

test('chaque morceau a sa porte, et les familles restent les régions de la carte', () => {
  const cles = GROUPES.map((g) => g.cle);
  assert.ok(REPERTOIRE.every((x) => cles.includes(x.groupe)));
  assert.deepEqual([...cles].sort(), REGIONS.map((r) => r.cle).sort());
  assert.ok(GROUPES.every((g) => g.dessins.length === 3));
});

test('dans une même famille, deux morceaux n’ont pas la même image', () => {
  for (const g of GROUPES) {
    const images = REPERTOIRE.filter((x) => x.groupe === g.cle).map(iconeMorceau);
    assert.equal(new Set(images).size, images.length, g.titre);
  }
});

test('préférés : ajouter, retirer, et le geste le plus récent gagne entre deux appareils', () => {
  const p = {};
  assert.equal(basculerFavori(p, 'a', 100), true);
  basculerFavori(p, 'b', 200);
  assert.deepEqual(favoris(p, repertoire).map((x) => x.id), ['b', 'a']);
  assert.equal(basculerFavori(p, 'a', 300), false);
  assert.ok(!estFavori(p, 'a'));
  assert.deepEqual(fusionnerFavoris({ a: 100, c: 5 }, p.favoris), { a: -300, b: 200, c: 5 });
  const base = { id: 'p', nom: 'L', avatar: 'x', lecons: {}, morceaux: {} };
  assert.deepEqual(fusionner('profil', { ...base, modif: 9, favoris: { a: 100 } }, { ...base, modif: 1, favoris: p.favoris }).favoris, { a: -300, b: 200 });
  assert.deepEqual(verifier('profil', 'p', JSON.stringify({ ...base, favoris: { a: 5, b: '<b>' } })).favoris, { a: 5 });
});

test('raccourcis : reprendre, découvrir, préféré, sans doublon', () => {
  const etoiles = { a: 1, c: 3 };
  const profil = { essais: { a: { n: 1, dernier: 5 }, c: { n: 1, dernier: 9 } }, favoris: { a: 1, d: 2 } };
  const options = { tous: repertoire, repertoire, etoilesDe: (x) => etoiles[x.id] ?? 0 };
  assert.deepEqual(noms(raccourcis(profil, options)), ['Reprendre a', 'À découvrir b', 'Préféré d']);
  assert.deepEqual(noms(raccourcis(profil, { ...options, niveau: 2 })), ['Reprendre a', 'À découvrir e', 'Préféré d']);
  assert.deepEqual(noms(raccourcis({}, { ...options, etoilesDe: () => 0 })), ['À découvrir a', 'À découvrir c', 'À découvrir d'], 'au début, une par famille');
  assert.deepEqual(raccourcis({}, { ...options, etoilesDe: () => 3 }), []);
});

test('le niveau proposé suit ce que le joueur réussit ; un petit reste aux faciles', () => {
  const liste = [1, 1, 1, 1, 1, 2, 2, 3].map((niveau, i) => m(`m${i}`, 'x', niveau));
  const reussi = (n) => (x) => (Number(x.id.slice(1)) < n ? 3 : 0);
  assert.equal(niveauPour(false, liste, reussi(4)), 1);
  assert.equal(niveauPour(false, liste, reussi(5)), 2);
  assert.equal(niveauPour(true, liste, reussi(8)), 1);
});

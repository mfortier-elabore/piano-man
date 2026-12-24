import test from 'node:test';
import assert from 'node:assert/strict';
import { REGIONS } from '../src/aventure.js';
import { carteMonde, carteRegion, chemin, colonnesPour, frontiere } from '../src/carte.js';

const region = (r, etat = {}) => ({ ...r, etat: { battus: 0, total: 6, seuil: 3, ouvert: false, libere: false, ...etat }, chef: { dessin: r.boss[0], nom: r.boss[1] } });

test('carte : deux voisins partagent exactement la même frontière, toujours la même', () => {
  assert.deepEqual(frontiere('a', 'f'), frontiere('f', 'a').reverse());
  assert.deepEqual(frontiere('a', 'f'), frontiere('a', 'f'));
  assert.ok(frontiere('a', 'f').length > 8, 'une ligne accidentée');
});

test('carte : chaque région du jeu a son territoire, et le héros est à sa place', () => {
  const html = carteMonde(REGIONS.map((r, i) => region(r, { libere: i === 0 })), 'ici', '<b>');
  for (const r of REGIONS) assert.ok(html.includes(`data-cle="${r.cle}"`), r.nom);
  assert.equal(html.match(/class="terre /g).length, REGIONS.length);
  assert.equal(html.match(/heros-carte/g).length, 1);
  assert.ok(!html.includes('<b><'), 'l’avatar est échappé');
  assert.ok(!/NaN|undefined/.test(html));
});

test('chemin de campagne : il serpente, reste dans le cadre et finit au boss', () => {
  const p = chemin(9, 4);
  assert.ok(p[0].x < p[3].x && p[4].x === p[3].x && p[7].x < p[4].x, 'la deuxième rangée repart d’où la première finit');
  assert.ok(p.every(({ x, y }) => x > 0 && x < 100 && y > 0 && y < 100));
  assert.deepEqual([colonnesPour(9, 7), colonnesPour(21, 7), colonnesPour(9, 2)], [5, 7, 2]);
  const etapes = Array.from({ length: 8 }, (_, i) => ({ id: `m${i}`, titre: 'Air', monstre: '👻', image: null, etoiles: i < 2 ? 2 : 0, gain: 12, connu: i < 2 }));
  const html = carteRegion('ici', etapes, 2, { dessin: '🫎', nom: 'Orignal', etat: 'cache', texte: '' }, '🦁', 7);
  assert.equal(html.match(/data-a="halte"/g).length, 8);
  assert.equal(html.match(/aria-current="step"/g).length, 1);
  assert.match(html, /data-a="boss" data-cle="ici" disabled/);
  assert.ok(!/NaN|undefined/.test(html));
});

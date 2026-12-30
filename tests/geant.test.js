import test from 'node:test';
import assert from 'node:assert/strict';
import { GEANTS, OR_GEANT, PART_MAX, etatGeant, frapper, fusionnerGeants, geantDe, geantsValides, vieDe } from '../src/geant.js';
import { fusionnerHeros, frapperGeant, geant, heros, ouvrirCoffres, recommencer } from '../src/aventure.js';
import { fusionner } from '../src/synchro.js';
import { lundi } from '../src/semaine.js';

const a = (...d) => new Date(...d).getTime();
const MARDI = a(2026, 11, 29, 12);
const S = lundi(MARDI);
const joueur = (id, h = {}) => ({ id, nom: id, avatar: '🦊', lecons: {}, morceaux: {}, heros: { actif: true, ...h } });
const copie = (x) => JSON.parse(JSON.stringify(x));

test('un géant différent chaque semaine, le même pour tous, même au jour de l’An', () => {
  const vus = Array.from({ length: GEANTS.length }, (_, i) => geantDe(lundi(a(2026, 11, 29 + 7 * i, 12))).nom);
  assert.equal(new Set(vus).size, GEANTS.length);
});

test('chaque étoile est un coup ; le même combat ne compte que s’il fait mieux', () => {
  const lea = joueur('lea'); const max = joueur('max');
  const tous = [lea, max];
  assert.equal(geant(lea, tous, MARDI).vie, vieDe(2));
  assert.equal(frapperGeant(lea, tous, 'clair', 1.8, MARDI), 1);
  assert.equal(frapperGeant(lea, tous, 'clair', 1, MARDI), 0);
  assert.equal(frapperGeant(lea, tous, 'clair', 3, MARDI), 2);
  assert.equal(frapperGeant(max, tous, 'clair', 2, MARDI), 2);
  assert.equal(frapperGeant(max, tous, 'raté', 0, MARDI), 0);
  assert.equal(geant(lea, tous, MARDI).coups, 5);
  assert.deepEqual(geant(max, tous, MARDI).parts, [{ id: 'lea', part: 3 }, { id: 'max', part: 2 }]);
});

test('sans aventure, on ne frappe pas et on ne compte pas dans la vie du géant', () => {
  const lea = joueur('lea'); const bob = { ...joueur('bob'), heros: undefined };
  assert.equal(frapperGeant(bob, [lea, bob], 'clair', 3, MARDI), 0);
  assert.equal(bob.heros, undefined);
  assert.equal(geant(lea, [lea, bob], MARDI).vie, vieDe(1));
});

test('un nouveau héros au milieu de la semaine ne guérit pas le géant', () => {
  const lea = joueur('lea'); const max = joueur('max');
  frapperGeant(lea, [lea], 'clair', 3, MARDI);
  assert.equal(geant(max, [lea, max], MARDI).vie, vieDe(1));
});

test('une seule personne ne bat pas le géant d’une grande famille', () => {
  const tous = ['a', 'b', 'c', 'd'].map((id) => joueur(id));
  for (let i = 0; i < 40; i++) frapperGeant(tous[0], tous, `air${i}`, 3, MARDI);
  assert.equal(geant(tous[0], tous, MARDI).coups, PART_MAX);
  assert.equal(geant(tous[0], tous, MARDI).tombe, false);
});

test('il tombe : chacun de ceux qui ont aidé ouvre un seul coffre, même le lundi suivant', () => {
  const lea = joueur('lea'); const max = joueur('max'); const zoe = joueur('zoe', { gagne: 10 });
  const tous = [lea, max, zoe];
  for (let i = 0; i < 9; i++) { frapperGeant(lea, tous, `air${i}`, 3, MARDI); if (i < 5) frapperGeant(max, tous, `air${i}`, 3, MARDI); }
  assert.equal(geant(lea, tous, MARDI).tombe, true);
  assert.equal(ouvrirCoffres(lea, tous, MARDI)[0].or, OR_GEANT);
  assert.deepEqual(ouvrirCoffres(lea, tous, MARDI), []);
  assert.deepEqual(ouvrirCoffres(zoe, tous, MARDI), []);
  assert.equal(heros(zoe).gagne, 10);
  const LUNDI = a(2027, 0, 4, 8);
  assert.equal(geant(max, tous, LUNDI).coups, 0);
  assert.equal(ouvrirCoffres(max, tous, LUNDI).length, 1);
  assert.equal(heros(max).gagne, OR_GEANT);
  assert.deepEqual(ouvrirCoffres(max, tous, a(2027, 0, 12)), []);
  // Zoé joue après la chute : elle a droit à sa part la même semaine, sans frapper un géant à terre.
  assert.equal(frapperGeant(zoe, tous, 'clair', 3, MARDI), 0);
  assert.equal(ouvrirCoffres(zoe, tous, MARDI).length, 1);
});

test('un géant qui survit s’en va sans rien retirer ni payer', () => {
  const lea = joueur('lea', { gagne: 25 });
  frapperGeant(lea, [lea], 'clair', 3, MARDI);
  assert.deepEqual(ouvrirCoffres(lea, [lea], a(2027, 0, 5)), []);
  assert.equal(heros(lea).gagne, 25);
});

test('deux appareils hors ligne, puis réunis : tous les coups comptent, un seul coffre, même ordre ou l’inverse', () => {
  // Chaque appareil a toute la famille ; Léa joue sur les deux, Max sur le deuxième.
  const depart = [joueur('lea'), joueur('max')];
  const [A, B] = [copie(depart), copie(depart)];
  for (let i = 0; i < 5; i++) frapperGeant(A[0], A, `air${i}`, 3, MARDI);
  for (let i = 3; i < 7; i++) frapperGeant(B[0], B, `air${i}`, 2, MARDI + 1);
  for (let i = 0; i < 2; i++) frapperGeant(B[1], B, `air${i}`, 3, MARDI + 2);
  const reunir = (x, y) => x.map((p, i) => fusionner('profil', p, y[i]));
  const [un, deux] = [reunir(A, B), reunir(B, A)];
  assert.deepEqual(un.map((p) => heros(p).geants), deux.map((p) => heros(p).geants));
  assert.deepEqual(geant(un[0], un, MARDI).parts.map((p) => p.part), [15 + 4, 6]);
  assert.equal(geant(un[0], un, MARDI).tombe, true);
  // Les deux appareils ouvrent chacun le coffre de Léa avant de se revoir.
  ouvrirCoffres(un[0], un, MARDI + 3); ouvrirCoffres(deux[0], deux, MARDI + 4);
  const fin = reunir(un, deux);
  assert.equal(heros(fin[0]).gagne, OR_GEANT);
  assert.deepEqual(ouvrirCoffres(fin[0], fin, MARDI + 5), []);
});

test('fusion : ordre sans importance, et un coffre ouvert prouve que le géant est tombé', () => {
  const x = { [S]: { v: 24, e: { a: 1, b: 3 }, coffre: 1 } }; const y = { [S]: { v: 36, e: { a: 2 } }, 20261221: { v: 24, e: { c: 1 } } };
  assert.deepEqual(fusionnerGeants(x, y), fusionnerGeants(y, x));
  assert.deepEqual(fusionnerGeants(x, y)[S], { v: 24, e: { a: 2, b: 3 }, coffre: 1 });
  assert.equal(etatGeant([{ id: 'p', geants: x }], S, 5).tombe, true);
  assert.deepEqual(fusionnerHeros({ heros: { actif: true, geants: x } }, { heros: { actif: true, geants: y } }).heros.geants, fusionnerGeants(x, y));
});

test('données abîmées ou vieilles semaines : écartées', () => {
  assert.deepEqual(geantsValides('x'), {});
  assert.deepEqual(geantsValides({ [S]: { v: -3, e: {} }, truc: { v: 24, e: {} } }), {});
  assert.deepEqual(geantsValides({ [S]: { v: 24, e: { a: 9, b: '<b>', c: 2, '<i>': 1 } } }), { [S]: { v: 24, e: { c: 2 } } });
  assert.deepEqual(Object.keys(geantsValides({ 20261214: { v: 24, e: {} }, 20261221: { v: 24, e: {} }, [S]: { v: 24, e: {} } })), ['20261221', String(S)]);
  assert.equal(frapper({}, S, 24, 'a', 3).coup, 3);
});

test('nouveau départ : ses coups repartent à zéro', () => {
  const lea = joueur('lea');
  frapperGeant(lea, [lea], 'clair', 3, MARDI);
  recommencer(lea, MARDI + 1);
  assert.equal(geant(lea, [lea], MARDI).coups, 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { canonique, doublons, empreinte, fusionner, lireCode, ecrireCode, verifier } from '../src/synchro.js';

const profil = (p) => ({ id: 'a', nom: 'Léa', avatar: '🦊', lecons: {}, morceaux: {}, ...p });

test('fusion de joueurs : les étoiles ne se perdent jamais, les réglages récents gagnent, l’ordre ne compte pas', () => {
  const ici = profil({ notes: 'lettres', modif: 20, lecons: { l01: 3, l02: 1 } });
  const ailleurs = profil({ notes: 'solfege', modif: 10, lecons: { l02: 2 }, morceaux: { joie: 1 } });
  const a = fusionner('profil', ici, ailleurs);
  assert.deepEqual([a.notes, a.lecons, a.morceaux], ['lettres', { l01: 3, l02: 2 }, { joie: 1 }]);
  assert.equal(canonique(a), canonique(fusionner('profil', ailleurs, ici)));
  assert.equal(fusionner('profil', undefined, ailleurs), ailleurs);
  assert.equal(fusionner('seance', { date: 5 }, { date: 3 }).date, 5);
});

test('contenu canonique : même empreinte quel que soit l’ordre des champs', () => {
  assert.equal(canonique({ b: 1, a: [null, { d: 1, c: undefined }] }), '{"a":[null,{"d":1}],"b":1}');
  assert.equal(empreinte(canonique({ b: 1, a: 2 })), empreinte(canonique({ a: 2, b: 1 })));
  assert.notEqual(empreinte('a'), empreinte('b'));
  const v = { x: 1.1, y: [null, 'é'], z: false };
  assert.deepEqual(JSON.parse(canonique(v)), v);
});

test('contenu reçu : ce qui est étrange est refusé ou corrigé', () => {
  assert.equal(verifier('profil', 'a', 'pas du json'), null);
  assert.equal(verifier('profil', 'b', JSON.stringify(profil())), null);
  assert.equal(verifier('morceau', 'a', '{"id":"a"}'), null);
  assert.deepEqual(verifier('profil', 'a', JSON.stringify(profil({ lecons: { l01: 9, l02: 'x' } }))).lecons, { l01: 3 });
});

test('homonymes et code familial', () => {
  const l = doublons([profil({ id: 'z' }), profil({ id: 'b', nom: 'Tom' }), profil({ id: 'c', nom: ' léa' })]);
  assert.deepEqual(l.map((p) => p.map((x) => x.id)), [['c', 'z']]);
  assert.equal(lireCode('abcd-efgh 2345'), 'ABCDEFGH2345');
  assert.equal(ecrireCode('ABCDEFGH23'), 'ABCD-EFGH-23');
});

test('corbeille : le dernier geste gagne entre deux appareils, dans les deux sens', () => {
  const m = { id: 'm', date: 10 };
  const jete = { ...m, jete: 20, jetePar: 'Ana' };
  const repris = { ...m, recupere: 30 };
  for (const [a, b, gagnant] of [[m, jete, jete], [jete, repris, repris], [{ ...m, date: 25 }, jete, { ...m, date: 25 }]]) {
    assert.deepEqual(fusionner('morceau', a, b), gagnant);
    assert.deepEqual(fusionner('morceau', b, a), gagnant);
  }
});

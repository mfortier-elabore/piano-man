import test from 'node:test';
import assert from 'node:assert/strict';
import { GRILLES } from '../src/grilles.js';
import { TEXTES, comparer, inventerImpro, juger } from '../src/juge-impro.js';

const grille = GRILLES.find((g) => g.id === 'quatre'); // C | G | Am | F
const o = { grille, mesures: 4 };
const suite = (texte, decalage = 0) => texte.trim().split(/\s+/).map((x) => { const [t, midi] = x.split(':').map(Number); return { t: t + decalage, midi, duree: null }; });
/** Suite de nombres au hasard, toujours la même. */
const de = (graine) => () => { graine = (graine * 1664525 + 1013904223) % 4294967296; return graine / 4294967296; };

// Un motif de quatre notes, repris sur chaque accord, et une note tenue pour finir.
const CHANT = '0:64 1:67 1.5:65 2:64  4:62 5:67 5.5:65 6:62  8:64 9:69 9.5:67 10:64  12:65 13:69 13.5:67 14:65';
const chant = juger(suite(CHANT), o);

test('un motif repris sur les accords obtient une bonne note', () => {
  assert.ok(chant.note >= 75, `${chant.note}`);
  assert.ok(chant.criteres.idee > 0.7);
  assert.ok(TEXTES.force[chant.force] && TEXTES.conseil[chant.conseil]);
});

test('« rédorédo » martelé, à toutes les vitesses, perd contre une impro simple', () => {
  const simple = juger(suite('0:64 1:62 2:60  4:62 5:64 6:67  8:69 9:67 10:64  12:65 13:67 14:65'), o);
  for (const pas of [0.2, 0.25, 0.33, 0.5]) {
    const spam = juger(Array.from({ length: Math.floor(16 / pas) }, (_, i) => ({ t: i * pas, midi: i % 2 ? 60 : 62 })), o);
    assert.ok(spam.note < 45, `${pas} : ${spam.note}`);
    assert.equal(comparer(simple, spam).gagnant, 0);
  }
});

test('le hasard perd presque toujours', () => {
  const h = de(5);
  let perdus = 0;
  for (let i = 0; i < 200; i++) {
    const notes = Array.from({ length: 20 }, () => ({ t: h() * 16, midi: 55 + Math.floor(h() * 25) }));
    if (comparer(chant, juger(notes, o)).gagnant === 0) perdus += 1;
  }
  assert.ok(perdus >= 196, `${perdus}`);
});

test('des doubles croches au hasard ne passent pas pour un motif, même sur un blues swing', () => {
  const h = de(3);
  const blanches = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79];
  const blues = GRILLES.find((g) => g.id === 'blues');
  for (const mesures of [2, 4]) {
    const points = Array.from({ length: 100 }, () => juger(Array.from({ length: mesures * 16 }, (_, i) => ({ t: i / 4 + h() * 0.04, midi: blanches[Math.floor(h() * 12)] })), { grille: blues, mesures }).note);
    const mediane = points.sort((a, b) => a - b)[50];
    assert.ok(mediane <= 52, `${mesures} mesures : ${mediane}`);
  }
});

test('jouer vite ou répéter un motif exprès n’est pas puni', () => {
  const vite = [0, 1].flatMap((k) => suite(CHANT).map((n) => ({ ...n, t: n.t / 2 + k * 8 })));
  assert.ok(juger(vite, { ...o, liste: [{ debut: 0, fin: 16, accord: grille.cases[0][0] }] }).note >= 60);
  const repete = [0, 4, 8, 12].flatMap((d) => suite('0:64 1:67 1.5:65 2:64', d));
  assert.ok(juger(repete, o).note >= 55);
});

test('un retard constant ne change presque rien', () => {
  assert.ok(Math.abs(juger(suite(CHANT, 0.08), o).note - chant.note) <= 3);
});

test('des notes étrangères à l’accord coûtent cher', () => {
  const faux = juger(suite(CHANT).map((n) => ({ ...n, midi: n.midi + 1 })), o);
  assert.ok(faux.note < chant.note - 25);
  const { gagnant, raison } = comparer(chant, faux);
  assert.deepEqual([gagnant, raison], [0, 'accords']);
});

test('la même impro rejouée au tour suivant rapporte moins', () => {
  const copie = juger(suite(CHANT), { ...o, memoire: [chant.trace] });
  assert.ok(copie.note <= chant.note * 0.6);
  assert.equal(copie.conseil, 'copie');
});

test('presque rien joué : pas d’erreur, une note très basse', () => {
  assert.equal(juger([], o).note, 0);
  assert.ok(juger(suite('0:60 1:62'), o).note <= 10);
  assert.equal(comparer(chant, chant).gagnant, null);
});

test('l’adversaire joue au niveau demandé, sur toutes les grilles', () => {
  const h = de(9);
  for (const g of GRILLES.filter((x) => !x.sections)) {
    for (const cible of [35, 60, 80]) {
      const { notes, jugement } = inventerImpro({ grille: g, mesures: 2 }, { cible, hasard: h });
      assert.ok(Math.abs(jugement.note - cible) <= 12, `${g.id} ${cible} : ${jugement.note}`);
      assert.ok(notes.every((n) => n.t >= 0 && n.t < 2 * g.temps + 0.3 && n.duree > 0));
    }
  }
});

test('assez rapide pour juger à chaque note', () => {
  const notes = Array.from({ length: 60 }, (_, i) => ({ t: i / 4, midi: 60 + ((i * 5) % 17) }));
  juger(notes, o);
  // Le meilleur de cinquante essais : d'autres tests tournent en même temps et ralentissent la moyenne.
  const durees = Array.from({ length: 50 }, () => { const debut = performance.now(); juger(notes, o); return performance.now() - debut; });
  assert.ok(Math.min(...durees) < 5, `${Math.min(...durees)} ms`);
});

test('plaquer n’importe quelles notes ensemble ne coûte rien, même sans les frapper tout à fait en même temps', () => {
  const air = suite(CHANT);
  const seul = juger(air, o).note;
  for (const ajouts of [[-4], [-7], [-12], [-3, -7], [-1], [-1, -2, -6], [-12, -17, -24]]) {
    for (const ecart of [0, 0.03]) {
      const plaque = air.flatMap((n) => [...ajouts.map((d, i) => ({ ...n, t: n.t + ecart * i, midi: n.midi + d })), { ...n, t: n.t + ecart * ajouts.length }]);
      const { note } = juger(plaque, o);
      assert.ok(Math.abs(note - seul) <= 3, `${ajouts} ${ecart} : ${note} au lieu de ${seul}`);
    }
  }
});

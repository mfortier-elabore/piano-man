import test from 'node:test';
import assert from 'node:assert/strict';
import { GRILLES, segments } from '../src/grilles.js';
import { TEXTES, comparer, gammeDe, inventerImpro, juger, plaque } from '../src/juge-impro.js';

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
      assert.ok(note >= seul - 3, `${ajouts} ${ecart} : ${note} au lieu de ${seul}`);
    }
  }
});

test('de bonnes notes plaquées ensemble ont un nom et rapportent ; une poignée qui sonne mal, non', () => {
  const gamme = gammeDe(segments(grille), grille.sures);
  const doMajeur = [0, 4, 7];
  const nom = (...l) => plaque(l, doMajeur, gamme)?.nom ?? null;
  assert.equal(nom(60, 64), 'Tierce');
  assert.equal(nom(60, 67), 'Quinte');
  assert.equal(nom(60, 72), 'Octave');
  assert.equal(nom(60, 64, 67), 'Accord');
  assert.equal(nom(60), null);
  assert.equal(nom(60, 60), null);
  assert.equal(nom(60, 61), null, 'frottement');
  assert.equal(nom(60, 62, 64, 65, 67), null, 'poignée');
  assert.equal(nom(61, 65), null, 'hors de la gamme');
});

test('le bonus : plus haut avec des accords justes, nul au hasard, jamais au-dessus de 100, et il peut faire gagner', () => {
  const air = suite(CHANT).filter((_, i) => i % 3); // un air incomplet : il reste de la place au-dessus
  const segs = segments(grille);
  const seul = juger(air, o);
  assert.equal(seul.bonus, 0);
  const enAccord = air.flatMap((n) => {
    const s = segs.find((x) => n.t < x.fin - 1e-6) ?? segs.at(-1);
    const tons = s.accord.intervalles.map((i) => (s.accord.racine + i) % 12);
    if (!tons.includes(n.midi % 12)) return [n];
    const dessous = Array.from({ length: 11 }, (_, i) => n.midi - 1 - i).filter((m) => tons.includes(m % 12)).slice(0, 2);
    return [...dessous.map((midi) => ({ ...n, midi })), n];
  });
  const riche = juger(enAccord, o);
  assert.ok(riche.bonus >= 5 && riche.note > seul.note && riche.note <= 100, JSON.stringify([seul.note, riche.note, riche.bonus]));
  const grappe = juger(air.flatMap((n) => [{ ...n, midi: n.midi - 1 }, { ...n, midi: n.midi - 2 }, n]), o);
  assert.equal(grappe.bonus, 0);
  const meme = juger(Array.from({ length: 16 }, (_, i) => [60, 64, 67].map((midi) => ({ t: i / 2, midi, duree: null }))).flat(), o);
  assert.ok(meme.note < seul.note - 20, `marteler le même accord : ${meme.note}`);
  assert.ok(TEXTES.raisons?.plaque ?? JSON.stringify(TEXTES).includes('plaqu'));
});

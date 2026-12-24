import test from 'node:test';
import assert from 'node:assert/strict';
import { BERCEUSES, Dormeur, REPERES, Ruban, genreDeToucher, mesurer, regler, reperesDe, reprendreA } from '../src/toucher.js';
import { MORCEAUX } from '../src/lecons.js';
import { OR_RUBAN_MAX, fusionnerHeros, heros, orEndormi, orRuban } from '../src/aventure.js';

const notes = (...l) => l.map(([midi, debut, duree = 1, main = 'D'], i) => ({ i, midi, debut, duree, main }));

test('la même frappe se juge selon les repères du clavier', () => {
  const touchers = { Casio: regler([30, 34, 32, 90], [100, 96, 98, 101]), Mini: regler([70, 74, 72, 71], [120, 122, 125, 119]) };
  assert.equal(genreDeToucher(mesurer(75, reperesDe(touchers, 'Casio'))), 'moyen');
  assert.equal(genreDeToucher(mesurer(75, reperesDe(touchers, 'Mini'))), 'plume');
  assert.equal(reperesDe(touchers, 'Inconnu'), REPERES);
  assert.equal(reperesDe({ x: { doux: 90, fort: 90 } }, 'x'), REPERES);
  assert.equal(regler([80, 80, 80, 80], [80, 80, 80, 80]), null, 'clavier à force fixe');
});

test('le dormeur : doux il dort, marteler le réveille, il se rendort toujours', () => {
  const d = new Dormeur();
  for (let i = 0; i < 20; i++) d.entendre(0.1);
  assert.deepEqual([d.etat, d.etoiles], ['dort', 3]);
  d.entendre(1);
  assert.equal(d.etat, 'oeil');
  d.entendre(1); d.entendre(1);
  assert.deepEqual([d.etat, d.reveils], ['reveille', 1]);
  d.entendre(1);
  assert.equal(d.reveils, 1, 'un seul réveil tant qu’il est debout');
  for (let i = 0; i < 5; i++) d.entendre(0);
  assert.deepEqual([d.etat, d.etoiles], ['dort', 2]);
  const m = new Dormeur();
  for (let i = 0; i < 9; i++) m.entendre(1.2);
  assert.equal(m.etoiles, 1);
});

test('le ruban : tenir jusqu’à la suivante lie, lâcher avant coupe', () => {
  const [a, b, c, d] = notes([60, 0], [62, 1], [64, 2], [65, 3]);
  const r = new Ruban([a, b, c, d]);
  assert.equal(r.possibles, 3);
  r.jouer(a, 0);
  assert.deepEqual(r.brins, [{ de: 60, vers: 62 }]);
  assert.deepEqual(r.jouer(b, 500), { de: 60, vers: 62, quand: 500 });
  r.relacher(60, 540);
  r.relacher(62, 980);
  assert.ok(r.jouer(c, 1000), 'un trou de 20 ms ne s’entend pas');
  assert.equal(r.record, 2);
  r.relacher(64, 1200);
  assert.equal(r.jouer(d, 1500), null);
  assert.deepEqual([r.longueur, r.record, r.lies], [0, 2, 2]);
});

test('le ruban : note répétée et silence écrit sont neutres, touches collées refusées, mains séparées', () => {
  const l = notes([60, 0], [62, 1], [62, 2], [64, 4], [65, 5]);
  const r = new Ruban(l);
  assert.equal(r.possibles, 2);
  r.jouer(l[0], 0); r.jouer(l[1], 10); r.relacher(60, 20); r.relacher(62, 30);
  r.jouer(l[2], 1000); r.relacher(62, 1100); r.jouer(l[3], 3000);
  assert.equal(r.longueur, 1);
  assert.ok(r.jouer(l[4], 3100));
  assert.equal(r.longueur, 2);

  const c = notes([60, 0], [62, 1], [64, 2]);
  const colle = new Ruban(c);
  c.forEach((n, i) => colle.jouer(n, i * 500));
  assert.equal(colle.record, 1, 'la première touche est restée enfoncée');

  const deux = notes([72, 0], [48, 0, 4, 'G'], [74, 1], [76, 2]);
  const m = new Ruban(deux);
  m.jouer(deux[0], 0); m.jouer(deux[1], 5); m.jouer(deux[2], 500); m.relacher(72, 520);
  assert.ok(m.jouer(deux[3], 1000), 'la basse tenue ne gêne pas la mélodie');
});

test('le ruban : une longue note tenue sous une mélodie de la même main n’est pas collée', () => {
  const l = notes([60, 0, 3], [67, 0], [69, 1], [71, 2]);
  const r = new Ruban(l);
  r.jouer(l[0], 0); r.jouer(l[1], 0); r.jouer(l[2], 500); r.relacher(67, 520);
  assert.ok(r.jouer(l[3], 1000));
});

test('le ruban repart quand on change de place', () => {
  const l = notes([60, 0], [62, 1]);
  const r = new Ruban(l);
  r.jouer(l[0], 0); r.jouer(l[1], 10);
  reprendreA(r, 0);
  assert.equal(r.longueur, 0);
  r.jouer(l[0], 100);
  assert.ok(r.jouer(l[1], 110));
});

test('l’or du toucher : seulement les nouvelles étoiles et les nouveaux records, gardé en fusionnant', () => {
  const p = { heros: { actif: true, gagne: 0 } };
  assert.equal(orEndormi(p, 'endormi-a', 0, 3).or, 15);
  assert.equal(orEndormi(p, 'endormi-a', 3, 2).or, 0);
  assert.equal(orRuban(p, 'clair', 9).or, 2);
  assert.equal(orRuban(p, 'clair', 9).or, 0);
  assert.equal(orRuban(p, 'clair', 900).or, OR_RUBAN_MAX - 2);
  assert.equal(heros(p).gagne, 25);
  assert.equal(heros(fusionnerHeros(p, { heros: { actif: true, gagne: 3, rubans: { joie: 4 } } })).rubans.clair, 900);
  assert.equal(orRuban({}, 'clair', 20).or, 0, 'pas d’or hors de l’aventure');
});

test('les berceuses existent et se jouent à la main droite', () => {
  for (const id of BERCEUSES) assert.ok(MORCEAUX[id]?.notes.some((n) => n.main === 'D'), id);
});

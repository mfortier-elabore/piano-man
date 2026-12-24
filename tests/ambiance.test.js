import test from 'node:test';
import assert from 'node:assert/strict';
import { AMBIANCES, Ambiance, particule } from '../src/ambiance.js';
import { ELEMENTS } from '../src/aventure.js';

test('ambiance : chaque effet de la boutique a la sienne, sans effet il n’y en a pas', () => {
  assert.deepEqual([...AMBIANCES].sort(), Object.keys(ELEMENTS).sort());
  assert.equal(Ambiance.pour(null), null);
  assert.equal(Ambiance.pour('toString'), null);
});

test('ambiance : la neige tombe, les braises montent, rien ne clignote', () => {
  const pas = (g, i) => particule(g, i, 1000).y - particule(g, i, 900).y;
  assert.ok(Array.from({ length: 34 }, (_, i) => pas('glace', i)).filter((d) => d > 0).length >= 32);
  assert.ok(Array.from({ length: 34 }, (_, i) => pas('feu', i)).filter((d) => d < 0).length >= 32);
  for (const g of AMBIANCES) for (let i = 0; i < 34; i++) for (let t = 0; t < 30000; t += 50) {
    const [a, b] = [particule(g, i, t), particule(g, i, t + 50)];
    assert.ok(a.opacite >= 0 && a.opacite <= 1 && a.y >= 0 && a.y <= 1);
    assert.ok(Math.abs(a.opacite - b.opacite) < 0.12, `${g} change en douceur`);
  }
});

test('ambiance : un appareil lent est soulagé, pas un appareil fluide ni une pause', () => {
  const jouer = (a, ms, n, t0 = 0) => { for (let k = 0; k < n; k++) a.surveiller(t0 + k * ms); return a.nombre; };
  assert.equal(jouer(new Ambiance('glace'), 17, 500), 34);
  assert.equal(jouer(new Ambiance('glace'), 33, 500), 34);
  const lent = new Ambiance('glace');
  assert.equal(jouer(lent, 60, 47), 17);
  assert.equal(jouer(lent, 60, 100, 47 * 60), 0);
  const pause = new Ambiance('feu');
  jouer(pause, 17, 20);
  assert.equal(jouer(pause, 17, 100, 60000), 34);
});

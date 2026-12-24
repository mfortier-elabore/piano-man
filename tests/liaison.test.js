import test from 'node:test';
import assert from 'node:assert/strict';
import { ecrire, lire, proposition, Horloge, Partie } from '../src/liaison.js';

test('un message fait l’aller-retour', () => {
  for (const m of [['n', 60, 90, 1234.5], ['r', 60, 1300], ['c', 412.5, 7], ['h', 10], ['H', 10, 5000], ['o'], ['f', 900]]) {
    assert.deepEqual(lire(ecrire(m)), m);
  }
  const p = { id: 'clair', vitesse: 100, mode: 'coop', depart: 99999 };
  assert.deepEqual(lire(ecrire(['p', { ...p, autre: 'x' }])), ['p', p], 'les champs en trop tombent');
});

test('un message mal formé est refusé', () => {
  for (const t of ['', 'x', '{}', '[]', '["z"]', '["n",200,90,1]', '["n",60,0,1]', '["n",60,90]', '["n",60,90,"1"]', '["c",-1,0]',
    '["p",{"id":"../x","vitesse":100,"mode":"coop","depart":1}]', '["p",{"id":"a","vitesse":100,"mode":"triche","depart":1}]',
    '["constructor"]', `["o"${' '.repeat(700)}]`]) {
    assert.equal(lire(t), null, t.slice(0, 40));
  }
  assert.equal(lire(42), null);
  assert.equal(proposition(null), null);
});

test('l’invité retrouve l’heure de l’hôte, avec la mesure la plus courte', () => {
  const h = new Horloge(false);
  assert.equal(h.prete, false);
  h.mesurer(1000, 6100, 1200); // trajet de 200 ms : écart estimé 5000
  assert.equal(h.ecart, 5000);
  h.mesurer(2000, 7300, 2800); // plus long : ignoré
  assert.equal(h.ecart, 5000);
  h.mesurer(3000, 8020, 3040); // plus court : retenu
  assert.equal(h.ecart, 5000);
  assert.equal(h.trajet, 40);
  assert.equal(h.commune(100), 5100);
  assert.equal(h.locale(5100), 100);
  const hote = new Horloge(true);
  hote.mesurer(0, 999, 10);
  assert.equal(hote.commune(77), 77);
  assert.equal(hote.prete, true);
});

test('en coop il faut les efforts des deux, en bataille le meilleur gagne', () => {
  const coop = new Partie('coop', 100);
  coop.marquer('moi', 120);
  coop.marquer('moi', 80); // un pointage en retard ne fait pas reculer
  assert.equal(coop.moi, 120);
  assert.equal(coop.vieMonstre, 0.4);
  assert.equal(coop.issue, 'sauve');
  coop.finir('lui', 90);
  assert.equal(coop.terminee, false);
  coop.finir('moi', 125);
  assert.equal(coop.terminee, true);
  assert.equal(coop.issue, 'ensemble');
  const b = new Partie('bataille', 100);
  assert.equal(b.issue, 'egal');
  b.marquer('lui', 10);
  assert.equal(b.issue, 'lui');
  b.marquer('moi', 11);
  assert.equal(b.issue, 'moi');
});

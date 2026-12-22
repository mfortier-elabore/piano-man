import test from 'node:test';
import assert from 'node:assert/strict';
import { assembler, lireMidi, proposerRoles } from '../src/fichier-midi.js';
import { disposer } from '../src/disposition.js';
import { MORCEAUX } from '../src/lecons.js';
import { ecrireMidi } from './ecrire-midi.js';

const piste = (nom, canal, main, m) => ({ nom, canal, notes: m.notes.filter((n) => n.main === main) });

test('aller-retour : un morceau écrit en MIDI revient identique', () => {
  const m = MORCEAUX.menuet;
  const lu = lireMidi(ecrireMidi([piste('Droite', 0, 'D', m), piste('Gauche', 1, 'G', m)], { bpm: 104, num: 3 }));
  assert.deepEqual(proposerRoles(lu.pistes), ['D', 'G']);
  const r = assembler(lu, ['D', 'G'], 'Menuet');
  const cle = (x) => x.notes.map((n) => `${n.main}${n.midi}@${n.debut.toFixed(3)}+${n.duree.toFixed(3)}`).sort();
  assert.deepEqual(cle(r), cle(m));
  assert.equal(Math.round(r.tempos[0].bpm), 104);
  assert.equal(r.mesures.length, 16);
  disposer(r);
});

test('piste unique partagée au do du milieu, percussions ignorées', () => {
  const lu = lireMidi(ecrireMidi([
    { nom: 'Piano', canal: 0, notes: [{ midi: 48, debut: 0, duree: 1 }, { midi: 72, debut: 0, duree: 1 }] },
    { nom: 'Batterie', canal: 9, notes: [{ midi: 36, debut: 0, duree: 1 }] },
  ]));
  assert.deepEqual(proposerRoles(lu.pistes), ['DG', 'X']);
  const r = assembler(lu, ['DG', 'X'], 'x');
  assert.deepEqual(r.notes.map((n) => [n.midi, n.main]), [[48, 'G'], [72, 'D']]);
});

test('les mesures vides du début sont retirées', () => {
  const lu = lireMidi(ecrireMidi([{ nom: 'P', canal: 0, notes: [{ midi: 60, debut: 9, duree: 1 }] }]));
  const r = assembler(lu, ['D'], 'x');
  assert.equal(r.notes[0].debut, 1);
  assert.equal(r.mesures[0].numero, 1);
});

test('fichiers invalides : message clair, jamais de plantage silencieux', () => {
  assert.throws(() => lireMidi(new Uint8Array([1, 2, 3, 4]).buffer), /pas un fichier MIDI/);
  const bon = ecrireMidi([{ nom: 'P', canal: 0, notes: [{ midi: 60, debut: 0, duree: 1 }] }]);
  assert.throws(() => lireMidi(bon.slice(0, 60)));
  assert.throws(() => assembler(lireMidi(bon), ['X'], 'x'), /au moins une piste/);
});

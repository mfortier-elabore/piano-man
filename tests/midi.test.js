import assert from 'node:assert/strict';
import test from 'node:test';
import { PianoMidi, decrireClavier, placerFenetre } from '../src/midi.js';

function monter(noms, sorties = noms) {
  const p = new PianoMidi();
  const port = (type) => (name, i) => [`${type}${i}`, { id: `${type}${i}`, name, state: 'connected', send() {} }];
  p.acces = { inputs: new Map(noms.map(port('e'))), outputs: new Map(sorties.map(port('s'))) };
  p.brancher();
  p.recues = [];
  p.addEventListener('note', ({ detail: d }) => p.recues.push([d.on, d.midi, d.muet]));
  p.frapper = (m, i = 0, canal = 1) => { p.recevoir({ data: [0x8f + canal, m, 80] }, p.entrees[i]); p.recevoir({ data: [0x7f + canal, m, 0] }, p.entrees[i]); };
  return p;
}

test('claviers reconnus d’après leur nom', () => {
  assert.deepEqual(decrireClavier('CASIO USB-MIDI'), { muet: false, touches: null });
  assert.deepEqual(decrireClavier('Keystation Mini 32'), { muet: true, touches: 32 });
  assert.deepEqual(decrireClavier('Keystation Mini 32 MK3'), { muet: true, touches: 32 });
  assert.deepEqual(decrireClavier('Keystation 88'), { muet: true, touches: null });
});

test('sortie : jamais un clavier sans son ni la synthèse de Windows', () => {
  assert.ok(!monter(['Keystation Mini 32']).sortie);
  assert.equal(monter(['CASIO USB-MIDI'], ['Microsoft GS Wavetable Synth', 'CASIO USB-MIDI']).sortie.name, 'CASIO USB-MIDI');
  const deux = monter(['Keystation Mini 32', 'CASIO USB-MIDI']);
  assert.ok(!deux.sortie, 'tout sort de l’application');
  assert.deepEqual(deux.claviers.map((c) => c.son), [true, false]);
  assert.equal(deux.petit, null);
});

test('clavier sans son sur le canal de l’accompagnement : entendu quand même', () => {
  const p = monter(['Keystation Mini 32']);
  p.frapper(60, 0, 11);
  assert.deepEqual(p.recues, [[true, 60, true], [false, 60, true]]);
});

test('petit clavier : placé sur l’air, suit les boutons d’octave, relâche la même note', () => {
  const p = monter(['Keystation Mini 32']);
  p.gauches['Keystation Mini 32'] = 48;
  assert.deepEqual(p.viser([60, 67]), { bas: 48, haut: 79, complet: true });
  p.viser([72, 90]);
  p.frapper(48);
  assert.deepEqual(p.recues.map((r) => r[1]), [60, 60]);
  p.viser([24, 40]);
  p.recues.length = 0;
  p.frapper(48);
  p.frapper(36); // bouton d'octave vers le bas : hors de la place connue
  assert.deepEqual(p.recues.map((r) => r[1]), [24, 24, 24, 24]);
});

test('fenêtre : le plus de notes possible, en octaves entières', () => {
  assert.equal(placerFenetre([36, 84], 32).complet, false);
  const z = placerFenetre([36, 60, 62, 64, 84], 32);
  assert.ok([60, 62, 64].every((m) => m >= z.bas && m <= z.haut));
  assert.equal(z.bas % 12, 0);
});

test('son activé à la main : aucune sortie, même si elle porte un autre nom ; désactivé, le piano reprend', () => {
  const p = monter(['CASIO USB-MIDI 1'], ['CASIO USB-MIDI 2']);
  const envois = [];
  p.sortie.send = (d) => envois.push([...d]);
  p.jouer(true, 60);
  p.choisirSon('CASIO USB-MIDI 1', true);
  assert.ok(!p.sortie);
  assert.ok(envois.some(([s, c]) => (s & 0xf0) === 0xb0 && c === 123), 'la note en cours est coupée');
  p.choisirSon('CASIO USB-MIDI 1', false);
  assert.equal(p.sortie.name, 'CASIO USB-MIDI 2');
});

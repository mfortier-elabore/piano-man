import assert from 'node:assert/strict';
import test from 'node:test';
import { DUREE, accompagnement, melodie } from '../chant/phrase.js';
import { ecart, entendue, estimer, expliquer, noter, noterLibre } from '../chant/voix.js';

const F = 48000;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Voix imitée : harmoniques, vibrato et souffle. notes : [{ debut, duree, midi }] en ms. */
function chanter(notes, duree, { force = 0.2, souffle = 0.004 } = {}) {
  const son = new Float32Array(Math.ceil((duree / 1000) * F));
  let graine = 1;
  for (let i = 0; i < son.length; i++) { graine = (graine * 16807) % 2147483647; son[i] = (graine / 2147483647 - 0.5) * 2 * souffle; }
  for (const n of notes) {
    let phase = 0;
    const de = Math.floor(((n.debut + 70) / 1000) * F); // la consonne
    const a = Math.floor(((n.debut + n.duree - 30) / 1000) * F);
    for (let i = de; i < a && i < son.length; i++) {
      phase += (2 * Math.PI * hz(n.midi + 0.25 * Math.sin((2 * Math.PI * 5.5 * i) / F))) / F;
      const bord = Math.min(1, (i - de) / 1500, (a - i) / 1500);
      for (let k = 1; k <= 8; k++) son[i] += (force * bord * Math.sin(k * phase)) / (k === 2 ? 1.2 : k);
    }
  }
  return son;
}
function jouer(accords, duree, force) {
  const son = new Float32Array(Math.ceil((duree / 1000) * F));
  for (const a of accords) for (const m of a.notes) {
    const de = Math.floor((a.debut / 1000) * F);
    for (let i = de; i < de + (a.duree / 1000) * F && i < son.length; i++) {
      const t = (i - de) / F;
      for (let k = 1; k <= 5; k++) son[i] += (force * Math.exp(-t * 1.5 * k ** 0.5) * Math.sin(2 * Math.PI * hz(m) * k * t)) / k ** 1.3;
    }
  }
  return son;
}
const meler = (a, b) => a.map((v, i) => v + b[i]);
function trames(son) {
  const r = [];
  for (let i = 0; i + 2048 <= son.length; i += 800) r.push({ t: ((i + 2048) / F) * 1000, ...estimer(son.subarray(i, i + 2048), F) });
  return r;
}

test('hauteur : juste à 15 centièmes près, de la voix grave à la voix d’enfant', () => {
  for (const f of [44100, 48000, 16000]) for (const midi of [43, 48, 55, 62, 69, 76, 81]) {
    const son = Float32Array.from({ length: 2048 }, (_, i) => [1, 2, 3, 4].reduce((s, k) => s + (0.1 * Math.sin((2 * Math.PI * hz(midi) * k * i) / f)) / k, 0));
    const r = estimer(son, f);
    assert.ok(r.midi !== null && Math.abs(r.midi - midi) < 0.15, `${midi} à ${f} Hz : ${r.midi}`);
    assert.ok(r.clarte > 0.9);
  }
});

test('hauteur : le silence et le bruit ne donnent pas de note', () => {
  assert.equal(estimer(new Float32Array(2048), F).midi, null);
  const bruit = trames(chanter([], 3000, { souffle: 0.2 }));
  assert.ok(bruit.filter((x) => entendue(x, -60)).length < bruit.length * 0.02);
});

test('écart : l’octave ne compte pas', () => {
  assert.equal(ecart(72, 60), 0);
  assert.equal(ecart(47, 60), -1);
});

test('phrase chantée : reconnue pour un homme, une femme et un enfant, à l’octave aussi', () => {
  for (const tonique of [45, 57, 65]) {
    const notes = melodie(tonique);
    const r = noter(trames(chanter(notes, DUREE + 500)), notes);
    assert.equal(r.nombre, notes.length, `tonique ${tonique}`);
    assert.ok(Math.abs(r.justesse) < 0.1);
  }
  const notes = melodie(60);
  assert.equal(noter(trames(chanter(melodie(48), DUREE + 500)), notes).nombre, notes.length);
});

test('phrase chantée : un air faux ou absent n’est pas récompensé', () => {
  const notes = melodie(60);
  const plat = notes.map((n) => ({ ...n, midi: 61 }));
  assert.ok(noter(trames(chanter(plat, DUREE + 500)), notes).nombre <= 2);
  assert.equal(noter(trames(chanter([], DUREE + 500)), notes).nombre, 0);
});

test('phrase chantée : un air juste chanté plus haut est reconnu comme tel, avec du retard', () => {
  const notes = melodie(60);
  const r = noterLibre(trames(chanter(notes.map((n) => ({ ...n, debut: n.debut + 200, midi: n.midi + 3 })), DUREE + 500)), notes);
  assert.ok(Math.abs(r.decalage - 3) <= 0.25, String(r.decalage));
  assert.ok(r.nombre >= 10);
  assert.ok(r.retard >= 100 && r.retard <= 300);
});

test('phrase chantée : un quart de ton d’écart avec la note de départ ne coûte rien', () => {
  const notes = melodie(48);
  const imprecis = [0.3, -0.2, 0.1, 0.3, -0.3, 0.2, -0.1, 0.3, 0.2, -0.3, 0.2];
  const r = noterLibre(trames(chanter(notes.map((n, i) => ({ ...n, midi: n.midi + 0.5 + imprecis[i] })), DUREE + 500)), notes);
  assert.equal(r.nombre, notes.length);
});

test('phrase chantée : une voix douce avec beaucoup de souffle reste suivie', () => {
  // Voix à -43 dB, souffle presque aussi fort : le premier détecteur ne reconnaissait plus rien.
  for (const tonique of [48, 60, 67]) {
    const notes = melodie(tonique);
    const son = trames(chanter(notes, DUREE + 500, { force: 0.0085, souffle: 0.0085 }));
    assert.ok(noterLibre(son, notes, { seuil: -65 }).nombre >= 10, `tonique ${tonique}`);
  }
});

test('explication : silence, fausse note et bonne note sont distingués', () => {
  const notes = melodie(60);
  const chantees = notes.filter((_, i) => i !== 4).map((n) => (n.syllabe === 'mi' ? { ...n, midi: n.midi - 2 } : n));
  const d = expliquer(trames(chanter(chantees, DUREE + 500, { souffle: 0.0002 })), notes, { seuil: -60 });
  assert.equal(d[4].raison, 'silence');
  assert.equal(d[8].raison, 'faux');
  assert.ok(Math.abs(d[8].ecart + 2) < 0.2);
  assert.equal(d[0].raison, null);
});

test('avec le piano : une voix plus forte reste suivie', () => {
  const notes = melodie(62);
  const son = meler(chanter(notes, DUREE + 500), jouer(accompagnement(62), DUREE + 500, 0.03));
  assert.ok(noter(trames(son), notes).nombre >= 9);
});

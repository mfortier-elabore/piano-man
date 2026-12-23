import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { construireMesures, epeler, midiDepuisNom, nomNote, notesAccord } from '../src/musique.js';
import { decouper, disposer } from '../src/disposition.js';
import { ecrire } from '../src/partition-texte.js';
import { LECONS, MORCEAUX } from '../src/lecons.js';

test('noms et hauteurs', () => {
  assert.equal(midiDepuisNom('C4'), 60);
  assert.equal(midiDepuisNom('Bb3'), 58);
  assert.equal(nomNote(66, 1), 'fa♯');
  assert.equal(nomNote(70, -1), 'si♭');
  assert.equal(nomNote(60, 0, 'deux'), 'do (C)');
  assert.throws(() => midiDepuisNom('H4'));
});

test('l’orthographe redonne toujours la même touche', () => {
  const demi = [0, 2, 4, 5, 7, 9, 11];
  for (let q = -7; q <= 7; q++) for (let m = 21; m <= 108; m++) {
    const e = epeler(m, q);
    assert.equal(demi[e.degre] + e.alter + (e.octave + 1) * 12, m, `${m} en ${q}`);
  }
});

test('accords serrés dans une octave', () => {
  assert.deepEqual(notesAccord('C'), [48, 52, 55]);
  assert.deepEqual(notesAccord('G7'), [53, 55, 59]);
  assert.deepEqual(notesAccord('Am'), [48, 52, 57]);
});

test('mesures avec levée et changement de chiffrage', () => {
  const m = construireMesures(8, [{ temps: 0, num: 3, den: 4 }, { temps: 4, num: 2, den: 4 }], 1);
  assert.deepEqual(m.map((x) => [x.numero, x.debut, x.duree]), [[0, 0, 1], [1, 1, 3], [2, 4, 2], [3, 6, 2]]);
});

test('une barre de mesure mal placée est refusée', () => {
  assert.throws(() => ecrire({ id: 'x', titre: 'x', D: 'C4 D4 E4 | F4:4' }), /barre de mesure/);
});

test('durées écrites', () => {
  assert.deepEqual(decouper(2.5), [2, 0.5]);
  assert.deepEqual(decouper(1 / 3), [0.25]);
});

test('une note qui dépasse la mesure est liée', () => {
  const d = disposer(ecrire({ id: 'x', titre: 'x', D: 'C4:3 D4:2 E4:3' }));
  const [, a, b] = d.portees.D;
  assert.deepEqual([a.temps, a.valeur, a.liee, b.temps, b.valeur, b.liee], [3, 1, true, 4, 1, false]);
});

test('les portées remplissent exactement chaque morceau', () => {
  for (const m of Object.values(MORCEAUX)) {
    for (const [main, elements] of Object.entries(disposer(m).portees)) {
      const total = elements.reduce((s, e) => s + (e.largeur ?? e.valeur), 0);
      assert.ok(Math.abs(total - m.longueur) < 1e-6, `${m.id} ${main} : ${total} / ${m.longueur}`);
    }
  }
});

test('le parcours est cohérent', () => {
  assert.equal(new Set(LECONS.map((l) => l.id)).size, LECONS.length);
  for (const l of LECONS) {
    assert.ok(l.etapes.some((e) => e.type === 'jouer' && e.mode !== 'ecoute'), l.id);
    for (const e of l.etapes) if (e.type === 'jouer') assert.ok(MORCEAUX[e.morceau], `${l.id} ${e.morceau}`);
  }
  for (const m of Object.values(MORCEAUX)) for (const n of m.notes) assert.ok(n.midi >= 21 && n.midi <= 108);
});

test('la version affichée est celle du mode hors ligne, qui contient tous les fichiers', async () => {
  const { VERSION } = await import('../src/version.js');
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.ok(sw.includes(`'piano-man-${VERSION}'`));
  for (const f of fs.readdirSync(new URL('../src/', import.meta.url))) assert.ok(sw.includes(`'${f.replace('.js', '')}'`), f);
});

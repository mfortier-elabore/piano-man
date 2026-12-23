import test from 'node:test';
import assert from 'node:assert/strict';
import { GRILLES } from '../src/grilles.js';
import { composerLecon, devinerArmure, etapesMaison, proposer } from '../src/lecon-maison.js';
import { Moteur } from '../src/moteur.js';
import { disposer } from '../src/disposition.js';

const piste = (notes) => ({ notes: notes.map(([debut, duree, midi]) => ({ debut, duree, midi, velocite: 70 })), muette: false, instrument: 0 });
const libre = (pistes, longueur = 8, temps = 4) => ({ grille: null, style: null, bpm: 90, temps, longueur, pistes: [...pistes, null, null, null, null].slice(0, 5) });
const lire = (m, main) => m.notes.filter((n) => n.main === main).map((n) => [n.debut, n.duree, n.midi]);

test('leçon maison : un air joué un peu de travers s’écrit en noires et en blanches', () => {
  const s = libre([piste([[0.06, 0.7, 60], [0.95, 0.8, 62], [2.08, 0.75, 64], [2.93, 0.6, 65], [4.05, 1.8, 67], [6.1, 1.5, 60]])]);
  const c = proposer(s.pistes);
  assert.deepEqual([c.roles[0], c.pas], ['DG', 1]);
  const m = composerLecon(s, { ...c, titre: 'Essai', icone: '⭐', auteur: 'Léa' });
  assert.deepEqual(lire(m, 'D'), [[0, 1, 60], [1, 1, 62], [2, 1, 64], [3, 1, 65], [4, 2, 67], [6, 2, 60]]);
  assert.equal(m.mesures.length, 2);
  assert.ok(m.maison && m.auteur === 'Léa');
  assert.equal(etapesMaison(m).length, 3);
  assert.ok(disposer(m).portees.D.every((e) => !e.silence));
});

test('leçon maison : croches reconnues, accord étalé regroupé, mains partagées', () => {
  const s = libre([piste([[0.02, 1.9, 48], [0.05, 0.4, 72], [0.1, 0.4, 76], [0.52, 0.4, 74], [1.03, 0.9, 76], [2.02, 1.8, 43], [2.05, 1.8, 74]])], 4);
  const c = proposer(s.pistes);
  assert.equal(c.pas, 0.5);
  const m = composerLecon(s, { ...c, titre: 'a' });
  assert.deepEqual(lire(m, 'G'), [[0, 2, 48], [2, 2, 43]]);
  assert.deepEqual(lire(m, 'D'), [[0, 0.5, 72], [0, 0.5, 76], [0.5, 0.5, 74], [1, 1, 76], [2, 2, 74]]);
  assert.equal(etapesMaison(m).length, 5);
});

test('leçon maison : deux pistes, une par main ; rôle ignoré ; rien pour l’élève', () => {
  const s = libre([piste([[0, 1, 72]]), piste([[0, 4, 48]])], 4);
  const c = proposer(s.pistes);
  assert.deepEqual(c.roles.slice(0, 2), ['D', 'G']);
  const m = composerLecon(s, { ...c, roles: ['D', 'X'], titre: 'a' });
  assert.equal(m.notes.length, 1);
  assert.throws(() => composerLecon(s, { ...c, roles: ['A', 'X'], titre: 'a' }));
});

test('leçon maison sur une grille : accords écrits, accompagnement joué par le piano, toutes les grilles', () => {
  for (const grille of GRILLES) {
    const s = { ...libre([piste([[0.5, 1, 72], [grille.longueur - 0.1, 0.1, 74]])], grille.longueur, grille.temps), grille, style: grille.styles[0] };
    const m = composerLecon(s, { ...proposer(s.pistes), titre: 'a' });
    assert.equal(m.longueur, grille.longueur, grille.id);
    assert.ok(m.symboles.length && m.notes.some((n) => n.main === 'A'), grille.id);
    assert.ok(m.notes.every((n) => n.debut >= 0 && n.debut < m.longueur && n.duree > 0), grille.id);
    disposer(m);
    assert.ok(composerLecon(s, { ...proposer(s.pistes), accompagnement: false, titre: 'a' }).notes.every((n) => n.main !== 'A'), grille.id);
  }
});

test('armure devinée', () => {
  const de = (...l) => devinerArmure(l.map((midi) => ({ midi })));
  assert.equal(de(60, 62, 64, 65), 0);
  assert.equal(de(67, 69, 71, 72, 74, 76, 78), 1);
  assert.equal(de(65, 67, 69, 70, 72), -1);
});

test('leçon maison : la pédale s’entend à l’écoute, jamais demandée à l’élève, notes inchangées', () => {
  const avec = piste([[4.06, 0.4, 60], [5.05, 0.4, 62]]);
  avec.pedale = [{ debut: 0, valeur: 0 }, { debut: 4.16, valeur: 127 }, { debut: 5.1, valeur: 0 }];
  const s = libre([avec]);
  const c = proposer(s.pistes);
  const m = composerLecon(s, { ...c, titre: 'a' });
  const sans = composerLecon(libre([{ ...avec, pedale: undefined }]), { ...c, titre: 'a' });
  assert.deepEqual(m.notes, sans.notes);
  assert.deepEqual(m.pedale.map((e) => [Math.round(e.temps * 100) / 100, e.valeur]), [[0.1, 127], [1.05, 0]]); // mesure vide du début retirée
  const jouer = (mode, jusqua) => {
    const recus = [];
    const moteur = new Moteur(m, { mode, pedaler: (v) => recus.push(v) });
    moteur.demarrer(0);
    for (let t = 0; t < jusqua; t += 16) moteur.avancer(t);
    moteur.pause();
    return recus;
  };
  assert.deepEqual(jouer('ecoute', 5000), [127, 0]);
  assert.deepEqual(jouer('ecoute', 1000), [127, 0], 'relâchée à la pause');
  assert.deepEqual(jouer('tempo', 6000), []);
});

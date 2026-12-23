import test from 'node:test';
import assert from 'node:assert/strict';
import { GRILLES, STYLES, accompagner, ciblesDe, ecrireSymbole, improviser, lireAccord, nomsAccord, partie, segments, voix } from '../src/grilles.js';
import { midiDepuisNom } from '../src/musique.js';
import { Seance } from '../src/seance.js';

const QUATRE = GRILLES.filter((g) => g.sections);
const pc = (nom) => (midiDepuisNom(`${nom}4`) + 12) % 12;

test('les dix grilles : chaque section a autant de mesures en simple, en enrichi et en notes à viser', () => {
  assert.equal(QUATRE.length, 10);
  for (const g of QUATRE) {
    g.sections.forEach((s, section) => {
      const [simple, riche] = [false, true].map((r) => partie(g, { section, riche: r }));
      const nom = `${g.id}, ${s.nom}`;
      assert.equal(simple.cases.length, riche.cases.length, nom);
      assert.equal(simple.cases.length, simple.cibles.length, nom);
      simple.cases.forEach((c, i) => assert.equal(c.length, simple.cibles[i].length, `${nom}, mesure ${i + 1}`));
    });
    assert.equal(partie(g).cases.length, g.ordre.reduce((n, i) => n + partie(g, { section: i }).cases.length, 0));
  }
});

test('transcription : les notes à viser de la feuille sont celles de l’accord enrichi écrit au-dessus', () => {
  const ecarts = [];
  for (const g of QUATRE) {
    g.sections.forEach((s, section) => {
      const riche = partie(g, { section, riche: true });
      riche.cases.forEach((accords, i) => {
        if (accords.length !== riche.cibles[i].length) return;
        accords.forEach((a, k) => {
          if (ciblesDe(a).map(pc).join() !== riche.cibles[i][k].map(pc).join()) ecarts.push(a.symbole);
        });
      });
    });
  }
  // « Dm5 » : la feuille vise fa et la, mais l'accord écrit n'a pas de tierce.
  assert.deepEqual([...new Set(ecarts)], ['Dm5']);
});

test('les deux parties jouées par l’application restent dans leur registre, sans touche doublée', () => {
  for (const g of QUATRE) {
    for (const riche of [false, true]) {
      for (const section of [null, ...g.sections.keys()]) {
        const p = partie(g, { section, riche });
        for (const dernier of [false, true]) {
          const haut = improviser(p, { dernier });
          assert.ok(haut.every((n) => n.midi >= 67 && n.midi <= 88 && n.duree > 0.2 && n.debut + n.duree <= p.longueur + 0.01), `${g.id} ${section}`);
          haut.forEach((n, i) => assert.ok(!i || haut[i - 1].debut + haut[i - 1].duree <= n.debut + 0.2, `${g.id} : une seule voix`));
          for (const style of g.styles) {
            const notes = accompagner(p, style, { dernier });
            assert.ok(STYLES[style] && notes.every((n) => n.midi >= 24 && n.midi <= (style === 'boite' ? 79 : 72)), `${g.id} ${style}`);
            const vues = new Map();
            for (const n of notes) {
              assert.ok((vues.get(n.midi) ?? -1) <= n.debut + 0.01, `${g.id} ${style} : ${n.midi} au temps ${n.debut}`);
              vues.set(n.midi, n.debut + n.duree);
            }
          }
        }
      }
    }
  }
});

test('la partie du haut se pose sur une note à viser au début de chaque mesure', () => {
  for (const g of QUATRE) {
    const p = partie(g);
    const notes = improviser(p);
    for (const s of segments(p).filter((x) => x.debut % p.temps === 0)) {
      const premiere = notes.find((n) => n.debut === s.debut);
      assert.ok(s.cibles.map(pc).includes(premiere.midi % 12), `${g.id}, mesure ${s.mesure + 1}`);
    }
  }
});

test('accords enrichis : la main droite garde la couleur, l’écriture reste lisible', () => {
  const contient = (symbole, noms) => assert.deepEqual(voix(lireAccord(symbole)).map((m) => m % 12).sort((a, b) => a - b), noms.map(pc).sort((a, b) => a - b), symbole);
  contient('G13', ['B', 'F', 'E']);
  contient('C7(b9)', ['E', 'Bb', 'Db']);
  contient('F6(9)', ['A', 'D', 'G']);
  const [tierce, , neuvieme] = voix(lireAccord('D7(#9)')).filter((m) => m % 12 !== 0).concat(voix(lireAccord('D7(#9)')).at(-1));
  assert.ok(neuvieme - tierce > 1, 'la neuvième au-dessus de la tierce');
  assert.equal(ecrireSymbole('Ebdim7'), 'E♭°7');
  assert.deepEqual(nomsAccord(lireAccord('Abdim7'), 'lettres'), ['A♭', 'C♭', 'D', 'F']);
});

test('séance : la place change ce que joue l’application, une piste fige la longueur', () => {
  const g = QUATRE.find((x) => x.id === 'sapin-gospel');
  const muet = { note() {}, instrument() {}, silence() {}, pedale() {}, battement() {} };
  const s = new Seance({ ...muet, grille: partie(g, { section: 1 }), role: 'bas' });
  assert.ok(s.boucle.every((n) => n.midi >= 67));
  s.changerRole('haut');
  assert.ok(s.boucle.some((n) => n.midi < 48));
  assert.ok(s.changerGrille(partie(g, { section: 2, riche: true })));
  s.pistes[0] = { notes: [], muette: false, instrument: 0 };
  const { longueur } = s;
  assert.ok(s.changerGrille(partie(g, { section: 2 })));
  assert.equal(s.changerGrille(partie(g)), false);
  assert.equal(s.longueur, longueur);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { CIBLES, OR_CIBLE, OR_COFFRE, choisirCibles, fusionnerSemaine, joursRestants, lundi, regionEnvahie, semaineValide } from '../src/semaine.js';
import { REGIONS, butin, cibles, cleChant, envahie, fusionnerHeros, heros, monstreDe, preparerSemaine, primeCible, recommencer } from '../src/aventure.js';
import { REPERTOIRE } from '../src/lecons.js';
import { CHANSONS } from '../src/chansons.js';

const a = (...d) => new Date(...d).getTime();
const MARDI = a(2026, 11, 29, 12);
const SUIVANTE = a(2027, 0, 4, 0, 5);
const joueur = (h = {}, reste = {}) => ({ id: 'p1', nom: 'Léa', avatar: '🦊', heros: { actif: true, ...h }, ...reste });

test('la semaine commence le lundi, même au jour de l’An et au changement d’heure', () => {
  assert.equal(lundi(MARDI), 20261228);
  assert.equal(lundi(a(2027, 0, 3, 23, 59)), 20261228);
  assert.equal(lundi(SUIVANTE), 20270104);
  assert.equal(lundi(a(2027, 2, 14, 23)), 20270308);
  assert.deepEqual([a(2026, 11, 28), MARDI, a(2027, 0, 3, 23)].map(joursRestants), [7, 6, 1]);
});

test('région envahie : six semaines de suite, six régions', () => {
  const cles = REGIONS.map((r) => r.cle);
  const vues = Array.from({ length: 6 }, (_, i) => regionEnvahie(lundi(a(2027, 0, 5 + 7 * i, 12)), cles));
  assert.equal(new Set(vues).size, 6);
});

test('cibles : cinq airs différents, à son niveau, et des airs connus quand il en a', () => {
  const niveau = (id) => REPERTOIRE.find((m) => m.id === id).niveau;
  const debut = choisirCibles(REPERTOIRE, () => false, { graine: 'x', region: 'noel' });
  assert.equal(new Set(debut).size, CIBLES);
  assert.ok(debut.every((id) => niveau(id) === 1), 'un débutant n’a que du facile');
  const faciles = new Set(REPERTOIRE.filter((m) => m.niveau === 1).slice(0, 8).map((m) => m.id));
  const l = choisirCibles(REPERTOIRE, (id) => faciles.has(id), { graine: 'x', region: 'noel' });
  assert.equal(l.filter((id) => faciles.has(id)).length, 2);
  assert.equal(l.filter((id) => niveau(id) === 2).length, 1, 'un seul défi un cran plus haut');
  for (const airs of [REPERTOIRE, CHANSONS]) for (const petit of [true, false]) assert.equal(new Set(choisirCibles(airs, () => true, { graine: 'y', region: 'ici', petit })).size, CIBLES);
  assert.ok(choisirCibles(REPERTOIRE, () => true, { graine: 'y', region: 'ici', petit: true }).every((id) => niveau(id) === 1));
});

test('la liste ne bouge pas pendant la semaine et change le lundi suivant', () => {
  const p = joueur();
  assert.equal(preparerSemaine(p, REPERTOIRE, MARDI), true);
  const [premiere] = cibles(p, MARDI).liste;
  butin(p, premiere.id, 3, true, MARDI, monstreDe(premiere.id, 1));
  const avant = cibles(p, MARDI);
  assert.equal(preparerSemaine(p, REPERTOIRE, MARDI + 86400000), false);
  assert.deepEqual(cibles(p, MARDI + 86400000), avant);
  assert.equal(cibles(p, SUIVANTE), null);
  assert.equal(preparerSemaine(p, REPERTOIRE, SUIVANTE), true);
  assert.equal(cibles(p, SUIVANTE).liste.some((x) => x.faite), false);
  assert.equal(preparerSemaine(p, REPERTOIRE, MARDI), false, 'une horloge en retard ne ramène pas la semaine passée');
  assert.equal(preparerSemaine(joueur({ actif: false }), REPERTOIRE, MARDI), false);
});

test('une cible paie une fois, même déjà réussie, au piano ou à la voix ; la cinquième ouvre le coffre', () => {
  const l = REPERTOIRE.filter((m) => m.niveau === 1).slice(0, 5).map((m) => m.id);
  const p = joueur({ pleins: Object.fromEntries(l.map((id) => [id, 3.6])), fois: Object.fromEntries(l.map((id) => [id, 9])), semaine: { s: lundi(MARDI), cibles: l, faites: [] } });
  const jouer = (id, plein = true, t = MARDI) => butin(p, id, 3, plein, t, { ...monstreDe(id, 1), dessin: 'x' });
  assert.equal(primeCible(p, l[0], true, monstreDe(l[0], 1), MARDI), OR_CIBLE[0]);
  const r = jouer(l[0]);
  assert.ok(r.missions.some((m) => m.nom === 'Cible de la semaine' && m.or === OR_CIBLE[0]));
  assert.equal(primeCible(p, l[0], true, monstreDe(l[0], 1), MARDI), 0);
  assert.equal(jouer(l[0]).missions.some((m) => m.nom === 'Cible de la semaine'), false);
  assert.equal(jouer(l[1], false).missions[0].or, OR_CIBLE[0] / 2, 'le combat doux paie la moitié');
  assert.ok(jouer(cleChant(l[2])).missions.some((m) => m.nom === 'Cible de la semaine'));
  jouer(l[3]);
  const fin = jouer(l[4]);
  assert.ok(fin.missions.some((m) => m.nom === 'Royaume défendu' && m.or === OR_COFFRE));
  assert.equal(cibles(p, MARDI).coffre, true);
  const q = joueur({ semaine: { s: lundi(MARDI), cibles: l, faites: [] } });
  assert.equal(butin(q, l[0], 3, true, SUIVANTE).missions.length, 0, 'une vieille cible ne paie plus');
  assert.equal(butin(q, l[0], 0, true, MARDI).missions.length, 0, 'il faut gagner');
});

test('deux appareils : une seule liste, rien n’est repayé, dans les deux sens', () => {
  const s = lundi(MARDI);
  const x = { s, cibles: ['a', 'b', 'c'], faites: ['a'] };
  const y = { s, cibles: ['d', 'b', 'e'], faites: [] };
  assert.deepEqual(fusionnerSemaine(x, y), { s, cibles: ['a', 'b', 'c'], faites: ['a'] });
  assert.deepEqual(fusionnerSemaine(x, y), fusionnerSemaine(y, x));
  assert.equal(fusionnerSemaine({ ...x, s: 20270104 }, y).s, 20270104);
  assert.deepEqual(fusionnerSemaine(undefined, y), y);
  const [p, q] = [joueur({ semaine: x }), joueur({ semaine: y })];
  assert.deepEqual(fusionnerHeros(p, q).heros.semaine, fusionnerHeros(q, p).heros.semaine);
  recommencer(p, MARDI);
  assert.equal(heros(p).semaine, undefined);
  assert.equal(fusionnerHeros(p, q).heros.semaine, undefined);
});

test('ce qui vient du réseau est vérifié', () => {
  for (const x of [null, 'x', {}, { s: 1, cibles: ['a'] }, { s: 20261228, cibles: [] }, { s: 20261228, cibles: ['<img>', 4] }]) assert.equal(semaineValide(x), null);
  assert.equal(semaineValide({ s: 20261228, cibles: Array.from({ length: 50 }, (_, i) => `m${i}`) }).cibles.length, CIBLES);
  assert.ok(REGIONS.some((r) => r.cle === envahie(MARDI)));
});

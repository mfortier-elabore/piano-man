import assert from 'node:assert/strict';
import test from 'node:test';
import { lieu, milieu, placer } from '../src/mains.js';
import { LECONS, MORCEAUX } from '../src/lecons.js';
import { GESTES, PAUSE_MS, rappel } from '../src/posture.js';

const touches = (p) => p.bouts.map((b) => b.midi);

test('une main qui ne se déplace pas garde une seule place', () => {
  for (const id of ['clair', 'joie', 'saints', 'fontaine', 'dagobert', 'coquelicot', 'tour-garde']) assert.equal(placer(MORCEAUX[id].notes, 'D').length, 1, id);
  assert.equal(placer(MORCEAUX.tabac.notes, 'G').length, 1);
});

test('Mon âne : la main va de ré à sol, une seule fois', () => {
  const p = placer(MORCEAUX.ane.notes, 'D');
  assert.deepEqual(p.map((x) => x.debut), [0, 16]);
  assert.deepEqual(p.map(touches), [[62, 64, 66, 67, 69], [67, 69, 71, 72, 74]]);
});

test('le pouce qui passe dessous emmène la main', () => {
  const p = placer(MORCEAUX['ex-pouce'].notes, 'D');
  assert.ok(p.length > 2);
  assert.equal(p[1].bouts[0].midi, 65);
});

test('sans doigté complet, pas de main', () => {
  assert.equal(placer(MORCEAUX.nuit.notes, 'D'), null);
  assert.equal(placer(MORCEAUX.clair.notes, 'G'), null);
});

test('chaque note est sous son doigt à toutes les places de tous les morceaux', () => {
  for (const m of Object.values(MORCEAUX)) for (const main of ['D', 'G']) {
    const places = placer(m.notes, main);
    if (!places) continue;
    for (const n of m.notes.filter((x) => x.main === main)) {
      const { bouts, part } = lieu(places, n.debut);
      assert.equal(part, 0, `${m.id} ${n.debut}`);
      assert.ok(Math.abs(bouts[n.doigt - 1].x - milieu(n.midi)) < 1e-6, `${m.id} ${n.debut}`);
    }
  }
});

test('la main annonce son déplacement, part après sa dernière note et arrive à temps', () => {
  const p = placer(MORCEAUX.ane.notes, 'D');
  assert.equal(lieu(p, 10).suivante, null);
  assert.ok(lieu(p, 13.5).suivante);
  assert.equal(lieu(p, 13.5).part, 0);
  const milieuDuTrajet = lieu(p, 15.7).part;
  assert.ok(milieuDuTrajet > 0 && milieuDuTrajet < 1);
  assert.equal(lieu(p, 16).part, 0);
});

test('les airs des leçons de position montrent toujours la main', () => {
  const lecons = LECONS.filter((l) => l.position);
  assert.equal(lecons.length, 8);
  for (const l of lecons) for (const e of l.etapes) {
    if (e.type === 'jouer') assert.ok(e.calme && (placer(MORCEAUX[e.morceau].notes, 'D') || placer(MORCEAUX[e.morceau].notes, 'G')), e.morceau);
    if (e.pose) { assert.equal(e.pose.touches.length, 5); if (e.touches) assert.ok(e.touches.every((t) => e.pose.touches.includes(t))); }
  }
});

test('un rappel de posture à la fois, puis une pause, puis un autre geste', () => {
  const a = rappel(undefined, 1000);
  assert.equal(a.geste, GESTES[0].geste);
  assert.equal(rappel(a.suivi, 1000 + PAUSE_MS - 1), null);
  assert.equal(rappel(a.suivi, 1000 + PAUSE_MS).geste, GESTES[1].geste);
  assert.ok(rappel(a.suivi, 0), 'horloge reculée');
  assert.equal(rappel({ quand: 0, n: GESTES.length }, 1e9).geste, GESTES[0].geste);
});

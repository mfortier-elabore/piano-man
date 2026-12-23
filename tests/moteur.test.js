import test from 'node:test';
import assert from 'node:assert/strict';
import { Moteur } from '../src/moteur.js';
import { ecrire } from '../src/partition-texte.js';
import { MORCEAUX } from '../src/lecons.js';

const airs = () => ecrire({ id: 't', titre: 'Test', tempo: 60, D: 'C4 D4 E4 F4 | G4:4', accords: 'C G' });

/** Fait tourner le moteur image par image ; jouer(moteur, t) est appelé à chaque image. */
function derouler(m, { duree = 60000, jouer = () => {}, pas = 16 } = {}) {
  m.demarrer(0);
  for (let t = 0; t <= duree && !m.termine; t += pas) { m.avancer(t); jouer(m, t); }
}
function monter(morceau, options) {
  const envois = [];
  const signaux = [];
  const m = new Moteur(morceau, {
    ...options, envoyer: (on, midi) => envois.push([on, midi]), signaler: (e) => signaux.push(e),
  });
  return { m, envois, signaux };
}

test('attente : le morceau s’arrête et l’accompagnement attend l’étudiant', () => {
  const { m, envois } = monter(airs(), { mode: 'attente' });
  derouler(m, { duree: 10000 });
  assert.equal(m.pos, 0);
  assert.equal(m.enAttente, true);
  assert.deepEqual(envois, []);
  m.noteJouee(60, 10016);
  assert.deepEqual(envois.filter(([on]) => on).map(([, n]) => n), [48, 52, 55]);
});

test('attente : une fausse note ne fait pas avancer et coûte la première réussite', () => {
  const { m, signaux } = monter(airs(), { mode: 'attente' });
  derouler(m, { duree: 2000 });
  assert.equal(m.noteJouee(61, 2016).type, 'fausse');
  assert.equal(m.pos, 0);
  let t = 2016;
  while (!m.termine && t < 60000) { t += 16; m.avancer(t); if (m.enAttente) m.noteJouee(m.attendues()[0].midi, t); }
  const fin = signaux.find((s) => s.type === 'fin');
  assert.equal(fin.precision, 0.8);
  assert.equal(fin.etoiles, 2);
});

test('attente : tout accord doit être complet, dans n’importe quel ordre', () => {
  const { m } = monter(ecrire({ id: 'a', titre: 'a', D: 'C4+E4+G4:4' }), { mode: 'attente' });
  derouler(m, { duree: 2000 });
  m.noteJouee(67, 2010); m.noteJouee(60, 2020);
  assert.equal(m.ig, 0);
  m.noteJouee(67, 2030); // rejouer une note déjà bonne n'est pas une faute
  m.noteJouee(64, 2040);
  assert.equal(m.ig, 1);
  assert.equal(m.fausses, 0);
});

test('attente : devancer légèrement est accepté, beaucoup trop tôt est ignoré sans faute', () => {
  const { m } = monter(ecrire({ id: 'a', titre: 'a', tempo: 60, D: 'C4:4 | D4:4' }), { mode: 'attente' });
  derouler(m, { duree: 1500 });
  m.noteJouee(60, 1510);
  assert.equal(m.noteJouee(62, 1600).type, 'tot');
  assert.equal(m.fausses, 0);
  for (let t = 1616; t < 5000; t += 16) m.avancer(t);
  assert.equal(m.noteJouee(62, 5000).type, 'jouee');
  assert.equal(m.pos, 4); // l'accompagnement rejoint l'étudiant
});

test('tempo : jeu parfait, trois étoiles ; aucune note, zéro', () => {
  const parfait = monter(airs(), { mode: 'tempo' });
  derouler(parfait.m, { jouer: (m, t) => { for (const n of m.eleve) if (n.etat === 'attendue' && m.pos >= n.debut) m.noteJouee(n.midi, t); } });
  const a = parfait.signaux.find((s) => s.type === 'fin');
  assert.equal(a.etoiles, 3);
  assert.equal(a.manquees, 0);
  const muet = monter(airs(), { mode: 'tempo' });
  derouler(muet.m);
  const b = muet.signaux.find((s) => s.type === 'fin');
  assert.equal(b.etoiles, 0);
  assert.equal(b.manquees, 5);
});

test('tempo : le décompte dure une mesure', () => {
  const { m, signaux } = monter(airs(), { mode: 'tempo' });
  derouler(m);
  assert.equal(signaux.filter((s) => s.type === 'pulsation' && s.decompte).length, 4);
});

test('écoute : chaque note allumée est éteinte, et la vitesse change la durée', () => {
  for (const id of Object.keys(MORCEAUX)) {
    const { m, envois } = monter(MORCEAUX[id], { mode: 'ecoute' });
    derouler(m, { duree: 200000 });
    assert.equal(m.termine, true, id);
    const tenues = new Set();
    for (const [on, n] of envois) if (on) tenues.add(n); else tenues.delete(n);
    assert.equal(tenues.size, 0, id);
    assert.equal(envois.filter(([on]) => on).length, MORCEAUX[id].notes.length, id);
  }
});

test('chaque morceau du parcours se termine en mode attente, à chaque choix de mains', () => {
  for (const morceau of Object.values(MORCEAUX)) {
    const mains = ['D', 'G'].filter((x) => morceau.notes.some((n) => n.main === x));
    for (const choix of new Set([...mains, mains.join('')])) {
      const { m, signaux } = monter(morceau, { mode: 'attente', mains: choix });
      derouler(m, { duree: 400000, jouer: (x, t) => { if (x.enAttente) for (const n of x.attendues()) x.noteJouee(n.midi, t); } });
      assert.equal(signaux.at(-1).type, 'fin', `${morceau.id} ${choix}`);
      assert.equal(signaux.at(-1).etoiles, 3, `${morceau.id} ${choix}`);
    }
  }
});

test('boucle : revient au début du passage et coupe les notes tenues', () => {
  const { m, signaux, envois } = monter(airs(), { mode: 'attente', boucle: { de: 0, a: 4 } });
  derouler(m, { duree: 30000, jouer: (x, t) => { if (x.enAttente) x.noteJouee(x.attendues()[0].midi, t); } });
  assert.ok(signaux.filter((s) => s.type === 'tour').length >= 3);
  assert.equal(m.termine, false);
  assert.ok(!envois.some(([, n]) => n === 50)); // l'accord de sol, hors boucle, ne joue jamais
});

test('pause : coupe le son et reprend au même endroit', () => {
  const { m, envois } = monter(airs(), { mode: 'ecoute' });
  derouler(m, { duree: 2500 });
  const pos = m.pos;
  m.pause();
  const tenues = new Set();
  for (const [on, n] of envois) if (on) tenues.add(n); else tenues.delete(n);
  assert.equal(tenues.size, 0);
  m.demarrer(90000);
  m.avancer(90016);
  assert.ok(m.pos - pos < 0.05);
});

/** Joue le morceau au tempo avec un écart constant (ms) ; chaque frappe est reçue 49 ms plus tard, comme sur la tablette. */
function decaler(texte, ecart, { tempo = 120, ...options } = {}) {
  const { m, signaux } = monter(ecrire({ id: 'd', titre: 'd', tempo, D: texte }), { mode: 'tempo', fenetreMs: 220, apresMs: 400, ...options });
  const temps = 60000 / tempo;
  const frappes = m.eleve.map((n) => ({ midi: n.midi, t: (4 + n.debut) * temps + ecart }));
  derouler(m, { duree: 20000, jouer: (_, t) => { while (frappes.length && frappes[0].t + 49 <= t) { const f = frappes.shift(); m.noteJouee(f.midi, t, t - f.t); } } });
  return { ...m.bilan(), signaux };
}

test('tempo : autant de marge après la note qu’avant, et davantage', () => {
  for (const ecart of [-200, -100, 0, 100, 200, 300, 380]) {
    const b = decaler('C4 D4 E4 F4 | G4 G4 G4 G4', ecart);
    assert.deepEqual([b.etoiles, b.fausses, b.manquees], [3, 0, 0], `${ecart} ms`);
  }
});

test('tempo : une note trop en retard est manquée une seule fois, pas fausse en plus', () => {
  const b = decaler('C4:4 | D4:4', 520);
  assert.deepEqual([b.fausses, b.manquees], [0, 2]);
});

test('tempo : note répétée, le retard ne prend pas la suivante ; sauter une note ne décale pas les autres', () => {
  const { m } = monter(ecrire({ id: 'r', titre: 'r', tempo: 120, D: 'C4 C4 C4 C4' }), { mode: 'tempo', fenetreMs: 220, apresMs: 400 });
  m.demarrer(0);
  const a = (t) => { while (m.dernier + 16 <= t) m.avancer(m.dernier + 16); };
  a(2330); m.noteJouee(60, 2330); // 330 ms après la première, 170 ms avant la deuxième
  assert.deepEqual(m.eleve.map((n) => n.etat), ['jouee', 'attendue', 'attendue', 'attendue']);
  a(3010); m.noteJouee(60, 3010); // la deuxième est sautée, la troisième jouée à l'heure
  assert.equal(m.eleve[2].etat, 'jouee');
});

test('tempo en boucle : la dernière note peut venir en retard', () => {
  const { m, signaux } = monter(ecrire({ id: 'b', titre: 'b', tempo: 120, D: 'C4 D4 E4 F4:.5 A4:.5 | G4:4' }), { mode: 'tempo', apresMs: 400, boucle: { de: 0, a: 4 } });
  m.demarrer(0);
  for (let t = 0; t <= 4090; t += 16) m.avancer(t);
  assert.equal(m.noteJouee(69, 4100).type, 'jouee'); // 350 ms après la note, 100 ms après la fin du passage
  assert.equal(signaux.filter((s) => s.type === 'tour').length, 0);
});

test('attente : un petit retard ne fait pas hoqueter la musique, un long retard l’arrête', () => {
  const { m, envois } = monter(ecrire({ id: 'e', titre: 'e', tempo: 60, D: 'C4 D4 E4 F4', accords: 'G:1 C:1 G:1 C:1' }), { mode: 'attente', elanMs: 140 });
  m.demarrer(0);
  const a = (t) => { while (m.dernier + 10 <= t) m.avancer(m.dernier + 10); };
  a(1000); m.noteJouee(60, 1000);
  const debut = m.pos;
  a(2100);
  const accords = envois.length;
  m.noteJouee(62, 2100); // 100 ms en retard
  assert.ok(envois.length > accords, 'l’accord sonne avec la note');
  assert.ok(Math.abs(m.pos - debut - 1.1) < 0.02, 'le tempo continue');
  a(5000);
  assert.ok(Math.abs(m.pos - 2.14) < 0.02, 'puis la musique attend');
});

test('choisir une mesure : on y va avec un décompte, et les notes sautées ne donnent pas d’étoile', () => {
  const m = new Moteur(airs(), { mode: 'attente', mains: 'D' });
  m.allerA(1);
  assert.equal(m.mesure, 1);
  let t = 0;
  m.demarrer(t);
  const jouer = (midi) => { for (let i = 0; i < 200 && !m.enAttente; i++) m.avancer(t += 16); m.noteJouee(midi, t); };
  jouer(67);
  while (!m.termine) m.avancer(t += 16);
  assert.equal(m.bilan().etoiles, 0);

  const r = new Moteur(airs(), { mode: 'attente', mains: 'D' });
  r.allerA(1); r.allerA(-3);
  assert.equal(r.mesure, 0);
  assert.equal(r.attendues()[0].midi, 60);
  r.allerA(99);
  assert.equal(r.mesure, 1);
  const b = new Moteur(airs(), { mode: 'tempo', mains: 'D', boucle: { de: 4, a: 8 } });
  assert.equal(b.mesures.length, 1, 'dans un passage répété, on reste dans le passage');
});

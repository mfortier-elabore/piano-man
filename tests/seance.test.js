import test from 'node:test';
import assert from 'node:assert/strict';
import { INSTRUMENTS } from '../src/midi.js';
import { EMOTIONS, GRILLES, STYLES, accompagner, lireAccord, nomsAccord, segments, voix } from '../src/grilles.js';
import { MAX_PISTES, Seance } from '../src/seance.js';

const grille = (id) => GRILLES.find((g) => g.id === id);

function monter(options) {
  const envois = [];
  const signaux = [];
  const pedales = [];
  const s = new Seance({ ...options, envoyer: (on, midi, velocite, voie, ms) => envois.push({ on, midi, voie, ms }), signaler: (e) => signaux.push(e), pedaler: (valeur, voie, ms) => pedales.push({ valeur, voie, ms }) });
  let t = 1000;
  const aller = (jusqua) => { for (; t <= jusqua; t += 16) s.avancer(t); };
  return { s, envois, signaux, pedales, aller, heure: () => t };
}

test('accords : lecture, renversements et noms bien écrits', () => {
  assert.deepEqual(nomsAccord(lireAccord('Fm6')), ['fa', 'la♭', 'do', 'ré']);
  assert.deepEqual(nomsAccord(lireAccord('A7')), ['la', 'do♯', 'mi', 'sol']);
  assert.deepEqual(nomsAccord(lireAccord('Bbm')), ['si♭', 'ré♭', 'fa']);
  assert.deepEqual(nomsAccord(lireAccord('C7sus4'), 'lettres'), ['C', 'F', 'G', 'B♭']);
  assert.equal(lireAccord('C/E').basse, 4);
  assert.throws(() => lireAccord('H7'));
});

test('grilles : longueurs, styles connus, notes jouables', () => {
  for (const g of GRILLES) {
    assert.equal(segments(g).at(-1).fin, g.longueur, g.id);
    assert.ok(g.styles.length >= 4 && g.sures.length === 5, g.id);
    assert.ok(EMOTIONS.some((e) => e.cle === g.emotion) && (g.instrument === undefined || INSTRUMENTS[g.instrument]) && g.tempo >= 40 && g.tempo <= 180, g.id);
    for (const cle of g.styles) {
      assert.ok(STYLES[cle], cle);
      const notes = accompagner(g, cle);
      assert.ok(notes.every((n) => n.debut >= 0 && n.debut < g.longueur && n.duree > 0 && n.midi >= 21 && n.midi <= 72 && n.velocite > 0), `${g.id} ${cle}`);
      // Chaque mesure est accompagnée, et une même touche n'est jamais tenue deux fois.
      for (let m = 0; m < g.cases.length; m++) assert.ok(notes.some((n) => n.debut >= m * g.temps && n.debut < (m + 1) * g.temps), `${g.id} ${cle} ${m}`);
      for (const n of notes) for (const p of notes) assert.ok(n === p || n.midi !== p.midi || n.debut + n.duree <= p.debut + 1e-6 || p.debut + p.duree <= n.debut + 1e-6, `${g.id} ${cle} ${n.midi}`);
    }
  }
  assert.equal(grille('traineau').accords, 'C | C | F | C/E | Dm7 | G7 | C | G7 | C | C7 | F | Fm6 | C/G | A7 | Dm7 G7 | C');
});

test('styles conformes à la grille : boogie, walking, marche vers l’accord suivant', () => {
  const debut = (id, style, de, a) => accompagner(grille(id), style).filter((n) => n.debut >= de && n.debut < a && n.midi < 48).map((n) => n.midi % 12);
  assert.deepEqual(debut('traineau', 'boogie', 0, 4), [0, 4, 7, 9, 10, 9, 7, 4]); // do mi sol la si♭ la sol mi
  assert.deepEqual(debut('traineau', 'walking', 0, 4), [0, 4, 7, 9]); // do mi sol la
  assert.deepEqual(debut('gospel', 'walkup', 36, 40), [7, 9, 11]); // sol la si, vers do
  assert.deepEqual(voix(lireAccord('C')).map((m) => m % 12).sort((a, b) => a - b), [0, 4, 7]);
});

test('la séance décompte, boucle sans trou et éteint toutes les notes', () => {
  const g = grille('promenade');
  const { s, envois, signaux, aller } = monter({ grille: g, style: 'marche', tempo: 120 });
  s.demarrer(1000);
  aller(1000 + 2060 + 33000); // une mesure de décompte puis un peu plus de deux tours de 16 s
  const attaques = envois.filter((e) => e.on);
  assert.ok(Math.abs(attaques[0].ms - (1000 + 2060)) < 1);
  const parTour = accompagner(g, 'marche').length;
  assert.equal(attaques.filter((e) => e.ms < 3060 + 32000 - 1).length, parTour * 2);
  assert.equal(signaux.filter((e) => e.type === 'pulsation' && e.decompte).length, 4);
  s.arreter();
  assert.equal(envois.filter((e) => !e.on).length, attaques.length);
});

test('finir : le dernier tour se ferme sur l’accord final', () => {
  for (const id of ['paisible', 'gospel']) {
    const { s, envois, signaux, aller } = monter({ grille: grille(id), tempo: 240 });
    s.demarrer(1000);
    aller(3000);
    s.terminerBientot();
    aller(60000);
    assert.ok(signaux.some((e) => e.type === 'fin'), id);
    assert.equal(s.enCours, false);
    const basse = Math.min(...envois.filter((e) => e.on).slice(-4).map((e) => e.midi));
    assert.equal(basse % 12, lireAccord(grille(id).fin).racine);
    assert.equal(envois.filter((e) => e.on).length, envois.filter((e) => !e.on).length);
  }
});

test('enregistrement sur une grille : prise d’un tour, rejouée au bon moment sur sa voie', () => {
  const g = grille('promenade'); // 32 temps
  const { s, envois, signaux, aller } = monter({ grille: g, tempo: 120 }); // un temps = 500 ms
  assert.ok(s.enregistrer(0, 1000));
  const zero = 3060;
  aller(zero - 150);
  s.note({ on: true, midi: 72, velocite: 80, quand: zero - 100 }); // un peu en avance : compte pour le premier temps
  s.note({ on: false, midi: 72, quand: zero + 400 });
  aller(zero + 5000);
  s.note({ on: true, midi: 76, velocite: 80, quand: zero + 5000 });
  s.note({ on: false, midi: 76, quand: zero + 5500 });
  aller(zero + 15900);
  assert.equal(s.vide, true);
  aller(zero + 16100);
  assert.ok(signaux.some((e) => e.type === 'gardee'));
  assert.deepEqual(s.pistes[0].notes.map((n) => [n.midi, n.debut, n.duree]), [[72, 0, 0.8], [76, 10, 1]]);
  aller(zero + 32000 - 200);
  const jouees = envois.filter((e) => e.on && e.voie === 0);
  assert.equal(jouees.length, 2);
  assert.ok(Math.abs(jouees[0].ms - (zero + 16000)) < 40, 'première note rattrapée');
  assert.ok(Math.abs(jouees[1].ms - (zero + 21000)) < 1);
  s.basculer(0);
  aller(zero + 48000);
  assert.equal(envois.filter((e) => e.on && e.voie === 0).length, 2, 'muette');
});

test('enregistrement en pleine lecture : commence à la mesure suivante et fait le tour', () => {
  const g = grille('promenade');
  const { s, aller } = monter({ grille: g, tempo: 120 });
  s.demarrer(1000);
  aller(3060 + 10 * 500); // dixième temps
  s.enregistrer(2, 3060 + 10 * 500);
  assert.equal(s.prise.debut, 12);
  const a = (temps) => 3060 + temps * 500;
  aller(a(12)); s.note({ on: true, midi: 60, quand: a(12) }); s.note({ on: false, midi: 60, quand: a(13) });
  aller(a(33)); s.note({ on: true, midi: 62, quand: a(33) }); s.note({ on: false, midi: 62, quand: a(34) });
  aller(a(44.2));
  assert.deepEqual(s.pistes[2].notes.map((n) => [n.midi, Math.round(n.debut * 100) / 100]), [[62, 1], [60, 12]]);
});

test('sans grille : la première prise fixe la boucle, les suivantes s’y superposent', () => {
  const { s, envois, aller } = monter({ tempo: 120, temps: 4 });
  s.enregistrer(0, 1000);
  const a = (temps) => 3060 + temps * 500;
  aller(a(1)); s.note({ on: true, midi: 60, quand: a(1) }); s.note({ on: false, midi: 60, quand: a(2) });
  aller(a(8.4)); // un peu après le premier temps de la troisième mesure
  s.arreterPrise(a(8.4));
  assert.equal(s.longueur, 8);
  s.enregistrer(1, a(8.4));
  assert.equal(s.prise.debut, 12);
  aller(a(18));
  assert.ok(envois.some((e) => e.on && e.voie === 0 && Math.abs(e.ms - a(9)) < 1));
  s.arreter();
  assert.equal(s.prise, null);
  s.effacer(0);
  assert.equal(s.longueur, null);
  assert.equal(s.pistes.length, MAX_PISTES);
});

test('changer de tempo ne fait pas sauter la musique', () => {
  const { s, aller, heure } = monter({ grille: grille('promenade'), tempo: 100 });
  s.demarrer(1000);
  aller(9000);
  const avant = s.position(heure());
  s.changerTempo(60, heure());
  assert.ok(Math.abs(s.position(heure()) - avant) < 1e-9);
});

test('émotions : au moins deux grilles chacune, suites et identifiants uniques', () => {
  assert.equal(new Set(GRILLES.map((g) => g.id)).size, GRILLES.length);
  for (const e of EMOTIONS) assert.ok(GRILLES.filter((g) => g.emotion === e.cle).length >= 2, e.cle);
  // Deux grilles ne sont jamais la même suite transposée dans le même rythme.
  const forme = (g) => `${g.temps} ${segments(g).map((s) => `${(s.accord.racine - segments(g)[0].accord.racine + 12) % 12}:${s.accord.intervalles}`)}`;
  const vues = new Map();
  for (const g of GRILLES) { assert.ok(!vues.has(forme(g)), `${g.id} = ${vues.get(forme(g))}`); vues.set(forme(g), g.id); }
  assert.deepEqual(nomsAccord(lireAccord('F#dim7')), ['fa♯', 'la', 'do', 'mi♭']);
  assert.deepEqual(nomsAccord(lireAccord('Em7b5')), ['mi', 'sol', 'si♭', 'ré']);
});

test('pédale : enregistrée avec la piste, rejouée à chaque tour, relâchée à la boucle, à l’arrêt et en muet', () => {
  const { s, pedales, aller } = monter({ tempo: 120, temps: 4 });
  const a = (temps) => 3060 + temps * 500;
  s.pedale({ valeur: 127, quand: 900 }); // déjà enfoncée avant le départ
  s.enregistrer(0, 1000);
  aller(a(1)); s.note({ on: true, midi: 60, quand: a(1) }); s.note({ on: false, midi: 60, quand: a(1.5) });
  aller(a(2)); s.pedale({ valeur: 0, quand: a(2) });
  aller(a(2.5)); s.pedale({ valeur: 50, quand: a(2.5) }); s.pedale({ valeur: 52, quand: a(2.55) }); // demi-pédale, tremblement ignoré
  aller(a(3)); s.pedale({ valeur: 127, quand: a(3) });
  aller(a(3.8)); s.arreterPrise(a(3.8));
  const attendu = [[0, 127], [2, 0], [2.5, 50], [3, 127], [3.97, 0]];
  assert.deepEqual(s.pistes[0].pedale.map((e) => [Math.round(e.debut * 100) / 100, e.valeur]), attendu);
  assert.equal(s.pistes[0].notes[0].duree, 0.5, 'la pédale n’allonge pas les notes');
  aller(a(12.2));
  const tour2 = pedales.filter((p) => p.ms >= a(8) - 1 && p.ms < a(12) - 1);
  assert.deepEqual(tour2.map((p) => p.valeur), [127, 0, 50, 127, 0]);
  assert.ok(Math.abs(tour2[1].ms - a(10)) < 1 && tour2.every((p) => p.voie === 0));
  s.basculer(0);
  assert.equal(pedales.at(-1).valeur, 0, 'muet');
  const n = pedales.length;
  aller(a(15.3));
  assert.equal(pedales.length, n, 'rien en muet');
  s.basculer(0);
  assert.equal(pedales.at(-1).valeur, 127, 'retrouvée en cours de route');
  s.arreter();
  assert.equal(pedales.at(-1).valeur, 0, 'arrêt');
  assert.equal(s.pedales.size, 0);
});

test('pédale : prise commencée en pleine boucle, et anciens enregistrements sans pédale', () => {
  const g = grille('promenade');
  const ancienne = { notes: [{ debut: 0, duree: 1, midi: 60, velocite: 70 }], muette: false, instrument: 0 };
  const { s, pedales, aller } = monter({ grille: g, tempo: 120, pistes: [ancienne] });
  const a = (temps) => 3060 + temps * 500;
  s.demarrer(1000);
  aller(a(10));
  assert.equal(pedales.length, 0);
  s.enregistrer(1, a(10)); // commence au temps 12
  aller(a(13)); s.note({ on: true, midi: 64, quand: a(13) }); s.pedale({ valeur: 127, quand: a(13) });
  aller(a(44.3));
  assert.deepEqual(s.pistes[1].pedale.map((e) => [Math.round(e.debut * 100) / 100, e.valeur]), [[11.97, 0], [12, 0], [13, 127]]);
  aller(a(76.3));
  assert.deepEqual(pedales.map((p) => [p.valeur, Math.round((p.ms - 3060) / 50) / 10]), [[127, 45], [0, 76]]);
  s.arreter();
  assert.equal(s.pistes[0].pedale, undefined);
});

test('pause : tout se tait, on repart au début de la mesure après un décompte', () => {
  const { s, envois, signaux, aller, heure } = monter({ grille: grille('promenade'), style: 'marche', tempo: 120 });
  s.demarrer(1000);
  aller(3060 + 2000 * 2 + 900); // troisième mesure
  s.suspendre();
  const etat = new Map();
  for (const e of [...envois].sort((a, b) => a.ms - b.ms)) etat.set(e.midi, e.on);
  assert.ok([...etat.values()].every((on) => !on), 'aucune note ne reste, même envoyée d’avance');
  assert.equal(s.repere, 8);
  const n = envois.length;
  aller(heure() + 3000);
  assert.equal(envois.length, n, 'silence pendant la pause');
  signaux.length = 0;
  const t = heure();
  s.demarrer(t);
  aller(t + 2500);
  assert.deepEqual(signaux.filter((e) => e.decompte).map((e) => e.reste), [4, 3, 2, 1]);
  const premieres = envois.slice(n).filter((e) => e.on);
  assert.ok(Math.abs(premieres[0].ms - (t + 2060)) < 1);
  const attendues = accompagner(grille('promenade'), 'marche').filter((x) => x.debut === 8).map((x) => x.midi).sort();
  assert.deepEqual(premieres.filter((e) => Math.abs(e.ms - premieres[0].ms) < 1).map((e) => e.midi).sort(), attendues);
});

test('déplacement : en jouant, la musique saute au battement suivant ; à l’arrêt, elle attend', () => {
  const { s, envois, aller, heure } = monter({ grille: grille('promenade'), style: 'marche', tempo: 120 });
  s.bouger(1, 1000); s.bouger(1, 1000); s.bouger(-1, 1000);
  assert.equal(s.repere, 4);
  s.bouger(-1, 1000); s.bouger(-1, 1000);
  assert.equal(s.repere, 0, 'pas avant le début');
  s.demarrer(1000);
  aller(3060 + 1200);
  const n = envois.length;
  s.allerA(20, heure());
  assert.equal(s.mesure, 20);
  aller(heure() + 1000);
  const premiere = envois.slice(n).find((e) => e.on);
  assert.ok(Math.abs((premiere.ms - 3060) % 500) < 1 && premiere.ms - 4260 < 600, 'sur un battement, sans attendre');
  s.bouger(1, heure()); s.bouger(1, heure());
  assert.equal(s.mesure, 28, 'deux appuis rapides avancent de deux mesures');
  s.bouger(1, heure());
  assert.equal(s.mesure, 0, 'après la fin, la boucle recommence');
});

test('une prise peut commencer à l’endroit choisi et garde sa place dans la grille', () => {
  const { s, aller } = monter({ grille: grille('promenade'), style: 'marche', tempo: 120 });
  s.allerA(16, 1000);
  s.enregistrer(0, 1000);
  aller(3060);
  s.note({ on: true, midi: 72, quand: 3060 + 500 });
  s.note({ on: false, midi: 72, quand: 3060 + 900 });
  aller(3060 + 16100);
  assert.ok(Math.abs(s.pistes[0].notes[0].debut - 17) < 0.01);
});

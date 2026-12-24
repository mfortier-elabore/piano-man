import assert from 'node:assert/strict';
import test from 'node:test';
import { CHANSONS, chansonDe, chansonMaison, melodieChantable, transposer, voiesDe } from '../src/chansons.js';
import { REPERTOIRE } from '../src/lecons.js';
import { composerLecon } from '../src/lecon-maison.js';
import { couperParoles, lireParoles } from '../src/paroles.js';
import { allonger, changerSilence, couperEnDeux, effacer, mettreEnRythme, notesDeVoix, placerOctave, rendreFacile } from '../src/transcrire.js';
import { bilan, combatChante, coupChante, doublees, ecarter, jugerNote, pointer } from '../src/chant.js';
import { DUREE, accompagnement, melodie } from '../chant/phrase.js';
import { ecart, entendue, estimer, expliquer, mesurerRetard, noter, noterLibre } from '../src/voix.js';

const F = 48000;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Voix imitée : harmoniques, vibrato et souffle. notes : [{ debut, duree, midi }] en ms. */
function chanter(notes, duree, { force = 0.2, souffle = 0.004, attaque = 0 } = {}) {
  const son = new Float32Array(Math.ceil((duree / 1000) * F));
  let graine = 1;
  for (let i = 0; i < son.length; i++) { graine = (graine * 16807) % 2147483647; son[i] = (graine / 2147483647 - 0.5) * 2 * souffle; }
  for (const n of notes) {
    let phase = 0;
    const de = Math.floor(((n.debut + 70) / 1000) * F); // la consonne
    const a = Math.floor(((n.debut + n.duree - 30) / 1000) * F);
    for (let i = de; i < a && i < son.length; i++) {
      const glisse = attaque * Math.max(0, 1 - (i - de) / F / 0.12); // on attaque souvent par en dessous
      phase += (2 * Math.PI * hz(n.midi - glisse + 0.25 * Math.sin((2 * Math.PI * 5.5 * i) / F))) / F;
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

/* Mode chant */

/** Mesure une chanson comme l'écran le fait : voix et accompagnement dans le même micro. */
function chanterChanson(chanson, voix, { faire = (l) => l, forceVoix = 0.2, forcePiano = 0.02 } = {}) {
  const c = transposer(chanson, voix);
  const ms = 60000 / c.bpm;
  const enMs = (n) => ({ ...n, debut: n.debut * ms, duree: n.duree * ms });
  const lignes = c.lignes.map((l) => l.map(enMs));
  const accords = c.accompagnement.map((n) => ({ ...enMs(n), notes: [n.midi] }));
  const duree = c.longueur * ms + 500;
  const son = meler(chanter(faire(lignes.flat()), duree, { force: forceVoix, souffle: 0.0005 }), jouer(accords, duree, forcePiano));
  const mesures = trames(son).map((x) => ecarter(x, voix, accords.filter((a) => x.t >= a.debut && x.t < a.debut + a.duree).map((a) => a.notes[0])));
  const ignorees = doublees(lignes.flat(), accords);
  return bilan(lignes.flatMap((l) => pointer(mesures, l, ignorees)));
}

test('chansons : une syllabe par note, et des lignes qui se suivent', () => {
  assert.ok(CHANSONS.length >= 52);
  for (const c of CHANSONS.filter((x) => x.groupe === 'ancienne')) assert.ok(c.histoire, c.id);
  assert.ok(CHANSONS.flatMap((c) => c.lignes.flat()).every((s) => !s.texte.includes('_')));
  assert.equal(new Set(CHANSONS.map((c) => c.id)).size, CHANSONS.length);
  for (const c of CHANSONS) {
    const notes = c.lignes.flat();
    assert.ok(notes[0].texte, c.titre);
    notes.reduce((a, b) => { assert.ok(b.debut >= a.debut + a.duree - 1e-6, c.titre); return b; });
    for (const voix of [45, 52, 60, 67]) {
      const t = transposer(c, voix);
      const bas = t.accompagnement.map((n) => n.midi);
      assert.ok(Math.min(...bas) >= 28 && Math.max(...bas) <= 78, `${c.titre} : accompagnement hors registre`);
      assert.ok(Number.isInteger((t.ecart - (t.accompagnement[0].midi - c.accompagnement[0].midi)) / 12), `${c.titre} : même ton`);
    }
  }
});

for (const id of ['clair', 'jacques', 'fontaine', 'sapin', 'tabac', 'dagobert']) {
  const c = CHANSONS.find((x) => x.id === id);
  test(`${c.titre} : trois étoiles si on chante juste, aucune si le piano joue seul`, () => {
    for (const voix of [48, 64]) {
      const r = chanterChanson(c, voix);
      assert.equal(r.etoiles, 3, `voix ${voix} : ${JSON.stringify(r)}`);
      const muet = chanterChanson(c, voix, { faire: () => [] });
      assert.equal(muet.etoiles, null, `muet ${voix} : ${JSON.stringify(muet)}`);
    }
  });
}

test('chant : chanter faux garde une étoile, et un piano trop fort ne punit pas', () => {
  const c = CHANSONS.find((x) => x.id === 'clair');
  let i = 0;
  const faux = chanterChanson(c, 60, { faire: (l) => l.map((n) => ({ ...n, midi: n.midi + [0, 5, -4, 3, -6, 2, 6, -3][i++ % 8] })) });
  assert.ok(faux.etoiles === 1 || faux.etoiles === 2, JSON.stringify(faux));
  const couvert = chanterChanson(c, 60, { forceVoix: 0.01, forcePiano: 0.4 });
  assert.ok(couvert.etoiles === null && couvert.raison === 'couverte', JSON.stringify(couvert));
});

test('chant : indulgent pour qui apprend, sans récompenser n’importe quoi', () => {
  // Trames fabriquées directement : on juge la règle, pas la mesure du micro.
  const chanson = (c, hauteur, { part = 0.9, retard = 0 } = {}) => {
    const t = transposer(c, 60);
    const ms = 60000 / c.bpm;
    const lignes = t.lignes.map((l) => l.map((n) => ({ ...n, debut: n.debut * ms, duree: n.duree * ms })));
    const notes = lignes.flat();
    const mesures = [];
    for (let x = 0; x < c.longueur * ms + 700; x += 17) {
      const i = notes.findIndex((n) => x >= n.debut + retard && x < n.debut + retard + n.duree * part);
      mesures.push(i < 0 ? { t: x, midi: null, clarte: 0, niveau: -95 } : { t: x, midi: hauteur(notes[i], i), clarte: 0.95, niveau: -25 });
    }
    return bilan(lignes.flatMap((l) => pointer(mesures, l))).etoiles;
  };
  let graine = 7;
  const hasard = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
  const compte = { hachee: [], imprecise: [], monotone: [], hasard: [], bruit: [] };
  for (const c of CHANSONS) {
    compte.hachee.push(chanson(c, (n) => n.midi, { part: 0.45, retard: 350 }));
    compte.imprecise.push(chanson(c, (n, i) => n.midi + [0.5, -0.4, 0.2, -0.6, 0.6, 0, -0.2][i % 7], { part: 0.6, retard: 150 }));
    compte.monotone.push(chanson(c, () => 60));
    const tirage = c.lignes.flat().map(() => 54 + hasard() * 12);
    compte.hasard.push(chanson(c, (n, i) => tirage[i]));
    compte.bruit.push(chanson(c, () => 54 + hasard() * 12));
  }
  const dire = JSON.stringify(compte);
  assert.ok(compte.hachee.every((e) => e === 3), dire);
  assert.ok(compte.imprecise.every((e) => e >= 2), dire);
  assert.ok(compte.bruit.every((e) => e === 1), dire);
  for (const mauvais of [compte.monotone, compte.hasard]) {
    assert.ok(mauvais.every((e) => e < 3), dire);
    assert.ok(mauvais.filter((e) => e === 1).length >= 9, dire);
  }
});

/* Airs de la famille */

const air = (notes, plus = {}) => ({ id: 'maison-1', titre: 'Air', icone: '⭐', tempos: [{ temps: 0, bpm: 90 }], longueur: 8, mesures: [{ debut: 0, duree: 4, num: 4, den: 4 }, { debut: 4, duree: 4, num: 4, den: 4 }],
  notes: notes.map(([debut, duree, midi, main = 'D']) => ({ debut, duree, midi, main })), ...plus });

test('air de la famille : une note à la fois, sans changer le morceau', () => {
  const m = air([[0, 2, 60], [0, 2, 64], [0, 4, 48, 'G'], [1, 1, 65], [2, 1, 88], [0, 4, 52, 'A']]);
  const avant = JSON.stringify(m);
  assert.deepEqual(melodieChantable(m).map((n) => [n.debut, n.duree, n.midi]), [[0, 1, 64], [1, 1, 65], [2, 1, 64]]);
  assert.deepEqual(chansonMaison(m).accompagnement.map((n) => n.midi), [48, 52]);
  assert.equal(JSON.stringify(m), avant);
  assert.equal(melodieChantable(air([[0, 1, 50, 'G'], [1, 1, 40, 'A']]))[0].midi, 50, 'main gauche seule');
});

test('air de la famille : paroles justes, trop courtes, trop longues ou absentes', () => {
  const quatre = [[0, 1, 60], [1, 1, 62], [2, 1, 64], [3, 1, 65]];
  const dire = (paroles) => chansonMaison(air(quatre, { paroles })).lignes.map((l) => l.map((n) => n.texte + (n.finMot ? ' ' : '')).join('').trim());
  assert.deepEqual(dire('Mon pe-tit\nchat'), ['Mon petit', 'chat']);
  assert.deepEqual(dire('Mon chat'), ['Mon chat', 'la la']);
  assert.deepEqual(dire('Mon tout pe-tit chat gris'), ['Mon tout petit chat gris']);
  assert.deepEqual(dire(undefined), ['la la la la']);
  assert.deepEqual(dire('  \n / '), ['la la la la']);
});

test('syllabes : découpage proposé, sans défaire ce qui est coupé à la main', () => {
  const c = couperParoles("Au clair de la lune, mon ami Pierrot\nJ'ai mangé une pomme et une belle grenouille");
  assert.equal(c, 'Au clair de la lu-ne, mon a-mi Pier-rot\nJ’ai man-gé u-ne pomme et u-ne bel-le gre-nouil-le');
  assert.equal(couperParoles(c), c);
  assert.equal(lireParoles('Prê-te--moi ta plu-me !')[0].length, 6);
});

test('air chanté : les notes et le rythme sont retrouvés, voix grave ou aiguë', () => {
  for (const [id, voix] of [['clair', 50], ['jacques', 64.3], ['maman', 57], ['saints', 62]]) {
    const c = transposer(CHANSONS.find((x) => x.id === id), voix);
    const vrai = c.lignes.flat();
    let g = 5;
    const h = () => { g = (g * 16807) % 2147483647; return g / 2147483647 - 0.5; };
    const chante = vrai.map((n) => ({ debut: n.debut * 600 + 180 + h() * 90, duree: n.duree * 600 * 0.88, midi: n.midi + 0.3 + h() * 0.4 }));
    const r = mettreEnRythme(notesDeVoix(trames(chanter(chante, c.longueur * 600 + 600))), 100);
    const relatif = (liste) => liste.map((n) => [n.debut - liste[0].debut, n.midi - liste[0].midi]);
    assert.deepEqual(relatif(r.notes), relatif(vrai), c.titre);
    const facile = rendreFacile(r.notes);
    assert.deepEqual(relatif(facile), relatif(vrai));
    assert.ok(facile.every((n) => ![1, 3, 6, 8, 10].includes(n.midi % 12)), 'touches blanches');
    const seance = { grille: null, style: null, bpm: 100, temps: 4, longueur: Math.ceil(c.longueur / 4) * 4 + 4, pistes: [{ notes: facile.map((n) => ({ ...n, velocite: 72 })) }] };
    const m = composerLecon(seance, { titre: 'a', roles: ['D'], partage: 0, pas: r.pas });
    assert.deepEqual(relatif(m.notes), relatif(vrai), 'la leçon garde l’air');
  }
  assert.deepEqual(notesDeVoix(trames(new Float32Array(F))), []);
});

test('air chanté : corrections à la main', () => {
  const n = [{ debut: 0, duree: 1, midi: 60 }, { debut: 1, duree: 1, midi: 62 }, { debut: 2, duree: 2, midi: 64 }];
  assert.deepEqual(allonger(n, 0, 1).map((x) => x.debut), [0, 2, 3]);
  assert.deepEqual(allonger(n, 0, -1), n);
  assert.deepEqual(effacer(n, 1).map((x) => [x.debut, x.duree]), [[0, 2], [2, 2]]);
  assert.deepEqual(couperEnDeux(n, 2).map((x) => [x.debut, x.duree]), [[0, 1], [1, 1], [2, 1], [3, 1]]);
});

test('air chanté : une attaque par en dessous ne crée pas de note de trop', () => {
  for (const voix of [50, 62, 69]) {
    const vrai = transposer(CHANSONS.find((x) => x.id === 'clair'), voix).lignes.flat();
    const chante = vrai.map((n) => ({ debut: n.debut * 667 + 150, duree: n.duree * 667 * 0.95, midi: n.midi }));
    const fin = chante.at(-1).debut + chante.at(-1).duree + 500;
    assert.equal(notesDeVoix(trames(chanter(chante, fin, { attaque: 1.8 }))).length, vrai.length, String(voix));
  }
});

test('chant : le retard des écouteurs est retrouvé, et une seule note tenue ne suit pas l’air', () => {
  const c = transposer(CHANSONS.find((x) => x.id === 'fontaine'), 60);
  const lignes = c.lignes.map((l) => l.map((n) => ({ ...n, debut: n.debut * 700, duree: n.duree * 700 })));
  const notes = lignes.flat();
  const fin = notes.at(-1).debut + notes.at(-1).duree + 1000;
  for (const retard of [80, 300, 500]) {
    const t = trames(chanter(notes.map((n) => ({ ...n, debut: n.debut + retard })), fin));
    const r = mesurerRetard(t, notes);
    assert.ok(Math.abs(r.retard - retard) <= 75, `${retard} : ${r.retard}`);
    assert.equal(bilan(lignes.flatMap((l) => pointer(t, l, new Set(), { retard: r.retard }))).etoiles, 3);
  }
  const tenue = trames(chanter(notes.map((n) => ({ ...n, midi: notes[0].midi })), fin));
  assert.ok(mesurerRetard(tenue, notes).part < 0.6);
  assert.equal(bilan(lignes.flatMap((l) => pointer(tenue, l))).etoiles, 1);
});

test('air chanté loin du compte, ou qui change de vitesse : le rythme suit la personne', () => {
  const ms = 60000 / 90;
  for (const [vitesses, bpm] of [[[1.2, 1.2], 75], [[0.82, 0.82], 110], [[1.2, 1], null]]) {
    const vrai = CHANSONS.find((x) => x.id === 'clair').lignes.flat();
    let t = 300;
    const chante = vrai.map((n, i) => {
      if (i) t += (n.debut - vrai[i - 1].debut) * ms * vitesses[i < vrai.length / 2 ? 0 : 1];
      return { midi: n.midi, debut: t + (i % 3) * 20, duree: n.duree * ms * 0.8 };
    });
    const r = mettreEnRythme(chante, 90);
    assert.deepEqual(r.notes.map((n) => n.debut - r.notes[0].debut), vrai.map((n) => n.debut - vrai[0].debut));
    if (bpm) assert.ok(Math.abs(r.bpm - bpm) <= 4, `${r.bpm} au lieu de ${bpm}`);
  }
});

test('voix par-dessus une autre : la vitesse reste celle du morceau, et l’octave se rapproche', () => {
  const chante = [0, 1.2, 2.4, 3.6, 4.8, 6, 7.2, 8.4, 9.6].map((d) => ({ midi: 48, debut: d * 600 + 150, duree: 400 }));
  assert.equal(mettreEnRythme(chante, 100, null, 150, { fixe: true }).bpm, 100);
  assert.equal(mettreEnRythme(chante, 100, null, 150, { fixe: true }).notes.at(-1).debut, 9.5);
  assert.deepEqual(placerOctave([{ midi: 45 }, { midi: 48 }, { midi: 52 }], [{ midi: 69 }, { midi: 72 }]).map((n) => n.midi), [69, 72, 76]);
});

test('note tenue qui faiblit un peu : une seule note ; « la la » bien détachés : deux', () => {
  const tenir = (creux) => trames(chanter([{ debut: 100, duree: 1600, midi: 62 }], 2000)).map((f) => ({ ...f, niveau: f.niveau - creux * Math.max(0, 1 - Math.abs(f.t - 900) / 80) }));
  assert.equal(notesDeVoix(tenir(7)).length, 1);
  assert.equal(notesDeVoix(tenir(14)).length, 2);
});

test('silence : ajouté avant une note, la suite se décale ; enlevé sans jamais faire se chevaucher les notes', () => {
  const debuts = (l) => l.map((n) => n.debut);
  const air = [0, 1, 2].map((debut) => ({ midi: 60 + debut, debut, duree: 1 }));
  const avec = changerSilence(air, 1, 0.5);
  assert.deepEqual(debuts(avec), [0, 1.5, 2.5]);
  assert.deepEqual(debuts(changerSilence(avec, 1, -1)), [0, 1, 2]);
  assert.deepEqual(debuts(changerSilence(air, 0, 1)), [1, 2, 3], 'au début aussi');
  assert.deepEqual(debuts(changerSilence(air, 2, -1)), [0, 1, 2]);
  assert.deepEqual(debuts(air), [0, 1, 2]);
});

test('niveaux du chant : plus juste et mieux tenu, et on sait pourquoi une note est ratée', () => {
  const air = [60, 62, 64, 65, 67, 65, 64, 62].map((midi, i) => ({ midi, debut: i * 600, duree: 600 }));
  const juger = (decale, tenue, niveau) => {
    const t = trames(chanter(air.map((n) => ({ ...n, midi: n.midi + decale, debut: n.debut + 150, duree: n.duree * tenue })), 5600));
    const p = pointer(t, air, undefined, { retard: 150, niveau });
    return [p.filter((x) => x.juste).length, ...new Set(p.filter((x) => !x.juste).map((x) => x.defaut))].join(' ');
  };
  for (const niveau of [0, 1, 2]) assert.equal(juger(0, 0.8, niveau), '8', `une consonne entre les notes ne coûte rien, niveau ${niveau}`);
  assert.equal(juger(0.2, 0.9, 2), '8', 'l’imprécision du micro ne compte pas contre la voix');
  assert.deepEqual([0, 1, 2].map((n) => juger(0.42, 0.9, n)), ['8', '8', '0 haut']);
  assert.deepEqual([0, 1, 2].map((n) => juger(-0.65, 0.9, n)), ['8', '0 bas', '0 bas']);
  assert.deepEqual([0, 1, 2].map((n) => juger(0, 0.6, n)), ['8', '8', '0 lachee']);
  assert.deepEqual([0, 1, 2].map((n) => juger(0, 0.42, n)), ['8', '0 lachee', '0 lachee']);
});

test('combat chanté : bien chanter gagne, chanter faux perd, une voix absente n’est jamais une faute', () => {
  const air = [60, 62, 64, 65, 67, 65, 64, 62, 60, 64, 67, 60].map((midi, i) => ({ midi, debut: i * 600, duree: 600 }));
  const verdicts = (chante) => {
    const t = trames(chanter(chante.map((n) => ({ ...n, debut: n.debut + 150, duree: 540 })), 7800));
    return air.map((_, i) => jugerNote(t, air, i, undefined, { retard: 150, seuil: -60 }).verdict);
  };
  const jouer = (liste, options) => {
    const c = combatChante(air.length, options);
    for (const v of liste) { if (v === 'faux') c.erreur(); else if (v) c.coup(v === 'critique' ? 0 : 100); }
    return c;
  };
  const feroce = { petit: false, ecouteurs: true };
  const bien = verdicts(air);
  assert.ok(bien.every((v) => v === 'critique'), bien.join());
  assert.ok(jouer(bien, feroce).equilibre > 0.8);
  const faux = verdicts(air.map((n, i) => ({ ...n, midi: n.midi + (i % 2 ? 3 : -4) })));
  assert.ok(faux.filter((v) => v === 'faux').length >= 10, faux.join());
  assert.equal(jouer(faux, feroce).perdu, true);
  assert.equal(jouer(faux, { petit: true, ecouteurs: true }).perdu, false, 'un petit ne perd pas');
  assert.equal(jouer(faux, { petit: false, ecouteurs: false }).perdu, false, 'sans écouteurs, on ne perd pas');
  const muet = verdicts([]);
  assert.ok(muet.every((v) => v === null), muet.join());
  assert.equal(jouer(muet, feroce).equilibre, 0);
});

/* La voix à la place du piano */

test('tout le répertoire se chante : une ligne, des notes assez longues, l’air entier pour guider', () => {
  for (const m of REPERTOIRE) {
    const c = transposer(chansonDe(m), 62);
    const notes = c.lignes.flat();
    const ms = 60000 / c.bpm;
    assert.ok(notes.length >= 8, m.titre);
    notes.forEach((n, i) => { if (i) assert.ok(n.debut >= notes[i - 1].debut + notes[i - 1].duree - 1e-6, `${m.titre} : une note à la fois`); });
    const parole = CHANSONS.some((x) => x.id === m.id);
    if (!parole) assert.ok(notes.filter((n) => n.duree * ms < 260).length <= notes.length * 0.4, `${m.titre} : trop rapide`);
    assert.ok(notes.some((n) => n.duree * ms >= 260), m.titre);
  }
});

test('passage trop rapide : une note par temps, et l’air complet joué dans les écouteurs', () => {
  const vite = air(Array.from({ length: 32 }, (_, i) => [i / 4, 0.25, 60 + (i % 4)]));
  const c = chansonMaison(vite);
  assert.deepEqual(c.lignes.flat().map((n) => [n.debut, n.duree, n.midi]), Array.from({ length: 8 }, (_, i) => [i, 1, 60]));
  assert.equal(c.air.length, 32);
  assert.equal(transposer(c, 65).air[0].midi, transposer(c, 65).lignes[0][0].midi, 'le guide suit la voix');
  assert.equal(chansonMaison({ ...vite, paroles: 'la la la la' }).lignes.flat().length, 32, 'des paroles déjà placées ne bougent pas');
});

test('accords : la mélodie est au choix, une note tenue au-dessus reste la mélodie', () => {
  const m = air([0, 1, 2, 3].flatMap((t) => [[t, 1, 72], [t, 1, 64], [t, 1, 67], [t, 1, 40, 'G'], [t + 0.5, 0.5, 43, 'G']]));
  assert.deepEqual(voiesDe(m), ['haut', 'bas', 'gauche']);
  assert.deepEqual(melodieChantable(m)[0], { debut: 0, duree: 1, midi: 72, autres: [64, 67] });
  assert.equal(chansonMaison(m, 'bas').lignes[0][0].midi, 64);
  assert.deepEqual(chansonMaison(m, 'gauche').accompagnement.map((n) => n.midi).slice(0, 3), [72, 64, 67]);
  assert.deepEqual(melodieChantable(air([[0, 4, 72], [1, 1, 60], [2, 1, 62], [4, 1, 71]])).map((n) => n.midi), [72, 71]);
  assert.deepEqual(voiesDe(air([[0, 1, 60], [1, 1, 62]])), ['haut']);
});

test('tempo qui change : la chanson dure pareil', () => {
  const c = chansonMaison(air([[0, 1, 60], [1, 1, 62], [2, 1, 64], [3, 1, 65]], { tempos: [{ temps: 0, bpm: 120 }, { temps: 2, bpm: 60 }] }));
  assert.deepEqual(c.lignes.flat().map((n) => [n.debut, n.duree]), [[0, 1], [1, 1], [2, 2], [4, 2]]);
});

test('dans un accord, chanter une autre de ses notes compte ; une note étrangère reste fausse', () => {
  const chantees = [64, 69, 65].map((midi, i) => ({ debut: i * 600, duree: 600, midi }));
  const t = trames(chanter(chantees, 2200));
  const cible = [67, 65, 70].map((midi, i) => ({ debut: i * 600, duree: 600, midi }));
  const r = pointer(t, cible.map((n, i) => ({ ...n, autres: [[64, 60], [69, 72], [60]][i] })), undefined, { retard: 60 });
  assert.deepEqual(r.map((p) => p.juste), [true, true, false]);
  assert.deepEqual(r.map((p) => p.midi), [64, 69, undefined]);
  assert.ok(pointer(t, cible, undefined, { retard: 60 }).filter((p) => p.juste).length <= 1);
});

test('combat chanté : une longue note juste vaut autant qu’au piano, et les objets servent', () => {
  const n = { debut: 0, duree: 500, midi: 60 };
  const c = combatChante(20, { petit: false, ecouteurs: true, pouvoirs: { pardons: 1, force: 0.5 }, rage: 1.3 });
  coupChante(c, 'critique', n);
  assert.equal(c.score, 20);
  assert.equal(c.erreur(), 0);
  assert.equal(c.aide, 'pare');
  c.erreur();
  assert.ok(c.equilibre < 0.1);
  c.oublier([n]);
  assert.equal(c.score, 0);
  assert.equal(combatChante(20, { petit: false, ecouteurs: true, rage: 1.3 }).recul > combatChante(20, { petit: false, ecouteurs: true }).recul, true);
});

test('« la la » sans couper la voix : deux notes ; une note tenue qui faiblit : une seule', () => {
  const trame = (i, niveau, midi = 60, clarte = 0.99) => ({ t: (i * 1000) / 60, niveau, midi, clarte });
  const creux = [-22, -23, -25, -27, -28, -28, -26, -22];
  const suite = (trouble) => Array.from({ length: 60 }, (_, i) => { const k = i - 27; return k >= 0 && k < 8 ? trame(i, creux[k], trouble && k > 2 && k < 6 ? 59.4 : 60, trouble && k > 2 && k < 7 ? 0.9 : 0.99) : trame(i, -21); });
  assert.equal(notesDeVoix(suite(true), { seuil: -60 }).length, 2);
  assert.equal(notesDeVoix(suite(false), { seuil: -60 }).length, 1);
});

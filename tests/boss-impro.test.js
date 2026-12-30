import test from 'node:test';
import assert from 'node:assert/strict';
import { GRILLES, segments } from '../src/grilles.js';
import { CombatImpro, ECHANGES, derouler, esquives, inventerMotif, puissance, relever } from '../src/boss-impro.js';
import { gagnerImpro, prevoirImpro } from '../src/or-impro.js';
import { heros, objet } from '../src/aventure.js';
import { Seance } from '../src/seance.js';
import { DuelImpro, deroulerDuel } from '../src/duel-impro.js';

const GRILLES_COMBAT = GRILLES.map((g) => g.id); // chaque grille a son combat
const grille = (id) => GRILLES.find((g) => g.id === id);
const symboles = (d, { debut, mesures }) => d.grille.cases.slice(debut / d.grille.temps, debut / d.grille.temps + mesures).map((c) => c.map((a) => a.symbole).join(' '));
const pc = (n) => ((n % 12) + 12) % 12;

/** Joue tout le combat par pas d'un huitième de temps. strategie(combat, t) appelle combat.note. */
function jouer(combat, strategie, jusqua = Infinity) {
  for (let t = -4; combat.gagne === null && t < jusqua; t += 0.125) { combat.avancer(t); if (combat.gagne === null) strategie(combat, t); }
}
const parer = (c, t) => { for (const n of c.attendues) if (!n.faite && Math.abs(c.echange.parade.debut + n.t - t) < 0.01) c.note(n.midi, t); };
const arpege = (c, t) => {
  if (!c.libre || t % 1 || t % 4 === 3) return;
  const { accord } = c.segments.find((s) => t < s.fin);
  c.note(60 + accord.racine + accord.intervalles[(t % 4) % accord.intervalles.length], t);
};

test('combat d’impro : un motif rejoué l’est toujours sur les mêmes accords', () => {
  for (const id of GRILLES_COMBAT) {
    const d = derouler(grille(id));
    d.echanges.forEach((e, i) => {
      const suivant = d.echanges[i + 1];
      if (e.solo) {
        assert.deepEqual(symboles(d, e.solo), symboles(d, e.replique), `${id}, solo ${i}`);
        assert.deepEqual([e.solo.debut, e.replique.debut, e.verdict.debut], [e.souffle.fin, e.solo.fin, e.replique.fin]);
        assert.ok(((e.verdict.fin - e.verdict.debut) * 60) / Math.min(100, d.grille.tempo) >= 4, `${id} : le temps de lire le verdict`);
        assert.equal(suivant?.boss.debut ?? d.finale, e.verdict.fin, 'une séquence suit toujours un solo');
        return;
      }
      assert.deepEqual(symboles(d, e.parade), symboles(d, e.boss), `${id}, parade ${i}`);
      assert.deepEqual(symboles(d, e.essai), symboles(d, e.impro), `${id}, essai ${i}`);
      assert.equal(e.souffle.debut, e.boss.fin);
      assert.equal(e.parade.debut, e.boss.fin + d.grille.temps, 'une mesure pour se préparer');
      assert.equal(e.impro.debut, e.parade.fin);
      assert.equal(e.essai.debut, e.impro.fin);
      assert.equal(suivant?.souffle.debut, e.essai.fin, 'un solo suit toujours une séquence');
      assert.ok(suivant.solo);
    });
    assert.equal(d.grille.longueur, d.finale + d.grille.temps);
  }
  assert.ok(new Set(ECHANGES.flatMap((e) => e.impro ?? e.solo)).size >= 2, 'le nombre de mesures d’impro varie');
});

test('combat d’impro : les motifs du boss sont justes, jouables et laissent le dernier temps libre', () => {
  for (const id of GRILLES_COMBAT) {
    const d = derouler(grille(id));
    const liste = segments(d.grille);
    const { temps } = d.grille;
    for (const e of d.echanges.filter((x) => x.boss)) for (let k = 0; k < 60; k++) {
      const motif = inventerMotif(liste, d.grille.sures, e.boss, temps);
      assert.ok(motif.length >= 3 * e.boss.mesures);
      assert.ok(motif.every((n) => Number.isFinite(n.midi)), id);
      motif.forEach((n, i) => {
        const { accord } = liste.find((s) => e.boss.debut + n.t < s.fin);
        const permises = [...accord.intervalles.map((x) => pc(accord.racine + x)), ...d.grille.sures];
        assert.ok(permises.includes(pc(n.midi)) && n.midi >= 60 && n.midi <= 77, `${id} ${n.midi}`);
        assert.ok(n.t % temps < Math.max(2.5, temps - 1) && n.duree > 0);
        if (i) assert.ok(Math.abs(n.midi - motif[i - 1].midi) <= 7 && n.midi !== motif[i - 1].midi);
      });
    }
  }
});

test('combat d’impro : bien parer et bien improviser fait gagner ; ne rien faire fait perdre', () => {
  for (const id of GRILLES_COMBAT) {
    const bon = new CombatImpro(grille(id));
    jouer(bon, (c, t) => { parer(c, t); arpege(c, t); });
    assert.equal(bon.gagne, true, id);
    assert.ok(bon.index >= 2, 'assez long pour deux longueurs d’impro');
    const rien = new CombatImpro(grille(id));
    jouer(rien, () => {});
    assert.equal(rien.gagne, false);
  }
});

test('combat d’impro : taper au hasard sur les blanches ne suffit pas', () => {
  let n = 7;
  const hasard = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  let gagnes = 0;
  for (let i = 0; i < 60; i++) {
    const c = new CombatImpro(grille(GRILLES_COMBAT[i % 3]), { hasard });
    jouer(c, (x, t) => { if (t % 0.5 === 0) x.note(60 + [0, 2, 4, 5, 7, 9, 11][Math.floor(hasard() * 7)], t); });
    gagnes += c.gagne;
  }
  assert.ok(gagnes <= 3, `${gagnes} combats gagnés au hasard`);
});

test('combat d’impro : la parade accepte une autre octave et un petit écart, pas le hasard', () => {
  const signaux = [];
  const c = new CombatImpro(grille('conquete'), { signaler: (e) => signaux.push(e) });
  const { parade, impro } = c.echange;
  c.avancer(parade.debut);
  c.motif.forEach((n) => c.note(n.midi - 12, parade.debut + n.t + 0.3));
  c.avancer(impro.debut);
  assert.ok(signaux.find((e) => e.type === 'parade').parfaite);
  assert.equal(c.equilibre, 0);

  const d = new CombatImpro(grille('conquete'));
  d.avancer(parade.debut);
  for (let m = 60; m < 72; m++) for (const n of d.motif) d.note(m, parade.debut + n.t);
  d.avancer(impro.debut);
  assert.ok(d.equilibre < -0.29, 'toutes les touches à la fois ne parent rien');
});

test('combat d’impro : genre des notes selon l’accord en cours', () => {
  const c = new CombatImpro(grille('conquete')); // la mineur pour le motif, le souffle et la parade, puis fa
  assert.equal(c.genre(69, 0), 'fort');
  assert.equal(c.genre(69, 1), 'accord');
  assert.equal(c.genre(62, 0), 'sure');
  assert.equal(c.genre(61, 0), null);
  assert.equal(c.genre(65, 11), null, 'fa n’est pas dans la mineur');
  assert.equal(c.genre(65, 11.7), 'accord', 'fa juste avant l’accord de fa');
});

test('combat d’impro : plus de notes n’aide pas, un motif repris oui', () => {
  const n = (t, genre, midi = 60) => ({ t, genre, midi });
  const calme = [0, 1, 2].map((t) => n(t, 'accord'));
  const pluie = [0, 0.5, 1, 1.5, 2, 2.5].map((t, i) => n(t, 'accord', [60, 64, 67, 64, 72, 67][i]));
  assert.equal(puissance(pluie, 1, 4).valeur, puissance(calme, 1, 4).valeur);
  assert.ok(puissance([...calme, n(1.2, null)], 1, 4).valeur < puissance(calme, 1, 4).valeur);
  assert.equal(puissance([], 2, 4).valeur, 0);
  const motif = [n(0, 'accord', 60), n(1, 'accord', 64), n(2, 'accord', 62)];
  const repris = puissance([...motif, ...motif.map((x) => n(x.t + 4, 'accord', x.midi + 5))], 2, 4);
  const autre = puissance([...motif, ...[62, 60, 64].map((m, i) => n(4 + i, 'accord', m))], 2, 4);
  assert.equal(repris.combos, 1);
  assert.equal(autre.combos, 0);
  assert.ok(repris.valeur > autre.valeur);
});

test('combat d’impro : marteler do ré mi ne fait aucun mal au boss, qui renvoie le motif', () => {
  const marteler = (notes, pas) => (c, t) => {
    parer(c, t);
    if (c.libre && t % pas === 0) c.note(notes[((t / pas) % notes.length + notes.length) % notes.length], t);
  };
  // Chaque grille reçoit une façon de marteler, à tour de rôle : les juger toutes sur toutes prendrait une minute et demie.
  const facons = [[[60, 62], 0.125], [[60, 62], 0.25], [[60, 62, 64], 0.25], [[60, 62], 0.5], [[60, 62, 64], 0.5]];
  for (const [i, id] of GRILLES_COMBAT.entries()) {
    const [notes, pas] = facons[i % facons.length];
    const ripostes = [];
    const c = new CombatImpro(grille(id), { signaler: (e) => e.type === 'riposte' && ripostes.push(e) });
    jouer(c, marteler(notes, pas), c.echange.essai.debut);
    assert.equal(c.riposte, true);
    assert.ok(c.defi.every((n) => n.reussie), 'il rejoue tout sans faute');
    const { equilibre } = c;
    jouer(c, marteler(notes, pas), c.echanges[2].boss.debut + 1);
    assert.ok(c.motif.length >= 4 && c.motif.every((n) => notes.includes(n.midi)), 'son motif lui revient');
    assert.ok(c.equilibre <= equilibre, 'et le solo martelé ne gagne pas');
    jouer(c, marteler(notes, pas));
    assert.equal(c.gagne, false, `${id} ${notes} ${pas} : ${c.equilibre}`);
    assert.ok(ripostes.length, `${id} ${notes} ${pas}`);
  }
});

test('combat d’impro : un trait rapide, un accord et un motif joué deux fois ne sont pas esquivés', () => {
  const liste = (...l) => l.map(([t, midi]) => ({ t, midi, genre: 'accord' }));
  const aucun = (l) => assert.ok(esquives(l).every((e) => !e), esquives(l).join(' '));
  aucun(liste([0, 60], [1, 62], [1.25, 64], [1.5, 65], [1.75, 67], [2, 69]));
  aucun(liste([0, 60], [0.01, 64], [0.02, 67], [1, 60], [1.02, 64], [1.03, 67], [2, 62], [2.01, 65], [2.02, 69]));
  aucun(liste([0, 60], [1, 64], [2, 62], [4, 60], [5, 64], [6, 62]));
  aucun(liste([0, 67], [0.5, 67], [1, 67], [1.5, 67], [2, 64]));
  aucun(liste(...Array.from({ length: 16 }, (_, i) => [i / 4, 60 + [0, 2, 4, 5, 7, 9, 11, 12, 14, 12, 11, 9, 7, 5, 4, 2][i]]))); // deux temps et plus de doubles croches
  aucun(liste(...[0, 2, 4, 6].flatMap((t) => [[t, 60], [t + 0.5, 64], [t + 1, 67], [t + 1.5, 64]]))); // un motif joué quatre fois
  const phrase = [60, 64, 62, 67, 65, 69, 60, 65, 64, 62, 71, 67].map((m, i) => [i, m]);
  const dit = `,${phrase.map(([, m]) => m % 12).join(',')},`;
  aucun(liste(...phrase.slice(0, 8)));
  assert.ok(esquives(liste(...phrase.slice(0, 8)), [dit]).every((e) => !e), 'huit notes déjà entendues passent');
  assert.equal(esquives(liste(...phrase), [dit]).at(-1), 'varie', 'une longue phrase d’une attaque passée');
  assert.equal(esquives(liste(...Array.from({ length: 24 }, (_, i) => [i / 8, 60 + (i * 7) % 11]))).at(-1), 'vite');
});

test('combat d’impro : une note de passage relie sans annuler le temps, une note perdue glisse', () => {
  const c = new CombatImpro(grille('conquete')); // la mineur : fa n'est ni de l'accord, ni sûre
  assert.equal(c.genre(65, 1, { midi: 64, quand: 0.5, genre: 'accord' }), 'passage');
  assert.equal(c.genre(65, 1, { midi: 72, quand: 0.5, genre: 'accord' }), null, 'trop loin');
  assert.equal(c.genre(65, 3, { midi: 64, quand: 0.5, genre: 'accord' }), null, 'trop tard');
  assert.equal(c.genre(66, 1, { midi: 65, quand: 0.5, genre: 'passage' }), null, 'pas deux de suite');
});

test('combat d’impro : une bonne note décalée compte pour la moitié, et un doublé n’est pas une faute', () => {
  const c = new CombatImpro(grille('conquete'));
  const { parade } = c.echange;
  c.avancer(parade.debut);
  c.attendues = [{ t: 0, midi: 60, duree: 1, faite: false }, { t: 2, midi: 64, duree: 1, faite: false }];
  c.note(60, parade.debut + 0.4);
  c.note(60, parade.debut + 0.6);
  assert.deepEqual([c.partRejouee, c.fautes], [0.5, 0]);
  c.note(64, parade.debut + 2.7);
  assert.equal(c.partRejouee, 0.75);
  c.note(70, parade.debut + 3);
  assert.equal(c.partRejouee, 0.5, 'une fausse note coûte la moitié d’une bonne');
});

test('combat d’impro : le boss rejoue exactement ce qui a été joué, avec les accords, les durées et la force', () => {
  const c = new CombatImpro(grille('conquete'));
  const { impro, essai } = c.echange;
  c.avancer(impro.debut);
  const jeu = [[0.03, 69, 0.4, 100], [0.04, 72, 0.9, 80], [0.72, 74, 0.2, 60], [1.31, 76, 1.5, 90], [3.1, 72, 0.5, 70], [4.05, 65, 0.6, 85], [5.2, 69, 0.3, 75], [6.4, 72, 0.5, 88]];
  for (const [t, midi, duree, force] of jeu) { c.note(midi, impro.debut + t, force); c.relacher(midi, impro.debut + t + duree); }
  c.avancer(impro.fin - 0.2);
  c.note(76, impro.fin - 0.1, 90); // la toute dernière note, une fois le boss déjà prêt
  assert.deepEqual(c.defi.map((n) => [n.t, n.midi, n.duree, n.velocite].map((x) => +x.toFixed(3))), [...jeu, [7.9, 76, 0.1, 90]]);
  const joue = c.partition.filter((n) => n.debut >= essai.debut);
  const justes = c.defi.filter((n) => n.reussie);
  assert.ok(justes.length >= jeu.length / 2, `${justes.length} notes rejouées`);
  assert.deepEqual(joue.slice(0, justes.length).map((n) => [n.debut, n.midi, n.duree, n.velocite]), justes.map((n) => [essai.debut + n.t, n.midi, n.duree, n.velocite]));
  assert.equal(c.defi.findIndex((n) => !n.reussie), justes.length, 'il trébuche à la fin seulement');
  assert.equal(joue.length - justes.length, 3, 'un seul couac');
});

test('combat d’impro : jouer comme un humain, un peu à côté du temps, suffit pour gagner', () => {
  let n = 11;
  const hasard = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  let gagnes = 0;
  for (let i = 0; i < 40; i++) {
    const c = new CombatImpro(grille(GRILLES_COMBAT[i % 3]), { hasard });
    // Chaque note prévue tombe jusqu'à 0,4 temps trop tard ou 0,2 trop tôt ; une sur dix est oubliée.
    const prevues = new Map();
    let touche = 5;
    jouer(c, (x, t) => {
      if (x.phase === 'parade') for (const m of x.attendues) {
        if (!prevues.has(m)) prevues.set(m, hasard() < 0.1 ? Infinity : x.echange.parade.debut + m.t - 0.2 + 0.6 * hasard());
        if (t >= prevues.get(m)) { prevues.set(m, Infinity); x.note(m.midi, t); }
      }
      if (x.libre && t % 0.5 === 0 && hasard() < 0.6) {
        touche = Math.max(0, Math.min(9, touche + [-2, -1, 1, 2][Math.floor(hasard() * 4)]));
        const pas = 0.05 + 0.1 * hasard();
        x.note(60 + x.grille.sures[touche % 5] + 12 * Math.floor(touche / 5), t + pas);
        x.relacher(60 + x.grille.sures[touche % 5] + 12 * Math.floor(touche / 5), t + pas + 0.4);
      }
    });
    gagnes += c.gagne;
  }
  assert.ok(gagnes >= 34, `${gagnes} combats gagnés sur 40`);
});

test('combat d’impro : le boss essaie de rejouer l’impro ; chaque note ratée lui fait mal', () => {
  const signaux = [];
  const c = new CombatImpro(grille('dragon'), { signaler: (e) => signaux.push(e) });
  const { essai } = c.echange;
  jouer(c, (x, t) => { parer(x, t); arpege(x, t); }, essai.fin - 0.5);
  assert.equal(c.phase, 'essai');
  assert.deepEqual(c.defi.map((n) => [n.t, n.midi]), c.jouees.map((n) => [n.t, n.midi]));
  const vus = signaux.filter((e) => e.type === 'essai');
  assert.equal(vus.length, c.defi.length);
  const rates = vus.filter((e) => !e.reussie).length;
  assert.ok(rates >= 2 && rates <= c.defi.length / 2, `${rates} notes ratées sur ${c.defi.length}`);
  assert.ok(c.equilibre > 0.1);
  assert.ok(Math.abs(c.equilibre - vus.reduce((x, e) => x + e.degats, 0)) < 1e-9);
  assert.deepEqual(relever([{ t: 8.1, midi: 61 }], 8), []);
});

test('combat d’impro : le compagnon fait rater une note de plus, un nombre limité de fois', () => {
  const bonds = (pardons) => {
    let n = 0;
    let parEssai = 0;
    // Le boss gagne toujours le hasard : impro faible, sans danger de finir trop tôt.
    const c = new CombatImpro(grille('dragon'), { pouvoirs: { pardons }, signaler: (e) => {
      if (e.type === 'phase') parEssai = 0;
      if (e.type === 'essai' && e.bond) { n += 1; parEssai += 1; assert.ok(parEssai <= 1); assert.equal(e.reussie, false); }
    } });
    jouer(c, (x, t) => { parer(x, t); if (x.phase === 'impro' && t % 4 < 2 && t % 1 === 0) x.note(x.grille.sures[(t * 3 + x.index) % 5] + 60, t); });
    return n;
  };
  assert.equal(bonds(0), 0);
  assert.equal(bonds(1), 2);
  assert.ok(bonds(3) > 2);
});

test('combat d’impro : une pause reprend l’échange sans garder ses coups', () => {
  const c = new CombatImpro(grille('dragon'));
  jouer(c, () => {}, c.echange.impro.debut + 1);
  assert.ok(c.equilibre < 0);
  c.reprendre();
  assert.equal(c.equilibre, 0);
  assert.equal(c.phase, 'boss');
  assert.equal(c.debut, 0);
});

test('combat d’impro : la musique joue tous les motifs du boss, puis l’accord final', () => {
  const envois = [];
  const signaux = [];
  const attendus = [];
  let s = null;
  const c = new CombatImpro(grille('dragon'), { signaler: (e) => {
    if (e.type === 'phase' && (e.phase === 'boss' || (e.phase === 'souffle' && e.echange.solo))) attendus.push(...c.partition.map((n) => n.midi));
    if (e.type === 'essai' && !e.bond) { if (e.reussie) attendus.push(c.defi[e.rang].midi); if (e.couac) attendus.push(36, 37, 42); }
    if (e.type === 'fin') { s.allerA(c.finale, heure); s.finir = 0; }
  } });
  let heure = 1000;
  s = new Seance({ grille: c.grille, tempo: 100, pistes: [{ notes: c.partition, muette: false }], envoyer: (on, midi, v, voie) => on && envois.push([voie, midi]), signaler: (e) => signaux.push(e.type) });
  s.demarrer(heure);
  s.finir = 0;
  let vu = -1;
  for (; s.enCours && heure < 400000; heure += 16) {
    const t = s.position(heure);
    c.avancer(t);
    s.avancer(heure);
    for (let b = Math.floor(vu * 8) + 1; b <= t * 8; b++) if (c.gagne === null) { parer(c, b / 8); arpege(c, b / 8); }
    vu = t;
  }
  assert.equal(c.gagne, true);
  assert.deepEqual(envois.filter(([v]) => v === 0).map(([, m]) => m), attendus);
  assert.equal(signaux.at(-1), 'fin');
});

test('combat d’impro : sur une grille swing, les croches du boss balancent, et en 6/8 il suit les deux battements', () => {
  const swing = new CombatImpro(GRILLES.find((g) => g.swing));
  const defi = swing.balancer([{ t: 0.5, midi: 60, duree: 0.42 }, { t: 1, midi: 62, duree: 0.92 }]);
  assert.ok(Math.abs(defi[0].t - 2 / 3) < 1e-9 && defi[1].t === 1);
  assert.ok(defi[0].t + defi[0].duree < 1);
  const lent = new CombatImpro(GRILLES.find((g) => g.battue === 1.5 && !g.swing));
  for (let i = 0; i < 40; i++) { lent.avant = null; lent.reprendre(); assert.ok(lent.motif.some((n) => n.t === 1.5)); }
});

test('combat d’impro : l’or prévu est l’or versé, plus haut si c’est difficile ou à l’oreille, puis de moins en moins', () => {
  const neuf = (heros = {}) => ({ id: 'p1', heros: { actif: true, ...heros } });
  const [simple, dure] = [grille('conquete'), grille('neige-gospel')];
  const p = neuf();
  const avant = JSON.stringify(p);
  const [a, b, c, d] = [[simple, false], [dure, false], [simple, true], [dure, true]].map(([g, o]) => prevoirImpro(p, g, 1, o));
  assert.ok(a > 0 && b > a && c > a && d > b, `${a} ${b} ${c} ${d}`);
  assert.equal(JSON.stringify(p), avant, 'prévoir ne change rien');
  assert.equal(prevoirImpro(p, simple, 0), 0);
  assert.ok(prevoirImpro(p, simple, 0.5) < a, 'gagner aux points rapporte moins');
  const jour = 86400000;
  const b1 = gagnerImpro(p, simple, 1, false, 10 * jour);
  assert.equal(b1.combat, a);
  assert.equal(heros(p).or, b1.or);
  const suite = [10, 11, 12, 13, 14, 15].map((j) => { const prevu = prevoirImpro(p, simple, 1, false, j * jour); const v = gagnerImpro(p, simple, 1, false, j * jour).combat; assert.equal(v, prevu); return v; });
  assert.equal(suite[0], 0, 'rien le même jour');
  assert.ok(suite[1] > 0 && suite[1] < a && suite[2] < suite[1] && suite.at(-1) === 0, String(suite));
  assert.equal(prevoirImpro(p, simple, 1, true, 15 * jour), c, 'l’oreille paie encore');
  assert.equal(prevoirImpro({ id: 'p2' }, simple, 1), 0, 'sans aventure, pas d’or');
});

/** Un combat qui ne contient qu'un solo. */
const unSolo = (options = {}) => new CombatImpro(grille('conquete'), { echanges: [{ solo: 4, niveau: 50 }], ...options });
const AIR = [[0, 69], [1, 72], [1.5, 71], [2, 69], [4, 65], [5, 69], [5.5, 67], [6, 65], [8, 69], [9, 72], [9.5, 71], [10, 69], [12, 65], [14, 69]];
const jouerAir = (c, debut, notes = AIR) => { for (const [t, m] of notes) { c.note(m, debut + t + 0.05, 90); c.relacher(m, debut + t + 0.45); } };

test('combat d’impro : le meilleur solo frappe, et le verdict dit les deux notes', () => {
  const verdicts = [];
  const signaler = (e) => e.type === 'verdict' && verdicts.push(e);
  const c = unSolo({ signaler });
  const { solo, verdict } = c.echange;
  c.avancer(solo.debut);
  assert.ok(c.libre);
  jouerAir(c, solo.debut);
  c.avancer(solo.fin);
  assert.equal(c.phase, 'replique');
  assert.equal(c.equilibre, 0, 'rien avant le verdict');
  c.avancer(verdict.debut);
  const [v] = verdicts;
  assert.equal(v.gagnant, 'heros');
  assert.ok(v.moi - v.lui >= 11 && c.equilibre > 0.1, JSON.stringify(v));
  assert.equal(c.gagne, null, 'le verdict reste affiché');
  c.avancer(verdict.fin);
  assert.equal(c.gagne, true);

  const muet = unSolo({ signaler });
  muet.avancer(solo.debut); muet.avancer(solo.fin); muet.avancer(verdict.debut);
  assert.deepEqual([verdicts[1].gagnant, verdicts[1].moi], ['boss', 0]);
  assert.ok(muet.equilibre < -0.1);
  assert.equal(new Set(c.partition.map((n) => n.midi)).size > 1, true, 'le boss joue un vrai solo');
});

test('combat d’impro : les armes font frapper plus fort, l’armure amortit, un gardien relève', () => {
  const coup = (pouvoirs, notes = AIR) => {
    let n = 5;
    const c = unSolo({ pouvoirs, hasard: () => { n = (n * 16807) % 2147483647; return n / 2147483647; } });
    const { solo, verdict } = c.echange;
    c.avancer(solo.debut); jouerAir(c, solo.debut, notes); c.avancer(solo.fin); c.avancer(verdict.debut);
    return c.equilibre;
  };
  const nu = coup({});
  const dague = coup(objet('dague').pouvoir);
  const marteau = coup(objet('marteau').pouvoir);
  const etoile = coup(objet('etoile').pouvoir);
  assert.ok(nu > 0 && dague > nu && marteau > dague && etoile > marteau, `${nu} ${dague} ${marteau} ${etoile}`);
  assert.ok(etoile <= nu * 1.5 + 1e-9);
  assert.ok(coup({}, []) < coup(objet('bouclier').pouvoir, []) && coup(objet('bouclier').pouvoir, []) < coup(objet('aurore').pouvoir, []));
  assert.ok(coup(objet('etoile').pouvoir, []) < 0, 'une arme ne fait pas gagner sans jouer');
  const signaux = [];
  const garde = new CombatImpro(grille('conquete'), { pouvoirs: objet('louveteau').pouvoir, signaler: (e) => signaux.push(e.type) });
  jouer(garde, () => {});
  assert.equal(signaux.filter((x) => x === 'releve').length, 1);
  assert.equal(garde.gagne, false);
});

/* ---------- Duel à deux ---------- */

/** jeux : pour chaque joueur, { inventer(duel, t), rejouer(duel, t) }. */
function dueler(duel, jeux) {
  for (let t = -4; duel.gagne === null; t += 0.125) {
    duel.avancer(t);
    if (duel.gagne !== null) break;
    if (duel.libre) jeux[duel.joueur].inventer?.(duel, t); else if (duel.phase === 'parade') jeux[duel.joueur].rejouer?.(duel, t);
  }
  return duel;
}
const inventer = (d, t) => {
  if (t % 1 || t < d.place.debut || t >= d.place.fin) return;
  const { accord } = d.segments.find((s) => t < s.fin);
  d.note(60 + accord.racine + accord.intervalles[(t % d.temps) % accord.intervalles.length], t);
};
const rejouer = (d, t) => { for (const n of d.attendues) if (!n.faite && !n.vue && t >= d.echange.parade.debut + n.t - 0.01) { n.vue = true; d.note(n.midi, t); } };

test('duel d’impro : la reprise revient sur les accords de l’impro, avec le temps de changer de place, et chacun invente autant', () => {
  for (const g of GRILLES) {
    const d = deroulerDuel(g);
    d.echanges.forEach((e, i) => {
      assert.deepEqual(symboles(d, e.parade), symboles(d, e.impro), g.id);
      assert.ok(((e.souffle.fin - e.souffle.debut) * 60) / Math.min(100, g.tempo) >= 5, `${g.id} : trop court pour changer de place`);
      assert.equal(d.echanges[i + 1]?.impro.debut ?? d.finale, (e.verdict ?? e.parade).fin);
      if (i) assert.equal(e.auteur, 1 - d.echanges[i - 1].auteur, 'celui qui est au piano commence');
    });
    const part = (j) => d.echanges.filter((e) => e.auteur === j && !e.solo).reduce((s, e) => s + e.impro.mesures, 0);
    assert.equal(part(0), part(1));
  }
});

test('duel d’impro : celui qui rejoue mieux gagne, de chaque côté ; à jeu égal, égalité', () => {
  const bon = { inventer, rejouer };
  const sourd = { inventer };
  for (const g of GRILLES) {
    assert.equal(dueler(new DuelImpro(g), [bon, sourd]).gagne, true, g.id);
    assert.equal(dueler(new DuelImpro(g), [sourd, bon]).gagne, false, g.id);
  }
  assert.equal(dueler(new DuelImpro(grille('conquete')), [{}, {}]).gagne, 'egalite');
  const muet = { rejouer };
  assert.equal(dueler(new DuelImpro(grille('conquete')), [bon, muet]).gagne, true, 'il faut inventer aussi');
});

test('duel d’impro : marteler ne donne rien à rejouer, et une pause recommence le tour', () => {
  const marteler = { inventer: (d, t) => { if (t % 0.25 === 0) d.note([60, 62][(t * 4) % 2 ? 1 : 0], t); }, rejouer };
  assert.equal(dueler(new DuelImpro(grille('conquete')), [{ inventer, rejouer }, marteler]).gagne, true);
  const d = new DuelImpro(grille('conquete'));
  d.avancer(0);
  for (let t = 0; t < 8; t += 1) inventer(d, t);
  d.avancer(8.5);
  assert.equal(d.phase, 'souffle');
  assert.ok(d.motif.length >= 6 && d.equilibre > 0);
  d.reprendre();
  assert.deepEqual([d.phase, d.equilibre, d.motif.length, d.joueur], ['impro', 0, 0, 0]);
});

test('duel d’impro : un solo chacun, le mieux noté avance, et des solos pareils font égalité', () => {
  const duel = (a, b) => {
    const verdicts = [];
    const d = new DuelImpro(grille('conquete'), { tours: [{ solo: 4 }], signaler: (e) => e.type === 'verdict' && verdicts.push(e) });
    const { impro, parade, verdict } = d.echange;
    d.avancer(impro.debut);
    jouerAir(d, impro.debut, a);
    d.avancer(impro.fin + 0.5);
    assert.deepEqual([d.phase, d.joueur, d.libre], ['souffle', 1, false]);
    d.note(60, impro.fin + 1); // essayer une touche en changeant de place ne compte pas
    d.avancer(parade.debut);
    assert.ok(d.libre);
    jouerAir(d, parade.debut, b);
    d.avancer(parade.fin + 0.5);
    assert.equal(d.phase, 'verdict');
    d.avancer(verdict.fin);
    return [d.gagne, verdicts[0].gagnant, ...verdicts[0].notes];
  };
  const faible = AIR.map(([t], i) => [t, 60 + (i % 2)]);
  assert.deepEqual(duel(AIR, faible).slice(0, 2), [true, 0]);
  assert.deepEqual(duel(faible, AIR).slice(0, 2), [false, 1]);
  assert.deepEqual(duel(AIR, AIR).slice(0, 2), ['egalite', null]);
});

test('impro : une bonne note plaquée avec d’autres pare, dans n’importe quel ordre ; taper partout, non', () => {
  const parerAvec = (ajouts) => {
    const c = new CombatImpro(grille('conquete'));
    const { parade } = c.echange;
    c.avancer(parade.debut);
    c.attendues = [{ t: 0, midi: 64, duree: 1, faite: false }, { t: 0.5, midi: 67, duree: 1, faite: false }, { t: 1, midi: 72, duree: 1, faite: false }];
    for (const n of c.attendues) ajouts.map((d) => n.midi + d).sort((a, b) => a - b).forEach((m, i) => c.note(m, parade.debut + n.t + 0.01 * i));
    return c.partRejouee;
  };
  for (const ajouts of [[0], [0, 4], [0, -3], [0, 7], [0, 12], [0, 1], [-12, 0, 3, 7], [-24, -12, -5, 0, 4, 9]]) assert.equal(parerAvec(ajouts), 1, String(ajouts));
  assert.equal(parerAvec([-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5]), 0);
  assert.equal(parerAvec([-1, 1]), 0, 'sans la bonne note, ce sont des fautes');
});

test('impro : une note entendue trop tôt dans un accord peut encore être jouée au bon moment', () => {
  const c = new CombatImpro(grille('conquete'));
  const { parade } = c.echange;
  c.avancer(parade.debut);
  c.attendues = [{ t: 0, midi: 60, duree: 1, faite: false }, { t: 1, midi: 64, duree: 1, faite: false }];
  for (const [m, t] of [[64, 0.1], [60, 0.12], [64, 1]]) c.note(m, parade.debut + t);
  assert.equal(c.partRejouee, 1);
});

test('impro : dans un accord, une note étrangère est portée par les autres ; en duel, l’accord compte surtout par le haut', () => {
  const c = new CombatImpro(grille('conquete')); // la mineur
  const { impro } = c.echange;
  c.avancer(impro.debut);
  for (const m of [66, 69, 73]) c.note(m, impro.debut + 0.01 * (m - 66));
  assert.ok(c.jouees.every((n) => n.genre), 'aucune ne glisse');
  const d = new DuelImpro(grille('conquete'));
  const { impro: i, parade } = d.echange;
  d.avancer(i.debut);
  for (const [t, ...l] of [[0, 60, 64, 69], [2, 57, 64, 72], [4, 62, 65, 69], [6, 60, 65, 72]]) l.forEach((m, k) => d.note(m, i.debut + t + 0.02 * k));
  d.avancer(i.fin + 0.5);
  assert.equal(d.motif.length, 12);
  d.avancer(parade.debut);
  for (const [t, m] of [[0, 69], [2, 72], [4, 69], [6, 72]]) d.note(m, parade.debut + t);
  assert.ok(d.partRejouee > 0.59, 'la mélodie seule vaut déjà plus de la moitié');
  for (const [t, ...l] of [[0, 60, 64], [2, 57, 64], [4, 62, 65], [6, 60, 65]]) for (const m of l) d.note(m, parade.debut + t + 0.03);
  assert.equal(Math.round(d.partRejouee * 100), 100);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { prevoir, etoilesContinues, ampleurDe, dureeS, rageDe, orEndormi, rangDe, recommencer, BOUTIQUE, Combat, GENRES, MONSTRES, OR_ETOILE, OR_REJOUER, PARFAIT_MS, SERIE_SPECIALE, TENUE_MIN_MS, acheter, activer, attirail, butin, fusionnerHeros, heros, monstreDe, objet, porter, rang, OR_DUEL, defis, duel, ecrireTrace, garderTrace, lireTrace, scoreTrace, cleChant, etaler, etatRegion, partGagnee, gainPossible } from '../src/aventure.js';
import { fusionner, canonique } from '../src/synchro.js';

const joueur = (h) => ({ id: 'a', nom: 'Léa', avatar: '🦊', lecons: {}, morceaux: {}, ...(h ? { heros: h } : {}) });
const JOUR = 86400000;
const MIDI = new Date(2026, 11, 24, 12).getTime();

test('monstre : toujours le même pour un morceau, plus coriace avec le niveau', () => {
  assert.deepEqual(monstreDe('clair', 1), monstreDe('clair', 1));
  for (const n of [1, 2, 3]) assert.ok(MONSTRES[n - 1].some(([d]) => d === monstreDe('joie', n).dessin));
  assert.ok(MONSTRES[0].some(([d]) => d === monstreDe('imp-x', undefined).dessin));
  assert.ok(MONSTRES[2].some(([d]) => d === monstreDe('x', 9).dessin));
});

test('combat doux : la vie du monstre descend avec les bonnes notes, on ne peut pas perdre', () => {
  const c = new Combat(16);
  for (let i = 1; i < SERIE_SPECIALE; i++) assert.deepEqual(c.coup(300), { mot: 'parfait', special: false, degats: 10 + i, tenir: false });
  assert.deepEqual(c.coup(), { mot: 'parfait', special: true, degats: 36, tenir: false });
  assert.equal(c.vie, 0.5);
  for (let i = 0; i < 50; i++) assert.equal(c.erreur(), 0);
  assert.deepEqual([c.serie, c.perdu, c.meilleure], [0, false, 8]);
  assert.equal(new Combat(0).vie, 1);
});

test('combat féroce : la ligne part du centre, le moment compte, les erreurs la ramènent vers le héros, on peut perdre', () => {
  const c = new Combat(20, true);
  assert.equal(c.equilibre, 0);
  assert.equal(c.coup(PARFAIT_MS, 1000).mot, 'parfait');
  const pas = c.equilibre;
  assert.ok(Math.abs(pas - 1 / 18) < 1e-9);
  assert.equal(c.coup(-PARFAIT_MS - 1, 1000).mot, 'tot');
  const tard = c.coup(200, 1000);
  assert.deepEqual([tard.mot, tard.degats], ['tard', 9]);
  assert.ok(Math.abs(c.equilibre - 2.4 * pas) < 1e-9, 'une note décalée pousse moins');
  assert.ok(c.erreur() > 0);
  assert.ok(Math.abs(c.equilibre - (2.4 * pas - 0.2)) < 1e-9);
  assert.equal(c.serie, 0);
  for (let i = 0; i < 5; i++) c.erreur();
  assert.deepEqual([c.equilibre, c.perdu], [-1, true]);
  // Un sans-faute accule le monstre avant la fin, sans dépasser le bout.
  const d = new Combat(20, true);
  for (let i = 0; i < 20; i++) { d.coup(0, 1000); d.relache(1000, 1000, true); }
  assert.deepEqual([d.equilibre, d.perdu, d.meilleure], [1, false, 20]);
  // Sept notes justes sur dix : on tient jusqu'au bout. Une sur deux : on perd en route.
  const jouer = (bonnes, sur) => { const x = new Combat(60, true); for (let i = 0; i < 60 && !x.perdu; i++) if (i % sur < bonnes) x.coup(); else x.erreur(); return x.perdu; };
  assert.deepEqual([jouer(8, 10), jouer(1, 2)], [false, true]);
  assert.equal(new Combat(4, true).recul, 0.25);
});

test('coup critique : rare, il se charge avec des notes parfaites et demande une attaque très juste', async () => {
  const { CRITIQUE_MS, CHARGE_CRITIQUE } = await import('../src/aventure.js');
  const c = new Combat(100, true);
  const mots = (n, ecart = 0, duree = 100) => Array.from({ length: n }, () => c.coup(ecart, duree).mot);
  assert.deepEqual(mots(CHARGE_CRITIQUE), Array(CHARGE_CRITIQUE).fill('parfait'), 'pas de critique sans charge');
  assert.equal(c.coup(CRITIQUE_MS + 1, 100).mot, 'parfait', 'chargé, mais pas assez juste');
  const coup = c.coup(-CRITIQUE_MS, 100);
  assert.equal(coup.mot, 'critique');
  assert.equal(c.coup(0, 100).mot, 'parfait', 'la charge est vidée');
  // Un joueur parfait : au plus un critique toutes les cinq notes.
  const tous = mots(50);
  assert.equal(tous.filter((m) => m === 'critique').length, 10);
  // Une note décalée ou une erreur vide la charge.
  c.erreur(); mots(CHARGE_CRITIQUE); c.coup(200, 100);
  assert.equal(c.coup(0, 100).mot, 'parfait');
  c.erreur(); mots(CHARGE_CRITIQUE); c.erreur();
  assert.equal(c.coup(0, 100).mot, 'parfait');
  // Note longue : le critique attend un bon relâchement.
  const longue = {};
  c.erreur(); mots(CHARGE_CRITIQUE);
  assert.deepEqual([c.coup(0, 1000, longue).mot, c.relache(1000, 1000, true, longue).mot], ['parfait', 'critique']);
  assert.equal(c.relache(1000, 1000, true, longue).mot, 'tenue', 'une seule fois');
  c.erreur(); mots(CHARGE_CRITIQUE);
  c.coup(0, 1000, longue);
  assert.equal(c.relache(100, 1000, true, longue).mot, 'court');
  // En combat doux, jamais de critique.
  const doux = new Combat(20);
  assert.ok(Array.from({ length: 20 }, () => doux.coup(0, 100).mot).every((m) => m === 'parfait'));
});

test('combat féroce : la durée compte, attaque et relâchement au bon moment', () => {
  const c = new Combat(20, true);
  const longue = c.coup(0, 1000);
  assert.deepEqual([longue.mot, longue.tenir], ['parfait', true]);
  const avant = c.equilibre;
  assert.deepEqual(c.relache(500, 1000, true), { mot: 'court', degats: 0 });
  assert.deepEqual(c.relache(1700, 1000, true), { mot: 'long', degats: 0 });
  assert.equal(c.equilibre, avant, 'une note mal tenue n’enlève rien');
  assert.equal(c.relache(1600, 1000, true).mot, 'tenue');
  assert.ok(Math.abs(c.equilibre - 2 * avant) < 1e-9);
  assert.deepEqual(c.relache(900, 1000, false), { mot: 'tenue', degats: 6 });
  // Note courte : seule l'attaque est jugée.
  const courte = c.coup(10, TENUE_MIN_MS - 1);
  assert.deepEqual([courte.mot, courte.tenir, courte.degats], ['parfait', false, 18]);
  assert.equal(c.coup(150, 100).mot, 'tard');
  // En combat doux, rien à tenir.
  assert.equal(new Combat(8).coup(0, 2000).tenir, false);
});

test('butin : rien sans le mode, chaque nouvelle étoile rapporte, rejouer rapporte un peu une fois par jour', () => {
  const p = joueur();
  assert.deepEqual(butin(p, 'clair', 3, true, MIDI), { or: 0, monte: null, tresor: null, libere: null, missions: [] });
  assert.equal(p.heros, undefined);
  activer(p, true, MIDI);
  assert.equal(butin(p, 'clair', 0, true, MIDI).or, 0);
  assert.equal(butin(p, 'clair', 2, true, MIDI).or, 2 * OR_ETOILE[0]);
  assert.equal(butin(p, 'clair', 2, true, MIDI).or, 0, 'déjà battu aujourd’hui');
  assert.equal(butin(p, 'clair', 3, true, MIDI).or, OR_ETOILE[0]);
  assert.equal(butin(p, 'clair', 1, true, MIDI + JOUR).or, OR_REJOUER[0]);
  assert.deepEqual([p.heros.or, p.heros.gagne, p.heros.pleins.clair], [14, 14, 3]);
});

test('butin : le combat doux rapporte la moitié, compté à part du combat féroce', () => {
  const p = joueur({ actif: true });
  assert.equal(butin(p, 'joie', 3, false, MIDI).or, 1.5 * OR_ETOILE[0]);
  assert.equal(butin(p, 'joie', 2, true, MIDI).or, 2 * OR_ETOILE[0], 'le combat féroce reste à gagner');
  assert.equal(butin(p, 'joie', 3, false, MIDI).or, 0);
  assert.deepEqual([p.heros.demis, p.heros.pleins, p.heros.or], [{ joie: 3 }, { joie: 2 }, 14]);
});

test('rang : monte avec l’or gagné, et le butin l’annonce', () => {
  assert.equal(rang(0).nom, 'Apprenti');
  assert.deepEqual([rang(50).suivant.manque, rang(50).suivant.part], [50, 0.5]);
  assert.equal(rang(10000, 6).suivant, null);
  const p = joueur({ actif: true, or: 5, gagne: 97 });
  assert.equal(butin(p, 'a', 1, true, MIDI).monte.nom, 'Aventurier');
  assert.equal(butin(p, 'b', 1, true, MIDI).monte, null);
});

test('aventure reçue d’ailleurs : ce qui est étrange est corrigé', () => {
  assert.deepEqual(heros(joueur({ actif: 'oui', or: -4, gagne: 'x', objets: ['dague', 'licorne'], porte: { arme: 'dague' }, battus: { a: 1, b: 'z' }, modif: 3.7 })), { actif: false, or: 0, gagne: 0, battus: { a: 1 }, pleins: {}, demis: {}, objets: [], porte: {}, traces: {}, duels: {}, revers: {}, vus: {}, boss: {}, quetes: {}, fois: {}, modif: 3 });
  assert.deepEqual(heros({}), { actif: false, or: 0, gagne: 0, battus: {}, pleins: {}, demis: {}, objets: [], porte: {}, traces: {}, duels: {}, revers: {}, vus: {}, boss: {}, quetes: {}, fois: {}, modif: 0 });
});

test('deux appareils : l’or ne se perd pas, le dernier choix d’activer gagne, l’ordre ne compte pas', () => {
  const ici = joueur({ actif: true, or: 30, gagne: 50, battus: { a: 20261224 }, pleins: { a: 2 }, demis: { a: 3 }, modif: 10 });
  const ailleurs = joueur({ actif: false, or: 10, gagne: 10, battus: { a: 20261223, b: 20261222 }, pleins: { a: 3, b: 1 }, modif: 20 });
  const f = fusionnerHeros(ici, ailleurs).heros;
  assert.deepEqual(f, { actif: false, or: 50, gagne: 50, battus: { a: 20261224, b: 20261222 }, pleins: { a: 3, b: 1 }, demis: { a: 3 }, objets: [], porte: {}, traces: {}, duels: {}, revers: {}, vus: {}, boss: {}, quetes: {}, fois: {}, modif: 20 });
  assert.deepEqual(fusionnerHeros(ailleurs, ici).heros, f);
  assert.deepEqual(fusionnerHeros(joueur(), joueur()), {});
  assert.equal(fusionnerHeros(joueur(), ici).heros.or, 50);
  // Un réglage changé plus tard sur un appareil sans aventure n'efface pas l'or.
  const a = fusionner('profil', { ...ici, modif: 1 }, { ...joueur(), modif: 99, notes: 'lettres' });
  assert.deepEqual([a.notes, a.heros.or], ['lettres', 50]);
  assert.equal(canonique(a), canonique(fusionner('profil', { ...joueur(), modif: 99, notes: 'lettres' }, { ...ici, modif: 1 })));
  assert.equal('heros' in fusionner('profil', joueur(), joueur()), false);
});

test('aventure venue du réseau : vérifiée avant d’être gardée', async () => {
  const { verifier } = await import('../src/synchro.js');
  assert.deepEqual(verifier('profil', 'a', JSON.stringify(joueur({ actif: true, or: 'beaucoup', gagne: 12 }))).heros, { actif: true, or: 12, gagne: 12, battus: {}, pleins: {}, demis: {}, objets: [], porte: {}, traces: {}, duels: {}, revers: {}, vus: {}, boss: {}, quetes: {}, fois: {}, modif: 0 });
  assert.equal('heros' in verifier('profil', 'a', JSON.stringify(joueur())), false);
});

test('boutique : chaque objet a un genre connu et un prix, sans doublon', () => {
  assert.equal(new Set(BOUTIQUE.map((o) => o.id)).size, BOUTIQUE.length);
  for (const o of BOUTIQUE) assert.ok(GENRES.some(([g]) => g === o.genre) && (o.prix > 0 || o.saison) && o.dessin && o.nom, o.id);
  for (const [g] of GENRES) assert.ok(BOUTIQUE.some((o) => o.genre === g), g);
});

test('boutique : acheter dépense l’or sans faire perdre de rang, l’objet est mis, on peut l’enlever et le remettre', () => {
  const p = joueur({ actif: true, gagne: 120 });
  assert.equal(heros(p).or, 120);
  assert.equal(acheter(p, 'hache', MIDI), false, 'il faut d’abord la dague');
  assert.equal(acheter(p, 'dague', MIDI), true);
  assert.equal(acheter(p, 'hache', MIDI), true);
  assert.deepEqual([p.heros.or, p.heros.gagne, p.heros.objets, p.heros.porte], [10, 120, ['dague', 'hache'], { arme: 'hache' }]);
  assert.equal(rang(p.heros.gagne).nom, 'Aventurier');
  assert.equal(acheter(p, 'hache'), false, 'déjà achetée');
  assert.equal(acheter(p, 'arc'), false, 'pas assez d’or');
  assert.equal(acheter(p, 'licorne'), false);
  assert.equal(porter(p, 'dague'), true);
  assert.deepEqual(attirail(p), { dessins: ['🗡️'], bonus: 1, teintes: null, element: null, pouvoirs: { force: 0.05, charge: -1 }, aides: { pare: '🐾', releve: '🐾', attaque: null }, eclats: [] });
  assert.equal(porter(p, 'hache'), true);
  assert.equal(attirail(p).bonus, objet('hache').bonus);
  assert.equal(porter(p, 'hache'), true);
  assert.deepEqual(attirail(p), { dessins: [], bonus: 0, teintes: null, element: null, pouvoirs: {}, aides: { pare: '🐾', releve: '🐾', attaque: null }, eclats: [] });
  assert.equal(porter(p, 'arc'), false, 'pas achetée');
  assert.equal(new Combat(8, true, 3).coup(0, 0).degats, 20);
  // Le butin suivant s'ajoute à l'or qui reste ; le rang ne multiplie pas les morceaux faciles.
  assert.equal(butin(p, 'x', 3, true, MIDI).or, 12);
  assert.deepEqual([p.heros.or, p.heros.gagne], [22, 132]);
});

test('boutique entre deux appareils : les achats s’additionnent, l’or reste juste, rien de louche n’est gardé', () => {
  const ici = joueur({ actif: true, gagne: 200, objets: ['hache'], porte: { arme: 'hache' }, modif: 10 });
  const ailleurs = joueur({ actif: true, gagne: 150, objets: ['feu', 'souris'], porte: { notes: 'feu', compagnon: 'souris' }, modif: 20 });
  const f = fusionnerHeros(ici, ailleurs).heros;
  assert.deepEqual([f.gagne, f.or, f.objets, f.porte], [200, 10, ['feu', 'hache', 'souris'], { arme: 'hache', compagnon: 'souris', notes: 'feu' }]);
  assert.deepEqual(fusionnerHeros(ailleurs, ici).heros, f);
  assert.deepEqual(attirail({ heros: f }), { dessins: ['🪓', '🐭'], bonus: 3, teintes: objet('feu').teintes, element: 'feu', pouvoirs: { force: 0.1, tenue: 0.5, pardons: 1 }, aides: { pare: '🐭', releve: '🐾', attaque: null }, eclats: [] });
  // Des objets que l'or gagné ne peut pas payer, ou portés sans être achetés : écartés.
  const triche = heros(joueur({ gagne: 50, objets: ['couronne', 'bouclier', 'bouclier'], porte: { armure: 'couronne', arme: 'bouclier' } }));
  assert.deepEqual([triche.objets, triche.or, triche.porte], [['bouclier'], 10, {}]);
});

test('trace d’un combat : un caractère par note, relue sans perte utile', () => {
  const c = new Combat(4, true);
  const [a, b, d, e] = [{}, {}, {}, {}];
  c.coup(0, 1000, a); c.relache(1000, 1000, true, a); // parfaite et bien tenue : 2
  c.coup(200, 1000, b); // en retard : 0,7
  c.coup(0, 100, d); // courte et parfaite : 1,5
  const s = c.trace([a, b, d, e]);
  assert.equal(s, '8360');
  assert.deepEqual(lireTrace(s), [2, 0.75, 1.5, 0]);
  assert.equal(scoreTrace(s), 43);
  assert.equal(ecrireTrace([99]), 'z');
});

test('défis : la meilleure trace est gardée, on affronte celles des autres, un duel gagné paie une fois', () => {
  const lea = { ...joueur({ actif: true }), id: 'lea' };
  assert.equal(garderTrace(lea, 'clair', '4444', 100, MIDI), true);
  assert.equal(garderTrace(lea, 'clair', '4440', 100, MIDI), false, 'moins bonne');
  assert.equal(garderTrace(lea, 'clair', 'pas une trace !', 100), false);
  assert.equal(garderTrace(joueur(), 'clair', '4444', 100), false, 'hors aventure');
  const moi = joueur({ actif: true });
  let liste = defis(moi, [lea, joueur()]);
  assert.deepEqual(liste.map((d) => [d.de.id, d.id, d.score, d.mien, d.battu]), [['lea', 'clair', 40, 0, false]]);
  assert.deepEqual(duel(moi, 'lea', 'clair', 40, 40, MIDI), { gagne: false, or: 0 }, 'égalité : le fantôme garde son titre');
  assert.deepEqual(duel(moi, 'lea', 'clair', 55, 40, MIDI), { gagne: true, or: OR_DUEL });
  assert.deepEqual(duel(moi, 'lea', 'clair', 60, 40, MIDI), { gagne: true, or: 0 });
  assert.deepEqual([moi.heros.or, moi.heros.duels], [OR_DUEL, { 'lea|clair': 60 }]);
  garderTrace(moi, 'clair', '8888', 100, MIDI);
  liste = defis(moi, [lea]);
  assert.deepEqual([liste[0].mien, liste[0].battu], [80, true]);
});

test('défis entre deux appareils : la meilleure trace et les duels gagnés restent, les traces louches sont écartées', () => {
  const ici = joueur({ actif: true, gagne: 15, traces: { clair: { s: '44', v: 100 }, joie: { s: '8', v: 80 } }, duels: { 'lea|clair': 50 }, modif: 5 });
  const ailleurs = joueur({ actif: true, traces: { clair: { s: '88', v: 90 }, vent: { s: '4', v: 100 } }, modif: 9 });
  const f = fusionnerHeros(ici, ailleurs).heros;
  assert.deepEqual(f.traces, { clair: { s: '88', v: 90 }, joie: { s: '8', v: 80 }, vent: { s: '4', v: 100 } });
  assert.deepEqual(f.duels, { 'lea|clair': 50 });
  assert.deepEqual(fusionnerHeros(ailleurs, ici).heros, f);
  assert.deepEqual(heros(joueur({ traces: { a: { s: 'ÉÉ', v: 100 }, b: { s: '44', v: 500 }, c: 'x', d: { s: '4', v: 100, autre: 1 } } })).traces, { d: { s: '4', v: 100 } });
});

test('jeu à deux : l’invitation voyage dans le profil et s’éteint après cinq minutes', async () => {
  const { ouvrirSalon, fermerSalon, salonPourMoi, SALON_MS } = await import('../src/aventure.js');
  const lea = { id: 'lea', heros: { actif: true, gagne: 40 } };
  const tom = { id: 'tom', heros: { actif: true } };
  const jeu = { avec: 'tom', genre: 'offre', texte: '{"type":"offer","sdp":"v=0"}', id: 'clair', vitesse: 100, mode: 'coop' };
  assert.equal(ouvrirSalon(lea, { ...jeu, mode: 'triche' }, 1000), false);
  assert.equal(ouvrirSalon(lea, jeu, 1000), true);
  assert.equal(heros(lea).gagne, 40, 'le reste du héros ne bouge pas');
  assert.equal(salonPourMoi(tom, [lea, tom], 'offre', 2000).de, lea);
  assert.equal(salonPourMoi(tom, [lea, tom], 'reponse', 2000), null);
  assert.equal(salonPourMoi(lea, [lea, tom], 'offre', 2000), null, 'pas pour moi-même');
  assert.equal(salonPourMoi(tom, [lea, tom], 'offre', 1000 + SALON_MS + 1), null);
  // Deux appareils : l'invitation la plus récente l'emporte.
  const vieux = { id: 'lea', heros: { actif: true, gagne: 40, modif: 5 } };
  assert.equal(fusionnerHeros(vieux, lea).heros.salon.texte, jeu.texte);
  assert.equal(fusionnerHeros(lea, vieux).heros.salon.texte, jeu.texte);
  const copie = structuredClone(lea);
  fermerSalon(lea, 3000);
  assert.equal(heros(lea).salon, undefined);
  assert.equal(salonPourMoi(tom, [lea, tom], 'offre', 3000), null);
  assert.equal(fusionnerHeros(copie, lea).heros.salon, undefined, 'une invitation fermée ne revient pas d’un autre appareil');
  assert.equal(ouvrirSalon(lea, jeu, 4000), true);
  assert.equal(fusionnerHeros(copie, lea).heros.salon.t, 4000);
});

test('pouvoirs des objets : ils changent le combat contre le monstre, pas le pointage d’un duel', async () => {
  const { reunirPouvoirs, CHARGE_CRITIQUE } = await import('../src/aventure.js');
  // Chaque objet de combat a un pouvoir et le dit ; les couleurs disent qu'elles sont pour le style.
  for (const o of BOUTIQUE) { assert.ok(o.effet?.length > 10, o.id); assert.equal(!!o.pouvoir, o.genre !== 'notes', o.id); }
  assert.deepEqual(reunirPouvoirs([{ charge: -1, special: 6 }, { recul: 0.8, pardons: 1 }, { recul: 0.5, special: 5, pardons: 1 }]), { charge: -1, special: 5, recul: 0.4, pardons: 2 });
  // Armure : la première faute est parée, les suivantes font moins mal.
  const nu = new Combat(20, true);
  const arme = new Combat(20, true, 0, { pardons: 1, recul: 0.5, chances: 1 });
  assert.equal(arme.erreur(), 0);
  assert.deepEqual([arme.aide, arme.equilibre], ['pare', 0]);
  assert.deepEqual([arme.erreur(), nu.erreur()], [6, 12]);
  assert.equal(arme.aide, null);
  assert.ok(Math.abs(arme.equilibre * 2 - nu.equilibre) < 1e-9);
  // Compagnon : relevé une fois quand il allait perdre, pas deux.
  for (let i = 0; i < 20 && arme.aide !== 'releve'; i++) arme.erreur();
  assert.deepEqual([arme.aide, arme.equilibre, arme.perdu], ['releve', -0.7, false]);
  for (let i = 0; i < 20; i++) arme.erreur();
  assert.equal(arme.perdu, true);
  // Dague : le critique vient plus tôt et pousse plus le monstre, mais le pointage reste celui du geste.
  const jouer = (pouvoirs) => { const c = new Combat(40, true, 0, pouvoirs); const mots = Array.from({ length: 12 }, () => c.coup(0, 100).mot); return { c, critiques: mots.filter((m) => m === 'critique').length }; };
  const [sans, avec] = [jouer({}), jouer({ charge: -2, special: 5, serie: 0.25, critique: 1, specialFort: 1 })];
  assert.ok(avec.critiques > sans.critiques);
  assert.ok(avec.c.equilibre > sans.c.equilibre);
  assert.equal(avec.c.score, sans.c.score, 'en duel, les objets ne comptent pas');
  assert.equal(avec.c.trace([]), sans.c.trace([]));
  // Hache : une note longue bien tenue pousse moitié plus.
  const [a, b] = [new Combat(20, true), new Combat(20, true, 0, { tenue: 0.5 })];
  for (const c of [a, b]) { c.coup(0, 1000); c.relache(1000, 1000, true); }
  assert.ok(Math.abs((b.equilibre - a.equilibre) - 0.5 * a.poussee) < 1e-9);
  assert.equal(a.score, b.score);
  // Souris : une pièce de plus par nouvelle étoile, en vrai combat seulement.
  const p = { id: 'x', heros: { actif: true, gagne: 280, objets: ['bouclier', 'casque', 'chapeau'], porte: { armure: 'chapeau' } } };
  assert.equal(butin(p, 'clair', 2, true, 1).or, 2 * (OR_ETOILE[0] + 1), 'le chapeau de barde trouve une pièce de plus par étoile');
  assert.equal(butin(p, 'joie', 2, false, 1).or, OR_ETOILE[0], 'un morceau facile ne suit pas le rang');
  // Le rang multiplie l'or : Apprenti 1, Aventurier 1,25, Chevalier 1,5, Légende 2.
  const or = (gagne) => butin({ id: 'y', heros: { actif: true, gagne } }, 'clair', 2, true, 1, { ...monstreDe('clair', 2), rangee: 1 }).or;
  assert.deepEqual([or(0), or(100), or(300), or(700)], [24, 30, 36, 48]);
  // Arbres : un objet ouvre le suivant, les meilleurs demandent un rang.
  const { verrou } = await import('../src/aventure.js');
  for (const o of BOUTIQUE) if (o.apres) { const avant = objet(o.apres); assert.ok(avant && avant.genre === o.genre && avant.prix < o.prix, o.id); }
  assert.equal(verrou(heros({ heros: { gagne: 900 } }), objet('lames')).apres.id, 'hache');
  assert.equal(verrou({ gagne: 250, objets: ['trident'] }, objet('marteau')).rang.nom, 'Chevalier');
  assert.equal(verrou({ gagne: 300, objets: ['trident'] }, objet('marteau')), null);
  assert.ok(CHARGE_CRITIQUE > 2);
});

test('images des monstres : chaque image existe, est légère et se trouve dans le cache hors ligne', async () => {
  const { IMAGES_MONSTRES, IMAGES_OBJETS, imageDe, imageObjet } = await import('../src/aventure.js');
  const fs = await import('node:fs');
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.ok(IMAGES_MONSTRES.length >= 33);
  assert.equal(imageObjet(objet('souris')), 'images/objets/souris.webp');
  assert.equal(imageObjet(objet('feu')), null);
  for (const chemin of [...IMAGES_MONSTRES, ...IMAGES_OBJETS]) {
    const taille = fs.statSync(new URL(`../${chemin}`, import.meta.url)).size;
    assert.ok(taille > 1000 && taille < 80000, `${chemin} : ${taille} octets`);
    assert.ok(sw.includes(`'${chemin.split('/').pop().replace('.webp', '')}'`), `${chemin} manque dans sw.js`);
  }
  const { COFFRES, REGIONS } = await import('../src/aventure.js');
  const { BOSS } = await import('../src/boss-impro.js');
  for (const chemin of [...COFFRES, BOSS.image, ...REGIONS.map((r) => r.image)]) {
    assert.ok(fs.statSync(new URL(`../${chemin}`, import.meta.url)).size < 80000, chemin);
    assert.ok(sw.includes(`'${chemin.split('/').pop().replace('.webp', '').replace('region-', '')}'`), `${chemin} manque dans sw.js`);
  }
  assert.equal(imageDe('🦂'), 'images/monstres/scorpion.webp');
  assert.equal(imageDe('🐸'), 'images/monstres/roi-crapaud.webp');
  assert.equal(imageDe('🎁'), null, 'sans image, le dessin reste');
  assert.equal(monstreDe('clair', 1).image, imageDe(monstreDe('clair', 1).dessin));
});

test('faiblesses : chaque monstre craint un élément, et les notes de cet élément frappent plus fort', async () => {
  const { ELEMENTS, FAIBLESSE, bestiaire } = await import('../src/aventure.js');
  const tous = bestiaire().flat();
  assert.equal(tous.length, MONSTRES.flat().length);
  for (const m of tous) { assert.ok(ELEMENTS[m.faiblesse], m.nom); assert.ok(m.tresor.length > 2, m.nom); }
  assert.equal(new Set(tous.map((m) => m.tresor)).size, tous.length, 'un trésor différent par monstre');
  for (const e of Object.keys(ELEMENTS)) assert.ok(tous.filter((m) => m.faiblesse === e).length >= 4, `assez de monstres craignent ${e}`);
  for (const e of Object.keys(ELEMENTS)) assert.equal(objet(e).element, e);
  const m = monstreDe('clair', 2);
  assert.equal(m.rangee, 1);
  assert.ok(tous.some((b) => b.dessin === m.dessin && b.faiblesse === m.faiblesse && b.tresor === m.tresor));
  // Même jeu, avec et sans la faiblesse : la ligne avance plus vite, le pointage ne change pas.
  const [sans, avec] = [new Combat(20, true), new Combat(20, true, 0, { faiblesse: FAIBLESSE })];
  for (const c of [sans, avec]) for (let i = 0; i < 6; i += 1) c.coup(0, 200, i);
  assert.ok(avec.equilibre > sans.equilibre * 1.15);
  assert.equal(avec.score, sans.score);
  // En combat doux, la faiblesse ne change rien.
  const doux = new Combat(20, false, 0, { faiblesse: FAIBLESSE });
  doux.coup(0, 200, 1);
  assert.equal(doux.equilibre, new Combat(20).frapper(1) && doux.equilibre);
});

test('trésor rare : trois étoiles en vrai combat, une seule fois par monstre, et le bestiaire s’en souvient', async () => {
  const { OR_TRESOR } = await import('../src/aventure.js');
  const p = joueur();
  activer(p, true, MIDI);
  const m = monstreDe('clair', 1);
  // Deux étoiles : le monstre est noté, pas de trésor.
  assert.equal(butin(p, 'clair', 2, true, MIDI, m).tresor, null);
  assert.equal(heros(p).vus[m.dessin], 1);
  // Trois étoiles en combat doux : toujours pas.
  assert.equal(butin(p, 'clair', 3, false, MIDI, m).tresor, null);
  const avant = heros(p).gagne;
  const b = butin(p, 'clair', 3, true, MIDI, m);
  assert.deepEqual(b.tresor, { nom: m.tresor, or: OR_TRESOR[0] });
  assert.equal(b.or, OR_ETOILE[0] + OR_TRESOR[0]);
  assert.equal(heros(p).gagne, avant + b.or);
  assert.equal(heros(p).vus[m.dessin], 2);
  // Le même monstre sur un autre morceau ne redonne pas son trésor.
  assert.equal(butin(p, 'autre', 3, true, MIDI, m).tresor, null);
  assert.equal(heros(p).vus[m.dessin], 2);
  // Entre deux appareils, le trésor trouvé reste trouvé.
  const q = joueur();
  activer(q, true, MIDI - 5);
  assert.equal(fusionnerHeros(p, q).heros.vus[m.dessin], 2);
  assert.equal(fusionnerHeros(q, p).heros.vus[m.dessin], 2);
  // Sans monstre donné (ancien appel), rien ne change.
  assert.equal(butin(p, 'encore', 3, true, MIDI).tresor, null);
});

test('carte : la moitié des monstres fait sortir le boss, le battre en vrai combat libère la région une seule fois', async () => {
  const { REGIONS, OR_BOSS, RAGE_BOSS, bossDe, idBoss, etatRegion, ELEMENTS, rageDe } = await import('../src/aventure.js');
  assert.equal(new Set(REGIONS.map((r) => r.cle)).size, REGIONS.length);
  for (const r of REGIONS) { const b = bossDe(r.cle); assert.ok(ELEMENTS[b.faiblesse] && b.tresor && b.boss === r.cle && b.region === r.nom, r.nom); }
  assert.equal(bossDe('inconnue'), null);
  assert.ok(RAGE_BOSS > rageDe(3));
  const p = joueur();
  activer(p, true, MIDI);
  const ids = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(etatRegion(p, 'comptines', ids), { battus: 0, total: 5, seuil: 3, ouvert: false, libere: false });
  butin(p, 'a', 1, true, MIDI);
  butin(p, 'b', 1, false, MIDI);
  assert.equal(etatRegion(p, 'comptines', ids).ouvert, false);
  butin(p, 'c', 2, true, MIDI + JOUR);
  assert.equal(etatRegion(p, 'comptines', ids).ouvert, true);
  assert.equal(etatRegion(p, 'comptines', ['a']).seuil, 1);
  assert.equal(etatRegion(p, 'comptines', [...ids, 'x', 'y', 'z'], ids.length).seuil, 3, 'des morceaux ajoutés ne retardent pas le boss');
  const chef = bossDe('comptines');
  // En combat doux, le boss n'est pas vaincu pour de bon.
  assert.equal(butin(p, idBoss('comptines'), 2, false, MIDI + 2 * JOUR, chef).libere, null);
  assert.equal(etatRegion(p, 'comptines', ids).libere, false);
  const b = butin(p, idBoss('comptines'), 1, true, MIDI + 2 * JOUR, chef);
  assert.deepEqual(b.libere, { nom: 'Prairie des Comptines', or: OR_BOSS });
  assert.ok(b.missions.some((m) => m.nom === 'Une région libérée'));
  assert.equal(etatRegion(p, 'comptines', ids).libere, true);
  assert.equal(butin(p, idBoss('comptines'), 3, true, MIDI + 3 * JOUR, chef).libere, null);
  // Entre deux appareils, la région reste libérée.
  const q = joueur();
  activer(q, true, MIDI - 5);
  assert.equal(fusionnerHeros(q, p).heros.boss.comptines, 1);
});

test('missions : la chasse du jour et les quêtes sont payées une fois, dès qu’elles sont atteintes', async () => {
  const { OR_CHASSE, QUETES, missions } = await import('../src/aventure.js');
  const p = joueur();
  activer(p, true, MIDI);
  assert.deepEqual(missions(p, MIDI)[0], { nom: 'Chasse du jour : bats 3 monstres aujourd’hui', or: OR_CHASSE, fait: 0, sur: 3, reussie: false });
  assert.deepEqual(butin(p, 'm1', 1, true, MIDI).missions, []);
  butin(p, 'm2', 1, true, MIDI);
  assert.equal(missions(p, MIDI)[0].fait, 2);
  const b = butin(p, 'm3', 1, true, MIDI);
  assert.deepEqual(b.missions, [{ nom: 'Chasse du jour', or: OR_CHASSE }]);
  assert.equal(b.or, OR_ETOILE[0] + OR_CHASSE);
  assert.equal(missions(p, MIDI)[0].reussie, true);
  // Pas deux fois le même jour, mais de nouveau le lendemain.
  assert.deepEqual(butin(p, 'm4', 1, true, MIDI).missions, []);
  assert.equal(missions(p, MIDI + JOUR)[0].reussie, false);
  for (const id of ['n1', 'n2']) butin(p, id, 1, true, MIDI + JOUR);
  assert.deepEqual(butin(p, 'n3', 1, true, MIDI + JOUR).missions, [{ nom: 'Chasse du jour', or: OR_CHASSE }]);
  // Dixième monstre différent : la première quête.
  for (const id of ['o1', 'o2']) butin(p, id, 1, true, MIDI + 2 * JOUR);
  const dix = butin(p, 'o3', 1, true, MIDI + 2 * JOUR);
  assert.deepEqual(dix.missions.map((m) => m.nom), ['Chasse du jour', '10 monstres battus']);
  assert.equal(heros(p).quetes.m10, 1);
  const suite = missions(p, MIDI + 2 * JOUR).find((m) => m.nom.includes('monstres battus'));
  assert.deepEqual([suite.nom, suite.fait, suite.sur, suite.reussie], ['25 monstres battus', 10, 25, false]);
  assert.ok(QUETES.every(([g, n, prix]) => 'mtr'.includes(g) && n > 0 && prix > 0));
  // L'or gagné reste juste, et la chasse suit d'un appareil à l'autre.
  const q = joueur();
  activer(q, true, MIDI - 5);
  const f = fusionnerHeros(q, p).heros;
  assert.equal(f.chasse, heros(p).chasse);
  assert.equal(f.quetes.m10, 1);
});

test('voix contre piano : le combat s’étale sur un autre nombre de notes sans changer son total', () => {
  const forces = [1, 2, 0, 1.5];
  for (const n of [1, 3, 4, 11]) assert.ok(Math.abs(etaler(forces, n).reduce((a, b) => a + b, 0) - 4.5) < 1e-9);
  assert.deepEqual(etaler(forces, 4), forces);
  assert.equal(partGagnee(forces, 0.5), 3);
  assert.equal(partGagnee(forces, 2), 4.5);
});

test('carte : un monstre battu en chantant compte pour sa région, une seule fois', () => {
  const p = joueur({ actif: true, pleins: { clair: 2, [cleChant('clair')]: 3 }, demis: { [cleChant('jacques')]: 1 } });
  assert.equal(etatRegion(p, 'comptines', ['clair', 'jacques', 'maman']).battus, 2);
});

test('or : la difficulté et la vitesse paient, rejouer rapporte de moins en moins', () => {
  const p = joueur();
  activer(p, true, MIDI);
  const [facile, moyen, avance] = [1, 2, 3].map((n) => ({ ...monstreDe('clair', n), rangee: n - 1 }));
  assert.ok(OR_ETOILE[2] >= 6 * OR_ETOILE[0], 'un morceau avancé vaut bien plus');
  assert.equal(butin(p, 'f', 1, true, MIDI, facile).or, OR_ETOILE[0]);
  assert.equal(butin(p, 'm', 1, true, MIDI, moyen).or, OR_ETOILE[1]);
  // À moitié vitesse, la moitié de l'or ; le reste vient en le refaisant au tempo, et un peu plus au-delà.
  const q = joueur();
  activer(q, true, MIDI);
  assert.equal(butin(q, 'a', 2, true, MIDI, avance, 0.5).or, OR_ETOILE[2]);
  assert.equal(butin(q, 'a', 2, true, MIDI, avance, 1).or, OR_ETOILE[2]);
  assert.equal(butin(q, 'a', 2, true, MIDI, avance, 1.2).or, 0.4 * OR_ETOILE[2]);
  assert.equal(butin(q, 'a', 2, true, MIDI, avance, 3).or, 0, 'pas plus que la vitesse maximale');
  // Cinquante jours sur le même morceau : presque rien, puis rien.
  const paies = Array.from({ length: 50 }, (_, i) => butin(q, 'a', 2, true, MIDI + (i + 1) * JOUR, avance, 1).or);
  assert.deepEqual(paies.slice(0, 5), [12, 6, 3, 1, 0]);
  assert.ok(paies.slice(4).every((or) => or === 0));
});

test('rangs : au-dessus de Légende il faut aussi libérer des régions ; le gain possible est annoncé', async () => {
  const { gainPossible, rangDe, RANGS, OR_TRESOR } = await import('../src/aventure.js');
  assert.equal(rang(2500).nom, 'Légende');
  assert.deepEqual([rang(2500).suivant.nom, rang(2500).suivant.manque, rang(2500).suivant.regions, rang(2500).suivant.part], ['Champion', 0, 1, 1]);
  assert.equal(rang(2500, 1).nom, 'Champion');
  assert.equal(rang(100000, 2).nom, 'Champion');
  assert.equal(rang(10000, 6).nom, 'Mythe');
  assert.equal(rangDe(heros(joueur({ gagne: 3000, boss: { ici: 1, noel: 1, ailleurs: 1 } }))).nom, 'Paladin');
  for (const o of BOUTIQUE) assert.ok((o.rang ?? 0) < RANGS.length, o.nom);
  const p = joueur();
  activer(p, true, MIDI);
  const annonce = gainPossible(p, 'clair', 3);
  assert.equal(annonce, Math.round(3.6 * OR_ETOILE[2]) + OR_TRESOR[2]);
  assert.equal(butin(p, 'clair', 3, true, MIDI, monstreDe('clair', 3), 1.2).or, annonce);
  assert.equal(gainPossible(p, 'clair', 3), 0);
});

test('recommencer à zéro : tout repart, les défis restent, et un vieil appareil ne ramène rien', () => {
  const plein = () => joueur({ actif: true, gagne: 900, pleins: { a: 3.6, b: 3 }, demis: { c: 2 }, objets: ['dague'], porte: { arme: 'dague' }, battus: { a: 20261224 }, vus: { x: 2 }, boss: { ici: 1 }, quetes: { m10: 1 }, fois: { a: 3 }, rubans: { a: 40 }, chasse: 202612243, duels: { 'p2|a': 100 }, traces: { a: { s: '444', v: 100 } }, modif: 50 });
  const p = plein();
  recommencer(p, 1000);
  const h = heros(p);
  assert.deepEqual([h.or, h.gagne, h.objets, h.pleins, h.demis, h.vus, h.boss, h.quetes, h.fois, h.rubans, h.chasse], [0, 0, [], {}, {}, {}, {}, {}, {}, undefined, undefined]);
  assert.deepEqual([h.actif, rangDe(h).numero, h.duels, h.traces.a.s], [true, 0, { 'p2|a': 100 }, '444']);
  // L'autre appareil a encore tout, et y a même joué plus tard.
  const vieux = plein(); vieux.heros.modif = 5000; vieux.heros.duels.z = 5;
  const f = fusionnerHeros(p, vieux).heros;
  assert.deepEqual([f.gagne, f.objets, f.pleins, f.boss, f.depart, f.duels.z], [0, [], {}, {}, 1000, 5]);
  assert.deepEqual(fusionnerHeros(vieux, p).heros, f);
  assert.deepEqual(fusionnerHeros({ heros: f }, vieux).heros, f, 'encore et encore');
  // Un morceau déjà réussi rapporte comme la première fois, sur les deux appareils sans se perdre.
  assert.ok(butin(p, 'a', 3, true, MIDI).or >= 3 * OR_ETOILE[0]);
  assert.equal(orEndormi(p, 'endormi-a', 3, 3).or, 15);
  assert.equal(orEndormi(p, 'endormi-a', 3, 3).or, 0);
  assert.equal(fusionnerHeros(p, vieux).heros.gagne, heros(p).gagne);
  // Recommencer deux fois, même avec une horloge en retard.
  recommencer(p, 10);
  assert.equal(heros(p).depart, 1001);
  assert.equal(fusionnerHeros(p, { heros: f }).heros.gagne, 0);
});

test('niveaux du chant : un niveau plus exigeant rapporte plus, et son fantôme se fait au même niveau', () => {
  const cle = cleChant('clair');
  const or = (niveau) => butin(joueur({ actif: true }), cle, 3, true, 1e12, null, 1, 1, niveau).or;
  assert.deepEqual([0, 1, 2].map(or), [1, 1.25, 1.5].map((x) => Math.round(3 * x * OR_ETOILE[0])));
  const p = joueur({ actif: true });
  butin(p, cle, 3, true, 1e12, null, 1, 1, 0);
  assert.equal(butin(p, cle, 3, true, 1e12, null, 1, 1, 2).or, Math.round(1.5 * OR_ETOILE[0]), 'on touche seulement la différence');
  assert.equal(garderTrace(p, cle, '4444', 100, 1), true);
  assert.equal(heros(p).traces[cle].n, undefined);
  assert.equal(garderTrace(p, cle, '4442', 100, 1, 2), true, 'presque aussi bien, mais en difficile');
  assert.equal(heros(p).traces[cle].n, 2);
  assert.equal(garderTrace(p, cle, '4444', 100, 1, 0), false);
});

test('ampleur : un long morceau paie plus et cogne un peu plus fort, un tout petit air paie moins', () => {
  const air = (temps, n, bpm = 60) => ({ notes: Array.from({ length: n }, (_, i) => ({ debut: (i * temps) / n, duree: temps / n, main: 'D' })), tempos: [{ temps: 0, bpm }] });
  assert.equal(ampleurDe(air(30, 60)), 1);
  assert.equal(ampleurDe(air(5, 6)), 0.5);
  assert.equal(ampleurDe(air(600, 2000)), 2.5);
  assert.ok(ampleurDe(air(20, 180)) > 1.3, 'court mais plein de notes');
  assert.equal(ampleurDe({}), 1);
  assert.equal(dureeS({ longueur: 8, tempos: [{ temps: 0, bpm: 60 }, { temps: 4, bpm: 120 }] }), 6);
  const paie = (a, p = joueur({ actif: true })) => butin(p, 'x', 3, true, MIDI, null, 1, a).or;
  assert.deepEqual([paie(0.5), paie(1), paie(2.5)], [6, 12, 30]);
  assert.ok(rageDe(2, 2.5) > rageDe(2, 1) && rageDe(2, 0.5) < rageDe(2, 1));
  // Ce qui est annoncé avant de jouer est bien ce qui est payé.
  const p = joueur({ actif: true });
  const m = monstreDe('x', 3);
  const annonce = gainPossible(p, 'x', 3, 1.7);
  assert.equal(butin(p, 'x', 3, true, MIDI, m, 1.2, 1.7).or, annonce);
});

test('l’or du tas est celui que le héros reçoit, à chaque étape et quand on rejoue', () => {
  assert.deepEqual([0, 0.4, 0.55, 0.7, 0.8, 0.9, 1].map((p) => Math.round(etoilesContinues(p) * 100) / 100), [0, 1, 1.5, 2, 2.5, 3, 3]);
  for (const niveau of [1, 2, 3]) for (const plein of [true, false]) for (const etoiles of [1, 1.37, 2, 2.6, 3]) {
    const p = joueur({ actif: true, gagne: 400, pleins: { b: 1.5 } });
    for (const id of ['a', 'b', 'a', 'a']) {
      const m = monstreDe(id, niveau);
      const [avant, tas] = [heros(p).or, prevoir(p, id, etoiles, plein, m, 1, 1.3, 0, MIDI)];
      const r = butin(p, id, etoiles, plein, MIDI, m, 1, 1.3);
      assert.equal(r.combat, tas);
      assert.equal(heros(p).or, avant + r.or, 'tout ce qui est annoncé est dans la bourse');
      assert.ok(r.or >= tas);
    }
  }
  // Le tas ne fait que grossir avec les bonnes notes, et ne promet rien quand tout est déjà gagné.
  const p = joueur({ actif: true });
  let avant = 0;
  for (let part = 0; part <= 1; part += 0.02) { const or = prevoir(p, 'a', etoilesContinues(part), true, null, 1, 1, 0, MIDI); assert.ok(or >= avant); avant = or; }
  butin(p, 'a', 3, true, MIDI);
  assert.equal(prevoir(p, 'a', 3, true, null, 1, 1, 0, MIDI), 0);
});

test('monstres : aucun n’est presque introuvable, chacun se cache derrière plusieurs morceaux du répertoire', async () => {
  const { MORCEAUX } = await import('../src/lecons.js');
  const morceaux = Object.values(MORCEAUX).filter((m) => m.groupe);
  for (const [dessin, nom] of MONSTRES.flat()) {
    const caches = morceaux.filter((m) => monstreDe(m.id, m.niveau).dessin === dessin);
    assert.ok(caches.length >= 4, `${nom} : ${caches.length}`);
    assert.ok(new Set(caches.map((m) => m.groupe)).size >= 2, `${nom} : une seule région`);
  }
  assert.equal(monstreDe('chant-bois', 1).nom, 'Chauve-souris');
});

// Plusieurs fenêtres et plusieurs appareils, simulés : chaque « fenêtre » est une copie neuve de stockage.js sur une mémoire partagée.
import assert from 'node:assert/strict';
import test from 'node:test';
import { acheter, butin, heros, monstreDe, recommencer } from '../src/aventure.js';
import { canonique, fusionner } from '../src/fusion.js';
import { lignes, somme } from '../src/gains.js';

const CLE = 'piano-man:v1';
let n = 0;
class Memoire {
  constructor(profils = []) { this.m = new Map([[CLE, JSON.stringify({ profils, reglages: {} })]]); this.pleine = false; }
  getItem(k) { return this.m.get(k) ?? null; }
  setItem(k, v) { if (this.pleine) throw new Error('QuotaExceededError'); this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
}
const fenetre = async (memoire) => {
  const s = await import(`../src/stockage.js?${n++}`);
  const avec = (f) => (...a) => { globalThis.localStorage = memoire; return f(...a); };
  const o = Object.fromEntries(Object.entries(s).map(([k, f]) => [k, typeof f === 'function' ? avec(f) : f]));
  o.joueur = (id = 'p') => [...o.lire().profils, ...o.lire().jetes].find((p) => p.id === id);
  o.gagner = (...airs) => { for (const id of airs) butin(o.joueur(), id, 3, true, Date.now(), monstreDe(id, 2)); o.sauver(); return heros(o.joueur()).gagne; };
  return o;
};
const p = (reste = {}) => ({ id: 'p', nom: 'Alix', avatar: '🦊', lecons: {}, morceaux: {}, heros: { actif: true, gagne: 100, modif: 1 }, ...reste });
const net = (x) => JSON.parse(JSON.stringify(x));
const echanger = async (a, b) => { const [x, y] = [net(a.joueur()), net(b.joueur())]; await a.ranger('profil', fusionner('profil', a.joueur(), y)); await b.ranger('profil', fusionner('profil', b.joueur(), x)); };

test('deux fenêtres : une ancienne copie n’efface ni étoile, ni or, ni réglage', async () => {
  const m = new Memoire([p()]);
  const [a, b] = [await fenetre(m), await fenetre(m)];
  b.lire();
  a.noter(a.joueur(), 'lecons', 'l01', 3);
  const gagneA = a.gagner('x1', 'x2') - 100;
  b.lire().reglages.volume = 0.5;
  b.joueur().ruban = false;
  const seul = await fenetre(new Memoire([p()]));
  const gagneB = seul.gagner('y1') - 100;
  b.gagner('y1');
  a.lire().reglages.metronome = false;
  a.sauver();
  const c = await fenetre(m);
  assert.deepEqual(c.joueur().lecons, { l01: 3 });
  assert.equal(c.joueur().ruban, false);
  assert.equal(heros(c.joueur()).gagne, 100 + gagneA + gagneB);
  assert.deepEqual([c.lire().reglages.volume, c.lire().reglages.metronome], [0.5, false]);
});

test('deux fenêtres : un joueur créé ou effacé dans l’une l’est pour l’autre', async () => {
  const m = new Memoire([p(), p({ id: 'q', nom: 'Bo' })]);
  const [a, b] = [await fenetre(m), await fenetre(m)];
  b.lire();
  a.creerProfil({ nom: 'Cam', avatar: '🐸', petit: false });
  a.oublierProfil('q').catch(() => {});
  b.sauver();
  assert.deepEqual((await fenetre(m)).lire().profils.map((x) => x.nom), ['Alix', 'Cam']);
  assert.deepEqual((await fenetre(m)).effacements(), ['profil-q']);
});

test('or : deux appareils hors ligne, tout s’additionne, et réunir deux fois ne change rien', async () => {
  const [a, b] = [await fenetre(new Memoire([p()])), await fenetre(new Memoire([p()]))];
  const total = a.gagner('x1', 'x2') + b.gagner('y1') - 100;
  await echanger(a, b);
  for (const x of [a, b]) assert.equal(heros(x.joueur()).gagne, total);
  const avant = canonique(a.joueur());
  assert.equal(canonique(b.joueur()), avant);
  await echanger(a, b);
  assert.equal(canonique(a.joueur()), avant);
  assert.equal(somme(lignes(a.joueur())), total);
});

test('achats : la même bourse dépensée deux fois garde tous les objets, sans dette', async () => {
  const [a, b] = [await fenetre(new Memoire([p()])), await fenetre(new Memoire([p()]))];
  for (const id of ['dague', 'feu']) assert.ok(acheter(a.joueur(), id));
  for (const id of ['souris', 'bouclier']) assert.ok(acheter(b.joueur(), id));
  a.sauver(); b.sauver();
  await echanger(a, b);
  for (const x of [a, b]) { const h = heros(x.joueur()); assert.deepEqual(h.objets, ['bouclier', 'dague', 'feu', 'souris']); assert.equal(h.or, 0); }
  const h = a.gagner('x1') - heros(b.joueur()).gagne;
  assert.equal(heros(a.joueur()).or, h, 'ce qui est gagné ensuite se voit tout de suite');
});

test('ancienne version : son or compte une seule fois, avec ou sans registre dans le profil', async () => {
  const a = await fenetre(new Memoire([p()]));
  const gagneA = a.gagner('x1') - 100;
  // Encore jamais synchronisé avec la nouvelle version : pas de registre.
  const vieux = p({ heros: { actif: true, gagne: 150, modif: 5 } });
  for (let i = 0; i < 3; i++) await a.ranger('profil', fusionner('profil', a.joueur(), net(vieux)));
  assert.equal(heros(a.joueur()).gagne, 150 + gagneA);
  // Puis il a reçu le profil : il garde `gains` sans le comprendre, et n'augmente que le total.
  const suite = net(a.joueur());
  suite.heros.gagne += 40;
  for (let i = 0; i < 3; i++) await a.ranger('profil', fusionner('profil', a.joueur(), net(suite)));
  assert.equal(heros(a.joueur()).gagne, 190 + gagneA);
});

test('recommencer à zéro : l’or d’avant ne revient d’aucun appareil', async () => {
  const [a, b] = [await fenetre(new Memoire([p()])), await fenetre(new Memoire([p()]))];
  b.gagner('y1');
  recommencer(a.joueur());
  a.sauver();
  await echanger(a, b);
  for (const x of [a, b]) assert.equal(heros(x.joueur()).gagne, 0);
  const g = b.gagner('y1');
  await echanger(a, b);
  assert.equal(heros(a.joueur()).gagne, g);
});

test('corbeille : un joueur supprimé attend, et le dernier geste gagne', async () => {
  const [a, b] = [await fenetre(new Memoire([p()])), await fenetre(new Memoire([p()]))];
  a.supprimerProfil('p');
  assert.equal(a.lire().profils.length, 0);
  b.noter(b.joueur(), 'lecons', 'l02', 3);
  await echanger(a, b);
  assert.deepEqual([b.lire().profils.length, b.joueursJetes().length], [0, 1]);
  b.recupererProfil('p');
  await echanger(a, b);
  for (const x of [a, b]) { assert.equal(x.lire().profils.length, 1); assert.deepEqual(x.joueur().lecons, { l02: 3 }); }
});

test('corbeille : effacé par un appareil à l’ancienne version, le joueur y passe ; effacé une fois jeté, il disparaît', async () => {
  const a = await fenetre(new Memoire([p({ lecons: { l01: 3 } })]));
  await a.retirer('profil', 'p');
  assert.deepEqual(a.joueursJetes()[0].lecons, { l01: 3 });
  await a.retirer('profil', 'p');
  assert.equal(a.joueursJetes().length, 0);
});

test('mémoire pleine : on le dit, et rien d’écrit n’est perdu', async () => {
  const m = new Memoire([p()]);
  const a = await fenetre(m);
  const dit = [];
  a.surPlein((x) => dit.push(x));
  a.lire();
  m.pleine = true;
  assert.equal(a.sauver(), false);
  assert.equal(a.gagner('x1') > 100, true);
  m.pleine = false;
  assert.equal(a.sauver(), true);
  assert.deepEqual(dit, [true, true, false]);
  assert.equal(heros((await fenetre(m)).joueur()).gagne, heros(a.joueur()).gagne);
});

// Partage entre appareils, contre le simulateur de Firebase. CODE est le code écrit dans les règles essayées.
//   firebase emulators:exec --project piano-man-6f5a1 --only auth,firestore "CODE=… node tests/synchro-navigateur.mjs"
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const CODE = process.env.CODE;
import { ecrireMidi } from './ecrire-midi.js';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const serveur = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  fs.readFile(path.join(racine, p), (e, o) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(p)] ?? 'text/plain' }); r.end(o); });
}).listen(0);
const nav = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' });
const profil = (id, nom, reste = {}) => ({ id, nom, avatar: '🦊', petit: false, notes: 'solfege', toutOuvert: true, lecons: {}, morceaux: {}, ...reste });
const morceau = (id) => ({ id, titre: id, quintes: 0, notes: [{ midi: 60, debut: 0, duree: 1, main: 'D' }], mesures: [{ debut: 0, duree: 4, num: 4, den: 4, numero: 1 }], tempos: [{ temps: 0, bpm: 90 }], symboles: [], longueur: 4 });

async function appareil(nom, profils) {
  const contexte = await nav.newContext({ viewport: { width: 960, height: 552 }, locale: 'fr-CA' });
  const a = { nom, ecritures: 0, coupe: false, page: await contexte.newPage() };
  a.page.on('pageerror', (e) => { throw e; });
  await contexte.route(/https:\/\/[a-z]+\.googleapis\.com\//, async (route) => {
    const q = route.request();
    if (a.coupe) return route.abort();
    const u = new URL(q.url());
    if (u.pathname.endsWith(':commit')) a.ecritures += 1;
    const cible = u.host.startsWith('firestore') ? `http://127.0.0.1:8080${u.pathname}${u.search}` : `http://127.0.0.1:9099/${u.host}${u.pathname}${u.search}`;
    const h = q.headers();
    const r = await fetch(cible, { method: q.method(), headers: { 'content-type': h['content-type'] ?? 'application/json', ...(h.authorization ? { authorization: h.authorization } : {}) }, body: q.postData() ?? undefined });
    return route.fulfill({ status: r.status, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: await r.text() });
  });
  await a.page.addInitScript({ path: path.join(racine, 'tests/faux-midi.js') });
  await a.page.addInitScript((p) => { if (p) localStorage['piano-man:v1'] ??= JSON.stringify({ profils: p, reglages: {} }); }, profils);
  await a.page.goto(`http://localhost:${serveur.address().port}/`);
  a.dans = (f, x) => a.page.evaluate(`(async (x) => { const stock = await import('/src/stockage.js'); const { synchro } = await import('/src/synchro.js'); return (${f})(stock, synchro, x); })(${JSON.stringify(x ?? null)})`);
  a.echanger = () => a.dans('async (_, s) => { await s.echanger(); await s.echanger(); }');
  a.profils = () => a.dans('(s) => s.lire().profils');
  return a;
}
const entrerCode = async (a, code) => { await a.page.fill('[name=code]', code); await a.page.click('.principal'); };
const reglages = async (a, nom) => {
  await a.page.click(`[data-a=choisir]:has-text("${nom}")`);
  await a.page.waitForSelector('[data-a=suite], .entete');
  if (await a.page.$('[data-a=suite]')) await a.page.click('[data-a=suite]');
  await a.page.click('[data-a=reglages]');
};
const fait = (t) => console.log(`ok   ${t}`);
let code = 0;
try {
  const A = await appareil('A', [profil('a1', 'Léa', { lecons: { l01: 3, l02: 1 }, modif: 5 })]);
  const B = await appareil('B', [profil('b1', 'Léa', { lecons: { l02: 2 } }), profil('b2', 'Tom', { morceaux: { joie: 2 } })]);
  await A.dans('(s, _, l) => Promise.all(l.map((m) => s.garderMorceau(m)))', Array.from({ length: 65 }, (_, i) => morceau(`imp-${i}`)));
  await B.dans("(s) => s.garderSeance({ id: 's1', profil: 'b1', grille: null, bpm: 90, temps: 4, longueur: 4, pistes: [{ notes: [], muette: false, instrument: 0 }, null, null, null, null], date: 1 })");

  await reglages(A, 'Léa');
  await A.page.click('[data-a=famille]');
  await entrerCode(A, 'AAAA-AAAA-AAAA-AAAA-AAAA');
  await A.page.waitForSelector('text=pas accepté');
  await entrerCode(A, 'AAAA');
  await A.page.waitForSelector('text=20 lettres');
  assert.equal((await A.profils())[0].lecons.l01, 3);
  assert.equal(await A.dans('(_, s) => s.active'), false);
  fait('mauvais code refusé, rien ne change');

  await entrerCode(A, CODE.match(/.{4}/g).join('-').toLowerCase());
  await A.page.waitForSelector('text=Qui joue');
  assert.equal(A.ecritures, 66);
  await A.echanger();
  assert.equal(A.ecritures, 66, 'rien à renvoyer quand rien ne change');
  fait('premier appareil : tout est envoyé une seule fois');

  await reglages(B, 'Tom');
  await B.page.click('[data-a=famille]');
  await entrerCode(B, CODE);
  await B.page.waitForSelector('text=Léa existe deux fois');
  if (process.env.IMAGES) await B.page.screenshot({ path: `${process.env.IMAGES}/reunir.png` });
  await B.page.click('[data-a=reunir]');
  await B.page.waitForSelector('text=Qui joue');
  await B.echanger();
  await A.echanger();
  for (const x of [A, B]) {
    const p = await x.profils();
    assert.deepEqual(p.map((y) => y.nom).sort(), ['Léa', 'Tom'], x.nom);
    assert.deepEqual(p.find((y) => y.nom === 'Léa').lecons, { l01: 3, l02: 2 }, x.nom);
    assert.equal((await x.dans('(s) => s.morceauxImportes()')).length, 65, x.nom);
    assert.deepEqual((await x.dans('(s) => s.seances()')).map((s) => s.profil), ['a1'], x.nom);
  }
  await A.page.waitForSelector('.profil:has-text("Tom")');
  fait('deuxième appareil : contenus réunis, homonymes fusionnés, affichage à jour');

  const avant = A.ecritures + B.ecritures;
  for (let i = 0; i < 3; i++) { await A.echanger(); await B.echanger(); }
  assert.equal(A.ecritures + B.ecritures, avant, 'pas de ping-pong');
  fait('stable : aucun va-et-vient');

  A.coupe = true;
  B.coupe = true;
  await A.dans("(s) => s.noter(s.lire().profils.find((p) => p.nom === 'Léa'), 'lecons', 'l03', 2)");
  await B.dans("(s) => s.noter(s.lire().profils.find((p) => p.nom === 'Léa'), 'lecons', 'l04', 3)");
  await assert.rejects(A.echanger());
  assert.match(await A.dans('(_, s) => s.erreur'), /Internet/);
  A.coupe = false;
  B.coupe = false;
  await Promise.all([A.echanger(), B.echanger()]);
  await A.echanger();
  await B.echanger();
  for (const x of [A, B]) assert.deepEqual((await x.profils()).find((y) => y.nom === 'Léa').lecons, { l01: 3, l02: 2, l03: 2, l04: 3 }, x.nom);
  fait('jeu hors ligne sur deux appareils : toutes les étoiles restent');

  await B.dans("(s) => { s.supprimerProfil('b2'); return s.oublierMorceau('imp-0'); }");
  await B.echanger();
  await A.dans("(s) => s.noter(s.lire().profils.find((p) => p.nom === 'Tom'), 'lecons', 'l01', 1)");
  await A.echanger();
  await B.echanger();
  for (const x of [A, B]) {
    assert.deepEqual((await x.profils()).map((y) => y.nom), ['Léa'], x.nom);
    assert.equal((await x.dans('(s) => s.morceauxImportes()')).length, 64, x.nom);
  }
  for (const x of [A, B]) assert.deepEqual(await x.dans('(s) => s.joueursJetes().map((p) => [p.nom, p.lecons])'), [['Tom', { l01: 1 }]], x.nom);
  await A.dans("(s) => s.recupererProfil('b2')");
  await A.echanger();
  await B.echanger();
  assert.deepEqual((await B.profils()).map((y) => y.nom).sort(), ['Léa', 'Tom'], 'récupéré partout');
  await A.dans("(s) => s.supprimerProfil('b2')");
  await A.echanger();
  await B.echanger();
  await B.dans("(s) => s.oublierProfil('b2')");
  await B.echanger();
  await A.echanger();
  for (const x of [A, B]) assert.equal(await x.dans('(s) => s.lire().profils.length + s.joueursJetes().length'), 1, x.nom);
  fait('suppression : à la corbeille partout, récupérée partout, puis effacée pour de bon');

  // Le même joueur gagne de l'or hors ligne sur les deux appareils.
  const butin = "async (s, _, airs) => { const a = await import('/src/aventure.js'); const p = s.lire().profils.find((x) => x.nom === 'Léa'); a.activer(p, true); const avant = a.heros(p).gagne; for (const id of airs) a.butin(p, id, 3, true, Date.now(), a.monstreDe(id, 2)); s.sauver(); return a.heros(p).gagne - avant; }";
  const [gA, gB] = [await A.dans(butin, ['x1', 'x2']), await B.dans(butin, ['y1'])];
  await A.echanger();
  await B.echanger();
  await A.echanger();
  for (const x of [A, B]) assert.equal((await x.profils()).find((y) => y.nom === 'Léa').heros.gagne, gA + gB, x.nom);
  fait('or gagné sur deux appareils : additionné');

  await A.dans(`async (s, y, p) => { await s.restaurer(JSON.stringify({ format: 'piano-man', version: 1, etat: { profils: [p], reglages: {} } })); y.apresRestauration(); }`, profil('b2', 'Tom'));
  await A.echanger();
  await B.echanger();
  for (const x of [A, B]) assert.deepEqual((await x.profils()).map((y) => y.nom).sort(), ['Léa', 'Tom'], x.nom);
  await A.dans("(s) => s.supprimerProfil('b2')");
  await A.echanger();
  await B.echanger();
  fait('restauration : un joueur supprimé revient partout, les autres restent');

  await A.dans("(_, s) => { s.etat.jetons.expire = 0; return s.echanger(); }");
  assert.ok(await A.dans('(_, s) => s.etat.jetons.expire > Date.now()'));
  fait('connexion renouvelée');

  // Un fichier importé sur un appareil s'affiche chez l'autre, déjà ouvert sur les morceaux ; le titre changé là-bas revient.
  for (const x of [A, B]) {
    await x.page.reload();
    await reglages(x, 'Léa');
    await x.page.click('[data-a=accueil]');
    await x.page.click('nav [data-a=morceaux]');
    await x.page.click('[data-r=famille]');
  }
  const notes = Array.from({ length: 16 }, (_, i) => ({ midi: 60 + (i % 8), debut: i, duree: 1 }));
  await A.page.setInputFiles('input[type=file]', { name: 'Air du salon.mid', mimeType: '', buffer: Buffer.from(ecrireMidi([{ nom: 'Piano', canal: 0, notes }])) });
  await A.page.click('.principal');
  await A.page.waitForSelector('.tuile:has-text("Air du salon")');
  await A.echanger();
  await B.echanger();
  await B.page.waitForSelector('.tuile:has-text("Air du salon"):has-text("Ajouté par Léa")');
  await B.page.click('.cadre:has-text("Air du salon") [data-a=modifier]');
  await B.page.fill('[name=titre]', 'Air de la cuisine');
  await B.page.click('.principal');
  await B.page.waitForSelector('.tuile:has-text("Air de la cuisine")');
  await B.echanger();
  await A.echanger();
  await A.page.waitForSelector('.tuile:has-text("Air de la cuisine")');
  await A.page.click('.cadre:has-text("Air de la cuisine") [data-a=modifier]');
  await A.page.click('[data-a=retirer]');
  await A.page.waitForSelector('.tuile:has-text("Air de la cuisine")', { state: 'detached' });
  await A.echanger();
  await B.echanger();
  await B.page.waitForSelector('.tuile:has-text("Air de la cuisine")', { state: 'detached' });
  // Jeté sur A, récupéré sur B : il revient partout. Puis supprimé pour de bon.
  await B.page.click('[data-a=corbeille]');
  await B.page.click('[data-a=recuperer]');
  await B.page.waitForSelector('text=La corbeille est vide');
  await B.page.click('[data-a=revenir]');
  await B.echanger();
  await A.echanger();
  await A.page.waitForSelector('.tuile:has-text("Air de la cuisine")');
  await B.page.click('.cadre:has-text("Air de la cuisine") [data-a=modifier]');
  await B.page.click('[data-a=retirer]');
  await B.page.click('[data-a=corbeille]');
  await B.page.click('[data-a=detruire]');
  await B.page.click('[data-a=detruire]');
  await B.page.waitForSelector('text=La corbeille est vide');
  await B.echanger();
  await A.echanger();
  assert.equal((await A.dans('(s) => s.elements()')).some(([, x]) => x.titre === 'Air de la cuisine'), false, 'plus aucune trace');
  await B.page.click('[data-a=revenir]');
  fait('fichier importé : visible, modifiable et retirable sur les deux appareils');

  // Léa envoie un morceau à Zoé depuis A ; Zoé le reçoit sur B, le réussit, et Léa l'apprend sur A.
  await A.dans(`async (s) => { s.creerProfil({ nom: 'Zoé', avatar: '🐸', petit: false }); const c = await import('/src/messages.js');
    const { profils } = s.lire(); c.envoyer(profils.find((p) => p.nom === 'Léa'), [profils.find((p) => p.nom === 'Zoé').id], { id: 'imp-1', titre: 'imp-1', mot: 'Pour toi !' }); s.sauver(); }`);
  await A.echanger();
  await B.page.click('[data-a=accueil]');
  await B.page.click('[data-a=profils]');
  await B.echanger();
  await B.page.waitForSelector('.profil:has-text("Zoé") .bulle:visible');
  await B.dans(`async (s) => { const c = await import('/src/messages.js'); const zoe = s.lire().profils.find((p) => p.nom === 'Zoé');
    c.marquerLus(zoe, c.recus(zoe, s.lire().profils).map((r) => r.cle)); c.noterEssai(zoe, 'imp-1', { reussi: true }); s.noter(zoe, 'morceaux', 'imp-1', 3); }`);
  await A.page.click('[data-a=accueil]');
  await B.echanger();
  await A.echanger();
  await A.page.waitForSelector('.courrier:has-text("Zoé a réussi")');
  for (let i = 0; i < 2; i++) { await A.echanger(); await B.echanger(); }
  const calme = A.ecritures + B.ecritures;
  for (let i = 0; i < 2; i++) { await A.echanger(); await B.echanger(); }
  assert.equal(A.ecritures + B.ecritures, calme, 'pas de ping-pong');
  await A.dans("(s) => s.supprimerProfil(s.lire().profils.find((p) => p.nom === 'Zoé').id)");
  await A.echanger();
  await B.echanger();
  fait('message envoyé, reçu, et réussite annoncée d’un appareil à l’autre');

  const C = await appareil('C', null);
  await C.page.click('[data-a=famille]');
  await entrerCode(C, CODE);
  await C.page.waitForSelector('.profil:has-text("Léa")');
  assert.equal((await C.dans('(s) => s.morceauxImportes()')).length, 64);
  await C.page.reload();
  await reglages(C, 'Léa');
  await C.page.waitForSelector('text=À jour');
  if (process.env.IMAGES) { await C.page.locator('[data-synchro]').scrollIntoViewIfNeeded(); await C.page.screenshot({ path: `${process.env.IMAGES}/reglages.png` }); }
  await C.page.selectOption('[name=notes]', 'lettres');
  await C.echanger();
  await A.echanger();
  assert.equal((await A.profils())[0].notes, 'lettres');
  await C.page.click('[data-a=debrancher]');
  await C.page.click('[data-a=debrancher]');
  assert.equal(await C.dans('(_, s) => s.active'), false);
  assert.equal((await C.profils()).length, 1);
  fait('nouvel appareil : tout arrive avec le code ; débrancher ne perd rien');
} catch (e) { console.log('RATÉ', e.message); code = 1; }
await nav.close();
serveur.close();
process.exit(code);

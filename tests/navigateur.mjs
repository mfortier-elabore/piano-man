// Essais de bout en bout dans Chrome, avec un faux piano MIDI. Usage : npm run test:navigateur
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { MORCEAUX } from '../src/lecons.js';
import { ecrireMidi } from './ecrire-midi.js';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const serveur = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  fs.readFile(path.join(racine, p), (e, o) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(p)] ?? 'text/plain' }); r.end(o); });
}).listen(0);
const url = `http://localhost:${serveur.address().port}/`;
const nav = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' });

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
let echecs = 0;
const file = [];
const essai = (...a) => file.push(a);
async function lancer(nom, action, { profil = {}, viewport = { width: 1280, height: 752 }, adresse = '', clavier = null } = {}) {
  const contexte = await nav.newContext({ viewport, locale: 'fr-CA', acceptDownloads: true });
  const page = await contexte.newPage();
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(process.env.PILE ? e.stack : e.message));
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await page.addInitScript((c) => { window.clavierEssai = c; }, clavier);
  await page.addInitScript({ path: path.join(racine, 'tests/faux-midi.js') });
  if (profil) {
    await page.addInitScript((p) => {
      localStorage['piano-man:v1'] ??= JSON.stringify({ profils: [{ id: 'p1', nom: 'Test', avatar: '🦉', petit: false, notes: 'solfege', toutOuvert: true, posture: false, lecons: {}, morceaux: {}, ...p }], reglages: {} });
    }, profil);
  }
  try {
    await page.goto(url + adresse);
    if (profil) {
      await page.click('[data-a=choisir]');
      await page.waitForSelector('[data-a=ouvrir], .entete');
      if (await page.$('[data-a=ouvrir]')) { await page.click('[data-a=ouvrir]'); await page.click('text=Continuer'); }
      await page.waitForSelector('.entete');
    }
    await action(page, contexte);
    assert.deepEqual(erreurs, []);
    console.log(`ok   ${nom}`);
  } catch (e) {
    echecs += 1;
    console.log(`RATÉ ${nom}\n     ${e.message.split('\n').slice(0, 6).join('\n     ')}`);
    await page.screenshot({ path: `/tmp/echec-${echecs}.png` });
  }
  await contexte.close();
}
const enfoncer = (page, m, canal) => page.evaluate(([n, c]) => { fauxPiano.enfoncer(n, c); setTimeout(() => fauxPiano.relacher(n, c), 90); }, [m, canal]);
const envoisNotes = (page) => page.evaluate(() => fauxPiano.envois.filter((e) => (e.d[0] & 0xf0) === 0x90).map((e) => e.d));
const etat = (page) => page.evaluate(() => JSON.parse(localStorage['piano-man:v1']));
const rayon = async (page, cle, onglet = 'morceaux') => { await page.click(`nav [data-a=${onglet}]`); await page.click(`[data-a=rayon][data-r=${cle}]`); await page.waitForSelector('.titre-rayon'); };
const ouvrir = async (page, id) => { await rayon(page, MORCEAUX[id].groupe); if (await page.$('[data-a=tout-voir]')) await page.click('[data-a=tout-voir]'); await page.click(`.cadre [data-id="${id}"]`); await page.waitForSelector('canvas'); };
/** Joue tout un morceau en mode attente, sans tenir compte du rythme. */
async function toutJouer(page, id, mains = 'DG', depuis = 0) {
  const groupes = [];
  for (const n of MORCEAUX[id].notes) {
    if (!mains.includes(n.main)) continue;
    if (groupes.at(-1)?.t === n.debut) groupes.at(-1).m.push(n.midi); else groupes.push({ t: n.debut, m: [n.midi] });
  }
  for (let i = depuis; i < groupes.length; i++) {
    const pas = groupes[i].t - (groupes[i - 1]?.t ?? -1);
    await attendre(Math.max(60, (pas - 1.1) * (60000 / MORCEAUX[id].tempos[0].bpm) + 60));
    for (const m of groupes[i].m) await enfoncer(page, m);
  }
}

essai('premier démarrage : profil, piano, première leçon complète sans toucher l’écran', async (page) => {
  await page.click('text=C’est parti');
  assert.equal(await page.textContent('.alerte'), 'Écris un prénom.');
  await page.fill('[name=nom]', '<b>Zoé</b>');
  await page.click('[data-v=petit]');
  await page.click('text=C’est parti');
  await page.click('[data-a=ouvrir]');
  await page.click('text=Continuer');
  assert.equal(await page.textContent('.moi span'), '<b>Zoé</b>');
  assert.equal(await page.locator('[data-a=lecon]:not([disabled]).tuile').count(), 1);
  await page.click('.continuer');
  await attendre(800);
  await enfoncer(page, 60); // le do fait avancer
  await page.waitForSelector('text=Trouve le do');
  await enfoncer(page, 72);
  await attendre(100);
  assert.ok(await page.evaluate(() => !!document.querySelector('.tableau .dessin path:not(.saute)')), 'flèche');
  await enfoncer(page, 60);
  await page.waitForSelector('canvas', { timeout: 3000 });
  await toutJouer(page, 'ex-do', 'D');
  await page.waitForSelector('.resultat', { timeout: 8000 });
  assert.equal(await page.locator('.resultat .pleine').count(), 3);
  await attendre(1600);
  await enfoncer(page, 60);
  await page.waitForSelector('.bravo');
  assert.equal((await etat(page)).profils[0].lecons.l01, 3);
  await page.click('[data-a=accueil]');
  assert.equal(await page.locator('[data-a=lecon]:not([disabled]).tuile').count(), 2);
}, { profil: null });

/** Joue un morceau au tempo, en tenant chaque note presque toute sa durée. La première note donne le départ. */
async function jouerAuTempo(page, id, { fausses = false } = {}) {
  const battement = 60000 / MORCEAUX[id].tempos[0].bpm;
  const notes = MORCEAUX[id].notes.filter((n) => n.main !== 'A').map((n) => ({ midi: fausses ? n.midi + 1 : n.midi, debut: n.debut * battement, duree: n.duree * battement * 0.9 }));
  // Les notes prévues pour un essai précédent ne doivent plus tomber.
  await page.evaluate(() => { (window.minuteries ?? []).forEach(clearTimeout); window.minuteries = []; });
  await page.waitForSelector('.depart');
  await attendre(200);
  await enfoncer(page, MORCEAUX[id].notes.find((n) => n.main !== 'A').midi);
  await page.waitForSelector('.decompte:not([hidden])');
  await page.evaluate((liste) => new Promise((fini) => {
    const guetter = () => {
      if (!document.querySelector('.decompte').hidden) { requestAnimationFrame(guetter); return; }
      for (const n of liste) {
        window.minuteries.push(setTimeout(() => fauxPiano.enfoncer(n.midi), n.debut), setTimeout(() => fauxPiano.relacher(n.midi), n.debut + n.duree));
      }
      fini();
    };
    guetter();
  }), notes);
}

/** L'or annoncé à la fin du combat, celui du tas et celui de la bourse du héros : le même. extra : trésor compris dans l'annonce. */
async function orRecu(page, extra = 0) {
  const nombre = async (s) => Number((await page.textContent(s)).match(/\d+/)?.[0]);
  const annonce = await nombre('.butin b');
  const ruban = await page.locator('.bilan-ruban b').count() ? await nombre('.bilan-ruban b') : 0;
  const { or } = (await etat(page)).profils[0].heros;
  assert.equal(annonce + ruban, or, 'l’or annoncé est dans la bourse');
  assert.equal(await nombre('.bourse-finale'), or, 'la bourse montrée est la vraie');
  assert.equal(await nombre('.or-combat'), annonce - extra, 'le tas montrait cet or');
  assert.equal(await page.locator('.arene .tas > g').count(), annonce - extra, 'une pièce dessinée par pièce d’or');
  assert.ok(or > extra);
  return or;
}

essai('aventure : le joueur l’active ; combat doux sans défaite, moitié de l’or, puis le monstre suivant', async (page) => {
  assert.equal(await page.locator('.bourse').count(), 0);
  await ouvrir(page, 'clair');
  assert.equal(await page.locator('.arene').count(), 0, 'pas de monstre sans le mode');
  await page.click('[data-a=retour]');
  await page.click('nav [data-a=accueil]');
  await page.click('.carte-aventure');
  await page.click('[data-a=basculer]');
  assert.match(await page.textContent('.titre-heros'), /Apprenti/);
  await page.click('[data-a=accueil]');
  assert.equal(await page.textContent('.bourse'), '💰 0');
  await ouvrir(page, 'clair');
  assert.equal(await page.getAttribute('[data-mode=attente]', 'aria-pressed'), 'true', 'la première fois, la musique attend');
  assert.equal(await page.evaluate(() => document.querySelector('.arene').classList.contains('feroce')), false);
  const vie = () => page.evaluate(() => parseFloat(document.querySelector('.vie i').style.width));
  assert.equal(await vie(), 100);
  await enfoncer(page, 61); // fausse note : le monstre esquive, sa vie ne bouge pas
  await attendre(150);
  assert.equal(await page.evaluate(() => document.querySelector('.arene').classList.contains('esquive')), true);
  assert.equal(await vie(), 100);
  await toutJouer(page, 'clair');
  await page.waitForSelector('.resultat', { timeout: 30000 });
  assert.equal(await vie(), 0);
  assert.equal(await page.evaluate(() => document.querySelector('.arene').classList.contains('vaincu')), true);
  const gagnees = await page.locator('.resultat .pleine').count();
  const or = await orRecu(page);
  let p = (await etat(page)).profils[0];
  assert.deepEqual([Math.floor(p.heros.demis.clair), p.morceaux.clair], [gagnees, gagnees]);
  // Rejouer le même jour sans faire mieux ne rapporte rien.
  await page.click('.resultat [data-a=reprendre]');
  await toutJouer(page, 'clair');
  await page.waitForSelector('.resultat', { timeout: 30000 });
  assert.equal(await page.locator('.butin b').count(), 0);
  assert.equal(await page.locator('.arene .tas > g').count(), 0, 'le tas ne promet rien');
  // Continuer mène au monstre suivant.
  assert.match(await page.textContent('.prochain'), /Prochain monstre/);
  const titre = await page.textContent('.barre h1');
  await page.click('.resultat [data-a=suite]');
  await page.waitForFunction((t) => document.querySelector('.barre h1')?.textContent !== t, titre);
  assert.equal(await page.locator('.arene').isVisible(), true);
  assert.equal(await page.locator('.arene.feroce').count(), 0, 'un morceau neuf commence doucement');
  // En écoutant, pas de combat.
  await page.click('[data-mode=ecoute]');
  assert.equal(await page.locator('.arene').isVisible(), false);
  await page.click('[data-a=retour]');
  await page.click('nav [data-a=accueil]');
  assert.equal(await page.textContent('.carte-aventure strong'), `💰 ${or}`);
  await page.click('.carte-aventure');
  await page.click('[data-a=basculer]');
  p = (await etat(page)).profils[0];
  assert.deepEqual([p.heros.actif, p.heros.or], [false, or]);
  assert.equal(await page.locator('.bourse').count(), 0);
}, { profil: { ruban: false } }); // on ne compte ici que l’or du combat

essai('aventure, combat féroce : les fausses notes font perdre, les notes bien tenues font gagner tout l’or', async (page) => {
  await ouvrir(page, 'clair');
  await page.click('[data-mode=tempo]'); // le morceau est neuf : il s'ouvre doucement
  assert.equal(await page.locator('.arene.feroce').isVisible(), true);
  await jouerAuTempo(page, 'clair', { fausses: true });
  await page.waitForSelector('.arene.defaite', { timeout: 20000 });
  assert.match(await page.textContent('.resultat .butin'), /a gagné cette fois/);
  assert.match(await page.getAttribute('.vie', 'aria-label'), /Le monstre a l’avantage : 100 %/);
  let p = (await etat(page)).profils[0];
  assert.deepEqual([p.heros.or ?? 0, p.morceaux.clair], [0, undefined], 'une défaite ne note rien');
  await page.click('.resultat [data-a=reprendre]');
  await jouerAuTempo(page, 'clair');
  await page.waitForFunction(() => /COUP CRITIQUE|Bien tenue/.test(document.querySelector('.mot').textContent), null, { timeout: 15000 });
  assert.ok(await page.locator('.degats.monstre').count() > 0, 'chiffres de dégâts');
  await page.waitForSelector('.resultat', { timeout: 40000 });
  assert.equal(await page.evaluate(() => document.querySelector('.arene').classList.contains('vaincu')), true);
  const gagnees = await page.locator('.resultat .pleine').count();
  assert.ok(gagnees >= 2, `${gagnees} étoiles`);
  await orRecu(page, gagnees === 3 ? 5 : 0);
  p = (await etat(page)).profils[0];
  assert.equal(Math.floor(p.heros.pleins.clair), gagnees);
  // Après une défaite, on peut choisir le combat doux.
  await page.click('.resultat [data-a=reprendre]');
  await jouerAuTempo(page, 'clair', { fausses: true });
  await page.waitForSelector('.arene.defaite', { timeout: 20000 });
  await page.click('[data-a=doux]');
  assert.equal(await page.getAttribute('[data-mode=attente]', 'aria-pressed'), 'true');
  assert.equal(await page.locator('.arene.feroce').count(), 0);
}, { profil: { heros: { actif: true } } });

essai('aventure, boutique : acheter met l’objet, l’or baisse sans toucher au rang, l’attirail suit le héros', async (page) => {
  const noms = (ou) => page.$$eval(`${ou} img`, (l) => l.map((i) => i.getAttribute('src').split('/').pop()));
  await page.click('.carte-aventure');
  await page.click('[data-a=boutique]');
  assert.match(await page.textContent('.bourse-boutique'), /💰 190/);
  assert.equal(await page.locator('[data-id=hache]').isDisabled(), true, 'la dague d’abord');
  assert.match(await page.textContent('[data-id=hache] small'), /🔒 Après : Dague/);
  assert.match(await page.textContent('[data-id=marteau] small'), /🔒/);
  assert.match(await page.textContent('[data-id=dague] i'), /Frappe un peu plus fort/);
  await page.click('[data-id=dague]');
  await page.click('[data-id=hache]');
  assert.match(await page.textContent('.bourse-boutique'), /💰 80/);
  assert.match(await page.textContent('[data-id=arc] small'), /💰 120/, 'la hache ouvre les deux voies');
  assert.equal(await page.getAttribute('[data-id=hache]', 'aria-pressed'), 'true');
  assert.equal(await page.locator('[data-id=arc]').isDisabled(), true);
  await page.click('[data-id=bouclier]');
  assert.equal(await page.locator('[data-id=souris]').isDisabled(), true, 'plus assez d’or');
  await page.click('[data-id=bouclier]'); // l'enlever
  assert.equal(await page.textContent('[data-id=bouclier] small'), 'Mettre');
  await page.click('[data-id=bouclier]');
  const h = (await etat(page)).profils[0].heros;
  assert.deepEqual([h.or, h.gagne, h.objets, h.porte], [40, 190, ['dague', 'hache', 'bouclier'], { arme: 'hache', armure: 'bouclier' }]);
  await page.click('[data-a=aventure]');
  assert.match(await page.textContent('.titre-heros'), /Aventurier/);
  assert.deepEqual(await noms('.duel small'), ['hache.webp', 'bouclier.webp']);
  await page.click('[data-a=accueil]');
  assert.deepEqual(await noms('.carte-aventure small'), ['hache.webp', 'bouclier.webp']);
  await ouvrir(page, 'clair');
  assert.deepEqual(await noms('.arene .heros'), ['hache.webp', 'bouclier.webp']);
}, { profil: { heros: { actif: true, gagne: 190 } } });

essai('aventure, pouvoirs : le compagnon arrête le premier coup du monstre, les pièces s’empilent', async (page) => {
  await ouvrir(page, 'clair');
  await page.click('[data-mode=tempo]'); // le morceau est neuf : il s'ouvre doucement
  await page.evaluate(() => { window.mots = []; new MutationObserver(() => { const m = document.querySelector('.arene .mot'); const t = m && (m.querySelector('img') ? m.querySelector('img').src.split('/').pop() : '') + m.textContent; if (t && window.mots.at(-1) !== t) window.mots.push(t); }).observe(document.querySelector('.arene'), { subtree: true, childList: true, characterData: true }); });
  await jouerAuTempo(page, 'clair');
  await enfoncer(page, 61);
  await attendre(700);
  await enfoncer(page, 61);
  await page.waitForFunction(() => document.querySelectorAll('.arene .tas > g').length > 4, null, { timeout: 30000 });
  const mots = await page.evaluate(() => window.mots);
  const [pare, faute] = [mots.findIndex((m) => /^souris.webp arrête le coup/.test(m)), mots.findIndex((m) => /Fausse note/.test(m))];
  assert.ok(pare >= 0 && faute > pare, `le premier coup est arrêté, pas le deuxième : ${mots.slice(0, 8).join(' | ')}`);
}, { profil: { heros: { actif: true, gagne: 60, objets: ['souris'], porte: { compagnon: 'souris' } } } });

essai('aventure, leçon : la musique attend, on ne peut pas perdre', async (page) => {
  await page.click('.tuile[data-i="0"]');
  await attendre(800);
  await enfoncer(page, 60);
  await page.waitForSelector('text=Trouve le do');
  await enfoncer(page, 60);
  await page.waitForSelector('.arene', { timeout: 4000 });
  assert.equal(await page.locator('.arene.feroce').count(), 0);
  assert.equal(await page.getAttribute('[data-mode=attente]', 'aria-pressed'), 'true');
  assert.deepEqual(await page.locator('[data-mode] span').allTextContents(), ['Combat', 'Combat doux', 'Écouter']);
  await toutJouer(page, 'ex-do', 'D');
  await page.waitForSelector('.resultat .pleine', { timeout: 8000 });
}, { profil: { heros: { actif: true } } });

essai('aventure, leçon : on apprend l’air sans monstre, puis un seul combat', async (page) => {
  await page.click('.tuile:has-text("Frère Jacques")'); // Frère Jacques : la droite, la gauche, puis les deux
  await page.waitForSelector('canvas');
  assert.equal(await page.locator('.arene').count(), 0);
  await toutJouer(page, 'jacques', 'D');
  await page.waitForSelector('.resultat', { timeout: 8000 });
  assert.equal(await page.locator('[data-a=vrai-combat]').count(), 0);
}, { profil: { heros: { actif: true } } });

essai('aventure : après un combat doux, le vrai combat est proposé, et un morceau connu s’ouvre au tempo', async (page) => {
  await ouvrir(page, 'clair');
  await toutJouer(page, 'clair');
  await page.click('[data-a=vrai-combat]', { timeout: 30000 });
  assert.equal(await page.locator('.arene.feroce').isVisible(), true);
  await page.click('[data-a=retour]');
  await page.click('.cadre [data-id=clair]');
  await page.waitForSelector('canvas');
  assert.equal(await page.getAttribute('[data-mode=tempo]', 'aria-pressed'), 'true');
}, { profil: { heros: { actif: true } } });

essai('petits : ni Improviser, ni choix de la voix, ni recherche ; qui chante déjà peut revenir au piano', async (page) => {
  assert.equal(await page.locator('nav [data-a=improviser], [data-a=instrument]').count(), 0);
  for (const onglet of ['morceaux', 'chant']) {
    await page.click(`nav [data-a=${onglet}]`);
    await page.waitForSelector('.porte');
    assert.equal(await page.locator('.recherche, [data-a=niveau], [data-a=instrument]').count(), 0, onglet);
  }
  await page.click('[data-a=reglages]');
  await page.selectOption('[name=chante]', '1');
  await page.click('[data-a=accueil]');
  await page.click('[data-a=instrument][data-v=piano]');
  await page.waitForSelector('.continuer[data-a=lecon]');
  assert.equal(await page.locator('[data-a=instrument]').count(), 0);
}, { profil: { petit: true } });

essai('retour d’Android : comme la flèche, écran par écran, jusqu’à « Qui joue ? »', async (page) => {
  const reculer = async (attendu) => { await page.evaluate(() => history.back()); await page.waitForSelector(attendu, { timeout: 3000 }); };
  await page.click('.carte-aventure[data-a=aventure]');
  await page.click('[data-a=carte]');
  await page.locator('[data-a=region]').first().click();
  await page.locator('[data-a=halte]').first().click();
  await page.waitForSelector('canvas');
  await reculer('.titre-region');
  await reculer('h1:text("Le royaume")');
  await reculer('.titre-heros');
  await reculer('nav [data-a=accueil][aria-current=page]');
  await rayon(page, 'comptines');
  await reculer('.porte');
  await reculer('nav [data-a=accueil][aria-current=page]');
  await page.click('[data-a=reglages]');
  await reculer('nav [data-a=accueil][aria-current=page]');
  await reculer('.profils');
  assert.equal(await page.evaluate(() => !!history.state?.garde), false, 'le prochain retour quitte l’application');
  // On rentre : la garde revient.
  await page.click('[data-a=choisir]');
  await page.waitForSelector('nav');
  await page.click('nav [data-a=improviser]');
  await page.locator('[data-a=grille]').first().click();
  await page.waitForSelector('.studio');
  await reculer('.emotions');
}, { profil: { heros: { actif: true } } });

essai('aventure, défi : le fantôme d’une voix s’affronte au piano, pointages au même total', async (page) => {
  await page.evaluate(() => {
    const e = JSON.parse(localStorage['piano-man:v1']);
    e.profils.push({ id: 'p2', nom: 'Léa', avatar: '🐸', petit: false, notes: 'solfege', lecons: {}, morceaux: {}, heros: { actif: true, traces: { 'chant-clair': { s: '3'.repeat(22), v: 100 } } } });
    localStorage['piano-man:v1'] = JSON.stringify(e);
  });
  await page.reload();
  await page.click('[data-a=choisir]');
  await page.click('[data-a=ouvrir]');
  await page.click('text=Continuer');
  await page.click('.carte-aventure');
  await page.click('[data-a=defis]');
  await page.waitForSelector('.defi');
  assert.match(await page.textContent('.defi'), /165 dégâts sur « Au clair de la lune », 🎤 en chantant/);
  await page.click('[data-a=defier]');
  await page.waitForSelector('.pointage:not([hidden])');
  await jouerAuTempo(page, 'clair');
  await page.waitForSelector('.resultat', { timeout: 40000 });
  assert.match(await page.textContent('.resultat .promotion'), /Tu bats le fantôme de Léa : \d+ contre 165/);
  const { duels } = (await etat(page)).profils[0].heros;
  assert.ok(duels['p2|chant-clair'] > 165 && duels['p2|chant-clair'] < 22 * 30, `sur l’échelle de la voix : ${duels['p2|chant-clair']}`);
}, { profil: { heros: { actif: true } } });

essai('aventure, défi en différé : on affronte le fantôme d’un autre joueur, le duel gagné paie une fois', async (page) => {
  const notes = MORCEAUX.clair.notes.filter((n) => n.main !== 'A').length;
  await page.evaluate((n) => {
    const e = JSON.parse(localStorage['piano-man:v1']);
    e.profils.push({ id: 'p2', nom: 'Léa', avatar: '🐸', petit: false, notes: 'solfege', lecons: {}, morceaux: {}, heros: { actif: true, gagne: 30, traces: { clair: { s: '3'.repeat(n), v: 100 }, disparu: { s: '44', v: 100 } } } });
    localStorage['piano-man:v1'] = JSON.stringify(e);
  }, notes);
  await page.reload();
  await page.click('[data-a=choisir]');
  await page.click('[data-a=ouvrir]');
  await page.click('text=Continuer');
  await page.waitForSelector('.carte-aventure');
  await page.click('.carte-aventure');
  await page.click('[data-a=defis]');
  await page.waitForSelector('.defi');
  assert.equal(await page.locator('.defi').count(), 1, 'un morceau disparu ne se défie pas');
  assert.match(await page.textContent('.defi'), new RegExp(`Léa a fait ${Math.round(notes * 7.5)} dégâts sur « Au clair de la lune »`));
  await page.click('[data-a=defier]');
  await page.waitForSelector('.jeu.en-duel');
  assert.equal(await page.locator('[data-a=outils]').isVisible(), false, 'mêmes conditions que le fantôme');
  await jouerAuTempo(page, 'clair');
  await page.waitForFunction(() => Number(document.querySelector('[data-lui]').textContent) > 0 && Number(document.querySelector('[data-moi]').textContent) > 0, null, { timeout: 15000 });
  await page.waitForSelector('.resultat', { timeout: 40000 });
  assert.match(await page.textContent('.resultat .promotion'), /Tu bats le fantôme de Léa.*💰 \+15/s);
  let h = (await etat(page)).profils[0].heros;
  assert.ok(h.duels['p2|clair'] > notes * 7.5);
  assert.equal(h.traces.clair.s.length, notes, 'mon combat devient un fantôme à son tour');
  const or = h.or;
  await page.click('.resultat [data-a=suite]');
  await page.waitForSelector('.defi');
  assert.match(await page.textContent('.defi'), /Fantôme battu/);
  await page.click('[data-a=defier]');
  await jouerAuTempo(page, 'clair');
  await page.waitForSelector('.resultat', { timeout: 40000 });
  h = (await etat(page)).profils[0].heros;
  assert.ok(h.or - or <= 12, 'le même duel ne paie pas deux fois');
}, { profil: { heros: { actif: true } } });

essai('jeu à deux : deux appareils se relient, s’envoient des notes et s’accordent sur l’heure', async (page, contexte) => {
  const autre = await contexte.newPage();
  await autre.goto(url);
  const creer = (p, hote) => p.evaluate(async (h) => {
    const { Lien } = await import('./src/reseau.js');
    window.lien = new Lien({ hote: h, serveurs: [], maintenant: () => performance.now() + (h ? 0 : 50000) });
    window.recus = [];
    window.lien.addEventListener('message', (e) => window.recus.push(e.detail));
  }, hote);
  await creer(page, true);
  await creer(autre, false);
  const offre = await page.evaluate(() => window.lien.inviter());
  await assert.rejects(autre.evaluate(() => window.lien.accepter('{"type":"answer","sdp":"x"}')));
  const reponse = await autre.evaluate((o) => window.lien.accepter(o), offre);
  await page.evaluate((r) => window.lien.conclure(r), reponse);
  await page.waitForFunction(() => window.lien.ouvert);
  await autre.waitForFunction(() => window.lien.ouvert && window.lien.horloge.prete);
  const ecart = await autre.evaluate(() => window.lien.heure()) - await page.evaluate(() => window.lien.heure());
  assert.ok(Math.abs(ecart) < 250, `les deux heures communes se suivent (écart ${ecart})`);
  await page.evaluate(() => { window.lien.envoyer(['n', 60, 90, window.lien.heure()]); window.lien.canal.send('["n",999,1,1]'); window.lien.envoyer(['c', 15, 2]); });
  await autre.waitForFunction(() => window.recus.length >= 2);
  const recus = await autre.evaluate(() => window.recus);
  assert.deepEqual(recus.map((m) => m[0]).sort(), ['c', 'n'], 'le message mal formé est écarté');
  assert.equal(recus.find((m) => m[0] === 'n')[1], 60);
  await autre.evaluate(() => window.lien.fermer());
  await page.waitForFunction(() => window.lien.ferme, null, { timeout: 15000 });
}, { profil: null });

essai('aventure, défi par message : on le reçoit, on le relève, on en lance un et on voit la réponse', async (page) => {
  const notes = MORCEAUX.clair.notes.filter((n) => n.main !== 'A').length;
  await page.evaluate((n) => {
    const e = JSON.parse(localStorage['piano-man:v1']);
    e.profils[0].envois = { eancien: { a: 'p2', quoi: 'defi', id: 'joie', titre: 'Ode à la joie', icone: '⚔️', mot: '', date: 5 } };
    e.profils.push({ id: 'p2', nom: 'Léa', avatar: '🐸', petit: false, notes: 'solfege', lecons: {}, morceaux: {},
      envois: { edefi: { a: 'p1', quoi: 'defi', id: 'clair', titre: 'Au clair de la lune', icone: '⚔️', mot: 'Bats mon fantôme !', date: Date.now() } },
      heros: { actif: true, gagne: 30, traces: { clair: { s: '3'.repeat(n), v: 100 } }, revers: { 'p1|joie': 120 } } });
    localStorage['piano-man:v1'] = JSON.stringify(e);
  }, notes);
  await page.reload();
  await page.click('[data-a=choisir]');
  await page.click('[data-a=ouvrir]');
  await page.click('text=Continuer');
  await page.waitForSelector('.courrier');
  const cartes = await page.locator('[data-courrier]').textContent();
  assert.match(cartes, /Léa te lance un défi sur « Au clair de la lune »Bats mon fantôme !/);
  assert.match(cartes, /Léa a relevé ton défi sur « Ode à la joie » et ton fantôme a gagné \(120 dégâts pour Léa\)/);
  await page.click('text=⚔️ Relever');
  await page.waitForSelector('.jeu.en-duel');
  assert.equal((await etat(page)).profils[0].heros.actif, true, 'relever un défi active l’aventure');
  await jouerAuTempo(page, 'clair');
  await page.waitForSelector('.resultat', { timeout: 40000 });
  assert.match(await page.textContent('.resultat .promotion'), /Tu bats le fantôme de Léa/);
  await page.click('.resultat [data-a=lancer-defi]');
  assert.match(await page.textContent('h1'), /Qui veux-tu défier/);
  await page.click('text=Ose m’affronter !');
  await page.click('form .principal');
  await page.waitForSelector('.bravo');
  const envois = Object.values((await etat(page)).profils[0].envois);
  assert.deepEqual(envois.filter((x) => x.id === 'clair').map((x) => [x.a, x.quoi, x.mot]), [['p2', 'defi', 'Ose m’affronter !']]);
  await page.click('[data-a=suite]');
  await page.waitForSelector('[data-a=lancer]');
  assert.match(await page.textContent('main'), /Mes défis lancés.*Léa n’a pas encore relevé ton défi sur « Au clair de la lune »/s);
}, { profil: {} });

essai('jeu à deux en direct : invitation, liaison, départ commun, pointages et résultat des deux côtés', async (page, contexte) => {
  const lea = { id: 'p2', nom: 'Léa', avatar: '🐸', petit: false, notes: 'solfege', lecons: {}, morceaux: {}, heros: { actif: true } };
  await page.evaluate(async (l) => { const stock = await import('./src/stockage.js'); stock.lire().profils.push(l); stock.sauver(); }, lea);
  await page.click('.carte-aventure');
  await page.click('[data-a=defis]');
  await page.click('[data-a=inviter]');
  await page.selectOption('[name=morceau]', 'clair');
  await page.selectOption('[name=mode]', 'bataille');
  await page.click('form .principal');
  await page.waitForFunction(() => JSON.parse(localStorage['piano-man:v1']).profils[0].heros?.salon?.genre === 'offre');
  // L'autre appareil : il reçoit l'état de la famille comme le ferait la synchronisation.
  const famille = await page.evaluate(() => localStorage['piano-man:v1']);
  const ailleurs = await nav.newContext({ viewport: { width: 1280, height: 752 }, locale: 'fr-CA' });
  const autre = await ailleurs.newPage();
  const erreurs = [];
  autre.on('pageerror', (e) => erreurs.push(e.message));
  await autre.addInitScript({ path: path.join(racine, 'tests/faux-midi.js') });
  // L'horloge de cet appareil est décalée de deux minutes : le départ doit quand même être commun.
  await autre.addInitScript((f) => { localStorage['piano-man:v1'] ??= f; window.decalageHorlogeEssai = 120000; }, famille);
  await autre.goto(url);
  await autre.click('[data-a=choisir] >> nth=1');
  await autre.click('[data-a=ouvrir]');
  await autre.click('text=Continuer');
  await autre.waitForSelector('.courrier.direct');
  assert.match(await autre.textContent('.courrier.direct'), /Test t’invite à jouer en direct, maintenant, l’un contre l’autre/);
  await autre.click('[data-a=rejoindre]');
  await autre.waitForFunction(() => JSON.parse(localStorage['piano-man:v1']).profils[1].heros?.salon?.genre === 'reponse');
  const reponse = await autre.evaluate(() => JSON.parse(localStorage['piano-man:v1']).profils[1].heros);
  await page.evaluate(async (h) => { const stock = await import('./src/stockage.js'); stock.lire().profils[1].heros = h; }, reponse);
  await Promise.all([page.waitForSelector('.compte-depart', { timeout: 20000 }), autre.waitForSelector('.compte-depart', { timeout: 20000 })]);
  assert.ok(Number(await autre.textContent('.compte-depart')) <= 5, 'le décompte reste court malgré les horloges décalées');
  for (const p of [page, autre]) {
    await p.evaluate(() => new MutationObserver(() => { const d = document.querySelector('.decompte'); if (d && !d.hidden) window.tDepart ??= Date.now(); }).observe(document.body, { subtree: true, attributes: true, childList: true }));
  }
  assert.equal((await etat(page)).profils[0].heros.salon, undefined, 'l’invitation est fermée une fois reliés');
  if (process.env.VUE) await page.screenshot({ path: '/tmp/direct-depart.png' });
  await Promise.all([jouerAuTempo(page, 'clair'), jouerAuTempo(autre, 'clair', { fausses: true })]);
  await page.waitForFunction(() => Number(document.querySelector('[data-moi]').textContent) > 0, null, { timeout: 15000 });
  await autre.waitForFunction(() => Number(document.querySelector('[data-lui]').textContent) > 0, null, { timeout: 15000 });
  const departs = [await page.evaluate(() => window.tDepart), await autre.evaluate(() => window.tDepart)];
  assert.ok(Math.abs(departs[0] - departs[1]) < 150, `les deux appareils partent ensemble (écart ${departs[0] - departs[1]} ms)`);
  await page.waitForSelector('.resultat [data-direct]', { timeout: 60000 });
  await page.waitForFunction(() => /Tu gagnes : \d+ contre \d+/.test(document.querySelector('[data-direct]').textContent), null, { timeout: 60000 });
  await autre.waitForFunction(() => /Test gagne : \d+ contre \d+/.test(document.querySelector('.resultat')?.textContent ?? ''), null, { timeout: 60000 });
  if (process.env.VUE) { await page.screenshot({ path: '/tmp/direct-a.png' }); await autre.screenshot({ path: '/tmp/direct-b.png' }); }
  assert.deepEqual(erreurs, []);
  await ailleurs.close();
}, { profil: { heros: { actif: true } } });

essai('aventure, 5 à 7 ans : la musique attend toujours, et rapporte tout l’or', async (page) => {
  await ouvrir(page, 'clair');
  assert.equal(await page.locator('.arene').isVisible(), true);
  assert.equal(await page.locator('.arene.feroce').count(), 0);
  await toutJouer(page, 'clair');
  await page.waitForSelector('.resultat', { timeout: 30000 });
  const gagnees = await page.locator('.resultat .pleine').count();
  await orRecu(page, gagnees === 3 ? 5 : 0);
}, { profil: { petit: true, heros: { actif: true } } });

essai('aventure, carte : le boss sort quand la moitié des monstres sont battus, le vaincre libère la région', async (page) => {
  await page.click('[data-a=aventure]');
  await page.click('[data-a=carte]');
  assert.equal(await page.locator('.terre').count(), 6);
  assert.match(await page.textContent('.nom-region[data-cle=ici]'), /Forêt Boréale.*Le boss t’attend/s);
  assert.match(await page.textContent('.missions'), /Chasse du jour.*0 sur 3.*10 monstres battus.*4 sur 10/s);
  // Une région sans victoire : son boss reste caché. On touche le territoire lui-même, pas seulement son nom.
  await page.locator('.parchemin svg').scrollIntoViewIfNeeded();
  const carte = await page.locator('.parchemin svg').boundingBox();
  await page.mouse.click(carte.x + carte.width * (520 / 1200), carte.y + carte.height * (490 / 720));
  await page.waitForSelector('.campagne');
  assert.match(await page.textContent('h1'), /Ruines Anciennes/);
  assert.equal(await page.locator('[data-a=boss]').isDisabled(), true);
  assert.equal(await page.locator('.halte.cachee').count(), 10);
  await page.click('[data-a=carte]');
  // La Forêt Boréale (8 morceaux, et 3 défis qui ne retardent rien) a déjà 4 monstres battus : son boss attend au bout du chemin.
  await page.click('.nom-region[data-cle=ici]');
  assert.equal(await page.locator('.halte.faite').count(), 4);
  assert.match(await page.textContent('.halte.chef'), /Orignal géant.*T’attend/s);
  // Une étape s'ouvre, et en sortir ramène sur le chemin.
  await page.click('.halte.prochaine');
  await page.waitForSelector('canvas');
  await page.click('[data-a=retour]');
  await page.waitForSelector('.campagne');
  await page.click('[data-a=boss][data-cle=ici]');
  await page.waitForSelector('canvas');
  assert.match(await page.textContent('.arene'), /Orignal géant/);
  await toutJouer(page, 'moine');
  await page.waitForSelector('.resultat', { timeout: 40000 });
  assert.match(await page.textContent('.resultat'), /Forêt Boréale est libérée/);
  const p = (await etat(page)).profils[0];
  assert.equal(p.heros.boss.ici, 1);
  assert.ok(p.heros.gagne >= 100 + 10);
  // Continuer ramène à la carte, où la région est libérée.
  await page.click('.resultat [data-a=suite]');
  await page.waitForSelector('.nom-region.libre');
  assert.match(await page.textContent('.nom-region.libre'), /Forêt Boréale.*Région libérée/s);
  assert.match(await page.textContent('.bourse-boutique'), /1 sur 6/);
}, { profil: { petit: true, heros: { actif: true, pleins: { alouette: 1, fontaine: 2, 'saint-malo': 1, aviron: 1 } } } });

essai('aventure, ambiance : avec la glace il neige derrière les notes, sans l’aventure le décor ne bouge pas', async (page) => {
  // Le bas gauche du dessin est vide avant de commencer : seul le décor peut le faire changer.
  const vide = () => page.evaluate(() => {
    const t = document.querySelector('canvas');
    return t.getContext('2d').getImageData(0, Math.round(t.height * 0.15), Math.round(t.width * 0.2), Math.round(t.height * 0.4)).data.join();
  });
  await ouvrir(page, 'clair');
  await page.waitForTimeout(400);
  const avant = await vide();
  await page.waitForTimeout(500);
  assert.notEqual(await vide(), avant, 'il neige');
  await page.click('[data-a=retour]');
  await page.click('nav [data-a=accueil]');
  await page.click('.carte-aventure');
  await page.click('[data-a=basculer]');
  await ouvrir(page, 'clair');
  await page.waitForTimeout(400);
  const calme = await vide();
  await page.waitForTimeout(500);
  assert.equal(await vide(), calme, 'rien ne bouge hors de l’aventure');
}, { profil: { toutOuvert: true, heros: { actif: true, gagne: 100, objets: ['glace'], porte: { notes: 'glace' } } } });

essai('aventure, marteau du tonnerre : l’éclair tombe et le tonnerre gronde pendant le combat', async (page) => {
  await page.evaluate(() => {
    window.vus = { eclairs: 0, tonnerres: 0 };
    const { stroke } = CanvasRenderingContext2D.prototype;
    CanvasRenderingContext2D.prototype.stroke = function (...a) { if (this.strokeStyle === '#7fb4ff') window.vus.eclairs += 1; return stroke.apply(this, a); };
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer?.duration > 1.5) window.vus.tonnerres += 1; return start.apply(this, a); };
  });
  await ouvrir(page, 'clair');
  await page.click('[data-mode=tempo]'); // le morceau est neuf : il s'ouvre doucement
  assert.deepEqual(await page.evaluate(() => window.vus), { eclairs: 0, tonnerres: 0 });
  await jouerAuTempo(page, 'clair');
  await page.waitForFunction(() => window.vus.eclairs > 3 && window.vus.tonnerres > 0, null, { timeout: 20000 });
}, { profil: { heros: { actif: true, gagne: 3000, objets: ['dague', 'hache', 'lames', 'trident', 'marteau'], porte: { arme: 'marteau' } } } });

essai('aventure, recommencer à zéro : un clic ne suffit pas, l’or et la carte repartent, les étoiles restent', async (page) => {
  await page.click('.carte-aventure');
  await page.click('[data-a=recommencer]');
  assert.match(await page.textContent('.fiche'), /Test.*perdra son rang \(Légende\).*Les étoiles, les leçons/s);
  await page.click('[data-maintenir]');
  assert.equal((await etat(page)).profils[0].heros.gagne, 800, 'un simple clic ne fait rien');
  await page.locator('[data-maintenir]').hover();
  await page.mouse.down();
  await page.waitForSelector('.titre-heros', { timeout: 4000 });
  await page.mouse.up();
  assert.match(await page.textContent('.titre-heros'), /Apprenti/);
  assert.equal(await page.locator('[data-a=recommencer]').count(), 0);
  const p = (await etat(page)).profils[0];
  assert.deepEqual([p.heros.gagne, p.heros.boss, p.heros.objets], [0, {}, []]);
  assert.equal(p.morceaux.clair, 3);
  await page.click('[data-a=carte]');
  assert.equal(await page.locator('.nom-region.libre').count(), 0);
}, { profil: { morceaux: { clair: 3 }, heros: { actif: true, gagne: 800, objets: ['dague'], pleins: { clair: 3 }, boss: { ici: 1 } } } });

essai('accompagnement : attend l’étudiant, sort sur le canal 11, s’éteint en quittant', async (page) => {
  await ouvrir(page, 'clair');
  await attendre(1500);
  assert.equal((await envoisNotes(page)).length, 0);
  await enfoncer(page, 60);
  await attendre(100);
  const n = await envoisNotes(page);
  assert.deepEqual(n.map((d) => d[1]), [48, 52, 55]);
  assert.ok(n.every((d) => (d[0] & 15) === 10));
  await page.click('[data-a=retour]');
  await page.waitForSelector('.entete');
  const eteintes = await page.evaluate(() => fauxPiano.envois.filter((e) => (e.d[0] & 0xf0) === 0x80).length);
  assert.equal(eteintes, 3);
});

essai('instrument : les accords en cordes, la partie des mains reste au piano, choix gardé', async (page) => {
  await page.click('[data-a=reglages]');
  assert.match(await page.textContent('.version'), /Version \d+/);
  await page.selectOption('[name=instrument]', '2');
  const programmes = () => page.evaluate(() => fauxPiano.envois.filter((e) => (e.d[0] & 0xf0) === 0xc0).map((e) => [(e.d[0] & 15) + 1, e.d[1]]));
  assert.deepEqual((await programmes()).at(-1), [11, 49]);
  await page.click('[data-a=accueil]');
  await ouvrir(page, 'clair');
  await page.click('[data-mode=ecoute]');
  await attendre(1500);
  const n = await page.evaluate(() => fauxPiano.envois.filter((e) => (e.d[0] & 0xf0) === 0x90).map((e) => [(e.d[0] & 15) + 1, e.d[1]]));
  assert.ok(n.some(([c, m]) => c === 12 && m === 60), 'mélodie au piano');
  assert.ok(n.some(([c, m]) => c === 11 && m === 48), 'accords en cordes');
  assert.deepEqual((await programmes()).at(-1), [12, 0]);
  assert.equal((await etat(page)).reglages.instrument, 2);
});

/** Compte les sons de l'appareil : hauteur en numéro de touche, et niveau envoyé au haut-parleur. */
const ecouter = (page) => page.evaluate(async () => {
  const { Son } = await import('./src/son.js');
  window.sons = [];
  const jouer = Son.prototype.jouer;
  Son.prototype.jouer = function espion(on, midi, velocite, quand, cle) { window.leSon = this; if (on) window.sons.push([midi, String(cle).split(':')[0], velocite]); return jouer.call(this, on, midi, velocite, quand, cle); };
});
const sons = (page) => page.evaluate(() => window.sons);
const KEYSTATION = { nom: 'Keystation Mini 32', avecSortie: true };

essai('clavier sans son : tout sort de l’appareil, réglage retenu', async (page) => {
  await ecouter(page);
  await ouvrir(page, 'clair');
  await attendre(1500);
  await enfoncer(page, 60);
  await attendre(150);
  const s = await sons(page);
  assert.ok(s.some(([m, p, v]) => m === 60 && p === 'clavier' && v === 80), 'touche jouée');
  assert.ok(s.some(([m, p]) => m === 48 && p === 'accompagnement'), 'accords');
  assert.equal((await envoisNotes(page)).length, 0, 'rien vers la sortie muette');
  // Pédale : la note reste, puis s'éteint.
  await page.evaluate(() => fauxPiano.pedale(127));
  await enfoncer(page, 64);
  await attendre(200);
  assert.ok(await page.evaluate(() => leSon.voix.has('clavier:64')));
  await page.evaluate(() => fauxPiano.pedale(0));
  assert.ok(!await page.evaluate(() => leSon.voix.has('clavier:64')));
  await page.click('[data-a=retour]');
  await page.click('[data-a=reglages]');
  assert.ok(await page.isChecked('[data-son]'));
  await page.uncheck('[data-son]');
  await page.evaluate(() => { window.sons = []; });
  await enfoncer(page, 60);
  assert.equal((await sons(page)).length, 0);
  assert.deepEqual((await etat(page)).reglages.sonClaviers, { 'Keystation Mini 32': false });
}, { clavier: KEYSTATION });

/** Tout ce que l'application joue doit s'entendre dans l'appareil, et rien ne doit partir vers le clavier. */
const toutDansLAppareil = async (page) => {
  await ecouter(page);
  if ((await page.locator('[data-son]').count()) === 0) await page.click('[data-a=reglages]');
  if (!await page.isChecked('[data-son]')) await page.check('[data-son]');
  await page.click('[data-a=accueil]');
  await page.evaluate(() => { fauxPiano.envois.length = 0; });
  // Niveau réel envoyé au haut-parleur, sans que l'élève joue.
  const niveau = async (partie, ms = 1500) => {
    await page.evaluate(() => { window.sons = []; });
    let pic = 0;
    for (let t = 0; t < ms; t += 50) {
      await attendre(50);
      pic = Math.max(pic, await page.evaluate(() => {
        if (!window.leSon?.ctx) return 0;
        window.sonde ??= (() => { const a = leSon.ctx.createAnalyser(); leSon.sortie.connect(a); return a; })();
        const d = new Float32Array(2048); sonde.getFloatTimeDomainData(d);
        return Math.max(...d.map(Math.abs)) * 4;
      }));
    }
    assert.ok((await sons(page)).some((s) => s[1] === partie), `${partie} : ${JSON.stringify(await sons(page))}`);
    assert.ok(pic > 0.05, `${partie} s'entend (${pic})`);
    assert.equal((await envoisNotes(page)).length, 0, `${partie} : rien vers le clavier`);
    return pic;
  };
  await ouvrir(page, 'clair');
  await page.click('[data-mode=ecoute]');
  await niveau('mains', 1200);
  await niveau('accompagnement', 3500);
  await page.click('[data-mode=attente]');
  await attendre(900);
  await enfoncer(page, 60);
  await niveau('accompagnement', 100).catch(async () => { await enfoncer(page, 60); });
  await page.click('[data-a=retour]');
  await page.click('nav [data-a=improviser]');
  await page.click('[data-e=jazz]');
  await page.click('[data-id=blues]');
  await page.click('.voile [data-a=jouer]');
  await niveau('accompagnement', 4500);
  await page.click('[data-a=retour]');
};
essai('son dans l’application, Casio réglé à la main : accompagnement, impro et démonstration dans l’appareil', toutDansLAppareil);
essai('son dans l’application, sortie au nom différent : même chose', toutDansLAppareil, { clavier: { nom: 'USB MIDI 1', nomSortie: 'USB MIDI 2' } });
essai('son dans l’application, Keystation : même chose', toutDansLAppareil, { clavier: KEYSTATION });
essai('son dans l’application : la piste enregistrée est rejouée dans l’appareil', async (page) => {
  await ecouter(page);
  await page.click('[data-a=improviser]');
  await page.click('[data-a=libre]');
  await page.locator('[type=range]').fill('180');
  await page.click('[data-piste="0"]');
  await page.waitForSelector('text=Enregistrement : mesure 1');
  await enfoncer(page, 64);
  await attendre(500);
  await page.click('[data-piste="0"]');
  await page.waitForSelector('.pleine.p0');
  await attendre(1800);
  assert.ok((await sons(page)).some(([m, p]) => m === 64 && p === '0'), 'piste rejouée');
  assert.equal((await envoisNotes(page)).length, 0);
}, { clavier: KEYSTATION });

essai('clavier sans aucune sortie : le son de l’application s’active aussi', async (page) => {
  await ecouter(page);
  await enfoncer(page, 62);
  assert.deepEqual((await sons(page)).map((s) => s[0]), [62]);
}, { clavier: { nom: 'USB MIDI', avecSortie: false } });

essai('Casio : pas de son en double, activable à la main', async (page) => {
  await ecouter(page);
  await enfoncer(page, 60);
  assert.equal((await sons(page)).length, 0);
  await page.click('[data-a=reglages]');
  assert.ok(!await page.isChecked('[data-son]'));
  await page.check('[data-son]');
  await enfoncer(page, 60);
  assert.equal((await sons(page)).length, 1);
});

essai('son de l’appareil : dix notes fortes ne saturent pas, et une note douce reste douce', async (page) => {
  const mesures = await page.evaluate(async () => {
    const { Son } = await import('./src/son.js');
    const rendre = async (notes, velocite) => {
      const ctx = new OfflineAudioContext(1, 44100, 44100);
      const vrai = window.AudioContext;
      window.AudioContext = function faux() { return ctx; };
      const s = new Son();
      Object.defineProperty(ctx, 'state', { value: 'running' });
      s.reveiller();
      window.AudioContext = vrai;
      for (const m of notes) s.jouer(true, m, velocite);
      const d = (await ctx.startRendering()).getChannelData(0);
      let pic = 0; let debut = -1;
      for (let i = 0; i < d.length; i++) { pic = Math.max(pic, Math.abs(d[i])); if (debut < 0 && Math.abs(d[i]) > 0.01) debut = (i / 44100) * 1000; }
      return { pic, debut };
    };
    return { dix: await rendre([36, 40, 43, 48, 52, 60, 64, 67, 72, 76], 127), une: await rendre([60], 90), douce: await rendre([60], 30), forte: await rendre([60], 120) };
  });
  console.log('     ', JSON.stringify(mesures));
  assert.ok(mesures.dix.pic < 1, 'aucun écrêtage');
  assert.ok(mesures.une.debut < 5, 'la note part tout de suite');
  assert.ok(mesures.forte.pic > mesures.douce.pic * 3, 'la force compte');
  assert.ok(mesures.une.pic > 0.1);
});

essai('petit clavier : touche de gauche apprise, clavier placé sur l’air, une main à la fois', async (page) => {
  await page.click('[data-a=piano]');
  await page.waitForSelector('[data-placer]');
  await enfoncer(page, 36);
  await page.waitForSelector('text=C’est noté');
  await page.click('text=Continuer');
  await ouvrir(page, 'clair');
  await attendre(1200);
  await page.evaluate(() => { window.recues = []; });
  await enfoncer(page, 36); // la touche de gauche devient un do de l'air
  await attendre(120);
  await page.click('[data-a=retour]');
  await ouvrir(page, 'canon');
  assert.match(await page.textContent('.avis'), /une main à la fois/);
  assert.equal(await page.getAttribute('[data-mains=D]', 'aria-pressed'), 'true');
  await page.screenshot({ path: '/tmp/petit.png' });
}, { clavier: KEYSTATION });

essai('écho du piano et sonorités superposées : ignorés', async (page) => {
  await ouvrir(page, 'clair');
  await attendre(1200);
  await enfoncer(page, 50, 11); // renvoi de l'accompagnement
  await page.evaluate(() => { fauxPiano.enfoncer(60, 1); fauxPiano.enfoncer(60, 2); });
  await toutJouer(page, 'clair', 'D', 1);
  await page.waitForSelector('.resultat', { timeout: 8000 });
  assert.match(await page.textContent('.resultat'), /100 %/);
});

essai('morceaux : styles, filtre par niveau, un nouvel air joué au complet', async (page) => {
  await page.click('nav [data-a=morceaux]');
  await page.waitForSelector('[data-a=niveau]');
  assert.equal(await page.locator('.porte').count(), 8);
  await page.click('[data-a=niveau][data-n="1"]');
  assert.equal(await page.locator('.cadre[data-niveau="3"]:visible').count(), 0);
  assert.ok(await page.locator('.cadre[data-niveau="1"]:visible').count() > 10);
  await page.click('.cadre [data-id="bergere-noel"]');
  await page.waitForSelector('canvas');
  await toutJouer(page, 'bergere-noel');
  await page.waitForSelector('.resultat', { timeout: 9000 });
}, {});

essai('sans piano : on écoute un morceau et une grille, l’appareil joue', async (page) => {
  await page.evaluate(() => fauxPiano.brancher(false));
  const compter = () => page.evaluate(async () => {
    const { Son } = await import('/src/son.js');
    if (!Son.prototype.vrai) { Son.prototype.vrai = Son.prototype.jouer; window.joues = 0; Son.prototype.jouer = function (on, ...r) { if (on) window.joues++; return this.vrai(on, ...r); }; }
    const n = window.joues; window.joues = 0; return n;
  });
  await compter();
  await ouvrir(page, 'clair');
  await page.waitForSelector('text=Branche le piano et allume-le');
  await page.click('text=Écouter sans piano');
  await attendre(2500);
  assert.ok(await page.locator('.voile').isHidden(), 'la partition est visible');
  assert.ok(await compter() > 1, 'le son sort de l’appareil');
  await page.click('[data-a=pause]');
  await page.click('.voile [data-a=partir]');
  await attendre(1500);
  assert.ok(await compter() > 0, 'pause et reprise marchent aussi');
  await page.click('[data-mode=attente]');
  await page.waitForSelector('text=Branche le piano et allume-le');
  await page.evaluate(() => fauxPiano.brancher(true));
  await page.waitForSelector('.voile [data-a=partir]');
  await page.click('[data-a=retour]');
  await page.evaluate(() => fauxPiano.brancher(false));
  await page.click('nav [data-a=improviser]');
  await page.click('[data-id=carillon]');
  await page.click('text=Écouter sans piano');
  await attendre(4000);
  assert.ok(await compter() > 1);
  assert.ok(await page.locator('.piste-c button').first().isDisabled(), 'pas d’enregistrement sans piano');
  await page.evaluate(() => fauxPiano.brancher(true));
  await attendre(200);
  assert.equal(await page.locator('[aria-label=Pause]').count(), 1, 'la musique continue au branchement');
  assert.ok(await page.locator('.piste-c button').first().isEnabled());
});

essai('câble débranché : pause, puis reprise au même endroit', async (page) => {
  await ouvrir(page, 'clair');
  await attendre(900);
  await enfoncer(page, 60);
  await page.evaluate(() => fauxPiano.brancher(false));
  await page.waitForSelector('text=Branche le piano et allume-le');
  await page.evaluate(() => fauxPiano.brancher(true));
  await page.click('.voile [data-a=partir]');
  await toutJouer(page, 'clair', 'D', 1);
  await page.waitForSelector('.resultat', { timeout: 8000 });
});

essai('au tempo : la première note donne le départ, les oublis coûtent des étoiles', async (page) => {
  await ouvrir(page, 'alouette');
  await page.click('[data-mode=tempo]');
  await attendre(600);
  assert.ok(await page.isVisible('.depart'));
  await enfoncer(page, 60);
  await attendre(400);
  assert.ok(await page.isVisible('.decompte'));
  await page.waitForSelector('.resultat', { timeout: 25000 });
  assert.ok(await page.isVisible('[data-a=ralentir]'));
  await page.click('[data-a=revoir]');
  assert.ok(await page.isVisible('.mesures'));
});

essai('outils : boucle, mains, vitesse, affichage', async (page) => {
  await ouvrir(page, 'joie-deux');
  await page.click('[data-mains=G]');
  await page.click('[data-a=boucle]');
  await page.click('[data-mesure="2"]');
  await page.click('[data-mesure="4"]');
  assert.equal(await page.locator('[data-mesure][aria-pressed=true]').count(), 3);
  await page.locator('input[type=range]').fill('50');
  assert.match(await page.textContent('[data-v]'), /50/);
  await page.click('[data-a=vue]');
  await page.click('[data-a=accompagnement]');
  await attendre(300);
});

const xml = `<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Petit air</work-title></work>
<part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1">
<attributes><divisions>2</divisions><key><fifths>1</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves></attributes>
<direction><sound tempo="90"/></direction><harmony><root><root-step>A</root-step></root><kind>minor</kind></harmony>
<note><pitch><step>F</step><alter>1</alter><octave>4</octave></pitch><duration>4</duration><staff>1</staff></note>
<note><pitch><step>G</step><octave>4</octave></pitch><duration>4</duration><tie type="start"/><staff>1</staff></note>
<backup><duration>8</duration></backup><note><pitch><step>G</step><octave>2</octave></pitch><duration>8</duration><staff>2</staff></note>
<note><chord/><pitch><step>B</step><octave>2</octave></pitch><duration>8</duration><staff>2</staff></note></measure>
<measure number="2"><note><pitch><step>G</step><octave>4</octave></pitch><duration>8</duration><tie type="stop"/><staff>1</staff></note></measure></part></score-partwise>`;
function zip(fichiers) {
  const locaux = [];
  const central = [];
  let pos = 0;
  for (const [nom, texte] of fichiers) {
    const n = Buffer.from(nom);
    const d = deflateRawSync(Buffer.from(texte));
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(d.length, 18); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(pos, 42);
    locaux.push(l, n, d); central.push(c, n); pos += 30 + n.length + d.length;
  }
  const c = Buffer.concat(central);
  const f = Buffer.alloc(22); f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(fichiers.length, 10); f.writeUInt32LE(c.length, 12); f.writeUInt32LE(pos, 16);
  return Buffer.concat([...locaux, c, f]);
}
const importes = (page) => page.evaluate(() => new Promise((ok) => { const r = indexedDB.open('piano-man'); r.onsuccess = () => { const q = r.result.transaction('morceaux').objectStore('morceaux').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; }));

essai('import : MIDI, MusicXML, MXL, fichier invalide, retrait', async (page) => {
  await rayon(page, 'famille');
  const joie = MORCEAUX['joie-deux'];
  const midi = ecrireMidi(['D', 'G'].map((m, i) => ({ nom: m, canal: i, notes: joie.notes.filter((n) => n.main === m) })), { bpm: 84 });
  await page.setInputFiles('input[type=file]', { name: 'Ma chanson.mid', mimeType: 'audio/midi', buffer: Buffer.from(midi) });
  assert.equal(await page.inputValue('[name=titre]'), 'Ma chanson');
  await page.click('.principal');
  await page.waitForSelector('text=Ma chanson');
  await page.click('button:has-text("Ma chanson")');
  await attendre(500);
  await page.click('[data-a=retour]');
  await page.setInputFiles('input[type=file]', { name: 'a.musicxml', mimeType: '', buffer: Buffer.from(xml) });
  await page.click('.principal');
  await page.waitForSelector('text=Petit air');
  const m = (await importes(page)).find((x) => x.titre === 'Petit air');
  assert.deepEqual(m.notes.map((n) => [n.midi, n.main, n.debut, n.duree]), [[43, 'G', 0, 4], [47, 'G', 0, 4], [66, 'D', 0, 2], [67, 'D', 2, 6]]);
  assert.deepEqual([m.quintes, m.tempos[0].bpm, m.symboles[0].symbole], [1, 90, 'Am']);
  const mxl = zip([['META-INF/container.xml', '<container><rootfiles><rootfile full-path="p.xml"/></rootfiles></container>'], ['p.xml', xml.replace('Petit air', 'Air compressé')]]);
  await page.setInputFiles('input[type=file]', { name: 'b.mxl', mimeType: '', buffer: mxl });
  await page.click('.principal');
  await page.waitForSelector('text=Air compressé');
  await page.setInputFiles('input[type=file]', { name: 'c.mid', mimeType: '', buffer: Buffer.from('MThdnimporte') });
  await page.waitForSelector('text=Importation impossible');
  await page.locator('[data-a=modifier]').first().click();
  await page.click('[data-a=retirer]');
  await page.waitForSelector('text=est dans la corbeille');
  assert.equal((await importes(page)).filter((m) => !m.jete).length, 2);
});

essai('import de plusieurs fichiers : dossier, doublon, fichier illisible, puis titre et image changés', async (page) => {
  const fichier = (nom, id) => ({ name: nom, mimeType: '', buffer: Buffer.from(ecrireMidi(['D', 'G'].map((m, i) => ({ nom: m, canal: i, notes: MORCEAUX[id].notes.filter((n) => n.main === m) })))) });
  await rayon(page, 'famille');
  await page.setInputFiles('input[type=file]', [fichier('Un_air.mid', 'joie-deux'), fichier('Deux.mid', 'menuet'), { name: 'photo.mid', mimeType: '', buffer: Buffer.from('MThdnimporte') }]);
  await page.waitForSelector('text=2 morceaux à ajouter');
  await page.waitForSelector('text=photo.mid');
  await page.locator('summary').first().click();
  await page.screenshot({ path: '/tmp/import-plusieurs.png', fullPage: true });
  await page.fill('[name=dossier]', 'Films');
  await page.click('.principal');
  await page.waitForSelector('h2:has-text("Films")');
  await page.waitForSelector('text=Ajouté par Test');
  await page.screenshot({ path: '/tmp/import-liste.png' });
  assert.deepEqual((await importes(page)).map((m) => [m.titre, m.dossier, m.par]).sort(), [['Deux', 'Films', 'Test'], ['Un air', 'Films', 'Test']]);
  await page.setInputFiles('input[type=file]', [fichier('Encore.mid', 'menuet'), fichier('Trois.mid', 'joie')]);
  await page.waitForSelector('text=Déjà importé');
  await page.click('.principal');
  await page.waitForSelector('button:has-text("Trois")');
  assert.equal((await importes(page)).length, 3, 'le doublon n’est pas coché');
  await page.click('.cadre:has-text("Deux") [data-a=modifier]');
  await page.fill('[name=titre]', 'Menuet de papa');
  await page.click('[data-v="🐉"]');
  await page.screenshot({ path: '/tmp/import-fiche.png' });
  await page.click('.principal');
  await page.waitForSelector('.tuile:has-text("Menuet de papa"):has-text("🐉")');
  await page.click('.tuile:has-text("Menuet de papa")');
  await page.waitForSelector('canvas');
});

essai('mise à jour : les morceaux importés avec une ancienne version restent', async (page) => {
  const titre = await page.evaluate(async () => {
    await new Promise((ok) => { indexedDB.deleteDatabase('piano-man').onsuccess = ok; });
    await new Promise((ok) => {
      const r = indexedDB.open('piano-man', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('morceaux', { keyPath: 'id' }).put({ id: 'x', titre: 'Ancien', notes: [] });
      r.onsuccess = () => { r.result.close(); ok(); };
    });
    const stock = await import('/src/stockage.js');
    await stock.seances();
    return (await stock.morceauxImportes())[0].titre;
  });
  assert.equal(titre, 'Ancien');
});

const seances = (page) => page.evaluate(async () => (await import('/src/stockage.js')).seances());

/** Joue le combat d'impro, toujours à plusieurs notes à la fois : le motif au bon moment, puis l'accord éclairé. */
const joueurImpro = () => {
  const faites = new Set();
  window.annonces = [];
  window.essais = [];
  const appuyer = (m) => { fauxPiano.enfoncer(m); setTimeout(() => fauxPiano.relacher(m), 90); };
  const suivre = () => {
    const ecran = document.querySelector('.combat-impro')?.ecran;
    if (!ecran || ecran.combat.gagne !== null) return;
    requestAnimationFrame(suivre);
    const { combat, seance } = ecran;
    const annonce = document.querySelector('.annonce').textContent;
    if (annonce && window.annonces.at(-1) !== annonce) window.annonces.push(annonce);
    if (!seance.enCours) return;
    const pos = seance.position(performance.now());
    if (combat.phase === 'parade') {
      const n = combat.attendues.find((x) => !x.faite && !x.essayee && pos >= combat.echange.parade.debut + x.t);
      if (n) { n.essayee = true; appuyer(n.midi - 4); appuyer(n.midi); appuyer(n.midi - 12); }
    } else if (combat.libre) {
      const t = Math.floor(pos);
      if (faites.has(t) || t < combat.place.debut || t % 4 === 3) return;
      faites.add(t);
      const touches = ecran.aJouer(pos).map((x) => x.midi).filter((m) => m >= 60).sort((a, c) => a - c);
      appuyer(touches[t % 4]); appuyer(touches[t % 4] - 12); appuyer(combat.echange.solo ? touches[(t + 1) % 4] - 12 : touches[t % 4] - 1); // un accord juste dans les solos ; ailleurs une poignée sans bonus, sinon le boss tombe avant le solo de quatre mesures
    }
  };
  suivre();
};
essai('combat d’impro : parer, improviser, voir le boss essayer et le compagnon bondir, gagner', async (page) => {
  await page.click('[data-a=improviser]');
  await page.click('[data-e=epique]');
  await page.click('[data-a=combat-impro][data-id=conquete]');
  await attendre(300);
  await page.screenshot({ path: '/tmp/impro-invite.png' });
  await enfoncer(page, 69);
  await page.waitForSelector('.decompte:not([hidden])');
  await page.waitForSelector('[data-phase=boss]');
  await page.evaluate(joueurImpro);
  await attendre(1200);
  await page.screenshot({ path: '/tmp/impro-boss.png' });
  await page.waitForSelector('[data-phase=souffle] .annonce:text("3")');
  await page.screenshot({ path: '/tmp/impro-souffle.png' });
  await page.waitForSelector('[data-phase=souffle] .annonce:text("1")');
  await page.waitForSelector('[data-phase=parade]');
  await attendre(900);
  await page.screenshot({ path: '/tmp/impro-parade.png' });
  await page.waitForSelector('[data-phase=impro]');
  assert.match(await page.textContent('.annonce'), /^Impro : 2 mesures !$/);
  await attendre(3000);
  await page.screenshot({ path: '/tmp/impro-attaque.png' });
  await page.waitForSelector('[data-phase=essai] .compagnon.bondit', { timeout: 10000 });
  await attendre(250);
  await page.screenshot({ path: '/tmp/impro-essai.png' });
  await page.waitForSelector('[data-phase=solo]', { timeout: 20000 });
  await attendre(3500);
  await page.screenshot({ path: '/tmp/impro-solo.png' });
  assert.ok(await page.evaluate(() => { const { ecran } = document.querySelector('.combat-impro'); const p = ecran.seance.position(performance.now()); return ecran.moteur(p).notes.length && ecran.moteur(p).notes.every((n) => n.debut >= p - 0.13); }), 'les notes du solo montent');
  await page.waitForSelector('[data-phase=replique]');
  await attendre(1500);
  await page.screenshot({ path: '/tmp/impro-replique.png' });
  // La foudre dure une demi-seconde : on la guette avant qu'elle tombe.
  const foudre = page.waitForFunction(() => { if (document.querySelector('.verdict').hidden) return false; const c = document.querySelector('.eclats-impro'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((x) => x); }, null, { timeout: 25000 });
  await page.waitForSelector('.verdict:not([hidden])', { timeout: 20000 });
  await attendre(120);
  // Avant la capture : elle prend parfois plus de temps que la foudre, qui dure une demi-seconde.
  await foudre;
  await page.screenshot({ path: '/tmp/impro-eclat.png' });
  assert.equal(await page.evaluate(() => document.querySelector('.combat-impro').ecran.solos[0].gagnant), 'heros');
  assert.match(await page.textContent('.arene .mot'), /TONNERRE/);
  await attendre(900);
  await page.screenshot({ path: '/tmp/impro-verdict.png' });
  assert.match(await page.textContent('.note-solo.gagne small'), /Notes plaquées : \+\d+/);
  const [moi, lui] = (await page.locator('.note-solo strong').allTextContents()).map(Number);
  assert.match(await page.textContent('.qui-gagne'), Math.abs(moi - lui) < 11 ? /^Égalité/ : new RegExp(`${moi > lui ? '^Tu gagnes' : 'gagne'} de ${Math.abs(moi - lui)} points`));
  await page.waitForSelector('.resultat', { timeout: 200000 });
  await page.screenshot({ path: '/tmp/impro-victoire.png' });
  assert.match(await page.textContent('.bilan'), /Victoire totale|Tu gagnes avec \d+ % d’avance/);
  assert.match(await page.textContent('.resultat'), /est battu/);
  // Le tas, l'annonce de la fin et la bourse disent le même montant.
  const verse = (await etat(page)).profils[0].heros.gagne - 2000;
  assert.ok(verse > 0, 'la victoire rapporte de l’or');
  const montre = Number(/💰 (\d+)/.exec(await page.textContent('.or-combat'))[1]);
  const total = await page.evaluate(() => { const { butin } = document.querySelector('.combat-impro').ecran; return [butin.combat, butin.or]; });
  assert.deepEqual([montre, verse], total);
  assert.match(await page.textContent('.butin'), new RegExp(`\\+${montre}$`));
  const annonces = await page.evaluate(() => window.annonces);
  assert.ok(annonces.includes('Le boss essaie ton impro…'), annonces.join(' | '));
  assert.ok(annonces.includes('Ton solo : 4 mesures !'), annonces.join(' | '));
  await page.click('[data-a=fini]');
  await attendre(300);
  await page.waitForSelector('[data-a=combat-impro][data-id=conquete]');
  await page.locator('[data-a=combat-impro][data-id=conquete]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: '/tmp/impro-grilles.png' });
  const tenues = await page.evaluate(() => {
    const s = new Set();
    for (const { d } of fauxPiano.envois) { const c = `${d[0] & 15}:${d[1]}`; if ((d[0] & 0xf0) === 0x90 && d[2]) s.add(c); else if ((d[0] & 0xe0) === 0x80) s.delete(c); }
    return s.size;
  });
  assert.equal(tenues, 0, 'aucune note oubliée');
}, { profil: { heros: { actif: true, or: 0, gagne: 2000, objets: ['souris', 'chat', 'marteau'], porte: { compagnon: 'chat', arme: 'marteau' } } } });

essai('combat d’impro : à l’oreille, pause, câble débranché et défaite', async (page) => {
  await page.click('[data-a=improviser]');
  await page.click('[data-e=epique]');
  await page.click('[data-a=combat-impro][data-id=bataille]');
  await page.click('[data-a=oreille]');
  assert.equal((await etat(page)).reglages.combatOreille, true);
  await enfoncer(page, 62);
  await page.waitForSelector('[data-phase=boss]');
  const montrees = await page.evaluate(() => { const { ecran } = document.querySelector('.combat-impro'); return ecran.moteur(0).notes.length; });
  assert.equal(montrees, 1, 'à l’oreille, une seule note est montrée');
  assert.ok(await page.isVisible('.mode-oreille'));
  await page.waitForSelector('[data-phase=parade]', { timeout: 10000 });
  assert.match(await page.textContent('.annonce'), /oreille/);
  await page.screenshot({ path: '/tmp/impro-oreille.png' });
  await page.click('.barre [data-a=jouer]');
  assert.match(await page.textContent('.voile'), /Joue une note/);
  await enfoncer(page, 62);
  await page.waitForSelector('[data-phase=boss]');
  await page.evaluate(() => fauxPiano.brancher(false));
  await page.waitForSelector('text=Branche le piano');
  await page.evaluate(() => fauxPiano.brancher(true));
  await page.waitForSelector('text=Joue une note');
  await enfoncer(page, 62);
  await page.waitForSelector('.resultat', { timeout: 100000 });
  assert.match(await page.textContent('.resultat'), /a gagné cette fois/);
  await page.screenshot({ path: '/tmp/impro-defaite.png' });
  await page.click('[data-a=rejouer]');
  await page.waitForSelector('text=Joue une note pour commencer');
});

essai('combat d’impro : marteler do ré, le boss trouve ça facile et renvoie le motif', async (page) => {
  await page.click('[data-a=improviser]');
  await page.click('[data-e=epique]');
  await page.click('[data-a=combat-impro][data-id=conquete]');
  await enfoncer(page, 60);
  await page.waitForSelector('[data-phase=impro]', { timeout: 20000 });
  await page.evaluate(() => { let i = 0; window.martele = setInterval(() => { const m = [60, 62][i++ % 2]; fauxPiano.enfoncer(m); fauxPiano.relacher(m); }, 100); });
  await page.waitForSelector('.arene .mot:text("Facile pour lui")');
  await page.screenshot({ path: '/tmp/impro-spam.png' });
  await page.waitForFunction(() => /renvoie/.test(document.querySelector('.annonce').textContent), null, { timeout: 90000 });
  await page.evaluate(() => clearInterval(window.martele));
  const { motif, equilibre } = await page.evaluate(() => { const { combat } = document.querySelector('.combat-impro').ecran; return { motif: combat.motif.map((n) => n.midi), equilibre: combat.equilibre }; });
  assert.ok(motif.length >= 4 && motif.every((m) => m === 60 || m === 62), String(motif));
  assert.ok(equilibre <= 0, 'marteler ne fait aucun mal');
  await page.screenshot({ path: '/tmp/impro-renvoi.png' });
});

essai('combat d’impro : chaque grille a son bouton, même en cherchant', async (page) => {
  await page.click('[data-a=improviser]');
  for (const e of await page.$$eval('[data-e]', (l) => l.map((b) => b.dataset.e))) {
    await page.click(`[data-e=${e}]`);
    const [grilles, combats] = await page.evaluate(() => ['grille', 'combat-impro'].map((a) => document.querySelectorAll(`#emotion [data-a=${a}]`).length));
    assert.ok(grilles > 0 && grilles === combats, `${e} : ${grilles} ${combats}`);
  }
  await page.fill('.recherche', 'mission');
  await page.click('#emotion [data-a=combat-impro][data-id=mission]');
  assert.doesNotMatch(await page.textContent('.voile'), /💰/, 'pas d’or hors de l’aventure');
  await enfoncer(page, 62);
  await page.waitForSelector('[data-phase=parade]', { timeout: 20000 });
});

/** Joue pour les deux joueurs : invente avec les notes de l'accord ; seul le joueur « bon » rejoue. */
const duellistes = (bon) => {
  const faites = new Set();
  window.annonces = [];
  const appuyer = (m) => { fauxPiano.enfoncer(m); setTimeout(() => fauxPiano.relacher(m), 90); };
  const suivre = () => {
    const ecran = document.querySelector('.duel-a-deux')?.ecran;
    if (!ecran || ecran.combat.gagne !== null) return;
    requestAnimationFrame(suivre);
    const { combat, seance } = ecran;
    const annonce = document.querySelector('.annonce').textContent;
    if (annonce && window.annonces.at(-1) !== annonce) window.annonces.push(annonce);
    if (!seance.enCours) return;
    const pos = seance.position(performance.now());
    if (!combat.libre && combat.phase === 'parade' && combat.joueur === bon) {
      const n = combat.attendues.find((x) => !x.faite && !x.essayee && pos >= combat.echange.parade.debut + x.t);
      if (n) { n.essayee = true; appuyer(n.midi); }
    } else if (combat.libre) {
      const t = Math.floor(pos);
      if (faites.has(t) || t < combat.place.debut || t % 4 === 3 || (combat.echange.solo && combat.joueur !== bon && t % 4)) return;
      faites.add(t);
      appuyer(ecran.aJouer(pos).map((x) => x.midi).filter((m) => m >= 60).sort((x, y) => x - y)[t % 4]);
    }
  };
  suivre();
};
essai('duel d’impro : choisir son rival, inventer, changer de place, rejouer, gagner, revanche', async (page) => {
  await page.click('[data-a=improviser]');
  await page.click('[data-e=epique]');
  await page.screenshot({ path: '/tmp/duel-grilles.png' });
  await page.click('[data-a=duel-impro][data-id=conquete]');
  assert.match(await page.textContent('.voile'), /Test commence/);
  assert.match(await page.textContent('.joueur-duel:last-child'), /Invité/);
  await page.selectOption('[name=rival]', '');
  await attendre(300);
  await page.screenshot({ path: '/tmp/duel-invite.png' });
  await enfoncer(page, 69);
  await page.waitForSelector('.duel-a-deux[data-phase=impro][data-joueur="0"]');
  await page.evaluate(duellistes, 1);
  await attendre(5500);
  await page.screenshot({ path: '/tmp/duel-impro.png' });
  await page.waitForSelector('[data-phase=souffle][data-joueur="1"]');
  await attendre(800);
  await page.screenshot({ path: '/tmp/duel-change.png' });
  await page.waitForSelector('[data-phase=parade][data-joueur="1"]');
  await attendre(1300);
  await page.screenshot({ path: '/tmp/duel-reprise.png' });
  await page.waitForSelector('[data-phase=impro][data-joueur="1"]');
  await page.waitForSelector('.verdict:not([hidden])', { timeout: 120000 });
  await attendre(900);
  await page.screenshot({ path: '/tmp/duel-verdict.png' });
  assert.match(await page.textContent('.qui-gagne'), /^Invité gagne de \d+ points !$/);
  await page.waitForSelector('.resultat', { timeout: 200000 });
  await page.screenshot({ path: '/tmp/duel-fin.png' });
  assert.match(await page.textContent('.resultat'), /Invité remporte le duel/);
  const annonces = await page.evaluate(() => window.annonces);
  for (const a of ['Test invente : 2 mesures !', 'Invité rejoue !', 'Invité invente : 2 mesures !', 'Test rejoue !']) assert.ok(annonces.includes(a), `${a} : ${annonces.join(' | ')}`);
  assert.ok(annonces.some((a) => /^À Invité de jouer… 8$/.test(a)), annonces.join(' | '));
  await page.click('[data-a=rejouer]');
  await page.waitForSelector('text=Test commence');
});

for (const viewport of [{ width: 800, height: 1100 }, { width: 915, height: 412 }]) {
  essai(`duel d’impro : tout tient à l’écran, à l’oreille (${viewport.width})`, async (page) => {
    await page.click('[data-a=improviser]');
    await page.click('[data-e=epique]');
    await page.click('[data-a=duel-impro][data-id=dragon]');
    await page.click('[data-a=oreille]');
    await page.screenshot({ path: `/tmp/duel-invite-${viewport.width}.png` });
    const tient = async (quoi) => {
      const hors = await page.evaluate(() => [...document.querySelectorAll('.barre button, .annonce, .ensuite, .piste-impro, .joueur-duel, .voile:not([hidden]) > *')]
        .filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1; }).map((e) => e.className));
      const voile = await page.evaluate(() => { const v = document.querySelector('.voile:not([hidden])'); return v ? v.scrollHeight - v.clientHeight : 0; });
      assert.deepEqual(hors, [], quoi);
      assert.ok(voile <= 1, `${quoi} : le panneau dépasse de ${voile}`);
    };
    await tient('invitation');
    await enfoncer(page, 64);
    await page.waitForSelector('[data-phase=impro]', { timeout: 15000 });
    await page.waitForSelector('.decompte:not([hidden])'); await page.waitForSelector('.decompte', { state: 'hidden' });
    await attendre(400);
    await enfoncer(page, 64); await attendre(700); await enfoncer(page, 67);
    await page.waitForSelector('[data-phase=souffle]', { timeout: 15000 });
    assert.equal(await page.evaluate(() => { const { ecran } = document.querySelector('.combat-impro'); return ecran.moteur(0).notes.length; }), 1, 'à l’oreille, une seule note est montrée');
    await attendre(400); // le titre grossit un instant en arrivant
    await tient('changement de place');
    await page.screenshot({ path: `/tmp/duel-${viewport.width}.png` });
    await page.click('.barre [data-a=jouer]');
    assert.match(await page.textContent('.voile'), /reprend|commence/);
  }, { viewport, profil: { nom: 'Maximilien-Alexandre' } });
}

essai('combat d’impro : pas offert aux petits', async (page) => {
  await page.waitForSelector('nav');
  assert.equal(await page.locator('[data-a=improviser]').count(), 0, 'pas de porte vers les grilles');
}, { profil: { petit: true } });

for (const viewport of [{ width: 800, height: 1100 }, { width: 915, height: 412 }]) {
  essai(`combat d’impro : tout tient à l’écran (${viewport.width})`, async (page) => {
    await page.click('[data-a=improviser]');
    await page.click('[data-e=epique]');
    await page.click('[data-a=combat-impro][data-id=dragon]');
    await attendre(300);
    await page.screenshot({ path: `/tmp/impro-invite-${viewport.width}.png` });
    const tient = async (quoi) => {
      const hors = await page.evaluate(() => [...document.querySelectorAll('.barre button, .annonce, .piste-impro, .voile:not([hidden]) > *')]
        .filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1; }).map((e) => e.className));
      const voile = await page.evaluate(() => { const v = document.querySelector('.voile:not([hidden])'); return v ? v.scrollHeight - v.clientHeight : 0; });
      assert.deepEqual(hors, [], quoi);
      assert.ok(voile <= 1, `${quoi} : le panneau dépasse de ${voile}`);
    };
    await tient('invitation');
    await enfoncer(page, 64);
    await page.waitForSelector('[data-phase=impro]', { timeout: 15000 });
    await attendre(300);
    await tient('impro');
    const large = await page.evaluate(() => document.querySelector('.piste-impro').getBoundingClientRect().width / innerWidth);
    assert.ok(large > 0.55, `piste trop étroite : ${large}`);
    await page.screenshot({ path: `/tmp/impro-${viewport.width}.png` });
  }, { viewport });
}

essai('improviser : la première note lance la grille, en cordes, sur le canal 11', async (page) => {
  await page.click('[data-a=improviser]');
  await page.click('[data-id=carillon]');
  await page.selectOption('[name=instrument]', '2');
  await enfoncer(page, 69);
  await page.waitForSelector('.case .ici');
  await page.waitForSelector('.decompte');
  await page.waitForSelector('.decompte', { state: 'hidden', timeout: 8000 });
  await attendre(400);
  const notes = await envoisNotes(page);
  assert.ok(notes.length && notes.every((d) => d[0] === 0x9a), 'accords sur le canal 11');
  assert.ok(await page.evaluate(() => fauxPiano.envois.some((e) => e.d[0] === 0xca && e.d[1] === 49)), 'cordes');
  await page.locator('[data-style]').nth(1).click();
  assert.equal(await page.locator('[data-style]').nth(1).getAttribute('aria-pressed'), 'true');
  await page.click('[data-a=retour]');
  await attendre(300);
  const reste = await page.evaluate(() => {
    const tenues = new Set();
    for (const { d } of fauxPiano.envois) {
      const on = (d[0] & 0xf0) === 0x90 && d[2];
      if (on) tenues.add(`${d[0] & 15}:${d[1]}`); else if ((d[0] & 0xe0) === 0x80) tenues.delete(`${d[0] & 15}:${d[1]}`); else if ((d[0] & 0xf0) === 0xb0 && [120, 123].includes(d[1])) tenues.clear();
    }
    return tenues.size;
  });
  assert.equal(reste, 0, 'aucune note oubliée');
  assert.equal((await seances(page)).length, 0, 'rien à garder sans prise');
});

essai('improviser : pause, reculer, avancer et choisir un accord', async (page) => {
  const ici = () => page.evaluate(() => [...document.querySelectorAll('.case')].findIndex((c) => c.querySelector('.ici')));
  await page.click('[data-a=improviser]');
  await page.click('[data-id=carillon]');
  await enfoncer(page, 69);
  await page.waitForSelector('.decompte');
  await page.waitForSelector('.decompte', { state: 'hidden', timeout: 8000 });
  await page.locator('.case').nth(4).click();
  assert.equal(await ici(), 4, 'on saute sans arrêter');
  await page.click('[aria-label=Pause]');
  await attendre(150);
  const avant = (await envoisNotes(page)).length;
  await attendre(900);
  assert.equal((await envoisNotes(page)).length, avant, 'silence');
  assert.equal(await ici(), 4, 'la place reste montrée');
  await page.click('[data-a=avancer]');
  await page.click('[data-a=avancer]');
  await page.click('[data-a=reculer]');
  assert.equal(await ici(), 5);
  await page.locator('.case').nth(2).click();
  assert.equal(await ici(), 2);
  await page.screenshot({ path: '/tmp/pause-impro.png' });
  await page.click('.barre [data-a=jouer]');
  await page.waitForSelector('.decompte:not([hidden])');
  assert.equal(await ici(), 2);
  await page.waitForSelector('.decompte', { state: 'hidden', timeout: 8000 });
  assert.equal(await ici(), 2);
  await page.click('[data-a=recommencer]');
  assert.equal(await ici(), 0);
});

essai('quatre mains : la pause permet d’aller à la section suivante', async (page) => {
  await page.click('[data-a=improviser]');
  await page.click('[data-e=noel]');
  await page.locator('[data-id^=quatre], [data-id*=anges]').first().click();
  await page.waitForSelector('.case');
  const nom = () => page.textContent('[data-section]');
  const premier = await nom();
  await page.click('[data-a=avancer]');
  await page.locator('[data-page]').nth(1).click();
  assert.notEqual(await nom(), premier);
  assert.equal(await page.locator('.case .ici').count(), 1);
  await page.click('[data-a=reculer]');
  assert.equal(await nom(), premier, 'reculer revient à la page d’avant');
});

essai('morceaux : en pause, on recule, on avance ou on choisit une mesure', async (page) => {
  await rayon(page, 'comptines');
  await page.locator('.tuile[data-id]').first().click();
  await page.waitForSelector('canvas');
  await page.click('[data-a=pause]');
  await page.waitForSelector('.place');
  assert.equal(await page.inputValue('[name=place]'), '0');
  await page.click('[data-a=avancer]');
  await page.click('[data-a=avancer]');
  await page.click('[data-a=reculer]');
  assert.equal(await page.inputValue('[name=place]'), '1');
  await page.fill('[name=place]', '3');
  assert.match(await page.textContent('[data-place]'), /Mesure/);
  await attendre(200);
  await page.screenshot({ path: '/tmp/pause-morceau.png' });
  await page.click('.voile [data-a=partir]');
  await attendre(300);
  await page.click('[data-a=pause]');
  assert.equal(await page.inputValue('[name=place]'), '3', 'on repart de là');
});

essai('émotions : chaque grille arrive avec son instrument, un autre choix est retenu pour elle seule', async (page) => {
  const programme = () => page.evaluate(() => fauxPiano.envois.filter((e) => e.d[0] === 0xca).at(-1)?.d[1]);
  await page.click('[data-a=improviser]');
  await page.click('[data-e=epique]');
  assert.equal(await page.locator('[data-e=epique]').getAttribute('aria-pressed'), 'true');
  await page.click('[data-id=bataille]');
  assert.equal(await page.inputValue('[name=instrument]'), '2');
  await enfoncer(page, 62);
  await attendre(200);
  assert.equal(await programme(), 49, 'cordes');
  await page.selectOption('[name=instrument]', '6');
  assert.equal(await programme(), 19, 'orgue');
  await page.click('[data-a=retour]');
  await attendre(300);
  assert.equal(await programme(), 0, 'le reste de l’application garde son piano');
  assert.equal(await page.locator('[data-e=epique]').getAttribute('aria-pressed'), 'true', 'retour à la même émotion');
  await page.click('[data-id=bataille]');
  assert.equal(await page.inputValue('[name=instrument]'), '6');
  await page.click('[data-a=retour]');
  await page.click('[data-e=suspense]');
  await page.click('[data-id=mission]');
  await enfoncer(page, 67);
  await page.waitForSelector('.decompte');
  await page.waitForSelector('.decompte', { state: 'hidden', timeout: 8000 });
  await page.click('[data-a=retour]');
  await page.click('[data-a=surprise]');
  await page.waitForSelector('.case');
});

essai('quatre mains : sections, accords enrichis, notes à viser, en haut, en bas et à deux', async (page) => {
  const visees = () => page.evaluate(() => [...document.querySelectorAll('.touches .but')].map((e) => Number(e.dataset.m)));
  await page.click('[data-a=improviser]');
  await page.click('[data-e=noel]');
  await page.click('[data-id=neige-jazz]');
  await page.selectOption('[name=section]', '1');
  assert.equal(await page.locator('.case').count(), 8);
  const simples = await page.locator('.case b').allTextContents();
  await page.click('[data-a=riche]');
  assert.notDeepEqual(await page.locator('.case b').allTextContents(), simples);
  await page.screenshot({ path: '/tmp/quatre-haut.png' });
  // En bas : l'application joue le haut.
  await page.selectOption('[name=role]', 'bas');
  await page.locator('[type=range]').fill('160');
  await enfoncer(page, 48);
  await page.waitForSelector('.decompte');
  await page.waitForSelector('.decompte', { state: 'hidden', timeout: 8000 });
  await attendre(2500);
  const haut = (await envoisNotes(page)).filter((d) => d[0] === 0x9a && d[2]);
  assert.ok(haut.length > 3 && haut.every((d) => d[1] >= 67), 'mélodie en haut seulement');
  await page.waitForSelector('.touches .but');
  const basses = await visees();
  assert.ok(basses.length && basses.every((m) => m < 48), 'la basse à jouer');
  await page.screenshot({ path: '/tmp/quatre-bas.png' });
  await page.selectOption('[name=role]', 'haut');
  await page.waitForFunction(() => document.querySelectorAll('.touches .but').length >= 4, null, { timeout: 3000 });
  await page.screenshot({ path: '/tmp/quatre-haut2.png' });
  // À deux : l'application se tait, le métronome reste.
  await page.selectOption('[name=role]', 'deux');
  await attendre(300);
  const avant = (await envoisNotes(page)).filter((d) => d[0] === 0x9a && d[2]).length;
  await attendre(1500);
  assert.equal((await envoisNotes(page)).filter((d) => d[0] === 0x9a && d[2]).length, avant, 'accompagnement muet');
  assert.ok(await page.locator('.frontiere').count() === 1 && await page.locator('[data-a=metronome]').isVisible());
  await page.screenshot({ path: '/tmp/quatre-deux.png' });
  // Une prise fixe la section ; tout se retrouve à la réouverture.
  await page.click('[data-piste="0"]');
  await page.waitForSelector('.piste-c.prise');
  await attendre(1900); // la prise part à la mesure suivante
  await enfoncer(page, 64);
  await page.waitForSelector('.pleine.p0', { timeout: 25000 });
  assert.ok(await page.locator('[name=section]').isDisabled());
  await attendre(200);
  const [s] = await seances(page);
  assert.deepEqual([s.role, s.section, s.riche, s.longueur], ['deux', 1, true, 32]);
  await page.click('[data-a=retour]');
  await page.click('[data-a=seance]');
  assert.deepEqual([await page.inputValue('[name=role]'), await page.inputValue('[name=section]'), await page.getAttribute('[data-a=riche]', 'aria-pressed')], ['deux', '1', 'true']);
  await page.click('[data-a=lecon]');
  await page.waitForSelector('[data-a=annuler]');
  await page.click('[data-a=annuler]');
  await page.click('[data-a=retour]');
});

essai('grille en boucle : le retour au début est annoncé, « Finir » annonce l’accord final', async (page) => {
  await page.click('[data-a=improviser]');
  await page.click('[data-e=noel]');
  await page.click('[data-id=neige-gospel]');
  await page.selectOption('[name=section]', '2');
  await page.locator('[type=range]').fill('180');
  await enfoncer(page, 65);
  await page.waitForSelector('.suite.proche', { timeout: 20000 });
  assert.match(await page.textContent('.suite'), /recommence/);
  await page.waitForSelector('.suite:not(.proche)');
  await page.click('[data-a=finir]');
  assert.match(await page.textContent('.suite'), /Pour finir\s+F6\s*$/);
});

essai('quatre mains : « En entier » tourne les pages, section par section', async (page) => {
  await page.click('[data-a=improviser]');
  await page.click('[data-e=noel]');
  await page.click('[data-id=vent-swing]');
  const premiere = await page.textContent('[data-section]');
  const annonce = await page.locator('.suite b').textContent();
  assert.match(await page.textContent('.suite'), /Ensuite, /);
  await page.locator('[type=range]').fill('180');
  await enfoncer(page, 65);
  await page.waitForSelector('.suite.proche', { timeout: 40000 });
  await page.screenshot({ path: '/tmp/suite.png' });
  await page.waitForFunction((n) => document.querySelector('[data-section]').textContent !== n, premiere, { timeout: 40000 });
  assert.equal(await page.locator('.case .ici').count(), 1);
  assert.equal(await page.locator('.case b').first().textContent(), annonce, 'le premier accord de la page suivante était annoncé');
  assert.equal(await page.locator('.case .suivant').count(), 1);
});

essai('envoyer une leçon : message à la connexion, réussite annoncée au créateur, statistiques', async (page) => {
  await page.evaluate(async () => {
    const stock = await import('/src/stockage.js');
    stock.creerProfil({ nom: 'Zoé', avatar: '🐸', petit: false });
    stock.creerProfil({ nom: 'Ben', avatar: '🐼', petit: false });
    const notes = [{ midi: 60, debut: 0, duree: 1, main: 'D', velocite: 64 }];
    await stock.garderMorceau({ id: 'maison-a', titre: 'Air de Test', icone: '🚀', auteur: 'Test', maison: true, quintes: 0, notes, mesures: [{ debut: 0, duree: 4, num: 4, den: 4, numero: 1 }], tempos: [{ temps: 0, bpm: 120 }], symboles: [], longueur: 4 });
  });
  const changer = async (nom) => { await page.click('[data-a=profils]'); await page.click(`.profil:has-text("${nom}")`); await page.waitForSelector('.entete, [data-a=suite]'); if (await page.$('[data-a=suite]')) await page.click('[data-a=suite]'); await page.waitForSelector('[data-courrier] button'); };
  await rayon(page, 'famille');
  await page.click('.cadre:has-text("Air de Test") [data-a=envoyer]');
  await page.click('.principal');
  await page.waitForSelector('text=Choisis au moins une personne');
  await page.click('[data-a=qui]:has-text("Zoé")');
  await page.click('text=Pour toi !');
  await page.screenshot({ path: '/tmp/envoyer.png' });
  await page.click('.principal');
  await page.waitForSelector('text=Zoé le verra');
  await page.click('[data-a=suite]');
  await page.click('[data-a=profils]');
  await page.waitForSelector('.profil:has-text("Zoé") .bulle:visible');
  assert.equal(await page.locator('.bulle:visible').count(), 1);
  await page.screenshot({ path: '/tmp/bulle.png' });
  await page.click('.profil:has-text("Zoé")');
  await page.waitForSelector('.courrier.neuf:has-text("Air de Test"):has-text("Pour toi !")');
  await page.screenshot({ path: '/tmp/recu.png' });
  await page.click('nav [data-a=morceaux]');
  await page.waitForSelector('h2:has-text("Pour toi")');
  await page.click('.tuile.neuve');
  await page.waitForSelector('canvas');
  await page.evaluate(async () => {
    const stock = await import('/src/stockage.js');
    const { noterEssai } = await import('/src/messages.js');
    const zoe = stock.lire().profils.find((p) => p.nom === 'Zoé');
    if (!Object.keys(zoe.lus ?? {}).length) throw new Error('ouvert mais pas lu');
    noterEssai(zoe, 'maison-a', { reussi: true });
    stock.noter(zoe, 'morceaux', 'maison-a', 2);
  });
  await page.click('[data-a=retour]');
  await page.waitForSelector('nav');
  assert.equal(await page.locator('h2:has-text("Pour toi")').count(), 0, 'réussi : plus en évidence');
  await changer('Test');
  await page.waitForSelector('.courrier.neuf:has-text("Zoé a réussi")');
  await page.click('[data-a=messages]');
  await page.waitForSelector('.courrier:has-text("réussi, 1 fois")');
  await page.screenshot({ path: '/tmp/messages.png', fullPage: true });
  await page.click('[data-a=envoyer]');
  await page.fill('[name=recherche]', 'menuet');
  assert.ok(await page.locator('[data-a=choix]:visible').count() >= 1);
  await page.locator('[data-a=choix]:visible').first().click();
  await page.waitForSelector('text=À qui');
  await page.click('[data-a=annuler]');
  await changer('Ben');
  assert.equal(await page.locator('.courrier').count(), 0);
});

essai('rayons : une porte, les petits voient d’abord les faciles, préférés gardés, retour à sa place', async (page) => {
  await rayon(page, 'comptines');
  assert.equal(await page.locator('.unite').count(), 1);
  await rayon(page, 'classiques');
  assert.equal(await page.locator('.unite').count(), 2, 'deux faciles, ce n’est pas un choix');
  await page.click('[data-a=tout-voir]');
  await page.waitForSelector('.unite >> nth=2');
  await page.click('.coeur[data-id=canon]');
  assert.equal(await page.getAttribute('.coeur[data-id=canon]', 'aria-pressed'), 'true');
  await page.click('.tuile[data-id=canon]');
  await page.waitForSelector('canvas');
  await page.click('[data-a=retour]');
  await page.waitForSelector('.tuile[data-id=canon]');
  assert.ok(await page.evaluate(() => { const r = document.querySelector('.tuile[data-id=canon]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'à l’écran');
  await page.click('[data-r=""]');
  await page.waitForSelector('.raccourcis:has-text("Préféré"):has-text("Canon")');
  assert.ok((await etat(page)).profils[0].favoris.canon > 0);
  await page.click('[data-r=favoris]');
  await page.waitForSelector('.titre-rayon');
  assert.equal(await page.locator('.tuile').count(), 1);
  for (const [width, height] of [[1280, 752], [800, 1280], [390, 800], [780, 360]]) {
    await page.setViewportSize({ width, height });
    for (const onglet of ['morceaux', 'chant']) for (const r of ['', 'ancienne', 'famille']) {
      await page.click(`nav [data-a=${onglet}]`);
      if (r) await page.click(`[data-r=${r}]`);
      await attendre(100);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${onglet} ${r} ${width}`);
      await page.screenshot({ path: `/tmp/rayons-${onglet}-${r || 'portes'}-${width}.png` });
    }
  }
}, { profil: { petit: true, essais: { choux: { n: 1, dernier: 5 } }, morceaux: { choux: 1, clair: 3 } } });

essai('rayons : de l’air entre les rangées, avec et sans « Pour toi »', async (page) => {
  /** Le plus petit espace entre deux rangées visibles d'un même écran. */
  const espace = () => page.evaluate(() => Math.min(...[...document.querySelectorAll('.page, [data-portes], [data-resultats]')].flatMap((e) => {
    const r = [...e.children].map((x) => x.getBoundingClientRect()).filter((x) => x.height);
    return r.slice(1).map((x, i) => x.top - r[i].bottom);
  })));
  for (const recu of [false, true]) {
    if (recu) {
      await page.evaluate(async () => {
        const stock = await import('/src/stockage.js');
        const { envoyer } = await import('/src/messages.js');
        const leo = stock.creerProfil({ nom: 'Léo', avatar: '🐸', petit: false });
        for (const [id, titre] of [['clair', 'Au clair de la lune'], ['canon', 'Canon']]) envoyer(leo, ['p1'], { id, titre });
        stock.sauver();
      });
    }
    for (const [width, height] of [[1920, 1080], [1280, 752], [800, 1280], [390, 800]]) {
      await page.setViewportSize({ width, height });
      for (const onglet of ['morceaux', 'chant']) for (const r of ['', 'noel', 'famille', 'favoris']) {
        await page.click(`nav [data-a=${onglet}]`);
        await page.waitForSelector('.porte');
        if (!r) assert.equal(await page.locator('h2:has-text("Pour toi")').count(), recu && onglet === 'morceaux' ? 1 : 0);
        if (r) { await page.click(`[data-r=${r}]`); await page.waitForSelector('.titre-rayon'); }
        assert.ok(await espace() >= 12, `${onglet} ${r} ${width} ${recu} : ${await espace()}`);
        if (!r) await page.screenshot({ path: `/tmp/espace-${onglet}-${recu ? 'recu-' : ''}${width}.png` });
      }
    }
  }
}, {});

essai('recherche : morceaux, grilles et chansons, avec ou sans accents', async (page) => {
  await page.click('nav [data-a=morceaux]');
  await page.waitForSelector('.recherche');
  assert.equal(await page.locator('.tuile').count(), 0, 'les portes seulement');
  await page.fill('.recherche', 'menuet');
  const trouves = await page.locator('.tuile:visible').count();
  assert.ok(trouves >= 1 && trouves < 10, String(trouves));
  await page.screenshot({ path: '/tmp/recherche.png' });
  await page.fill('.recherche', 'xyzzy');
  assert.ok(await page.locator('.rien').isVisible());
  await page.fill('.recherche', '');
  assert.equal(await page.locator('.tuile:visible').count(), 0);
  assert.equal(await page.locator('.porte:visible').count(), 8);
  await page.click('nav [data-a=improviser]');
  await page.waitForSelector('#emotion .tuile');
  await page.fill('.recherche', 'pirates');
  assert.equal(await page.locator('#emotion .tuile').count(), 1);
  await page.click('[data-e=noel]');
  assert.ok(await page.locator('#emotion .tuile').count() > 5 && await page.inputValue('.recherche') === '');
  await page.click('nav [data-a=chant]');
  await page.waitForSelector('[data-a=inventer]');
  await page.fill('.recherche', 'clair lune');
  assert.equal(await page.locator('.tuile:visible').count(), 1);
});

essai('enregistrer : deux pistes en boucle, muet, instrument, gardées et rouvertes, effacées', async (page) => {
  await page.click('[data-a=improviser]');
  await page.click('[data-a=libre]');
  await page.locator('[type=range]').fill('180');
  await page.click('[data-piste="0"]');
  await page.waitForSelector('text=Enregistrement : mesure 1');
  await enfoncer(page, 64);
  await attendre(400);
  await enfoncer(page, 67);
  await attendre(500);
  await page.click('[data-piste="0"]');
  await page.waitForSelector('.pleine.p0');
  await page.click('[data-piste="1"]');
  await page.waitForSelector('text=Enregistrement : mesure 1 sur 1');
  await enfoncer(page, 72);
  await page.waitForSelector('.pleine.p1', { timeout: 6000 });
  await attendre(1600);
  const notes = await envoisNotes(page);
  assert.ok(notes.some((d) => d[0] === 0x9c && d[1] === 64) && notes.some((d) => d[0] === 0x9c && d[1] === 67), 'piste 1 sur son canal');
  assert.ok(notes.some((d) => d[0] === 0x9d && d[1] === 72), 'piste 2 sur son canal');
  await page.click('[data-piste="0"]');
  assert.equal(await page.getAttribute('[data-piste="0"]', 'aria-pressed'), 'false');
  await page.click('[data-options="1"]');
  await page.selectOption('[name=instrument-piste]', '2');
  await attendre(200);
  const [s] = await seances(page);
  assert.deepEqual([s.longueur, s.pistes[0].muette, s.pistes[1].instrument, s.pistes[1].notes.length], [4, true, 2, 1]);
  await page.reload();
  await page.click('[data-a=choisir]');
  await page.waitForSelector('[data-a=ouvrir], .entete');
  if (await page.$('[data-a=ouvrir]')) { await page.click('[data-a=ouvrir]'); await page.click('text=Continuer'); }
  await page.click('[data-a=improviser]');
  await page.click('[data-a=seance]');
  assert.equal(await page.locator('.pleine').count(), 2);
  await page.click('[data-a=jouer]');
  await page.waitForSelector('text=Mesure 1 sur 1');
  for (const i of [0, 1]) {
    await page.click(`[data-options="${i}"]`);
    await page.click('[data-effacer]');
    await page.click('text=Effacer pour de bon');
  }
  await attendre(200);
  assert.equal((await seances(page)).length, 0);
});

essai('pédale : enregistrée, rejouée sur le canal de sa piste, relâchée en quittant et au retour du câble', async (page) => {
  const pedales = () => page.evaluate(() => fauxPiano.envois.filter((e) => (e.d[0] & 0xf0) === 0xb0 && e.d[1] === 64).map((e) => [e.d[0] & 15, e.d[2]]));
  await page.click('[data-a=improviser]');
  await page.click('[data-a=libre]');
  await page.locator('[type=range]').fill('180');
  await page.click('[data-piste="0"]');
  await page.waitForSelector('text=Enregistrement : mesure 1');
  await page.evaluate(() => fauxPiano.pedale(127));
  await page.waitForSelector('.touches.pedale');
  await enfoncer(page, 64);
  await attendre(500);
  await page.evaluate(() => fauxPiano.pedale(0));
  await attendre(300);
  await page.click('[data-piste="0"]');
  await attendre(1800);
  assert.ok((await pedales()).some(([c, v]) => c === 12 && v === 127), 'canal de la piste');
  assert.ok((await pedales()).every(([c, v]) => c === 12 || !v), 'aucune autre partie');
  await page.click('[data-options="0"]');
  await page.waitForSelector('text=Piste 1, avec pédale');
  assert.ok((await seances(page))[0].pistes[0].pedale.length >= 3);
  const n = (await pedales()).length;
  await page.evaluate(() => { fauxPiano.brancher(false); fauxPiano.brancher(true); });
  assert.ok((await pedales()).slice(n).some(([c, v]) => c === 12 && !v), 'relâchée au retour du câble');
  await page.click('[data-a=retour]');
  await attendre(300);
  assert.equal((await pedales()).at(-1)[1], 0);
});

essai('corbeille, nouveautés et bouton Envoyer dans le morceau', async (page) => {
  await page.evaluate(async () => {
    const d = JSON.parse(localStorage['piano-man:v1']); d.profils.push({ ...d.profils[0], id: 'p2', nom: 'Zoé' }); localStorage['piano-man:v1'] = JSON.stringify(d);
    const { MORCEAUX } = await import('/src/lecons.js');
    const stock = await import('/src/stockage.js');
    const base = { ...MORCEAUX['joie-deux'], maison: true, auteur: 'Zoé', parId: 'p2', date: Date.now() };
    await stock.garderMorceau({ ...base, id: 'maison-a', titre: 'Air neuf' });
    await stock.garderMorceau({ ...base, id: 'maison-b', titre: 'Air ancien', date: Date.now() - 20 * 86400000 });
    await stock.garderMorceau({ ...base, id: 'maison-c', titre: 'Vieux déchet', jete: Date.now() - 40 * 86400000 });
    await stock.garderSeance({ id: 's1', profil: d.profils[0].id, grille: null, bpm: 90, temps: 4, longueur: 4, date: Date.now(), pistes: [{ notes: [{ debut: 0, duree: 1, midi: 60, velocite: 80 }], muette: false, instrument: 0 }] });
  });
  await page.reload();
  await page.click('[data-a=choisir]');
  await page.waitForTimeout(400);
  if (await page.locator('[data-a=ouvrir]').count()) { await page.click('[data-a=ouvrir]'); await page.click('text=Continuer'); }
  await page.click('text=Nouveautés (1)');
  const nouveautes = page.locator('[data-nouveautes] .tuile');
  await nouveautes.first().waitFor();
  assert.match(await nouveautes.first().textContent(), /Air neuf.*De Zoé/s);
  await nouveautes.first().click();
  await page.click('[data-a=envoyer]');
  await page.click('.profil');
  await page.waitForSelector('text=À qui l’envoyer');
  await page.click('text=Annuler');
  await page.waitForSelector('canvas');
  await page.click('[data-a=retour]');
  await page.waitForSelector('text=Leçons maison');
  assert.equal(await nouveautes.count(), 0, 'ouvert une fois, ce n’est plus nouveau');
  assert.equal((await importes(page)).some((m) => m.id === 'maison-c'), false, 'vidé après trente jours');

  await page.click('[data-a=oublier][data-id=maison-a]');
  await page.click('[data-a=annuler-jete]');
  await page.waitForSelector('[data-a=oublier][data-id=maison-a]');
  await page.click('[data-a=oublier][data-id=maison-a]');
  await page.waitForSelector('text=« Air neuf » est dans la corbeille');
  assert.equal(await page.locator('[data-id=maison-a]').count(), 0);
  await page.click('text=Corbeille (1)');
  await page.waitForSelector('text=Jeté par');
  await page.screenshot({ path: '/tmp/corbeille.png' });
  await page.click('[data-a=recuperer]');
  await page.waitForSelector('text=La corbeille est vide');
  await page.click('[data-a=revenir]');
  await page.click('[data-a=oublier][data-id=maison-a]');
  await page.click('text=Corbeille (1)');
  await page.click('[data-a=detruire]');
  await page.click('text=Supprimer pour de bon');
  await page.waitForSelector('text=La corbeille est vide');
  assert.deepEqual((await importes(page)).map((m) => m.id), ['maison-b']);

  await page.click('nav [data-a=improviser]');
  await page.click('[data-a=seance]');
  await page.click('[data-a=envoyer]');
  await page.waitForSelector('text=À qui l’envoyer');
  await page.click('text=Annuler');
  await page.click('[data-a=retour]');
  await page.click('[data-a=oublier]');
  await page.click('text=Corbeille (1)');
  await page.click('[data-a=recuperer]');
  await page.click('[data-a=revenir]');
  await page.waitForSelector('[data-a=seance]');
});

essai('leçon maison : un joueur enregistre un air, un autre l’apprend', async (page) => {
  await page.evaluate(() => { const d = JSON.parse(localStorage['piano-man:v1']); d.profils.push({ ...d.profils[0], id: 'p2', nom: 'Zoé' }); localStorage['piano-man:v1'] = JSON.stringify(d); });
  await page.reload();
  const entrer = async (nom) => {
    await page.click(`[data-a=choisir]:has-text("${nom}")`);
    await page.waitForSelector('[data-a=ouvrir], .entete');
    if (await page.$('[data-a=ouvrir]')) { await page.click('[data-a=ouvrir]'); await page.click('text=Continuer'); }
    await rayon(page, 'famille');
  };
  await entrer('Test');
  await page.click('[data-a=creer]');
  assert.equal(await page.locator('[data-a=lecon]').isVisible(), false);
  await page.locator('[type=range]').fill('120');
  await page.click('[data-piste="0"]');
  await page.waitForSelector('text=Enregistrement : mesure 1');
  for (const m of [60, 62, 64]) { await enfoncer(page, m); await attendre(500); }
  await page.click('[data-piste="0"]');
  await page.click('[data-a=jouer]');
  await page.click('[data-a=lecon]');
  await page.fill('[name=titre]', '<b>Petit air</b>');
  await page.click('[data-a=image][data-v="🚀"]');
  await page.click('[data-a=ecouter]');
  await page.waitForSelector('canvas');
  await attendre(900);
  await page.click('[data-a=retour]');
  assert.equal(await page.inputValue('[name=titre]'), '<b>Petit air</b>', 'les choix restent après l’essai');
  assert.equal(await page.getAttribute('[data-v="🚀"]', 'aria-pressed'), 'true');
  await page.click('.fiche .principal');
  await page.waitForSelector('text=À qui l’envoyer');
  await page.click('text=Plus tard');
  await page.waitForSelector('.titre-rayon');
  await page.click('[data-a=profils]');
  await entrer('Zoé');
  const tuile = page.locator('.cadre [data-id^=maison-].tuile');
  assert.match(await tuile.innerText(), /🚀[\s\S]*<b>Petit air<\/b>[\s\S]*Test/);
  await tuile.click();
  await page.waitForSelector('[aria-label="Étape 1 sur 3"]');
  await page.waitForSelector('[aria-label="Étape 2 sur 3"]', { timeout: 9000 });
  await attendre(300);
  for (const m of [60, 62, 64]) { await enfoncer(page, m); await attendre(350); }
  await page.click('.resultat [data-a=suite]', { timeout: 9000 });
  await page.waitForSelector('[aria-label="Étape 3 sur 3"]');
  for (const m of [60]) await enfoncer(page, m);
  await page.click('.resultat [data-a=suite]', { timeout: 15000 });
  await page.waitForSelector('text=Bravo, Zoé');
  const d = await etat(page);
  assert.ok(Object.keys(d.profils[1].morceaux).some((k) => k.startsWith('maison-')) && !Object.keys(d.profils[0].morceaux).length, 'étoiles au bon joueur');
});

essai('enregistrer : câble débranché pendant une prise, puis reprise', async (page) => {
  await page.click('[data-a=improviser]');
  await page.click('[data-e=jazz]');
  await page.click('[data-id=blues]');
  await page.click('[data-piste="2"]');
  await page.waitForSelector('.prise');
  await page.evaluate(() => fauxPiano.brancher(false));
  await page.waitForSelector('text=Branche le piano');
  assert.equal(await page.locator('.prise').count(), 0);
  await page.evaluate(() => fauxPiano.brancher(true));
  // La place est gardée : on repart d'un appui, sans tout recommencer.
  await page.waitForSelector('.studio.pause');
  assert.ok(await page.locator('.voile').isHidden());
  await page.click('.barre [data-a=jouer]');
  await page.waitForSelector('[aria-label=Pause]');
});

essai('données protégées : demandé au démarrage, au branchement du code et dans les réglages', async (page, contexte) => {
  await contexte.addInitScript(() => { window.demandes = 0; window.accord = false; navigator.storage.persist = async () => { window.demandes += 1; return window.accord; }; });
  await page.reload();
  await page.click('[data-a=choisir]');
  await page.click('[data-a=ouvrir]');
  await page.click('text=Continuer');
  assert.equal(await page.evaluate(() => demandes), 1, 'au démarrage, avec un joueur');
  await page.click('[data-a=reglages]');
  await page.waitForSelector('[data-protection]:has-text("peut effacer")');
  await page.click('[data-a=famille]');
  const avant = await page.evaluate(async () => { (await import('/src/synchro.js')).synchro.brancher = async () => {}; return demandes; });
  await page.fill('[name=code]', 'AAAA');
  await page.click('.principal');
  await page.waitForSelector('.profils');
  assert.equal(await page.evaluate(() => demandes), avant + 1, 'au branchement du code');
  // Chrome change d'avis : les réglages le montrent, et la date reste celle du premier jour.
  await page.evaluate(() => { accord = true; localStorage['piano-man:depuis'] = new Date(2026, 2, 3, 14, 5).getTime(); });
  await page.click('[data-a=choisir]');
  await page.click('[data-a=reglages]');
  await page.waitForSelector('[data-protection]:has-text("protège les données"):has-text("3 mars")');
  // Sans joueur ni code, rien à protéger : on ne demande rien.
  const vide = await contexte.newPage();
  await vide.goto(url);
  await vide.evaluate(() => localStorage.clear());
  await vide.reload();
  await vide.waitForSelector('[name=nom]');
  assert.equal(await vide.evaluate(() => demandes), 0);
});

essai('sauvegarde et restauration', async (page) => {
  await page.click('[data-a=reglages]');
  const [t] = await Promise.all([page.waitForEvent('download'), page.click('[data-a=exporter]')]);
  const fichier = await t.path();
  const copie = JSON.parse(fs.readFileSync(fichier, 'utf8'));
  assert.equal(copie.etat.profils[0].lecons.l01, 3);
  copie.etat.profils[0].nom = 'Restauré';
  await page.setInputFiles('input[type=file]', { name: 's.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await page.waitForSelector('text=pas une sauvegarde');
  await page.setInputFiles('input[type=file]', { name: 's.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(copie)) });
  await page.waitForSelector('text=Restauré');
}, { profil: { lecons: { l01: 3 } } });

essai('suppression d’un joueur : appui bref sans effet, appui de deux secondes', async (page) => {
  await page.click('[data-a=reglages]');
  await page.click('.danger');
  await attendre(200);
  assert.equal((await etat(page)).profils.length, 1);
  const b = await page.locator('.danger').boundingBox();
  await page.mouse.move(b.x + 20, b.y + 20);
  await page.mouse.down();
  await attendre(2200);
  await page.mouse.up();
  assert.equal((await etat(page)).profils.length, 0);
  // Il attend dans la corbeille, avec ses étoiles.
  await page.click('[data-a=joueurs-jetes]');
  // Sur téléphone, debout ou couché, rien ne se chevauche ni ne sort de la fiche.
  const avant = page.viewportSize();
  for (const [width, height] of [[360, 640], [740, 360]]) {
    await page.setViewportSize({ width, height });
    assert.equal(await page.locator('.jete').first().evaluate((f) => {
      const boites = [...f.children].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); });
      const bord = f.getBoundingClientRect();
      return boites.every((a, i) => a.right <= bord.right && boites.every((b, j) => i >= j || a.right <= b.left || b.right <= a.left || a.bottom <= b.top + 1 || b.bottom <= a.top + 1));
    }), true, `fiche d’un joueur supprimé à ${width} × ${height}`);
  }
  await page.setViewportSize(avant);
  await page.click('[data-tenir]');
  await page.waitForSelector('text=Test');
  await page.click('[data-a=recuperer]');
  await page.waitForSelector('.profil:has-text("Test")');
  assert.deepEqual((await etat(page)).profils.map((p) => p.lecons), [{ l01: 3 }]);
  assert.equal(await page.locator('[data-a=joueurs-jetes]').count(), 0);
}, { profil: { lecons: { l01: 3 } } });

essai('deux fenêtres ouvertes : ce qui est gagné dans l’une reste, et s’affiche dans l’autre', async (page, contexte) => {
  const autre = await contexte.newPage();
  await autre.goto(url);
  await autre.waitForSelector('.profil:has-text("Test")');
  await page.evaluate(async () => { const s = await import('/src/stockage.js'); s.noter(s.lire().profils[0], 'lecons', 'l01', 3); s.creerProfil({ nom: 'Zoé', avatar: '🐸', petit: false }); });
  await autre.waitForSelector('.profil:has-text("Zoé")');
  await autre.evaluate(async () => { const s = await import('/src/stockage.js'); s.lire().reglages.volume = 0.5; s.sauver(); });
  // Chrome met quelques millisecondes à montrer à une fenêtre ce que l'autre vient d'écrire.
  await page.waitForFunction(() => JSON.parse(localStorage['piano-man:v1']).reglages.volume === 0.5);
  const e = await etat(page);
  assert.deepEqual([e.profils[0].lecons, e.profils.length, e.reglages.volume], [{ l01: 3 }, 2, 0.5]);
});

essai('hors ligne après la première visite', async (page, contexte) => {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await contexte.setOffline(true);
  await page.reload();
  await page.click('[data-a=choisir]');
  await page.waitForSelector('[data-a=ouvrir], .entete');
}, { adresse: '?horsligne' });

for (const [nom, viewport] of [['portrait', { width: 800, height: 1232 }], ['petite tablette', { width: 960, height: 552 }]]) {
  essai(`${nom} : rien ne déborde, cibles assez grandes`, async (page) => {
    const verifier = async (ou) => {
      const r = await page.evaluate(() => ({
        deborde: document.documentElement.scrollWidth > innerWidth,
        petites: [...document.querySelectorAll('button, select, label.simple')].filter((b) => { const x = b.getBoundingClientRect(); return x.width && (x.width < 56 || x.height < 56); }).map((b) => b.outerHTML.slice(0, 80)),
        coupes: [...document.querySelectorAll('.barre > *, .outils > *, .rang > *, .entete > *')].filter((b) => { const x = b.getBoundingClientRect(); return x.width && (x.right > innerWidth + 1 || x.left < -1); }).length,
      }));
      assert.deepEqual(r, { deborde: false, petites: [], coupes: 0 }, ou);
    };
    await verifier('accueil');
    await ouvrir(page, 'menuet');
    await verifier('jeu');
    const h = await page.locator('canvas').boundingBox();
    assert.ok(h.height > viewport.height * 0.5, `musique trop petite : ${h.height}`);
    await page.click('[data-a=retour]');
    await verifier('morceaux');
    await page.click('nav [data-a=accueil]');
    await page.evaluate(async () => { (await import('/src/stockage.js')).creerProfil({ nom: 'Zoé', avatar: '🐸', petit: false }); });
    await page.click('nav [data-a=accueil]');
    await page.click('[data-a=messages]');
    await verifier('messages');
    await page.click('[data-a=envoyer]');
    await verifier('choisir quoi envoyer');
    await page.locator('[data-a=choix]').first().click();
    await verifier('à qui envoyer');
    await page.click('[data-a=annuler]');
    await page.click('[data-a=improviser]');
    await verifier('improviser');
    for (const [emotion, id] of [['noel', 'traineau'], ['jazz', 'blues'], ['dramatique', 'secret'], ['colere', 'dispute'], ['majestueux', 'roi'], ['heroique', 'pirates'], ['suspense', 'horloge'], ['noel', 'anges-epique'], ['noel', 'sentier-jazz'], ['noel', 'vent-swing'], ['noel', 'neige-gospel']]) {
      await page.click(`[data-e=${emotion}]`);
      await verifier(`émotion ${emotion}`);
      await page.click(`[data-id=${id}]`);
      await enfoncer(page, 60);
      await attendre(200);
      await verifier(id);
      await page.locator('.barre [data-a=jouer]').click();
      await verifier(`${id} en pause`);
      const serre = await page.evaluate(() => [...document.querySelectorAll('.case span, .endroits button')].filter((e) => e.scrollWidth > e.clientWidth + 1 || [...e.children].some((x) => { const [r, c] = [x.getBoundingClientRect(), e.getBoundingClientRect()]; return r.top < c.top - 1 || r.bottom > c.bottom + 1; })).map((e) => e.textContent));
      await page.screenshot({ path: `/tmp/pause-${id}-${viewport.width}.png` });
      assert.deepEqual(serre, [], `coupé en pause : ${id}`);
      await page.locator('.barre [data-a=jouer]').click();
      await attendre(100);
      const c = await page.locator('.touches').boundingBox();
      await page.screenshot({ path: `/tmp/${id}-${viewport.width}.png` });
      assert.ok(c.y + c.height <= viewport.height + 1, 'clavier coupé');
      const coupes = await page.evaluate(() => [...document.querySelectorAll('.case span')].filter((e) => e.scrollWidth > e.clientWidth + 1 || [...e.children].some((x) => { const [r, c] = [x.getBoundingClientRect(), e.getBoundingClientRect()]; return r.top < c.top - 1 || r.bottom > c.bottom + 1; })).map((e) => e.textContent));
      assert.deepEqual(coupes, [], `accords coupés : ${id}`);
      await page.click('[data-a=retour]');
    }
    await page.click('[data-e=epique]');
    await page.click('[data-id=dragon]');
    await page.click('[data-piste="0"]');
    await page.waitForSelector('.decompte');
    await page.waitForSelector('.decompte', { state: 'hidden', timeout: 8000 });
    for (const m of [64, 67, 52]) await enfoncer(page, m);
    await page.waitForSelector('.pleine.p0', { timeout: 25000 });
    await page.click('[data-a=jouer]');
    await verifier('studio avec une piste');
    await page.screenshot({ path: `/tmp/studio-${viewport.width}.png` });
    await page.click('[data-a=lecon]');
    await verifier('leçon maison');
    await page.screenshot({ path: `/tmp/maison-${viewport.width}.png` });
    await page.click('[data-a=annuler]');
    await page.click('[data-a=retour]');
    await page.click('[data-a=reglages]');
    await verifier('réglages');
    await page.click('[data-a=accueil]');
    await page.click('.tuile:has-text("Bonjour, main gauche")');
    await attendre(300);
    await verifier('image');
    const bouton = await page.locator('.gros').boundingBox();
    assert.ok(bouton.y + bouton.height <= viewport.height, 'bouton hors de l’écran');
  }, { viewport });
}

/** Joue les notes d'un air en liant : chaque touche se relève un peu après la suivante. */
const jouerLie = (page, id, force, main = 'D') => page.evaluate(async ([notes, f]) => {
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  let avant = null;
  for (const n of notes) {
    if (avant === n.midi) { fauxPiano.relacher(avant); avant = null; }
    await pause(n.attente);
    fauxPiano.enfoncer(n.midi, 1, f);
    await pause(30);
    if (avant !== null) fauxPiano.relacher(avant);
    avant = n.midi;
  }
  fauxPiano.relacher(avant);
}, [MORCEAUX[id].notes.filter((n) => n.main === main).map((n, i, l) => ({ midi: n.midi, attente: Math.max(60, (n.debut - (l[i - 1]?.debut ?? -1) - 1.1) * (60000 / MORCEAUX[id].tempos[0].bpm) + 60) })), force]);

essai('toucher : réglage du clavier, monstre endormi, ruban et or', async (page) => {
  await page.click('[data-a=endormi]');
  await page.click('[data-id=clair]');
  for (const f of [70, 72, 74, 71]) await page.evaluate((v) => { fauxPiano.enfoncer(60, 1, v); fauxPiano.relacher(60); }, f);
  await page.waitForSelector('text=Bien fort');
  for (const f of [72, 73, 71, 74]) await page.evaluate((v) => { fauxPiano.enfoncer(60, 1, v); fauxPiano.relacher(60); }, f);
  await page.waitForSelector('.alerte'); // doux et fort se ressemblent
  for (const f of [70, 72, 74, 71, 120, 118, 122, 119]) await page.evaluate((v) => { fauxPiano.enfoncer(60, 1, v); fauxPiano.relacher(60); }, f);
  await page.waitForSelector('.dormeur canvas, .jeu .dormeur');
  assert.deepEqual((await etat(page)).reglages.touchers, { 'CASIO USB-MIDI': { doux: 72, fort: 120 } });
  await jouerLie(page, 'clair', 75);
  await page.waitForSelector('.resultat', { timeout: 15000 });
  assert.equal(await page.locator('.resultat .pleine').count(), 3);
  assert.match(await page.textContent('.resultat'), /dormi jusqu’au bout/);
  assert.match(await page.textContent('.bilan-ruban'), /Ruban de \d+ notes liées 💰 \+\d+/);
  const { heros, morceaux } = (await etat(page)).profils[0];
  assert.equal(morceaux['endormi-clair'], 3);
  assert.equal(morceaux.clair, undefined);
  assert.ok(heros.gagne >= 16, `or : ${heros.gagne}`);
}, { profil: { heros: { actif: true, gagne: 0 } } });

essai('toucher : marteler réveille le monstre, il se rendort, et détacher ne fait pas de ruban', async (page) => {
  await page.evaluate(() => { const e = JSON.parse(localStorage['piano-man:v1']); e.reglages.touchers = { 'CASIO USB-MIDI': { doux: 40, fort: 100 } }; localStorage['piano-man:v1'] = JSON.stringify(e); });
  await page.reload();
  await page.click('[data-a=choisir]');
  await page.waitForSelector('[data-a=ouvrir], .entete');
  if (await page.$('[data-a=ouvrir]')) { await page.click('[data-a=ouvrir]'); await page.click('text=Continuer'); }
  await page.click('[data-a=endormi]');
  await page.click('[data-id=clair]');
  const frapper = async (m, f) => { await page.evaluate(([n, v]) => { fauxPiano.enfoncer(n, 1, v); fauxPiano.relacher(n); }, [m, f]); await attendre(250); };
  await page.waitForSelector('.dormeur');
  await attendre(300);
  await frapper(60, 110);
  assert.equal(await page.getAttribute('.dormeur', 'data-etat'), 'oeil');
  await frapper(60, 110); await frapper(60, 110);
  assert.equal(await page.getAttribute('.dormeur', 'data-etat'), 'reveille');
  for (let i = 0; i < 5; i++) await frapper(61, 40);
  assert.equal(await page.getAttribute('.dormeur', 'data-etat'), 'dort');
  await frapper(62, 40); await attendre(500); await frapper(64, 40);
  assert.equal(await page.locator('.longueur-ruban:not([hidden])').count(), 0);
});

essai('semaine du royaume : cinq cibles, la victoire paie la prime une fois, même sur un air connu', async (page) => {
  assert.match(await page.textContent('[data-a=boutique]'), /premier objet/);
  await page.click('.semaine-accueil[data-a=carte]');
  assert.equal(await page.locator('.unite.semaine .cible').count(), 5);
  assert.equal(await page.locator('.envahie').count(), 1);
  assert.match(await page.textContent('.semaine'), /Bats tes cinq cibles/);
  if (process.env.VUE) { await attendre(500); await page.screenshot({ path: '/tmp/semaine.png' }); }
  // Dans la liste, on remplace un air par « Au clair de la lune », déjà réussi au complet.
  await page.evaluate(() => {
    const e = JSON.parse(localStorage['piano-man:v1']);
    const s = e.profils[0].heros.semaine;
    if (!s.cibles.includes('clair')) s.cibles[0] = 'clair';
    localStorage['piano-man:v1'] = JSON.stringify(e);
  });
  await page.reload();
  await page.click('[data-a=choisir]');
  await page.waitForSelector('[data-a=ouvrir], .entete');
  if (await page.$('[data-a=ouvrir]')) { await page.click('[data-a=ouvrir]'); await page.click('text=Continuer'); }
  await page.click('.semaine-accueil[data-a=carte]');
  await page.click('.cible[data-id=clair]');
  await page.waitForSelector('canvas');
  assert.match(await page.textContent('.or-combat'), /🎯 \+8/);
  await toutJouer(page, 'clair');
  await page.waitForSelector('.resultat', { timeout: 30000 });
  assert.match(await page.textContent('.resultat'), /Cible de la semaine \+8/);
  assert.match(await page.textContent('.resultat'), /Géant touché ⭐⭐⭐/);
  const { heros: h } = (await etat(page)).profils[0];
  assert.deepEqual(h.semaine.faites, ['clair']);
  assert.ok(h.gagne >= 48);
}, { profil: { petit: true, heros: { actif: true, gagne: 40, pleins: { clair: 3 } } } });

essai('géant de la famille : les étoiles de chacun le blessent, le dernier coup ouvre le coffre, une fois', async (page) => {
  // Un autre joueur de la famille l'a presque achevé cette semaine.
  await page.evaluate(async () => {
    const { lundi } = await import('./src/semaine.js');
    const e = JSON.parse(localStorage['piano-man:v1']);
    const coups = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`air${i}`, 3]));
    e.profils.push({ ...e.profils[0], id: 'p2', nom: 'Zoé', avatar: '🐸', heros: { actif: true, geants: { [lundi(Date.now())]: { v: 24, e: coups } } } });
    localStorage['piano-man:v1'] = JSON.stringify(e);
  });
  await page.reload();
  await page.click('[data-a=choisir][data-id=p1]');
  await page.waitForSelector('[data-a=ouvrir], .entete');
  if (await page.$('[data-a=ouvrir]')) { await page.click('[data-a=ouvrir]'); await page.click('text=Continuer'); }
  assert.match(await page.textContent('[data-geant-accueil]'), /Le géant de la famille/);
  await page.click('.semaine-accueil[data-a=carte]');
  assert.match(await page.textContent('[data-geant]'), /Il lui reste 3 ⭐ sur 24/);
  assert.match(await page.textContent('[data-geant] .parts'), /Zoé 21 ⭐/);
  if (process.env.VUE) { await page.locator('[data-geant]').scrollIntoViewIfNeeded(); await attendre(500); await page.screenshot({ path: '/tmp/geant.png' }); }
  await page.evaluate(() => {
    const e = JSON.parse(localStorage['piano-man:v1']);
    e.profils[0].heros.semaine.cibles[0] = 'clair';
    e.profils[0].heros.semaine.cibles = [...new Set(e.profils[0].heros.semaine.cibles)];
    localStorage['piano-man:v1'] = JSON.stringify(e);
  });
  await page.reload();
  await page.click('[data-a=choisir][data-id=p1]');
  await page.waitForSelector('[data-a=ouvrir], .entete');
  if (await page.$('[data-a=ouvrir]')) { await page.click('[data-a=ouvrir]'); await page.click('text=Continuer'); }
  await page.click('.semaine-accueil[data-a=carte]');
  await page.click('.cible[data-id=clair]');
  await page.waitForSelector('canvas');
  await toutJouer(page, 'clair');
  await page.waitForSelector('.resultat', { timeout: 30000 });
  const fin = await page.textContent('.resultat');
  assert.match(fin, /Géant vaincu en famille ! .+ \+60/);
  if (process.env.VUE) { await attendre(2500); await page.screenshot({ path: '/tmp/geant-fin.png' }); }
  const { gagne } = (await etat(page)).profils[0].heros;
  await page.reload();
  await page.click('[data-a=choisir][data-id=p1]');
  await page.waitForSelector('[data-a=ouvrir], .entete');
  if (await page.$('[data-a=ouvrir]')) { await page.click('[data-a=ouvrir]'); await page.click('text=Continuer'); }
  assert.match(await page.textContent('[data-geant-accueil]'), /Le géant est tombé/);
  assert.equal((await etat(page)).profils[0].heros.gagne, gagne);
  // Zoé, elle, trouve son coffre en revenant.
  await page.reload();
  await page.click('[data-a=choisir][data-id=p2]');
  await page.waitForSelector('[data-a=ouvrir], .entete');
  if (await page.$('[data-a=ouvrir]')) { await page.click('[data-a=ouvrir]'); await page.click('text=Continuer'); }
  assert.match(await page.textContent('[data-geant-accueil]'), /Ta part du coffre : 💰 60/);
  assert.equal((await etat(page)).profils[1].heros.gagne, 60);
}, { profil: { petit: true, heros: { actif: true, gagne: 40, pleins: { clair: 3 } } } });

essai('saison : en janvier, deux airs battus font venir le boss, qui laisse son souvenir ; en février, plus rien', async (page) => {
  const entrer = async () => {
    await page.reload();
    await page.click('[data-a=choisir]');
    await page.waitForSelector('[data-a=ouvrir], .entete');
    if (await page.$('[data-a=ouvrir]')) { await page.click('[data-a=ouvrir]'); await page.click('text=Continuer'); }
    await page.click('.semaine-accueil[data-a=carte]');
  };
  await page.clock.setFixedTime(new Date(2027, 0, 12, 18));
  await entrer();
  assert.match(await page.textContent('.saison'), /La chasse-galerie.*Encore 20 jours.*Encore 1/s);
  assert.ok(await page.isDisabled('[data-a=boss-saison]'));
  await page.evaluate(() => { const e = JSON.parse(localStorage['piano-man:v1']); e.profils[0].heros.pleins = { guignolee: 3, patineurs: 1 }; localStorage['piano-man:v1'] = JSON.stringify(e); });
  await entrer();
  await page.click('[data-a=boss-saison]');
  await page.waitForSelector('canvas');
  await toutJouer(page, 'guignolee');
  await page.waitForSelector('.resultat', { timeout: 60000 });
  assert.match(await page.textContent('.resultat'), /Souvenir gagné : 🛶 Aviron volant ! \+100/);
  if (process.env.VUE) { await attendre(2500); await page.screenshot({ path: '/tmp/saison-fin.png' }); }
  const { heros: h } = (await etat(page)).profils[0];
  assert.deepEqual([h.objets, h.porte.souvenir, h.saisons], [['aviron'], 'aviron', { janvier: 1 }]);
  await entrer();
  assert.match(await page.textContent('.saison'), /Canot volant vaincu/);
  await page.clock.setFixedTime(new Date(2027, 1, 2, 18));
  await entrer();
  assert.equal(await page.locator('.saison').count(), 0);
}, { profil: { petit: true, heros: { actif: true, gagne: 40, pleins: { guignolee: 2 } } } });

essai('leçon de position : rappel de posture, main posée, touches, puis l’air', async (page) => {
  assert.match(await page.textContent('.continuer'), /La maison de do/);
  // Une leçon de position pas encore faite ne ferme pas la suivante.
  assert.ok(await page.isEnabled('.tuile:has-text("Bonjour, main gauche")'));
  assert.ok(await page.isDisabled('.tuile:has-text("La maison de fa")'));
  await page.click('.continuer');
  await page.waitForSelector('text=Assieds-toi');
  await attendre(800);
  await enfoncer(page, 60);
  await page.waitForSelector('canvas.pose');
  await attendre(800);
  await enfoncer(page, 60);
  await page.waitForSelector('text=Joue un doigt à la fois');
  // Piano débranché : le bouton « Brancher » reste lisible sur le fond vert.
  const brancher = await page.evaluate(() => { const n = document.querySelector('.note-piano'); n.hidden = false; const c = getComputedStyle(n.querySelector('button')); const r = [c.color, c.backgroundColor]; return r; });
  assert.deepEqual(brancher, ['rgb(21, 48, 44)', 'rgb(255, 255, 255)']);
  for (const m of [60, 64, 62, 64, 65, 67]) { await enfoncer(page, m); await attendre(120); }
  await page.waitForSelector('.jeu canvas');
  await toutJouer(page, 'saints', 'D');
  await page.waitForSelector('.resultat', { timeout: 20000 });
  await page.click('.resultat [data-a=suite]');
  await page.waitForSelector('.bravo');
  assert.ok((await etat(page)).profils[0].lecons.p01 >= 1);
  // Un seul rappel par quart d'heure.
  await page.click('.bravo [data-a=lecon]');
  await page.waitForSelector('canvas.pose');
}, { profil: { posture: true, toutOuvert: false, heros: { actif: true }, lecons: { l01: 3, l02: 3, l03: 3, l04: 3, l05: 3, l06: 3 } } });

essai('mains sur la partition : le doigt attendu ne se montre qu’après trois secondes d’hésitation', async (page) => {
  const doigts = await page.evaluate(async () => {
    const [{ Scene }, { Moteur }, { MORCEAUX }] = await Promise.all(['scene', 'moteur', 'lecons'].map((m) => import(`/src/${m}.js`)));
    const voir = (vue) => {
      const canvas = Object.assign(document.createElement('canvas'), { style: 'width:1200px;height:600px' });
      document.body.append(canvas);
      const moteur = new Moteur(MORCEAUX.mouton, { mode: 'attente', mains: 'D', envoyer() {}, signaler() {} });
      moteur.demarrer(0);
      for (let t = 0; t <= 5000; t += 50) moteur.avancer(t); // la première note attend
      const scene = new Scene(canvas, MORCEAUX.mouton, { vue, montrerMains: 'main' });
      let rouges = [];
      scene.bout = (p, d, actif) => { if (actif) rouges.push(d + 1); };
      return [10000, 12500, 13500].map((t) => { rouges = []; scene.dessiner(moteur, t); return rouges.join(); });
    };
    return { portee: voir('portee'), chute: voir('chute') };
  });
  assert.deepEqual(doigts, { portee: ['', '', '3'], chute: ['3', '3', '3'] });
});

essai('mains sur le clavier : trois affichages, retenus', async (page) => {
  await ouvrir(page, 'ane');
  const bouton = '[data-a=montrer-mains]';
  if (!await page.isVisible(bouton)) await page.click('[data-a=outils]');
  assert.match(await page.textContent(bouton), /Main/);
  await page.click(bouton);
  assert.match(await page.textContent(bouton), /Doigts/);
  await page.click(bouton);
  assert.match(await page.textContent(bouton), /Sans mains/);
  assert.equal((await etat(page)).profils[0].montrerMains, 'non');
  await page.click('[data-a=retour]');
  await ouvrir(page, 'nuit'); // sans doigté : pas de bouton
  assert.ok(await page.locator(bouton).evaluate((b) => b.hidden));
});

essai('résumé de fin de leçon : tout se voit sur une tablette, et rien n’est hors d’atteinte sur un petit écran', async (page) => {
  /** Ce qui dépasse du cadre sans qu'on puisse y faire défiler, puis ce qui demande de défiler. */
  const mesurer = (cadre, contenu) => page.evaluate(([c, r]) => {
    const boite = document.querySelector(c);
    const haut = Math.max(0, boite.getBoundingClientRect().top);
    const bas = Math.min(innerHeight, boite.getBoundingClientRect().bottom);
    boite.scrollTop = 0;
    const lignes = [...document.querySelector(r).children].map((e) => e.getBoundingClientRect()).filter((x) => x.height);
    const defile = c === 'html' || /auto|scroll/.test(getComputedStyle(boite).overflowY);
    const finBas = Math.max(...lignes.map((x) => x.bottom));
    return { perduHaut: Math.round(Math.max(0, haut - Math.min(...lignes.map((x) => x.top)))), depasseBas: Math.round(Math.max(0, finBas - bas)), defile, place: Math.round(bas - haut), contenu: Math.round(finBas - Math.min(...lignes.map((x) => x.top))) };
  }, [cadre, contenu]);
  const TABLETTES = [[1280, 752], [1280, 660], [1205, 600], [1138, 580], [960, 540], [800, 1100]];
  const verifier = async (cadre, contenu, quoi) => {
    for (const [width, height] of TABLETTES) {
      await page.setViewportSize({ width, height });
      await attendre(250);
      const m = await mesurer(cadre, contenu);
      assert.deepEqual([m.perduHaut, m.depasseBas], [0, 0], `${quoi} ${width}x${height} : ${JSON.stringify(m)}`);
    }
    await page.setViewportSize({ width: 740, height: 360 });
    await attendre(250);
    const m = await mesurer(cadre, contenu);
    assert.ok(m.perduHaut === 0 && (m.depasseBas === 0 || m.defile), `${quoi}, téléphone : ${JSON.stringify(m)}`);
    await page.setViewportSize({ width: 1280, height: 752 });
  };
  await page.click('.tuile:has-text("Frère Jacques")');
  await page.waitForSelector('canvas');
  await toutJouer(page, 'jacques', 'D');
  await page.waitForSelector('.resultat', { timeout: 8000 });
  await page.click('.resultat [data-a=suite]');
  await toutJouer(page, 'jacques', 'G');
  await page.waitForSelector('.resultat', { timeout: 8000 });
  await page.click('.resultat [data-a=suite]');
  await page.waitForSelector('.arene');
  // Une fausse note en route : le résumé propose alors de revoir des mesures, sa version la plus longue.
  for (const n of MORCEAUX.jacques.notes.filter((x) => x.debut === 0)) await enfoncer(page, n.midi);
  await attendre(700);
  await enfoncer(page, 61);
  await attendre(200);
  await toutJouer(page, 'jacques', 'DG', 1);
  await page.waitForSelector('.resultat', { timeout: 8000 });
  await page.waitForSelector('.resultat [data-a=revoir]');
  await verifier('.voile', '.resultat', 'resume');
  await page.click('.resultat [data-a=suite]');
  await page.waitForSelector('.bravo');
  await verifier('html', '.bravo', 'bravo');
}, { profil: { heros: { actif: true, gagne: 190 }, morceaux: { clair: 3 } } });

// Trois essais à la fois ; « npm run test:navigateur -- import » n'en lance qu'une partie.
const filtre = process.argv[2] ?? '';
const choisis = file.filter(([nom]) => nom.includes(filtre));
await Promise.all([0, 1, 2].map(async () => { while (choisis.length) await lancer(...choisis.shift()); }));
await nav.close();
serveur.close();
console.log(echecs ? `${echecs} essai(s) raté(s)` : 'Tous les essais passent');
process.exit(echecs ? 1 : 0);

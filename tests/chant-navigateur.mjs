// Essai de la page du chant dans Chrome, avec un faux micro et un faux piano. Usage : node tests/chant-navigateur.mjs
// La voix est imitée au rythme de la page, et le piano s'entend dans le micro. Les parcours roulent en parallèle.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const serveur = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  fs.readFile(path.join(racine, p), (e, o) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(p)] ?? 'text/plain' }); r.end(o); });
}).listen(0);
const url = `http://localhost:${serveur.address().port}/chant/`;
const nav = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });

/** Faux micro : une voix qu'on commande, et le son du piano si « fuite » n'est pas nul. */
function fauxMicro(fuite) {
  window.sons = 0;
  const { createPeriodicWave } = BaseAudioContext.prototype;
  BaseAudioContext.prototype.createPeriodicWave = function (...a) { window.sons += 1; return createPeriodicWave.apply(this, a); };
  let ctx; let sortie;
  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  const note = (midi, force, t, duree) => {
    for (const k of [1, 2, 3, 4]) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = hz(midi) * k;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(force / k, t + 0.03);
      g.gain.setValueAtTime(force / k, t + duree - 0.03); g.gain.linearRampToValueAtTime(0, t + duree);
      o.connect(g).connect(sortie); o.start(t); o.stop(t + duree);
    }
  };
  window.pistes = [];
  navigator.mediaDevices.getUserMedia = async () => {
    ctx ??= new AudioContext();
    sortie = ctx.createMediaStreamDestination();
    window.pistes.push(...sortie.stream.getTracks());
    return sortie.stream;
  };
  window.chanter = (notes, attente = 0) => { for (const [midi, debut, duree] of notes) note(midi, 0.2, ctx.currentTime + attente + debut + 0.05, duree - 0.08); };
  if (!window.fauxPiano || !fuite) return;
  const { push } = window.fauxPiano.envois;
  window.fauxPiano.envois.push = function (e) { if ((e.d[0] & 0xf0) === 0x90 && ctx) note(e.d[1], fuite, ctx.currentTime, 1.2); return push.call(this, e); };
}

let echecs = 0;
async function lancer(nom, action, { midi = true, fuite = 0, viewport = { width: 1280, height: 752 }, refus = false } = {}) {
  const contexte = await nav.newContext({ viewport, locale: 'fr-CA' });
  const page = await contexte.newPage();
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await page.addInitScript(midi ? { path: path.join(racine, 'tests/faux-midi.js') } : () => { navigator.requestMIDIAccess = undefined; });
  await page.addInitScript(refus ? () => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('', 'NotAllowedError'); }; } : fauxMicro, fuite);
  try {
    await page.goto(url);
    await action(page);
    assert.deepEqual(erreurs, []);
    console.log(`ok   ${nom}`);
  } catch (e) {
    echecs += 1;
    console.log(`RATÉ ${nom}\n     ${e.message.split('\n').slice(0, 6).join('\n     ')}`);
    await page.screenshot({ path: `/tmp/echec-chant-${echecs}.png`, fullPage: true });
  }
  await contexte.close();
}

const PHRASE = [[0, 1], [0, 1], [0, 1], [2, 1], [4, 2], [2, 2], [0, 1], [4, 1], [2, 1], [2, 1], [0, 4]];
const ouvrir = async (page) => { await page.click('#micro'); await page.waitForSelector('#hauteur:not([disabled])'); };
async function hauteur(page, midi) {
  await page.click('#hauteur');
  await page.evaluate((m) => chanter([[m, 0, 3.4]]), midi);
  await page.waitForSelector('#hauteur:not([disabled])');
}
async function essai(page, genre, tonique) {
  await page.click(`[data-essai=${genre}]`);
  if (tonique) {
    let t = 0;
    const notes = PHRASE.map(([d, temps]) => { const n = [tonique + d, t, temps * 0.75]; t += temps * 0.75; return n; });
    await page.evaluate((n) => chanter(n, 5.45), notes);
  }
  await page.waitForSelector('#arreter', { state: 'hidden', timeout: 25000 });
}

await Promise.all([
  lancer('trois essais avec le piano dans le micro : la voix est suivie', async (page) => {
    await ouvrir(page);
    assert.match(await page.textContent('#etat-micro'), /CASIO/);
    await hauteur(page, 64);
    assert.match(await page.textContent('#etat-hauteur'), /Ta note : mi\. La chanson partira sur ré/);
    await essai(page, 'voix', 62);
    assert.match(await page.textContent('#resultats'), /Enfant, Voix seule : (9|10|11) notes sur 11 reconnues/);
    await essai(page, 'piano');
    await essai(page, 'deux', 62);
    assert.match(await page.textContent('#verdict'), /Bon signe/, await page.textContent('#resultats'));
    const accords = await page.evaluate(() => fauxPiano.envois.filter((e) => (e.d[0] & 0xf0) === 0x90).length);
    assert.equal(accords, 2 + 2 * 24); // la note de départ des deux essais chantés, huit accords de trois notes
    if (process.env.APERCU) await page.screenshot({ path: `${process.env.APERCU}/chant.png`, fullPage: true });
  }, { fuite: 0.02 }),
  lancer('tout l’air deux demi-tons trop haut avec le piano : reconnu et signalé', async (page) => {
    await ouvrir(page);
    await hauteur(page, 62);
    await essai(page, 'deux', 62);
    assert.match(await page.textContent('#resultats'), /Voix et piano : (9|10|11) notes sur 11 reconnues, avec tout l’air chanté environ 2 demi-tons plus haut\./);
    assert.match(await page.textContent('#technique'), /Chrome \d+.*piano branché/);
  }, { fuite: 0.02 }),
  lancer('voix absente : rien n’est reconnu et la page le dit', async (page) => {
    await ouvrir(page);
    await hauteur(page, 57);
    await essai(page, 'voix');
    assert.match(await page.textContent('#resultats'), /0 note sur 11 reconnue\./);
    assert.match(await page.textContent('#verdict'), /disparaît/);
    await page.click('text=Pourquoi');
    assert.match(await page.textContent('#resultats details'), /Au \(sol\) : presque pas de son/);
    if (process.env.APERCU) await page.screenshot({ path: `${process.env.APERCU}/pourquoi.png`, fullPage: true });
    await page.click('[data-qui=Adulte]');
    assert.ok(await page.isDisabled('[data-essai=voix]'), 'une autre personne refait sa hauteur');
    await hauteur(page, 64);
    assert.ok(await page.isEnabled('[data-essai=voix]'));
  }),
  lancer('sans piano, sur petit écran : arrêter, fermer le micro et rouvrir', async (page) => {
    await ouvrir(page);
    assert.match(await page.textContent('#etat-micro'), /ne peut pas parler au piano/);
    assert.ok(await page.isDisabled('[data-essai=voix]'), 'la hauteur vient d’abord');
    await hauteur(page, 62);
    await page.click('#reference');
    assert.ok(await page.evaluate(() => sons) >= 1, 'note de départ par l’appareil');
    await page.click('[data-essai=deux]');
    await page.waitForTimeout(500);
    assert.match(await page.textContent('#consigne'), /note de départ, do/);
    assert.ok(await page.evaluate(() => sons) >= 2, 'note de départ à chaque essai');
    if (process.env.APERCU) await page.screenshot({ path: `${process.env.APERCU}/ecoute.png`, fullPage: true });
    await page.waitForTimeout(5900);
    if (process.env.APERCU) await page.screenshot({ path: `${process.env.APERCU}/chant-petit.png`, fullPage: true });
    await page.click('#arreter');
    assert.equal(await page.locator('#resultats li').count(), 0);
    await page.click('[data-essai=voix]');
    await page.click('#micro');
    assert.deepEqual(await page.evaluate(() => pistes.map((p) => p.readyState)), ['ended']);
    assert.ok(await page.isDisabled('[data-essai=voix]'));
    await ouvrir(page);
    assert.ok(await page.isEnabled('[data-essai=voix]'), 'la hauteur reste après une réouverture');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas de défilement horizontal');
  }, { midi: false, viewport: { width: 390, height: 800 } }),
  lancer('micro refusé : le message dit quoi faire', async (page) => {
    await page.click('#micro');
    await page.waitForSelector('text=Le micro est bloqué');
    assert.ok(await page.isEnabled('#micro'));
  }, { refus: true }),
]);
await nav.close();
serveur.close();
process.exit(echecs ? 1 : 0);

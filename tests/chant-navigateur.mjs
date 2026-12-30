// Essai de la page du chant et du mode chant de l'application dans Chrome, avec un faux micro et un faux piano. Usage : node tests/chant-navigateur.mjs
// La voix est imitée au rythme de la page, et le piano s'entend dans le micro. Les parcours roulent en parallèle.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { MORCEAUX } from '../src/lecons.js';
import { CHANSONS, allure, transposer } from '../src/chansons.js';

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
const filtre = process.argv[2] ?? '';
async function lancer(nom, action, { midi = true, fuite = 0, viewport = { width: 1280, height: 752 }, refus = false, profil = null, autre = null } = {}) {
  if (!nom.includes(filtre)) return;
  const contexte = await nav.newContext({ viewport, locale: 'fr-CA' });
  const page = await contexte.newPage();
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await page.addInitScript(midi ? { path: path.join(racine, 'tests/faux-midi.js') } : () => { navigator.requestMIDIAccess = undefined; });
  await page.addInitScript(refus ? () => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('', 'NotAllowedError'); }; } : fauxMicro, fuite);
  if (profil) await page.addInitScript(([p, autre]) => { localStorage['piano-man:v1'] ??= JSON.stringify({ profils: [{ id: 'p1', nom: 'Test', avatar: '🦉', petit: false, notes: 'solfege', lecons: {}, morceaux: {}, ...p }, ...(autre ? [autre] : [])], reglages: {} }); }, [profil, autre]);
  try {
    await page.goto(profil ? new URL('..', url).href : url);
    if (profil) {
      await page.click('[data-a=choisir]');
      await page.waitForSelector('[data-a=ouvrir], .entete');
      if (await page.$('[data-a=ouvrir]')) { if (midi) await page.click('[data-a=ouvrir]'); await page.click(midi ? 'text=Continuer' : '[data-a=suite]'); }
      await page.click('nav [data-a=chant]');
    }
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

/** Ouvre un morceau, par la porte de sa famille si elle n'est pas déjà ouverte. */
const tuile = async (page, id) => {
  await page.waitForSelector('.rayons');
  if (await page.$('[data-portes]')) await page.click(`[data-r=${MORCEAUX[id].groupe}]`);
  await page.click(`.cadre .tuile[data-id=${id}]`);
};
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

const etat = (page) => page.evaluate(() => JSON.parse(localStorage['piano-man:v1']));
const apercu = async (page, nom) => { if (process.env.APERCU) await page.screenshot({ path: `${process.env.APERCU}/${nom}.png` }); };
/** Chante la chanson ouverte dans l'application, dès que la page commence. */
async function chanterApp(page, id, voix, fausser = () => 0, bouton = '[data-a=chanter]', part = allure(id)) {
  const c = transposer(CHANSONS.find((x) => x.id === id), voix);
  const s = 60 / (c.bpm * part);
  const attente = 1.7 + (c.mesures.at(-1).num === 3 ? 3 : 4) * s + 0.1;
  await page.click(bouton);
  await page.evaluate(([n, a]) => chanter(n, a), [c.lignes.flat().map((n, i) => [n.midi + fausser(i), n.debut * s, n.duree * s]), attente]);
  return (attente + c.longueur * s) * 1000;
}
const debordement = (page) => page.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('.barre > *, .rang > *, .entete > *, .paroles')].some((e) => { const x = e.getBoundingClientRect(); return x.width && (x.right > innerWidth + 1 || x.left < -1 || (!e.closest('.entete') && x.bottom > innerHeight + 1)); }));

await Promise.all([
  lancer('application : trouver sa voix, chanter, gagner trois étoiles', async (page) => {
    await apercu(page, 'app-liste');
    assert.ok(!await debordement(page), 'liste');
    await tuile(page, 'clair');
    await page.click('[data-a=hauteur]');
    await page.evaluate(() => chanter([[62, 0.2, 3.4]]));
    await page.waitForSelector('text=Ta note : ré');
    assert.ok(Math.abs((await etat(page)).profils[0].voix - 62) < 0.3);
    await apercu(page, 'app-pret');
    const duree = await chanterApp(page, 'clair', 62);
    await page.waitForTimeout(800);
    assert.match(await page.textContent('.ligne-suivante'), /Écoute ta note/);
    await apercu(page, 'app-ecoute');
    await page.waitForTimeout(9000);
    await apercu(page, 'app-chant');
    assert.ok(await page.locator('.ligne-chant .ici').count(), 'syllabe suivie');
    await page.waitForSelector('.resultat', { timeout: duree });
    await apercu(page, 'app-resultat');
    assert.equal(await page.locator('.resultat .pleine').count(), 3, await page.textContent('.resultat'));
    assert.equal((await etat(page)).profils[0].morceaux['chant-clair'], 3);
    assert.ok((await etat(page)).profils[0].modif, 'la hauteur se partage entre appareils');
    await page.click('.resultat [data-a=retour]');
    await page.waitForSelector('[data-id=clair] .pleine');
    assert.equal(await page.locator('[data-id=clair] .pleine').count(), 3);
    assert.deepEqual(await page.evaluate(() => pistes.map((p) => p.readyState)), ['ended'], 'micro fermé en quittant');
  }, { profil: {}, fuite: 0.02 }),
  lancer('application, phrase par phrase : on refait une phrase manquée, on avance après une bonne', async (page) => {
    await tuile(page, 'clair');
    await page.click('[data-a=apprendre]');
    const c = transposer(CHANSONS.find((x) => x.id === 'clair'), 62);
    const s = 60 / (c.bpm * allure(c.id));
    const phrase = c.lignes[0].map((n) => [n.midi, (n.debut - c.lignes[0][0].debut) * s, n.duree * s]);
    await page.waitForSelector('text=À toi !', { timeout: 15000 });
    await apercu(page, 'app-phrase');
    await page.waitForSelector('text=Presque ! Écoute encore', { timeout: 15000 }); // silence : on refait
    await page.waitForSelector('text=À toi !', { timeout: 15000 });
    // Chantée avec un tiers de seconde de retard, et des notes courtes.
    await page.evaluate(([n, a]) => chanter(n.map(([m, d, l]) => [m, d, l * 0.6]), a), [phrase, 2 * s + 0.1 + 0.33]);
    await page.waitForSelector('text=Bravo ! Écoute la suite', { timeout: 15000 });
    await apercu(page, 'app-phrase-bravo');
    assert.match(await page.textContent('.ligne-chant'), /^Prête.moi ta plume/);
  }, { profil: { voix: 62 }, fuite: 0.02 }),
  lancer('application, plusieurs voix : une autre voix chantée par-dessus les notes de la première, puis par-dessus l’air gardé', async (page) => {
    await page.click('[data-a=inventer]');
    await page.click('[data-a=vitesse][data-v="5"]');
    await page.click('[data-a=vitesse][data-v="5"]');
    assert.equal(await page.textContent('.tempo output'), '100');
    await apercu(page, 'voix-depart');
    const t = 0.6;
    const prendre = async (notes) => {
      await page.click('[data-a=chanter]');
      await page.evaluate(([n, a]) => chanter(n, a), [notes.map(([m, d, l]) => [m, d * t, l * t]), 4 * t + 0.3]);
      await page.waitForTimeout((4 + 5) * t * 1000 + 600);
      const envois = await page.evaluate(() => window.fauxPiano.envois.filter((e) => (e.d[0] & 0xf0) === 0x90 && e.d[2]).length);
      await page.click('[data-a=fini]');
      await page.waitForSelector('.piste-air button');
      return envois;
    };
    assert.equal(await prendre([[60, 0, 1], [62, 1, 1], [64, 2, 1], [60, 3, 2]]), 0);
    await page.click('[data-a=ajouter]');
    assert.equal(await page.isDisabled('[data-a=chanter]'), true, 'des écouteurs sont nécessaires');
    await page.click('[data-a=retour]');
    await page.waitForSelector('.piste-air button');
    await page.click('[data-a=ajouter]');
    await page.click('[name=ecouteurs]');
    await page.evaluate(() => { window.fauxPiano.envois.length = 0; });
    assert.ok(await prendre([[52, 0, 1], [53, 1, 1], [55, 2, 1], [52, 3, 2]]) >= 4, 'la première voix sonne pendant la deuxième');
    assert.equal(await page.locator('.piste-air button').count(), 4);
    assert.equal(await page.locator('.piste-air > i').count(), 4);
    assert.deepEqual(await page.locator('.piste-air button').allTextContents(), ['mi', 'fa', 'sol', 'mi']);
    const places = (s) => page.locator(`.piste-air ${s}`).evaluateAll((l) => l.map((e) => parseFloat(e.style.left)));
    const [notes, autres] = [await places('button'), await places('> i')];
    await page.click('.piste-air [data-i="2"]');
    assert.equal(await page.isDisabled('[data-a=silence][data-v="-1"]'), true);
    await page.click('[data-a=silence][data-v="1"]');
    const apres = await places('button');
    assert.deepEqual(apres.slice(0, 2), notes.slice(0, 2));
    assert.ok(apres[2] > notes[2] && apres[3] > notes[3], 'la suite se décale');
    assert.deepEqual(await places('> i'), autres, 'l’autre voix ne bouge pas');
    assert.equal(await page.locator('.piste-air s').count(), 1);
    await apercu(page, 'silence');
    await page.click('[data-a=silence][data-v="-1"]');
    assert.deepEqual(await places('button'), notes);
    await page.click('[data-a=silence][data-v="1"]');
    await apercu(page, 'voix-deux');
    for (const [nom, width, height] of [['couche', 740, 360], ['debout', 360, 740]]) {
      await page.setViewportSize({ width, height });
      await apercu(page, `voix-deux-${nom}`);
      assert.ok(await page.evaluate(() => document.querySelector('.rouleau').clientHeight) >= 100, 'les notes restent visibles');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    }
    await page.setViewportSize({ width: 1280, height: 752 });
    await page.click('[data-a=nommer]');
    await page.click('.fiche .principal');
    await page.waitForSelector('.tuile[data-id^=maison-]');
    await page.click('[data-a=inventer]');
    await page.selectOption('[name=fond]', { index: 1 });
    await apercu(page, 'voix-fond');
    await prendre([[55, 0, 1], [57, 1, 1], [59, 2, 1], [55, 3, 2]]);
    assert.equal(await page.locator('.piste-air > i').count(), 8);
    await page.click('[data-a=nommer]');
    await page.fill('[name=titre]', 'Trois voix');
    await page.click('.fiche .principal');
    await page.waitForSelector('text=Trois voix');
    const airs = await page.evaluate(async () => (await import('./src/stockage.js')).morceauxImportes());
    assert.deepEqual(airs.map((m) => m.notes.length).sort(), [12, 8]);
    assert.equal(airs.find((m) => m.titre === 'Trois voix').notes.filter((n) => n.main === 'D').length, 4);
    assert.ok(airs.every((m) => m.tempos[0].bpm === 100));
  }, { profil: { voix: 59 } }),
  lancer('application, pause et choix d’une phrase : rien ne sonne en pause, on repart à la phrase choisie', async (page) => {
    await tuile(page, 'clair');
    await page.click('[data-a=chanter]');
    const c = transposer(CHANSONS.find((x) => x.id === 'clair'), 62);
    await page.waitForTimeout(1500);
    await page.click('[data-a=pause]');
    await page.waitForSelector('.phrases');
    assert.equal(await page.locator('.phrases button').count(), c.lignes.length);
    assert.equal(await page.evaluate(() => window.pistes.some((p) => p.enabled)), false, 'le micro n’entend rien en pause');
    const envois = () => page.evaluate(() => window.fauxPiano.envois.filter((e) => (e.d[0] & 0xf0) === 0x90 && e.d[2]).length + window.sons);
    const avant = await envois();
    await page.waitForTimeout(1200);
    assert.equal(await envois(), avant, 'silence en pause');
    await apercu(page, 'app-pause');
    await page.setViewportSize({ width: 740, height: 360 });
    assert.equal(await page.locator('.phrases button').first().isVisible(), true);
    assert.ok(await page.evaluate(() => document.querySelector('.phrases').getBoundingClientRect().bottom <= innerHeight), 'les phrases tiennent sur un téléphone couché');
    await apercu(page, 'app-pause-telephone');
    await page.setViewportSize({ width: 360, height: 740 });
    await apercu(page, 'app-pause-telephone-debout');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.setViewportSize({ width: 1280, height: 752 });
    await page.click('[data-a=avancer]');
    assert.equal(await page.getAttribute('.phrases [aria-pressed=true]', 'data-i'), '1');
    await page.click('[data-a=reculer]');
    assert.equal(await page.getAttribute('.phrases [aria-pressed=true]', 'data-i'), '0');
    const derniere = c.lignes.length - 1;
    await page.click(`.phrases [data-i="${derniere}"]`);
    assert.equal(await page.evaluate(() => window.pistes.some((p) => p.enabled)), true);
    const mots = c.lignes[derniere].map((n) => n.texte + (n.finMot ? ' ' : '')).join('').trim();
    assert.equal((await page.textContent('.ligne-chant')).trim(), mots);
    await page.waitForTimeout(2500);
    assert.equal((await page.textContent('.ligne-chant')).trim(), mots, 'la phrase choisie reste affichée pendant le décompte');
    await page.waitForSelector('.resultat', { timeout: 40000 });
    assert.match(await page.textContent('.resultat'), /Chante-la au complet/);
    assert.equal(await page.locator('.deplacer').isVisible(), false);
    await apercu(page, 'app-pause-fin');
  }, { profil: { voix: 62 }, fuite: 0.02 }),
  lancer('application, inventer un air : chanté, corrigé, gardé, avec des paroles, puis chanté et joué', async (page) => {
    await page.click('[data-a=inventer]');
    await page.click('[data-a=chanter]');
    const t = 60 / 90;
    const airChante = [[57, 0, 1], [59, 1, 1], [61, 2, 1], [57, 3, 1], [57, 4, 1], [59, 5, 1], [61, 6, 2]];
    await page.evaluate(([n, a]) => chanter(n, a), [airChante.map(([m, d, l]) => [m, d * t, l * t]), 4 * t + 0.3]);
    await page.waitForTimeout((4 + 7) * t * 1000);
    await apercu(page, 'air-chante');
    await page.waitForTimeout(1500);
    await page.click('[data-a=fini]');
    await page.waitForSelector('.piste-air button');
    assert.deepEqual(await page.locator('.piste-air button').allTextContents(), ['do', 'ré', 'mi', 'do', 'do', 'ré', 'mi']);
    assert.equal(await page.evaluate(() => pistes[0].readyState), 'ended', 'micro fermé après la prise');
    await page.click('.piste-air [data-i="3"]');
    await page.click('[data-a=haut]');
    await apercu(page, 'air-corrige');
    assert.equal(await page.textContent('.piste-air [data-i="3"]'), 'do♯');
    await page.click('[data-a=bas]');
    await page.click('[data-a=nommer]');
    await page.fill('[name=titre]', '<i>Mon air</i>');
    await page.click('[data-a=image][data-v="🐉"]');
    assert.equal(await page.inputValue('[name=titre]'), '<i>Mon air</i>');
    await page.click('.fiche .principal');
    await page.click('[data-a=paroles]');
    await page.fill('textarea', 'Mon dragon mange des pommes');
    await page.click('[data-a=couper]');
    assert.equal(await page.inputValue('textarea'), 'Mon dra-gon man-ge des pom-mes');
    assert.match(await page.textContent('.compte'), /8 syllabes pour 7 notes/);
    await page.fill('textarea', 'Mon dra-gon mange des pom-mes');
    assert.match(await page.textContent('.compte'), /Le compte est bon/);
    await apercu(page, 'air-paroles');
    await page.click('.fiche .principal');
    const tuile = page.locator('.tuile[data-id^=maison-]');
    assert.match(await tuile.innerText(), /🐉[\s\S]*<i>Mon air<\/i>[\s\S]*Test/);
    await apercu(page, 'app-liste-maison');
    await tuile.click();
    assert.equal((await page.textContent('.ligne-chant')).trim(), 'Mon dragon mange des pommes');
    await page.click('[data-a=chanter]');
    // Milieu de l'air ramené à la voix (60) : ré devient do.
    await page.evaluate(([n, a]) => chanter(n, a), [airChante.map(([m, d, l]) => [m + 1, d * t, l * t]), 1.7 + 4 * t + 0.1]);
    await page.waitForSelector('.resultat', { timeout: 30000 });
    assert.equal(await page.locator('.resultat .pleine').count(), 3, await page.textContent('.resultat'));
    await page.click('.resultat [data-a=retour]');
    await page.click('nav [data-a=morceaux]');
    await page.click('[data-r=famille]');
    await page.click('.tuile[data-id^=maison-]');
    await page.waitForSelector('[aria-label="Étape 1 sur 3"]');
  }, { profil: { voix: 59 } }),
  lancer('application, inventer un air : notes répétées gardées quand l’écran rame', async (page) => {
    // Environ 12 images par seconde.
    await page.evaluate(() => { const vrai = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => setTimeout(() => vrai(f), 65); window.cancelAnimationFrame = clearTimeout; });
    await page.click('[data-a=inventer]');
    await page.click('[data-a=chanter]');
    const t = 60 / 90;
    // 40 ms de silence entre deux « la » : sans lui, la baisse simulée tombe juste au seuil et l’essai dépend de la chance.
    await page.evaluate(([n, a]) => chanter(n, a), [[57, 57, 57, 59, 59, 57].map((m, i) => [m, i * t, t - 0.04]), 4 * t + 0.3]);
    await page.waitForTimeout((4 + 6) * t * 1000 + 700);
    await page.click('[data-a=fini]');
    await page.waitForSelector('.piste-air button');
    assert.equal(await page.locator('.piste-air button').count(), 6);
  }, { profil: {} }),
  lancer('application, inventer un air : enregistrement demandé, et micro sans fil évité', async (page) => {
    // Le micro par défaut est celui d'écouteurs sans fil ; l'appareil a aussi le sien.
    await page.evaluate(() => {
      const vrai = navigator.mediaDevices.getUserMedia;
      window.demandes = [];
      navigator.mediaDevices.getUserMedia = async (c) => {
        const id = c.audio.deviceId?.exact ?? 'bt';
        window.demandes.push(id);
        const flux = await vrai(c);
        Object.defineProperty(flux.getAudioTracks()[0], 'label', { value: id === 'bt' ? 'Casque Bluetooth de Léa' : 'Micro intégré' });
        return flux;
      };
      navigator.mediaDevices.enumerateDevices = async () => [['bt', 'Casque Bluetooth de Léa'], ['int', 'Micro intégré']].map(([deviceId, label]) => ({ kind: 'audioinput', deviceId, label }));
    });
    await page.click('[data-a=inventer]');
    assert.match(await page.textContent('.discret-chant'), /pas ta voix/);
    await page.check('[name=garder]');
    assert.match(await page.textContent('.discret-chant'), /sera enregistrée sur cet appareil/);
    await page.click('[data-a=chanter]');
    await page.evaluate(() => chanter([[60, 0, 0.6], [62, 0.67, 0.6], [64, 1.33, 1.3]], 3));
    await page.waitForTimeout(6000);
    assert.deepEqual(await page.evaluate(() => window.demandes), ['bt', 'int']);
    await page.click('[data-a=fini]');
    const [fichier] = await Promise.all([page.waitForEvent('download'), page.click('.air [data-a=garder]')]);
    const texte = fs.readFileSync(await fichier.path(), 'utf8');
    const essai = JSON.parse(texte);
    assert.equal(essai.format, 'piano-man-essai');
    assert.ok(essai.son.donnees.length > 5000 && essai.trames.length > 100 && essai.lues.length === 3, `${essai.lues.length} notes`);
    assert.ok(!/Léa|Test/.test(texte), 'aucun nom');
  }, { profil: {} }),
  lancer('application, inventer un air : silence, petit écran', async (page) => {
    await page.click('[data-a=inventer]');
    await apercu(page, 'air-petit');
    assert.ok(!await debordement(page), 'accueil');
    await page.click('[data-a=chanter]');
    await page.waitForTimeout(3500);
    assert.ok(!await debordement(page), 'prise');
    await page.click('[data-a=fini]');
    await page.waitForSelector('text=Je n’ai pas bien entendu');
    await page.click('[data-a=chanter]');
    await page.evaluate(() => chanter([[60, 0, 0.6], [62, 0.67, 0.6], [64, 1.33, 1.3]], 3));
    await page.waitForTimeout(6500);
    await page.click('[data-a=fini]');
    await page.waitForSelector('.piste-air button');
    await apercu(page, 'air-petit-corrige');
    assert.ok(!await debordement(page), 'correction');
    await page.click('[data-a=retour]');
    await page.waitForSelector('[data-a=inventer]');
  }, { profil: {}, midi: false, viewport: { width: 390, height: 800 } }),
  lancer('application : le piano seul ne gagne rien, et le message reste gentil', async (page) => {
    await tuile(page, 'fontaine');
    await page.click('[data-a=chanter]');
    await page.waitForSelector('.resultat', { timeout: 60000 });
    assert.match(await page.textContent('.resultat'), /Belle chanson/);
    assert.equal((await etat(page)).profils[0].morceaux['chant-fontaine'], undefined);
  }, { profil: { voix: 62 }, fuite: 0.1 }),
  lancer('aventure, combat chanté : bien chanter avec des écouteurs bat le monstre et rapporte tout l’or', async (page) => {
    await tuile(page, 'clair');
    assert.equal(await page.locator('.arene').isVisible(), false, 'pas de combat avant de chanter');
    assert.match(await page.textContent('.annonce-combat'), /Avec des écouteurs/);
    await page.check('[name=ecouteurs]');
    assert.doesNotMatch(await page.textContent('.annonce-combat'), /Avec des écouteurs/);
    await apercu(page, 'combat-accueil');
    const duree = await chanterApp(page, 'clair', 62);
    await page.waitForSelector('.arene.feroce'); // le micro s'ouvre d'abord
    await page.waitForFunction(() => /COUP CRITIQUE/.test(document.querySelector('.mot').textContent), null, { timeout: 15000 });
    assert.ok(await page.locator('.degats.monstre').count() > 0, 'chiffres de dégâts');
    await page.waitForTimeout(100);
    await apercu(page, 'combat-critique');
    assert.ok(!await debordement(page), 'combat');
    await page.waitForSelector('.resultat', { timeout: duree });
    await apercu(page, 'combat-victoire');
    assert.ok(await page.locator('.arene.vaincu').count(), 'monstre battu');
    assert.equal(await page.locator('.resultat .pleine').count(), 3);
    assert.equal(await page.textContent('.butin b'), '💰 +12');
    assert.match(await page.textContent('.bourse-finale'), /💰 12/);
    assert.match(await page.textContent('.or-combat'), /💰 7/);
    const p = (await etat(page)).profils[0];
    assert.deepEqual([p.heros.or, p.heros.pleins['chant-clair'], p.morceaux['chant-clair']], [12, 3.6, 3]);
    assert.deepEqual(Object.keys(p.heros.traces), ['chant-clair'], 'le combat chanté laisse son propre fantôme, à part du piano');
    assert.equal(p.heros.traces['chant-clair'].v, 130);
    await page.click('.resultat [data-a=suite]');
    await page.waitForFunction(() => document.querySelector('.barre h1').textContent !== 'Au clair de la lune');
  }, { profil: { voix: 62, heros: { actif: true } } }),
  lancer('aventure, combat chanté : chanter faux fait perdre, rien n’est noté, on peut recommencer plus lentement', async (page) => {
    await tuile(page, 'clair');
    await page.check('[name=ecouteurs]');
    await chanterApp(page, 'clair', 62, (i) => [3, -4, 5, -2, 6][i % 5]);
    await page.waitForSelector('.arene.riposte', { timeout: 20000 });
    await apercu(page, 'combat-riposte');
    await page.waitForSelector('.arene.defaite', { timeout: 40000 });
    await page.waitForTimeout(500);
    await apercu(page, 'combat-defaite');
    assert.ok(!await debordement(page), 'défaite');
    assert.match(await page.textContent('.resultat'), /a gagné cette fois/);
    const p = (await etat(page)).profils[0];
    assert.deepEqual([p.heros.or ?? 0, p.morceaux['chant-clair']], [0, undefined]);
    await page.click('[data-a=ralentir]');
    await page.waitForSelector('.voile[hidden]', { state: 'attached' });
    assert.equal(await page.locator('.arene.feroce:not(.defaite)').isVisible(), true, 'nouveau combat');
    assert.match(await page.getAttribute('.vie', 'aria-label'), /0 %/);
  }, { profil: { voix: 62, heros: { actif: true } }, viewport: { width: 390, height: 780 } }),
  lancer('aventure, combat chanté sans écouteurs : doux, continue après une pause, et une voix absente n’est pas une faute', async (page) => {
    await tuile(page, 'clair');
    await page.click('[data-a=ecouter]');
    assert.equal(await page.locator('.arene').isVisible(), false, 'pas de combat en écoutant');
    await page.click('[data-a=reprendre]');
    await chanterApp(page, 'clair', 62);
    const vie = () => page.evaluate(() => parseFloat(document.querySelector('.vie i').style.width));
    await page.waitForFunction(() => parseFloat(document.querySelector('.vie i').style.width) < 90, null, { timeout: 20000 });
    assert.equal(await page.locator('.arene.feroce').count(), 0);
    await apercu(page, 'combat-telephone');
    assert.ok(!await debordement(page), 'téléphone couché');
    await page.click('[data-a=pause]');
    const avant = await vie();
    await page.click('.phrases button:last-child');
    assert.equal(await page.locator('.arene').isVisible(), true);
    assert.equal(await vie(), avant, 'le même combat continue');
    await page.waitForSelector('.resultat', { timeout: 60000 });
    await apercu(page, 'combat-fin');
    assert.ok(await page.evaluate(() => document.querySelector('.resultat').getBoundingClientRect().top >= document.querySelector('.scene').getBoundingClientRect().top - 1), 'le bilan ne couvre pas le bandeau');
    assert.ok(!await debordement(page), 'fin sur téléphone couché');
  }, { profil: { voix: 62, heros: { actif: true } }, viewport: { width: 780, height: 360 } }),
  lancer('voix à la place du piano : choix sur l’accueil, morceau, puis défi contre un fantôme joué au piano', async (page) => {
    await page.click('nav [data-a=accueil]');
    await page.click('[data-a=instrument][data-v=voix]');
    assert.equal((await etat(page)).profils[0].chante, true);
    assert.ok((await etat(page)).profils[0].modif, 'le choix suit le joueur sur ses appareils');
    await apercu(page, 'voix-accueil');
    assert.ok(!await debordement(page), 'accueil');
    await page.click('nav [data-a=morceaux]');
    await page.waitForSelector('[data-portes]');
    await apercu(page, 'voix-morceaux');
    await tuile(page, 'prelude');
    await page.waitForSelector('.jeu.chant');
    assert.match(await page.textContent('.ligne-chant'), /la la/, 'sans paroles, on chante sur la');
    assert.equal(await page.locator('[name=melodie]').count(), 0);
    await page.click('[data-a=retour]');
    await page.click('nav [data-a=accueil]');
    await page.click('.carte-aventure');
    await page.click('[data-a=defis]');
    await page.waitForSelector('.defi');
    assert.match(await page.textContent('.defi'), /Léa a fait 750 dégâts.*au piano/s);
    await apercu(page, 'voix-defis');
    await page.click('[data-a=defier]');
    assert.match(await page.textContent('.annonce-combat'), /fantôme de Léa t’attend : 750 dégâts/);
    assert.equal(await page.locator('.tempo').count(), 0, 'à la vitesse du fantôme');
    await page.click('[data-a=chanter]');
    await page.waitForSelector('text=Pour un défi, mets des écouteurs');
    await page.check('[name=ecouteurs]');
    await apercu(page, 'voix-defi-accueil');
    const duree = await chanterApp(page, 'clair', 62, undefined, undefined, 1);
    await page.waitForFunction(() => Number(document.querySelector('[data-lui]').textContent) > 100 && Number(document.querySelector('[data-moi]').textContent) > 100, null, { timeout: 20000 });
    assert.ok(!await debordement(page), 'duel');
    await apercu(page, 'voix-duel');
    await page.waitForSelector('.resultat', { timeout: duree });
    await apercu(page, 'voix-duel-fin');
    assert.ok(!await debordement(page), 'fin du duel');
    assert.match(await page.textContent('.resultat .promotion'), /Tu bats le fantôme de Léa : \d+ contre 750.*\+15/s);
    const p = (await etat(page)).profils[0];
    assert.ok(p.heros.duels['p2|clair'] > 750);
    assert.deepEqual([p.morceaux['chant-clair'], p.morceaux.clair], [3, undefined]);
    await page.click('[data-a=lancer-defi]');
    await page.waitForSelector('text=Qui veux-tu défier');
  }, { profil: { voix: 62, heros: { actif: true } }, viewport: { width: 1280, height: 752 }, autre: { id: 'p2', nom: 'Léa', avatar: '🐸', petit: false, notes: 'solfege', lecons: {}, morceaux: {}, heros: { actif: true, traces: { clair: { s: '3'.repeat(100), v: 100 } } } } }),
  lancer('voix à la place du piano : la carte mène au boss, qu’on chante, et un morceau ajouté offre plusieurs mélodies', async (page) => {
    await page.evaluate(async () => {
      const { garderMorceau } = await import(new URL('src/stockage.js', document.baseURI).href);
      const notes = Array.from({ length: 16 }, (_, i) => [[i, 1, 72 - (i % 3), 'D'], [i, 1, 64, 'D'], [i, 1, 48 + (i % 4), 'G']]).flat().map(([debut, duree, midi, main]) => ({ debut, duree, midi, main }));
      await garderMorceau({ id: 'imp-essai', titre: 'Essai à accords', niveau: 1, notes, longueur: 16, tempos: [{ temps: 0, bpm: 100 }], mesures: [0, 4, 8, 12].map((debut) => ({ debut, duree: 4, num: 4, den: 4 })), date: Date.now() });
    });
    await page.click('nav [data-a=morceaux]');
    await page.click('[data-r=famille]');
    await page.click('.cadre [data-id=imp-essai][data-a=morceau]');
    assert.deepEqual(await page.locator('[name=melodie] option').allTextContents(), ['La plus haute', 'La plus basse', 'Main gauche']);
    await page.selectOption('[name=melodie]', 'gauche');
    assert.equal(await page.inputValue('[name=melodie]'), 'gauche');
    assert.deepEqual((await etat(page)).reglages.melodies, { 'imp-essai': 'gauche' });
    await apercu(page, 'voix-melodie');
    assert.ok(!await debordement(page), 'choix de la mélodie');
    await page.click('[data-a=retour]');
    await page.click('nav [data-a=accueil]');
    await page.click('.carte-aventure');
    await page.click('[data-a=carte]');
    await apercu(page, 'voix-carte');
    await page.click('.nom-region[data-cle=comptines]');
    await page.click('[data-a=boss]');
    await page.waitForSelector('.jeu.chant');
    await page.check('[name=ecouteurs]');
    assert.match(await page.textContent('.annonce-combat'), /Roi Crapaud/);
    await page.click('[data-a=retour]');
    await page.waitForSelector('.campagne');
  }, { profil: { voix: 62, chante: true, heros: { actif: true, demis: Object.fromEntries(CHANSONS.filter((c) => c.groupe === 'comptines').map((c) => [`chant-${c.id}`, 1])) } }, viewport: { width: 390, height: 780 } }),
  lancer('niveaux du chant : difficile rapporte plus, et une note trop basse est expliquée', async (page) => {
    await tuile(page, 'clair');
    assert.equal(await page.isDisabled('[name=niveau]'), true, 'sans écouteurs, le micro n’est pas assez précis');
    await page.check('[name=ecouteurs]');
    await page.selectOption('[name=niveau]', '2');
    assert.match(await page.textContent('[name=niveau]'), /Difficile \(or × 1,5\)/);
    await apercu(page, 'niveau-accueil');
    assert.ok(!await debordement(page), 'accueil');
    const bas = [3, 14];
    await chanterApp(page, 'clair', 62, (i) => (bas.includes(i) ? -0.55 : 0));
    await page.waitForFunction(() => document.querySelector('.ligne-chant').textContent.startsWith('Prête'), null, { timeout: 25000 });
    await page.waitForTimeout(600);
    await apercu(page, 'niveau-note');
    await page.waitForSelector('.resultat', { timeout: 40000 });
    await apercu(page, 'niveau-fin');
    assert.ok(!await debordement(page), 'fin');
    assert.equal(await page.textContent('.defauts'), 'trop bas : 2');
    const h = (await etat(page)).profils[0].heros;
    assert.equal(h.pleins['chant-clair'], 5.4);
    assert.equal(h.traces['chant-clair'].n, 2);
  }, { profil: { voix: 62, heros: { actif: true } }, viewport: { width: 390, height: 780 } }),
  lancer('tempo du chant : plus vite, retenu, et changé en pause sans perdre le combat', async (page) => {
    await tuile(page, 'clair');
    assert.equal(await page.textContent('.tempo output'), '114');
    await page.click('[data-a=tempo-plus]');
    assert.equal(await page.textContent('.tempo output'), '123');
    await apercu(page, 'tempo-accueil');
    assert.ok(!await debordement(page), 'accueil');
    await page.click('[data-a=retour]');
    await tuile(page, 'clair');
    assert.equal(await page.textContent('.tempo output'), '123', 'retenu pour cette chanson');
    await page.check('[name=ecouteurs]');
    await chanterApp(page, 'clair', 62, undefined, undefined, 1.4);
    await page.waitForFunction(() => document.querySelector('.ligne-chant').textContent.startsWith('Prête'), null, { timeout: 25000 });
    await page.click('[data-a=pause]');
    await page.click('[data-a=tempo-moins]');
    await page.click('[data-a=tempo-moins]');
    assert.equal(await page.textContent('.tempo output'), '106');
    await apercu(page, 'tempo-pause');
    assert.ok(!await debordement(page), 'pause');
    // La suite, depuis la phrase où l'on s'est arrêté, au nouveau tempo.
    const c = transposer(CHANSONS.find((x) => x.id === 'clair'), 62);
    const s = 60 / (c.bpm * 1.2);
    const i = await page.evaluate(() => Number(document.querySelector('.phrases [aria-pressed=true]').dataset.i));
    assert.equal(i, 1);
    await page.waitForTimeout(6000); // la voix imitée finit ce qui était prévu à l'ancien tempo
    const reste = c.lignes.slice(i).flat();
    await page.click('.pause-chant .gros, .phrases [aria-pressed=true]');
    await page.evaluate(([n, a]) => chanter(n, a), [reste.map((n) => [n.midi, (n.debut - reste[0].debut) * s, n.duree * s]), 1.8 + 4 * s]);
    await page.waitForSelector('.resultat', { timeout: 40000 });
    assert.equal(await page.locator('.resultat .pleine').count(), 3, await page.textContent('.resultat'));
    assert.equal((await etat(page)).profils[0].heros.traces['chant-clair'].v, 120, 'le tempo le plus lent compte');
  }, { profil: { voix: 62, heros: { actif: true } }, viewport: { width: 390, height: 780 } }),
  lancer('application, petite tablette : écouter, écran caché, retour', async (page) => {
    assert.ok(!await debordement(page), 'liste');
    await tuile(page, 'avignon');
    await apercu(page, 'app-petite');
    assert.ok(!await debordement(page), 'accueil');
    await page.click('[data-a=ecouter]');
    await page.waitForTimeout(4500);
    assert.ok(await page.evaluate(() => fauxPiano.envois.filter((e) => (e.d[0] & 0xf0) === 0x90).length) > 3, 'air et accords au piano');
    assert.equal(await page.evaluate(() => pistes.length), 0, 'pas de micro pour écouter');
    await page.click('[data-a=reprendre]');
    await page.click('[data-a=chanter]');
    await page.waitForSelector('.temoin:not([hidden])');
    await page.waitForTimeout(5500);
    await apercu(page, 'app-petite-chant');
    assert.ok(!await debordement(page), 'chant');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    assert.deepEqual(await page.evaluate(() => pistes.map((p) => p.readyState)), ['ended'], 'micro fermé, écran caché');
    assert.ok(await page.isVisible('[data-a=chanter]'));
  }, { profil: { voix: 60 }, viewport: { width: 960, height: 552 } }),
  lancer('application, téléphone sans piano : micro refusé', async (page) => {
    assert.ok(!await debordement(page), 'liste');
    await tuile(page, 'sapin');
    await page.click('[data-a=hauteur]');
    await page.waitForSelector('text=Le micro est bloqué');
    await apercu(page, 'app-refus');
    assert.ok(!await debordement(page), 'accueil');
  }, { profil: {}, midi: false, refus: true, viewport: { width: 390, height: 800 } }),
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

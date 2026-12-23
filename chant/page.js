// Page d'essai du chant : micro, hauteur de la voix, puis la même phrase avec et sans piano.

import { PianoMidi } from '../src/midi.js';
import { nomNote } from '../src/musique.js';
import { Son } from '../src/son.js';
import { DUREE, TEMPS, accompagnement, melodie } from './phrase.js';
import { centile, ecart, entendue, estimer, expliquer, noter, noterLibre } from '../src/voix.js';

const $ = (id) => document.getElementById(id);
const REFERENCE = 3 * TEMPS; // la note de départ, tenue
const LEVEE = REFERENCE + 4 * TEMPS;
const TRAINE = 500; // on écoute un peu après la fin, pour le retard du micro
const ASSEZ = 8; // notes sur 11 pour dire que la voix est bien suivie
const NOMS = { voix: 'Voix seule', piano: 'Piano seul', deux: 'Voix et piano' };

const piano = new PianoMidi();
const son = new Son();
let flux = null;
let analyseur = null;
let source = null; // gardée ici : Firefox peut détruire une source sans référence
let tampon = null;
let seuil = -55; // bruit de la pièce, dB
let seuilPiano = null; // force du piano dans le micro, dB
let tonique = 60;
let mesuree = false; // la hauteur a été mesurée pour la personne qui chante
let qui = 'Enfant';
let ecoute = null; // collecte en cours : { fin, trames, finir }
let essai = null; // { genre, zero, notes, evenements, trames }
let trace = [];
let justes = null;
let resultats = [];
let affichage = 0;

/* Micro */

async function ouvrirMicro() {
  if (!navigator.mediaDevices?.getUserMedia) { $('etat-micro').textContent = 'Ce navigateur ne donne pas accès au micro. Ouvre cette page dans Chrome.'; return; }
  $('micro').disabled = true;
  son.reveiller();
  try {
    // Les traitements prévus pour les appels déforment le chant et effacent les notes tenues.
    flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) {
    $('etat-micro').textContent = e.name === 'NotFoundError' ? 'Aucun micro trouvé sur cet appareil.' : 'Le micro est bloqué. Permets-le dans les autorisations du site, puis réessaie.';
    $('micro').disabled = false;
    return;
  }
  flux.getAudioTracks()[0].onended = () => fermerMicro('Le micro s’est arrêté. Ouvre-le de nouveau.');
  analyseur = son.ctx.createAnalyser();
  analyseur.fftSize = 2048;
  tampon = new Float32Array(2048);
  source = son.ctx.createMediaStreamSource(flux);
  source.connect(analyseur);
  requestAnimationFrame(boucle);
  $('etat-micro').textContent = 'Deux secondes de silence, s’il te plaît…';
  await piano.ouvrir();
  const bruit = await collecter(2000);
  if (!bruit) return;
  seuil = Math.min(-30, Math.max(-65, centile(bruit.map((x) => x.niveau), 0.9) + 8));
  etatMicro();
  technique();
  $('micro').textContent = 'Fermer le micro';
  $('micro').disabled = false;
  boutons(true);
}

function etatMicro() {
  $('etat-micro').textContent = `Le micro écoute. ${piano.sortie ? `Piano branché : ${piano.sortie.name}.` : piano.disponible ? 'Aucun piano trouvé : le son sortira de l’appareil.' : 'Ce navigateur ne peut pas parler au piano : ouvre la page dans Chrome sur la tablette. Ici, le son sortira de l’appareil.'}`;
}

function fermerMicro(message = 'Le micro est fermé.') {
  arreter();
  ecoute?.finir(null);
  ecoute = null;
  flux?.getTracks().forEach((p) => { p.onended = null; p.stop(); });
  source?.disconnect();
  flux = analyseur = source = null;
  $('etat-micro').textContent = message;
  $('micro').textContent = 'Ouvrir le micro';
  $('micro').disabled = false;
  $('note').textContent = '–';
  $('niveau').firstChild.style.transform = 'scaleX(0)';
  boutons(false);
}

function boutons(oui) {
  $('hauteur').disabled = !oui;
  document.querySelectorAll('[data-essai]').forEach((b) => { b.disabled = !oui || !mesuree; });
}

/** Garde les mesures (jamais le son) pendant une durée. */
function collecter(duree) {
  return new Promise((finir) => { ecoute = { fin: performance.now() + duree, trames: [], finir }; });
}

function boucle() {
  if (!analyseur) return;
  requestAnimationFrame(boucle);
  const t = performance.now();
  analyseur.getFloatTimeDomainData(tampon);
  const trame = { t, ...estimer(tampon, son.ctx.sampleRate) };
  if (ecoute) {
    ecoute.trames.push(trame);
    if (t >= ecoute.fin) { const e = ecoute; ecoute = null; e.finir(e.trames); }
  }
  if (t - affichage > 80) {
    affichage = t;
    $('note').textContent = entendue(trame, seuil) ? nomNote(Math.round(trame.midi)) : '–';
    $('niveau').firstChild.style.transform = `scaleX(${Math.max(0, Math.min(1, (trame.niveau + 70) / 60))})`;
  }
  if (essai) avancer(trame);
}

/* Hauteur de la voix */

async function trouverHauteur() {
  boutons(false);
  $('etat-hauteur').textContent = 'Chante maintenant : laaaaa…';
  const trames = await collecter(3500);
  if (!trames) return;
  mesuree = false;
  boutons(true);
  const voix = trames.filter((x) => entendue(x, seuil)).map((x) => x.midi);
  if (voix.length < trames.length * 0.25) { $('etat-hauteur').textContent = 'Je n’ai pas bien entendu. Recommence, un peu plus fort.'; return; }
  const milieu = centile(voix, 0.5);
  tonique = Math.round(milieu) - 2; // l'air va de la tonique à quatre demi-tons au-dessus
  mesuree = true;
  boutons(true);
  $('etat-hauteur').textContent = `Ta note : ${nomNote(Math.round(milieu))}. La chanson partira sur ${nomNote(tonique)}.`;
  trace = [];
  justes = null;
  dessiner();
}

/* Chanson */

function note(on, midi, force = 0) {
  if (!piano.jouer(on, midi, force)) son.jouer(on, midi, force);
}

/**
 * Note de départ : au piano s'il est là, et toujours par l'appareil.
 * Une note grave de voix d'homme ne sort pas d'un petit haut-parleur : on y ajoute l'octave et des harmoniques.
 */
function donnerNote() {
  son.reveiller();
  piano.jouer(true, tonique, 90);
  setTimeout(() => piano.jouer(false, tonique), REFERENCE - 100);
  const { ctx } = son;
  const t = ctx.currentTime + 0.03;
  const fin = t + REFERENCE / 1000 - 0.1;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.3, t + 0.03);
  gain.gain.setValueAtTime(0.3, fin - 0.15);
  gain.gain.linearRampToValueAtTime(0, fin);
  gain.connect(ctx.destination);
  for (const [midi, force] of tonique < 57 ? [[tonique, 0.6], [tonique + 12, 0.5]] : [[tonique, 1]]) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, 0.6, 0.4, 0.25, 0.15, 0.1])));
    o.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    g.gain.value = force;
    o.connect(g).connect(gain);
    o.start(t);
    o.stop(fin);
  }
}

function reecouter() {
  donnerNote();
  $('reference').disabled = true;
  setTimeout(() => { $('reference').disabled = !!essai; }, REFERENCE);
}

function commencer(genre) {
  boutons(false);
  $('reference').disabled = true;
  $('arreter').hidden = false;
  const zero = performance.now() + LEVEE + 200;
  const evenements = [];
  if (genre !== 'voix') {
    for (const a of accompagnement(tonique)) for (const m of a.notes) evenements.push([a.debut, true, m, 64], [a.debut + a.duree, false, m]);
  }
  evenements.sort((a, b) => a[0] - b[0]);
  trace = [];
  justes = null;
  if (genre !== 'piano') donnerNote();
  essai = { genre, zero, notes: melodie(tonique), evenements, trames: [], avant: [] };
  $('consigne').textContent = genre === 'piano' ? 'Ne chante pas : on écoute ce que le micro entend du piano.' : `Écoute la note de départ, ${nomNote(tonique)}. Après 4, 3, 2, 1, chante au passage de la ligne.`;
}

function avancer(trame) {
  const t = trame.t - essai.zero;
  while (essai.evenements.length && essai.evenements[0][0] <= t) { const [, on, midi, force] = essai.evenements.shift(); note(on, midi, force); }
  if (t >= 0) essai.trames.push({ ...trame, t });
  else if (t > -2 * TEMPS && t < -TEMPS / 2) essai.avant.push(trame.niveau); // la pièce, entre la note de départ et le chant
  if (t >= 0 && t < DUREE) {
    const cible = essai.notes.find((n) => t < n.debut + n.duree);
    trace.push({ t, midi: entendue(trame, seuil) ? cible.midi + ecart(trame.midi, cible.midi) : null });
  }
  dessiner(t);
  if (t > DUREE + TRAINE) terminer();
}

function couper() {
  piano.toutCouper();
  son.toutCouper();
  essai = null;
  $('arreter').hidden = true;
  $('reference').disabled = false;
  if (flux) boutons(true);
}

function arreter() {
  if (!essai) return;
  couper();
  trace = [];
  dessiner();
  $('consigne').textContent = 'Essai arrêté. Il ne compte pas.';
}

function terminer() {
  const { genre, trames, notes, avant } = essai;
  couper();
  const r = { genre, qui, sortie: piano.sortie ? 'piano' : 'tablette', total: notes.length };
  // Chanter tout l'air un peu trop haut n'est pas une erreur du micro : on le dit, sans le compter comme raté.
  Object.assign(r, genre === 'piano' ? noter(trames, notes, { seuil }) : noterLibre(trames, notes, { seuil }));
  if (genre !== 'voix') {
    if (genre === 'piano') seuilPiano = centile(trames.map((x) => x.niveau), 0.9) + 2;
    if (seuilPiano !== null) r.filtre = noter(trames, notes, { seuil: Math.max(seuil, seuilPiano), transposition: r.decalage ?? 0 }).nombre;
  }
  r.detail = expliquer(trames, notes, { seuil, retard: r.retard, decalage: r.decalage ?? 0 }).map((d, i) => ({ ...d, syllabe: notes[i].syllabe, nom: nomNote(notes[i].midi), reconnue: r.justes[i] }));
  r.depart = nomNote(tonique);
  r.bruit = centile(avant, 0.5);
  r.cadence = Math.round(trames.length / ((DUREE + TRAINE) / 1000));
  r.niveau = centile(trames.filter((x) => entendue(x, seuil)).map((x) => x.niveau), 0.5);
  justes = r.justes;
  resultats.push(r);
  dessiner();
  $('consigne').textContent = `${NOMS[genre]} : ${phrase(r)}`;
  bilan();
}

/* Compte rendu */

function phrase(r) {
  const n = `${r.nombre} note${r.nombre > 1 ? 's' : ''} sur ${r.total} ${r.nombre > 1 ? 'reconnues' : 'reconnue'}`;
  if (r.genre === 'piano') return `le micro a pris le piano pour la bonne note ${r.nombre} fois sur ${r.total}.`;
  const pas = Math.abs(Math.round(r.decalage));
  const decale = Math.abs(r.decalage) > 0.75 ? `, avec tout l’air chanté environ ${pas} demi-ton${pas > 1 ? 's' : ''} ${r.decalage > 0 ? 'plus haut' : 'plus bas'}` : '';
  if (r.genre === 'deux') return `${n}${decale}${r.filtre === undefined ? '' : `, ${r.filtre} en ne gardant que ce qui est plus fort que le piano`}.`;
  return `${n}${decale}.`;
}

/** Dit ce que le micro a entendu d'une note refusée. */
function pourquoi(d) {
  const pct = (x) => `${Math.round(x * 100)} %`;
  const tons = Math.max(1, Math.round(Math.abs(d.ecart ?? 0)));
  const raison = {
    mesures: 'trop peu de mesures, l’appareil était occupé',
    silence: `presque pas de son pendant ${pct(d.silence)} de la note`,
    flou: `du son, mais sans note claire pendant ${pct(d.flou)} de la note`,
    faux: `entendue environ ${tons} demi-ton${tons > 1 ? 's' : ''} ${d.ecart > 0 ? 'plus haut' : 'plus bas'}`,
  }[d.raison] ?? 'juste, mais trop brièvement';
  return `${d.syllabe} (${d.nom}) : ${raison}`;
}

/** Cause la plus fréquente des notes refusées. */
function cause(r) {
  const compte = {};
  for (const d of r.detail) if (!d.reconnue && d.raison) compte[d.raison] = (compte[d.raison] ?? 0) + 1;
  return Object.entries(compte).sort((x, y) => y[1] - x[1])[0]?.[0];
}
const CONSEILS = {
  mesures: 'L’appareil n’arrive pas à suivre. Ferme les autres onglets et recommence.',
  silence: 'Le son du micro disparaît pendant les notes. L’appareil coupe peut-être la voix tenue. Copie le compte rendu pour qu’on vérifie.',
  flou: 'Le micro entend du son, mais pas de note claire. Copie le compte rendu pour qu’on vérifie.',
  faux: 'La voix est bien entendue, mais pas sur les notes de l’air. Réécoute la note de départ, ou refais ta hauteur.',
};

function verdict() {
  const dernier = (genre) => resultats.findLast((r) => r.genre === genre && (genre === 'piano' || r.qui === qui));
  const [v, p, d] = ['voix', 'piano', 'deux'].map(dernier);
  if (v && v.nombre < ASSEZ) return CONSEILS[cause(v)] ?? 'La voix seule est mal suivie. Recommence avant de juger le piano.';
  if (!v || !p || !d) return `Il reste à faire : ${[[v, 'voix seule'], [p, 'piano seul'], [d, 'voix et piano']].filter(([r]) => !r).map(([, nom]) => nom).join(', ')}.`;
  if (d.nombre < ASSEZ) return 'Le piano cache la voix. Essaie avec le volume plus bas, ou des écouteurs dans le piano.';
  if (p.nombre <= 2 || d.filtre >= ASSEZ) return 'Bon signe : la voix est suivie, même avec le piano.';
  return 'Le micro confond le piano et la voix. Essaie avec le volume plus bas, ou des écouteurs dans le piano.';
}

function bilan() {
  $('verdict').textContent = verdict();
  $('resultats').replaceChildren(...resultats.map((r) => {
    const li = Object.assign(document.createElement('li'), { textContent: ligne(r) });
    const refusees = r.genre === 'piano' ? [] : r.detail.filter((d) => !d.reconnue);
    if (refusees.length) {
      const details = document.createElement('details');
      details.append(Object.assign(document.createElement('summary'), { textContent: 'Pourquoi ?' }), ...refusees.map((d) => Object.assign(document.createElement('p'), { textContent: pourquoi(d) })));
      li.append(details);
    }
    return li;
  }));
  $('copier').disabled = !resultats.length;
  technique();
}
const ligne = (r) => `${r.genre === 'piano' ? '' : `${r.qui}, `}${NOMS[r.genre]}${r.sortie === 'tablette' && r.genre !== 'voix' ? ' (son de la tablette)' : ''} : ${phrase(r)}`;

function navigateur() {
  const agent = navigator.userAgent;
  const nom = [[/(?:Firefox|FxiOS)\/(\d+)/, 'Firefox'], [/Edg\w*\/(\d+)/, 'Edge'], [/SamsungBrowser\/(\d+)/, 'Samsung Internet'], [/(?:Chrome|CriOS)\/(\d+)/, 'Chrome'], [/Version\/(\d+).*Safari/, 'Safari']]
    .map(([motif, n]) => { const m = motif.exec(agent); return m && `${n} ${m[1]}`; }).find(Boolean) ?? 'navigateur inconnu';
  return `${nom}${/iPhone|iPad/.test(agent) ? ' sur iPhone ou iPad' : ''}`;
}

function technique() {
  const reglages = flux?.getAudioTracks()[0]?.getSettings() ?? {};
  const actifs = [['echoCancellation', 'écho'], ['noiseSuppression', 'bruit'], ['autoGainControl', 'volume']].filter(([c]) => reglages[c]).map(([, nom]) => nom);
  const db = (x) => (x === null || x === undefined ? '?' : `${Math.round(x)} dB`);
  const details = resultats.map((r) => `${r.genre} ${db(r.niveau)}, départ ${r.depart}, bruit juste avant ${db(r.bruit)}, retard ${r.retard} ms, décalage ${r.decalage ?? 0}, ${r.cadence} mesures par seconde`);
  $('technique').textContent = [`Appareil : ${navigateur()}${/Android/.test(navigator.userAgent) ? ' sur Android' : /CrOS/.test(navigator.userAgent) ? ' sur Chromebook' : ''}`,
    `corrections du micro encore actives : ${actifs.join(', ') || 'aucune'}`, piano.sortie ? 'piano branché' : `aucun piano branché${piano.disponible ? '' : ' (navigateur sans MIDI)'}`, `bruit ${db(seuil)}`, `force du piano ${db(seuilPiano)}`, ...details].join('. ') + '.';
}

async function copier() {
  // Par note : silence, flou, faux, juste (en %), niveau et écart.
  const notes = (r) => r.detail.map((d) => `${d.syllabe} ${[d.silence, d.flou, d.faux, d.juste].map((x) => Math.round(x * 100)).join('/')} ${Math.round(d.niveau ?? -120)} dB ${d.ecart === null ? '?' : d.ecart.toFixed(1)}`).join(' ; ');
  const texte = [$('verdict').textContent, ...resultats.flatMap((r) => [ligne(r), `  silence/flou/faux/juste : ${notes(r)}`]), $('technique').textContent].join('\n');
  try { await navigator.clipboard.writeText(texte); $('copier').textContent = 'Copié'; } catch { $('copier').textContent = 'Copie bloquée : capture l’écran'; }
  setTimeout(() => { $('copier').textContent = 'Copier le compte rendu'; }, 2500);
}

/* Dessin */

function dessiner(t = null) {
  const toile = $('scene');
  const l = toile.clientWidth;
  const h = toile.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  if (toile.width !== Math.round(l * dpr) || toile.height !== Math.round(h * dpr)) { toile.width = Math.round(l * dpr); toile.height = Math.round(h * dpr); }
  const c = toile.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, l, h);
  const marge = 16;
  const x = (ms) => marge + (ms / DUREE) * (l - 2 * marge);
  const rang = (h - 50) / 12; // de quatre demi-tons sous la tonique à huit au-dessus
  const y = (midi) => h - 40 - (midi - tonique + 3.5) * rang;
  const petit = l < 700;
  c.textAlign = 'center';
  for (const [i, n] of melodie(tonique).entries()) {
    c.fillStyle = justes ? (justes[i] ? '#8be28f' : '#6f9189') : '#ffb938';
    c.beginPath();
    c.roundRect(x(n.debut) + 2, y(n.midi) - rang * 0.6, x(n.debut + n.duree) - x(n.debut) - 4, rang * 1.2, 8);
    c.fill();
    c.fillStyle = '#fdf8ea';
    c.font = `700 ${petit ? 13 : 24}px 'Baloo 2', sans-serif`;
    c.fillText(n.syllabe, x(n.debut + n.duree / 2), h - 14);
    c.fillStyle = '#15302c';
    c.font = `700 ${petit ? 12 : 20}px 'Baloo 2', sans-serif`;
    c.fillText(nomNote(n.midi), x(n.debut + n.duree / 2), y(n.midi) + (petit ? 4 : 7));
  }
  c.strokeStyle = '#5cc4f2';
  c.lineWidth = 5;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  let avant = null;
  for (const p of trace) {
    if (p.midi === null) { avant = null; continue; }
    if (avant !== null && Math.abs(avant - p.midi) < 3) c.lineTo(x(p.t), y(p.midi)); else c.moveTo(x(p.t), y(p.midi));
    avant = p.midi;
  }
  c.stroke();
  if (t === null) return;
  if (t < 0) {
    const attente = Math.ceil(-t / TEMPS);
    const note = essai?.genre !== 'piano';
    c.fillStyle = '#fdf8ea';
    c.font = `800 ${attente > 4 && petit ? 40 : attente > 4 ? 64 : 90}px 'Baloo 2', sans-serif`;
    c.fillText(attente > 4 ? (note ? `♪ Écoute : ${nomNote(tonique)}` : 'Silence…') : String(attente), l / 2, 80);
  } else {
    c.fillStyle = '#fdf8ea';
    c.fillRect(x(Math.min(t, DUREE)) - 2, 10, 4, h - 50);
  }
}

$('micro').onclick = () => (flux ? fermerMicro() : ouvrirMicro());
$('hauteur').onclick = trouverHauteur;
$('reference').onclick = reecouter;
$('arreter').onclick = arreter;
$('copier').onclick = copier;
for (const b of document.querySelectorAll('[data-essai]')) b.onclick = () => commencer(b.dataset.essai);
for (const b of document.querySelectorAll('.qui')) {
  b.onclick = () => {
    qui = b.dataset.qui;
    document.querySelectorAll('.qui').forEach((x) => x.setAttribute('aria-pressed', x === b));
    // Une nouvelle personne chante à une autre hauteur : on ne garde pas celle d'avant.
    mesuree = false;
    if (flux && !essai && !ecoute) boutons(true);
    $('etat-hauteur').textContent = 'Touche « Trouver ma hauteur » et chante un long « la ». Les essais attendent ta hauteur.';
    if (resultats.length) bilan();
  };
}
piano.addEventListener('etat', () => { if (flux && !$('micro').disabled) etatMicro(); });
// Page cachée : le micro se ferme, pour ne jamais écouter à l'insu de la famille.
document.addEventListener('visibilitychange', () => { if (document.hidden && flux) fermerMicro('Le micro s’est fermé quand la page a été cachée.'); });
addEventListener('resize', () => { if (!essai) dessiner(); });
document.fonts.ready.then(() => dessiner());
dessiner();

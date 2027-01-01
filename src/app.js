// Écrans et navigation.

import { MORCEAUX, PARCOURS, LECONS, REPERTOIRE, GROUPES, NIVEAUX, iconeMorceau } from './lecons.js';
import { INSTRUMENTS, PianoMidi, VOIES } from './midi.js';
import { Son } from './son.js';
import { LecteurMorceau, touchDo } from './lecteur.js';
import { Studio } from './studio.js';
import { OR_GEANT, PART_MAX } from './geant.js';
import { airDuBoss, joursDeSaison, saisonDe } from './saison.js';
import { OR_COFFRE, joursRestants } from './semaine.js';
import { etoilesImpro, gagnerImpro, prevoirImpro } from './or-impro.js';
import { EcranDuel } from './ecran-duel.js';
import { EcranBoss } from './ecran-boss.js';
import { carteMonde, carteRegion } from './carte.js';
import { EMOTIONS, GRILLES, partie } from './grilles.js';
import { CHANSONS, GROUPES_CHANT, VOIES_CHANT, chansonDe, chansonMaison, melodieChantable, voiesDe } from './chansons.js';
import { couperParoles, lireParoles } from './paroles.js';
import { AirVoix } from './air-voix.js';
import { LecteurChant } from './chant.js';
import { proposerRoles } from './fichier-midi.js';
import { MAX_FICHIERS, TYPES, lireFichier, preparer, ranger, signature } from './importation.js';
import { IMAGES, PAS, composerLecon, etapesMaison, proposer } from './lecon-maison.js';
import { nomNote } from './musique.js';
import { peindrePose } from './mains.js';
import { rappel } from './posture.js';
import { doublons, ecrireCode, synchro } from './synchro.js';
import * as stock from './stockage.js';
import * as courrier from './messages.js';
import { basculerFavori, estFavori, favoris, niveauPour, ordonner, raccourcis } from './rayons.js';
import { champRecherche, correspond, filtrerTuiles } from './recherche.js';
import * as dessins from './dessins.js';
import { VERSION } from './version.js';
import * as aventure from './aventure.js';
import { DELAI_DEPART_MS, Partie } from './liaison.js';
import { Lien } from './reseau.js';
import { BERCEUSES, NOTES_REGLAGE, cleEndormi, regler } from './toucher.js';

const { ICONES, etoiles } = dessins;
const AVATARS = ['🦊', '🐸', '🐼', '🦄', '🐯', '🐙', '🦉', '🐢', '🦁', '🐧', '🐝', '🦖'];
const NOMS = [['solfege', 'do ré mi'], ['lettres', 'C D E'], ['deux', 'les deux'], ['aucun', 'aucun']];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const essai = new URLSearchParams(location.search).has('essai');

const racine = document.getElementById('app');
const piano = new PianoMidi();
const son = new Son();
const { reglages } = stock.lire();
piano.canal = reglages.canal;
piano.instruments[VOIES.accompagnement] = reglages.instrument;
piano.sons = { ...reglages.sonClaviers };
piano.gauches = { ...reglages.gauches };
// Un clavier sans son : l'appareil fait entendre ce que l'étudiant joue.
piano.addEventListener('note', ({ detail: d }) => { if (d.muet) son.jouer(d.on, d.midi, d.velocite, 0, `clavier:${d.midi}`); });
piano.addEventListener('pedale', ({ detail: d }) => { if (d.muet) son.pedaler(d.valeur, 'clavier'); });
piano.addEventListener('etat', () => { if (!piano.branche) son.pedaler(0, 'clavier'); });
const choixSon = () => piano.claviers.map((c) => `<label>Son du piano dans l’application${piano.claviers.length > 1 ? ` (${esc(c.nom)})` : ''} <input type="checkbox" data-son="${esc(c.nom)}" ${c.son ? 'checked' : ''}></label>`).join('');
const lieuAccompagnement = () => (!piano.branche ? '' : `<p>L’accompagnement sort de : <b>${reglages.sonTablette || !piano.sortie ? 'cet appareil' : esc(piano.sortie.name)}</b></p>`);
/** Le choix est retenu pour ce clavier, sur cet appareil. */
function changerSon({ dataset, checked }) {
  reglages.sonClaviers = { ...reglages.sonClaviers, [dataset.son]: checked };
  stock.sauver();
  if (!checked) son.pedaler(0, 'clavier');
  piano.choisirSon(dataset.son, checked);
}

let profil = null;
let fermeture = null; // nettoyage de l'écran courant
let debutSeance = 0;

const CLE_RETOUR = 'piano-man:retour';
let versionPrete = false;
/** Une nouvelle version attend : on recharge, sauf au milieu d'un morceau, d'un enregistrement ou d'un formulaire. */
function chargerNouvelleVersion() {
  if (!versionPrete || racine.querySelector('.jeu, .etape, .studio, canvas, input, textarea')) return false;
  if (profil) sessionStorage.setItem(CLE_RETOUR, profil.id);
  location.reload();
  return true;
}

/* Le retour d'Android : une entrée de garde dans l'historique le transforme en « écran d'avant ». Sur « Qui joue ? », il quitte l'application. */
const garderRetour = () => { if (!history.state?.garde) history.pushState({ garde: true }, ''); };
/** Fait ce que ferait la flèche ou le bouton de retour de l'écran ; sinon, l'onglet mène à l'accueil, et l'accueil aux joueurs. */
function reculer() {
  const bouton = racine.querySelector('[data-retour], [data-a=retour], [aria-label^="Retour"], [data-a=annuler], [data-a=revenir]');
  if (bouton) bouton.click();
  else if (profil && racine.querySelector('.entete')) { if (racine.querySelector('nav [data-a=accueil][aria-current=page]')) ecranProfils(); else ecranAccueil(); }
}
window.addEventListener('popstate', () => {
  if (history.state?.garde) return;
  reculer();
  if (profil) garderRetour();
});

/** Affiche un écran. actions : { nom: (bouton) => … } déclenchées par data-a. */
function ecran(html, actions = {}, nettoyer = null) {
  fermeture?.();
  const controle = new AbortController();
  fermeture = () => { controle.abort(); nettoyer?.(); };
  racine.innerHTML = html;
  if (profil || racine.querySelector('[data-a=annuler]')) garderRetour();
  racine.scrollTop = 0;
  window.scrollTo(0, 0);
  if (versionPrete) queueMicrotask(chargerNouvelleVersion);
  racine.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    son.reveiller();
    actions[b.dataset.a]?.(b);
  }, { signal: controle.signal });
  return controle.signal;
}

/** Ce qui ne se défait pas demande de garder le doigt deux secondes sur le bouton. */
function surMaintien(signal, agir, b = racine.querySelector('[data-maintenir]')) {
  let minuterie = 0;
  const lacher = () => { clearTimeout(minuterie); b.classList.remove('tenu'); };
  b.addEventListener('pointerdown', () => { b.classList.add('tenu'); minuterie = setTimeout(agir, 2000); }, { signal });
  for (const n of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(n, lacher, { signal });
  signal.addEventListener('abort', lacher);
}

/* ---------- Profils ---------- */

function ecranProfils() {
  profil = null;
  const { profils } = stock.lire();
  if (!profils.length) return ecranNouveauProfil();
  const signal = ecran(`<main class="page centre">
    <h1>Qui joue ?</h1>
    <div class="profils">
      ${profils.map((p) => `<button class="profil" data-a="choisir" data-id="${esc(p.id)}"><i class="bulle" hidden></i><b>${esc(p.avatar)}</b><span>${esc(p.nom)}</span></button>`).join('')}
      <button class="profil nouveau" data-a="nouveau"><b>${ICONES.plus}</b><span>Ajouter</span></button>
    </div>${corbeilleJoueurs()}
  </main>`, {
    'joueurs-jetes': () => ecranJoueursJetes(),
    choisir: (b) => entrer(profils.find((p) => p.id === b.dataset.id)),
    nouveau: () => ecranNouveauProfil(),
  });
  // Une enveloppe sur ceux qui ont du nouveau.
  return stock.morceauxImportes().catch(() => []).then((morceaux) => {
    if (signal.aborted) return;
    for (const p of profils) {
      const n = courrier.nonLus(p, profils, morceaux);
      const bulle = racine.querySelector(`[data-id="${CSS.escape(p.id)}"] .bulle`);
      if (n && bulle) { bulle.hidden = false; bulle.textContent = `✉️ ${n}`; bulle.setAttribute('aria-label', `${n} message${n > 1 ? 's' : ''}`); }
    }
  });
}
const corbeilleJoueurs = () => { const n = stock.joueursJetes().length; return n ? `<button type="button" class="simple" data-a="joueurs-jetes">🗑️ Corbeille (${n})</button>` : ''; };

/** Les joueurs supprimés attendent ici trente jours, avec tout ce qu'ils ont gagné. */
function ecranJoueursJetes() {
  const jetes = stock.joueursJetes();
  const signal = ecran(`<main class="page"><div class="rang gauche"><button class="simple" data-a="annuler">Retour</button><h1>Joueurs supprimés</h1></div>
    <p class="note-corbeille">${jetes.length ? `Un joueur reste ici ${stock.JOURS_CORBEILLE} jours, avec ses étoiles, son or et ses enregistrements. Ensuite, il disparaît de tous les appareils.` : 'La corbeille est vide.'}</p>
    ${jetes.map((p) => `<article class="courrier jete"><b>${esc(p.avatar)}</b><p><strong>${esc(p.nom)}</strong><small>Supprimé le ${jourDe(p.jete)}</small></p>
      <button class="oter" data-tenir="${esc(p.id)}">Maintenir pour effacer pour de bon</button><button class="principal" data-a="recuperer" data-id="${esc(p.id)}">Récupérer</button></article>`).join('')}</main>`, {
    annuler: () => ecranProfils(),
    recuperer: (b) => { stock.recupererProfil(b.dataset.id); ecranProfils(); },
  });
  for (const b of racine.querySelectorAll('[data-tenir]')) surMaintien(signal, () => { stock.oublierProfil(b.dataset.tenir); ecranJoueursJetes(); }, b);
}

// Sur l'accueil d'un héros, on regarde plus souvent : une invitation à jouer en direct n'attend pas une minute.
setInterval(() => { if (!document.hidden && profil && !profil.petit && aventure.heros(profil).actif && racine.querySelector('[data-courrier]')) synchro.bientot(0); }, 15000);
// Un joueur ajouté sur un autre appareil apparaît tout seul.
synchro.addEventListener('recu', async () => {
  if (racine.querySelector('.profils')) ecranProfils();
  else if (racine.querySelector('[data-courrier]')) {
    remplirCourrier();
    const place = racine.querySelector('[data-geant-accueil]');
    if (place && profil) { place.innerHTML = carteGeant(); remplirPaliers(); }
  } else if (racine.querySelector('[data-geant]') && profil) { racine.querySelector('[data-geant]').outerHTML = sectionGeant(); remplirPaliers(); }
  else if (racine.querySelector('[data-famille]') && !racine.querySelector('[data-sur]') && !document.activeElement?.matches('.recherche')) {
    const y = racine.querySelector('.page').scrollTop || window.scrollY;
    await ecranMorceaux();
    window.scrollTo(0, y);
    racine.querySelector('.page').scrollTop = y;
  }
});

function ecranNouveauProfil() {
  const premier = !stock.lire().profils.length;
  let avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)];
  let petit = null;
  const signal = ecran(`<main class="page centre">
    <form class="fiche" novalidate>
      <h1>${premier ? 'Qui va jouer du piano ?' : 'Nouveau joueur'}</h1>
      <div class="avatars" role="group" aria-label="Personnage">${AVATARS.map((a) => `<button type="button" data-a="avatar" data-v="${a}" aria-label="Personnage ${a}">${a}</button>`).join('')}</div>
      <label>Prénom <input name="nom" maxlength="20" autocomplete="off" required></label>
      <div class="ages" role="group" aria-label="Âge">
        <button type="button" data-a="age" data-v="petit"><b>🧸</b> 5 à 7 ans</button>
        <button type="button" data-a="age" data-v="grand"><b>🎧</b> 8 ans et plus</button>
      </div>
      <p class="alerte" role="alert"></p>
      <div class="rang">${premier ? '' : '<button type="button" class="simple" data-a="annuler">Annuler</button>'}<button class="principal">C’est parti</button></div>
      ${premier && !synchro.active ? '<button type="button" class="simple" data-a="famille">J’ai un code familial</button>' : ''}${premier ? corbeilleJoueurs() : ''}
    </form></main>`, {
    'joueurs-jetes': () => ecranJoueursJetes(),
    famille: () => ecranFamille(ecranProfils),
    avatar: (b) => { avatar = b.dataset.v; marquer(); },
    age: (b) => { petit = b.dataset.v === 'petit'; marquer(); },
    annuler: ecranProfils,
  });
  const marquer = () => {
    racine.querySelectorAll('[data-a=avatar]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === avatar)));
    racine.querySelectorAll('[data-a=age]').forEach((b) => b.setAttribute('aria-pressed', String(petit !== null && (b.dataset.v === 'petit') === petit)));
  };
  marquer();
  racine.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const nom = e.target.nom.value.trim();
    if (!nom || petit === null) {
      racine.querySelector('.alerte').textContent = !nom ? 'Écris un prénom.' : 'Choisis l’âge.';
      return;
    }
    garder();
    entrer(stock.creerProfil({ nom, avatar, petit }));
  }, { signal });
}

/* ---------- Garder les données sur l'appareil ---------- */

/**
 * Demande au navigateur de ne pas effacer nos données quand la place manque. Chrome répond seul, sans rien afficher, selon
 * l'usage du site et son ajout à l'écran d'accueil : un refus peut devenir un oui plus tard, donc on redemande.
 */
const proteger = async () => { try { return !!await navigator.storage.persist(); } catch { return false; } };

/** Depuis quand cet appareil garde nos données : si elles sont effacées, la date repart, et on sait à peu près quand. */
function gardeesDepuis() {
  const cle = 'piano-man:depuis';
  try {
    if (!localStorage.getItem(cle)) localStorage.setItem(cle, String(Date.now()));
    return Number(localStorage.getItem(cle));
  } catch { return Date.now(); }
}
const garder = () => { proteger(); gardeesDepuis(); };

/* ---------- Partage entre les appareils ---------- */

function ecranFamille(retour) {
  const signal = ecran(`<main class="page centre"><form class="fiche large" novalidate>
    <h1>Code familial</h1>
    <p>Les joueurs, leurs étoiles, les leçons maison et les enregistrements se retrouveront sur tous les appareils qui ont ce code.</p>
    <label>Code <input name="code" maxlength="30" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX"></label>
    <p class="alerte" role="alert"></p>
    <div class="rang"><button type="button" class="simple" data-a="annuler">Retour</button><button class="principal">Brancher</button></div>
  </form></main>`, { annuler: () => retour() });
  racine.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const bouton = racine.querySelector('.principal');
    const alerte = racine.querySelector('.alerte');
    alerte.textContent = '';
    bouton.disabled = true;
    bouton.textContent = 'Un instant…';
    try {
      await synchro.brancher(e.target.code.value);
      garder();
      if (!signal.aborted) proposerReunions(doublons(stock.lire().profils), ecranProfils);
    } catch (erreur) {
      if (signal.aborted) return;
      alerte.textContent = `${erreur.message}.`;
      bouton.disabled = false;
      bouton.textContent = 'Brancher';
    }
  }, { signal });
}

/** Le même prénom sur deux appareils : est-ce la même personne ? */
function proposerReunions(paires, suite) {
  const [paire, ...reste] = paires;
  if (!paire) return suite();
  const total = (p) => [p.lecons, p.morceaux].flatMap(Object.values).reduce((a, b) => a + b, 0);
  return ecran(`<main class="page centre"><div class="fiche large">
    <h1>${esc(paire[0].nom)} existe deux fois</h1>
    <div class="profils">${paire.map((p) => `<div class="profil"><b>${esc(p.avatar)}</b><span>${esc(p.nom)}</span><small>${total(p)} étoiles</small></div>`).join('')}</div>
    <p>Est-ce la même personne ? Si oui, ses meilleures étoiles et tous ses enregistrements sont réunis.</p>
    <div class="rang"><button class="simple" data-a="garder" data-retour>Garder les deux</button><button class="principal" data-a="reunir">Réunir</button></div>
  </div></main>`, {
    garder: () => proposerReunions(reste, suite),
    reunir: async () => { await stock.reunirProfils(...paire); proposerReunions(doublons(stock.lire().profils).filter((l) => reste.some((r) => r[0].nom === l[0].nom) || l[0].id === paire[0].id), suite); },
  });
}

const etatSynchro = () => (synchro.erreur ? `${synchro.erreur}. Tout reste gardé sur cet appareil.`
  : synchro.derniere ? `À jour : ${new Date(synchro.derniere).toLocaleString('fr-CA', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}.` : 'En attente d’Internet.')
  + (synchro.tropGros ? ' Un morceau est trop gros pour être partagé.' : '');

function entrer(p) {
  profil = p;
  debutSeance = Date.now();
  if (essai || piano.acces || p.chante) return ecranAccueil();
  return ecranPiano(ecranAccueil);
}

/* ---------- Brancher le piano ---------- */

const surIpad = /iPad|iPhone/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const AIDE_CLAVIER = `<ul class="aide"><li>Le clavier est allumé, et le câble enfoncé des deux côtés.</li>
  <li>Le câble transmet les données : certains câbles de téléphone ne font que charger.</li>
  <li>Le clavier est branché directement, ou sur un concentrateur USB qui a sa propre prise.</li>
  <li>Aucun autre logiciel de musique n’est ouvert.</li></ul>`;

/** revoir : l'écran est demandé, on le montre même si tout est déjà branché. */
async function ecranPiano(suite, revoir = false) {
  // Autorisation déjà donnée : on n'arrête personne.
  try {
    const p = await navigator.permissions.query({ name: 'midi' });
    if (p.state === 'granted' && await piano.ouvrir() && piano.branche && !piano.occupe && !revoir && !(piano.petit && piano.petit.gauche === undefined)) return suite();
  } catch { /* navigateur sans cette question : on passe par l'écran */ }
  const dessiner = () => {
    const { erreur, branche } = piano;
    const { petit, occupe } = piano;
    const aPlacer = branche && !occupe && petit;
    const aide = erreur === 'indisponible' && surIpad ? 'Sur iPad et iPhone, aucun navigateur ne peut parler au piano. Prends une tablette Android, un Chromebook ou un ordinateur.' : erreur === 'indisponible' ? 'Ce navigateur ne peut pas parler au piano. Ouvre cette page dans Chrome.'
      : erreur === 'refuse' ? 'L’accès au piano est bloqué. Touche l’icône à gauche de l’adresse, puis Autorisations, et permets les appareils MIDI. Recharge ensuite la page.'
        : piano.acces && !branche ? 'Aucun clavier trouvé. Vérifie ceci, puis cherche encore :'
          : 'Relie le piano à la tablette avec le câble USB et allume-le. Chrome demandera la permission d’utiliser les appareils MIDI : accepte.';
    const signal = ecran(`<main class="page centre"><div class="fiche large">
      <h1>${occupe ? 'Le clavier est déjà pris' : branche ? 'Le piano est branché' : 'Branche le piano'}</h1>${dessins.cable}
      ${branche ? `<p>${esc(piano.nom)}</p>` : `<p>${aide}</p>${piano.acces && !erreur ? AIDE_CLAVIER : ''}`}
      ${occupe ? '<p>Un autre logiciel s’en sert. Ferme-le, puis débranche et rebranche le clavier.</p>' : ''}
      ${aPlacer ? `<p data-placer>${petit.gauche === undefined ? '<b>Joue la touche tout à gauche</b> : l’application saura où sont tes doigts.' : 'Petit clavier prêt. Pour le replacer, joue la touche tout à gauche.'}</p>` : ''}
      ${branche ? `<div class="reglages">${choixSon()}</div>` : ''}
      <div class="rang">${branche ? '<button class="principal" data-a="suite" data-retour>Continuer</button>' : `<button class="simple" data-a="suite" data-retour>Plus tard</button>${erreur === 'indisponible' ? '' : '<button class="principal" data-a="ouvrir">Chercher le piano</button>'}`}</div>
    </div></main>`, { suite: () => suite(), ouvrir: async () => { await piano.ouvrir(); if (!signal.aborted) dessiner(); } });
    racine.querySelectorAll('[data-son]').forEach((c) => c.addEventListener('change', () => changerSon(c), { signal }));
    if (aPlacer) {
      piano.addEventListener('note', ({ detail: d }) => {
        if (!d.on) return;
        piano.gauches[petit.nom] = d.brut;
        reglages.gauches = { ...piano.gauches };
        stock.sauver();
        racine.querySelector('[data-placer]').textContent = 'C’est noté : le clavier est prêt.';
      }, { signal });
    }
    piano.addEventListener('etat', () => { if (piano.acces) dessiner(); }, { signal, once: true });
  };
  return dessiner();
}

/* ---------- Accueil ---------- */

// Une leçon s'ouvre après la précédente. Les leçons de position peuvent être sautées : elles ne ferment rien de ce qui était ouvert.
const faite = (l) => (profil.lecons[l.id] ?? 0) > 0;
const ouverte = (i) => {
  if (profil.toutOuvert || i === 0 || LECONS.slice(i).some(faite)) return true;
  if (LECONS[i].position) return faite(LECONS[i - 1]);
  const avant = LECONS.slice(0, i);
  return avant.slice(avant.findLastIndex((l) => !l.position)).some(faite);
};
const prochaine = () => { const i = LECONS.findIndex((l) => !profil.lecons[l.id]); return i < 0 ? null : i; };

/** L'or du joueur, sous son nom, quand il est en aventure. */
const bourse = () => { const h = aventure.heros(profil); return h.actif ? `<small class="bourse">💰 ${h.or}</small>` : ''; };

/* La voix peut remplacer le piano dans les morceaux, la carte et les défis. Chaque joueur choisit, et change quand il veut. */

// Un petit ne lit pas : un toucher par accident changerait toute l'application. Il ne voit le choix que pour quitter la voix ; les réglages l'offrent toujours.
const choixInstrument = () => (profil.petit && !profil.chante ? '' : `<div class="choix filtre instrument" role="group" aria-label="Je joue avec">
  ${[['piano', '🎹', 'Piano'], ['voix', '🎤', 'Voix']].map(([v, d, n]) => `<button data-a="instrument" data-v="${v}" aria-pressed="${(v === 'voix') === !!profil.chante}"><b>${d}</b><span>${n}</span></button>`).join('')}</div>`);

/** Retient l'instrument, puis redessine l'écran. Sans piano encore permis, le choix du piano demande de le brancher. */
const changerInstrument = (redessiner) => (b) => {
  const chante = b.dataset.v === 'voix';
  if (chante === !!profil.chante) return;
  profil.chante = chante;
  profil.modif = Date.now();
  stock.sauver();
  if (chante || essai || piano.acces) redessiner(); else ecranPiano(redessiner);
};
/** Étoiles d'un morceau avec l'instrument choisi. */
const etoilesDe = (id) => profil.morceaux[profil.chante ? aventure.cleChant(id) : id] ?? 0;

function entete(onglet) {
  const etatPiano = profil.chante && !piano.branche ? 'Je chante' : essai ? 'Mode essai' : piano.branche ? 'Piano branché' : 'Piano débranché';
  return `<header class="entete">
    <button class="moi" data-a="profils" aria-label="Changer de joueur"><b>${esc(profil.avatar)}</b><span>${esc(profil.nom)}${bourse()}</span></button>
    <nav aria-label="Sections">
      <button data-a="accueil" aria-current="${onglet === 'lecons' ? 'page' : 'false'}">${ICONES.piano}<span>Leçons</span></button>
      <button data-a="morceaux" aria-current="${onglet === 'morceaux' ? 'page' : 'false'}">${ICONES.accords}<span>Morceaux</span></button>
      ${profil.petit ? '' : `<button data-a="improviser" aria-current="${onglet === 'improviser' ? 'page' : 'false'}">${ICONES.baguette}<span>Improviser</span></button>`}
      <button data-a="chant" aria-current="${onglet === 'chant' ? 'page' : 'false'}">${ICONES.micro}<span>Chanter</span></button>
    </nav>
    <button class="etat ${piano.branche || essai || profil.chante ? 'ok' : ''}" data-a="piano">${etatPiano}</button>
    <button class="rond clair" data-a="reglages" aria-label="Réglages">${ICONES.reglages}</button>
  </header>`;
}
const navigation = {
  profils: () => ecranProfils(), accueil: () => ecranAccueil(), morceaux: () => { rayons.morceaux = null; niveauChoisi = 0; rechercheMorceaux = ''; ecranMorceaux(); }, improviser: () => ecranImproviser(), chant: () => { rayons.chant = null; ecranChant(); },
  reglages: () => ecranReglages(), piano: () => ecranPiano(ecranAccueil, true), aventure: () => ecranAventure(),
};

function surveillerEntete(signal, onglet) {
  piano.addEventListener('etat', () => {
    racine.querySelector('.entete').outerHTML = entete(onglet);
  }, { signal });
}

function ecranAccueil() {
  const p = prochaine();
  let i = -1;
  const unites = PARCOURS.map((u) => `<section class="unite ${u.couleur}"><h2>${u.titre}</h2><div class="tuiles">
    ${u.lecons.map((l) => {
    i += 1;
    const libre = ouverte(i);
    return `<button class="tuile ${i === p ? 'ici' : ''}" data-a="lecon" data-i="${i}" ${libre ? '' : 'disabled'}>
        <b>${libre ? l.icone : ICONES.cadenas}</b><span>${l.titre}</span>${etoiles(profil.lecons[l.id] ?? 0)}</button>`;
  }).join('')}</div></section>`).join('');
  const suivante = p === null ? null : LECONS[p];
  const aChanter = profil.chante ? CHANSONS.find((c) => !etoilesDe(c.id)) : null;
  // Les leçons se jouent au piano, même pour qui chante le reste.
  const lancer = (n) => (profil.chante && !essai && !piano.acces ? ecranPiano(() => lancerLecon(n)) : lancerLecon(n));
  const signal = ecran(`${entete('lecons')}<main class="page">
    <div data-courrier></div>
    ${carteAventure()}
    <div class="rang-jeu">${choixInstrument()}${profil.chante ? '' : '<button class="carte-aventure endormi" data-a="endormi"><b>😴</b><span>Chut ! Le monstre dort</span></button>'}</div>
    ${aChanter ? `<button class="continuer" data-a="a-chanter"><b>${esc(aChanter.icone)}</b><span><small>Chanter</small>${esc(aChanter.titre)}</span>${ICONES.micro}</button>`
    : suivante ? `<button class="continuer" data-a="lecon" data-i="${p}"><b>${suivante.icone}</b><span><small>${p === 0 ? 'Commencer' : 'Continuer'}</small>${suivante.titre}</span>${ICONES.jouer}</button>`
    : '<p class="fini">Tu as terminé tout le parcours ! Choisis un morceau, ou importe les tiens.</p>'}
    ${profil.chante ? '<p class="note-defis">Les morceaux, la carte et les défis se chantent. Les leçons ci-dessous se jouent au piano.</p>' : ''}
    ${unites}</main>`, { ...navigation, ...actionsCourrier(() => remplirCourrier()), instrument: changerInstrument(ecranAccueil), carte: () => ecranCarte(), boutique: () => ecranBoutique(), endormi: () => ecranEndormi(), 'a-chanter': () => jouerMorceau(MORCEAUX[aChanter.id]), lecon: (b) => lancer(Number(b.dataset.i)) });
  surveillerEntete(signal, 'lecons');
  remplirPaliers();
  remplirCourrier();
}

/* ---------- Aventure ---------- */

/** Remplit les jauges de rang après l’affichage. */
const remplirPaliers = () => racine.querySelectorAll('[data-part]').forEach((i) => { i.style.width = `${i.dataset.part * 100}%`; });

/** Sur l'accueil : une invitation discrète, ou le héros avec son rang et son or. */
/** Ce que porte le héros, à côté de son personnage. */
const attirail = () => aventure.vignettes(aventure.attirail(profil).dessins);

function carteAventure() {
  const h = aventure.heros(profil);
  if (!h.actif) return '<button class="carte-aventure discrete" data-a="aventure"><b>⚔️</b><span>Partir à l’aventure</span></button>';
  const r = aventure.rangDe(h);
  preparerSemaine();
  const c = aventure.cibles(profil);
  const abattues = c?.liste.filter((x) => x.faite).length;
  // Qui a de l'or et n'a jamais rien acheté ne sait peut-être pas que la boutique existe.
  const boutique = !h.objets.length && h.or >= Math.min(...aventure.BOUTIQUE.map((o) => o.prix));
  return `<button class="carte-aventure" data-a="aventure"><b>${esc(profil.avatar)}<small>${attirail()}</small></b>
    <span>${r.dessin} ${r.nom}<i class="palier"><i data-part="${r.suivant?.part ?? 1}"></i></i></span><strong>💰 ${h.or}</strong></button>
    <div class="rang-jeu">${boutique ? '<button class="carte-aventure semaine-accueil" data-a="boutique"><b>🛒</b><span>Achète ton premier objet</span></button>' : ''}${c ? `<button class="carte-aventure semaine-accueil" data-a="carte"><b>🎯</b><span>${c.coffre ? 'Royaume défendu cette semaine !' : 'Cibles de la semaine'}</span><strong>${abattues} sur ${c.liste.length}</strong></button>` : ''}<div class="place-geant" data-geant-accueil>${carteGeant()}</div></div>`;
}

function ecranAventure() {
  const h = aventure.heros(profil);
  const r = aventure.rangDe(h);
  const battus = Object.keys(h.battus).length;
  const fiche = h.actif ? `<p class="titre-heros">${r.dessin} ${r.nom}</p>
      <div class="palier grande"><i data-part="${r.suivant?.part ?? 1}"></i></div>
      <p>${r.suivant ? `Pour devenir ${r.suivant.nom}, il te faut encore ${[r.suivant.manque && `${r.suivant.manque} pièces d’or`, r.suivant.regions && `${r.suivant.regions} région${r.suivant.regions > 1 ? 's' : ''} à libérer`].filter(Boolean).join(' et ')}.` : 'Tu as atteint le plus haut rang !'}${aventure.PRIMES[r.numero] > 1 ? ` Ton rang multiplie l’or des morceaux moyens et avancés par ${String(aventure.PRIMES[r.numero]).replace('.', ',')}.` : ' Chaque rang fait gagner plus d’or.'}</p>
      <p class="tresor"><b>💰 ${h.or}</b><span>${battus} monstre${battus > 1 ? 's' : ''} battu${battus > 1 ? 's' : ''}</span></p>`
    : `<p>Chaque morceau cache un monstre. Tes bonnes notes le frappent, et tes étoiles rapportent de l’or.</p>${profil.petit ? '' : '<p>La musique n’attend pas : joue au bon moment, sinon le monstre riposte.</p>'}
      ${h.gagne ? `<p class="tresor"><b>💰 ${h.or}</b><span>Ton or t’attend.</span></p>` : ''}`;
  ecran(`<main class="page centre"><div class="fiche large aventure">
      <h1>Aventure</h1>
      <div class="duel"><b>${esc(profil.avatar)}<small>${attirail()}</small></b><span>⚔️</span><b>${aventure.portrait('🐉')}</b></div>
      ${fiche}
      <div class="rang"><button class="simple" data-a="accueil" data-retour>Retour</button>
      ${h.actif ? `<button class="simple" data-a="basculer">Quitter l’aventure</button>${profil.petit ? '' : '<button class="simple" data-a="defis">👻 Défis</button>'}<button class="simple" data-a="bestiaire">📖 Bestiaire</button><button class="simple" data-a="carte">🗺️ Carte</button><button class="principal" data-a="boutique">🛒 Boutique</button>`
    : '<button class="principal" data-a="basculer">Partir à l’aventure</button>'}</div>
      ${h.actif && h.gagne ? '<button class="simple discret" data-a="recommencer">Recommencer à zéro</button>' : ''}
    </div></main>`, {
    ...navigation,
    boutique: () => ecranBoutique(),
    bestiaire: () => ecranBestiaire(),
    carte: () => ecranCarte(),
    defis: () => ecranDefis(),
    recommencer: () => ecranRecommencer(),
    basculer: () => { aventure.activer(profil, !h.actif); stock.sauver(); if (h.actif) ecranAccueil(); else ecranAventure(); },
  });
  remplirPaliers();
}

function ecranRecommencer() {
  const h = aventure.heros(profil);
  const r = aventure.rangDe(h);
  const signal = ecran(`<main class="page centre"><div class="fiche large aventure">
      <h1>Recommencer à zéro ?</h1>
      <p><strong>${esc(profil.nom)}</strong> perdra son rang (${r.nom}), 💰 ${h.or}, ses objets, sa carte et son bestiaire, sur tous ses appareils. On ne peut pas revenir en arrière.</p>
      <p>Les étoiles, les leçons, les messages, les défis et les enregistrements restent. Tous les morceaux rapportent de l’or à nouveau.</p>
      <div class="rang"><button class="danger" data-maintenir>Maintenir pour recommencer à zéro</button><button class="principal" data-a="garder" data-retour>Garder mon aventure</button></div>
    </div></main>`, {
    garder: () => ecranAventure(),
  });
  surMaintien(signal, () => { aventure.recommencer(profil); stock.sauver(); synchro.bientot(0); ecranAventure(); });
}

/** Défis en différé : affronter le meilleur combat d'un autre joueur de la famille, son fantôme. */
async function ecranDefis(message = '') {
  const pour = profil;
  const importes = await stock.morceauxImportes().catch(() => []);
  if (profil !== pour || !pour) return;
  const trouver = (cle) => { const id = aventure.morceauDe(cle); return MORCEAUX[id] ?? importes.find((m) => m.id === id); };
  const instrument = (cle) => (aventure.estChante(cle) ? '🎤 en chantant' : '🎹 au piano');
  const liste = aventure.defis(profil, autres()).map((d) => ({ ...d, m: trouver(d.id) })).filter((d) => d.m);
  const miens = Object.entries(aventure.heros(profil).traces).map(([id, t]) => ({ id, m: trouver(id), score: aventure.scoreTrace(t.s), v: t.v })).filter((x) => x.m);
  const reponses = courrier.reponsesDefis(profil, stock.lire().profils);
  const carte = (d, i) => `<article class="courrier defi ${d.battu ? '' : 'neuf'}"><b>${esc(d.de.avatar)}</b>
    <p><strong>${esc(d.de.nom)}</strong> a fait ${d.score} dégâts sur « ${esc(d.m.titre)} », ${instrument(d.id)}${d.trace.v === 100 ? '' : `, à ${d.trace.v} % de la vitesse`}
      <small>${d.battu ? 'Fantôme battu. ' : ''}${d.mien ? `Ton meilleur combat : ${d.mien}.` : 'Tu n’as pas encore de combat sur ce morceau.'}</small></p>
    <button class="${d.battu ? 'simple' : 'principal'}" data-a="defier" data-i="${i}">👻 ${d.battu ? 'Rejouer' : 'Défier'}</button></article>`;
  ecran(`<main class="page"><header class="barre claire"><button class="rond clair" data-a="aventure" aria-label="Retour">${ICONES.retour}</button><h1>Défis</h1></header>
    ${message ? `<p class="alerte" role="alert">${esc(message)}</p>` : ''}
    <p class="note-defis">Chaque vrai combat gagné sur un morceau laisse un fantôme. Les autres joueurs de la famille peuvent l’affronter plus tard, même quand tu n’es pas là : celui qui fait le plus de dégâts gagne. La voix et le piano peuvent s’affronter : les pointages sont ramenés au même nombre de notes.</p>
    ${choixInstrument()}
    ${reponses.length ? `<section class="unite"><h2>Mes défis lancés</h2>${reponses.map((r) => carteReponse(r, false)).join('')}</section>` : ''}
    ${miens.length && autres().some((p) => !p.petit) ? `<section class="unite"><h2>Lancer un défi</h2>${miens.map((x, i) => `<article class="courrier"><b>👻</b>
      <p><strong>« ${esc(x.m.titre)} »</strong> Ton fantôme : ${x.score} dégâts, ${instrument(x.id)}${x.v === 100 ? '' : `, à ${x.v} % de la vitesse`}</p>
      <button class="simple" data-a="lancer" data-i="${i}">✉️ Défier quelqu’un</button></article>`).join('')}</section>` : ''}
    ${autres().some((p) => !p.petit) ? `<section class="unite"><h2>Jouer en direct</h2><article class="courrier"><b>🔗</b>
      <p><strong>Deux pianos, deux appareils, en même temps.</strong> Chacun chez soi ou dans la même pièce : on entend les notes de l’autre.</p>
      <button class="simple" data-a="inviter">Inviter quelqu’un</button></article></section>` : ''}
    <section class="unite"><h2>Fantômes à affronter</h2>
    ${liste.length ? liste.map(carte).join('') : `<p class="fini">${autres().length ? 'Aucun fantôme pour l’instant. Gagne un combat dans Morceaux : le tien attendra les autres.' : 'Il faut au moins deux joueurs. Avec le code familial, les fantômes voyagent d’un appareil à l’autre.'}</p>`}
    </section></main>`, { ...navigation, instrument: changerInstrument(() => ecranDefis()), inviter: () => ecranInviter(importes), defier: (b) => { const d = liste[Number(b.dataset.i)]; jouerMorceau(d.m, d); },
    lancer: (b) => { const x = miens[Number(b.dataset.i)]; ecranEnvoyer({ quoi: 'defi', id: x.id, titre: x.m.titre, icone: '⚔️' }, () => ecranDefis()); } });
  if (courrier.marquerLus(profil, reponses.filter((r) => r.releve).map((r) => r.cle))) stock.sauver();
}

/* ---------- Jeu à deux en direct ---------- */

let direct = null; // la partie à deux en préparation ou en cours : { lien, avec, m, mode, vitesse, … }
const ATTENTE_LIAISON_MS = 25000;
const VOLUME_AUTRE = 0.6; // les notes de l'autre joueur, un peu en retrait

function fermerDirect() {
  if (!direct) return;
  const d = direct;
  direct = null;
  clearInterval(d.guet);
  clearTimeout(d.limite);
  d.arret?.abort();
  d.lien.fermer();
  son.toutCouper();
  if (aventure.heros(profil).salon) { aventure.fermerSalon(profil); stock.sauver(); synchro.bientot(0); }
}

const echecDirect = (message) => { fermerDirect(); ecranDefis(message); };

function ecranAttente(titre, texte) {
  ecran(`<main class="page centre"><div class="fiche large"><h1>${esc(titre)}</h1><p>${esc(texte)}</p>
    <div class="rang"><button class="simple" data-a="annuler">Annuler</button></div></div></main>`, { annuler: () => { fermerDirect(); ecranDefis(); } });
}

/** Choisir avec qui, quel morceau, et si l'on joue ensemble ou l'un contre l'autre. */
function ecranInviter(importes) {
  const possibles = autres().filter((p) => !p.petit);
  const morceaux = [...REPERTOIRE, ...importes.filter((m) => !m.maison && !m.jete)];
  const signal = ecran(`<main class="page centre"><form class="fiche large" novalidate>
    <h1>Jouer en direct</h1>
    <label>Avec qui <select name="qui">${possibles.map((p) => `<option value="${esc(p.id)}">${esc(p.avatar)} ${esc(p.nom)}</option>`).join('')}</select></label>
    <label>Quel morceau <select name="morceau">${morceaux.map((m) => `<option value="${esc(m.id)}">${esc(m.titre)}</option>`).join('')}</select></label>
    <label>Comment <select name="mode"><option value="coop">Ensemble contre le monstre</option><option value="bataille">L’un contre l’autre</option></select></label>
    <p>L’autre joueur doit avoir l’application ouverte sur son accueil. Chacun joue le morceau au complet, au tempo.${profil.chante ? ' Le direct se joue au piano pour l’instant, la voix viendra ensuite.' : ''}</p>
    <div class="rang"><button type="button" class="simple" data-a="annuler">Annuler</button><button class="principal">Inviter</button></div>
  </form></main>`, { annuler: () => ecranDefis() });
  racine.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const qui = possibles.find((p) => p.id === e.target.qui.value);
    const m = morceaux.find((x) => x.id === e.target.morceau.value);
    if (qui && m) inviterDirect(qui, m, e.target.mode.value);
  }, { signal });
}

const horlogeDirect = () => performance.now() + (window.decalageHorlogeEssai ?? 0); // décalée exprès dans les essais

async function inviterDirect(avec, m, mode, tentative = 1) {
  fermerDirect();
  const lien = new Lien({ hote: true, maintenant: horlogeDirect });
  const d = { lien, avec, m, mode, vitesse: 100 };
  direct = d;
  ecranAttente(`En attente de ${avec.nom}…`, synchro.active ? 'L’invitation apparaît sur son accueil en moins d’une minute.' : 'L’invitation apparaît sur son accueil, sur cet appareil. Pour inviter un autre appareil, branche le code familial dans les réglages.');
  lien.addEventListener('ouvert', () => {
    if (direct !== d) return;
    clearInterval(d.guet);
    clearTimeout(d.limite);
    aventure.fermerSalon(profil); stock.sauver(); synchro.bientot(0);
    // L'autre appareil règle d'abord son horloge sur celle-ci et le dit ('o') ; alors seulement on fixe le départ.
    const fixer = () => {
      if (direct !== d || d.parti) return;
      const depart = lien.heure() + DELAI_DEPART_MS;
      // Le canal ne garantit pas l'arrivée : la proposition est dite trois fois.
      for (const ms of [0, 300, 900]) setTimeout(() => lien.envoyer(['p', { id: m.id, vitesse: d.vitesse, mode, depart }]), ms);
      lancerDirect(depart);
    };
    lien.addEventListener('message', ({ detail }) => { if (detail[0] === 'o') fixer(); });
    setTimeout(fixer, 5000);
  });
  try {
    const offre = await lien.inviter();
    if (direct !== d) return;
    aventure.ouvrirSalon(profil, { avec: avec.id, genre: 'offre', texte: offre, id: m.id, vitesse: d.vitesse, mode });
    d.offre = aventure.heros(profil).salon.t;
    stock.sauver();
    synchro.bientot(0);
  } catch { echecDirect('La liaison en direct n’a pas pu se préparer sur cet appareil.'); return; }
  const debut = Date.now();
  d.guet = setInterval(async () => {
    if (direct !== d || d.conclu) return;
    if (Date.now() - debut > aventure.SALON_MS) { echecDirect(`${avec.nom} n’a pas répondu. Tu peux lui lancer un défi par message.`); return; }
    await synchro.echanger().catch(() => {});
    const r = aventure.salonPourMoi(profil, stock.lire().profils, 'reponse');
    // Seulement la réponse à cette invitation-ci, pas celle d'un essai précédent.
    if (direct !== d || d.conclu || !r || r.de.id !== avec.id || r.pour !== d.offre) return;
    d.conclu = true;
    d.limite = setTimeout(() => {
      if (direct !== d) return;
      if (tentative < 2) inviterDirect(avec, m, mode, tentative + 1); // une deuxième tentative, sans rien demander
      else echecDirect('Les deux appareils n’ont pas réussi à se joindre directement. Lance plutôt un défi par message : il marche partout.');
    }, ATTENTE_LIAISON_MS);
    lien.conclure(r.texte).catch(() => { d.conclu = false; clearTimeout(d.limite); });
  }, 3000);
}

async function rejoindreDirect() {
  const inv = aventure.salonPourMoi(profil, stock.lire().profils, 'offre');
  if (!inv) { remplirCourrier(); return; }
  const importes = await stock.morceauxImportes().catch(() => []);
  const m = MORCEAUX[inv.id] ?? importes.find((x) => x.id === inv.id);
  if (!m) { ecranMessages('Ce morceau n’est pas encore arrivé sur cet appareil.'); return; }
  fermerDirect();
  if (!aventure.heros(profil).actif) aventure.activer(profil, true);
  const lien = new Lien({ hote: false, maintenant: horlogeDirect });
  const d = { lien, avec: inv.de, m, mode: inv.mode, vitesse: inv.vitesse, offre: inv.t };
  direct = d;
  ecranAttente(`Liaison avec ${inv.de.nom}…`, 'Les deux appareils se cherchent. Quelques secondes.');
  d.limite = setTimeout(() => echecDirect('Les deux appareils n’ont pas réussi à se joindre directement. Un défi par message marche partout.'), 60000);
  lien.addEventListener('ouvert', () => {
    if (direct !== d) return;
    aventure.fermerSalon(profil); stock.sauver(); synchro.bientot(0);
    lien.reglee().then(() => { for (const ms of [0, 250, 700]) setTimeout(() => lien.envoyer(['o']), ms); });
  });
  lien.addEventListener('message', ({ detail }) => {
    if (direct !== d || d.parti || detail[0] !== 'p' || detail[1].id !== m.id) return;
    clearTimeout(d.limite);
    clearInterval(d.guet);
    Object.assign(d, { mode: detail[1].mode, vitesse: detail[1].vitesse, parti: true });
    // Le départ est donné à l'heure de l'autre appareil : on attend que l'horloge soit réglée dessus.
    lien.reglee().then(() => { if (direct === d) lancerDirect(detail[1].depart); });
  });
  // Si l'autre appareil recommence la liaison, on le suit sans rien demander.
  d.guet = setInterval(async () => {
    if (direct !== d || d.parti || lien.ouvert) return;
    await synchro.echanger().catch(() => {});
    const neuve = aventure.salonPourMoi(profil, stock.lire().profils, 'offre');
    if (direct === d && !d.parti && !lien.ouvert && neuve && neuve.de.id === inv.de.id && neuve.t !== d.offre) rejoindreDirect();
  }, 3000);
  try {
    const reponse = await lien.accepter(inv.texte);
    if (direct !== d) return;
    aventure.ouvrirSalon(profil, { avec: inv.de.id, genre: 'reponse', texte: reponse, id: m.id, vitesse: inv.vitesse, mode: inv.mode, pour: inv.t });
    stock.sauver();
    synchro.bientot(0);
  } catch { echecDirect('L’invitation n’est plus bonne. Demande à être invité de nouveau.'); }
}

/** Un départ fixé par l'autre appareil doit tomber dans quelques secondes. Sinon les horloges ne sont pas réglées : on part au plus court. */
const delaiDepart = (ms) => (ms > 300 && ms < DELAI_DEPART_MS + 4000 ? ms : 1500);

/** Retard entre le moment où l'application joue un son et celui où il sort du haut-parleur, en millisecondes. */
function retardSon() {
  if (!(reglages.sonTablette || !piano.sortie)) return 0; // le son sort du piano, sans retard notable
  son.reveiller();
  const s = (son.ctx?.outputLatency || 0) + (son.ctx?.baseLatency || 0);
  return Math.max(0, Math.min(300, s * 1000));
}

/** Les deux appareils sont reliés : chacun ouvre le morceau, qui part au même instant des deux côtés. */
function lancerDirect(departCommun) {
  const d = direct;
  const { lien, avec, m, mode } = d;
  d.parti = true;
  d.arret = new AbortController();
  const { signal } = d.arret;
  const notes = m.notes.filter((n) => n.main !== 'A').length;
  const partie = new Partie(mode, notes * 11);
  let parti = false; // l'autre a quitté avant la fin
  const resultat = () => {
    const [moi, lui] = [partie.moi, partie.lui];
    if (!partie.fini.lui) return `⏳ ${esc(avec.nom)} joue encore… Toi : ${moi}.`;
    const fin = parti ? ` ${esc(avec.nom)} a quitté avant la fin.` : '';
    if (mode === 'coop') return (partie.issue === 'ensemble' ? `🤝 À deux, ${moi + lui} dégâts : le monstre est vaincu ensemble !` : `🤝 À deux, ${moi + lui} dégâts. Il en fallait ${2 * partie.objectif} pour le vaincre ensemble.`) + fin;
    return (partie.issue === 'moi' ? `⚔️ Tu gagnes : ${moi} contre ${lui} !` : partie.issue === 'lui' ? `⚔️ ${esc(avec.nom)} gagne : ${lui} contre ${moi}.` : `⚔️ Égalité : ${moi} partout !`) + fin;
  };
  const montrer = () => {
    const [p, lui] = [racine.querySelector('[data-direct]'), racine.querySelector('[data-lui]')];
    if (p) p.innerHTML = resultat();
    if (p && lui) lui.textContent = partie.lui;
  };
  const finir = (score) => {
    partie.finir('moi', score);
    // Le canal ne garantit pas l'arrivée : la fin est dite trois fois.
    for (const ms of [0, 400, 1200]) setTimeout(() => lien.envoyer(['f', score]), ms);
  };
  const etat = {
    // Chaque appareil part un peu avant, du retard de sa propre sortie de son : les deux musiques sortent ensemble.
    depart: performance.now() + delaiDepart(departCommun - lien.heure()) - retardSon(),
    lui: 0,
    marquer: (moi) => { partie.marquer('moi', moi); lien.envoyer(['c', moi, 0]); },
    tomber: (score) => { finir(score); return `<p class="promotion" data-direct>${resultat()}</p>`; },
  };
  lien.addEventListener('message', ({ detail: x }) => {
    if (x[0] === 'c') { partie.marquer('lui', x[1]); etat.lui = partie.lui; }
    else if (x[0] === 'f') { partie.finir('lui', x[1]); etat.lui = partie.lui; montrer(); }
    else if (x[0] === 'n') son.jouer(true, x[1], x[2] * reglages.volume * VOLUME_AUTRE, 0, `autre:${x[1]}`);
    else if (x[0] === 'r') son.jouer(false, x[1], 0, 0, `autre:${x[1]}`);
  }, { signal });
  lien.addEventListener('ferme', () => { if (!partie.fini.lui) { parti = true; partie.finir('lui', partie.lui); montrer(); } }, { signal });
  piano.addEventListener('note', ({ detail: n }) => { lien.envoyer(n.on ? ['n', n.midi, Math.max(1, Math.min(127, Math.round(n.velocite) || 64)), lien.heure()] : ['r', n.midi, lien.heure()]); }, { signal });
  jouerMorceau(m, { de: avec, vitesse: d.vitesse, direct: etat, finDuel: (score) => { finir(score); return `<p class="promotion" data-direct>${resultat()}</p>`; } });
}

/** Le morceau où se cache le boss d'une région : le dernier de ses morceaux les plus difficiles. */
const morceauDuBoss = (cle) => { const l = REPERTOIRE.filter((m) => m.groupe === cle && !(m.defi && (profil.petit || cle === 'comptines'))); const haut = Math.max(...l.map((m) => m.niveau)); return l.findLast((m) => m.niveau === haut); };

/** Les étapes d'une région, des morceaux les plus faciles aux plus difficiles. */
const etapesDe = (cle) => REPERTOIRE.filter((m) => m.groupe === cle).sort((a, b) => a.niveau - b.niveau || ampleurDe(a) - ampleurDe(b));
const regionsJouables = () => aventure.REGIONS.map((r) => ({ ...r, etat: aventure.etatRegion(profil, r.cle, etapesDe(r.cle).map((m) => m.id), etapesDe(r.cle).filter((m) => !m.defi).length), chef: aventure.bossDe(r.cle) })).filter((r) => r.etat.total);
/** L'or qu'un vrai combat peut encore donner sur ce morceau, à la voix ou au piano. */
const gainDe = (m) => aventure.gainPossible(profil, profil.chante ? aventure.cleChant(m.id) : m.id, m.niveau, ampleurDe(m));
/** Un air joué ou chanté a la même ampleur, celle du morceau. */
const ampleurDe = (m) => aventure.ampleurDe(MORCEAUX[m.id] ?? m);
const dureeEcrite = (m) => { const s = Math.max(5, Math.round(aventure.dureeS(MORCEAUX[m.id] ?? m) / 5) * 5); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60}` : ''}`; };

/** Les airs que ce joueur peut recevoir comme cibles : les chansons s'il chante, sinon les morceaux du piano. */
function preparerSemaine() {
  if (aventure.preparerSemaine(profil, profil.chante ? CHANSONS : REPERTOIRE)) stock.sauver();
}

/* Le géant de la semaine, que toute la famille combat. */

const leGeant = () => aventure.geant(profil, stock.lire().profils);
let coffreOuvert = null; // { id, texte } : la bonne nouvelle reste sur l'accueil jusqu'à la carte

/** Un combat gagné blesse aussi le géant ; s'il tombe, le coffre s'ouvre tout de suite. Ajoute ce qui s'est passé au butin. */
function blesserGeant(cle, etoiles, butin) {
  const coup = aventure.frapperGeant(profil, stock.lire().profils, cle, etoiles);
  const coffres = aventure.ouvrirCoffres(profil, stock.lire().profils);
  stock.sauver();
  const { dessin } = leGeant();
  const or = coffres.reduce((a, c) => a + c.or, 0);
  return { ...butin, or: butin.or + or, monte: coffres.findLast((c) => c.monte)?.monte ?? butin.monte,
    missions: [...(butin.missions ?? []), ...coffres.map((c) => ({ nom: `Géant vaincu en famille ! ${c.dessin} ${c.nom}`, or: c.or }))],
    geant: coup && !coffres.length ? `${dessin} Géant touché ${'⭐'.repeat(coup)}` : '' };
}

/** Un autre joueur a pu l'achever pendant qu'on n'était pas là. */
function ramasserCoffres() {
  const coffres = aventure.ouvrirCoffres(profil, stock.lire().profils);
  if (!coffres.length) return;
  stock.sauver();
  coffreOuvert = { id: profil.id, texte: `Géant vaincu ! Ta part du coffre : 💰 ${coffres.reduce((a, c) => a + c.or, 0)}` };
}

/** Sur l'accueil : la vie qui reste au géant, ou le coffre qu'on vient d'ouvrir. */
function carteGeant() {
  if (!aventure.heros(profil).actif) return '';
  ramasserCoffres();
  const g = leGeant();
  const nouvelle = coffreOuvert?.id === profil.id ? coffreOuvert.texte : '';
  return `<button class="carte-aventure semaine-accueil" data-a="carte"><b>${nouvelle ? coffre(true) : aventure.portrait(g.dessin)}</b><span>${esc(nouvelle || (g.tombe ? 'Le géant est tombé !' : 'Le géant de la famille'))}${nouvelle || g.tombe ? '' : `<i class="palier"><i data-part="${1 - g.coups / g.vie}"></i></i>`}</span></button>`;
}

/** Le coffre à gagner, à côté de ce qu'il reste à faire : un enfant qui ne lit pas le voit. */
const coffre = (ouvert) => `<img class="coffre" src="${aventure.COFFRES[ouvert ? 1 : 0]}" alt="">`;

/** Sur la carte : le géant, sa vie et la part de chacun. */
function sectionGeant() {
  ramasserCoffres();
  coffreOuvert = null;
  const g = leGeant();
  const { profils } = stock.lire();
  const parts = g.parts.map(({ id, part }) => ({ p: profils.find((x) => x.id === id), part })).filter((x) => x.p);
  const mienne = g.parts.find((x) => x.id === profil.id)?.part ?? 0;
  const phrase = g.tombe ? (mienne ? 'Il est tombé ! Ton coffre est ouvert. Un autre géant arrive lundi.' : `Il est tombé ! Gagne un combat avant lundi pour avoir ta part du coffre (💰 ${OR_GEANT}).`)
    : `Chaque étoile gagnée en combat le blesse, une fois par morceau cette semaine. S’il tombe avant lundi, tous ceux qui ont aidé ouvrent un coffre (💰 ${OR_GEANT}).${mienne >= PART_MAX ? ' Tu as donné ton maximum : aux autres de frapper !' : ''}`;
  return `<section class="unite geant ${g.tombe ? 'tombe' : ''}" data-geant><h2>Le géant de la famille</h2>
    <div class="fiche-geant"><b aria-hidden="true">${aventure.portrait(g.dessin)}</b><div><strong>${esc(g.nom)}</strong>
      <div class="palier grande"><i data-part="${g.tombe ? 0 : 1 - g.coups / g.vie}"></i></div><small>${g.tombe ? '💥 Vaincu' : `Il lui reste ${g.vie - g.coups} ⭐ sur ${g.vie}`}</small></div>${coffre(g.tombe && mienne)}</div>
    <p class="aide-bestiaire">${phrase}</p>
    ${parts.length ? `<ul class="parts">${parts.map(({ p, part }) => `<li>${esc(p.avatar)} ${esc(p.nom)} <b>${part} ⭐</b></li>`).join('')}</ul>` : ''}</section>`;
}

/** Les cinq cibles de la semaine, et ce qu'elles valent encore. */
function sectionSemaine() {
  const c = aventure.cibles(profil);
  const airs = (c?.liste ?? []).map((x) => ({ ...x, m: MORCEAUX[x.id] })).filter((x) => x.m);
  if (!airs.length) return '';
  const region = aventure.REGIONS.find((r) => r.cle === aventure.envahie());
  const reste = joursRestants(Date.now());
  const faites = airs.filter((x) => x.faite).length;
  const cible = ({ m, faite }) => {
    const monstre = aventure.monstreDe(profil.chante ? aventure.cleChant(m.id) : m.id, m.niveau);
    return `<button class="cible ${faite ? 'faite' : ''}" data-a="cible" data-id="${esc(m.id)}"><b>${monstre.image ? `<img src="${monstre.image}" alt="">` : monstre.dessin}</b><span>${esc(m.titre)}</span>
      <small>${faite ? '✅ Abattu' : `🎯 +${aventure.primeCible(profil, m.id, true, monstre)}`}</small></button>`;
  };
  return `<section class="unite semaine"><h2>🔥 Cette semaine : ${esc(region.nom)}</h2>
    <p class="aide-bestiaire">${c.coffre ? 'Royaume défendu ! De nouveaux monstres arrivent lundi.' : `Des monstres ont envahi le royaume. Bats tes cinq cibles pour ouvrir le coffre (💰 ${OR_COFFRE}). ${reste > 1 ? `Encore ${reste} jours.` : 'Dernier jour !'}`}</p>
    <div class="cibles">${airs.map(cible).join('')}</div>
    <div class="vers-coffre"><div class="palier grande"><i data-part="${faites / airs.length}"></i></div>${coffre(c.coffre)}</div></section>`;
}

/** La saison du mois : ses airs, puis son boss quand deux sont battus. */
function sectionSaison() {
  const s = saisonDe();
  if (!s || !s.airs.every((id) => MORCEAUX[id])) return '';
  const { airs, manque, vaincu } = aventure.etatSaison(profil, s);
  const boss = aventure.bossDe(s.cle);
  const o = aventure.objet(s.souvenir);
  const reste = joursDeSaison();
  const air = ({ id, battu }) => { const m = MORCEAUX[id]; return `<button class="cible ${battu ? 'faite' : ''}" data-a="air-saison" data-id="${esc(id)}"><b>${m.icone}</b><span>${esc(m.titre)}</span><small>${battu ? '✅ Battu' : '⭐'.repeat(m.niveau)}</small></button>`; };
  return `<section class="unite saison"><h2>${aventure.portrait(s.dessin)} ${esc(s.nom)}</h2>
    <p class="aide-bestiaire">${vaincu ? `${esc(boss.nom)} vaincu ! Ton souvenir : ${o.dessin} ${esc(o.nom)}.` : `${esc(s.recit)} ${reste > 1 ? `Encore ${reste} jours.` : 'Dernier jour !'}`}</p>
    <div class="cibles">${airs.map(air).join('')}<button class="cible boss-saison ${vaincu ? 'faite' : ''}" data-a="boss-saison" ${manque ? 'disabled' : ''}><b>${aventure.portrait(boss.dessin)}</b><span>${esc(boss.nom)}</span><small>${vaincu ? '✅ Vaincu' : manque ? `🔒 Encore ${manque}` : '⚔️ T’attend'}</small></button></div></section>`;
}

/** La carte du royaume : ses régions à libérer, les cibles de la semaine et les missions en cours. */
function ecranCarte() {
  preparerSemaine();
  const regions = regionsJouables();
  const liberees = regions.filter((r) => r.etat.libere).length;
  // Le héros se tient dans la première région qui n'est pas libérée.
  const ici = (regions.find((r) => !r.etat.libere) ?? regions.at(-1)).cle;
  const mission = (m) => `<li class="${m.reussie ? 'reussie' : ''}"><span>${m.reussie ? '✅' : '📜'} ${esc(m.nom)}</span><div class="palier grande"><i data-part="${m.fait / m.sur}"></i></div><small>${m.reussie ? 'Réussie' : m.fait >= m.sur ? 'Payée à ta prochaine victoire' : `${m.fait} sur ${m.sur}`} · 💰 ${m.or}</small></li>`;
  ecran(`<main class="page"><header class="barre claire"><button class="rond clair" data-a="aventure" aria-label="Retour">${ICONES.retour}</button><h1>Le royaume</h1>
      <strong class="bourse-boutique">🚩 ${liberees} sur ${regions.length}</strong></header>
    ${sectionSaison()}
    ${sectionSemaine()}
    ${sectionGeant()}
    ${carteMonde(regions, ici, profil.avatar, aventure.envahie())}
    <section class="unite"><h2>Missions</h2><ul class="missions">${aventure.missions(profil).map(mission).join('')}</ul></section>
    </main>`, { ...navigation, region: (b) => ecranRegion(b.dataset.cle), cible: (b) => jouerMorceau(MORCEAUX[b.dataset.id]), 'air-saison': (b) => jouerMorceau(MORCEAUX[b.dataset.id]),
      'boss-saison': () => { const s = saisonDe(); if (s) jouerMorceau(MORCEAUX[airDuBoss(s, profil.petit)], null, s.cle); else ecranCarte(); } });
  remplirPaliers();
}

/** La campagne dans une région : un chemin d'étapes, un monstre à chacune, et le repaire du boss au bout. */
function ecranRegion(cle) {
  const r = regionsJouables().find((x) => x.cle === cle);
  if (!r) return ecranCarte();
  const h = aventure.heros(profil);
  const { battus, seuil, ouvert, libere } = r.etat;
  const morceaux = etapesDe(cle);
  const gagne = (m) => [m.id, aventure.cleChant(m.id)].some((id) => h.pleins[id] || h.demis[id]);
  const etapes = morceaux.map((m) => {
    const monstre = aventure.monstreDe(m.id, m.niveau);
    return { id: m.id, titre: m.titre, monstre: monstre.dessin, image: monstre.image, connu: gagne(m), etoiles: gagne(m) ? Math.max(1, profil.morceaux[m.id] ?? 0, profil.morceaux[aventure.cleChant(m.id)] ?? 0) : 0, gain: gainDe(m) };
  });
  const [signe, element] = aventure.ELEMENTS[r.chef.faiblesse];
  const boss = { dessin: r.chef.dessin, nom: r.chef.nom, etat: libere ? 'libre' : ouvert ? 'ouvert' : 'cache', texte: libere ? '🚩 Vaincu' : ouvert ? '⚔️ T’attend' : `🔒 Encore ${seuil - battus}` };
  const phrase = libere ? `${r.chef.nom} est vaincu : région libérée !` : ouvert ? `${r.chef.nom} est sorti de son repaire. Il craint ${element} ${signe}.`
    : `Bats encore ${seuil - battus} monstre${seuil - battus > 1 ? 's' : ''} pour faire sortir le boss de son repaire.`;
  ecran(`<main class="page"><header class="barre claire"><button class="rond clair" data-a="carte" aria-label="Retour à la carte">${ICONES.retour}</button><h1 class="titre-region"><img src="${r.image}" alt="">${esc(r.nom)}</h1>
      <strong class="bourse-boutique">${battus} sur ${morceaux.length}</strong></header>
    <p class="aide-bestiaire">${esc(phrase)}</p>
    ${choixInstrument()}
    ${carteRegion(cle, etapes, etapes.findIndex((e) => !e.etoiles), boss, profil.avatar, Math.max(2, Math.min(7, Math.floor(window.innerWidth / 170))))}
    </main>`, {
    ...navigation, carte: () => ecranCarte(), instrument: changerInstrument(() => ecranRegion(cle)),
    halte: (b) => jouerMorceau(MORCEAUX[b.dataset.id], null, null, cle),
    boss: () => jouerMorceau(morceauDuBoss(cle), null, cle),
  });
  return undefined;
}

/** Le bestiaire : les monstres déjà battus, ce qu'ils craignent et les trésors rares qu'ils ont laissés. */
function ecranBestiaire() {
  const h = aventure.heros(profil);
  const element = aventure.attirail(profil).element;
  const rangees = aventure.bestiaire();
  const tous = rangees.flat();
  const [vus, tresors] = [tous.filter((m) => h.vus[m.dessin]).length, tous.filter((m) => h.vus[m.dessin] === 2).length];
  const fiche = (m) => {
    const etat = h.vus[m.dessin] ?? 0;
    if (!etat) return '<div class="bete inconnue"><b>❓</b><span>???</span><i>Pas encore rencontré</i></div>';
    const [signe, nom] = aventure.ELEMENTS[m.faiblesse];
    return `<div class="bete ${etat === 2 ? 'complete' : ''}"><b>${m.image ? `<img src="${m.image}" alt="">` : m.dessin}</b><span>${esc(m.nom)}</span>
      <i>Craint ${signe} ${nom}</i><small>${etat === 2 ? `💎 ${esc(m.tresor)}` : '💎 Trésor : 3 étoiles en vrai combat'}</small></div>`;
  };
  const titres = ['Petites bêtes', 'Rôdeurs', 'Terreurs'];
  ecran(`<main class="page"><header class="barre claire"><button class="rond clair" data-a="aventure" aria-label="Retour">${ICONES.retour}</button><h1>Bestiaire</h1>
      <strong class="bourse-boutique">📖 ${vus} sur ${tous.length} · 💎 ${tresors}</strong></header>
    <p class="aide-bestiaire">${element ? `Tes notes sont ${aventure.ELEMENTS[element][0]} : elles frappent plus fort les monstres qui craignent ${aventure.ELEMENTS[element][1]}.` : 'Les couleurs de notes de la boutique sont des éléments : choisis celui que le monstre craint pour frapper plus fort.'}${profil.petit ? '' : ' Un monstre battu avec 3 étoiles en vrai combat laisse un trésor rare, une seule fois.'}</p>
    ${rangees.map((r, i) => `<section class="unite"><h2>${titres[i] ?? `Rangée ${i + 1}`}</h2><div class="tuiles">${r.map(fiche).join('')}</div></section>`).join('')}
    </main>`, { ...navigation });
}

/** Dépenser son or : un objet acheté est mis tout de suite ; toucher un objet déjà acheté le met ou l'enlève. */
function ecranBoutique() {
  const h = aventure.heros(profil);
  const article = (o) => {
    const achete = h.objets.includes(o.id);
    const mis = h.porte[o.genre] === o.id;
    const v = achete ? null : aventure.verrou(h, o);
    const etat = mis ? 'Porté' : achete ? 'Mettre' : v?.saison ? `🔒 Boss de ${esc(v.saison.cle)}` : v?.apres ? `🔒 Après : ${esc(v.apres.nom)}` : v?.rang ? `🔒 ${v.rang.dessin} ${esc(v.rang.nom)}` : `💰 ${o.prix}`;
    return `<button class="article ${achete ? 'achete' : ''} ${v ? 'verrou' : ''}" data-a="article" data-id="${o.id}" aria-pressed="${mis}" ${achete || (!v && h.or >= o.prix) ? '' : 'disabled'}>
      <b>${aventure.imageObjet(o) ? `<img src="${aventure.imageObjet(o)}" alt="">` : o.dessin}</b><span>${o.nom}</span><i>${esc(o.effet ?? '')}</i><small>${etat}</small></button>`;
  };
  // Un arbre par genre : le tronc, puis une ligne par voie. Chaque objet ouvre le suivant.
  const voies = (genre) => {
    const liste = aventure.BOUTIQUE.filter((o) => o.genre === genre);
    const enfants = (id) => liste.filter((o) => o.apres === id);
    const lignes = [];
    const suivre = (o, ligne) => {
      ligne.push(o);
      const suite = enfants(o.id);
      if (suite.length === 1) suivre(suite[0], ligne);
      else for (const e of suite) { const l = []; lignes.push(l); suivre(e, l); }
    };
    for (const racineArbre of liste.filter((o) => !o.apres)) { const l = []; lignes.push(l); suivre(racineArbre, l); }
    // Les objets sans lien (les couleurs) partagent une seule ligne, sans flèche.
    const libres = lignes.filter((l) => l.length === 1 && !enfants(l[0].id).length);
    if (libres.length > 1) return `<div class="tuiles">${libres.map((l) => article(l[0])).join('')}</div>`;
    return lignes.map((l) => `<div class="voie">${l[0].apres ? '<span>↳</span>' : ''}${l.map(article).join('<span>›</span>')}</div>`).join('');
  };
  ecran(`<main class="page"><header class="barre claire"><button class="rond clair" data-a="aventure" aria-label="Retour">${ICONES.retour}</button><h1>Boutique</h1>
      <strong class="bourse-boutique"><b>${esc(profil.avatar)}<small>${attirail()}</small></b> 💰 ${h.or}</strong></header>
    ${aventure.GENRES.map(([genre, titre]) => `<section class="unite"><h2>${titre}</h2>${voies(genre)}</section>`).join('')}
    </main>`, {
    ...navigation,
    article: (b) => {
      const { id } = b.dataset;
      if (!(h.objets.includes(id) ? aventure.porter(profil, id) : aventure.acheter(profil, id))) return;
      stock.sauver();
      const haut = window.scrollY;
      ecranBoutique();
      window.scrollTo(0, haut);
    },
  });
}

/* ---------- Messages ---------- */

const autres = () => stock.lire().profils.filter((p) => p.id !== profil.id);
const jourDe = (date) => new Date(date).toLocaleDateString('fr-CA', { day: 'numeric', month: 'long' });

const carteDefiRecu = (r) => `<article class="courrier ${r.lu ? '' : 'neuf'}"><b>${esc(r.de.avatar)}</b>
  <p><strong>${esc(r.de.nom)}</strong> te lance un défi sur « ${esc(r.titre)} »${r.mot ? `<em>${esc(r.mot)}</em>` : ''}<small>${jourDe(r.date)}</small></p>
  <button class="principal" data-a="ouvrir-recu" data-cle="${esc(r.cle)}">⚔️ Relever</button></article>`;
const carteReponse = (r, bouton) => `<article class="courrier ${r.lu ? '' : 'neuf'}"><b>${esc(r.qui.avatar)}</b>
  <p><strong>${esc(r.qui.nom)}</strong> ${!r.releve ? `n’a pas encore relevé ton défi sur « ${esc(r.titre)} »`
    : r.gagne ? `a battu ton fantôme sur « ${esc(r.titre)} » avec ${r.score} dégâts. À toi de reprendre l’avantage !` : `a relevé ton défi sur « ${esc(r.titre)} » et ton fantôme a gagné (${r.score} dégâts pour ${esc(r.qui.nom)}).`}<small>${jourDe(r.date)}</small></p>
  ${bouton && r.releve ? `<button class="simple" data-a="vu" data-cle="${esc(r.cle)}">Vu</button>` : ''}</article>`;
const carteRecu = (r) => (r.quoi === 'defi' ? carteDefiRecu(r) : `<article class="courrier ${r.lu ? '' : 'neuf'}"><b>${esc(r.de.avatar)}</b>
  <p><strong>${esc(r.de.nom)}</strong> t’envoie « ${esc(r.titre)} »${r.mot ? `<em>${esc(r.mot)}</em>` : ''}<small>${jourDe(r.date)}</small></p>
  <button class="principal" data-a="ouvrir-recu" data-cle="${esc(r.cle)}">${esc(r.icone)} ${r.quoi === 'seance' ? 'Écouter' : 'Jouer'}</button></article>`);
const carteReussite = (r, bouton) => `<article class="courrier ${r.lu ? '' : 'neuf'}"><b>${esc(r.qui.avatar)}</b>
  <p><strong>${esc(r.qui.nom)}</strong> a réussi ${r.chante ? 'à chanter ' : ''}« ${esc(r.titre)} » ${etoiles(r.etoiles)}<small>${jourDe(r.date)}</small></p>
  ${bouton ? `<button class="simple" data-a="vu" data-cle="${esc(r.cle)}">Vu</button>` : ''}</article>`;

const actionsCourrier = (apres) => ({
  messages: () => ecranMessages(),
  nouveautes: () => { rayons.morceaux = 'famille'; ecranMorceaux(); },
  rejoindre: () => rejoindreDirect(),
  vu: (b) => { if (courrier.marquerLus(profil, [b.dataset.cle])) stock.sauver(); apres(); },
  'ouvrir-recu': (b) => ouvrirRecu(courrier.recus(profil, stock.lire().profils).find((r) => r.cle === b.dataset.cle)),
});

/** En haut de l'accueil : ce qui est nouveau pour ce joueur. */
async function remplirCourrier() {
  const pour = profil;
  const morceaux = await stock.morceauxImportes().catch(() => []);
  const zone = racine.querySelector('[data-courrier]');
  if (!zone || profil !== pour || !pour) return;
  const { profils } = stock.lire();
  const neufs = courrier.recus(profil, profils).filter((r) => !r.lu);
  const nouveaux = courrier.nouveautes(profil, morceaux).filter((m) => !neufs.some((r) => r.id === m.id)).length;
  const bravos = courrier.reussites(profil, profils, morceaux).filter((r) => !r.lu);
  const reponses = courrier.reponsesDefis(profil, profils).filter((r) => !r.lu);
  const nonLus = neufs.length + bravos.length + reponses.length;
  const invitation = !profil.petit && !direct ? aventure.salonPourMoi(profil, profils, 'offre') : null;
  zone.innerHTML = profils.length < 2 ? '' : `${invitation ? `<article class="courrier neuf direct"><b>${esc(invitation.de.avatar)}</b>
    <p><strong>${esc(invitation.de.nom)}</strong> t’invite à jouer en direct, maintenant${invitation.mode === 'coop' ? ', ensemble contre le monstre' : ', l’un contre l’autre'}.</p>
    <button class="principal" data-a="rejoindre">🔗 Rejoindre</button></article>` : ''}${neufs.slice(0, 3).map(carteRecu).join('')}${reponses.slice(0, 3).map((r) => carteReponse(r, true)).join('')}${bravos.slice(0, 3).map((r) => carteReussite(r, true)).join('')}
    <div class="rang gauche">${profil.petit && !nonLus ? '' : `<button class="simple" data-a="messages">✉️ Messages${nonLus ? ` (${nonLus})` : ''}</button>`}${nouveaux ? `<button class="simple" data-a="nouveautes">🆕 Nouveautés (${nouveaux})</button>` : ''}</div>`;
}

/** Un défi reçu en message : l'ouvrir lance le duel contre le fantôme de celui qui l'a envoyé. */
async function releverDefi(r) {
  if (profil.petit) return ecranMessages('Les défis sont pour les grands joueurs.');
  const importes = await stock.morceauxImportes().catch(() => []);
  const id = aventure.morceauDe(r.id);
  const m = MORCEAUX[id] ?? importes.find((x) => x.id === id);
  const d = aventure.defis(profil, [r.de]).find((x) => x.id === r.id);
  if (!m || !d) return ecranMessages(`Le fantôme de ${r.de.nom} sur « ${r.titre} » n’est pas encore arrivé sur cet appareil.`);
  // Relever un défi, c'est choisir l'aventure : le mode s'active pour ce joueur.
  if (!aventure.heros(profil).actif) aventure.activer(profil, true);
  courrier.marquerLus(profil, [r.cle]);
  stock.sauver();
  return jouerMorceau(m, d);
}

async function ouvrirRecu(r) {
  if (!r) return undefined;
  if (r.quoi === 'defi') return releverDefi(r);
  const m = r.quoi === 'seance' ? await stock.element('seance', r.id).catch(() => null)
    : REPERTOIRE.find((x) => x.id === r.id) ?? await stock.element('morceau', r.id).catch(() => null);
  if (!m) return ecranMessages(`« ${r.titre} » n’est pas sur cet appareil. Il a été retiré, ou il n’est pas encore arrivé.`);
  if (m.jete) return ecranMessages(`« ${r.titre} » est dans la corbeille.${r.quoi === 'morceau' ? ' On peut l’y récupérer.' : ''}`);
  if (courrier.marquerLus(profil, [r.cle])) stock.sauver();
  // Un enregistrement s'ouvre en copie : ajouter une piste ne change pas celui de l'autre.
  if (r.quoi === 'seance') return ouvrirStudio(GRILLES.find((g) => g.id === m.grille) ?? null, { ...m, id: undefined, profil: profil.id }, ecranAccueil);
  return ouvrirMorceau(m);
}

async function ecranMessages(message = '') {
  const morceaux = await stock.morceauxImportes().catch(() => []);
  const { profils } = stock.lire();
  const recus = courrier.recus(profil, profils);
  const bravos = courrier.reussites(profil, profils, morceaux);
  const fiches = courrier.statistiques(profil, profils, morceaux);
  const etatDe = (j) => [j.reussi ? 'réussi' : j.n ? 'essayé' : j.etoiles ? 'joué' : j.ouvert ? 'ouvert' : 'pas encore ouvert',
    j.n ? `${j.n} fois` : '', j.dernier ? `dernière fois le ${jourDe(j.dernier)}` : ''].filter(Boolean).join(', ');
  const signal = ecran(`${entete('')}<main class="page">
    ${message ? `<p class="alerte" role="alert">${esc(message)}</p>` : ''}
    <button class="principal" data-a="envoyer">Envoyer un morceau</button>
    <section class="unite"><h2>Reçus</h2>${recus.map(carteRecu).join('') || '<p>Rien pour le moment.</p>'}</section>
    ${bravos.length ? `<section class="unite"><h2>Bravos</h2>${bravos.slice(0, 20).map((r) => carteReussite(r, false)).join('')}</section>` : ''}
    <section class="unite"><h2>Mes créations et mes envois</h2>${fiches.map((f) => `<article class="courrier"><b>${esc(f.icone)}</b><div><strong>${esc(f.titre)}</strong>
      ${f.joueurs.map((j) => `<p>${esc(j.p.avatar)} ${esc(j.p.nom)} : ${etatDe(j)} ${j.etoiles ? etoiles(j.etoiles) : ''}</p>`).join('') || '<p>Personne ne l’a encore joué.</p>'}</div></article>`).join('') || '<p>Crée une leçon ou envoie un morceau : tu verras ici qui l’a joué.</p>'}</section>
    ${synchro.active ? '' : '<p>Les messages restent sur cet appareil. Pour les voir sur les autres, branche le code familial dans les réglages.</p>'}
  </main>`, { ...navigation, ...actionsCourrier(() => ecranMessages()), envoyer: () => ecranChoisirEnvoi() });
  surveillerEntete(signal, '');
  if (courrier.marquerLus(profil, bravos.map((r) => r.cle))) stock.sauver();
}

const aEnvoyer = (m) => ({ quoi: 'morceau', id: m.id, titre: m.titre, icone: iconeMorceau(m) });
const seanceAEnvoyer = (s) => { const g = GRILLES.find((x) => x.id === s.grille); return { quoi: 'seance', id: s.id, titre: g?.titre ?? 'Mon enregistrement', icone: g?.icone ?? '🎙️' }; };

/** Choisir quoi envoyer, parmi tout ce qu'il y a. */
async function ecranChoisirEnvoi() {
  const ajoutes = await stock.morceauxImportes().catch(() => []);
  const gardees = await stock.seances(profil.id).catch(() => []);
  const groupes = [['Créations et morceaux de la famille', [...ajoutes].reverse().map(aEnvoyer)], ['Mes enregistrements', gardees.map(seanceAEnvoyer)], ['Morceaux de l’application', REPERTOIRE.map(aEnvoyer)]].filter(([, l]) => l.length);
  const choix = groupes.flatMap(([, l]) => l);
  let i = -1;
  const signal = ecran(`${entete('')}<main class="page"><h1>Quel morceau envoyer ?</h1>${champRecherche('Chercher un morceau')}
    ${groupes.map(([titre, liste]) => `<section class="unite bleu"><h2>${titre}</h2><div class="tuiles">${liste.map((x) => { i += 1; return `<button class="tuile" data-a="choix" data-i="${i}"><b>${esc(x.icone)}</b><span>${esc(x.titre)}</span></button>`; }).join('')}</div></section>`).join('')}
  </main>`, { ...navigation, choix: (b) => ecranEnvoyer(choix[Number(b.dataset.i)], ecranMessages) });
  surveillerEntete(signal, '');
  racine.querySelector('.recherche').addEventListener('input', (e) => filtrerTuiles(racine, e.target.value), { signal });
}

/** À qui, et avec quel mot. neuf : la leçon vient d'être gardée. */
function ecranEnvoyer(objet, retour, neuf = false) {
  const defi = objet.quoi === 'defi';
  const possibles = autres().filter((p) => !defi || !p.petit); // les petits ne se battent pas en duel
  const choisis = new Set(possibles.length === 1 ? [possibles[0].id] : []);
  const signal = ecran(`<main class="page centre"><form class="fiche large" novalidate>
    <h1>${defi ? 'Qui veux-tu défier ?' : neuf ? 'C’est gardé ! À qui l’envoyer ?' : 'À qui l’envoyer ?'}</h1>
    <p>${esc(objet.icone)} ${esc(objet.titre)}</p>
    <div class="profils">${possibles.map((p) => `<button type="button" class="profil" data-a="qui" data-id="${esc(p.id)}"><b>${esc(p.avatar)}</b><span>${esc(p.nom)}</span></button>`).join('')}</div>
    <label>Petit mot <input name="mot" maxlength="80" autocomplete="off" placeholder="Facultatif"></label>
    <div class="mots">${(defi ? courrier.MOTS_DEFI : courrier.MOTS).map((m) => `<button type="button" class="simple" data-a="mot">${m}</button>`).join('')}</div>
    <p class="alerte" role="alert"></p>
    <div class="rang"><button type="button" class="simple" data-a="annuler">${neuf ? 'Plus tard' : 'Annuler'}</button><button class="principal">Envoyer</button></div>
  </form></main>`, {
    annuler: () => retour(),
    mot: (b) => { racine.querySelector('[name=mot]').value = b.textContent; },
    qui: (b) => { if (!choisis.delete(b.dataset.id)) choisis.add(b.dataset.id); racine.querySelector('.alerte').textContent = ''; marquer(); },
  });
  const marquer = () => racine.querySelectorAll('[data-a=qui]').forEach((b) => b.setAttribute('aria-pressed', String(choisis.has(b.dataset.id))));
  marquer();
  racine.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!choisis.size) { racine.querySelector('.alerte').textContent = 'Choisis au moins une personne.'; return; }
    courrier.envoyer(profil, [...choisis], { ...objet, mot: e.target.mot.value.trim() });
    stock.sauver();
    const noms = autres().filter((p) => choisis.has(p.id)).map((p) => p.nom);
    ecran(`<main class="page centre bravo"><h1>C’est envoyé !</h1><p>${esc(noms.join(', '))} ${noms.length > 1 ? 'le verront' : 'le verra'} en ouvrant l’application.</p>
      <button class="principal" data-a="suite" data-retour>Continuer</button></main>`, { suite: () => retour() });
  }, { signal });
}

/* ---------- Corbeille ---------- */

const nomDe = (genre, x) => (genre === 'seance' ? seanceAEnvoyer(x) : aEnvoyer(x));
const boutonCorbeille = (n) => (n ? `<button class="simple avec-icone" data-a="corbeille">${ICONES.corbeille} Corbeille (${n})</button>` : '');

/** Met à la corbeille, puis propose d'annuler sur l'écran qui suit. */
async function mettreALaCorbeille(genre, x, retour) {
  await stock.jeter(genre, x.id, profil.nom);
  retour({ genre, id: x.id, titre: nomDe(genre, x).titre });
}
const avisJete = (j) => (j ? `<p class="avis-jete" role="status"><span>« ${esc(j.titre)} » est dans la corbeille.</span> <button class="simple" data-a="annuler-jete">Annuler</button></p>` : '');
const annulerJete = (j, retour) => async () => { await stock.recuperer(j.genre, j.id); retour(); };

async function ecranCorbeille(retour) {
  const jetes = await stock.corbeille(profil.id).catch(() => []);
  const trouver = (b) => jetes[Number(b.dataset.i)];
  const signal = ecran(`${entete('')}<main class="page"><div class="rang gauche"><button class="simple" data-a="revenir">Retour</button><h1>Corbeille</h1></div>
    <p class="note-corbeille">${jetes.length ? `Tout ce qui est ici disparaît après ${stock.JOURS_CORBEILLE} jours. Les morceaux sont ceux de toute la famille, les enregistrements sont seulement les tiens.` : 'La corbeille est vide.'}</p>
    ${jetes.map(({ genre, x }, i) => { const o = nomDe(genre, x); return `<article class="courrier"><b>${esc(o.icone)}</b><p><strong>${esc(o.titre)}</strong><small>${genre === 'seance' ? 'Enregistrement, jeté' : 'Jeté'}${x.jetePar ? ` par ${esc(x.jetePar)}` : ''} le ${jourDe(x.jete)}</small></p>
      <button class="oter" data-a="detruire" data-i="${i}">Supprimer</button><button class="principal" data-a="recuperer" data-i="${i}">Récupérer</button></article>`; }).join('')}</main>`, {
    ...navigation,
    revenir: () => retour(),
    recuperer: async (b) => { const { genre, x } = trouver(b); await stock.recuperer(genre, x.id); ecranCorbeille(retour); },
    detruire: async (b) => {
      if (!b.dataset.sur) { b.dataset.sur = '1'; b.textContent = 'Supprimer pour de bon ?'; return; }
      const { genre, x } = trouver(b);
      await (genre === 'seance' ? stock.oublierSeance(x.id) : stock.oublierMorceau(x.id));
      ecranCorbeille(retour);
    },
  });
  surveillerEntete(signal, '');
}

/* ---------- Posture ---------- */

/** Montre un geste, puis lance la suite. Rend faux s'il n'y a rien à rappeler. */
function rappelerPosture(suite) {
  // La toute première leçon mène droit à la musique.
  if (profil.posture === false || profil.chante || essai || !LECONS.some(faite)) return false;
  const r = rappel(reglages.postures?.[profil.id], Date.now());
  if (!r) return false;
  reglages.postures = { ...reglages.postures, [profil.id]: r.suivi };
  stock.sauver();
  const signal = ecran(`<main class="etape"><header class="barre">
      <button class="rond" data-a="retour" aria-label="Retour">${ICONES.retour}</button><h1>${r.titre}</h1><span></span></header>
    <div class="tableau">${dessins.posture(r.geste)}</div><p class="consigne">${r.texte}</p>
    <button class="gros" data-a="suite" aria-label="Je suis prêt">${ICONES.jouer}<small>${touchDo}</small></button></main>`, { retour: ecranAccueil, suite: () => suite() });
  piano.viser([60]);
  const depuis = performance.now();
  piano.addEventListener('note', ({ detail: d }) => { if (d.on && (d.midi === 60 || (piano.petit && d.midi % 12 === 0)) && performance.now() - depuis > 700) suite(); }, { signal });
  return true;
}

/* ---------- Leçons ---------- */

const optionsJeu = () => ({
  profil, piano, son, reglages, essai,
  surRuban: (id, liens) => { const r = aventure.orRuban(profil, id, liens); stock.sauver(); return r; },
  surReglage: () => stock.sauver(),
});

/**
 * En aventure, le morceau devient un monstre. suivant : le morceau qui cache le prochain monstre, s'il y en a un.
 * Le combat doux (à mon rythme) rapporte tout l'or aux 5 à 7 ans, la moitié aux autres.
 */
function combat(id, m, suivant = null, tracer = false, boss = null) {
  if (!aventure.heros(profil).actif) return {};
  preparerSemaine();
  const { niveau = 1 } = m;
  const ampleur = ampleurDe(m);
  const { dessins, bonus, teintes, pouvoirs, aides, eclats, element } = aventure.attirail(profil);
  const monstre = boss ? aventure.bossDe(boss) : aventure.monstreDe(id, niveau);
  // Des notes de l'élément que le monstre craint frappent plus fort.
  const touche = element === monstre.faiblesse;
  return { aventure: {
    attirail: dessins, bonus, teintes, aides, eclats, rage: boss ? aventure.RAGE_BOSS : aventure.rageDe(niveau, ampleur), monstre, element,
    pouvoirs: touche ? { ...pouvoirs, faiblesse: aventure.FAIBLESSE } : pouvoirs,
    suivant: suivant && aventure.monstreDe(suivant.id, suivant.niveau),
    // L'or du combat en cours, et ce que le héros possède : le tas et la fin montrent les vrais montants.
    prevoir: (etoiles, feroce, vitesse, exigence) => aventure.prevoir(profil, id, etoiles, feroce || profil.petit, monstre, vitesse ?? (feroce ? aventure.PART_SIMPLE : 1), ampleur, exigence),
    bourse: () => aventure.heros(profil).or,
    prime: (feroce) => (boss ? 0 : aventure.primeCible(profil, id, feroce || profil.petit, monstre)),
    gagner: (gagnees, feroce, trace) => {
      const butin = aventure.butin(profil, id, gagnees, feroce || profil.petit, Date.now(), monstre, trace ? trace.v / 100 : feroce ? aventure.PART_SIMPLE : 1, ampleur, trace?.n);
      // Le meilleur combat sur un morceau devient un fantôme que la famille peut défier.
      if (trace && tracer) aventure.garderTrace(profil, id, trace.s, trace.v, Date.now(), trace.n);
      return blesserGeant(id, gagnees, butin);
    },
  } };
}

/**
 * En aventure, une leçon s'apprend d'abord à son rythme, sans défaite possible. Pour les plus grands, un seul combat par
 * morceau : tant qu'une étape à jouer du même morceau reste à venir, celle-ci se joue sans monstre.
 */
function sansMonstre(etapes, n) {
  const jouee = (e) => (e.type ?? 'jouer') === 'jouer' && e.mode !== 'ecoute';
  return !profil.petit && etapes.slice(n + 1).some((e) => jouee(e) && e.morceau === etapes[n].morceau);
}

function lancerLecon(i, n = 0, meilleure = 0) {
  if (n === 0 && rappelerPosture(() => lancerLecon(i))) return undefined;
  const lecon = LECONS[i];
  const etape = lecon.etapes[n];
  if (!etape) return finLecon(i, meilleure);
  const suite = (e = meilleure) => lancerLecon(i, n + 1, e);
  const guide = { index: n, total: lecon.etapes.length };
  if (etape.type === 'image') return ecranImage(lecon, etape, guide, suite);
  if (etape.type === 'trouver') return ecranTrouver(lecon, etape, guide, suite);
  let resultat = meilleure;
  const { morceau, type: _, calme, ...reste } = etape;
  let lecteur = null;
  ecran('', {}, () => lecteur?.fermer());
  lecteur = new LecteurMorceau(racine, {
    ...optionsJeu(), ...(calme || sansMonstre(lecon.etapes, n) ? {} : combat(morceau, MORCEAUX[morceau])), ...reste, morceau: MORCEAUX[morceau], titre: lecon.titre, guide,
    // Le dernier jeu compte ; terminer vaut toujours au moins une étoile.
    surFin: (bilan, mode) => { if (mode !== 'ecoute') resultat = Math.max(1, bilan.etoiles); },
    surSuite: () => suite(resultat),
    surRetour: ecranAccueil,
  });
  return undefined;
}

function cadre(lecon, etape, guide, corps, pied) {
  return `<main class="etape"><header class="barre">
      <button class="rond" data-a="retour" aria-label="Retour">${ICONES.retour}</button><h1>${lecon.titre}</h1>
      <span class="points" role="img" aria-label="Étape ${guide.index + 1} sur ${guide.total}">${Array.from({ length: guide.total }, (_, i) => `<i class="${i < guide.index ? 'fait' : i === guide.index ? 'ici' : ''}"></i>`).join('')}</span>
    </header><div class="tableau">${corps}</div><p class="consigne">${etape.texte}</p>${pied}</main>`;
}

function ecranImage(lecon, etape, guide, suite) {
  const noms = profil.notes;
  const dessin = etape.dessin === 'pose' ? situer(cadrage(etape.pose.touches)) + TOILE
    : etape.dessin === 'portee' ? dessins.portee({ notes: etape.notes, noms })
      : situer(cadrage(etape.touches)) + dessins.clavier({ ...cadrage(etape.touches), noms, etats: new Map(etape.touches.map((m) => [m, 'cible'])) });
  if (etape.touches) piano.viser([...etape.touches, 60]);
  const signal = ecran(cadre(lecon, etape, guide, dessin,
    `<button class="gros" data-a="suite" aria-label="Continuer">${ICONES.jouer}<small>${touchDo}</small></button>`),
  { retour: ecranAccueil, suite: () => suite() });
  if (etape.pose) { piano.viser([...etape.pose.touches, 60]); toilePose(signal, () => ({ pose: etape.pose, doigts: etape.doigts })); }
  // Le do du milieu fait avancer : les mains restent au piano.
  const depuis = performance.now();
  piano.addEventListener('note', ({ detail: d }) => { if (d.on && (d.midi === 60 || (piano.petit && d.midi % 12 === 0)) && performance.now() - depuis > 700) suite(); }, { signal });
}

const TOILE = '<canvas class="pose" role="img" aria-label="La main posée sur le clavier"></canvas>';
/** Garde l'image de la main à jour quand l'écran change de taille. Rend la fonction qui la repeint. */
function toilePose(signal, etat) {
  const nommer = profil.notes === 'aucun' ? null : (m) => nomNote(m, 0, profil.notes === 'lettres' ? 'lettres' : 'solfege');
  const peindre = () => { const t = racine.querySelector('canvas.pose'); if (t && !signal.aborted) peindrePose(t, { ...etat(), nommer }); };
  window.addEventListener('resize', peindre, { signal });
  document.fonts?.ready.then(peindre);
  peindre();
  return peindre;
}

const situer = ({ bas, haut }) => dessins.apercu(bas, haut);

function cadrage(touches) {
  const bas = Math.floor((Math.min(...touches) - 1) / 12) * 12;
  const haut = Math.ceil((Math.max(...touches) + 1) / 12) * 12;
  return { bas, haut: Math.max(haut, bas + 24) };
}

function ecranTrouver(lecon, etape, guide, suite) {
  let k = 0;
  let fleche = null;
  let minuterie = 0;
  const vue = cadrage((etape.pose ?? etape).touches);
  piano.viser(etape.touches);
  const image = () => {
    if (etape.pose) return situer(vue) + TOILE;
    const etats = new Map();
    etape.touches.slice(0, k).forEach((m) => etats.set(m, 'faite'));
    if (k < etape.touches.length) etats.set(etape.touches[k], 'cible');
    return situer(vue) + dessins.clavier({ ...vue, noms: profil.notes, etats, fleche });
  };
  const jouer = (midi) => {
    if (k >= etape.touches.length) return;
    clearTimeout(minuterie);
    const cible = etape.touches[k];
    if (midi === cible) {
      k += 1;
      fleche = null;
      if (k === etape.touches.length) { son.bravo(); minuterie = setTimeout(suite, 1100); }
    } else {
      fleche = { de: midi, vers: cible };
      minuterie = setTimeout(() => { fleche = null; rafraichir(); }, 1500);
    }
    rafraichir();
  };
  const signal = ecran(cadre(lecon, etape, guide, image(), essai ? '<button class="simple" data-a="essai">Jouer la bonne touche (essai)</button>'
    : `<p class="note-piano" ${piano.branche ? 'hidden' : ''}>Le piano n’est pas branché. <button class="simple" data-a="piano">Brancher</button></p>`), {
    retour: ecranAccueil,
    essai: () => jouer(etape.touches[k]),
    piano: () => ecranPiano(() => lancerLecon(LECONS.indexOf(lecon), guide.index)),
  }, () => clearTimeout(minuterie));
  const peindre = etape.pose && toilePose(signal, () => ({ pose: etape.pose, cible: etape.touches[k] ?? null, faites: etape.touches.slice(0, k), fausse: fleche?.de }));
  const rafraichir = () => { if (peindre) peindre(); else if (!signal.aborted) racine.querySelector('.tableau').innerHTML = image(); };
  piano.addEventListener('note', ({ detail }) => { if (detail.on) jouer(detail.midi); }, { signal });
  piano.addEventListener('etat', () => { const p = racine.querySelector('.note-piano'); if (p) p.hidden = piano.branche; }, { signal });
}

function finLecon(i, etoilesGagnees) {
  const lecon = LECONS[i];
  const gagnees = Math.max(1, etoilesGagnees);
  stock.noter(profil, 'lecons', lecon.id, gagnees);
  for (const e of lecon.etapes) if (e.type === 'jouer' && !e.morceau.startsWith('ex-')) stock.noter(profil, 'morceaux', e.morceau, gagnees);
  const p = prochaine();
  // Après cinq minutes, on finit sur un morceau déjà maîtrisé, un autre que celui de la leçon.
  const connus = REPERTOIRE.filter((m) => (profil.morceaux[m.id] ?? 0) >= 2 && !lecon.etapes.some((e) => e.morceau === m.id));
  const dessert = connus[Math.floor(Math.random() * connus.length)];
  const longue = Date.now() - debutSeance > 5 * 60000;
  const tuileSuite = p === null ? '' : `<button class="tuile grande" data-a="lecon"><b>${LECONS[p].icone}</b><span>${LECONS[p].titre}</span><small>Prochaine leçon</small></button>`;
  const tuileDessert = dessert ? `<button class="tuile grande" data-a="dessert"><b>${esc(iconeMorceau(dessert))}</b><span>${esc(dessert.titre)}</span><small>${longue ? 'Pour finir en beauté' : 'Pour le plaisir'}</small></button>` : '';
  son.bravo();
  ecran(`<main class="page centre bravo"><h1>Bravo, ${esc(profil.nom)} !</h1>${etoiles(gagnees)}
    <div class="tuiles">${longue ? tuileDessert + tuileSuite : tuileSuite + tuileDessert}</div>
    <button class="simple" data-a="accueil" data-retour>Retour aux leçons</button></main>`, {
    ...navigation, lecon: () => lancerLecon(p), dessert: () => jouerMorceau(dessert),
  });
}

/* ---------- Le toucher : le monstre endormi et le réglage du clavier ---------- */

const claviersARegler = () => piano.claviers.filter((c) => !reglages.touchers[c.nom]);

function ecranEndormi() {
  ecran(`<main class="page"><header class="barre claire"><button class="rond clair" data-a="accueil" aria-label="Retour">${ICONES.retour}</button><h1>Chut ! Le monstre dort</h1></header>
    <div class="dormeur accueil-dormeur" data-etat="dort">${dessins.monstreEndormi}<p>Joue tout doucement, comme pour endormir un bébé. Trop fort, il ouvre un œil…</p></div>
    <section class="unite violet"><div class="tuiles">${BERCEUSES.map((id) => MORCEAUX[id]).map((m) => `<button class="tuile" data-a="bercer" data-id="${m.id}"><b>${esc(iconeMorceau(m))}</b><span>${esc(m.titre)}</span>${etoiles(profil.morceaux[cleEndormi(m.id)] ?? 0)}</button>`).join('')}</div></section>
    ${piano.branche ? '<button class="simple" data-a="toucher">Régler la force du clavier</button>' : ''}</main>`, {
    ...navigation,
    toucher: () => ecranToucher(ecranEndormi),
    // La première fois sur un clavier, on apprend ce que veulent dire doux et fort pour lui.
    bercer: (b) => { const jouer = () => bercer(b.dataset.id); if (!essai && claviersARegler().length) ecranToucher(jouer); else jouer(); },
  });
}

function bercer(id) {
  const m = MORCEAUX[id];
  const suivant = BERCEUSES[BERCEUSES.indexOf(id) + 1];
  let lecteur = null;
  ecran('', {}, () => lecteur?.fermer());
  lecteur = new LecteurMorceau(racine, {
    ...optionsJeu(), morceau: m, mode: 'attente', mains: 'D', vue: profil.petit ? 'chute' : 'portee',
    // L'accompagnement reste discret : un enfant frappe plus fort quand il s'entend mal.
    reglages: { ...reglages, volume: reglages.volume * 0.6 },
    endormi: (gagnees) => {
      const cle = cleEndormi(id);
      const r = aventure.orEndormi(profil, cle, profil.morceaux[cle] ?? 0, gagnees);
      stock.noter(profil, 'morceaux', cle, gagnees);
      return r;
    },
    surSuite: suivant ? () => bercer(suivant) : ecranEndormi,
    surRetour: ecranEndormi,
  });
}

/** Quelques notes douces, puis fortes : l'application apprend la force de ce clavier. Gardé sur cet appareil. */
function ecranToucher(suite) {
  const essais = new Map(); // clavier → { doux: [], fort: [] }
  let temps = 'doux';
  let nom = null;
  const dessiner = (rate = false) => {
    const faites = essais.get(nom)?.[temps].length ?? 0;
    const signal = ecran(`<main class="page centre"><div class="fiche large">
      <h1>${temps === 'doux' ? '🪶 Tout doux' : '🦶 Bien fort'}</h1>
      ${rate ? '<p class="alerte" role="alert">Doux et fort se ressemblent. Essaie encore. Si rien ne change, vérifie le réglage du toucher sur le clavier.</p>' : ''}
      <p>${temps === 'doux' ? 'Joue des notes le plus doucement possible, pour endormir un bébé.' : 'Maintenant, joue des notes fortes, pour réveiller un géant.'}</p>
      <p class="points-toucher" role="img" aria-label="${faites} sur ${NOTES_REGLAGE}">${Array.from({ length: NOTES_REGLAGE }, (_, i) => `<i class="${i < faites ? 'fait' : ''}"></i>`).join('')}</p>
      <div class="rang"><button class="simple" data-a="suite" data-retour>Plus tard</button></div></div></main>`, { suite: () => suite() });
    piano.addEventListener('note', ({ detail: d }) => {
      if (!d.on || (nom !== null && d.nom !== nom)) return;
      nom = d.nom;
      if (!essais.has(nom)) essais.set(nom, { doux: [], fort: [] });
      const e = essais.get(nom);
      e[temps].push(d.velocite);
      if (e[temps].length < NOTES_REGLAGE) { dessiner(); return; }
      if (temps === 'doux') { temps = 'fort'; dessiner(); return; }
      const reperes = regler(e.doux, e.fort);
      temps = 'doux';
      essais.clear();
      if (!reperes) { dessiner(true); return; }
      reglages.touchers = { ...reglages.touchers, [nom]: reperes };
      stock.sauver();
      suite();
    }, { signal });
  };
  dessiner();
}

/* ---------- Morceaux et import ---------- */

const ouvert = (m) => { if (courrier.marquerOuverts(profil, [m.id])) stock.sauver(); };
/** Bouton « Envoyer » d'un morceau, s'il y a quelqu'un à qui l'envoyer. */
const envoiDepuis = (m, revenir) => (autres().length && !m.horsPartage ? { surEnvoyer: () => ecranEnvoyer(aEnvoyer(m), revenir) } : {});

/** Un morceau choisi dans une liste. Au piano, une leçon maison se joue par étapes ; en chantant, on la chante au complet. */
const ouvrirMorceau = (m) => (m.maison && !profil.chante ? lancerMaison(m) : jouerMorceau(m));

/** Le morceau d'après : dans la région qu'on traverse, ou dans tout le répertoire. */
const suivantDe = (m, region) => { const liste = region ? etapesDe(region) : REPERTOIRE; return liste.includes(m) ? liste[liste.indexOf(m) + 1] ?? null : null; };

/** defi : un combat d'un autre joueur à affronter (voir aventure.defis). boss : la région dont ce morceau cache le boss. region : celle dont on suit le chemin. */
function jouerMorceau(m, defi = null, boss = null, region = null) {
  ouvert(m);
  // Le jeu en direct se fait encore au piano.
  if (profil.chante && !defi?.direct) return chanterMorceau(m, defi, boss, region);
  if (!defi && rappelerPosture(() => jouerMorceau(m, defi, boss, region))) return undefined;
  let lecteur = null;
  // En aventure : la première fois, la musique attend ; ensuite c'est le vrai combat (sauf pour les petits). Un boss et un défi se jouent toujours au tempo. Et le monstre suivant attend après la victoire.
  const suivant = defi || boss ? null : suivantDe(m, region);
  const enAventure = combat(boss ? aventure.idBoss(boss) : m.id, m, suivant, !boss, boss);
  if (boss && !enAventure.aventure) return ecranAventure();
  if (enAventure.aventure) Object.assign(enAventure, { ...(profil.petit || !(boss || defi || profil.morceaux[m.id]) ? {} : { mode: 'tempo' }), ...(suivant ? { surSuite: () => jouerMorceau(suivant, null, null, region) } : {}) });
  // Après une victoire, le combat qui vient d'être gardé peut partir en défi.
  if (boss) enAventure.surSuite = () => ecranCarte();
  else if (region && !suivant) enAventure.surSuite = () => ecranRegion(region);
  if (enAventure.aventure && !boss && !profil.petit && autres().some((p) => !p.petit)) {
    enAventure.aventure.surDefier = () => ecranEnvoyer({ quoi: 'defi', id: m.id, titre: m.titre, icone: '⚔️' }, () => ecranDefis());
  }
  if (enAventure.aventure && defi) {
    Object.assign(enAventure.aventure, defi.direct
      ? { fantome: { nom: defi.de.nom, avatar: defi.de.avatar, forces: [], score: 0, vitesse: defi.vitesse, direct: defi.direct }, finDuel: defi.finDuel } : contreFantome(defi));
    enAventure.surSuite = () => ecranDefis();
  }
  ecran('', {}, () => { lecteur?.fermer(); if (defi?.direct) fermerDirect(); });
  lecteur = new LecteurMorceau(racine, {
    ...optionsJeu(), ...enAventure, ...(defi?.direct ? {} : envoiDepuis(m, () => jouerMorceau(m, null, boss, region))), morceau: m, vue: profil.petit ? 'chute' : 'portee',
    surFin: (bilan, mode) => { 
      if (mode === 'ecoute') return;
      courrier.noterEssai(profil, m.id, { reussi: bilan.etoiles > 0 });
      stock.noter(profil, 'morceaux', m.id, bilan.etoiles);
    },
    surRetour: defi ? () => ecranDefis() : boss || region ? () => ecranRegion(boss ?? region) : ecranMorceaux,
  });
  return undefined;
}

/** Ce qu'un défi ajoute à l'aventure. Le duel se range sous l'identifiant du combat affronté, chanté ou joué. */
const contreFantome = (defi) => ({
  fantome: { nom: defi.de.nom, avatar: defi.de.avatar, forces: aventure.lireTrace(defi.trace.s), score: defi.score, vitesse: defi.trace.v, niveau: defi.trace.n, chante: aventure.estChante(defi.id) },
  finDuel: (score) => { const r = aventure.duel(profil, defi.de.id, defi.id, score, defi.score); stock.sauver(); return r; },
});

/** Le même morceau, à la voix : on chante la mélodie et l'application joue le reste. */
function chanterMorceau(m, defi, boss, region = null) {
  const importe = !MORCEAUX[m.id];
  const choix = importe ? voiesDe(m) : ['haut'];
  const voie = choix.includes(reglages.melodies?.[m.id]) ? reglages.melodies[m.id] : 'haut';
  const suivant = defi || boss ? null : suivantDe(m, region);
  return ouvrirChanson(chansonDe(m, voie), {
    defi, boss, suivant, suivre: suivant && (() => jouerMorceau(suivant, null, null, region)),
    retour: defi ? () => ecranDefis() : boss || region ? () => ecranRegion(boss ?? region) : () => ecranMorceaux(),
    melodies: { voie, choix: VOIES_CHANT.filter(([v]) => choix.includes(v)), changer: (v) => { reglages.melodies = { ...reglages.melodies, [m.id]: v }; stock.sauver(); chanterMorceau(m, defi, boss, region); } },
  });
}

/* ---------- Rayons : les portes en images de Morceaux et de Chanter ---------- */

// Rayon ouvert dans chaque écran : null (les portes), la clé d'une famille, 'favoris' ou 'famille'. Gardé en revenant d'un morceau.
const rayons = { morceaux: null, chant: null };
let toutVoir = false; // un petit a demandé les morceaux plus difficiles
let dernierOuvert = null; // pour retrouver sa place dans la liste en revenant

const coeur = (m) => `<button class="coeur" data-a="coeur" data-id="${esc(m.id)}" aria-label="Préféré : ${esc(m.titre)}" aria-pressed="${estFavori(profil, m.id)}">${ICONES.coeur}</button>`;
const porte = (cle, titre, couleur, [a, b, c], sous) => `<button class="porte ${couleur}" data-a="rayon" data-r="${cle}"><i aria-hidden="true">${a}<b>${b}</b>${c}</i><span>${titre}<small>${sous}</small></span></button>`;
/** groupes : [{ cle, titre, couleur, dessins, liste }]. */
function portes(groupes, tous, faits, sousFamille) {
  const n = favoris(profil, tous).length;
  return `<div class="portes">${groupes.map((g) => porte(g.cle, g.titre, g.couleur, g.dessins, `${g.liste.filter(faits).length} sur ${g.liste.length}`)).join('')}
    ${porte('favoris', 'Mes préférés', 'rose', ['🎵', '❤️', '🎵'], n ? `${n} morceau${n > 1 ? 'x' : ''}` : 'Touche un cœur')}
    ${porte('famille', 'Notre famille', 'turquoise', ['🎙️', '🏡', '🎹'], sousFamille)}</div>`;
}
const couleurDe = (m) => GROUPES.find((g) => g.cle === m.groupe)?.couleur ?? 'turquoise';
const vite = (liste, action) => (liste.length ? `<div class="raccourcis">${liste.map(({ quoi, m }) => `<button class="${couleurDe(m)}" data-a="${action}" data-id="${esc(m.id)}"><b>${esc(iconeMorceau(m))}</b><span><small>${quoi}</small>${esc(m.titre)}</span></button>`).join('')}</div>` : '');
const titreRayon = (titre) => `<div class="titre-rayon"><button class="rond" data-a="rayon" data-r="" aria-label="Retour aux familles">${ICONES.retour}</button><h1>${titre}</h1></div>`;
const rangee = (titre, couleur, liste, tuile) => (liste.length ? `<section class="unite ${couleur}"><h2>${titre}</h2><div class="tuiles">${liste.map((m) => tuile(m)).join('')}</div></section>` : '');
const rayonFavoris = (tous, tuile) => rangee('', '', favoris(profil, tous), tuile) || '<p class="fini rayon-vide">Touche le cœur d’un morceau pour le garder ici.</p>';

const actionsRayons = (quoi, redessiner) => ({
  rayon: (b) => { rayons[quoi] = b.dataset.r || null; toutVoir = false; dernierOuvert = null; redessiner(); },
  coeur: (b) => { b.setAttribute('aria-pressed', String(basculerFavori(profil, b.dataset.id))); stock.sauver(); },
  'tout-voir': () => { toutVoir = true; redessiner(); },
});

/** Les tuiles de tous les rayons remplacent les portes dès qu'on cherche. sections() n'est dessiné qu'à ce moment. */
function filtrerRayons(requete, sections, garder = null) {
  const zone = racine.querySelector('[data-resultats]');
  const actif = !!requete.trim() || !!garder;
  racine.querySelector('[data-portes]').hidden = actif;
  zone.hidden = !actif;
  if (actif) zone.innerHTML = sections();
  const n = actif ? filtrerTuiles(zone, requete, garder ?? undefined) : 1;
  for (const s of zone.querySelectorAll('.unite')) if (!s.querySelector('.tuiles > :not([hidden])')) s.hidden = true;
  racine.querySelector('.rien').hidden = n > 0;
}

/** En revenant d'un morceau, on retrouve sa tuile. */
function retrouverPlace() {
  if (dernierOuvert) racine.querySelector(`.cadre [data-id="${CSS.escape(dernierOuvert)}"]`)?.scrollIntoView({ block: 'center' });
}

let niveauChoisi = 0; // 0 : tous
let rechercheMorceaux = ''; // gardée en revenant d'un morceau

async function ecranMorceaux(message = '', jete = null) {
  const apresJete = (j) => ecranMorceaux('', j);
  const nbJetes = (await stock.corbeille(profil.id).catch(() => [])).filter((x) => x.genre === 'morceau').length;
  const ajoutes = await stock.morceauxImportes().catch(() => []);
  const maison = ajoutes.filter((m) => m.maison);
  const importes = ajoutes.filter((m) => !m.maison);
  const tous = [...REPERTOIRE, ...ajoutes];
  const dossiers = ranger(importes);
  const aEcouter = courrier.recus(profil, stock.lire().profils).filter((r) => r.quoi === 'morceau' && !r.reussi);
  const recus = [...new Map(aEcouter.map((r) => [r.id, r])).values()].map((r) => ({ r, m: tous.find((m) => m.id === r.id) })).filter((x) => x.m);
  const nouveaux = courrier.nouveautes(profil, ajoutes).filter((m) => !recus.some((x) => x.m.id === m.id));
  const enAventure = aventure.heros(profil).actif;
  // En aventure : l'or qu'un vrai combat peut encore donner sur ce morceau.
  const gain = (m) => { const or = enAventure ? gainDe(m) : 0; return or ? `<small class="gain">💰 jusqu’à ${or}</small><small class="duree">⏱️ ${dureeEcrite(m)}</small>` : ''; };
  const tuile = (m, bouton) => `<div class="cadre ${couleurDe(m)}"${m.niveau ? ` data-niveau="${m.niveau}"` : ''}><button class="tuile" data-a="morceau" data-id="${esc(m.id)}"><b>${esc(iconeMorceau(m))}</b><span>${esc(m.titre)}</span>
      ${m.auteur || m.histoire || m.par ? `<small>${esc(m.auteur ?? m.histoire ?? `Ajouté par ${m.par}`)}</small>` : ''}${m.horsPartage && synchro.active ? '<small>Sur cet appareil seulement</small>' : ''}${m.niveau ? `<i class="niveau" role="img" aria-label="${NIVEAUX[m.niveau - 1]}">${'<u></u>'.repeat(m.niveau)}</i>` : ''}${etoiles(etoilesDe(m.id))}${gain(m)}</button>${coeur(m)}
      ${bouton ? `<div class="sous">${autres().length && !m.horsPartage ? `<button class="oter" data-a="envoyer" data-id="${esc(m.id)}">Envoyer</button>` : ''}<button class="oter" data-a="${bouton}" data-id="${esc(m.id)}">${bouton === 'oublier' ? 'Supprimer' : 'Modifier'}</button></div>` : ''}</div>`;
  const ouvertRayon = rayons.morceaux;
  const groupes = ordonner(GROUPES).map((g) => ({ ...g, liste: REPERTOIRE.filter((m) => m.groupe === g.cle) }));
  const famille = groupes.find((g) => g.cle === ouvertRayon);
  // Un petit voit d'abord les faciles, ou jusqu'au niveau qui lui laisse un vrai choix.
  const montrer = !famille || !profil.petit || toutVoir ? NIVEAUX.length : [1, 2, 3].find((n) => famille.liste.filter((m) => m.niveau <= n).length >= 4) ?? NIVEAUX.length;
  const aCacher = !!famille?.liste.some((m) => m.niveau > montrer);
  const parNiveau = (g) => NIVEAUX.map((n, i) => (i >= montrer ? '' : rangee(`${n} <i class="niveau">${'<u></u>'.repeat(i + 1)}</i>`, g.couleur, g.liste.filter((m) => m.niveau === i + 1), tuile))).join('');
  const nosMorceaux = () => `
    ${nouveaux.length ? `<section class="unite violet" data-nouveautes><h2>Nouveautés</h2><div class="tuiles">${nouveaux.slice(0, 8).map((m) => `<button class="tuile" data-a="morceau" data-id="${esc(m.id)}"><b>${esc(iconeMorceau(m))}</b><span>${esc(m.titre)}</span>${m.auteur || m.par ? `<small>De ${esc(m.auteur ?? m.par)}</small>` : ''}</button>`).join('')}</div>
      <button class="simple" data-a="tout-vu">Tout marquer comme vu${nouveaux.length > 8 ? ` (${nouveaux.length})` : ''}</button></section>` : ''}
    <section class="unite vert"><h2>Leçons maison</h2><div class="tuiles">
      <button class="tuile" data-outil data-a="creer"><b>🎙️</b><span>Créer une leçon</span><small>Joue un air pour les autres</small></button>
      ${maison.map((m) => tuile(m, 'oublier')).join('')}</div></section>
    ${dossiers.map(([d, liste]) => `<section class="unite bleu"><h2>${esc(d || 'Morceaux de la famille')}</h2>
      ${d ? '' : `<p>${synchro.active ? 'Ce que tu importes arrive sur tous les appareils de la famille.' : 'Ce que tu importes sert à tous les joueurs de cet appareil. Pour l’avoir sur les autres appareils, branche le code familial dans les réglages.'}</p>`}
      <div class="tuiles">${d ? '' : `<label class="tuile ajouter" data-outil><b>${ICONES.plus}</b><span>Importer</span><small>MIDI ou MusicXML, un ou plusieurs</small>
        <input type="file" multiple accept="${TYPES}"></label>`}
      ${liste.map((m) => tuile(m, 'modifier')).join('')}</div></section>`).join('')}
    ${boutonCorbeille(nbJetes)}`;
  const accueil = () => `<div class="outils-rayons">${choixInstrument()}${profil.petit ? '' : `
    <div class="choix filtre" role="group" aria-label="Niveau">${['Tous', ...NIVEAUX].map((n, i) => `<button data-a="niveau" data-n="${i}" aria-pressed="${i === niveauChoisi}">${n}${i ? `<i class="niveau">${'<u></u>'.repeat(i)}</i>` : ''}</button>`).join('')}</div>
    ${champRecherche('Chercher un morceau', esc(rechercheMorceaux))}`}</div>
    <div data-portes>
    ${recus.length ? `<section class="unite corail"><h2>Pour toi</h2><div class="tuiles">${recus.map(({ r, m }) => `<button class="tuile ${r.lu ? '' : 'neuve'}" data-a="ouvrir-recu" data-cle="${esc(r.cle)}"><b>${esc(iconeMorceau(m))}</b><span>${esc(m.titre)}</span><small>De ${esc(r.de.nom)}</small></button>`).join('')}</div></section>` : ''}
    ${vite(raccourcis(profil, { tous, repertoire: groupes.flatMap((g) => g.liste), etoilesDe: (m) => etoilesDe(m.id), cle: (m) => (profil.chante ? cleChant(m.id) : m.id), niveau: niveauPour(profil.petit, REPERTOIRE, (m) => etoilesDe(m.id)) }), 'morceau')}
    ${portes(groupes, tous, (m) => etoilesDe(m.id), nouveaux.length ? `🆕 ${nouveaux.length} à découvrir` : 'Créer, importer')}</div>
    <div data-resultats hidden></div>`;
  const signal = ecran(`${entete('morceaux')}<main class="page rayons" ${!ouvertRayon || ouvertRayon === 'famille' ? 'data-famille' : ''}>
    ${message ? `<p class="alerte" role="alert">${esc(message)}</p>` : ''}
    ${avisJete(jete)}
    ${famille ? `${titreRayon(famille.titre)}${parNiveau(famille)}${aCacher ? '<button class="principal plus-difficiles" data-a="tout-voir">Voir les plus difficiles</button>' : ''}`
    : ouvertRayon === 'favoris' ? titreRayon('Mes préférés') + rayonFavoris(tous, tuile)
      : ouvertRayon === 'famille' ? titreRayon('Notre famille') + nosMorceaux() : accueil()}
  </main>`, {
    ...navigation,
    ...actionsCourrier(() => ecranMorceaux()),
    ...actionsRayons('morceaux', () => ecranMorceaux()),
    envoyer: (b) => ecranEnvoyer(aEnvoyer(ajoutes.find((m) => m.id === b.dataset.id)), ecranMorceaux),
    niveau: (b) => {
      niveauChoisi = Number(b.dataset.n);
      racine.querySelectorAll('[data-a=niveau]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      filtrer();
    },
    instrument: changerInstrument(() => ecranMorceaux()),
    creer: () => ouvrirStudio(null, null, ecranMorceaux),
    morceau: (b) => { const m = tous.find((x) => x.id === b.dataset.id); dernierOuvert = m.id; ouvrirMorceau(m); },
    modifier: (b) => ecranFiche(importes.find((m) => m.id === b.dataset.id), importes),
    oublier: (b) => mettreALaCorbeille('morceau', ajoutes.find((m) => m.id === b.dataset.id), apresJete),
    'annuler-jete': jete && annulerJete(jete, ecranMorceaux),
    corbeille: () => ecranCorbeille(ecranMorceaux),
    'tout-vu': () => { courrier.marquerOuverts(profil, nouveaux.map((m) => m.id)); stock.sauver(); ecranMorceaux(); },
  });
  function filtrer() {
    if (ouvertRayon || profil.petit) return; // sans lire, on cherche par les images
    const sections = () => groupes.map((g) => rangee(g.titre, g.couleur, g.liste, tuile)).join('') + rangee('Notre famille', '', ajoutes, tuile);
    filtrerRayons(rechercheMorceaux, sections, niveauChoisi ? (c) => Number(c.dataset.niveau) === niveauChoisi : null);
  }
  filtrer();
  retrouverPlace();
  racine.querySelector('.recherche')?.addEventListener('input', (e) => { rechercheMorceaux = e.target.value; filtrer(); }, { signal });
  surveillerEntete(signal, 'morceaux');
  racine.querySelector('input[type=file]')?.addEventListener('change', (e) => importer(e.target.files), { signal });
}

/* ---------- Chanter ---------- */

// Les étoiles du chant vivent avec celles des morceaux : elles se partagent et se fusionnent de la même façon.
const { cleChant } = aventure;

async function ecranChant() {
  const maison = (await stock.morceauxImportes().catch(() => [])).filter((m) => m.maison && m.notes.length);
  const chansons = [...CHANSONS, ...maison];
  const chantees = (c) => profil.morceaux[cleChant(c.id)] ?? 0;
  const ouvertRayon = rayons.chant;
  const groupes = ordonner(GROUPES_CHANT.map(([cle, titre]) => ({ ...GROUPES.find((g) => g.cle === cle), titre, liste: CHANSONS.filter((c) => c.groupe === cle) })));
  const famille = groupes.find((g) => g.cle === ouvertRayon);
  const tuile = (c) => `<div class="cadre ${couleurDe(c)}"><button class="tuile" data-a="chanson" data-id="${esc(c.id)}"><b>${esc(c.icone)}</b><span>${esc(c.titre)}</span>
    ${c.auteur || c.langue || c.histoire ? `<small>${esc(c.auteur ?? c.langue ?? c.histoire)}</small>` : ''}${etoiles(chantees(c))}</button>${coeur(c)}${c.maison ? `<button class="oter" data-a="paroles" data-id="${esc(c.id)}">${c.paroles ? 'Changer les paroles' : 'Ajouter des paroles'}</button>` : ''}</div>`;
  const nosChansons = () => `<section class="unite turquoise"><div class="tuiles">
      <button class="tuile" data-outil data-a="inventer"><b>🎤</b><span>Inventer un air</span><small>En chantant</small></button>
      <button class="tuile" data-outil data-a="creer"><b>🎹</b><span>Créer un air</span><small>Au piano</small></button>
      ${maison.map(tuile).join('')}</div></section>`;
  const accueil = () => `<div class="outils-rayons"><button class="principal" data-a="inventer">🎤 Inventer un air</button>${profil.petit ? '' : champRecherche('Chercher une chanson')}</div>
    <div data-portes>${vite(raccourcis(profil, { tous: chansons, repertoire: groupes.flatMap((g) => g.liste), etoilesDe: chantees, cle: (c) => cleChant(c.id), niveau: profil.petit ? 1 : 3 }), 'chanson')}
    ${portes(groupes, chansons, chantees, 'Nos chansons')}</div>
    <div data-resultats hidden></div>`;
  const signal = ecran(`${entete('chant')}<main class="page rayons">
    ${famille ? titreRayon(famille.titre) + rangee('', famille.couleur, famille.liste, tuile)
    : ouvertRayon === 'favoris' ? titreRayon('Mes préférés') + rayonFavoris(chansons, tuile)
      : ouvertRayon === 'famille' ? titreRayon('Notre famille') + nosChansons() : accueil()}
  </main>`, {
    ...navigation,
    ...actionsRayons('chant', () => ecranChant()),
    chanson: (b) => { dernierOuvert = b.dataset.id; const m = maison.find((x) => x.id === b.dataset.id); ouvrirChanson(m ? chansonMaison(m) : CHANSONS.find((c) => c.id === b.dataset.id)); },
    paroles: (b) => ecranParoles(maison.find((x) => x.id === b.dataset.id)),
    inventer: () => inventerAir(maison),
    creer: () => ouvrirStudio(null, null, ecranChant),
  });
  surveillerEntete(signal, 'chant');
  retrouverPlace();
  racine.querySelector('.recherche')?.addEventListener('input', (e) => filtrerRayons(e.target.value, () => groupes.map((g) => rangee(g.titre, g.couleur, g.liste, tuile)).join('') + rangee('Notre famille', 'turquoise', maison, tuile)), { signal });
}

function inventerAir(airs) {
  let lecteur = null;
  ecran('', {}, () => lecteur?.fermer());
  lecteur = new AirVoix(racine, {
    profil, piano, son, reglages, airs, surRetour: ecranChant, garderReglages: () => stock.sauver(),
    garder: async (m) => { const garde = { ...m, id: `maison-${crypto.randomUUID()}`, parId: profil.id };
      await stock.garderMorceau(garde);
      rayons.chant = 'famille';
      if (autres().length) ecranEnvoyer(aEnvoyer(garde), ecranChant, true); else ecranChant();
    },
  });
}

/** Paroles d'un air de la famille. On les tape ; les notes sans paroles se chantent sur « la ». */
function ecranParoles(m) {
  const total = melodieChantable(m).length;
  const signal = ecran(`<main class="page centre"><form class="fiche large" novalidate>
    <h1>${esc(m.titre)}</h1>
    <label class="colonne">Paroles <textarea name="paroles" rows="5" maxlength="4000" autocapitalize="sentences" placeholder="Mon pe-tit chat">${esc(m.paroles ?? '')}</textarea></label>
    <p class="compte" role="status"></p>
    <p class="apercu-paroles" aria-label="Aperçu"></p>
    <p>Un trait d’union sépare les syllabes. Un _ garde la même syllabe sur la note suivante.</p>
    <p class="alerte" role="alert"></p>
    <div class="rang"><button type="button" class="simple" data-a="annuler">Retour</button>
      <button type="button" class="simple" data-a="couper">Couper en syllabes</button><button class="principal">Garder</button></div>
  </form></main>`, {
    annuler: () => ecranChant(),
    couper: () => { zone.value = couperParoles(zone.value); compter(); },
  });
  const zone = racine.querySelector('textarea');
  const compter = () => {
    const n = lireParoles(zone.value).flat().length;
    const reste = total - n;
    racine.querySelector('.compte').textContent = `${n} syllabe${n > 1 ? 's' : ''} pour ${total} notes. ${!n ? 'L’air se chante sur « la ».' : reste > 0 ? `Encore ${reste} à placer, sinon « la ».` : reste < 0 ? `${-reste} de trop, dites sur la dernière note.` : 'Le compte est bon !'}`;
    racine.querySelector('.apercu-paroles').innerHTML = n ? chansonMaison({ ...m, paroles: zone.value }).lignes.map((l) => l.map((s) => `<span>${esc(s.texte || '…')}</span>${s.finMot ? ' ' : ''}`).join('')).join('<br>') : '';
  };
  compter();
  zone.addEventListener('input', compter, { signal });
  racine.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    // La date départage deux appareils qui ont changé les mêmes paroles.
    try { await stock.garderMorceau({ ...m, paroles: zone.value.trim(), date: Date.now() }); ecranChant(); } catch { racine.querySelector('.alerte').textContent = 'L’appareil refuse d’enregistrer les paroles.'; }
  }, { signal });
}

/** Sans options, on vient de « Chanter » : la chanson suivante y est le monstre suivant. defi et boss : voir jouerMorceau. */
function ouvrirChanson(chanson, { defi = null, boss = null, suivant = CHANSONS[CHANSONS.indexOf(chanson) + 1 || -1] ?? null, suivre = suivant && (() => ouvrirChanson(suivant)), retour = ecranChant, melodies = null } = {}) {
  const cle = cleChant(chanson.id);
  const enAventure = combat(boss ? aventure.idBoss(boss) : cle, chanson, suivant && { id: cleChant(suivant.id), niveau: suivant.niveau }, !boss, boss);
  if (boss && !enAventure.aventure) return ecranAventure();
  if (enAventure.aventure && defi) Object.assign(enAventure.aventure, contreFantome(defi));
  if (enAventure.aventure && !boss && !profil.petit && autres().some((p) => !p.petit)) {
    enAventure.aventure.surDefier = () => ecranEnvoyer({ quoi: 'defi', id: cle, titre: chanson.titre, icone: '⚔️' }, () => ecranDefis());
  }
  let lecteur = null;
  ecran('', {}, () => lecteur?.fermer());
  lecteur = new LecteurChant(racine, {
    chanson, profil, piano, son, reglages, melodies, ...enAventure,
    ...(defi || boss ? { surSuite: retour } : suivre ? { surSuite: suivre } : {}),
    garderReglages: () => stock.sauver(),
    garderVoix: (midi) => { profil.voix = midi; profil.modif = Date.now(); stock.sauver(); },
    surFin: (n) => { courrier.noterEssai(profil, cle, { reussi: n > 0 }); stock.noter(profil, 'morceaux', cle, n); },
    surRetour: retour,
  });
  return undefined;
}

/* ---------- Improviser et enregistrer ---------- */

let emotionChoisie = 'noel';

async function ecranImproviser(jete = null) {
  const nbJetes = (await stock.corbeille(profil.id).catch(() => [])).filter((x) => x.genre === 'seance').length;
  const gardees = await stock.seances(profil.id).catch(() => []);
  const grille = (id) => GRILLES.find((g) => g.id === id) ?? null;
  const tuile = (g) => `<div class="cadre"><button class="tuile" data-a="grille" data-id="${g.id}"><b>${g.icone}</b><span>${g.titre}</span><small>${g.ton}</small></button>
    ${profil.petit ? '' : `<button class="defier" data-a="combat-impro" data-id="${g.id}" aria-label="Combat d’impro : ${g.titre}">⚔️<span>Combat</span>${prime(g)}</button>
      <button class="defier a-deux" data-a="duel-impro" data-id="${g.id}" aria-label="Duel d’impro à deux : ${g.titre}">👥<span>Duel à deux</span></button>`}</div>`;
  // En aventure : l'or que la grille peut encore donner.
  const prime = (g) => { const or = prevoirImpro(profil, g, 1); return or ? `<small>💰 ${or}</small>` : ''; };
  const enregistrement = (s) => {
    const g = grille(s.grille);
    const n = s.pistes.filter(Boolean).length;
    const jour = new Date(s.date).toLocaleDateString('fr-CA', { day: 'numeric', month: 'long' });
    return `<div class="cadre"><button class="tuile" data-a="seance" data-id="${esc(s.id)}"><b>${g?.icone ?? '🎙️'}</b><span>${g?.titre ?? 'Mon enregistrement'}</span><small>${n} piste${n > 1 ? 's' : ''}, ${jour}</small></button>
      <div class="sous">${autres().length ? `<button class="oter" data-a="envoyer" data-id="${esc(s.id)}">Envoyer</button>` : ''}<button class="oter" data-a="oublier" data-id="${esc(s.id)}">Supprimer</button></div></div>`;
  };
  const signal = ecran(`${entete('improviser')}<main class="page">${avisJete(jete)}${champRecherche('Chercher une grille')}
    <div class="emotions" role="group" aria-label="Émotion">${EMOTIONS.map((e) => `<button class="${e.couleur}" data-a="emotion" data-e="${e.cle}"><b>${e.icone}</b><span>${e.titre}</span></button>`).join('')}
      <button data-a="surprise"><b>🎲</b><span>Surprise</span></button></div>
    <section class="unite" id="emotion"></section>
    <section class="unite corail"><h2>Mes enregistrements</h2><div class="tuiles">
      <button class="tuile" data-a="libre"><b>🎙️</b><span>Page blanche</span><small>Enregistrer sans accords</small></button>
      ${gardees.map(enregistrement).join('')}</div>${boutonCorbeille(nbJetes)}</section></main>`, {
    ...navigation,
    emotion: (b) => { racine.querySelector('.recherche').value = ''; chercher(''); emotionChoisie = b.dataset.e; montrerEmotion(true); },
    envoyer: (b) => ecranEnvoyer(seanceAEnvoyer(gardees.find((x) => x.id === b.dataset.id)), ecranImproviser),
    surprise: () => ouvrirStudio(GRILLES[Math.floor(Math.random() * GRILLES.length)]),
    grille: (b) => ouvrirStudio(grille(b.dataset.id)),
    'combat-impro': (b) => ouvrirCombatImpro(grille(b.dataset.id)),
    'duel-impro': (b) => ouvrirDuelImpro(grille(b.dataset.id)),
    libre: () => ouvrirStudio(null),
    seance: (b) => { const s = gardees.find((x) => x.id === b.dataset.id); ouvrirStudio(grille(s.grille), s); },
    oublier: (b) => mettreALaCorbeille('seance', gardees.find((s) => s.id === b.dataset.id), ecranImproviser),
    'annuler-jete': jete && annulerJete(jete, () => ecranImproviser()),
    corbeille: () => ecranCorbeille(() => ecranImproviser()),
  });
  function montrerEmotion(defiler = false) {
    const e = EMOTIONS.find((x) => x.cle === emotionChoisie);
    racine.querySelectorAll('[data-e]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.e === e.cle)));
    const zone = racine.querySelector('#emotion');
    zone.className = `unite ${e.couleur}`;
    zone.innerHTML = `<h2>${e.titre}</h2><div class="tuiles">${GRILLES.filter((g) => g.emotion === e.cle).map(tuile).join('')}</div>`;
    if (defiler) zone.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  // La recherche passe par toutes les émotions à la fois.
  function chercher(requete) {
    if (!requete.trim()) { montrerEmotion(); racine.querySelector('.rien').hidden = true; return; }
    const trouvees = GRILLES.filter((g) => correspond(`${g.titre} ${g.ton} ${EMOTIONS.find((e) => e.cle === g.emotion).titre}`, requete));
    racine.querySelector('#emotion').innerHTML = `<h2>Résultats</h2><div class="tuiles">${trouvees.map(tuile).join('')}</div>`;
    racine.querySelector('.rien').hidden = trouvees.length > 0;
  }
  montrerEmotion();
  racine.querySelector('.recherche').addEventListener('input', (e) => chercher(e.target.value), { signal });
  surveillerEntete(signal, 'improviser');
}

function ouvrirCombatImpro(grille) {
  let combatImpro = null;
  ecran('', {}, () => combatImpro?.fermer());
  const or = aventure.heros(profil).actif ? {
    prevoir: (equilibre, oreille) => prevoirImpro(profil, grille, equilibre, oreille),
    gagner: (equilibre, oreille) => { const b = gagnerImpro(profil, grille, equilibre, oreille); return blesserGeant(`impro-${grille.id}`, etoilesImpro(equilibre), b); },
    bourse: () => aventure.heros(profil).or,
  } : null;
  combatImpro = new EcranBoss(racine, { ...optionsJeu(), grille, or, garderReglages: () => stock.sauver(), surRetour: () => ecranImproviser(), surRejouer: () => ouvrirCombatImpro(grille) });
}

/** Deux joueurs, un seul piano. rival : l'identifiant d'un autre profil ; sans lui, le premier de la famille, sinon un invité. */
function ouvrirDuelImpro(grille, rival = reglagesDuel.rival) {
  let duel = null;
  const rivaux = [...autres().map(({ id, nom, avatar }) => ({ id, nom, avatar })), { id: '', nom: 'Invité', avatar: '🎩' }];
  const choisi = rivaux.find((r) => r.id === rival) ?? rivaux[0];
  reglagesDuel.rival = choisi.id;
  ecran('', {}, () => duel?.fermer());
  duel = new EcranDuel(racine, {
    ...optionsJeu(), grille, or: null, rival: choisi, rivaux, garderReglages: () => stock.sauver(),
    surRival: (id) => ouvrirDuelImpro(grille, id), surRetour: () => ecranImproviser(), surRejouer: () => ouvrirDuelImpro(grille),
  });
}
const reglagesDuel = { rival: null }; // le dernier adversaire choisi, tant que l'application reste ouverte

function ouvrirStudio(grille, sauvegarde = null, retour = profil.petit ? ecranAccueil : ecranImproviser) {
  let studio = null;
  ecran('', {}, () => studio?.fermer());
  studio = new Studio(racine, {
    ...optionsJeu(), grille, sauvegarde,
    garder: (s, vide) => (vide ? stock.jeter('seance', s.id, profil.nom) : stock.garderSeance(s)).catch(() => {}),
    garderReglages: () => stock.sauver(),
    surRetour: () => retour(),
    surLecon: (s) => ecranLeconMaison(grille, s, retour),
    ...(autres().length ? { surEnvoyer: (s) => ecranEnvoyer(seanceAEnvoyer(s), () => ouvrirStudio(grille, s, retour)) } : {}),
  });
}

/* ---------- Leçons maison ---------- */

const ROLES_PISTE = [['DG', 'Les deux mains'], ['D', 'Main droite'], ['G', 'Main gauche'], ['A', 'Joué par le piano'], ['X', 'Ne pas garder']];

function ecranLeconMaison(grille, seance, retour, choix = null) {
  const c = choix ?? { titre: `L’air de ${profil.nom}`, icone: IMAGES[0], accompagnement: (seance.role ?? 'haut') === 'haut', ...proposer(seance.pistes) };
  const options = (liste, valeur) => liste.map(([v, n]) => `<option value="${v}" ${String(v) === String(valeur) ? 'selected' : ''}>${n}</option>`).join('');
  const touches = [53, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71]
    .map((m) => [m, `${nomNote(m, 0, profil.notes === 'lettres' ? 'lettres' : 'solfege')}${m < 60 ? ', à gauche du milieu' : m === 60 ? ' du milieu' : ', à droite du milieu'}`]);
  const pleines = seance.pistes.map((p, i) => i).filter((i) => seance.pistes[i]);
  const signal = ecran(`<main class="page centre"><form class="fiche large" novalidate>
    <h1>Ma leçon</h1>
    <label>Nom <input name="titre" maxlength="40" autocomplete="off" value="${esc(c.titre)}"></label>
    <div class="avatars images" role="group" aria-label="Image">${IMAGES.map((i) => `<button type="button" data-a="image" data-v="${i}" aria-label="Image ${i}">${i}</button>`).join('')}</div>
    ${pleines.map((i) => `<label class="piste"><span>${pleines.length > 1 ? `Piste ${i + 1}` : 'Qui joue'}</span><select name="r${i}">${options(ROLES_PISTE, c.roles[i])}</select></label>`).join('')}
    <label data-partage>La main droite commence au <select name="partage">${options(touches, c.partage)}</select></label>
    <label>Rythme <select name="pas">${options(PAS, c.pas)}</select></label>
    ${grille ? `<label>Garder les accords <input type="checkbox" name="accompagnement" ${c.accompagnement ? 'checked' : ''}></label>` : ''}
    <p class="alerte" role="alert"></p>
    <div class="rang"><button type="button" class="simple" data-a="annuler">Retour</button>
      <button type="button" class="simple" data-a="ecouter">Écouter et essayer</button><button class="principal">Garder</button></div>
  </form></main>`, {
    annuler: () => ouvrirStudio(grille, seance, retour),
    image: (b) => { c.icone = b.dataset.v; marquer(); },
    ecouter: () => {
      const m = composer();
      if (!m) return;
      let lecteur = null;
      const revenir = () => ecranLeconMaison(grille, seance, retour, c);
      ecran('', {}, () => lecteur?.fermer());
      lecteur = new LecteurMorceau(racine, { ...optionsJeu(), morceau: m, mode: 'ecoute', vue: profil.petit ? 'chute' : 'portee', surRetour: revenir });
    },
  });
  const formulaire = racine.querySelector('form');
  const marquer = () => {
    racine.querySelectorAll('[data-a=image]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === c.icone)));
    racine.querySelector('[data-partage]').hidden = !c.roles.includes('DG');
  };
  const lire = () => {
    const f = new FormData(formulaire);
    c.titre = f.get('titre').trim();
    c.partage = Number(f.get('partage'));
    c.pas = Number(f.get('pas'));
    c.accompagnement = !!f.get('accompagnement');
    for (const i of pleines) c.roles[i] = f.get(`r${i}`);
    marquer();
  };
  const composer = () => {
    lire();
    try {
      if (!c.titre) throw new Error('Donne un nom à ta leçon');
      return composerLecon({ ...seance, grille: partie(grille, seance) }, { ...c, auteur: profil.nom });
    } catch (erreur) { racine.querySelector('.alerte').textContent = `${erreur.message}.`; return null; }
  };
  marquer();
  formulaire.addEventListener('change', lire, { signal });
  formulaire.addEventListener('submit', async (e) => {
    e.preventDefault();
    const m = composer();
    if (!m) return;
    try {
      const garde = { ...m, id: `maison-${crypto.randomUUID()}`, parId: profil.id, date: Date.now() };
      await stock.garderMorceau(garde);
      rayons.morceaux = 'famille';
      if (autres().length) ecranEnvoyer(aEnvoyer(garde), ecranMorceaux, true); else ecranMorceaux();
    } catch { racine.querySelector('.alerte').textContent = 'La tablette refuse d’enregistrer la leçon.'; }
  }, { signal });
}

function lancerMaison(m, n = 0) {
  ouvert(m);
  const etapes = etapesMaison(m);
  let lecteur = null;
  if (n === etapes.length) {
    son.bravo();
    return ecran(`<main class="page centre bravo"><h1>Bravo, ${esc(profil.nom)} !</h1>${etoiles(profil.morceaux[m.id] ?? 1)}
      <p>Tu sais jouer « ${esc(m.titre)} ».</p>
      <div class="rang"><button class="simple" data-a="encore">Rejouer</button><button class="principal" data-a="morceaux" data-retour>Continuer</button></div></main>`,
    { ...navigation, morceaux: () => ecranMorceaux(), encore: () => jouerMorceau(m) });
  }
  ecran('', {}, () => lecteur?.fermer());
  lecteur = new LecteurMorceau(racine, {
    ...optionsJeu(), ...(sansMonstre(etapes, n) ? {} : combat(m.id, m)), ...envoiDepuis(m, () => lancerMaison(m, n)), ...etapes[n], morceau: m, vue: profil.petit ? 'chute' : 'portee', guide: { index: n, total: etapes.length },
    surFin: (bilan, mode) => { 
      if (mode === 'ecoute') return;
      const derniere = n === etapes.length - 1;
      courrier.noterEssai(profil, m.id, { fini: derniere, reussi: derniere });
      stock.noter(profil, 'morceaux', m.id, Math.max(1, bilan.etoiles));
    },
    surSuite: () => lancerMaison(m, n + 1),
    surRetour: ecranMorceaux,
  });
  return undefined;
}

async function importer(fichiers) {
  if (!fichiers.length) return;
  const lus = [];
  const rates = [];
  for (const f of [...fichiers].slice(0, MAX_FICHIERS)) {
    try { lus.push(await lireFichier(f)); } catch (erreur) { rates.push(`${f.name} : ${erreur.message}.`); }
  }
  if (fichiers.length > MAX_FICHIERS) rates.push(`${MAX_FICHIERS} fichiers à la fois au maximum : le reste n’est pas lu.`);
  if (lus.length) ecranImport(lus, rates, await stock.morceauxImportes().catch(() => []));
  else ecranMorceaux(`Importation impossible. ${rates.join(' ')}`);
}

const ROLES = [['D', 'Main droite'], ['G', 'Main gauche'], ['DG', 'Les deux mains'], ['A', 'Accompagnement'], ['X', 'Ne pas jouer']];
const LIEU = () => (synchro.active ? 'pour tous les joueurs, sur tous les appareils de la famille' : 'pour tous les joueurs de cet appareil');

const champDossier = (ajoutes, valeur = '') => `<label>Dossier <input name="dossier" maxlength="40" list="dossiers" value="${esc(valeur)}" placeholder="Facultatif : Films, Papa…"></label>
    <datalist id="dossiers">${ranger(ajoutes).filter(([d]) => d).map(([d]) => `<option value="${esc(d)}">`).join('')}</datalist>`;

/** lus : [{ lu, titre }]. Un seul formulaire pour un fichier ou pour cinquante. */
function ecranImport(lus, rates, ajoutes) {
  const seul = lus.length === 1;
  const connus = new Map(ajoutes.filter((m) => m.source).map((m) => [m.source, m.titre]));
  const signal = ecran(`<main class="page centre"><form class="fiche large">
    <h1>${seul ? 'Qui joue quoi ?' : `${lus.length} morceaux à ajouter`}</h1>
    ${rates.length ? `<p class="alerte">${rates.map(esc).join('<br>')}</p>` : ''}
    ${lus.map(({ lu, titre }, k) => {
    const roles = proposerRoles(lu.pistes);
    const deja = connus.get(signature(lu));
    const pistes = lu.pistes.map((p, i) => `<label class="piste"><span>${esc(p.nom)}<small>${p.notes.length} notes${p.percussion ? ', percussions' : ''}</small></span>
      <select name="r${k}-${i}">${ROLES.map(([v, n]) => `<option value="${v}" ${roles[i] === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`).join('');
    return `<div class="ajout">
      <label>${seul ? 'Titre' : `<input type="checkbox" name="ok" value="${k}" aria-label="Ajouter ${esc(titre)}" ${deja ? '' : 'checked'}>`} <input name="titre" maxlength="60" value="${esc(titre)}" aria-label="Titre" required></label>
      ${deja ? `<small>Déjà importé : « ${esc(deja)} ».</small>` : ''}
      ${seul ? pistes : `<details><summary>Qui joue quoi ?</summary>${pistes}</details>`}</div>`;
  }).join('')}
    ${champDossier(ajoutes)}
    <p>Ajouté ${LIEU()}.</p>
    <p class="alerte" role="alert"></p>
    <div class="rang"><button type="button" class="simple" data-a="annuler">Annuler</button><button class="principal">Ajouter</button></div>
  </form></main>`, { annuler: () => ecranMorceaux() });
  racine.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const alerte = racine.querySelector('form [role=alert]');
    const bouton = racine.querySelector('.principal');
    const f = new FormData(e.target);
    const titres = f.getAll('titre');
    const voulus = seul ? [0] : f.getAll('ok').map(Number);
    if (!voulus.length) { alerte.textContent = 'Coche au moins un morceau.'; return; }
    // Tout est préparé avant de garder quoi que ce soit : une erreur ne laisse pas la moitié des morceaux.
    const prets = [];
    for (const k of voulus) {
      const { lu, titre } = lus[k];
      try {
        prets.push(preparer(lu, lu.pistes.map((_, i) => f.get(`r${k}-${i}`)), { titre: titres[k].trim() || titre, dossier: f.get('dossier').trim(), par: profil.nom, parId: profil.id }));
      } catch (erreur) { alerte.textContent = `${seul ? '' : `${titre} : `}${erreur.message}.`; return; }
    }
    bouton.disabled = true;
    try { for (const m of prets) await stock.garderMorceau(m); } catch {
      alerte.textContent = 'Cet appareil refuse d’enregistrer : sa mémoire est peut-être pleine.';
      bouton.disabled = false;
      return;
    }
    if (seul && autres().length && !prets[0].horsPartage) { ecranEnvoyer(aEnvoyer(prets[0]), ecranMorceaux, true); return; }
    const gros = prets.filter((m) => m.horsPartage).map((m) => `« ${m.titre} »`);
    ecranMorceaux(gros.length && synchro.active ? `Trop gros pour être partagé : ${gros.join(', ')}. Il reste sur cet appareil. Pour le partager, importe-le de nouveau en mettant quelques pistes à « Ne pas jouer ».` : '');
  }, { signal });
}

/** Titre, dossier et image d'un morceau importé, ou son retrait. */
function ecranFiche(m, ajoutes) {
  let icone = m.icone ?? '';
  const signal = ecran(`<main class="page centre"><form class="fiche large">
    <h1>Modifier le morceau</h1>
    <label>Titre <input name="titre" maxlength="60" value="${esc(m.titre)}" required></label>
    ${champDossier(ajoutes, m.dossier ?? '')}
    <div class="avatars images" role="group" aria-label="Image">${['🎵', ...IMAGES].map((i) => `<button type="button" data-a="image" data-v="${i}" aria-label="Image ${i}" aria-pressed="${i === (icone || '🎵')}">${i}</button>`).join('')}</div>
    <p>Le changement vaut ${LIEU()}.</p>
    <div class="rang"><button type="button" class="danger" data-a="retirer">Mettre à la corbeille</button><button type="button" class="simple" data-a="annuler">Annuler</button><button class="principal">Garder</button></div>
  </form></main>`, {
    annuler: () => ecranMorceaux(),
    image: (b) => { icone = b.dataset.v; racine.querySelectorAll('[data-a=image]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); },
    retirer: () => mettreALaCorbeille('morceau', m, (j) => ecranMorceaux('', j)),
  });
  racine.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const actuel = await stock.element('morceau', m.id);
    if (!actuel || actuel.jete) { ecranMorceaux('Ce morceau a été retiré sur un autre appareil.'); return; }
    await stock.garderMorceau({ ...actuel, ajoute: actuel.ajoute ?? actuel.date, titre: f.get('titre').trim() || m.titre, dossier: f.get('dossier').trim(), icone: icone || undefined, date: Date.now() });
    ecranMorceaux();
  }, { signal });
}

/* ---------- Réglages ---------- */

/** Fait entendre l'accompagnement avec l'instrument et le volume choisis. */
function entendre(touches) {
  if (!piano.sortie || reglages.sonTablette) {
    const debut = performance.now();
    for (const m of touches) { son.jouer(true, m, 64 * reglages.volume, debut, `essai:${m}`); son.jouer(false, m, 0, debut + 1400, `essai:${m}`); }
    return;
  }
  const t = performance.now();
  for (const m of touches) {
    piano.jouer(true, m, 64 * reglages.volume, VOIES.accompagnement, t);
    piano.jouer(false, m, 0, VOIES.accompagnement, t + 1400);
  }
}

function ecranReglages(message = '') {
  const signal = ecran(`<main class="page"><header class="barre claire"><button class="rond clair" data-a="accueil" aria-label="Retour">${ICONES.retour}</button><h1>Réglages</h1></header>
    ${message ? `<p class="alerte" role="alert">${esc(message)}</p>` : ''}
    <section class="reglages"><h2>${esc(profil.avatar)} ${esc(profil.nom)}</h2>
      <label>Je joue avec <select name="chante"><option value="" ${profil.chante ? '' : 'selected'}>🎹 le piano</option><option value="1" ${profil.chante ? 'selected' : ''}>🎤 ma voix</option></select></label>
      <label>Noms des notes <select name="notes">${NOMS.map(([v, n]) => `<option value="${v}" ${profil.notes === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label>Affichage simple pour les petits <input type="checkbox" name="petit" ${profil.petit ? 'checked' : ''}></label>
      <label>Rappels de posture <input type="checkbox" name="posture" ${profil.posture === false ? '' : 'checked'}></label>
      <label>Ouvrir toutes les leçons <input type="checkbox" name="toutOuvert" ${profil.toutOuvert ? 'checked' : ''}></label>
      <button class="danger" data-maintenir>Maintenir pour supprimer ce joueur${synchro.active ? ' partout' : ''}</button>
      <p>Il reste ${stock.JOURS_CORBEILLE} jours dans la corbeille, à l’écran « Qui joue ? ».</p>
    </section>
    <section class="reglages"><h2>Son</h2>
      <label>Instrument de l’accompagnement <select name="instrument">${INSTRUMENTS.map(([n], i) => `<option value="${i}" ${reglages.instrument === i ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <div class="sons-claviers">${choixSon() || '<p>Branche un clavier pour choisir si l’application joue son piano.</p>'}${lieuAccompagnement()}</div>
      ${son.delai > 60 ? `<p>Le son sort environ ${son.delai} ms après la touche. Un haut-parleur Bluetooth ajoute du retard : préfère un fil.</p>` : ''}
      <label>Volume de l’accompagnement <input type="range" name="volume" min="0.2" max="1.4" step="0.1" value="${reglages.volume}"></label>
      <label>Métronome en mode Au tempo <input type="checkbox" name="metronome" ${reglages.metronome ? 'checked' : ''}></label>
      <label>Accompagnement par la tablette plutôt que le piano <input type="checkbox" name="sonTablette" ${reglages.sonTablette ? 'checked' : ''}></label>
      <label>Canal MIDI de l’accompagnement <select name="canal">${Array.from({ length: 16 }, (_, i) => `<option ${reglages.canal === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>
      <div class="rang"><button class="simple" data-a="toucher">Régler la force du clavier</button><a class="simple" href="test-midi.html">Vérifier le piano</a><a class="simple" href="chant/">Vérifier le micro</a></div>
    </section>
    <section class="reglages"><h2>Tous les appareils de la famille</h2>
      ${synchro.active ? `<p data-synchro>${esc(etatSynchro())}</p>
        <div class="rang"><button class="simple" data-a="synchroniser">Synchroniser maintenant</button><button class="simple" data-a="code">Voir le code</button><button class="simple" data-a="debrancher">Débrancher cet appareil</button></div>`
    : '<p>Avec le code familial, chacun retrouve ses étoiles, les leçons maison et les enregistrements sur tous les appareils.</p><div class="rang"><button class="simple" data-a="famille">Entrer le code familial</button></div>'}
    </section>
    <section class="reglages"><h2>Sauvegarde</h2>
      <p>${synchro.active ? 'Une copie de plus, dans un fichier à toi.' : 'La progression est gardée seulement sur cette tablette. Effacer les données de Chrome l’efface aussi.'}</p>
      <p data-protection></p>
      <div class="rang"><button class="simple" data-a="exporter">Enregistrer une sauvegarde</button>
      <label class="simple">Restaurer une sauvegarde<input type="file" accept=".json,application/json"></label></div>
    </section>
    <p class="version">Version ${VERSION}</p></main>`, {
    ...navigation,
    famille: () => ecranFamille(ecranReglages),
    toucher: () => ecranToucher(ecranReglages),
    synchroniser: () => synchro.echanger().catch(() => {}),
    code: (b) => { b.textContent = ecrireCode(synchro.code); },
    debrancher: (b) => { if (b.dataset.sur) { synchro.debrancher(); ecranReglages(); } else { b.dataset.sur = '1'; b.textContent = 'Débrancher ? Rien ne s’efface'; } },
    exporter: async () => {
      const url = URL.createObjectURL(new Blob([await stock.exporter()], { type: 'application/json' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: `piano-man-${new Date().toISOString().slice(0, 10)}.json` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    },
  });
  const depuis = new Date(gardeesDepuis()).toLocaleString('fr-CA', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  proteger().then((oui) => {
    if (signal.aborted) return;
    racine.querySelector('[data-protection]').textContent = `${oui ? '✅ Le navigateur protège les données de cet appareil, même quand la place manque.'
      : '⚠️ Le navigateur peut effacer les données de cet appareil quand la place manque. Pour l’éviter, ajoute l’application à l’écran d’accueil depuis le menu du navigateur.'} Elles sont gardées ici depuis au moins le ${depuis}.`;
  });
  piano.addEventListener('etat', () => { racine.querySelector('.sons-claviers').innerHTML = choixSon() + lieuAccompagnement(); }, { signal });
  synchro.addEventListener('etat', () => { const p = racine.querySelector('[data-synchro]'); if (p) p.textContent = etatSynchro(); }, { signal });
  racine.addEventListener('change', async (e) => {
    const { name, value, checked, type, files } = e.target;
    if (e.target.dataset.son !== undefined) { changerSon(e.target); return; }
    if (type === 'file') {
      if (!files[0]) return;
      try {
        await stock.restaurer(await files[0].text());
        synchro.apresRestauration();
        location.reload();
      } catch (erreur) { ecranReglages(`${erreur.message}.`); }
      return;
    }
    if (['notes', 'petit', 'toutOuvert', 'chante', 'posture'].includes(name)) profil.modif = Date.now();
    if (name === 'notes') profil.notes = value;
    else if (name === 'chante') profil.chante = !!value;
    else if (name === 'petit' || name === 'toutOuvert' || name === 'posture') profil[name] = checked;
    else if (name === 'metronome' || name === 'sonTablette') { reglages[name] = checked; racine.querySelector('.sons-claviers').innerHTML = choixSon() + lieuAccompagnement(); }
    else if (name === 'volume') reglages.volume = Number(value);
    else if (name === 'instrument') {
      reglages.instrument = Number(value);
      piano.choisirInstrument(VOIES.accompagnement, reglages.instrument);
      entendre([60, 64, 67]);
    } else if (name === 'canal') { reglages.canal = piano.canal = Number(value); piano.preparer(); }
    stock.sauver();
  }, { signal });
  surMaintien(signal, () => { stock.supprimerProfil(profil.id); ecranProfils(); });
}

// Après un rechargement pour une nouvelle version, le joueur retrouve son accueil.
const revenu = stock.lire().profils.find((p) => p.id === sessionStorage.getItem(CLE_RETOUR));
sessionStorage.removeItem(CLE_RETOUR);
if (revenu) entrer(revenu); else ecranProfils();
if (stock.lire().profils.length || synchro.active) garder();
stock.viderAncienne().catch(() => {});
synchro.suivre();
// L'application est ouverte ailleurs sur cet appareil : cette fenêtre vient de reprendre ce que l'autre a gagné.
stock.surAilleurs(() => synchro.dispatchEvent(new Event('recu')));
let alertePlein = null;
stock.surPlein((oui) => {
  if (!oui) { alertePlein?.remove(); alertePlein = null; return; }
  if (alertePlein) return;
  alertePlein = Object.assign(document.createElement('p'), { className: 'alerte-pleine', textContent: 'L’appareil n’a plus de place : ce qui est gagné maintenant ne sera pas gardé. Libère de l’espace, ou enregistre une sauvegarde dans les réglages.' });
  alertePlein.setAttribute('role', 'alert');
  document.body.append(alertePlein);
});
if ('serviceWorker' in navigator && (location.protocol === 'https:' || new URLSearchParams(location.search).has('horsligne'))) {
  // Une nouvelle version s'installe pendant qu'on regarde l'ancienne : on recharge tout de suite, ou dès qu'on sort du jeu.
  const miseAJour = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (miseAJour) { versionPrete = true; chargerNouvelleVersion(); } });
  navigator.serviceWorker.register('sw.js');
}

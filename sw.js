// Fonctionnement hors ligne. Changer VERSION à chaque publication.
const VERSION = 'piano-man-70';
const FICHIERS = [
  './', 'index.html', 'styles.css', 'test-midi.html', 'chant/', 'chant/page.js', 'chant/phrase.js', 'manifest.webmanifest',
  ...['araignee', 'baleine', 'bison', 'canot-volant', 'champignon', 'chauve-souris', 'colosse', 'croco', 'diplodocus', 'dragon', 'dragon-virtuose', 'elephant', 'fantome', 'geant-givre', 'gobelin', 'gorille', 'kraken', 'limace', 'loup', 'maestro', 'mammouth', 'meduse', 'ogre', 'orignal', 'rat', 'requin', 'rhinoceros', 'roi-crapaud', 'scorpion', 'squelette', 'troll', 'tyran', 'vampire', 'zombi'].map((n) => `images/monstres/${n}.webp`),
  ...['aigle', 'arc', 'aurore', 'aviron', 'baguette', 'bouclier', 'cape', 'casque', 'chapeau', 'chat', 'coffre-ferme', 'coffre-ouvert', 'couronne', 'dague', 'dragonnet', 'etoile', 'hache', 'lames', 'licorne', 'louveteau', 'luth', 'marteau', 'ours', 'perroquet', 'souris', 'trident', 'tunique', 'violon'].map((n) => `images/objets/${n}.webp`),
  ...['chateau', 'foret', 'iles', 'monts', 'prairie', 'ruines'].map((n) => `images/regions/region-${n}.webp`),
  'fonts/baloo2.woff2', 'fonts/bravura.woff2', 'icons/icone.svg', 'icons/icone-192.png', 'icons/icone-512.png',
  ...['air-voix', 'ambiance', 'app', 'arene', 'aventure', 'boss-impro', 'carte', 'chansons', 'chant', 'defis', 'dessins', 'disposition', 'duel-impro', 'eclats', 'ecran-boss', 'ecran-duel', 'essai', 'fichier-midi', 'fusion', 'gains', 'geant', 'grilles', 'importation', 'juge-impro', 'messages', 'recherche', 'lecon-maison', 'lecons', 'lecteur', 'liaison', 'mains', 'midi', 'moteur', 'musicxml', 'musique', 'or-impro', 'paroles', 'partition-texte', 'posture', 'quatre-mains', 'rayons', 'repertoire', 'reseau', 'saison', 'scene', 'seance', 'semaine', 'son', 'stockage', 'studio', 'synchro', 'touches', 'toucher', 'transcrire', 'version', 'voix'].map((n) => `src/${n}.js`),
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((cles) => Promise.all(cles.filter((c) => c.startsWith('piano-man-') && c !== VERSION).map((c) => caches.delete(c))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r ?? fetch(e.request)));
});

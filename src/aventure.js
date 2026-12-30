// Mode aventure : chaque morceau est un monstre, les bonnes notes sont des coups, les étoiles rapportent de l'or.
// Chaque joueur l'active pour lui-même. Sans écran ni piano : on lui dit ce qui a été joué.
//
// Deux combats. Féroce (au tempo) : la musique n'attend pas, le moment de chaque note compte, le monstre riposte
// aux erreurs et peut gagner. Doux (à mon rythme) : la musique attend, on ne peut pas perdre ; il rapporte tout
// l'or aux 5 à 7 ans, la moitié aux autres.

import { GEANTS, OR_GEANT, etatGeant, frapper, fusionnerGeants, geantsValides, semainesOuvertes } from './geant.js';
import { AIRS_SAISON, SAISONS } from './saison.js';
import { abattre, choisirCibles, fusionnerSemaine, lundi, primeDeCible, regionEnvahie, semaineValide } from './semaine.js';
import { lignes, lignesCompletes, noterGain, reunirLignes, somme } from './gains.js';

/** Du plus doux au plus coriace : le niveau du morceau choisit la rangée. */
export const MONSTRES = [
  [['🦇', 'Chauve-souris', 'chauve-souris'], ['🕷️', 'Araignée', 'araignee'], ['🐀', 'Rat des caves', 'rat'], ['🍄', 'Champignon grognon', 'champignon'], ['🐌', 'Limace géante', 'limace'], ['🦂', 'Scorpion', 'scorpion']],
  [['👺', 'Gobelin', 'gobelin'], ['💀', 'Squelette', 'squelette'], ['🐺', 'Loup gris', 'loup'], ['👻', 'Fantôme', 'fantome'], ['🧟', 'Zombi', 'zombi'], ['🐊', 'Croco des marais', 'croco']],
  [['👹', 'Ogre', 'ogre'], ['🐉', 'Dragon', 'dragon'], ['🧌', 'Troll', 'troll'], ['🦑', 'Kraken', 'kraken'], ['🧛', 'Vampire', 'vampire'], ['🦖', 'Tyran', 'tyran']],
];
/** Les rangs : or gagné en tout, nom, dessin, régions à avoir libérées. Au-dessus de Légende, l'or ne suffit plus : il faut avancer sur la carte. */
export const RANGS = [
  [0, 'Apprenti', '🗡️', 0], [100, 'Aventurier', '🛡️', 0], [300, 'Chevalier', '⚔️', 0], [700, 'Légende', '👑', 0],
  [1500, 'Champion', '🏅', 1], [3000, 'Paladin', '⚜️', 3], [6000, 'Gardien du royaume', '🔱', 5], [10000, 'Mythe', '🌟', 6],
];
/** Or par étoile selon la difficulté du morceau : facile, moyen, avancé. Le combat doux en donne la moitié. */
export const OR_ETOILE = [4, 12, 30];
/** Rejouer un autre jour un morceau déjà réussi, sans faire mieux : chaque fois la moitié de la fois d'avant, puis plus rien. */
export const OR_REJOUER = [2, 5, 12];
/** Une étoile vaut selon la vitesse du combat : la moitié du tempo, la moitié de l'or. On touche le reste en le refaisant plus vite. */
export const VITESSE_MAX = 1.2;
/** En chantant, un niveau plus exigeant multiplie l'or : facile, moyen, difficile (voir EXIGENCES dans chant.js). */
export const OR_NIVEAU = [1, 1.25, 1.5];
/** Une seule main, ou une version simplifiée. */
export const PART_SIMPLE = 0.7;
/** Tant de bonnes notes de suite : un coup spécial, qui frappe deux fois plus fort. */
export const SERIE_SPECIALE = 8;
/** Écart, en millisecondes, sous lequel une note est parfaite. */
export const PARFAIT_MS = 80;
// Le coup critique est rare : il faut d'abord enchaîner des notes parfaites, puis en placer une au plus juste.
export const CRITIQUE_MS = 30;
export const CHARGE_CRITIQUE = 4;
const COUP_BIEN = 0.7;
/** Une note plus courte que cela est jugée sur son attaque seulement. */
export const TENUE_MIN_MS = 350;
/** La note est bien tenue si on la relâche entre ces parts de sa durée, avec un quart de seconde de grâce à la fin. */
const TENUE = { de: 0.6, a: 1.4, graceMs: 250 };

/**
 * Les éléments. Les couleurs de notes de la boutique en sont : avec celui que le monstre craint, chaque bonne note
 * d'un vrai combat frappe plus fort (FAIBLESSE).
 */
export const ELEMENTS = { feu: ['🔥', 'le feu'], glace: ['❄️', 'la glace'], magie: ['✨', 'la magie'] };
export const FAIBLESSE = 0.3;
/**
 * Ce que chaque monstre cache : l'élément qu'il craint, et le trésor rare qu'il laisse la première fois qu'on le bat
 * avec trois étoiles en vrai combat. Un monstre absent d'ici craint un élément choisi d'après son nom.
 */
const SECRETS = {
  '🦇': ['feu', 'Aile de nuit'], '🕷️': ['feu', 'Fil d’argent'], '🐀': ['glace', 'Fromage doré'], '🍄': ['feu', 'Spore lumineuse'], '🐌': ['glace', 'Perle de limace'], '🦂': ['glace', 'Dard de cristal'],
  '👺': ['magie', 'Bourse du gobelin'], '💀': ['magie', 'Crâne de jade'], '🐺': ['feu', 'Croc d’argent'], '👻': ['magie', 'Lanterne hantée'], '🧟': ['feu', 'Montre arrêtée'], '🐊': ['glace', 'Écaille d’émeraude'],
  '👹': ['magie', 'Massue géante'], '🐉': ['glace', 'Œuf de dragon'], '🧌': ['feu', 'Pierre du vieux pont'], '🦑': ['glace', 'Perle noire'], '🧛': ['feu', 'Cape écarlate'], '🦖': ['magie', 'Dent fossile'],
};
/** Or d'un trésor rare, selon la rangée du monstre ; le rang du héros le multiplie comme le reste. */
export const OR_TRESOR = [5, 35, 80];

/**
 * La carte : une région par groupe de morceaux, de la plus douce à la plus rude. Quand la moitié de ses monstres
 * sont battus, son boss se montre ; le battre en vrai combat libère la région et rapporte OR_BOSS, une seule fois.
 * boss : dessin, nom, élément qu'il craint, trésor rare.
 */
export const REGIONS = [
  { cle: 'comptines', dessin: '🌼', image: 'images/regions/region-prairie.webp', nom: 'Prairie des Comptines', boss: ['🐸', 'Roi Crapaud', 'feu', 'Couronne de nénuphar', 'roi-crapaud'] },
  { cle: 'ici', dessin: '🌲', image: 'images/regions/region-foret.webp', nom: 'Forêt Boréale', boss: ['🫎', 'Orignal géant', 'feu', 'Bois d’orignal doré', 'orignal'] },
  { cle: 'ancienne', dessin: '🏛️', image: 'images/regions/region-ruines.webp', nom: 'Ruines Anciennes', boss: ['🗿', 'Colosse de pierre', 'magie', 'Cœur de pierre', 'colosse'] },
  { cle: 'noel', dessin: '🏔️', image: 'images/regions/region-monts.webp', nom: 'Monts Enneigés', boss: ['⛄', 'Géant de givre', 'feu', 'Flocon éternel', 'geant-givre'] },
  { cle: 'ailleurs', dessin: '🏝️', image: 'images/regions/region-iles.webp', nom: 'Îles Lointaines', boss: ['🦈', 'Requin des brumes', 'glace', 'Dent d’écume', 'requin'] },
  { cle: 'classiques', dessin: '🏰', image: 'images/regions/region-chateau.webp', nom: 'Château des Maîtres', boss: ['🎭', 'Maestro masqué', 'magie', 'Baguette du maestro', 'maestro'] },
];
export const OR_BOSS = 100;
/** Le boss frappe plus fort que les monstres du niveau le plus dur. */
export const RAGE_BOSS = 1.5;
/** La chasse du jour : trois monstres battus le même jour. */
export const CHASSE = 3;
export const OR_CHASSE = 15;
/** Les quêtes : genre (t trésors rares, m monstres battus, r régions libérées), combien, or. Payées une fois, dès que c'est atteint. */
export const QUETES = [['m', 10, 20], ['m', 25, 50], ['m', 50, 120], ['t', 3, 30], ['t', 6, 60], ['t', 10, 100], ['t', 18, 250], ['r', 1, 50], ['r', 3, 150], ['r', 6, 400]];
const NOMS_QUETES = { m: (n) => `${n} monstres battus`, t: (n) => `${n} trésors rares`, r: (n) => (n > 1 ? `${n} régions libérées` : 'Une région libérée') };

/**
 * La boutique. genre : une seule chose portée par genre. bonus : ajouté aux chiffres de dégâts d'une arme.
 * teintes : couleurs des notes qui tombent, main droite et main gauche.
 */
export const GENRES = [['arme', 'Armes'], ['armure', 'Armures'], ['compagnon', 'Compagnons'], ['notes', 'Couleurs des notes'], ['souvenir', 'Souvenirs de saison']];
/**
 * Chaque objet a un pouvoir, qui change le combat féroce, et un texte (effet) qui le dit dans la boutique.
 * Les pouvoirs possibles :
 *   force        force ajoutée à chaque bonne note
 *   charge       notes parfaites en moins pour charger le coup critique (-1 : 3 au lieu de 4)
 *   special      le coup spécial revient toutes les tant de bonnes notes (au lieu de 8)
 *   critique     force ajoutée à chaque coup critique
 *   tenue        part ajoutée aux notes longues bien tenues (0.5 : moitié plus)
 *   specialFort  force ajoutée à chaque coup spécial
 *   serie        force ajoutée à chaque note dès 8 bonnes notes de suite
 *   pardons      coups du monstre que le compagnon arrête au début du combat
 *   recul        part des coups du monstre qui passe (0.8 : un cinquième de moins)
 *   chances      fois où le héros est relevé quand il allait perdre
 *   or           pièces en plus par nouvelle étoile d'un vrai combat
 *   faiblesse    force ajoutée à chaque bonne note quand les notes ont l'élément que le monstre craint (mis par le jeu)
 * Les pouvoirs changent qui gagne contre le monstre, jamais les étoiles ni le pointage d'un duel.
 * eclat : l'effet qu'on voit au coup spécial (voir eclats.js). Un texte qui promet un effet doit en avoir un.
 * image : nom d'un fichier de images/objets (sans .webp), montré à la place du dessin.
 * apres : l'objet qu'il faut déjà avoir pour acheter celui-ci. rang : le rang qu'il faut avoir atteint (0 Apprenti … 3 Légende … 7 Mythe).
 */
export const BOUTIQUE = [
  // Armes : chacune frappe plus fort que la précédente. Après la hache, deux voies : la force ou la finesse.
  { id: 'dague', genre: 'arme', dessin: '🗡️', image: 'dague', nom: 'Dague', prix: 30, bonus: 1, pouvoir: { force: 0.05, charge: -1 }, effet: 'Frappe un peu plus fort. Coup critique chargé en 3 notes parfaites au lieu de 4' },
  { id: 'hache', genre: 'arme', dessin: '🪓', image: 'hache', nom: 'Hache', prix: 80, bonus: 3, apres: 'dague', pouvoir: { force: 0.1, tenue: 0.5 }, effet: 'Frappe plus fort. Les notes longues bien tenues frappent moitié plus' },
  { id: 'lames', genre: 'arme', dessin: '⚔️', image: 'lames', nom: 'Lames jumelles', prix: 200, bonus: 6, apres: 'hache', pouvoir: { force: 0.2, charge: -2 }, effet: 'Voie de la force. Frappe fort, coup critique chargé en 2 notes parfaites' },
  { id: 'trident', genre: 'arme', dessin: '🔱', image: 'trident', nom: 'Trident', prix: 350, bonus: 9, apres: 'lames', pouvoir: { force: 0.3, charge: -2, critique: 1 }, effet: 'Frappe très fort. Les coups critiques sont dévastateurs' },
  { id: 'marteau', genre: 'arme', dessin: '🔨', image: 'marteau', nom: 'Marteau du tonnerre', prix: 800, bonus: 15, apres: 'trident', rang: 2, pouvoir: { force: 0.45, charge: -2, critique: 1, specialFort: 2 }, eclat: 'foudre', effet: 'Frappe très, très fort. Au coup spécial et au coup critique, la foudre tombe sur le monstre et le tonnerre gronde' },
  { id: 'arc', genre: 'arme', dessin: '🏹', image: 'arc', nom: 'Arc', prix: 120, bonus: 4, apres: 'hache', pouvoir: { force: 0.12, special: 6 }, effet: 'Voie de la finesse. Coup spécial toutes les 6 bonnes notes au lieu de 8' },
  { id: 'baguette', genre: 'arme', dessin: '🪄', image: 'baguette', nom: 'Baguette magique', prix: 500, bonus: 12, apres: 'arc', pouvoir: { force: 0.2, special: 5, charge: -2 }, eclat: 'magie', effet: 'Coup spécial toutes les 5 notes, qui lance un sortilège. Coup critique chargé en 2 notes' },
  { id: 'luth', genre: 'arme', dessin: '🪕', image: 'luth', nom: 'Luth enchanté', prix: 800, bonus: 14, apres: 'baguette', rang: 2, pouvoir: { force: 0.25, special: 4, charge: -3, critique: 1 }, eclat: 'accords', effet: 'L’arme des grands musiciens. Coup spécial toutes les 4 notes, qui lance un accord enchanté. Critique presque toujours prêt' },
  { id: 'etoile', genre: 'arme', dessin: '🌠', image: 'etoile', nom: 'Lame d’étoile filante', prix: 1600, bonus: 20, apres: 'marteau', rang: 4, pouvoir: { force: 0.55, charge: -3, critique: 1.5, specialFort: 2, tenue: 0.5 }, eclat: 'etoile', effet: 'Forgée pour les Champions. Une étoile filante s’abat au coup spécial, critique presque toujours prêt, et les notes longues frappent moitié plus' },
  { id: 'violon', genre: 'arme', dessin: '🎻', image: 'violon', nom: 'Violon des tempêtes', prix: 3000, bonus: 24, apres: 'luth', rang: 5, pouvoir: { force: 0.4, special: 3, charge: -3, critique: 1.5, specialFort: 1 }, eclat: 'tempete', effet: 'L’instrument des Paladins. Coup spécial toutes les 3 notes, qui lève une tempête' },
  // Armures : les coups du monstre font de moins en moins mal.
  { id: 'bouclier', genre: 'armure', dessin: '🛡️', image: 'bouclier', nom: 'Bouclier', prix: 40, pouvoir: { recul: 0.92 }, effet: 'Les coups du monstre font un peu moins mal' },
  { id: 'casque', genre: 'armure', dessin: '🪖', image: 'casque', nom: 'Casque', prix: 90, apres: 'bouclier', pouvoir: { recul: 0.85 }, effet: 'Les coups du monstre font moins mal' },
  { id: 'chapeau', genre: 'armure', dessin: '🎩', image: 'chapeau', nom: 'Chapeau de barde', prix: 150, apres: 'casque', pouvoir: { recul: 0.85, or: 1 }, effet: 'Voie du barde. Protège comme le casque, et 1 pièce de plus par nouvelle étoile' },
  { id: 'tunique', genre: 'armure', dessin: '🥋', image: 'tunique', nom: 'Tunique de maître', prix: 300, apres: 'casque', pouvoir: { recul: 0.75 }, effet: 'Voie du guerrier. Les coups du monstre font bien moins mal' },
  { id: 'couronne', genre: 'armure', dessin: '👑', image: 'couronne', nom: 'Couronne', prix: 600, apres: 'tunique', rang: 2, pouvoir: { recul: 0.65, or: 2 }, effet: 'Les coups du monstre font un tiers moins mal, et 2 pièces de plus par nouvelle étoile' },
  { id: 'cape', genre: 'armure', dessin: '🧥', image: 'cape', nom: 'Manteau du grand barde', prix: 1500, apres: 'chapeau', rang: 4, pouvoir: { recul: 0.75, or: 3 }, effet: 'Protège comme la tunique, et 3 pièces de plus par nouvelle étoile' },
  { id: 'aurore', genre: 'armure', dessin: '🌅', image: 'aurore', nom: 'Armure d’aurore', prix: 3500, apres: 'couronne', rang: 6, pouvoir: { recul: 0.55, or: 2 }, effet: 'Portée par les Gardiens. Les coups du monstre font presque deux fois moins mal' },
  // Compagnons : ils se jettent devant les coups du monstre. Plus ils sont chers, plus ils en arrêtent.
  { id: 'souris', genre: 'compagnon', dessin: '🐭', image: 'souris', nom: 'Souris', prix: 50, pouvoir: { pardons: 1 }, effet: 'Se jette devant le premier coup du monstre' },
  { id: 'chat', genre: 'compagnon', dessin: '🐱', image: 'chat', nom: 'Chat', prix: 100, apres: 'souris', pouvoir: { pardons: 2 }, effet: 'Arrête les 2 premiers coups du monstre' },
  { id: 'perroquet', genre: 'compagnon', dessin: '🦜', image: 'perroquet', nom: 'Perroquet', prix: 150, apres: 'chat', pouvoir: { pardons: 2, serie: 0.25 }, effet: 'Voie de l’attaque. Arrête 2 coups, et attaque avec toi dès 8 bonnes notes de suite' },
  { id: 'dragonnet', genre: 'compagnon', dessin: '🐲', image: 'dragonnet', nom: 'Dragonnet', prix: 500, apres: 'perroquet', rang: 1, pouvoir: { pardons: 3, serie: 0.5, specialFort: 1 }, eclat: 'flammes', effet: 'Arrête 3 coups, attaque pendant les séries et crache du feu sur le coup spécial' },
  { id: 'louveteau', genre: 'compagnon', dessin: '🐺', image: 'louveteau', nom: 'Louveteau', prix: 250, apres: 'chat', pouvoir: { pardons: 2, chances: 1 }, effet: 'Voie du gardien. Arrête 2 coups, et te relève une fois quand le monstre allait gagner' },
  { id: 'ours', genre: 'compagnon', dessin: '🐻', image: 'ours', nom: 'Ours', prix: 450, apres: 'louveteau', rang: 1, pouvoir: { pardons: 3, chances: 1, recul: 0.9 }, effet: 'Arrête 3 coups, te relève une fois, et amortit tous les autres coups' },
  { id: 'aigle', genre: 'compagnon', dessin: '🦅', image: 'aigle', nom: 'Aigle royal', prix: 1800, apres: 'dragonnet', rang: 4, pouvoir: { pardons: 4, serie: 0.65, specialFort: 1.5 }, effet: 'Arrête 4 coups et fond sur le monstre pendant tes séries' },
  { id: 'licorne', genre: 'compagnon', dessin: '🦄', image: 'licorne', nom: 'Licorne', prix: 4000, apres: 'ours', rang: 6, pouvoir: { pardons: 4, chances: 2, recul: 0.85 }, effet: 'Arrête 4 coups, te relève deux fois, et amortit tous les autres' },
  { id: 'feu', genre: 'notes', dessin: '🔥', nom: 'Feu', prix: 60, teintes: { D: '#ff8a5c', G: '#ffd24a' }, element: 'feu', effet: 'Notes de feu : elles frappent bien plus fort les monstres qui craignent le feu, et des braises montent pendant la pièce' },
  { id: 'glace', genre: 'notes', dessin: '❄️', nom: 'Glace', prix: 60, teintes: { D: '#9fe8ff', G: '#b9a8ff' }, element: 'glace', effet: 'Notes de glace : elles frappent bien plus fort les monstres qui craignent la glace, et il neige pendant la pièce' },
  { id: 'magie', genre: 'notes', dessin: '✨', nom: 'Magie', prix: 60, teintes: { D: '#d3a6ff', G: '#ff9bd2' }, element: 'magie', effet: 'Notes magiques : elles frappent bien plus fort les monstres qui craignent la magie, et des étoiles s’allument pendant la pièce' },
  // Souvenirs : ils ne s'achètent pas, le boss d'un mois les laisse (voir saison.js).
  { id: 'aviron', genre: 'souvenir', dessin: '🛶', image: 'aviron', nom: 'Aviron volant', prix: 0, saison: 'janvier', pouvoir: { or: 1 }, effet: 'Souvenir de la chasse-galerie. Une pièce de plus par nouvelle étoile' },
];
const ARTICLES = new Map(BOUTIQUE.map((o) => [o.id, o]));
export const objet = (id) => ARTICLES.get(id) ?? null;
/** Un objet peut avoir une image, rangée dans images/objets : son champ image en donne le nom, sans .webp. */
export const imageObjet = (o) => (o?.image ? `images/objets/${o.image}.webp` : null);
/** L'image d'un objet d'après son dessin : pendant le combat, on ne connaît que lui. */
const VIGNETTES = new Map(BOUTIQUE.filter((o) => o.image).map((o) => [o.dessin, imageObjet(o)]));
export const imageDuDessin = (dessin) => VIGNETTES.get(dessin) ?? null;
/** Les objets que porte le héros, en images quand il y en a. */
export const vignettes = (dessins = []) => dessins.map((d) => (imageDuDessin(d) ? `<img src="${imageDuDessin(d)}" alt="">` : d)).join('');
/** Le coffre à gagner, fermé puis ouvert. */
export const COFFRES = ['images/objets/coffre-ferme.webp', 'images/objets/coffre-ouvert.webp'];
export const IMAGES_OBJETS = BOUTIQUE.map(imageObjet).filter(Boolean);

/** Toujours le même monstre pour le même morceau. niveau : 1 à 3. */
/**
 * Un monstre peut avoir une image : le troisième mot de sa ligne est le nom d'un fichier de images/monstres (sans .webp),
 * détouré, de 384 pixels au plus. Sans image, ou si elle ne se charge pas, on montre son dessin.
 */
const IMAGES = new Map([...MONSTRES.flat(), ...GEANTS, ...[...REGIONS, ...SAISONS].map(({ boss: [dessin, nom, , , image] }) => [dessin, nom, image])]
  .filter(([, , image]) => image).map(([dessin, , image]) => [dessin, `images/monstres/${image}.webp`]));
export const imageDe = (dessin) => IMAGES.get(dessin) ?? null;
/** L'image d'un monstre, ou son dessin s'il n'en a pas. */
export const portrait = (dessin) => (imageDe(dessin) ? `<img src="${imageDe(dessin)}" alt="">` : dessin);
export const IMAGES_MONSTRES = [...IMAGES.values()];

/** Force des coups du monstre selon le niveau du morceau : c'est là qu'un bon équipement compte. */
export const rageDe = (niveau, ampleur = 1) => ([1, 1, 1.15, 1.3][niveau] ?? 1) * Math.min(1.15, Math.max(0.95, 0.9 + ampleur * 0.1));

/** Durée d'un morceau ou d'une chanson, en secondes, au tempo écrit. */
export function dureeS(m) {
  const fin = m.longueur ?? Math.max(0, ...(m.notes ?? []).map((n) => n.debut + n.duree));
  const tempos = m.tempos?.length ? m.tempos : [{ temps: 0, bpm: m.bpm || 100 }];
  return tempos.reduce((s, { temps, bpm }, i) => s + (Math.max(0, Math.min(fin, tempos[i + 1]?.temps ?? fin) - (i ? temps : 0)) * 60) / bpm, 0);
}
/**
 * L'ampleur d'un morceau : 1 pour une trentaine de secondes et une soixantaine de notes, de 0,5 pour un tout petit air
 * à 2,5 pour une longue pièce. Elle multiplie l'or des étoiles, et un long morceau cache un monstre un peu plus rude.
 * La durée seule oublierait les pièces courtes mais pleines de notes ; les notes seules, les pièces lentes.
 */
export function ampleurDe(m) {
  const notes = m.notes ? m.notes.filter((n) => n.main !== 'A').length : (m.lignes ?? []).flat().length;
  const brute = Math.sqrt((dureeS(m) / 30) * (notes / 60));
  return Number.isFinite(brute) && brute > 0 ? Math.round(Math.min(2.5, Math.max(0.5, brute)) * 100) / 100 : 1;
}

function secretDe(dessin, nom) {
  let h = 0;
  for (const c of nom) h = (h * 31 + c.codePointAt(0)) >>> 0;
  const [faiblesse, tresor] = SECRETS[dessin] ?? [Object.keys(ELEMENTS)[h % 3], `Trésor de ${nom}`];
  return { faiblesse, tresor };
}

/** Tous les monstres, rangée par rangée, pour le bestiaire. */
export const bestiaire = () => MONSTRES.map((rangee, i) => rangee.map(([dessin, nom]) => ({ ...secretDe(dessin, nom), dessin, nom, image: imageDe(dessin), rangee: i })));

/** Le boss d'une région, ou null. Son combat se range sous l'identifiant idBoss(cle). */
export function bossDe(cle) {
  const s = SAISONS.find((x) => x.cle === cle);
  if (s) { const [dessin, nom, faiblesse, tresor] = s.boss; return { dessin, nom, faiblesse, tresor, image: imageDe(dessin), rangee: 2, saison: cle }; }
  const r = REGIONS.find((x) => x.cle === cle);
  if (!r) return null;
  const [dessin, nom, faiblesse, tresor] = r.boss;
  return { dessin, nom, faiblesse, tresor, image: imageDe(dessin), rangee: 2, boss: cle, region: r.nom };
}
export const idBoss = (cle) => `boss-${cle}`;

/** Le tirage oubliait presque ces monstres : ils logent aussi derrière ces morceaux, au piano comme en chantant. */
const LOGIS = { '🦇': ['avignon', 'bois', 'wenceslas', 'clementine'], '🧛': ['clair-lune', 'minuit', 'gymnopedie'] };

export function monstreDe(id, niveau = 1) {
  const rangee = MONSTRES[Math.min(3, Math.max(1, Math.round(niveau) || 1)) - 1];
  const logis = rangee.find(([dessin]) => LOGIS[dessin]?.includes(morceauDe(String(id))));
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.codePointAt(0)) >>> 0;
  const [dessin, nom] = logis ?? rangee[h % rangee.length];
  return { ...secretDe(dessin, nom), dessin, nom, image: imageDe(dessin), rangee: MONSTRES.indexOf(rangee) };
}

const entier = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
/** L'aventure d'un joueur, même s'il ne l'a jamais ouverte. Ce qui est étrange est corrigé. */
/* ---------- Jeu à deux en direct : l'invitation voyage dans le profil, par la synchronisation ---------- */

export const SALON_MS = 5 * 60 * 1000; // une invitation plus vieille ne compte plus
const MODES_DIRECT = ['coop', 'bataille'];

/** `genre` : 'offre' (j'invite) ou 'reponse' (j'accepte). `texte` : ce que src/reseau.js donne à porter. */
function salonValide(s) {
  if (!s || typeof s !== 'object') return null;
  const { avec, genre, texte, id, vitesse, mode, t, pour } = s;
  if (typeof avec !== 'string' || !avec || avec.length > 100 || !['offre', 'reponse'].includes(genre)) return null;
  if (typeof texte !== 'string' || !texte || texte.length > 20000 || !Number.isFinite(t)) return null;
  if (typeof id !== 'string' || !/^[A-Za-z0-9_.-]{1,100}$/.test(id) || !Number.isInteger(vitesse) || vitesse < 30 || vitesse > 150 || !MODES_DIRECT.includes(mode)) return null;
  // pour : l'instant de l'invitation à laquelle cette réponse répond, pour ne pas en confondre deux.
  return { avec, genre, texte, id, vitesse, mode, t, ...(Number.isFinite(pour) ? { pour } : {}) };
}

/** Écrit mon invitation ou ma réponse dans mon profil. */
export function ouvrirSalon(profil, salon, maintenant = Date.now()) {
  const propre = salonValide({ ...salon, t: maintenant });
  if (!propre) return false;
  profil.heros = { ...heros(profil), salon: propre, modif: maintenant };
  return true;
}

export function fermerSalon(profil, maintenant = Date.now()) {
  if (!profil.heros?.salon) return;
  const { salon, ...h } = heros(profil);
  if (!salon) return;
  profil.heros = { ...h, ferme: Math.max(maintenant, salon.t), modif: maintenant };
}

/** Ce qu'un autre joueur m'adresse en ce moment : son invitation ('offre') ou sa réponse à la mienne. */
export function salonPourMoi(profil, autres, genre, maintenant = Date.now()) {
  for (const autre of autres) {
    if (autre.id === profil.id) continue;
    const s = heros(autre).salon;
    if (s && s.avec === profil.id && s.genre === genre && Math.abs(maintenant - s.t) < SALON_MS) return { de: autre, ...s };
  }
  return null;
}

export function heros(profil) {
  const h = profil?.heros;
  const propre = (o) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([, v]) => Number.isFinite(v)));
  const gagne = entier(h?.gagne);
  // Seulement ce que la boutique vend, et ce que l'or gagné a pu payer.
  let depense = 0;
  const objets = [];
  for (const id of new Set(Array.isArray(h?.objets) ? h.objets : [])) {
    const o = ARTICLES.get(id);
    if (!o || depense + o.prix > gagne) continue;
    depense += o.prix;
    objets.push(id);
  }
  const porte = {};
  for (const [genre] of GENRES) { const o = ARTICLES.get(h?.porte?.[genre]); if (o?.genre === genre && objets.includes(o.id)) porte[genre] = o.id; }
  // L'or qui reste se calcule : ce qui a été gagné, moins ce qui a été acheté.
  const traces = Object.fromEntries(Object.entries(h?.traces && typeof h.traces === 'object' ? h.traces : {}).filter(([, t]) => traceValide(t)).slice(0, 200).map(([k, t]) => [k, { s: t.s, v: t.v, ...(t.n && { n: t.n }) }]));
  // Une invitation fermée ne revient pas d'un autre appareil : on retient quand elle l'a été.
  const ferme = entier(h?.ferme);
  const salon = [salonValide(h?.salon)].find((x) => x && x.t > ferme);
  return { actif: h?.actif === true, or: gagne - depense, gagne, battus: propre(h?.battus), pleins: propre(h?.pleins), demis: propre(h?.demis), objets, porte, traces, duels: propre(h?.duels), revers: propre(h?.revers), vus: propre(h?.vus), boss: propre(h?.boss), ...(Object.keys(propre(h?.saisons)).length ? { saisons: propre(h.saisons) } : {}), quetes: propre(h?.quetes), fois: propre(h?.fois), modif: entier(h?.modif), ...(entier(h?.depart) ? { depart: entier(h.depart) } : {}), ...(Object.keys(propre(h?.rubans)).length ? { rubans: propre(h.rubans) } : {}), ...(entier(h?.chasse) ? { chasse: entier(h.chasse) } : {}), ...(ferme ? { ferme } : {}), ...(salon ? { salon } : {}), ...(semaineValide(h?.semaine) ? { semaine: semaineValide(h.semaine) } : {}), ...(Object.keys(geantsValides(h?.geants)).length ? { geants: geantsValides(h.geants) } : {}) };
}

/**
 * Recommencer à zéro : or, objets, rang, carte, bestiaire et missions. Les défis entre joueurs restent, comme tout ce qui est hors de l'aventure.
 * Le nouveau départ est daté : à la synchronisation, il l'emporte sur ce que les autres appareils ont gardé d'avant.
 */
export function recommencer(profil, maintenant = Date.now()) {
  const { duels, revers, traces, salon, ferme, depart = 0 } = heros(profil);
  profil.heros = heros({ heros: { actif: true, duels, revers, traces, salon, ferme, depart: Math.max(maintenant, depart + 1), modif: maintenant } });
}

/** Achète un objet et le met tout de suite. Renvoie false s'il manque de l'or ou s'il est déjà acheté. */
/** Ce qui empêche d'acheter cet objet : { apres: l'objet à avoir d'abord } ou { rang: celui à atteindre }, sinon null. */
export function verrou(h, o) {
  if (o.saison) return { saison: SAISONS.find((s) => s.cle === o.saison) };
  if (o.apres && !h.objets.includes(o.apres)) return { apres: ARTICLES.get(o.apres) };
  if ((o.rang ?? 0) > rangDe(h).numero) return { rang: { nom: RANGS[o.rang][1], dessin: RANGS[o.rang][2] } };
  return null;
}

/** Plus le héros est gradé, plus un monstre battu rapporte, sauf sur les morceaux faciles. */
export const PRIMES = [1, 1.25, 1.5, 2, 2.25, 2.5, 2.75, 3];
const primeDe = (h, rangee) => (rangee ? PRIMES[rangDe(h).numero] ?? 1 : 1);
/** Le rang d'un héros : son or et ses régions libérées. */
export const rangDe = (h) => rang(h.gagne, Object.keys(h.boss ?? {}).length);

export function acheter(profil, id, maintenant = Date.now()) {
  const h = heros(profil);
  const o = ARTICLES.get(id);
  if (!o || h.objets.includes(id) || h.or < o.prix || verrou(h, o)) return false;
  profil.heros = { ...h, or: h.or - o.prix, objets: [...h.objets, id], porte: { ...h.porte, [o.genre]: id }, modif: maintenant };
  return true;
}

/** Met un objet déjà acheté, ou l'enlève s'il est porté. */
export function porter(profil, id, maintenant = Date.now()) {
  const h = heros(profil);
  const o = ARTICLES.get(id);
  if (!o || !h.objets.includes(id)) return false;
  const porte = { ...h.porte };
  if (porte[o.genre] === id) delete porte[o.genre]; else porte[o.genre] = id;
  profil.heros = { ...h, porte, modif: maintenant };
  return true;
}

/** Ce que le héros porte : { dessins: arme, armure et compagnon, bonus de l'arme, teintes des notes ou null }. */
/** Réunit les pouvoirs de ce que porte le héros : la plupart s'ajoutent, le recul se multiplie, le coup spécial garde le plus court. */
export function reunirPouvoirs(liste) {
  const r = {};
  for (const p of liste) {
    for (const [k, v] of Object.entries(p)) {
      if (!Number.isFinite(v)) continue;
      r[k] = k === 'recul' ? (r[k] ?? 1) * v : k === 'special' ? Math.min(r[k] ?? SERIE_SPECIALE, v) : (r[k] ?? 0) + v;
    }
  }
  return r;
}

export function attirail(profil) {
  const { porte } = heros(profil);
  const mis = ['arme', 'armure', 'compagnon', 'souvenir'].map((g) => ARTICLES.get(porte[g])).filter(Boolean);
  return {
    dessins: mis.map((o) => o.dessin), bonus: ARTICLES.get(porte.arme)?.bonus ?? 0, teintes: ARTICLES.get(porte.notes)?.teintes ?? null,
    element: ARTICLES.get(porte.notes)?.element ?? null,
    pouvoirs: reunirPouvoirs(mis.map((o) => o.pouvoir ?? {})),
    // Qui pare et qui relève, pour le dire pendant le combat.
    aides: { pare: mis.find((o) => o.pouvoir?.pardons)?.dessin ?? '🐾', releve: mis.find((o) => o.pouvoir?.chances)?.dessin ?? '🐾', attaque: mis.find((o) => o.pouvoir?.serie)?.dessin ?? null },
    eclats: mis.filter((o) => o.eclat).map((o) => ({ genre: o.eclat, dessin: o.dessin })),
  };
}

/** Rang selon tout l'or gagné et les régions libérées, et ce qui manque pour le suivant. */
export function rang(gagne, regions = 0) {
  const i = RANGS.findLastIndex(([seuil, , , libres]) => gagne >= seuil && regions >= libres);
  const [seuil, nom, dessin] = RANGS[i];
  const suivant = RANGS[i + 1] ?? null;
  return { numero: i, nom, dessin, suivant: suivant && { nom: suivant[1], manque: Math.max(0, suivant[0] - gagne), regions: Math.max(0, suivant[3] - regions), part: Math.min(1, (gagne - seuil) / (suivant[0] - seuil)) } };
}

export function activer(profil, actif, maintenant = Date.now()) {
  profil.heros = { ...heros(profil), actif, modif: maintenant };
}

const jour = (ms) => { const d = new Date(ms); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

/** Les parts de notes justes qui donnent une, deux et trois étoiles, au piano et à la voix. */
export const SEUILS = { piano: [0.4, 0.7, 0.9], voix: [0.25, 0.5, 0.75] };
/** La même échelle que les étoiles, mais continue : 2,5 à mi-chemin entre deux et trois. L'or suit chaque bonne note, sans saut. */
export function etoilesContinues(part, seuils = SEUILS.piano) {
  const i = seuils.findIndex((s) => part < s);
  if (i < 0) return seuils.length;
  const bas = i ? seuils[i - 1] : 0;
  return i + Math.max(0, part - bas) / (seuils[i] - bas);
}

/** L'or des étoiles d'un combat, sans trésor ni mission : ce que le tas montre pendant qu'on joue, et ce qui est versé à la fin. */
function orDesEtoiles(profil, h, id, etoiles, plein, niveau, vitesse, ampleur, exigence, aujourdhui) {
  const valeur = Math.round(etoiles * Math.min(VITESSE_MAX, Math.max(0, vitesse)) * OR_NIVEAU[exigence] * 100) / 100;
  const neuves = Math.max(0, valeur - ((plein ? h.pleins : h.demis)[id] ?? 0));
  const trouvaille = plein ? attirail(profil).pouvoirs.or ?? 0 : 0; // ce que le compagnon déniche en plus
  const or = Math.round(neuves * (OR_ETOILE[niveau] * ampleur * (plein ? 1 : 0.5) + trouvaille) * primeDe(h, niveau));
  // Rejouer un air connu paie un peu, une fois par jour, et de moins en moins.
  const reprise = h.battus[id] === aujourdhui ? 0 : Math.floor(((OR_REJOUER[niveau] * ampleur) / 2 ** (h.fois[id] ?? 0)) * Math.min(1, etoiles));
  return { valeur, or: Math.max(or, reprise), reprise: reprise > or };
}

/** L'or que ce combat rapporterait s'il finissait avec autant d'étoiles (nombre à virgule). Ne change rien. */
export function prevoir(profil, id, etoiles, plein = true, monstre = null, vitesse = 1, ampleur = 1, exigence = 0, maintenant = Date.now()) {
  return orDesEtoiles(profil, heros(profil), id, etoiles, plein, Math.min(2, monstre?.rangee ?? 0), vitesse, ampleur, exigence, jour(maintenant)).or;
}

/**
 * Le monstre est battu : range le butin dans le profil et dit ce qui a été gagné.
 * plein : combat féroce, ou joueur de 5 à 7 ans. Chaque nouvelle étoile rapporte, comptée à part pour les deux
 * combats ; rejouer sans faire mieux rapporte de moins en moins, une fois par jour et par morceau.
 * vitesse : part du tempo du morceau. ampleur : sa longueur (voir ampleurDe). exigence : rang du niveau de chant dans OR_NIVEAU. Le carnet garde les étoiles multipliées par la vitesse et l'exigence.
 */
export function butin(profil, id, etoiles, plein = true, maintenant = Date.now(), monstre = null, vitesse = 1, ampleur = 1, exigence = 0) {
  const h = heros(profil);
  if (!h.actif || etoiles < 1) return { or: 0, monte: null, tresor: null, libere: null, missions: [] };
  const carnet = plein ? h.pleins : h.demis;
  const niveau = Math.min(2, monstre?.rangee ?? 0);
  const aujourdhui = jour(maintenant);
  const prime = primeDe(h, niveau);
  const paie = orDesEtoiles(profil, h, id, etoiles, plein, niveau, vitesse, ampleur, exigence, aujourdhui);
  let { or } = paie;
  if (paie.reprise) h.fois[id] = (h.fois[id] ?? 0) + 1;
  // Le bestiaire : 1, ce monstre a été battu ; 2, il a laissé son trésor rare (trois étoiles en vrai combat, une seule fois).
  let tresor = null;
  if (monstre) {
    if (plein && etoiles >= 3 && (h.vus[monstre.dessin] ?? 0) < 2) {
      tresor = { nom: monstre.tresor, or: Math.round(OR_TRESOR[niveau] * prime) };
      or += tresor.or;
      h.vus[monstre.dessin] = 2;
    } else h.vus[monstre.dessin] = Math.max(h.vus[monstre.dessin] ?? 0, 1);
  }
  const ancien = rangDe(h);
  carnet[id] = Math.max(carnet[id] ?? 0, paie.valeur);
  h.battus[id] = aujourdhui;
  // Un boss battu en vrai combat libère sa région, une seule fois.
  let libere = null;
  if (monstre?.boss && plein && !h.boss[monstre.boss]) {
    libere = { nom: monstre.region, or: Math.round(OR_BOSS * prime) };
    or += libere.or;
    h.boss[monstre.boss] = 1;
  }
  // La chasse du jour et les quêtes atteintes sont payées tout de suite.
  const missions = [];
  if (h.chasse !== aujourdhui && Object.values(h.battus).filter((j) => j === aujourdhui).length >= CHASSE) {
    h.chasse = aujourdhui;
    missions.push({ nom: 'Chasse du jour', or: OR_CHASSE });
  }
  // Le boss du mois laisse son souvenir, mis tout de suite. S'il revient l'an prochain, il ne le redonne pas.
  if (monstre?.saison && plein && !h.saisons?.[monstre.saison]) {
    const o = ARTICLES.get(SAISONS.find((s) => s.cle === monstre.saison).souvenir);
    h.saisons = { ...h.saisons, [monstre.saison]: 1 };
    h.objets = [...h.objets, o.id];
    h.porte = { ...h.porte, [o.genre]: o.id };
    missions.push({ nom: `Souvenir gagné : ${o.dessin} ${o.nom} !`, or: Math.round(OR_BOSS * prime) });
  }
  // Une cible de la semaine paie une fois, même sur un air connu. Le combat doux en donne la moitié, comme pour les étoiles.
  if (h.semaine) missions.push(...abattre(h.semaine, lundi(maintenant), morceauDe(id), niveau, plein ? 1 : 0.5));
  const compte = compterQuetes(h);
  for (const [genre, combien, prix] of QUETES) {
    if (h.quetes[genre + combien] || compte[genre] < combien) continue;
    h.quetes[genre + combien] = 1;
    missions.push({ nom: NOMS_QUETES[genre](combien), or: prix });
  }
  for (const m of missions) or += m.or;
  h.or += or;
  h.gagne += or;
  h.modif = maintenant;
  profil.heros = h;
  const nouveau = rangDe(h);
  return { or, combat: paie.or, monte: nouveau.numero > ancien.numero ? nouveau : null, tresor, libere, missions };
}

/* ---------- La semaine du royaume (voir semaine.js) ---------- */

/** La région envahie cette semaine. */
export const envahie = (maintenant = Date.now()) => regionEnvahie(lundi(maintenant), REGIONS.map((r) => r.cle));

/** Tire les cibles de la semaine si ce n'est pas fait. airs : ceux que ce joueur peut jouer ou chanter. Renvoie true si le profil a changé. */
export function preparerSemaine(profil, airs, maintenant = Date.now()) {
  const h = heros(profil);
  const s = lundi(maintenant);
  // Une horloge en retard ne fait pas revenir une vieille semaine.
  if (!h.actif || !airs.length || (h.semaine?.s ?? 0) >= s) return false;
  const connu = (id) => [id, cleChant(id)].some((c) => h.pleins[c] || h.demis[c]);
  const cibles = choisirCibles(airs, connu, { graine: `${s}|${profil.id}`, region: envahie(maintenant), petit: !!profil.petit });
  profil.heros = { ...h, semaine: { s, cibles, faites: [] } };
  return true;
}

/** Les cibles de cette semaine, dans l'ordre : [{ id, faite }], et si le coffre est ouvert. null s'il n'y en a pas. */
export function cibles(profil, maintenant = Date.now()) {
  const { semaine } = heros(profil);
  if (semaine?.s !== lundi(maintenant)) return null;
  return { liste: semaine.cibles.map((id) => ({ id, faite: semaine.faites.includes(id) })), coffre: !!semaine.coffre };
}

/* ---------- Le géant de la famille (voir geant.js) ---------- */

/** profils : toute la famille ; celui du joueur y est remplacé par sa version à jour. */
const famille = (profil, profils) => [profil, ...profils.filter((p) => p.id !== profil.id)].map((p) => ({ id: p.id, ...heros(p) }));
/** Le géant de la semaine : { dessin, nom, vie, coups, parts: [{ id, part }], tombe }. */
export function geant(profil, profils, maintenant = Date.now(), s = lundi(maintenant)) {
  const tous = famille(profil, profils);
  return etatGeant(tous, s, tous.filter((h) => h.actif).length);
}

/** Un combat gagné blesse aussi le géant. Renvoie ce qu'il a perdu, en étoiles ; 0 s'il est déjà tombé. */
export function frapperGeant(profil, profils, cle, etoiles, maintenant = Date.now()) {
  const h = heros(profil);
  const g = geant(profil, profils, maintenant);
  // Même tombé, on note la participation : qui joue dans la semaine a droit au coffre.
  if (!h.actif) return 0;
  const { geants, coup } = frapper(h.geants, g.s, g.vie, cle, etoiles);
  if (!coup) return 0;
  profil.heros = { ...h, geants, modif: maintenant };
  return g.tombe ? 0 : coup;
}

/** Ouvre les coffres des géants tombés auxquels ce joueur a participé, cette semaine et la précédente. Renvoie [{ dessin, nom, or, monte }]. */
export function ouvrirCoffres(profil, profils, maintenant = Date.now()) {
  return semainesOuvertes(maintenant).flatMap((s) => {
    const h = heros(profil);
    const mien = h.geants?.[s];
    if (!h.actif || !mien || mien.coffre || !Object.keys(mien.e).length) return [];
    const g = geant(profil, profils, maintenant, s);
    if (!g.tombe) return [];
    h.geants[s] = { ...mien, coffre: 1 };
    const paye = encaisser(profil, h, OR_GEANT, maintenant);
    // Deux appareils du même joueur peuvent l'ouvrir chacun de leur côté : la même ligne, donc payé une seule fois.
    if (lignes(profil)) noterGain(profil, `geant${s}`, OR_GEANT);
    return [{ dessin: g.dessin, nom: g.nom, ...paye }];
  });
}

/** Ce que la cible paierait en plus à la fin de ce combat. */
export const primeCible = (profil, id, plein, monstre, maintenant = Date.now()) => Math.round(primeDeCible(heros(profil).semaine, lundi(maintenant), morceauDe(id), Math.min(2, monstre?.rangee ?? 0)) * (plein ? 1 : 0.5));

/** Ce qu'un vrai combat peut encore rapporter sur ce morceau, trois étoiles à pleine vitesse, au niveau le plus exigeant si on chante, et trésor compris. Pour l'écran des morceaux. */
export function gainPossible(profil, id, niveau = 1, ampleur = 1) {
  const h = heros(profil);
  const monstre = monstreDe(id, niveau);
  const reste = Math.max(0, 3 * (profil.petit ? 1 : VITESSE_MAX * (estChante(id) ? OR_NIVEAU.at(-1) : 1)) - (h.pleins[id] ?? 0));
  const prime = primeDe(h, monstre.rangee);
  return Math.round(reste * (OR_ETOILE[monstre.rangee] * ampleur + (attirail(profil).pouvoirs.or ?? 0)) * prime) + ((h.vus[monstre.dessin] ?? 0) < 2 ? Math.round(OR_TRESOR[monstre.rangee] * prime) : 0);
}

/* ---------- L'or du beau toucher (voir toucher.js) ---------- */

export const OR_ENDORMI = 5; // par nouvelle étoile
export const LIENS_PAR_PIECE = 4;
export const OR_RUBAN_MAX = 10; // par morceau

function encaisser(profil, h, or, maintenant) {
  const ancien = rangDe(h);
  profil.heros = { ...h, or: h.or + or, gagne: h.gagne + or, modif: maintenant };
  const nouveau = rangDe(profil.heros);
  return { or, monte: nouveau.numero > ancien.numero ? nouveau : null };
}

/** Le monstre a dormi : avant et apres sont les étoiles de cet air avant et après la partie. Après un nouveau départ, seules comptent celles déjà payées depuis. */
export function orEndormi(profil, cle, avant, apres, maintenant = Date.now()) {
  const h = heros(profil);
  if (h.depart) avant = h.fois[cle] ?? 0;
  if (h.actif && apres > avant) h.fois[cle] = apres;
  const or = Math.max(0, apres - avant) * OR_ENDORMI;
  return h.actif && or ? encaisser(profil, h, or, maintenant) : { or: 0, monte: null };
}

/** Plus le ruban est long, plus il paie ; seul un nouveau record sur ce morceau rapporte. */
export function orRuban(profil, id, liens, maintenant = Date.now()) {
  const h = heros(profil);
  const ancien = h.rubans?.[id] ?? 0;
  if (!h.actif || liens <= ancien) return { or: 0, monte: null };
  const pieces = (n) => Math.min(OR_RUBAN_MAX, Math.floor(n / LIENS_PAR_PIECE));
  h.rubans = { ...h.rubans, [id]: liens };
  return encaisser(profil, h, pieces(liens) - pieces(ancien), maintenant);
}

const compterQuetes = (h) => ({
  m: new Set([...Object.keys(h.pleins), ...Object.keys(h.demis)]).size,
  t: Object.values(h.vus).filter((v) => v === 2).length,
  r: Object.keys(h.boss).length,
});

/** Où en sont les missions : la chasse du jour, puis la prochaine quête de chaque genre (ou la dernière, faite). */
export function missions(profil, maintenant = Date.now()) {
  const h = heros(profil);
  const aujourdhui = jour(maintenant);
  const compte = compterQuetes(h);
  const chasse = Object.values(h.battus).filter((j) => j === aujourdhui).length;
  const liste = [{ nom: `Chasse du jour : bats ${CHASSE} monstres aujourd’hui`, or: OR_CHASSE, fait: Math.min(CHASSE, chasse), sur: CHASSE, reussie: h.chasse === aujourdhui }];
  for (const genre of ['m', 't', 'r']) {
    const paliers = QUETES.filter(([g]) => g === genre);
    const [, combien, prix] = paliers.find(([, n]) => !h.quetes[genre + n]) ?? paliers.at(-1);
    liste.push({ nom: NOMS_QUETES[genre](combien), or: prix, fait: Math.min(combien, compte[genre]), sur: combien, reussie: !!h.quetes[genre + combien] });
  }
  return liste;
}

/**
 * Une région sur la carte. ids : ses morceaux, battus au piano ou à la voix. Renvoie { battus, total, seuil, ouvert (le boss se montre), libere }.
 * deBase : combien comptent pour faire sortir le boss, à moitié battus. Un morceau ajouté plus tard ne referme pas un repaire déjà ouvert.
 */
export function etatRegion(profil, cle, ids, deBase = ids.length) {
  const h = heros(profil);
  const battus = ids.filter((id) => [id, cleChant(id)].some((c) => h.pleins[c] || h.demis[c])).length;
  const seuil = Math.min(ids.length, Math.max(2, Math.ceil(deBase / 2)));
  return { battus, total: ids.length, seuil, ouvert: battus >= seuil, libere: !!h.boss[cle] };
}

/** Où en est la saison pour ce joueur : { airs: [{ id, battu }], manque (avant que le boss arrive), vaincu }. Une victoire d'une autre année compte. */
export function etatSaison(profil, saison) {
  const h = heros(profil);
  const airs = saison.airs.map((id) => ({ id, battu: [id, cleChant(id)].some((c) => h.pleins[c] || h.demis[c]) }));
  return { airs, manque: Math.max(0, AIRS_SAISON - airs.filter((a) => a.battu).length), vaincu: !!h.saisons?.[saison.cle] };
}

/** Deux appareils : l'or gagné s'additionne (voir gains.js), les étoiles et les achats ne se perdent pas ; pour le reste, le plus récent gagne. Rien si personne n'a commencé. */
export function fusionnerHeros(a, b) {
  if (!a?.heros && !b?.heros) return {};
  let [x, y] = [heros(a), heros(b)];
  // Un des deux a recommencé depuis : de l'autre, il ne reste que les défis.
  const departs = [x.depart ?? 0, y.depart ?? 0];
  const depart = Math.max(...departs);
  const rattraper = (h) => ((h.depart ?? 0) === depart ? h : heros({ heros: { actif: h.actif, modif: h.modif, duels: h.duels, revers: h.revers, traces: h.traces, salon: h.salon, ferme: h.ferme } }));
  [x, y] = [rattraper(x), rattraper(y)];
  const [recent, ancien] = x.modif > y.modif || (x.modif === y.modif && x.gagne >= y.gagne) ? [x, y] : [y, x];
  const plusGrand = (c) => { const r = { ...x[c] }; for (const [k, v] of Object.entries(y[c] ?? {})) r[k] = Math.max(r[k] ?? 0, v); return r; };
  const objets = [...new Set([...x.objets, ...y.objets])].sort();
  const lignesDe = (p, h, d) => (d === depart ? lignesCompletes({ gains: p?.gains, heros: h }) : {});
  let par = reunirLignes(lignesDe(a, x, departs[0]), lignesDe(b, y, departs[1]));
  // La même bourse dépensée deux fois : on garde les achats et on offre la différence, plutôt que de reprendre un objet.
  const manque = objets.reduce((t, id) => t + ARTICLES.get(id).prix, 0) - somme(par);
  if (manque > 0) par = { ...par, cadeau: (par.cadeau ?? 0) + manque };
  const semaine = fusionnerSemaine(x.semaine, y.semaine);
  const geants = fusionnerGeants(x.geants, y.geants);
  return { heros: heros({ heros: {
    depart, actif: recent.actif, gagne: somme(par), battus: plusGrand('battus'), pleins: plusGrand('pleins'), demis: plusGrand('demis'),
    objets, porte: { ...ancien.porte, ...recent.porte }, modif: recent.modif, duels: plusGrand('duels'), revers: plusGrand('revers'), vus: plusGrand('vus'), boss: plusGrand('boss'), saisons: plusGrand('saisons'), quetes: plusGrand('quetes'), rubans: plusGrand('rubans'), fois: plusGrand('fois'), chasse: Math.max(x.chasse ?? 0, y.chasse ?? 0),
    ...(semaine ? { semaine } : {}), ...(Object.keys(geants).length ? { geants } : {}),
    salon: (x.salon?.t ?? 0) >= (y.salon?.t ?? 0) ? x.salon : y.salon, ferme: Math.max(x.ferme ?? 0, y.ferme ?? 0),
    traces: Object.fromEntries([...new Set([...Object.keys(x.traces), ...Object.keys(y.traces)])].sort().map((k) => [k, meilleureTrace(x.traces[k], y.traces[k])])),
  } }), ...(Object.keys(par).length ? { gains: { depart, par } } : a?.gains || b?.gains ? { gains: undefined } : {}) };
}

/* ---------- Défis en différé : le fantôme d'un combat ---------- */

export const OR_DUEL = 15;
const QUART = 4; // une trace note les forces au quart près
const TRACE = /^[0-9a-z]{1,3000}$/;
export const ecrireTrace = (forces) => forces.map((f) => Math.min(35, Math.round(f * QUART)).toString(36)).join('');
/** Force de chaque note d'une trace. */
export const lireTrace = (s) => [...s].map((c) => parseInt(c, 36) / QUART);
/** Dégâts d'une trace, comme on les montre : dix par coup parfait. */
export const scoreTrace = (s) => Math.round(lireTrace(s).reduce((a, f) => a + f, 0) * 10);
/** Ce qu'un combat a donné après cette part (0 à 1) de ses notes. */
export function partGagnee(forces, part) {
  const x = Math.min(1, Math.max(0, part)) * forces.length;
  return forces.reduce((somme, f, i) => somme + f * Math.min(1, Math.max(0, x - i)), 0);
}
/** Le même combat, même total, étalé sur un autre nombre de notes : une voix chante moins de notes que deux mains n'en jouent. */
export const etaler = (forces, n) => Array.from({ length: n }, (_, i) => partGagnee(forces, (i + 1) / n) - partGagnee(forces, i / n));

/* Les combats chantés se rangent à part de ceux joués au piano, avec la même forme. */
export const cleChant = (id) => `chant-${id}`;
export const estChante = (cle) => cle.startsWith('chant-');
export const morceauDe = (cle) => cle.replace(/^chant-/, '');

const cleDuel = (adversaire, id) => `${adversaire}|${id}`;

const traceValide = (t) => !!t && typeof t.s === 'string' && TRACE.test(t.s) && Number.isFinite(t.v) && t.v >= 30 && t.v <= 150 && (t.n === undefined || t.n in OR_NIVEAU);
const valeurTrace = (t) => scoreTrace(t.s) * OR_NIVEAU[t.n ?? 0];
const meilleureTrace = (a, b) => (!a ? b : !b ? a : valeurTrace(a) !== valeurTrace(b) ? (valeurTrace(a) > valeurTrace(b) ? a : b) : a.s >= b.s ? a : b);

/** Garde la trace d'un combat féroce si elle bat la précédente. vitesse : en pourcentage. niveau : celui du chant, gardé s'il n'est pas facile. */
export function garderTrace(profil, id, trace, vitesse, maintenant = Date.now(), niveau = 0) {
  const h = heros(profil);
  const neuve = { s: trace, v: Math.round(vitesse), ...(niveau && { n: niveau }) };
  if (!h.actif || !traceValide(neuve) || meilleureTrace(h.traces[id], neuve) !== neuve) return false;
  profil.heros = { ...h, traces: { ...h.traces, [id]: neuve }, modif: maintenant };
  return true;
}

/**
 * Combats des autres joueurs qu'on peut affronter : [{ de, id, trace, score, mien, battu }], les plus récents joueurs d'abord.
 * mien : mon meilleur score sur ce morceau ; battu : j'ai déjà gagné ce duel.
 */
export function defis(profil, autres) {
  const moi = heros(profil);
  return autres.flatMap((de) => Object.entries(heros(de).traces).map(([id, trace]) => ({
    de, id, trace, score: scoreTrace(trace.s), mien: moi.traces[id] ? scoreTrace(moi.traces[id].s) : 0, battu: cleDuel(de.id, id) in moi.duels,
  }))).sort((a, b) => Number(a.battu) - Number(b.battu) || a.score - b.score);
}

/** Fin d'un duel contre un fantôme : le premier duel gagné contre ce joueur sur ce morceau rapporte de l'or. */
export function duel(profil, adversaire, id, monScore, sonScore, maintenant = Date.now()) {
  const h = heros(profil);
  const cle = cleDuel(adversaire, id);
  if (!h.actif) return { gagne: false, or: 0 };
  if (monScore <= sonScore) {
    // Le revers est gardé : celui qui a lancé le défi voit qu'il a été relevé.
    profil.heros = { ...h, revers: { ...h.revers, [cle]: Math.max(h.revers[cle] ?? 0, monScore) }, modif: maintenant };
    return { gagne: false, or: 0 };
  }
  const or = cle in h.duels ? 0 : OR_DUEL;
  profil.heros = { ...h, or: h.or + or, gagne: h.gagne + or, duels: { ...h.duels, [cle]: Math.max(h.duels[cle] ?? 0, monScore) }, modif: maintenant };
  return { gagne: true, or };
}

/**
 * Un combat. Doux : la vie du monstre descend avec les bonnes notes. Féroce : une seule ligne part du centre ;
 * les bonnes notes la poussent vers le monstre, les erreurs vers le héros, qui perd si elle arrive au bout.
 */
export class Combat {
  /** bonus : ce que l'arme du héros ajoute aux chiffres de dégâts. pouvoirs : ceux de son attirail (voir BOUTIQUE). */
  constructor(total, feroce = false, bonus = 0, pouvoirs = {}, rage = 1) {
    this.pouvoirs = pouvoirs;
    this.pardons = pouvoirs.pardons ?? 0;
    this.chances = pouvoirs.chances ?? 0;
    this.aide = null; // 'pare' ou 'releve' : ce que l'attirail vient de faire à la dernière faute
    this.chargeNue = 0; // la charge sans pouvoir, pour le pointage des duels
    this.pretesNues = new Set();
    this.forces = new Map(); // note → force de tous ses coups, pour garder la trace du combat
    this.somme = 0;
    this.total = Math.max(1, total);
    this.feroce = feroce;
    this.bonus = bonus;
    this.points = 0;
    this.serie = 0;
    this.meilleure = 0;
    this.charge = 0; // notes parfaites d'affilée depuis le dernier coup critique
    this.pretes = new Set(); // notes tenues dont l'attaque mérite un coup critique, s'il est bien relâché
    /** De -1 (le héros est battu) à 1 (le monstre est acculé). */
    this.equilibre = 0;
    // Des attaques parfaites acculent le monstre vers la fin du morceau ; bien tenir les notes y mène plus vite.
    this.poussee = 1 / (0.9 * this.total);
    // Du centre, environ une erreur sur quatre notes mène à la défaite, jamais moins de quatre erreurs.
    // rage : les monstres des morceaux plus difficiles frappent plus fort (voir rageDe).
    this.recul = rage / Math.max(4, Math.ceil(this.total * 0.25));
  }

  /** Part de vie qui reste au monstre, de 1 à 0. */
  get vie() { return Math.max(0, 1 - this.points / this.total); }

  get perdu() { return this.feroce && this.equilibre <= -1 + 1e-9; }

  /** force : celle du geste seul, qui compte au pointage et dans la trace. extra : ce que les pouvoirs y ajoutent contre le monstre. */
  frapper(force, note = null, extra = 0) {
    if (note) this.forces.set(note, (this.forces.get(note) ?? 0) + force);
    this.somme += force;
    this.equilibre = Math.min(1, this.equilibre + (force + extra) * this.poussee);
    return Math.round((force + extra) * (10 + Math.min(10, this.serie))) + this.bonus;
  }

  /**
   * Bonne note, attaquée avec tant de millisecondes d'écart. dureeMs : durée écrite de la note.
   * Renvoie { mot, special, degats, tenir } : les dégâts à montrer, et s'il reste à bien la relâcher.
   * Après CHARGE_CRITIQUE notes parfaites d'affilée, une note attaquée à CRITIQUE_MS près est un coup critique
   * (une note longue doit en plus être bien relâchée). Le coup critique vide la charge.
   */
  coup(ecartMs = 0, dureeMs = 0, note = null) {
    const parfait = !this.feroce || Math.abs(ecartMs) <= PARFAIT_MS;
    this.serie += 1;
    this.meilleure = Math.max(this.meilleure, this.serie);
    const p = this.pouvoirs;
    const specialNu = this.serie % SERIE_SPECIALE === 0;
    const special = specialNu || (this.feroce && this.serie % (p.special ?? SERIE_SPECIALE) === 0);
    const tenir = this.feroce && dureeMs >= TENUE_MIN_MS;
    const precis = this.feroce && Math.abs(ecartMs) <= CRITIQUE_MS;
    const pointeNue = precis && this.chargeNue >= CHARGE_CRITIQUE;
    const pointe = pointeNue || (precis && this.charge >= Math.max(1, CHARGE_CRITIQUE + (p.charge ?? 0)));
    this.chargeNue = pointeNue || !parfait ? 0 : this.chargeNue + 1;
    this.charge = pointe || !parfait ? 0 : this.charge + 1;
    const critique = pointe && !tenir;
    if (tenir && note) { if (pointe) this.pretes.add(note); if (pointeNue) this.pretesNues.add(note); }
    this.points += parfait ? 1 : COUP_BIEN;
    // Une note courte et parfaite vaut 1,5 ; critique, le double.
    const force = (crit, spec) => (parfait ? 1 : COUP_BIEN) * (spec ? 2 : 1) * (crit ? 3 : this.feroce && parfait && !tenir ? 1.5 : 1);
    const nue = force(pointeNue && !tenir, specialNu);
    const pleine = force(critique, special) + (this.feroce ? (p.force ?? 0) + (p.faiblesse ?? 0) : 0) + (critique ? p.critique ?? 0 : 0) + (special ? p.specialFort ?? 0 : 0) + (this.feroce && this.serie >= SERIE_SPECIALE ? p.serie ?? 0 : 0);
    const degats = this.frapper(nue, note, pleine - nue);
    return { mot: critique ? 'critique' : parfait ? 'parfait' : ecartMs < 0 ? 'tot' : 'tard', special, degats, tenir };
  }

  /**
   * La note est relâchée après tenueMs, pour une durée écrite de dureeMs. Bien tenue, elle frappe encore ;
   * si son attaque méritait un coup critique, c'en est un. Trop courte ou trop longue : rien de plus, rien de moins.
   */
  relache(tenueMs, dureeMs, attaqueParfaite, note = null) {
    const critiqueNu = this.pretesNues.delete(note) && attaqueParfaite;
    const critique = this.pretes.delete(note) && attaqueParfaite;
    if (tenueMs < dureeMs * TENUE.de) return { mot: 'court', degats: 0 };
    if (tenueMs > dureeMs * TENUE.a + TENUE.graceMs) return { mot: 'long', degats: 0 };
    const valeur = (crit) => (crit ? 2 : attaqueParfaite ? 1 : 0.5);
    const nue = valeur(critiqueNu);
    const pleine = (valeur(critique) + (critique ? this.pouvoirs.critique ?? 0 : 0)) * (1 + (this.pouvoirs.tenue ?? 0));
    return { mot: critique ? 'critique' : 'tenue', degats: this.frapper(nue, note, pleine - nue) };
  }

  /** Fausse note ou note manquée : la série repart de zéro et, en combat féroce, le monstre riposte. Renvoie les dégâts reçus. */
  erreur() {
    this.serie = 0;
    this.charge = 0;
    this.chargeNue = 0;
    this.aide = null;
    if (!this.feroce) return 0;
    if (this.pardons > 0) { this.pardons -= 1; this.aide = 'pare'; return 0; }
    const part = this.pouvoirs.recul ?? 1;
    let equilibre = this.equilibre - this.recul * part;
    if (equilibre <= -1 + 1e-9 && this.chances > 0) { this.chances -= 1; this.aide = 'releve'; equilibre = -0.7; }
    this.equilibre = Math.max(-1, equilibre);
    return Math.round(12 * part);
  }

  /** Dégâts faits jusqu'ici, comptés comme ceux d'une trace. */
  get score() { return Math.round(this.somme * 10); }

  /** Des notes qu'on va refaire : ce qu'elles ont donné ne compte plus au pointage. */
  oublier(notes) {
    for (const n of notes) { this.somme -= this.forces.get(n) ?? 0; this.forces.delete(n); }
  }

  /** Trace du combat : un caractère par note, dans l'ordre donné, pour qu'un autre joueur affronte ce combat plus tard. */
  trace(notes) { return ecrireTrace(notes.map((n) => this.forces.get(n) ?? 0)); }

  /** Coup de grâce, quand le morceau finit avec au moins une étoile. */
  achever() { this.points = this.total; this.equilibre = 1; }
}

// La semaine du royaume : chaque lundi, une autre région est envahie et chaque joueur reçoit cinq cibles à son niveau.
// Tout vient de la date et du carnet du joueur : ni serveur, ni Internet, ni travail à refaire. Une cible paie même si l'air est
// déjà connu, une fois dans la semaine. Une semaine manquée ne retire rien.

/** Or d'une cible selon la difficulté du morceau, et du coffre quand les cinq sont abattues. Le rang ne les multiplie pas. */
export const OR_CIBLE = [8, 20, 45];
export const OR_COFFRE = 40;
export const CIBLES = 5;
const CONNUS = 2;
const A_LAISE = 8;

/** Le lundi de la semaine, à l'heure de l'appareil : 20261228. Passe bien les changements d'heure. */
export function lundi(ms) {
  const d = new Date(ms);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
/** Jours qui restent, aujourd'hui compris : 7 le lundi, 1 le dimanche. */
export const joursRestants = (ms) => 7 - ((new Date(ms).getDay() + 6) % 7);

/** La région envahie : la même pour toute la famille, une différente chaque semaine, à tour de rôle. */
export function regionEnvahie(semaine, cles) {
  const jours = Date.UTC(Math.floor(semaine / 10000), Math.floor(semaine / 100) % 100 - 1, semaine % 100) / 86400000;
  return cles[Math.floor(jours / 7) % cles.length];
}

const ID = /^[A-Za-z0-9_.-]{1,100}$/;
const ids = (l) => [...new Set((Array.isArray(l) ? l : []).filter((x) => typeof x === 'string' && ID.test(x)))];
/** Ce qui est gardé dans le profil : { s: le lundi, cibles, faites, coffre }. null si ce n'est pas une semaine. */
export function semaineValide(x) {
  if (!x || typeof x !== 'object' || !Number.isInteger(x.s) || x.s < 20200000 || x.s > 21000000) return null;
  const cibles = ids(x.cibles).slice(0, CIBLES);
  if (!cibles.length) return null;
  return { s: x.s, cibles, faites: ids(x.faites).slice(0, 2 * CIBLES).sort(), ...(x.coffre ? { coffre: 1 } : {}) };
}

/** Deux appareils : la semaine la plus récente ; la même semaine, une seule liste, et rien de ce qui a été payé ne se repaie. */
export function fusionnerSemaine(a, b) {
  const [x, y] = [semaineValide(a), semaineValide(b)];
  if (!x || !y) return x ?? y;
  if (x.s !== y.s) return x.s > y.s ? x : y;
  const faites = [...new Set([...x.faites, ...y.faites])].sort();
  const force = (l) => l.filter((id) => faites.includes(id)).length;
  const [cx, cy] = [x.cibles, y.cibles];
  const cibles = force(cx) !== force(cy) ? (force(cx) > force(cy) ? cx : cy) : cx.join() <= cy.join() ? cx : cy;
  return semaineValide({ s: x.s, cibles, faites, coffre: x.coffre || y.coffre });
}

/** Un hasard toujours pareil pour la même graine. */
function melanger(liste, graine) {
  const cle = (id) => { let h = 2166136261; for (const c of `${graine}|${id}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); return (h ^ (h >>> 13)) >>> 0; };
  return liste.map((m) => [cle(m.id), m]).sort((a, b) => a[0] - b[0]).map(([, m]) => m);
}

/**
 * Les cinq cibles d'un joueur : deux airs qu'il connaît, des nouveaux à son niveau, surtout dans la région envahie, et un défi un cran plus haut.
 * airs : [{ id, niveau, groupe }], ceux de son instrument. connu(id) : il l'a déjà battu. petit : 5 à 7 ans, rien de difficile.
 */
export function choisirCibles(airs, connu, { graine, region, petit = false }) {
  const permis = melanger(petit ? airs.filter((m) => (m.niveau ?? 1) === 1) : airs, graine);
  const battus = (n) => permis.filter((m) => (m.niveau ?? 1) === n && connu(m.id)).length;
  // Son niveau : le plus haut où il est vraiment à l'aise. Deux ou trois réussites ne suffisent pas, sinon la semaine d'après serait trop dure.
  const niveau = battus(3) >= A_LAISE ? 3 : battus(2) >= A_LAISE ? 2 : 1;
  const choisis = [];
  const prendre = (combien, garder) => { for (const m of permis) { if (combien <= 0) return; if (!choisis.includes(m) && garder(m)) { choisis.push(m); combien -= 1; } } };
  const neuf = (m) => !connu(m.id);
  const de = (n) => (m) => (m.niveau ?? 1) === n;
  prendre(CONNUS, (m) => connu(m.id));
  if (!petit && battus(niveau) >= 3) prendre(1, (m) => neuf(m) && de(niveau + 1)(m));
  prendre(CIBLES - choisis.length, (m) => neuf(m) && de(niveau)(m) && m.groupe === region);
  // Plus assez de nouveautés à son niveau : ailleurs, puis les niveaux voisins, puis des airs connus.
  for (const garder of [(m) => neuf(m) && de(niveau)(m), (m) => neuf(m) && (m.niveau ?? 1) < niveau, (m) => connu(m.id), (m) => neuf(m) && de(niveau + 1)(m), () => true]) prendre(CIBLES - choisis.length, garder);
  return choisis.sort((a, b) => (a.niveau ?? 1) - (b.niveau ?? 1)).map((m) => m.id);
}

/** L'or que vaut encore cette cible cette semaine ; 0 si ce n'en est pas une, ou si elle est abattue. */
export const primeDeCible = (sem, s, id, rangee) => (sem?.s === s && sem.cibles.includes(id) && !sem.faites.includes(id) ? OR_CIBLE[rangee] ?? OR_CIBLE[0] : 0);

/** Une cible est abattue : la note, et dit ce qui est payé. sem est changé. part : la moitié pour un combat doux ; le coffre reste entier. */
export function abattre(sem, s, id, rangee, part = 1) {
  const or = Math.round(primeDeCible(sem, s, id, rangee) * part);
  if (!or) return [];
  sem.faites = [...sem.faites, id].sort();
  const payes = [{ nom: 'Cible de la semaine', or }];
  if (!sem.coffre && sem.cibles.every((c) => sem.faites.includes(c))) { sem.coffre = 1; payes.push({ nom: 'Royaume défendu', or: OR_COFFRE }); }
  return payes;
}

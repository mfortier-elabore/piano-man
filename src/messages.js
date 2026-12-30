import { fusionnerFavoris } from './rayons.js';

// Morceaux envoyés d'un joueur à l'autre, réussites et statistiques. Rien ici ne touche l'écran ni le réseau.
//
// Chacun n'écrit que dans son propre profil, qui se partage déjà : pas de conflit entre deux appareils.
//   envois : { clé: { a, quoi, id, titre, icone, mot, date } }   ce que ce joueur a envoyé ; quoi : 'morceau', 'seance' ou 'defi' (un défi contre mon fantôme sur le morceau `id`)
//   essais : { morceau: { n, dernier, reussi } }                 combien de fois joué, quand, et première réussite
//   lus    : { clé: date }                                       messages et nouvelles déjà vus

export const MOTS = ['Pour toi !', 'Essaie ça !', 'Je l’ai fait pour toi', 'On le joue ensemble ?'];

const CHANT = /^chant-/;
const memeNom = (a, b) => String(a ?? '').trim().toLocaleLowerCase('fr') === String(b ?? '').trim().toLocaleLowerCase('fr');
/** Un joueur réuni avec un autre garde ses anciens identifiants. */
export const estJoueur = (p, id) => p.id === id || (p.anciens ?? []).includes(id);
export const estDe = (m, p) => (m.parId ? estJoueur(p, m.parId) : memeNom(m.maison ? m.auteur : m.par, p.nom));

export function envoyer(profil, destinataires, { quoi = 'morceau', id, titre, icone = '🎵', mot = '' }, date = Date.now()) {
  profil.envois = { ...profil.envois };
  for (const a of destinataires) profil.envois[`e${crypto.randomUUID()}`] = { a, quoi, id, titre, icone, mot, date };
}

export function noterEssai(profil, id, { fini = true, reussi = false } = {}, date = Date.now()) {
  const e = profil.essais?.[id] ?? { n: 0 };
  profil.essais = { ...profil.essais, [id]: { ...e, n: e.n + (fini ? 1 : 0), dernier: date, ...(reussi && !e.reussi ? { reussi: date } : {}) } };
}

export function marquerLus(profil, cles, date = Date.now()) {
  const neufs = cles.filter((c) => !profil.lus?.[c]);
  if (neufs.length) profil.lus = { ...profil.lus, ...Object.fromEntries(neufs.map((c) => [c, date])) };
  return neufs.length > 0;
}

const recent = (a, b) => b.date - a.date;

/** Ce que les autres ont envoyé à ce joueur, le plus récent d'abord. */
export const recus = (profil, profils) => profils.filter((p) => p.id !== profil.id)
  .flatMap((de) => Object.entries(de.envois ?? {}).filter(([, e]) => estJoueur(profil, e.a))
    .map(([cle, e]) => ({ ...e, cle, de, lu: !!profil.lus?.[cle], reussi: [e.id, `chant-${e.id}`].some((id) => profil.essais?.[id]?.reussi) })))
  .sort(recent);

export const MOTS_DEFI = ['Bats mon fantôme !', 'Ose m’affronter !', 'Tu ne me battras pas !', 'Montre ce que tu sais faire !'];

/**
 * Les défis que ce joueur a lancés et qui ont été relevés : l'autre a gagné ou perdu contre son fantôme.
 * Le résultat se lit dans le héros de l'autre joueur (duels gagnés, revers), il n'y a rien de plus à envoyer.
 */
export function reponsesDefis(profil, profils) {
  const vues = new Set();
  return Object.entries(profil.envois ?? {}).filter(([, e]) => e.quoi === 'defi').sort(([, a], [, b]) => b.date - a.date).flatMap(([cle, e]) => {
    const qui = profils.find((x) => x.id !== profil.id && estJoueur(x, e.a));
    const duel = `${profil.id}|${e.id}`;
    if (!qui || vues.has(`${qui.id}|${e.id}`)) return [];
    vues.add(`${qui.id}|${e.id}`);
    const gagne = qui.heros?.duels?.[duel];
    const perdu = qui.heros?.revers?.[duel];
    if (!Number.isFinite(gagne) && !Number.isFinite(perdu)) return [{ cle, qui, id: e.id, titre: e.titre, date: e.date, releve: false, lu: true }];
    const sienne = Number.isFinite(gagne);
    const cleLu = `d${cle}${sienne ? 'g' : 'p'}`;
    return [{ cle: cleLu, qui, id: e.id, titre: e.titre, date: e.date, releve: true, gagne: sienne, score: sienne ? gagne : perdu, lu: !!profil.lus?.[cleLu] }];
  });
}

/** Les autres ont réussi un morceau que ce joueur a créé, ou qu'il leur a envoyé. */
export function reussites(profil, profils, morceaux) {
  const creations = new Map(morceaux.filter((m) => estDe(m, profil)).map((m) => [m.id, m]));
  const envois = Object.values(profil.envois ?? {});
  return profils.filter((p) => p.id !== profil.id).flatMap((qui) => Object.entries(qui.essais ?? {}).flatMap(([id, e]) => {
    if (!e.reussi) return [];
    const nu = id.replace(CHANT, '');
    const envoi = envois.find((x) => x.id.replace(CHANT, '') === nu && estJoueur(qui, x.a) && x.date <= e.reussi);
    const m = creations.get(nu) ?? envoi;
    const cle = `r-${qui.id}-${id}`;
    return m ? [{ cle, qui, id, chante: id !== nu, titre: m.titre, etoiles: qui.morceaux[id] ?? 1, date: e.reussi, lu: !!profil.lus?.[cle] }] : [];
  })).sort(recent);
}

const JOURS_NOUVEAU = 14;
const cleOuvert = (id) => `n-${id}`;
export const marquerOuverts = (profil, ids) => marquerLus(profil, ids.map(cleOuvert));

/** Ce que les autres ont ajouté depuis deux semaines et que ce joueur n'a pas encore ouvert, joué ni chanté. */
export const nouveautes = (profil, morceaux, maintenant = Date.now()) => morceaux
  .map((m) => ({ m, date: m.ajoute ?? m.date ?? 0 }))
  .filter(({ m, date }) => date > maintenant - JOURS_NOUVEAU * 86400000 && !estDe(m, profil) && !profil.lus?.[cleOuvert(m.id)]
    && ![m.id, `chant-${m.id}`].some((id) => profil.essais?.[id] || profil.morceaux[id]))
  .sort(recent).map(({ m }) => m);

export const nonLus = (profil, profils, morceaux) => [...recus(profil, profils), ...reussites(profil, profils, morceaux), ...reponsesDefis(profil, profils)].filter((x) => !x.lu).length;

/** Une fiche par création ou envoi : qui l'a reçu, ouvert, joué et réussi. Une création que personne n'a jouée reste visible si c'est une leçon maison. */
export function statistiques(profil, profils, morceaux) {
  const fiches = new Map();
  const fiche = (id, x) => { if (!fiches.has(id)) fiches.set(id, { id, titre: x.titre, icone: x.icone ?? '🎵', date: x.date ?? 0, joueurs: new Map() }); return fiches.get(id); };
  for (const m of morceaux) if (estDe(m, profil)) fiche(m.id, m);
  for (const [cle, e] of Object.entries(profil.envois ?? {})) {
    if (e.quoi === 'defi') continue; // un défi a sa réponse, voir reponsesDefis
    const p = profils.find((x) => estJoueur(x, e.a));
    const f = fiche(e.id, e);
    f.date = Math.max(f.date, e.date);
    if (p && p.id !== profil.id) f.joueurs.set(p.id, { p, envoye: true, ouvert: f.joueurs.get(p.id)?.ouvert || !!p.lus?.[cle] });
  }
  for (const f of fiches.values()) {
    for (const p of profils) {
      if (p.id === profil.id) continue;
      const essais = [f.id, `chant-${f.id}`].map((id) => p.essais?.[id]).filter(Boolean);
      const etoiles = Math.max(p.morceaux[f.id] ?? 0, p.morceaux[`chant-${f.id}`] ?? 0);
      if (!essais.length && !etoiles && !f.joueurs.has(p.id)) continue;
      f.joueurs.set(p.id, { ...f.joueurs.get(p.id), p, etoiles, n: essais.reduce((s, e) => s + e.n, 0), dernier: Math.max(0, ...essais.map((e) => e.dernier)), reussi: essais.some((e) => e.reussi) });
    }
  }
  const maison = new Set(morceaux.filter((m) => m.maison).map((m) => m.id));
  return [...fiches.values()].map((f) => ({ ...f, joueurs: [...f.joueurs.values()] }))
    .filter((f) => f.joueurs.length || maison.has(f.id)).sort(recent);
}

/* ---------- Partage entre appareils ---------- */

/** Réunit ce que deux appareils savent du même joueur, sans rien perdre. */
export function fusionnerSuivi(a, b) {
  const r = {};
  for (const champ of ['envois', 'lus']) if (a[champ] || b[champ]) r[champ] = { ...a[champ], ...b[champ] };
  if (a.favoris || b.favoris) r.favoris = fusionnerFavoris(a.favoris, b.favoris);
  if (a.essais || b.essais) {
    r.essais = { ...a.essais };
    for (const [id, e] of Object.entries(b.essais ?? {})) {
      const x = r.essais[id];
      const reussi = Math.min(...[x?.reussi, e.reussi].filter(Boolean));
      r.essais[id] = x ? { n: Math.max(x.n, e.n), dernier: Math.max(x.dernier, e.dernier), ...(Number.isFinite(reussi) ? { reussi } : {}) } : e;
    }
  }
  const anciens = [...new Set([...(a.anciens ?? []), ...(b.anciens ?? [])])].sort();
  if (anciens.length) r.anciens = anciens;
  return r;
}

const objet = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o) : []);

/** Garde seulement ce qui a la bonne forme dans un profil reçu du réseau. */
export function verifierSuivi(c) {
  const r = {};
  if (c.envois) {
    r.envois = Object.fromEntries(objet(c.envois).filter(([, e]) => e && ['a', 'id', 'titre'].every((k) => typeof e[k] === 'string') && ['morceau', 'seance', 'defi'].includes(e.quoi) && Number.isFinite(e.date))
      .map(([k, e]) => [k, { a: e.a, quoi: e.quoi, id: e.id, titre: e.titre.slice(0, 60), icone: String(e.icone ?? '🎵').slice(0, 8), mot: String(e.mot ?? '').slice(0, 80), date: e.date }]));
  }
  if (c.essais) {
    r.essais = Object.fromEntries(objet(c.essais).filter(([, e]) => Number.isFinite(e?.n) && Number.isFinite(e.dernier))
      .map(([k, e]) => [k, { n: e.n, dernier: e.dernier, ...(Number.isFinite(e.reussi) ? { reussi: e.reussi } : {}) }]));
  }
  if (c.favoris) r.favoris = Object.fromEntries(objet(c.favoris).filter(([, d]) => Number.isFinite(d)));
  if (c.lus) r.lus = Object.fromEntries(objet(c.lus).filter(([, d]) => Number.isFinite(d)));
  if (c.anciens) r.anciens = Array.isArray(c.anciens) ? c.anciens.filter((x) => typeof x === 'string') : [];
  return r;
}

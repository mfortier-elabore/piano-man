// Le rangement des écrans Morceaux et Chanter : l'ordre des familles, les préférés et les raccourcis. Rien ici ne touche l'écran.
//
// Les familles sont les groupes du répertoire, dont dépendent aussi les régions de la carte : ranger autrement l'écran ne change rien à l'aventure.
//   favoris : { morceau: date }   date du geste, négative si le cœur a été retiré ; le geste le plus récent gagne entre deux appareils

/** Noël passe en premier du 1er décembre au 6 janvier, et en dernier le reste de l'année. */
export const saisonNoel = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
export function ordonner(groupes, d = new Date()) {
  const noel = groupes.filter((g) => g.cle === 'noel');
  const reste = groupes.filter((g) => g.cle !== 'noel');
  return saisonNoel(d) ? [...noel, ...reste] : [...reste, ...noel];
}

export const estFavori = (profil, id) => (profil.favoris?.[id] ?? 0) > 0;
export function basculerFavori(profil, id, date = Date.now()) {
  profil.favoris = { ...profil.favoris, [id]: estFavori(profil, id) ? -date : date };
  return estFavori(profil, id);
}
/** Les morceaux préférés parmi ceux-là, le dernier choisi d'abord. */
export const favoris = (profil, morceaux) => morceaux.filter((m) => estFavori(profil, m.id)).sort((a, b) => profil.favoris[b.id] - profil.favoris[a.id]);

export function fusionnerFavoris(a = {}, b = {}) {
  const r = { ...a };
  for (const [id, d] of Object.entries(b)) if (Math.abs(d) > Math.abs(r[id] ?? 0)) r[id] = d;
  return r;
}

/** Le niveau à proposer : celui où le joueur réussit déjà, ou le suivant quand il en a réussi cinq. */
export function niveauPour(petit, morceaux, etoilesDe) {
  if (petit) return 1;
  const reussis = (n) => morceaux.filter((m) => m.niveau === n && etoilesDe(m) >= 2).length;
  return [3, 2].find((n) => reussis(n) >= 2 || reussis(n - 1) >= 5) ?? 1;
}

/**
 * Trois raccourcis au plus : le dernier morceau pas encore maîtrisé, une découverte, le dernier préféré. S'il en manque, d'autres découvertes.
 * tous : ce qu'on peut rouvrir ; repertoire : où trouver les découvertes, rangé dans l'ordre des familles ; cle(m) : sous quel nom ses essais sont notés.
 */
export function raccourcis(profil, { tous, repertoire, etoilesDe, cle = (m) => m.id, niveau = 1 }) {
  const dernier = (m) => profil.essais?.[cle(m)]?.dernier ?? 0;
  const joues = tous.filter(dernier).sort((a, b) => dernier(b) - dernier(a));
  const reprise = joues.find((m) => etoilesDe(m) < 3);
  const prefere = favoris(profil, tous).find((m) => m !== reprise);
  const pris = [reprise, prefere];
  const famille = joues.find((m) => m.groupe)?.groupe;
  const neufs = repertoire.filter((m) => m.niveau <= niveau && !dernier(m) && !etoilesDe(m) && !pris.includes(m))
    .sort((a, b) => b.niveau - a.niveau || (b.groupe === famille) - (a.groupe === famille));
  const familles = new Set();
  const varies = neufs.filter((m) => !familles.has(m.groupe) && familles.add(m.groupe));
  const decouvertes = varies.slice(0, 3 - pris.filter(Boolean).length).map((m) => ({ quoi: 'À découvrir', m }));
  return [...(reprise ? [{ quoi: 'Reprendre', m: reprise }] : []), ...decouvertes, ...(prefere ? [{ quoi: 'Préféré', m: prefere }] : [])];
}

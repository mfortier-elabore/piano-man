// Recherche dans les tuiles d'un écran : sans accents ni majuscules, tous les mots doivent s'y trouver.

export const normaliser = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replaceAll('œ', 'oe').replace(/[’'-]/g, ' ');

export function correspond(texte, requete) {
  const t = normaliser(texte);
  return normaliser(requete).split(/\s+/).every((mot) => t.includes(mot));
}

export const champRecherche = (nom, valeur = '') => `<input type="search" class="recherche" name="recherche" aria-label="${nom}" placeholder="${nom}" value="${valeur}" autocomplete="off" enterkeyhint="search">
  <p class="rien" role="status" hidden>Rien trouvé.</p>`;

/**
 * Montre seulement les tuiles qui correspondent. Le titre de la section compte aussi : chercher un dossier montre ce qu'il contient.
 * garder(tuile) : autre filtre de l'écran, appliqué en même temps.
 */
export function filtrerTuiles(page, requete, garder = () => true) {
  const cherche = !!requete.trim();
  let total = 0;
  for (const section of page.querySelectorAll('.unite')) {
    const titre = section.querySelector('h2')?.textContent ?? '';
    let visibles = 0;
    for (const e of section.querySelector('.tuiles')?.children ?? []) {
      const outil = e.matches('[data-outil]'); // « Importer », « Créer » : pas un résultat
      const visible = outil ? !cherche : garder(e) && (!cherche || correspond(`${titre} ${e.textContent}`, requete));
      e.hidden = !visible;
      if (visible) visibles += 1;
    }
    section.hidden = cherche && !visibles;
    total += visibles;
  }
  const rien = page.querySelector('.rien');
  if (rien) rien.hidden = !cherche || total > 0;
  return total;
}

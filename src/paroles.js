// Paroles à chanter : lecture du petit langage et découpage en syllabes.
//   lu-ne   deux syllabes d'un mot        --   vrai trait d'union (Prê-te--moi)
//   _       la syllabe continue sur la note suivante (seul, ou dans un mot : Glo-_-_-ri-a)
//   /       nouvelle ligne

/** Texte → lignes de syllabes { texte, finMot }. Une syllabe vide prolonge la précédente. */
export function lireParoles(texte) {
  return texte.split(/[/\n]/).map((ligne) => ligne.trim().split(/\s+/).filter(Boolean)
    // La ponctuation détachée (« ? », « ! ») reste collée au mot d'avant.
    .reduce((mots, m) => { if (/^[?!:;»]+$/.test(m) && mots.length) mots[mots.length - 1] += `\u00a0${m}`; else mots.push(m); return mots; }, [])
    .flatMap((mot) => {
      if (mot === '_') return [{ texte: '', finMot: false }];
      const parts = mot.replace(/--/g, '\u2011-').split('-').map((t) => (t === '_' ? '' : t));
      return parts.map((t, i) => ({ texte: t, finMot: i === parts.length - 1 }));
    })).filter((l) => l.length);
}

const VOYELLE = 'aeiouyàâäéèêëîïôöùûüœæ';
const estVoyelle = (c) => !!c && VOYELLE.includes(c.toLowerCase());
// Consonnes qui restent ensemble au début d'une syllabe.
const UNIES = /^(?:[bcdfgkptv][lr]|ch|ph|th|gn|qu|gu)/i;

/** Coupe un mot français comme on le chante : le « e » final compte, sauf devant une voyelle. */
function couperMot(mot, suivant) {
  const coupes = [];
  let i = 0;
  let vu = false; // une voyelle est passée depuis la dernière coupe
  while (i < mot.length) {
    if (estVoyelle(mot[i])) {
      vu = true;
      // « é » suivi d'une autre voyelle, ou un tréma, commence une nouvelle syllabe : ré-u-nir, No-ël.
      if (i && estVoyelle(mot[i - 1]) && (/[éÉ]/.test(mot[i - 1]) || /[ëï]/i.test(mot[i]))) coupes.push(i);
      i += 1;
      continue;
    }
    let fin = i;
    while (fin < mot.length && !estVoyelle(mot[fin])) fin += 1;
    const groupe = mot.slice(i, fin);
    if (vu && fin < mot.length && !/[’']/.test(groupe)) {
      const unies = groupe.length > 1 && UNIES.test(groupe.slice(-2));
      coupes.push(fin - (unies ? 2 : 1));
    }
    i = fin;
  }
  const lettres = mot.replace(/[.,;:!?»…]+$/, '');
  const elision = lettres === mot && suivant && (estVoyelle(suivant[0]) || /^h/i.test(suivant)) && /[^aeiouyàâéèêëîïôùû]e$/i.test(lettres);
  if (elision && coupes.length) coupes.pop();
  let avant = 0;
  return [...coupes, mot.length].map((c) => { const s = mot.slice(avant, c); avant = c; return s; }).join('-');
}

/** Propose un découpage. Un mot déjà coupé à la main n'est pas touché : on peut recommencer sans rien perdre. */
export function couperParoles(texte) {
  return texte.replace(/'/g, '’').split('\n').map((ligne) => {
    const mots = ligne.trim().split(/\s+/).filter(Boolean);
    return mots.map((m, i) => (m.includes('-') || m === '_' || m === '/' ? m : couperMot(m, mots[i + 1]))).join(' ');
  }).join('\n');
}

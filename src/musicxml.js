// Lecture des partitions MusicXML (.musicxml, .xml) et compressées (.mxl).
// Les reprises ne sont pas dépliées : le morceau est lu une fois, du début à la fin.

const DEGRES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SUFFIXES = {
  major: '', minor: 'm', dominant: '7', 'minor-seventh': 'm7', 'major-seventh': 'maj7', diminished: 'dim',
  augmented: 'aug', 'suspended-fourth': 'sus4', 'suspended-second': 'sus2', 'diminished-seventh': 'dim7',
};
const ALTERATIONS = { '-1': '♭', 1: '♯' };
const texte = (el, sel) => el.querySelector(`:scope > ${sel}`)?.textContent.trim();

export function lireMusicXML(source) {
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Cette partition est illisible');
  const racine = doc.documentElement;
  if (racine.nodeName !== 'score-partwise') throw new Error('Ce type de partition n’est pas pris en charge');
  const noms = new Map([...racine.querySelectorAll('part-list > score-part')].map((p) => [p.id, texte(p, 'part-name')]));
  const tempos = [];
  const chiffrages = [];
  const symboles = [];
  let quintes = null;
  let levee = 0;
  const pistes = [];

  [...racine.querySelectorAll(':scope > part')].forEach((partie, ip) => {
    const portees = new Map();
    const liees = new Map();
    let divisions = 1;
    let debutMesure = 0;
    let num = 4;
    let den = 4;
    let transposition = 0;
    [...partie.querySelectorAll(':scope > measure')].forEach((mesure, im) => {
      let t = debutMesure;
      let max = debutMesure;
      let debutAccord = t;
      for (const el of mesure.children) {
        if (el.nodeName === 'attributes') {
          if (texte(el, 'divisions')) divisions = Number(texte(el, 'divisions'));
          const cle = el.querySelector(':scope > key > fifths');
          if (cle && quintes === null) quintes = Number(cle.textContent);
          const temps = el.querySelector(':scope > time');
          if (temps?.querySelector('beats')) {
            num = Number(texte(temps, 'beats'));
            den = Number(texte(temps, 'beat-type'));
            if (!(num > 0 && den > 0)) throw new Error('Chiffrage de mesure non pris en charge');
            if (ip === 0) chiffrages.push({ temps: debutMesure, num, den });
          }
          const tr = el.querySelector(':scope > transpose > chromatic');
          if (tr) transposition = Number(tr.textContent);
        } else if (el.nodeName === 'backup') t -= Number(texte(el, 'duration')) / divisions;
        else if (el.nodeName === 'forward') t += Number(texte(el, 'duration')) / divisions;
        else if (el.nodeName === 'direction' || el.nodeName === 'sound') {
          const son = el.nodeName === 'sound' ? el : el.querySelector('sound[tempo]');
          const bpm = Number(son?.getAttribute('tempo'));
          if (bpm > 0) tempos.push({ temps: t, bpm });
        } else if (el.nodeName === 'harmony' && ip === 0) {
          const base = el.querySelector('root > root-step')?.textContent.trim();
          const genre = texte(el, 'kind');
          if (base && genre !== 'none') {
            const alter = ALTERATIONS[el.querySelector('root > root-alter')?.textContent.trim()] ?? '';
            symboles.push({ temps: t, symbole: base + alter + (SUFFIXES[genre] ?? '') });
          }
        } else if (el.nodeName === 'note') {
          if (el.querySelector(':scope > grace')) continue;
          const duree = Number(texte(el, 'duration') ?? 0) / divisions;
          const accord = !!el.querySelector(':scope > chord');
          const debut = accord ? debutAccord : t;
          if (!accord) { debutAccord = t; t += duree; }
          const hauteur = el.querySelector(':scope > pitch');
          if (hauteur) {
            const portee = texte(el, 'staff') ?? '1';
            const midi = DEGRES[texte(hauteur, 'step')] + Math.round(Number(texte(hauteur, 'alter') ?? 0))
              + (Number(texte(hauteur, 'octave')) + 1) * 12 + transposition;
            const liens = [...el.querySelectorAll(':scope > tie')].map((x) => x.getAttribute('type'));
            const cleLien = `${portee}/${midi}`;
            const precedente = liens.includes('stop') ? liees.get(cleLien) : null;
            let note = precedente;
            if (precedente) precedente.duree = debut + duree - precedente.debut;
            else {
              note = { midi, debut, duree, velocite: 70 };
              const doigt = Number(el.querySelector('technical > fingering')?.textContent);
              if (doigt >= 1 && doigt <= 5) note.doigt = doigt;
              if (!portees.has(portee)) portees.set(portee, []);
              portees.get(portee).push(note);
            }
            if (liens.includes('start')) liees.set(cleLien, note);
            else liees.delete(cleLien);
          }
        }
        max = Math.max(max, t);
      }
      const pleine = (num * 4) / den;
      const reelle = max - debutMesure;
      const courte = im === 0 && reelle > 0 && reelle < pleine - 1e-6;
      if (courte && ip === 0) levee = reelle;
      debutMesure += im === 0 && levee ? levee : pleine;
    });
    for (const [portee, notes] of [...portees].sort()) {
      const nom = noms.get(partie.id) || `Partie ${ip + 1}`;
      pistes.push({ nom: portees.size > 1 ? `${nom}, portée ${portee}` : nom, percussion: false, notes });
    }
  });
  if (!pistes.length) throw new Error('Cette partition ne contient aucune note');
  if (!tempos.length || tempos[0].temps > 0) tempos.unshift({ temps: 0, bpm: tempos[0]?.bpm ?? 90 });
  tempos.sort((a, b) => a.temps - b.temps);
  if (!chiffrages.length) chiffrages.push({ temps: 0, num: 4, den: 4 });
  const titre = texte(racine, 'work > work-title') || texte(racine, 'movement-title');
  return { pistes, tempos, chiffrages, quintes: quintes ?? 0, exact: true, levee, titre, symboles };
}

/** Extrait la partition d'un .mxl (archive zip). */
export async function ouvrirMxl(tampon) {
  const v = new DataView(tampon);
  let fin = tampon.byteLength - 22;
  while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin -= 1;
  if (fin < 0) throw new Error('Ce fichier .mxl est endommagé');
  const fichiers = new Map();
  let p = v.getUint32(fin + 16, true);
  for (let i = 0; i < v.getUint16(fin + 10, true); i++) {
    const nomLong = v.getUint16(p + 28, true);
    const nom = new TextDecoder().decode(new Uint8Array(tampon, p + 46, nomLong));
    fichiers.set(nom, { methode: v.getUint16(p + 10, true), taille: v.getUint32(p + 20, true), local: v.getUint32(p + 42, true) });
    p += 46 + nomLong + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const lire = async (nom) => {
    const f = fichiers.get(nom);
    if (!f) throw new Error('Ce fichier .mxl est incomplet');
    const debut = f.local + 30 + v.getUint16(f.local + 26, true) + v.getUint16(f.local + 28, true);
    const octets = new Uint8Array(tampon, debut, f.taille);
    if (f.methode === 0) return new TextDecoder().decode(octets);
    if (f.methode !== 8) throw new Error('Compression .mxl non prise en charge');
    return new Response(new Blob([octets]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
  let chemin = null;
  if (fichiers.has('META-INF/container.xml')) {
    const c = new DOMParser().parseFromString(await lire('META-INF/container.xml'), 'application/xml');
    chemin = c.querySelector('rootfile')?.getAttribute('full-path');
  }
  chemin ??= [...fichiers.keys()].find((n) => /\.(musicxml|xml)$/i.test(n) && !n.startsWith('META-INF'));
  return lire(chemin);
}

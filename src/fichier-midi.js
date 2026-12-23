// Lecture des fichiers MIDI standard (.mid), formats 0 et 1.

import { construireMesures, finMesures } from './musique.js';

class Lecteur {
  constructor(octets) { this.o = octets; this.p = 0; }
  u8() {
    if (this.p >= this.o.length) throw new Error('Fichier MIDI incomplet');
    return this.o[this.p++];
  }
  u16() { return (this.u8() << 8) | this.u8(); }
  u32() { return this.u16() * 65536 + this.u16(); }
  texte(n) { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(this.u8()); return s; }
  variable() {
    let v = 0;
    for (let i = 0; i < 4; i++) { const b = this.u8(); v = v * 128 + (b & 127); if (b < 128) return v; }
    throw new Error('Fichier MIDI endommagé');
  }
}

export function lireMidi(tampon) {
  const l = new Lecteur(new Uint8Array(tampon));
  if (l.texte(4) !== 'MThd') throw new Error('Ce fichier n’est pas un fichier MIDI');
  const taille = l.u32();
  const format = l.u16();
  const nbPistes = l.u16();
  const division = l.u16();
  if (format > 1) throw new Error('Ce type de fichier MIDI (format 2) n’est pas pris en charge');
  if (division & 0x8000 || division === 0) throw new Error('Ce fichier MIDI utilise un minutage non pris en charge');
  l.p = 8 + taille;

  const tempos = [];
  const chiffrages = [];
  let quintes = 0;
  const pistes = [];

  for (let i = 0; i < nbPistes && l.p + 8 <= l.o.length; i++) {
    const type = l.texte(4);
    const fin = l.u32() + l.p;
    if (type !== 'MTrk') { l.p = fin; continue; }
    let tic = 0;
    let statut = 0;
    let nom = '';
    const canaux = new Map();
    const ouvertes = new Map();
    const fermer = (cle, t) => {
      const n = ouvertes.get(cle);
      if (n) { n.duree = Math.max((t - n.tic) / division, 0.05); ouvertes.delete(cle); }
    };
    while (l.p < Math.min(fin, l.o.length)) {
      tic += l.variable();
      let b = l.u8();
      if (b < 0x80) { l.p -= 1; b = statut; } else if (b < 0xf0) statut = b;
      if (b === 0xff) {
        const meta = l.u8();
        const n = l.variable();
        const d = l.o.subarray(l.p, l.p + n);
        l.p += n;
        if (meta === 0x03 && !nom) nom = new TextDecoder().decode(d);
        else if (meta === 0x51 && n === 3) tempos.push({ temps: tic / division, bpm: 6e7 / ((d[0] << 16) | (d[1] << 8) | d[2]) });
        else if (meta === 0x58 && n >= 2 && d[0] > 0) chiffrages.push({ temps: tic / division, num: d[0], den: 2 ** d[1] });
        else if (meta === 0x59 && n === 2 && !quintes) quintes = (d[0] << 24) >> 24;
        else if (meta === 0x2f) break;
      } else if (b === 0xf0 || b === 0xf7) {
        l.p += l.variable();
      } else if (b >= 0x80) {
        const canal = b & 15;
        const genre = b & 0xf0;
        const x = l.u8();
        const y = genre === 0xc0 || genre === 0xd0 ? 0 : l.u8();
        const cle = canal * 128 + x;
        if (genre === 0x90 && y > 0) {
          fermer(cle, tic);
          const note = { midi: x, tic, debut: tic / division, duree: 0.25, velocite: y };
          ouvertes.set(cle, note);
          if (!canaux.has(canal)) canaux.set(canal, []);
          canaux.get(canal).push(note);
        } else if (genre === 0x80 || genre === 0x90) fermer(cle, tic);
      } else throw new Error('Fichier MIDI endommagé');
    }
    for (const cle of [...ouvertes.keys()]) fermer(cle, tic);
    for (const [canal, notes] of canaux) {
      pistes.push({
        nom: nom.trim() || `Piste ${pistes.length + 1}`,
        percussion: canal === 9,
        notes: notes.map(({ tic: _, ...n }) => n),
      });
    }
    l.p = fin;
  }
  if (!pistes.length) throw new Error('Ce fichier ne contient aucune note');
  tempos.sort((a, b) => a.temps - b.temps);
  if (!tempos.length || tempos[0].temps > 0) tempos.unshift({ temps: 0, bpm: tempos[0]?.bpm ?? 100 });
  chiffrages.sort((a, b) => a.temps - b.temps);
  if (!chiffrages.length || chiffrages[0].temps > 0) chiffrages.unshift({ temps: 0, num: 4, den: 4 });
  return { pistes, tempos, chiffrages, quintes, exact: false };
}

const moyenne = (p) => p.notes.reduce((s, n) => s + n.midi, 0) / p.notes.length;

/** Rôle proposé pour chaque piste : D, G, DG (à partager au do du milieu), A (accompagnement) ou X (ignorée). */
export function proposerRoles(pistes) {
  const roles = pistes.map((p) => (p.percussion ? 'X' : 'A'));
  const jouables = pistes.map((p, i) => i).filter((i) => roles[i] === 'A');
  if (!jouables.length) return roles;
  if (jouables.length === 1) roles[jouables[0]] = 'DG';
  else {
    const [a, b] = jouables;
    const droite = moyenne(pistes[a]) >= moyenne(pistes[b]) ? a : b;
    roles[droite] = 'D';
    roles[droite === a ? b : a] = 'G';
  }
  return roles;
}

/** Assemble un morceau à partir d'un fichier lu (MIDI ou MusicXML) et des rôles choisis. */
export function assembler({ pistes, tempos, chiffrages, quintes, exact, levee = 0, symboles = [], pedale = [] }, roles, titre) {
  let notes = [];
  pistes.forEach((p, i) => {
    const role = roles[i];
    if (role === 'X') return;
    for (const n of p.notes) {
      const main = role === 'DG' ? (n.midi >= 60 ? 'D' : 'G') : role;
      notes.push({ ...n, main, velocite: main === 'A' ? Math.round((n.velocite ?? 64) * 0.7) : n.velocite ?? 64 });
    }
  });
  if (!notes.some((n) => n.main !== 'A')) throw new Error('Choisis au moins une piste pour la main droite ou la main gauche');
  // La même touche au même moment ne compte qu'une fois ; l'étudiant a priorité.
  const vues = new Map();
  for (const n of notes) {
    const cle = `${n.midi}@${n.debut.toFixed(2)}`;
    const autre = vues.get(cle);
    if (!autre || (autre.main === 'A' && n.main !== 'A')) vues.set(cle, n);
  }
  notes = [...vues.values()].sort((a, b) => a.debut - b.debut || a.midi - b.midi);
  let mesures = construireMesures(Math.max(...notes.map((n) => n.debut + n.duree)), chiffrages, levee);
  // On retire les mesures vides du début.
  const premiere = mesures.findIndex((m) => notes[0].debut < m.debut + m.duree - 1e-6);
  const decalage = mesures[premiere].debut;
  if (decalage > 0) {
    mesures = mesures.slice(premiere).map((m, i) => ({ ...m, debut: m.debut - decalage, numero: i + 1 }));
    notes = notes.map((n) => ({ ...n, debut: n.debut - decalage }));
    symboles = symboles.map((s) => ({ ...s, temps: Math.max(0, s.temps - decalage) }));
    pedale = pedale.filter((e) => e.temps >= decalage).map((e) => ({ ...e, temps: e.temps - decalage }));
    const avant = tempos.filter((t) => t.temps <= decalage).at(-1);
    tempos = [{ temps: 0, bpm: avant.bpm }, ...tempos.filter((t) => t.temps > decalage).map((t) => ({ ...t, temps: t.temps - decalage }))];
  }
  return { titre, quintes, notes, mesures, tempos, symboles, exact, longueur: finMesures(mesures), ...(pedale.length ? { pedale } : {}) };
}

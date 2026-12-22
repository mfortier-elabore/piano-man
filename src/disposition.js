// Prépare l'écriture d'un morceau sur portée : durées écrites, liaisons, silences, altérations, ligatures.

import { armure, epeler } from './musique.js';

const EPS = 1e-6;
const VALEURS = [4, 3, 2, 1.5, 1, 0.75, 0.5, 0.25];
const proche = (d) => VALEURS.reduce((a, b) => (Math.abs(b - d) < Math.abs(a - d) ? b : a));

/** Découpe une durée en valeurs écrites. Les durées hors grille (triolets, jeu enregistré) sont arrondies. */
export function decouper(duree) {
  const morceaux = [];
  let reste = duree;
  while (reste > EPS) {
    const v = VALEURS.find((x) => x <= reste + EPS);
    if (!v) return morceaux.length ? morceaux : [proche(duree)];
    morceaux.push(v);
    reste -= v;
  }
  return reste > -EPS ? morceaux : [proche(duree)];
}

const surGrille = (x) => Math.abs(x * 4 - Math.round(x * 4)) < 1e-4;

export function disposer(morceau) {
  const { mesures, quintes, exact } = morceau;
  const mains = ['D', 'G'].filter((m) => morceau.notes.some((n) => n.main === m));
  const portees = {};
  for (const main of mains) {
    // 1. Regrouper en accords
    const accords = [];
    morceau.notes.forEach((n, i) => {
      if (n.main !== main) return;
      const d = accords.at(-1);
      if (d && Math.abs(d.debut - n.debut) < 0.02) { d.notes.push({ ...n, i }); d.duree = Math.min(d.duree, n.duree); }
      else accords.push({ debut: n.debut, duree: n.duree, notes: [{ ...n, i }] });
    });
    // Une seule voix par portée : une note ne dépasse pas l'attaque suivante.
    accords.forEach((a, k) => {
      const suivant = accords[k + 1]?.debut ?? morceau.longueur;
      const place = suivant - a.debut;
      if (!exact) { // jeu enregistré : la durée écrite est celle jusqu'à la note suivante, si elle est proche
        const q = Math.max(0.25, Math.round(a.duree * 4) / 4);
        a.duree = place - q < 0.6 ? place : q;
        a.duree = Math.max(0.25, Math.round(a.duree * 4) / 4);
      }
      a.duree = Math.min(a.duree, Math.max(place, 0.05));
    });

    // 2. Couper aux barres de mesure et en valeurs écrites
    const elements = [];
    const poser = (debut, duree, notes) => {
      let t = debut;
      const fin = debut + duree;
      while (t < fin - EPS) {
        const m = mesures.find((x) => x.debut + x.duree > t + EPS) ?? mesures.at(-1);
        const limite = Math.min(fin, Math.max(m.debut + m.duree, t + 0.05));
        const pleine = !notes && Math.abs(t - m.debut) < EPS && Math.abs(limite - m.debut - m.duree) < EPS && m.numero > 0;
        if (pleine) { elements.push({ temps: t, valeur: 4, largeur: m.duree, silence: true, pleine: true }); t = limite; continue; }
        let u = t;
        for (const valeur of decouper(limite - t)) {
          elements.push(notes ? { temps: u, valeur, notes, premier: u === debut } : { temps: u, valeur, silence: true });
          u += valeur;
        }
        t = limite;
      }
    };
    let t = 0;
    for (const a of accords) {
      if (exact && a.debut - t > EPS && surGrille(a.debut - t)) poser(t, a.debut - t, null);
      poser(a.debut, a.duree, a.notes);
      t = a.debut + a.duree;
    }
    if (exact && morceau.longueur - t > EPS && surGrille(morceau.longueur - t)) poser(t, morceau.longueur - t, null);

    // 3. Altérations, par mesure
    const base = armure(quintes);
    let im = -1;
    let memoire = new Map();
    for (const e of elements) {
      const k = mesures.findIndex((m) => m.debut + m.duree > e.temps + EPS);
      if (k !== im) { im = k; memoire = new Map(); }
      if (e.silence) continue;
      e.tetes = e.notes.map((n) => {
        const o = epeler(n.midi, quintes);
        const attendu = memoire.get(o.position) ?? base[o.degre];
        const montrer = e.premier && attendu !== o.alter;
        if (e.premier) memoire.set(o.position, o.alter);
        return { i: n.i, midi: n.midi, doigt: n.doigt, position: o.position, alteration: montrer ? o.alter : null };
      });
      delete e.notes;
    }
    elements.forEach((e, k) => { if (!e.silence) e.liee = !!elements[k + 1]?.tetes && !elements[k + 1].premier; });

    // 4. Ligatures : croches et doubles voisines dans la même pulsation
    let groupe = [];
    const fermer = () => { if (groupe.length > 1) groupe.forEach((e, k) => { e.ligature = { groupe, k }; }); groupe = []; };
    for (const e of elements) {
      const m = mesures.find((x) => x.debut + x.duree > e.temps + EPS) ?? mesures.at(-1);
      const pas = m.den === 8 ? 1.5 : 1;
      // Dans une levée, les temps se comptent depuis la barre de mesure suivante.
      const repere = m.numero === 0 ? m.debut + m.duree - (m.num * 4) / m.den : m.debut;
      const pulsation = `${m.debut}/${Math.floor((e.temps - repere) / pas + EPS)}`;
      if (e.silence || e.valeur >= 1) { fermer(); continue; }
      if (groupe.length && groupe[0].pulsation !== pulsation) fermer();
      e.pulsation = pulsation;
      groupe.push(e);
    }
    fermer();
    portees[main] = elements;
  }
  return { mains, portees };
}

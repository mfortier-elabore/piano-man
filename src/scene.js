// Dessin de la musique sur canvas : notes qui tombent ou portée, avec le clavier au bas.

import { Ambiance } from './ambiance.js';
import { Geant } from './arene.js';
import { armure, estNoire, nomNote } from './musique.js';
import { disposer } from './disposition.js';
import { dessinerMain, lieu, milieu, placer } from './mains.js';

export const COULEURS = {
  D: '#ffb938', G: '#5cc4f2', fond: '#12332f', grille: '#1d4741', ivoire: '#fdf8ea', encre: '#15302c',
  feutre: '#c2303b', juste: '#8be28f', doux: '#9dbab3', ruban: '#ff9be0',
};
const POLICE = "'Baloo 2', sans-serif";
const estBlanche = (m) => !estNoire(m);

function compterBlanches(bas, haut) { let k = 0; for (let m = bas; m <= haut; m++) k += estBlanche(m) ? 1 : 0; return k; }

/** Étendue de clavier affichée : au moins « min » touches blanches, bornée au piano (21 à 108). */
export function etendue(notes, min = 12) {
  let bas = Math.min(...notes.map((n) => n.midi));
  let haut = Math.max(...notes.map((n) => n.midi));
  while (estNoire(bas)) bas -= 1;
  while (estNoire(haut)) haut += 1;
  const blanches = () => compterBlanches(bas, haut);
  const descendre = () => { if (bas > 21) do bas -= 1; while (estNoire(bas)); };
  const monter = () => { if (haut < 108) do haut += 1; while (estNoire(haut)); };
  descendre(); monter();
  while (blanches() < min) { descendre(); if (blanches() < min) monter(); }
  return { bas, haut, blanches: blanches() };
}

export class Scene {
  constructor(canvas, morceau, { vue = 'chute', noms = 'solfege', mains = 'DG', grandes = false, zone = null, teintes = null, monstre = null, points = [], temps = null, mini = true, ambiance = null, montrerMains = 'non' } = {}) {
    // monstre : dessin du monstre d'aventure, montré en grand et en pâle derrière les notes.
    this.geant = monstre ? new Geant(monstre, grandes) : null;
    this.couleurs = { ...COULEURS, ...teintes }; // teintes : couleurs des notes achetées en aventure
    // temps : combien de temps on voit venir ; mini : le petit clavier complet, en haut.
    Object.assign(this, { canvas, morceau, vue, noms, mains, grandes, points, visibles: temps ?? (grandes ? 4 : 6), mini }); // points : notes (0 à 11) marquées d'un point vert sur le clavier
    this.c = canvas.getContext('2d');
    // Petit clavier : l'écran montre exactement ses touches.
    this.zone = zone ? { ...zone, blanches: compterBlanches(zone.bas, zone.haut) } : etendue(morceau.notes.filter((n) => n.main !== 'A'), grandes ? 9 : 14);
    // montrerMains : 'main', 'doigts' ou 'non' ; seules les mains dont toutes les notes ont un doigté sont montrées.
    this.montrerMains = montrerMains;
    this.places = montrerMains === 'non' ? [] : [...mains].map((main) => ({ main, places: placer(morceau.notes, main) })).filter((p) => p.places);
    this.enfoncees = new Map(); // midi → 'juste' | 'fausse' | 'libre'
    this.eclats = [];
    this.fleche = null;
    this.calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.ambiance = Ambiance.pour(ambiance, { calme: this.calme }); // l'effet acheté en aventure
    this.portee = disposer(morceau);
    const durees = Object.values(this.portee.portees).flat().filter((e) => !e.silence).map((e) => e.valeur);
    this.plusCourte = Math.max(0.25, Math.min(1, ...durees));
    this.taille();
  }

  taille() {
    const r = this.canvas.getBoundingClientRect();
    const d = Math.min(window.devicePixelRatio || 1, 2);
    this.L = r.width;
    this.H = r.height;
    this.canvas.width = Math.round(r.width * d);
    this.canvas.height = Math.round(r.height * d);
    this.c.setTransform(d, 0, 0, d, 0, 0);
    const largeur = this.L / this.zone.blanches;
    this.largeur = largeur;
    // La main entière demande un peu de place sous les touches, pour la paume.
    const paume = this.places.length && this.montrerMains === 'main';
    this.hClavier = Math.min(this.H * (this.vue === 'chute' ? 0.3 : 0.24), largeur * (paume ? 3 : 4.2));
    this.yClavier = this.H - this.hClavier - (paume ? Math.min(largeur * 1.4, this.H * 0.17) : 0);
    this.touches = new Map();
    let x = 0;
    for (let m = this.zone.bas; m <= this.zone.haut; m++) {
      if (estNoire(m)) this.touches.set(m, { x: x - largeur * 0.3, l: largeur * 0.6, noire: true });
      else { this.touches.set(m, { x, l: largeur, noire: false }); x += largeur; }
    }
  }

  toucheA(x, y) {
    if (y < this.yClavier || y > this.yClavier + this.hClavier) return null;
    const dans = (noire) => [...this.touches].find(([, t]) => t.noire === noire && x >= t.x && x < t.x + t.l)?.[0] ?? null;
    return (y < this.yClavier + this.hClavier * 0.62 ? dans(true) : null) ?? dans(false);
  }

  enfoncer(midi, resultat) { this.enfoncees.set(midi, resultat); }
  relacher(midi) { this.enfoncees.delete(midi); }

  feter(midi, maintenant) {
    const t = this.touches.get(midi);
    if (t && !this.calme) this.eclats.push({ x: t.x + t.l / 2, debut: maintenant });
  }
  /* ---------- Aventure : le monstre derrière les notes, et le coup critique là où le joueur regarde ---------- */

  /** Centre et taille du monstre : à droite, loin de l'endroit où l'on lit la prochaine note. */
  placeMonstre() {
    const haut = this.yHaut();
    const place = this.yClavier - haut;
    return { x: this.L * 0.74, y: haut + place * 0.52, taille: Math.min(place * 0.78, this.L * 0.34) };
  }

  reagir(geste, maintenant) { this.geant?.reagir(geste, maintenant); }

  assaut(dessin, maintenant) { this.geant?.assaut(dessin, maintenant); }

  /** L'effet part de la touche jouée. */
  critique(midi, maintenant, mot, force = 1, eclats = []) {
    const t = this.touches.get(midi);
    this.geant?.critique(t ? t.x + t.l / 2 : this.L / 2, this.yClavier - 4, maintenant, mot, force, eclats);
  }

  /** Flèche de la touche jouée vers la touche attendue. */
  guider(de, vers, maintenant) { this.fleche = { de, vers, debut: maintenant }; }

  /** aJouer : touches à éclairer avant le départ, en mode au tempo. */
  dessiner(moteur, maintenant, aJouer = null) {
    const { c, L, H } = this;
    c.fillStyle = COULEURS.fond;
    c.fillRect(0, 0, L, H);
    const attendues = aJouer ?? moteur.attendues();
    if (moteur.enAttente) this.attenteDepuis ??= maintenant; else this.attenteDepuis = null;
    // Sur la portée, on laisse lire : la touche ne s'éclaire qu'après trois secondes d'hésitation.
    const aider = aJouer || this.vue === 'chute' || (this.attenteDepuis && maintenant - this.attenteDepuis > 3000);
    if (this.vue === 'chute') { this.ambiance?.dessiner(c, this.cadre(), maintenant); this.geant?.dessiner(this.c, this.placeMonstre(), maintenant, 0.24); this.chute(moteur, maintenant); } else this.partition(moteur, maintenant);
    this.clavier(moteur, aider ? attendues : [], maintenant);
    // Le doigt attend autant que la touche : sinon, on suivrait la main sans lire.
    for (const p of this.places) this.main(p, moteur, aider ? attendues : []);
    if (this.mini) this.apercu();
    if (this.ruban) this.dessinerRuban(maintenant);
    this.effets(maintenant);
  }

  yHaut() { return this.mini ? 44 : 0; }
  cadre() { return { x: 0, y: this.yHaut(), l: this.L, h: this.yClavier - this.yHaut() }; }

  chute(moteur, maintenant) {
    const { c, L, yClavier, morceau } = this;
    const haut = this.yHaut();
    const { visibles } = this;
    // Au tempo, la note se joue sur la ligne et reste visible tant qu'elle peut encore compter, même en retard.
    const retard = moteur.mode === 'tempo' ? Math.min(0.9, Math.max(0.3, (moteur.apresMs * morceau.tempos[0].bpm * moteur.vitesse) / 60000)) : 0;
    const ppb = (yClavier - haut) / (visibles + retard);
    const yLigne = yClavier - retard * ppb;
    const y = (temps) => yLigne - (temps - moteur.pos) * ppb;
    if (retard) { c.fillStyle = COULEURS.grille; c.fillRect(0, yLigne, L, yClavier - yLigne); }
    c.save();
    c.beginPath(); c.rect(0, haut, L, yClavier - haut); c.clip();
    // Colonnes des do, repères pour l'œil
    c.strokeStyle = COULEURS.grille;
    c.lineWidth = 2;
    for (const [m, t] of this.touches) if (m % 12 === 0) { c.beginPath(); c.moveTo(t.x, haut); c.lineTo(t.x, yClavier); c.stroke(); }
    for (const m of morceau.mesures) {
      const ym = y(m.debut);
      if (ym < haut || ym > yClavier) continue;
      c.beginPath(); c.moveTo(0, ym); c.lineTo(L, ym); c.stroke();
    }
    if (retard) { c.fillStyle = COULEURS.ivoire; c.fillRect(0, yLigne - 2, L, 4); }
    const police = this.grandes ? 28 : 22;
    for (const n of moteur.notes) {
      if (n.main === 'A') continue;
      const bas = y(n.debut);
      const sommet = y(n.debut + n.duree);
      if (bas < haut || sommet > yClavier) continue;
      const t = this.touches.get(n.midi);
      if (!t) continue;
      const active = moteur.deLEtudiant(n) || moteur.mode === 'ecoute';
      const x = t.x + 3;
      const l = t.l - 6;
      const h = Math.max(bas - sommet - 4, 10);
      const r = n.main === 'D' ? Math.min(l, h) * 0.3 : 5; // droite arrondie, gauche carrée
      c.globalAlpha = !active ? 0.28 : n.etat === 'manquee' ? 0.35 : 1;
      c.fillStyle = n.etat === 'jouee' ? COULEURS.juste : n.etat === 'ratee' ? COULEURS.feutre : this.couleurs[n.main];
      c.beginPath(); c.roundRect(x, sommet + 2, l, h, r); c.fill();
      if (estNoire(n.midi)) { c.strokeStyle = COULEURS.encre; c.lineWidth = 3; c.stroke(); }
      if (active) {
        c.fillStyle = COULEURS.encre;
        c.textAlign = 'center';
        c.textBaseline = 'alphabetic';
        const pied = Math.min(bas, yClavier) - 15;
        const nom = this.noms === 'aucun' ? '' : nomNote(n.midi, morceau.quintes, this.noms);
        const corps = Math.min(police, l * 0.5);
        if (nom && h > corps) { c.font = `700 ${corps}px ${POLICE}`; c.fillText(nom, x + l / 2, pied); }
        if (n.doigt && h > corps * 3.1) this.doigt(x + l / 2, pied - corps * 1.55, n.doigt, Math.min(corps * 0.72, l * 0.4));
      }
      c.globalAlpha = 1;
    }
    this.accords(moteur, (temps) => ({ x: 14, y: y(temps) - 10 }), haut);
    c.restore();
  }

  doigt(x, y, numero, r) {
    const { c } = this;
    c.fillStyle = COULEURS.encre;
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    c.fillStyle = COULEURS.ivoire;
    c.font = `700 ${r * 1.4}px ${POLICE}`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(numero, x, y + r * 0.12);
    c.textBaseline = 'alphabetic';
  }

  accords(moteur, place, haut) {
    const { c } = this;
    if (this.grandes) return;
    c.font = `700 26px ${POLICE}`;
    c.textAlign = 'left';
    for (const s of this.morceau.symboles ?? []) {
      const p = place(s.temps);
      if (p.x < -80 || p.x > this.L || p.y < haut || p.y > this.yClavier) continue;
      c.fillStyle = COULEURS.ivoire;
      c.fillText(s.symbole, p.x, p.y);
    }
  }

  partition(moteur, maintenant) {
    const { c, L, yClavier, morceau, portee } = this;
    const haut = this.yHaut();
    const place = yClavier - haut;
    const deux = portee.mains.length > 1;
    const sp = Math.min(place / (deux ? 24 : 16), this.grandes ? 26 : 20);
    const police = `${sp * 4}px Bravura`;
    const milieu = haut + place / 2;
    const base = { D: deux ? milieu - sp * 3 : milieu + sp * 2.5, G: deux ? milieu + sp * 6.6 : milieu + sp * 2.5 };
    const ppb = Math.max(sp * 5, (sp * 2.7) / this.plusCourte);
    const alt = armure(morceau.quintes);
    const nbAlt = Math.abs(morceau.quintes);
    const marge = sp * (8.5 + nbAlt);
    const x0 = marge + sp * 7;
    const X = (temps) => x0 + (temps - moteur.pos) * ppb;
    const glyphe = (code, x, y) => c.fillText(String.fromCodePoint(code), x, y);

    c.fillStyle = COULEURS.ivoire;
    c.fillRect(0, haut, L, place);
    this.ambiance?.dessiner(c, this.cadre(), maintenant, true);
    c.fillStyle = 'rgba(255,185,56,.32)';
    c.beginPath(); c.roundRect(x0 - sp * 0.9, haut + 8, sp * 3, place - 16, sp); c.fill();
    this.geant?.dessiner(c, this.placeMonstre(), maintenant, 0.15);
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';

    for (const main of portee.mains) {
      const by = base[main];
      const ligne0 = main === 'D' ? 30 : 18; // mi4 et sol2, lignes du bas
      const Y = (position) => by - ((position - ligne0) * sp) / 2;
      c.strokeStyle = '#7b8c86';
      c.lineWidth = Math.max(1, sp * 0.11);
      for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(0, by - i * sp); c.lineTo(L, by - i * sp); c.stroke(); }

      c.save();
      c.beginPath(); c.rect(marge, haut, L, place); c.clip();
      for (const m of morceau.mesures) {
        const xm = X(m.debut) - sp * 1.1;
        if (m.debut === 0 || xm < 0 || xm > L) continue;
        c.beginPath(); c.moveTo(xm, by); c.lineTo(xm, by - sp * 4); c.stroke();
      }
      const elements = portee.portees[main];
      for (let k = 0; k < elements.length; k++) {
        const e = elements[k];
        const x = X(e.temps);
        if (x < -ppb * 5) continue;
        if (x > L + sp * 4) break;
        if (e.silence) {
          c.font = police;
          c.fillStyle = COULEURS.encre;
          const v = e.valeur;
          const code = v >= 4 ? 0xe4e3 : v >= 2 ? 0xe4e4 : v >= 1 ? 0xe4e5 : v >= 0.5 ? 0xe4e6 : 0xe4e7;
          const xs = e.pleine ? x + (e.largeur * ppb) / 2 - sp * 1.6 : x;
          glyphe(code, xs, by - (v >= 4 ? 3 : 2) * sp);
          if (v === 3 || v === 1.5 || v === 0.75) glyphe(0xe1e7, xs + sp * 1.6, by - sp * 2.5);
          continue;
        }
        this.accordEcrit(e, elements[k + 1], { moteur, main, sp, x, Y, X, ligne0, glyphe, police });
      }
      c.restore();

      c.fillStyle = COULEURS.encre;
      c.font = police;
      if (main === 'D') glyphe(0xe050, sp * 0.7, by - sp); else glyphe(0xe062, sp * 0.7, by - sp * 3);
      const ordre = morceau.quintes > 0 ? [3, 0, 4, 1, 5, 2, 6] : [6, 2, 5, 1, 4, 0, 3];
      const hauteurs = morceau.quintes > 0 ? [38, 35, 39, 36, 33, 37, 34] : [34, 37, 33, 36, 32, 35, 31];
      for (let i = 0; i < nbAlt; i++) {
        if (!alt[ordre[i]]) continue;
        glyphe(morceau.quintes > 0 ? 0xe262 : 0xe260, sp * (4 + i), Y(hauteurs[i] - (main === 'G' ? 14 : 0)));
      }
      const mes = morceau.mesures.filter((m) => m.debut <= moteur.pos + 1e-6).at(-1) ?? morceau.mesures[0];
      const chiffre = (n, y) => [...String(n)].forEach((ch, i) => glyphe(0xe080 + Number(ch), sp * (4.7 + nbAlt + i * 1.7), y));
      chiffre(mes.num, by - sp * 3);
      chiffre(mes.den, by - sp);
    }
    const couleurAccord = c.fillStyle;
    if (!this.grandes) {
      c.font = `700 ${Math.max(24, sp * 1.7)}px ${POLICE}`;
      c.fillStyle = couleurAccord;
      const ya = base[portee.mains[0]] - sp * 8.2;
      for (const s of morceau.symboles ?? []) {
        const x = X(s.temps);
        if (x > marge && x < L) c.fillText(s.symbole, x, Math.max(haut + 28, ya));
      }
    }
  }

  accordEcrit(e, suivant, { moteur, main, sp, x, Y, X, ligne0, glyphe, police }) {
    const { c } = this;
    const etats = e.tetes.map((t) => moteur.notes[t.i]);
    const active = moteur.mode === 'ecoute' || this.mains.includes(main);
    const couleur = (n) => (n.etat === 'jouee' ? '#1f8a4c' : n.etat === 'manquee' ? '#9a6b2f' : active ? COULEURS.encre : '#9fb0aa');
    const positions = e.tetes.map((t) => t.position);
    const mini = Math.min(...positions);
    const maxi = Math.max(...positions);
    const centre = ligne0 + 4;
    const v = e.valeur;
    const largeur = sp * (v >= 4 ? 1.688 : 1.18); // la tête d'une ronde est plus large (mesures de Bravura)

    // Lignes supplémentaires
    c.strokeStyle = '#7b8c86';
    c.lineWidth = Math.max(1, sp * 0.14);
    const trait = (p) => { c.beginPath(); c.moveTo(x - sp * 0.5, Y(p)); c.lineTo(x + largeur + sp * 0.5, Y(p)); c.stroke(); };
    for (let p = ligne0 - 2; p >= mini; p -= 2) trait(p);
    for (let p = ligne0 + 10; p <= maxi; p += 2) trait(p);

    c.font = police;
    e.tetes.forEach((t, k) => {
      c.fillStyle = couleur(etats[k]);
      glyphe(v >= 4 ? 0xe0a2 : v >= 2 ? 0xe0a3 : 0xe0a4, x, Y(t.position));
      if (v === 3 || v === 1.5 || v === 0.75) glyphe(0xe1e7, x + sp * 1.6, Y(t.position) - (t.position % 2 === ligne0 % 2 ? sp / 2 : 0));
      if (t.alteration !== null) glyphe({ '-1': 0xe260, 0: 0xe261, 1: 0xe262 }[t.alteration], x - sp * 1.25, Y(t.position));
      if (e.liee && suivant) {
        const fin = X(suivant.temps);
        const y = Y(t.position) + sp * 0.9;
        c.strokeStyle = c.fillStyle;
        c.lineWidth = sp * 0.16;
        c.beginPath(); c.moveTo(x + sp * 0.8, y); c.quadraticCurveTo((x + fin) / 2 + sp * 0.5, y + sp * 1.1, fin + sp * 0.3, y); c.stroke();
      }
    });

    // Hampe, crochet ou ligature
    const versLeHaut = (el) => {
      const ps = el.tetes.map((t) => t.position);
      return (Math.max(...ps) + Math.min(...ps)) / 2 < centre;
    };
    let sommet = Y(maxi) - sp * 1.1; // point le plus haut, pour poser le doigté au-dessus
    if (v < 4) {
      const lig = e.ligature;
      const groupe = lig?.groupe;
      const haut = groupe ? groupe.filter(versLeHaut).length * 2 >= groupe.length : versLeHaut(e);
      const bout = (el) => { const ps = el.tetes.map((t) => t.position); return haut ? Y(Math.max(...ps)) - sp * 3.5 : Y(Math.min(...ps)) + sp * 3.5; };
      const yb = groupe ? (haut ? Math.min(...groupe.map(bout)) : Math.max(...groupe.map(bout))) : bout(e);
      if (haut) sommet = yb - sp * 0.6;
      const hampe = (xx) => (haut ? xx + largeur - sp * 0.07 : xx + sp * 0.07);
      c.strokeStyle = c.fillStyle = couleur(etats[0]);
      c.lineWidth = sp * 0.14;
      c.beginPath(); c.moveTo(hampe(x), haut ? Y(mini) - sp * 0.15 : Y(maxi) + sp * 0.15); c.lineTo(hampe(x), yb); c.stroke();
      if (groupe) {
        const voisin = groupe[lig.k + 1];
        const ep = sp * 0.5;
        const barre = (de, a, rang) => {
          const y = haut ? yb + rang * sp * 0.75 : yb - ep - rang * sp * 0.75;
          c.fillRect(de - sp * 0.07, y, a - de + sp * 0.14, ep);
        };
        c.fillStyle = COULEURS.encre;
        if (voisin) barre(hampe(x), hampe(X(voisin.temps)), 0);
        if (v < 0.5) {
          const precedent = groupe[lig.k - 1];
          if (voisin && voisin.valeur < 0.5) barre(hampe(x), hampe(X(voisin.temps)), 1);
          else if (!(precedent && precedent.valeur < 0.5)) {
            if (precedent) barre(hampe(x) - sp, hampe(x), 1); else barre(hampe(x), hampe(x) + sp, 1);
          }
        }
      } else if (v < 1) glyphe(v >= 0.5 ? (haut ? 0xe240 : 0xe241) : (haut ? 0xe242 : 0xe243), hampe(x) - sp * 0.07, yb);
    }

    // Nom de la note et doigté, à l'opposé de la hampe
    if (e.premier && active && this.noms !== 'aucun' && e.valeur >= 0.5) {
      c.font = `700 ${sp * 1.25}px ${POLICE}`;
      c.fillStyle = '#3f5f58';
      c.textAlign = 'center';
      const texte = e.tetes.map((t) => nomNote(t.midi, this.morceau.quintes, this.noms)).join(' ');
      c.fillText(texte, x + largeur / 2, Math.max(Y(ligne0) + sp * 2.6, Y(mini) + sp * (versLeHaut(e) ? 2 : 5)));
      c.textAlign = 'left';
    }
    if (e.premier && active && e.tetes.length === 1 && e.tetes[0].doigt) {
      c.font = `600 ${sp * 1.2}px ${POLICE}`;
      c.fillStyle = COULEURS.feutre;
      c.fillText(e.tetes[0].doigt, x + sp * 0.3, Math.min(Y(ligne0 + 8) - sp * 0.9, sommet));
    }
  }

  clavier(moteur, attendues, maintenant) {
    const { c, L, yClavier, hClavier } = this;
    c.fillStyle = COULEURS.feutre;
    c.fillRect(0, yClavier - 5, L, 5);
    const parMidi = new Map(attendues.map((n) => [n.midi, n]));
    const actives = moteur.actives;
    const pouls = this.calme ? 0.8 : 0.78 + 0.22 * Math.sin(maintenant / 190);
    const peindre = (m, t) => {
      const h = t.noire ? hClavier * 0.62 : hClavier;
      const attendue = parMidi.get(m);
      const jouee = this.enfoncees.get(m);
      const accompagne = actives.get(m);
      c.fillStyle = t.noire ? '#20292a' : COULEURS.ivoire;
      const x = t.noire ? t.x : t.x + 1;
      const l = t.noire ? t.l : t.l - 2;
      c.beginPath(); c.roundRect(x, yClavier, l, h, [0, 0, 8, 8]); c.fill();
      let teinte = null;
      let alpha = 1;
      if (attendue) { teinte = this.couleurs[attendue.main]; alpha = pouls; }
      else if (jouee === 'juste') teinte = COULEURS.juste;
      else if (accompagne && accompagne.main !== 'A') { teinte = this.couleurs[accompagne.main]; alpha = 0.55; }
      else if (jouee) teinte = '#b9c4bf';
      if (teinte) {
        c.globalAlpha = alpha;
        c.fillStyle = teinte;
        c.beginPath(); c.roundRect(x, yClavier, l, h, [0, 0, 8, 8]); c.fill();
        c.globalAlpha = 1;
      }
      const centre = x + l / 2;
      if (this.points.includes(m % 12)) {
        c.fillStyle = t.noire ? COULEURS.juste : '#1f8a4c';
        c.beginPath(); c.arc(centre, yClavier + h * (t.noire ? 0.82 : 0.72), Math.min(7, l * 0.2), 0, 7); c.fill();
      }
      if (attendue?.doigt && !this.places.some((p) => p.main === attendue.main)) this.doigt(centre, yClavier + h - Math.min(l * 0.36, 26) - 8, attendue.doigt, Math.min(l * 0.36, 26));
      else if (!t.noire && this.noms !== 'aucun' && (this.vue === 'chute' || m % 12 === 0)) {
        c.fillStyle = m === 60 ? COULEURS.feutre : '#6d7f79';
        c.font = `600 ${Math.min(22, l * 0.38)}px ${POLICE}`;
        c.textAlign = 'center';
        c.fillText(nomNote(m, 0, this.noms === 'deux' ? 'solfege' : this.noms), centre, yClavier + h - 12);
      }
    };
    for (const [m, t] of this.touches) if (!t.noire) peindre(m, t);
    for (const [m, t] of this.touches) if (t.noire) peindre(m, t);
  }

  /* ---------- Les mains sur le clavier ---------- */

  /** Une main à sa place, le doigt attendu en rouge ; avant un déplacement, la même main en pâle à sa prochaine place. */
  main({ main, places }, moteur, attendues) {
    const { c, largeur: l, yClavier, hClavier } = this;
    const entiere = this.montrerMains === 'main';
    const { bouts, part, suivante } = lieu(places, moteur.pos);
    const origine = milieu(this.zone.bas) - 0.5;
    const creux = entiere ? [0.9, 0.5, 0.42, 0.48, 0.62] : [0.8, 0.72, 0.68, 0.7, 0.76];
    const poser = (b, d) => {
      const y = (noire) => hClavier * (noire ? 0.36 : creux[d]);
      return { x: (b.x - origine) * l, y: yClavier + y(b.noire) + (b.versNoire === undefined ? 0 : (y(b.versNoire) - y(b.noire)) * part) };
    };
    const enBas = (b) => part < 0.05 && b.midi !== null && (this.enfoncees.has(b.midi) || moteur.actives.get(b.midi)?.main === main);
    const prochaines = attendues.length ? attendues : [];
    const attendu = (b) => part < 0.05 && b.midi !== null && prochaines.some((n) => n.main === main && n.midi === b.midi);
    const points = bouts.map((b, d) => { const p = poser(b, d); if (enBas(b)) p.y += l * 0.08; return p; });
    if (suivante) {
      const la = suivante.map(poser);
      if (entiere) this.calque(la, main, 0.3); else la.forEach((p, d) => { c.globalAlpha = 0.4; this.bout(p, d, false); c.globalAlpha = 1; });
    }
    if (entiere) this.calque(points, main, 0.82);
    points.forEach((p, d) => {
      const actif = enBas(bouts[d]) || attendu(bouts[d]);
      const cote = main === 'D' ? 1 : -1;
      this.bout(entiere ? { x: p.x + (d ? 0 : l * 0.12 * cote), y: p.y + l * (d ? 0.56 : 0.5) } : p, d, actif, entiere);
    });
  }

  /** La main est transparente d'un seul tenant : elle est peinte à part, puis posée. */
  calque(points, main, alpha) {
    const { c, canvas, L, yClavier } = this;
    this.feuille ??= document.createElement('canvas');
    const f = this.feuille;
    const d = canvas.width / L;
    // Seulement la bande du clavier : la tablette repeint cette feuille à chaque image.
    const haut = Math.floor(yClavier * d);
    const h = canvas.height - haut;
    if (f.width !== canvas.width || f.height !== h) { f.width = canvas.width; f.height = h; }
    const g = f.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, f.width, f.height);
    if (main === 'D') g.setTransform(d, 0, 0, d, 0, -haut); else g.setTransform(-d, 0, 0, d, f.width, -haut);
    dessinerMain(g, main === 'D' ? points : points.map((p) => ({ x: L - p.x, y: p.y })), this.largeur);
    c.save(); c.globalAlpha = alpha; c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(f, 0, haut); c.restore();
  }

  /** Numéro d'un doigt. Sans la main, le pouce est plus large et rose, pour qu'on le reconnaisse. */
  bout({ x, y }, d, actif, surMain = false) {
    const { c, largeur: l } = this;
    const r = l * (actif ? 0.27 : surMain ? 0.17 : 0.22);
    const pouce = !d && !surMain;
    c.fillStyle = actif ? COULEURS.feutre : pouce ? '#ff9b7a' : COULEURS.encre;
    c.beginPath();
    if (pouce) c.roundRect(x - r * 1.45, y - r, r * 2.9, r * 2, r); else c.arc(x, y, r, 0, 7);
    c.fill();
    if (actif || pouce) { c.strokeStyle = actif ? COULEURS.ivoire : COULEURS.encre; c.lineWidth = 3; c.stroke(); }
    c.fillStyle = pouce && !actif ? COULEURS.encre : COULEURS.ivoire;
    c.font = `800 ${r * 1.35}px ${POLICE}`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(d + 1, x, y + r * 0.1);
    c.textBaseline = 'alphabetic';
  }

  /** Ruban de lumière drapé sur le haut des touches, où il ne cache ni nom ni doigté : les derniers liens, et le brin tendu vers la prochaine note. */
  dessinerRuban(maintenant) {
    const { c, yClavier, hClavier } = this;
    const { liens, brins } = this.ruban;
    const centre = (m) => { const t = this.touches.get(m); return t ? t.x + t.l / 2 : null; };
    const arc = (de, vers, alpha, epais) => {
      const [a, b] = [centre(de), centre(vers)];
      if (a === null || b === null) return;
      const y = yClavier + 10;
      const creux = Math.min(hClavier * 0.42, 22 + Math.abs(b - a) * 0.2);
      c.lineCap = 'round';
      // Un bord foncé garde le ruban lisible sur la partition claire.
      for (const [couleur, l] of [[COULEURS.encre, epais + 5], [COULEURS.ruban, epais]]) {
        c.globalAlpha = alpha;
        c.strokeStyle = couleur;
        c.lineWidth = l;
        c.beginPath(); c.moveTo(a, y); c.quadraticCurveTo((a + b) / 2, y + creux * 2, b, y); c.stroke();
      }
    };
    liens.forEach((l, k) => {
      const rang = liens.length - 1 - k; // 0 : le plus récent
      if (rang > 3 || brins.some((b) => (b.de === l.de && b.vers === l.vers) || (b.de === l.vers && b.vers === l.de))) return;
      const neuf = this.calme ? 0 : Math.max(0, 1 - (maintenant - l.quand) / 300);
      arc(l.de, l.vers, 0.95 * 0.62 ** rang, 9 + neuf * 7);
    });
    c.setLineDash([3, 13]);
    for (const b of brins) arc(b.de, b.vers, 0.75, 5);
    c.setLineDash([]);
    c.globalAlpha = 1;
  }

  /** Clavier complet en miniature : où se trouve la zone affichée. */
  apercu() {
    const { c, L } = this;
    const l = Math.min(420, L * 0.5);
    const x0 = (L - l) / 2;
    const w = l / 52;
    c.fillStyle = COULEURS.encre;
    c.fillRect(0, 0, L, this.yHaut());
    let i = 0;
    for (let m = 21; m <= 108; m++) {
      if (estNoire(m)) continue;
      const dedans = m >= this.zone.bas && m <= this.zone.haut;
      c.fillStyle = dedans ? COULEURS.ivoire : '#49635d';
      c.fillRect(x0 + i * w, 10, w - 1, 24);
      i += 1;
    }
    i = 0;
    c.fillStyle = COULEURS.encre;
    for (let m = 21; m <= 108; m++) { if (estNoire(m)) c.fillRect(x0 + i * w - w * 0.3, 10, w * 0.6, 14); else i += 1; }
    c.fillStyle = COULEURS.feutre; // do du milieu
    c.beginPath(); c.arc(x0 + 23.5 * w - 0.5, 29, 3, 0, 7); c.fill();
  }

  effets(maintenant) {
    const { c, yClavier } = this;
    this.geant?.dessinerCoups(c, this.placeMonstre(), this.L, maintenant);
    this.eclats = this.eclats.filter((e) => maintenant - e.debut < 450);
    for (const e of this.eclats) {
      const p = (maintenant - e.debut) / 450;
      c.strokeStyle = COULEURS.juste;
      c.globalAlpha = 1 - p;
      c.lineWidth = 5 * (1 - p) + 1;
      c.beginPath(); c.arc(e.x, yClavier - 6, 14 + p * 46, Math.PI, 0); c.stroke();
      c.globalAlpha = 1;
    }
    const f = this.fleche;
    if (!f) return;
    const age = maintenant - f.debut;
    if (age > 1300) { this.fleche = null; return; }
    const x = (m) => { const t = this.touches.get(m); return t ? t.x + t.l / 2 : m < this.zone.bas ? 30 : this.L - 30; };
    const a = x(f.de);
    let b = x(f.vers);
    if (Math.abs(b - a) < 60) b = a + Math.sign(f.vers - f.de) * 60;
    const y = yClavier - 34;
    const s = Math.sign(b - a);
    c.globalAlpha = age > 1000 ? (1300 - age) / 300 : 1;
    c.lineCap = 'round';
    for (const [couleur, epais] of [[COULEURS.encre, 20], [COULEURS.ivoire, 11]]) {
      c.strokeStyle = couleur;
      c.lineWidth = epais;
      c.beginPath();
      c.moveTo(a, y); c.lineTo(b, y);
      c.moveTo(b - s * 22, y - 20); c.lineTo(b, y); c.lineTo(b - s * 22, y + 20);
      c.stroke();
    }
    c.globalAlpha = 1;
  }
}


// Dessin de la musique sur canvas : notes qui tombent ou portée, avec le clavier au bas.

import { armure, estNoire, nomNote } from './musique.js';
import { disposer } from './disposition.js';

export const COULEURS = {
  D: '#ffb938', G: '#5cc4f2', fond: '#12332f', grille: '#1d4741', ivoire: '#fdf8ea', encre: '#15302c',
  feutre: '#c2303b', juste: '#8be28f', doux: '#9dbab3',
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
  constructor(canvas, morceau, { vue = 'chute', noms = 'solfege', mains = 'DG', grandes = false, zone = null, teintes = null, monstre = null } = {}) {
    // monstre : dessin du monstre d'aventure, montré en grand et en pâle derrière les notes.
    this.bete = monstre ? { dessin: monstre, geste: null, fin: null } : null;
    this.critiques = [];
    this.couleurs = { ...COULEURS, ...teintes }; // teintes : couleurs des notes achetées en aventure
    Object.assign(this, { canvas, morceau, vue, noms, mains, grandes });
    this.c = canvas.getContext('2d');
    // Petit clavier : l'écran montre exactement ses touches.
    this.zone = zone ? { ...zone, blanches: compterBlanches(zone.bas, zone.haut) } : etendue(morceau.notes.filter((n) => n.main !== 'A'), grandes ? 9 : 14);
    this.enfoncees = new Map(); // midi → 'juste' | 'fausse' | 'libre'
    this.eclats = [];
    this.fleche = null;
    this.calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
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
    this.hClavier = Math.min(this.H * (this.vue === 'chute' ? 0.3 : 0.24), largeur * 4.2);
    this.yClavier = this.H - this.hClavier;
    this.touches = new Map();
    let x = 0;
    for (let m = this.zone.bas; m <= this.zone.haut; m++) {
      if (estNoire(m)) this.touches.set(m, { x: x - largeur * 0.3, l: largeur * 0.6, noire: true });
      else { this.touches.set(m, { x, l: largeur, noire: false }); x += largeur; }
    }
  }

  toucheA(x, y) {
    if (y < this.yClavier) return null;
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

  /** Le monstre encaisse ('touche', 'critique'), riposte ('riposte'), tombe ('vaincu') ou se sauve ('fuite'). */
  reagir(geste, maintenant) {
    if (!this.bete) return;
    if (geste === 'vaincu' || geste === 'fuite') { this.bete.fin = { geste, debut: maintenant }; return; }
    // Jamais plus de trois éclairs par seconde : un coup critique trop rapproché devient un coup ordinaire.
    const eclair = geste === 'critique' && maintenant - (this.bete.eclair ?? -1e9) >= 350;
    if (eclair) this.bete.eclair = maintenant;
    this.bete.geste = { geste: geste === 'critique' && !eclair ? 'touche' : geste, debut: maintenant };
  }

  monstre(maintenant, pale) {
    const { c, bete } = this;
    if (!bete) return;
    const { x, y, taille } = this.placeMonstre();
    let [dx, dy, echelle, alpha, tourne, lueur] = [0, 0, 1, pale, 0, 0];
    const g = bete.geste;
    const duree = { touche: 200, critique: 420, riposte: 380 }[g?.geste];
    if (g && maintenant - g.debut < duree && !this.calme) {
      const p = Math.max(0, (maintenant - g.debut) / duree);
      const retour = 1 - p;
      if (g.geste === 'touche') dx = Math.sin(p * Math.PI * 4) * 7 * retour;
      else if (g.geste === 'critique') { dx = 34 * retour + Math.sin(p * Math.PI * 6) * 9 * retour; echelle = 1 - 0.1 * retour; alpha = pale + 0.3 * retour; lueur = retour; }
      else { dx = -60 * Math.sin(p * Math.PI); dy = 26 * Math.sin(p * Math.PI); echelle = 1 + 0.22 * Math.sin(p * Math.PI); alpha = pale + 0.25 * Math.sin(p * Math.PI); }
    }
    if (bete.fin) {
      const p = Math.min(1, Math.max(0, (maintenant - bete.fin.debut) / 900));
      if (p >= 1) return;
      alpha *= 1 - p;
      if (!this.calme && bete.fin.geste === 'vaincu') { tourne = p * 1.6; echelle *= 1 - 0.5 * p; dy += p * 60; }
      if (!this.calme && bete.fin.geste === 'fuite') dx += p * this.L * 0.3;
    }
    c.save();
    c.translate(x + dx, y + dy);
    if (lueur > 0) {
      const halo = c.createRadialGradient(0, 0, taille * 0.1, 0, 0, taille * 0.75);
      halo.addColorStop(0, `rgba(255,205,90,${0.42 * lueur})`);
      halo.addColorStop(1, 'rgba(255,205,90,0)');
      c.fillStyle = halo;
      c.fillRect(-taille, -taille, taille * 2, taille * 2);
    }
    c.rotate(tourne);
    c.scale(echelle, echelle);
    c.globalAlpha = alpha;
    c.font = `${taille}px sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#000';
    c.fillText(bete.dessin, 0, 0);
    c.restore();
  }

  /** Coup critique : éclats autour de la touche jouée, le mot juste au-dessus, puis un trait de lumière file vers le monstre. force : 1 à 5, quand les coups critiques se suivent. */
  critique(midi, maintenant, mot, force = 1) {
    const t = this.touches.get(midi);
    const x = t ? t.x + t.l / 2 : this.L / 2;
    if (this.calme) { this.critiques.push({ x, debut: maintenant, mot, force: 1, fixe: true }); return; }
    this.critiques.push({ x, debut: maintenant, mot, force: Math.min(5, Math.max(1, force)), arrive: false });
    if (this.critiques.length > 6) this.critiques.shift();
  }

  coupsCritiques(maintenant) {
    const { c, yClavier, L } = this;
    const DUREE = 750;
    const VOL = 240; // temps que met le trait de lumière à rejoindre le monstre
    this.critiques = this.critiques.filter((k) => maintenant - k.debut < DUREE);
    for (const k of this.critiques) {
      const age = Math.max(0, maintenant - k.debut); // le coup peut être daté d'un instant après le début de l'image
      const p = age / DUREE;
      const y = yClavier - 4;
      if (!k.fixe) {
        // Éclats dorés autour de la touche.
        const rayons = 6 + k.force * 2;
        const e = Math.min(1, age / 320);
        c.strokeStyle = '#ffd05a';
        c.lineCap = 'round';
        c.lineWidth = 5 * (1 - e) + 1;
        c.globalAlpha = 1 - e;
        c.beginPath();
        for (let i = 0; i < rayons; i++) {
          const a = Math.PI + ((i + 0.5) / rayons) * Math.PI;
          const [r1, r2] = [18 + e * 30, 34 + e * (60 + k.force * 14)];
          c.moveTo(k.x + Math.cos(a) * r1, y + Math.sin(a) * r1);
          c.lineTo(k.x + Math.cos(a) * r2, y + Math.sin(a) * r2);
        }
        c.stroke();
        c.beginPath(); c.arc(k.x, y, 12 + e * (50 + k.force * 8), Math.PI, 0); c.stroke();
        // Trait de lumière vers le monstre.
        if (this.bete && age < VOL) {
          const m = this.placeMonstre();
          const v = age / VOL;
          const [px, py] = [k.x + (m.x - k.x) * v, y + (m.y - y) * v - Math.sin(v * Math.PI) * 40];
          const q = Math.max(0, v - 0.18);
          const [qx, qy] = [k.x + (m.x - k.x) * q, y + (m.y - y) * q - Math.sin(q * Math.PI) * 40];
          c.globalAlpha = 0.9;
          c.lineWidth = 7;
          c.beginPath(); c.moveTo(qx, qy); c.lineTo(px, py); c.stroke();
          c.fillStyle = '#fff3c4';
          c.beginPath(); c.arc(px, py, 7, 0, Math.PI * 2); c.fill();
        } else if (this.bete && !k.arrive) { k.arrive = true; this.reagir('critique', maintenant); }
      }
      // Le mot, juste au-dessus de la ligne de jeu : il grossit d'un coup, puis s'efface.
      const pop = k.fixe ? 1 : age < 120 ? 0.6 + (age / 120) * 0.65 : 1.25 - Math.min(1, (age - 120) / 160) * 0.25;
      const corps = (this.grandes ? 30 : 26) + k.force * 2;
      c.globalAlpha = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4;
      c.font = `800 ${corps * pop}px 'Baloo 2', sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      const demi = c.measureText(k.mot).width / 2;
      const tx = Math.min(L - demi - 10, Math.max(demi + 10, k.x));
      const ty = yClavier - 30 - (k.fixe ? 0 : p * 22);
      c.lineJoin = 'round';
      c.lineWidth = 5;
      c.strokeStyle = COULEURS.encre;
      c.strokeText(k.mot, tx, ty);
      c.fillStyle = '#ffd05a';
      c.fillText(k.mot, tx, ty);
      c.globalAlpha = 1;
    }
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
    if (this.vue === 'chute') { this.monstre(maintenant, 0.24); this.chute(moteur, maintenant); } else this.partition(moteur, maintenant);
    this.clavier(moteur, aider ? attendues : [], maintenant);
    this.apercu();
    this.effets(maintenant);
  }

  yHaut() { return 44; }

  chute(moteur, maintenant) {
    const { c, L, yClavier, morceau } = this;
    const haut = this.yHaut();
    const visibles = this.grandes ? 4 : 6;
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
      c.fillStyle = n.etat === 'jouee' ? COULEURS.juste : this.couleurs[n.main];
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
    c.fillStyle = 'rgba(255,185,56,.32)';
    c.beginPath(); c.roundRect(x0 - sp * 0.9, haut + 8, sp * 3, place - 16, sp); c.fill();
    this.monstre(maintenant, 0.15);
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
      if (attendue?.doigt) this.doigt(centre, yClavier + h - Math.min(l * 0.36, 26) - 8, attendue.doigt, Math.min(l * 0.36, 26));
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
    this.coupsCritiques(maintenant);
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


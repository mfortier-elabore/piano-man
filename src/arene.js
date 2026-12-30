// L'arène du mode aventure, partagée par l'écran de jeu et l'écran de chant : le bandeau du héros et du monstre,
// et le grand monstre pâle derrière les notes. Les règles du combat sont dans aventure.js.

import { ELEMENTS, imageDe, imageDuDessin, portrait, vignettes } from './aventure.js';
import { ECLATS, Eclats } from './eclats.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ENCRE = '#15302c';
const GESTES = ['touche', 'special', 'esquive', 'riposte', 'rate', 'garde'];

/**
 * Les places du tas d'or, dans l'ordre où les pièces tombent : le tas s'élargit et monte en même temps, plus haut au
 * milieu. rang : trois rangées, du fond vers l'avant. Une pièce a un peu de travers, comme dans un vrai tas.
 */
const PLACES = [0, 1, 2].flatMap((rang) => [-3, -2, -1, 0, 1, 2, 3].flatMap((k) => Array.from({ length: 9 }, (_, etage) => {
  const ecart = k + (rang === 1 ? 0.5 : 0);
  const travers = ((rang * 7 + (k + 3) * 5 + etage * 11) % 7) - 3;
  return { x: 64 + ecart * 15 + travers * 0.7, y: 42 + rang * 5 - etage * 4.2, z: rang * 100 + etage, cout: etage + Math.abs(ecart) * 2.3 + (rang === 1 ? 0 : 0.8), penche: travers * 1.6 };
}))).sort((a, b) => a.cout - b.cout).slice(0, 48);
const PIECE = '<g><path d="M-10 0v4a10 4 0 0 0 20 0v-4z" fill="#b8740c"/><path d="M-6 3.2v4M-2 4v4M2 4v4M6 3.2v4" stroke="#8a5205" stroke-width=".9"/><ellipse rx="10" ry="4" fill="#ffc93c"/><ellipse rx="7" ry="2.5" fill="#f0a81e"/><path d="M-7.5-1.4A8.6 3.2 0 0 1 1-3.1" fill="none" stroke="#fff3bf" stroke-width="1.3" stroke-linecap="round"/></g>';

/** Un monstre peut avoir sa propre image, même s'il partage le dessin d'un autre. */
const imageDuMonstre = (m) => m.image ?? imageDe(m.dessin);

/** Bandeau : le héros, la ligne de vie et le monstre. aventure : voir LecteurMorceau. */
export class Arene {
  static html(aventure, profil) {
    return aventure ? `<div class="arene" hidden><b class="heros"><i class="avatar">${esc(profil.avatar)}</i><small>${vignettes(aventure.attirail)}</small></b>${aventure.gagner ? '<svg class="tas" viewBox="0 0 128 62" aria-hidden="true"></svg><output class="or-combat" aria-live="off"></output>' : ''}
        <em class="mot"></em><div class="vie" role="img"><i></i></div><span>${esc(aventure.monstre.nom)}${ELEMENTS[aventure.monstre.faiblesse] ? ` <i class="crainte" title="Craint ${ELEMENTS[aventure.monstre.faiblesse][1]}">${ELEMENTS[aventure.monstre.faiblesse][0]}</i>` : ''}</span><b class="monstre">${imageDuMonstre(aventure.monstre) ? `<img src="${imageDuMonstre(aventure.monstre)}" alt="">` : esc(aventure.monstre.dessin)}</b></div>` : '';
  }

  /** Les deux pointages d'un duel, contre un fantôme ou un joueur en direct. */
  static pointage(aventure, profil) {
    const { avatar = '', nom = '', direct } = aventure?.fantome ?? {};
    return aventure ? `<p class="pointage" hidden><span><b>${esc(profil.avatar)}</b> <i data-moi>0</i></span><span>${direct ? '🔗' : '👻'} <b>${esc(avatar)}</b> ${esc(nom)} <i data-lui>0</i></span></p>` : '';
  }

  /** La phrase qui dit qui a gagné contre le fantôme. */
  static issueDuel(nom, moi, lui, { gagne, or }) {
    return gagne ? `<p class="promotion">👻 Tu bats le fantôme de ${esc(nom)} : ${moi} contre ${lui} !${or ? ` <b>💰 +${or}</b>` : ''}</p>`
      : `<p class="prochain">👻 Le fantôme de ${esc(nom)} garde l’avantage : ${lui} contre ${moi}.</p>`;
  }

  constructor(racine, aventure) {
    this.el = racine.querySelector('.arene');
    this.aventure = aventure;
    this.combat = null;
    // Une image qui ne se charge pas laisse la place au dessin.
    this.el?.querySelector('.monstre img')?.addEventListener('error', (e) => e.target.replaceWith(aventure.monstre.dessin));
  }

  $(s) { return this.el.querySelector(s); }

  /** Remet le bandeau à neuf pour ce combat ; le cache si combat est null. mesurer() → { etoiles, vitesse } : où en est la partie, pour compter l'or. */
  preparer(combat, mesurer = null) {
    Object.assign(this, { combat, mesurer, or: 0 });
    this.el.hidden = !combat;
    this.el.className = `arene ${combat?.feroce ? 'feroce' : ''}`;
    // Avant la première note : ce que le monstre craint, et si les notes du héros ont cet élément.
    const crainte = ELEMENTS[this.aventure.monstre.faiblesse];
    const faible = !!combat?.feroce && !!combat.pouvoirs.faiblesse;
    this.el.classList.toggle('faible', faible);
    this.$('.mot').textContent = !combat || !crainte ? '' : faible ? `${crainte[0]} Point faible !` : `Craint ${crainte[0]}`;
    this.$('.mot').dataset.genre = faible ? 'special' : '';
    this.el.querySelectorAll('.degats').forEach((u) => u.remove());
    this.calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.montrerVie();
  }

  /** Combat doux : la vie du monstre. Combat féroce : la ligne part du centre et penche vers celui qui perd. */
  montrerVie() {
    const { vie = 1, equilibre = 0, feroce = false } = this.combat ?? {};
    const barre = this.$('.vie i');
    this.compterOr();
    if (!feroce) {
      Object.assign(barre.style, { left: '', width: `${vie * 100}%` });
      this.$('.vie').setAttribute('aria-label', `Vie du monstre : ${Math.round(vie * 100)} %`);
      return;
    }
    Object.assign(barre.style, { left: `${50 + Math.min(0, equilibre) * 50}%`, width: `${Math.abs(equilibre) * 50}%` });
    barre.classList.toggle('recule', equilibre < 0);
    this.$('.vie').setAttribute('aria-label', equilibre < 0 ? `Le monstre a l’avantage : ${Math.round(-equilibre * 100)} %` : `Tu as l’avantage : ${Math.round(equilibre * 100)} %`);
  }

  /** Ce qui s'empile est ce que le héros recevra : l'or de la partie, si elle finissait avec ces notes-là. */
  compterOr(etoiles = null) {
    const compte = this.$('.or-combat');
    if (!compte) return;
    if (!this.combat || !this.mesurer) { this.empiler(0); compte.textContent = ''; return; }
    const { feroce } = this.combat;
    const m = this.mesurer();
    const plafond = this.aventure.prevoir(3, feroce, m.vitesse, m.exigence);
    this.or = this.aventure.prevoir(etoiles ?? m.etoiles, feroce, m.vitesse, m.exigence);
    const prime = this.aventure.prime?.(feroce) ?? 0;
    compte.textContent = [plafond ? `💰 ${this.or}` : prime ? '' : 'Or déjà gagné', prime ? `🎯 +${prime}` : ''].filter(Boolean).join(' · ');
    // Une pièce dessinée par pièce d'or tant qu'il y a la place, sinon le tas se remplit en proportion.
    this.empiler(plafond <= PLACES.length ? this.or : Math.ceil((this.or / plafond) * PLACES.length));
  }

  /** Dessine un tas de tant de pièces. */
  empiler(combien) {
    const tas = this.$('.tas');
    if (!tas) return;
    const pieces = Math.min(PLACES.length, combien);
    if (tas.childElementCount > pieces) tas.replaceChildren();
    // Seules les nouvelles pièces tombent ; chacune se glisse devant celles du fond et sur celles du dessous.
    for (let i = tas.childElementCount; i < pieces; i += 1) {
      const { x, y, z, penche } = PLACES[i];
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('transform', `translate(${x} ${y}) rotate(${penche})`);
      g.dataset.z = z;
      g.innerHTML = PIECE;
      tas.insertBefore(g, [...tas.children].find((e) => Number(e.dataset.z) > z) ?? null);
    }
  }

  /** Relance une petite animation : touche, special, esquive, riposte ou rate. */
  animer(geste, mot = '') {
    this.el.classList.remove(...GESTES);
    void this.el.offsetWidth;
    this.el.classList.add(geste);
    const serie = this.combat.serie >= 3 ? ` ×${this.combat.serie}` : '';
    this.$('.mot').textContent = mot ? `${mot}${serie}` : '';
    // « 🐭 arrête le coup ! » : l'image du compagnon plutôt que son dessin.
    const [aide] = mot.split(' ');
    if (imageDuDessin(aide)) {
      this.$('.mot').textContent = `${mot.slice(aide.length)}${serie}`;
      this.$('.mot').prepend(Object.assign(new Image(), { src: imageDuDessin(aide), alt: '' }));
    }
    this.$('.mot').dataset.genre = geste;
  }

  /** Le monstre riposte, sauf si le compagnon s'interpose ou relève le héros. faute : ce qui a causé le coup. */
  riposter(faute) {
    const { feroce, aide } = this.combat;
    const { pare = '🐾', releve = '🐾' } = this.aventure.aides ?? {};
    this.animer(!feroce ? 'esquive' : aide === 'pare' ? 'garde' : 'riposte', !feroce ? '' : aide === 'pare' ? `${pare} arrête le coup !` : aide === 'releve' ? `${releve} te relève !` : faute);
  }

  /** Fait monter un chiffre de dégâts au-dessus du monstre, ou du héros quand le monstre riposte. */
  degats(nombre, cible, fort = false) {
    if (this.calme) return;
    const u = document.createElement('u');
    u.className = `degats ${cible} ${fort ? 'fort' : ''}`;
    u.textContent = `-${nombre}`;
    // Les chiffres ne tombent pas tous au même endroit.
    u.style.marginInline = `${Math.round(Math.random() * 36 - 18)}px`;
    u.addEventListener('animationend', () => u.remove());
    this.el.append(u);
    while (this.el.querySelectorAll('.degats').length > 8) this.$('.degats').remove();
  }

  /** Le héros n'a plus de vie. Renvoie la phrase à montrer. */
  perdre() {
    this.el.classList.add('defaite');
    this.$('.mot').textContent = '';
    const { dessin, nom } = this.aventure.monstre;
    return `<p class="butin">${portrait(dessin)} ${esc(nom)} a gagné cette fois…${this.orPerdu()}</p>`;
  }

  /** Le monstre repart avec l'or du tas : on le dit, et le tas disparaît. */
  orPerdu() {
    const { or } = this;
    this.empiler(0);
    if (this.$('.or-combat')) this.$('.or-combat').textContent = '';
    return or ? ` <span>Il garde les ${or} pièces d’or. Bats-le pour les avoir !</span>` : '';
  }

  /** Fin du morceau : le monstre tombe et laisse son or, ou se sauve s'il n'y a aucune étoile. Renvoie ce qu'il faut montrer.
   * trace : celle du combat, pour le fantôme. duel() : ce qu'un duel ajoute, une fois le butin rangé. */
  finir(etoiles, { trace = null, duel = () => '' } = {}) {
    this.el.classList.remove(...GESTES);
    this.$('.mot').textContent = '';
    if (!etoiles) { this.el.classList.add('fuite'); return `<p class="butin">Le monstre s’est sauvé…${this.orPerdu()}</p>`; }
    const valeur = Math.max(etoiles, this.mesurer?.().etoiles ?? 0);
    this.combat.achever();
    this.montrerVie();
    this.compterOr(valeur);
    this.el.classList.add('vaincu');
    const { monstre, suivant, gagner, bourse } = this.aventure;
    const { or, monte, tresor, libere, missions = [], geant = '' } = gagner(valeur, this.combat.feroce, trace);
    const ajout = duel();
    return `<p class="butin">${portrait(monstre.dessin)} battu !${or ? ` <b>💰 +${or}</b>` : ''}${or ? '' : ' <span>Tu le connais bien : joue-le plus vite, ou essaie un morceau plus difficile.</span>'}${this.combat.meilleure >= 8 ? ` <span>Série de ${this.combat.meilleure}</span>` : ''}</p>
      ${libere ? `<p class="promotion">🏆 ${esc(libere.nom)} est libérée ! <b>+${libere.or}</b></p>` : ''}
      ${missions.map((m) => `<p class="tresor-rare mission">📜 ${esc(m.nom)} <b>+${m.or}</b></p>`).join('')}
      ${tresor ? `<p class="tresor-rare">💎 Trésor rare : ${esc(tresor.nom)} ! <b>+${tresor.or}</b></p>` : ''}
      ${monte ? `<p class="promotion">${esc(monte.dessin)} Te voilà ${esc(monte.nom)} !</p>` : ''}
      ${ajout}${bourse ? `<p class="butin bourse-finale">Dans ta bourse : 💰 ${bourse()}${geant ? ` <span>${esc(geant)}</span>` : ''}</p>` : ''}${suivant ? `<p class="prochain">Prochain monstre : ${esc(suivant.dessin)} ${esc(suivant.nom)}</p>` : ''}`;
  }
}

/** Le grand monstre pâle, dessiné sur la toile derrière les notes, et l'éclat des coups critiques. */
export class Geant {
  constructor(dessin, grand = false) {
    Object.assign(this, { dessin, grand, geste: null, fin: null, critiques: [], image: null });
    const source = imageDe(dessin);
    if (source) { const i = new Image(); i.addEventListener('load', () => { this.image = i; }); i.src = source; }
    this.calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.eclats = new Eclats(this.calme);
  }

  /** Le compagnon fond sur le monstre. */
  assaut(dessin, maintenant) { this.eclats.lancer({ genre: 'assaut', dessin }, maintenant); }

  /** Le monstre encaisse ('touche', 'critique'), riposte ('riposte'), tombe ('vaincu') ou se sauve ('fuite'). Renvoie true si c'est un éclair. */
  reagir(geste, maintenant) {
    if (geste === 'vaincu' || geste === 'fuite') { this.fin = { geste, debut: maintenant }; return false; }
    // Jamais plus de trois éclairs par seconde : un coup critique trop rapproché devient un coup ordinaire.
    const eclair = geste === 'critique' && maintenant - (this.eclair ?? -1e9) >= 350;
    if (eclair) this.eclair = maintenant;
    this.geste = { geste: geste === 'critique' && !eclair ? 'touche' : geste, debut: maintenant };
    return eclair;
  }

  /** place : { x, y, taille }, le centre et la taille. pale : de 0 à 1, pour laisser lire les notes par-dessus. */
  dessiner(c, { x, y, taille }, maintenant, pale) {
    this.corps(c, { x, y, taille }, maintenant, pale);
    this.eclats.dessiner(c, { x, y, taille }, maintenant, false);
  }

  corps(c, { x, y, taille }, maintenant, pale) {
    let [dx, dy, echelle, alpha, tourne, lueur] = [0, 0, 1, pale, 0, 0];
    const g = this.geste;
    const duree = { touche: 200, critique: 420, riposte: 380 }[g?.geste];
    if (g && maintenant - g.debut < duree && !this.calme) {
      const p = Math.max(0, (maintenant - g.debut) / duree);
      const retour = 1 - p;
      if (g.geste === 'touche') dx = Math.sin(p * Math.PI * 4) * 7 * retour;
      else if (g.geste === 'critique') { dx = 34 * retour + Math.sin(p * Math.PI * 6) * 9 * retour; echelle = 1 - 0.1 * retour; alpha = pale + 0.3 * retour; lueur = retour; }
      else { dx = -60 * Math.sin(p * Math.PI); dy = 26 * Math.sin(p * Math.PI); echelle = 1 + 0.22 * Math.sin(p * Math.PI); alpha = pale + 0.25 * Math.sin(p * Math.PI); }
    }
    if (this.fin) {
      const p = Math.min(1, Math.max(0, (maintenant - this.fin.debut) / 900));
      if (p >= 1) return;
      alpha *= 1 - p;
      if (!this.calme && this.fin.geste === 'vaincu') { tourne = p * 1.6; echelle *= 1 - 0.5 * p; dy += p * 60; }
      if (!this.calme && this.fin.geste === 'fuite') dx += p * taille * 0.9;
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
    if (this.image) {
      // L'image tient dans le carré du dessin, sans être déformée.
      const k = (taille * 1.15) / Math.max(this.image.width, this.image.height);
      c.drawImage(this.image, (-this.image.width * k) / 2, (-this.image.height * k) / 2, this.image.width * k, this.image.height * k);
    } else c.fillText(this.dessin, 0, 0);
    c.restore();
  }

  /** Coup critique : éclats autour de la note, le mot juste au-dessus, puis un trait de lumière file vers le monstre. force : 1 à 5, quand les coups critiques se suivent. eclats : les effets de l'attirail, qui éclatent quand le trait arrive. */
  critique(x, y, maintenant, mot, force = 1, eclats = []) {
    if (this.calme) { for (const e of eclats) this.eclats.lancer(e, maintenant); this.critiques.push({ x, y, debut: maintenant, mot, force: 1, fixe: true }); return; }
    this.critiques.push({ x, y, debut: maintenant, mot, force: Math.min(5, Math.max(1, force)), arrive: false, eclats });
    if (this.critiques.length > 6) this.critiques.shift();
  }

  /** À dessiner par-dessus les notes. m : place du monstre. L : largeur de l'écran. */
  dessinerCoups(c, m, L, maintenant) {
    const DUREE = 750;
    const VOL = 240; // temps que met le trait de lumière à rejoindre le monstre
    this.eclats.dessiner(c, m, maintenant, true);
    this.critiques = this.critiques.filter((k) => maintenant - k.debut < DUREE);
    for (const k of this.critiques) {
      const age = Math.max(0, maintenant - k.debut); // le coup peut être daté d'un instant après le début de l'image
      const p = age / DUREE;
      const { y } = k;
      if (!k.fixe) {
        // Éclats dorés autour de la note.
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
        if (age < VOL) {
          const v = age / VOL;
          const [px, py] = [k.x + (m.x - k.x) * v, y + (m.y - y) * v - Math.sin(v * Math.PI) * 40];
          const q = Math.max(0, v - 0.18);
          const [qx, qy] = [k.x + (m.x - k.x) * q, y + (m.y - y) * q - Math.sin(q * Math.PI) * 40];
          c.globalAlpha = 0.9;
          c.lineWidth = 7;
          c.beginPath(); c.moveTo(qx, qy); c.lineTo(px, py); c.stroke();
          c.fillStyle = '#fff3c4';
          c.beginPath(); c.arc(px, py, 7, 0, Math.PI * 2); c.fill();
        } else if (!k.arrive) {
          k.arrive = true;
          // L'éclair du monstre et la foudre ne font qu'un : la même limite de trois par seconde vaut pour les deux.
          const eclair = this.reagir('critique', maintenant);
          for (const e of k.eclats) if (eclair || !ECLATS[e.genre].eclair) this.eclats.lancer(e, maintenant);
        }
      }
      // Le mot, juste au-dessus de la ligne de jeu : il grossit d'un coup, puis s'efface.
      const pop = k.fixe ? 1 : age < 120 ? 0.6 + (age / 120) * 0.65 : 1.25 - Math.min(1, (age - 120) / 160) * 0.25;
      const corps = (this.grand ? 30 : 26) + k.force * 2;
      c.globalAlpha = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4;
      c.font = `800 ${corps * pop}px 'Baloo 2', sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      const demi = c.measureText(k.mot).width / 2;
      const tx = Math.min(L - demi - 10, Math.max(demi + 10, k.x));
      const ty = Math.max(corps + 6, y - 26) - (k.fixe ? 0 : p * 22);
      c.lineJoin = 'round';
      c.lineWidth = 5;
      c.strokeStyle = ENCRE;
      c.strokeText(k.mot, tx, ty);
      c.fillStyle = '#ffd05a';
      c.fillText(k.mot, tx, ty);
      c.globalAlpha = 1;
    }
  }
}

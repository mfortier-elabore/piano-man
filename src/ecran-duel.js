// Écran du duel d'improvisation à deux, au même piano. Il reprend celui du combat contre le boss (ecran-boss.js) ;
// les règles sont dans duel-impro.js. Joueur 0 : le profil ouvert ; joueur 1 : son rival.

import { EcranBoss } from './ecran-boss.js';
import { MARGE_REPRISE } from './boss-impro.js';
import { DuelImpro } from './duel-impro.js';
import { ICONES } from './dessins.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const RETARD_MS = 210; // une note reste sur la ligne tant qu'elle peut encore compter
const MAINS = ['D', 'G']; // la couleur des notes de chaque joueur
const JUGEMENTS = { fort: ['special', 'Superbe !'], accord: ['touche', 'Oui !'], sure: ['touche', 'Bien'], passage: ['touche', 'De passage'], faux: ['rate', 'Ça glisse…'], vite: ['rate', 'Trop vite !'], varie: ['rate', 'Déjà entendu !'] };
const mesures = (n) => `${n} mesure${n > 1 ? 's' : ''}`;

/** Les options de EcranBoss, et : rival { id, nom, avatar }, rivaux (ceux qu'on peut choisir), surRival(id). */
export class EcranDuel extends EcranBoss {
  creerCombat() { return new DuelImpro(this.grille, { signaler: (e) => this.reagir(e) }); }

  get joueurs() { return [this.profil, this.rival]; }

  bandeau() { return { monstre: { dessin: this.rival.avatar, nom: this.rival.nom, faiblesse: null }, attirail: [] }; }

  camp() { return this.joueurs.map((j) => `<div class="joueur-duel"><b>${esc(j.avatar)}</b><span>${esc(j.nom)}</span></div>`).join(''); }

  monter() {
    super.monter();
    this.$el.classList.add('duel-a-deux');
    this.$el.addEventListener('change', (e) => { if (e.target.name === 'rival') this.surRival(e.target.value); }, { signal: this.ecouteurs.signal });
  }

  /** Ce que la scène dessine : l'impro monte vers la reprise, dans la couleur de celui qui l'a inventée. */
  moteur(pos) {
    const { combat, oreille } = this;
    const { phase, auteur } = combat;
    const { parade } = combat.echange;
    const fini = combat.gagne !== null;
    const motif = phase === 'impro' ? combat.apercuDefi() : combat.attendues;
    const visibles = fini ? [] : motif.filter((n, i) => !oreille || (phase !== 'impro' && (!i || n.faite)));
    const etat = (n) => (n.faite ? 'jouee' : phase === 'parade' && pos > parade.debut + n.t + MARGE_REPRISE ? 'manquee' : 'attente');
    return {
      pos, notes: visibles.map((n) => ({ midi: n.midi, debut: parade.debut + n.t, duree: n.duree, main: MAINS[auteur], etat: etat(n) })),
      actives: new Map(), mode: 'tempo', apresMs: RETARD_MS, vitesse: 1, enAttente: false,
      deLEtudiant: () => true, attendues: () => (fini ? [] : this.aJouer(pos)),
    };
  }

  inviter() {
    const { oreille, combat } = this;
    const [moi, lui] = this.joueurs;
    const debut = combat.index === 0;
    const auteur = this.joueurs[combat.auteur];
    this.montrerVoile(`<div class="depart">
      <p>${esc(auteur.avatar)} ${esc(auteur.nom)} ${debut ? 'commence' : 'reprend'} : joue une note.</p>
      <ol><li><b>Invente</b> un air. Les notes de l’accord <i class="accord"></i> et les <i class="sure"></i> sonnent bien.</li><li><b>Changez de place</b> pendant le décompte.</li><li>L’autre <b>rejoue</b> l’air sur les mêmes accords, puis invente à son tour.</li></ol>
      ${debut ? `<label>${esc(moi.avatar)} ${esc(moi.nom)} contre <select name="rival" aria-label="Ton rival">${this.rivaux.map((r) => `<option value="${esc(r.id)}" ${r.id === lui.id ? 'selected' : ''}>${esc(r.avatar)} ${esc(r.nom)}</option>`).join('')}</select></label>` : ''}
      <div class="choix" role="group" aria-label="Comment rejouer">
        <button data-a="allumees" aria-pressed="${!oreille}">💡<span>Touches allumées</span></button><button data-a="oreille" aria-pressed="${oreille}">👂<span>À l’oreille</span></button></div></div>`);
    this.invite = true;
    this.montrerJoueur();
    this.arene.montrerVie();
    this.afficher();
  }

  montrerJoueur() {
    const { joueur } = this.combat;
    this.$el.dataset.joueur = joueur;
    this.racine.querySelectorAll('.joueur-duel').forEach((e, i) => e.classList.toggle('actif', i === joueur));
  }

  get preparation() { return `À ${this.joueurs[this.combat.joueur].nom} de jouer…`; }

  montrerPhase({ phase, echange }) {
    const { combat } = this;
    const { nom } = this.joueurs[combat.joueur];
    this.$el.dataset.phase = phase;
    this.montrerJoueur();
    this.annoncer({ impro: `${nom} invente : ${mesures(echange.impro.mesures)} !`, souffle: this.preparation, parade: combat.motif.length ? `${nom} rejoue${this.oreille ? ' à l’oreille' : ''} !` : 'Rien à rejouer…' }[phase]);
    const reste = combat.index < combat.echanges.length - 1;
    this.$('.ensuite').textContent = { souffle: 'Changez de place !', parade: reste ? `Ensuite, ${nom} invente` : 'Dernière reprise !' }[phase] ?? '';
    this.scene.points = phase === 'impro' ? this.grille.sures : [];
    this.montrerPuissance();
  }

  reagir(e) {
    const { arene, combat } = this;
    // Les effets du bandeau vont au joueur de gauche ou à celui de droite.
    const cible = (joueur) => (joueur ? '' : 'heros');
    switch (e.type) {
      case 'phase': this.montrerPhase(e); break;
      case 'juste': arene.animer('touche', e.decalee ? 'Bonne note, décalée' : 'Oui !'); break;
      case 'faux': arene.animer('rate', 'Raté…'); break;
      case 'note': arene.animer(...JUGEMENTS[e.esquive ?? e.genre ?? 'faux']); this.montrerPuissance(); break;
      case 'combo': arene.animer('special', 'Combo ! Motif repris'); break;
      case 'invention':
        if (!e.notes) arene.animer('rate', 'Pas d’air à rejouer…'); else arene.animer('special', e.valeur >= 1 ? 'Défi géant !' : 'Défi lancé !');
        arene.montrerVie();
        break;
      case 'reprise':
        if (e.parfaite) arene.animer('garde', 'Reprise parfaite !');
        else { arene.animer('rate', e.part > 0 ? 'Repris en partie' : 'Raté…'); arene.degats(Math.round((1 - e.part) * 30), cible(1 - combat.auteur), e.part < 0.5); }
        arene.montrerVie();
        break;
      case 'fin': this.conclure(e.gagne); break;
      default:
    }
  }

  conclure(gagne) {
    this.arene.montrerVie();
    const gagnant = gagne === 'egalite' ? null : this.joueurs[gagne ? 0 : 1];
    this.$('.annonce').textContent = gagnant ? `${gagnant.nom} gagne !` : 'Égalité !';
    this.$('.ensuite').textContent = '';
    this.$el.dataset.phase = 'fin';
    this.scene.points = [];
    this.racine.querySelectorAll('.joueur-duel').forEach((e, i) => e.classList.toggle('actif', !gagnant || this.joueurs[i] === gagnant));
    this.seance.allerA(this.combat.finale, performance.now());
    this.seance.finir = 0;
    this.afficher();
  }

  montrerResultat() {
    const { gagne } = this.combat;
    const gagnant = gagne === 'egalite' ? null : this.joueurs[gagne ? 0 : 1];
    this.son.bravo();
    this.montrerVoile(`<div class="resultat"><p class="butin">${gagnant ? `🏆 ${esc(gagnant.avatar)} ${esc(gagnant.nom)} remporte le duel !` : '🤝 Égalité : personne ne cède !'}</p>
      <div class="rang"><button class="ligne" data-a="fini">Retour</button><button class="ligne" data-a="rejouer">${ICONES.reprendre}<span>Revanche</span></button></div></div>`);
    this.afficher();
  }
}

// Écran du duel d'improvisation à deux, au même piano. Il reprend celui du combat contre le boss (ecran-boss.js) ;
// les règles sont dans duel-impro.js. Joueur 0 : le profil ouvert ; joueur 1 : son rival.

import { EcranBoss, TROP_PROCHE, tableau } from './ecran-boss.js';
import { TEXTES } from './juge-impro.js';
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
    if (combat.echange.solo && !fini) {
      const { impro } = combat.echange;
      const premier = phase === 'impro' ? combat.jouees : combat.premier;
      return this.enSolo(pos, [...this.monterNotes(pos, impro, premier, MAINS[auteur]), ...(phase === 'impro' || phase === 'souffle' ? [] : this.monterNotes(pos, parade, combat.jouees, MAINS[1 - auteur]))]);
    }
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
      <ol><li><b>Invente</b> un air. Les notes de l’accord <i class="accord"></i> et les <i class="sure"></i> sonnent bien.</li><li><b>Changez de place</b> pendant le décompte.</li><li>L’autre <b>rejoue</b> l’air sur les mêmes accords.</li><li>Manche <b>solo</b> : chacun improvise, le meilleur solo l’emporte !</li></ol>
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
    if (phase !== 'verdict') this.$('.verdict').hidden = true;
    if (echange.solo) {
      this.annoncer({ souffle: this.preparation, verdict: '' }[phase] ?? `Solo de ${nom} : ${mesures(echange.impro.mesures)} !`);
      this.$('.ensuite').textContent = { souffle: 'Changez de place !', verdict: '' }[phase] ?? 'Libre ! Le meilleur solo l’emporte';
      this.scene.points = combat.libre ? this.grille.sures : [];
      this.montrerPuissance();
      return;
    }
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
      case 'note':
        if (e.plaque && !e.esquive) { arene.animer('special', `${e.plaque} !`); this.montrerPuissance(); break; }
        if (e.solo) { if (e.genre) arene.animer('touche', { fort: 'Oui !', accord: 'Bien !' }[e.genre] ?? ''); break; }
        arene.animer(...JUGEMENTS[e.esquive ?? e.genre ?? 'faux']); this.montrerPuissance(); break;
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
      case 'verdict': {
        this.solos.push(e);
        const ecart = Math.abs(e.notes[0] - e.notes[1]);
        const perdant = 1 - e.gagnant;
        this.montrerVerdict(tableau(
          e.gagnant === null ? 'Égalité !' : `${esc(this.joueurs[e.gagnant].nom)} gagne de ${ecart} points !`,
          this.joueurs.map((j, i) => ({ dessin: esc(j.avatar), nom: esc(j.nom), note: e.notes[i], bonus: e.bonus[i], gagne: e.gagnant === i })),
          e.gagnant === null ? [TROP_PROCHE] : [TEXTES.force[e.raison]?.replace(/^Tes/, 'Ses').replace(/^Ton/, 'Son').replace(/^Ta/, 'Sa').replace(/^Tu as une idée, et tu la fais/, 'Son idée revient et sait'), `💡 ${esc(this.joueurs[perdant].nom)} : ${TEXTES.conseil[e.conseils[perdant]].toLowerCase()}.`],
        ));
        if (e.gagnant !== null) { arene.animer('special', 'Le meilleur solo !'); arene.degats(ecart, cible(perdant), true); }
        arene.montrerVie();
        break;
      }
      case 'fin': this.conclure(e.gagne); break;
      default:
    }
  }

  conclure(gagne) {
    this.arene.montrerVie();
    const gagnant = gagne === 'egalite' ? null : this.joueurs[gagne ? 0 : 1];
    this.$('.verdict').hidden = true;
    this.$('.annonce').textContent = gagnant ? `${gagnant.nom} gagne !` : 'Égalité !';
    this.$('.ensuite').textContent = '';
    this.$el.dataset.phase = 'fin';
    this.scene.points = [];
    this.racine.querySelectorAll('.joueur-duel').forEach((e, i) => e.classList.toggle('actif', !gagnant || this.joueurs[i] === gagnant));
    this.seance.allerA(this.combat.finale, performance.now());
    this.seance.finir = 0;
    this.afficher();
  }

  bilan() {
    const { equilibre, gagne } = this.combat;
    const avance = Math.round(Math.abs(equilibre) * 100);
    const gagnes = (j) => this.solos.filter((s) => s.gagnant === j).length;
    const [moi, lui] = this.joueurs.map((j) => esc(j.nom));
    return `<p class="bilan">${gagne === 'egalite' ? '' : avance >= 100 ? 'Victoire totale<br>' : `Gagné avec ${avance} % d’avance<br>`}Solos : ${moi} ${gagnes(0)}, ${lui} ${gagnes(1)}${gagnes(null) ? `, égalité ${gagnes(null)}` : ''}</p>`;
  }

  montrerResultat() {
    const { gagne } = this.combat;
    const gagnant = gagne === 'egalite' ? null : this.joueurs[gagne ? 0 : 1];
    this.son.bravo();
    this.montrerVoile(`<div class="resultat"><p class="butin">${gagnant ? `🏆 ${esc(gagnant.avatar)} ${esc(gagnant.nom)} remporte le duel !` : '🤝 Égalité : personne ne cède !'}</p>
      ${this.bilan()}
      <div class="rang"><button class="ligne" data-a="fini">Retour</button><button class="ligne" data-a="rejouer">${ICONES.reprendre}<span>Revanche</span></button></div></div>`);
    this.afficher();
  }
}

/**
 * Liaison directe entre deux appareils de la famille, pour jouer à deux en même temps.
 * Les notes vont d'un appareil à l'autre sans passer par un serveur (WebRTC).
 *
 * La mise en relation se fait en trois textes, portés par la synchronisation familiale :
 *   l'hôte      : offre = await lien.inviter()
 *   l'invité    : reponse = await lien.accepter(offre)
 *   l'hôte      : await lien.conclure(reponse)
 *
 * Le seul service extérieur est ci-dessous : il dit à chaque appareil son adresse sur Internet.
 * Il n'est contacté qu'au moment où une partie en direct est lancée ou acceptée, et il ne reçoit
 * ni note, ni nom, ni code familial. Vider cette liste le retire : la liaison ne marche alors
 * plus qu'entre deux appareils du même réseau.
 */
import { ecrire, lire, Horloge } from './liaison.js';

export const SERVEURS = [{ urls: 'stun:stun.l.google.com:19302' }];
const ATTENTE_ADRESSES_MS = 4000;
const BATTEMENT_MS = 2000;
const TAILLE_OFFRE_MAX = 20000;

/** Attend que l'appareil ait trouvé ses adresses, sans attendre indéfiniment un serveur muet. */
function adressesTrouvees(pc) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((fini) => {
    const minuterie = setTimeout(fini, ATTENTE_ADRESSES_MS);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') { clearTimeout(minuterie); fini(); }
    });
  });
}

const texteValide = (t, type) => {
  if (typeof t !== 'string' || t.length > TAILLE_OFFRE_MAX) return null;
  try {
    const d = JSON.parse(t);
    return d?.type === type && typeof d.sdp === 'string' ? { type, sdp: d.sdp } : null;
  } catch { return null; }
};

/**
 * Événements : 'ouvert', 'message' (detail : le message lu, voir liaison.js), 'ferme'.
 * `maintenant` donne l'heure locale en millisecondes ; `horloge.commune()` la ramène à celle de l'hôte.
 */
export class Lien extends EventTarget {
  constructor({ hote, serveurs = SERVEURS, maintenant = () => performance.now() } = {}) {
    super();
    this.hote = !!hote;
    this.maintenant = maintenant;
    this.horloge = new Horloge(this.hote);
    this.pc = new RTCPeerConnection({ iceServers: serveurs });
    this.canal = null;
    this.ferme = false;
    this.pc.addEventListener('connectionstatechange', () => {
      if (['failed', 'closed', 'disconnected'].includes(this.pc.connectionState)) this.fermer();
    });
    if (!this.hote) this.pc.addEventListener('datachannel', (e) => this.brancher(e.channel));
  }

  get ouvert() { return this.canal?.readyState === 'open'; }

  /** L'heure commune aux deux appareils, celle de l'hôte. */
  heure() { return this.horloge.commune(this.maintenant()); }

  brancher(canal) {
    this.canal = canal;
    canal.addEventListener('open', () => {
      this.battre();
      this.battement = setInterval(() => this.battre(), BATTEMENT_MS);
      this.dispatchEvent(new Event('ouvert'));
    });
    canal.addEventListener('close', () => this.fermer());
    canal.addEventListener('message', (e) => this.recevoir(e.data));
  }

  battre() { if (!this.hote) this.envoyer(['h', this.maintenant()]); }

  recevoir(texte) {
    const m = lire(texte);
    if (!m) return;
    if (m[0] === 'h') { if (this.hote) this.envoyer(['H', m[1], this.maintenant()]); return; }
    if (m[0] === 'H') { this.horloge.mesurer(m[1], m[2], this.maintenant()); return; }
    this.dispatchEvent(new CustomEvent('message', { detail: m }));
  }

  envoyer(message) {
    if (!this.ouvert) return false;
    this.canal.send(ecrire(message));
    return true;
  }

  async inviter() {
    // Sans retransmission : une note en retard ne sert plus à rien, mieux vaut la suivante.
    this.brancher(this.pc.createDataChannel('jeu', { ordered: false, maxRetransmits: 2 }));
    await this.pc.setLocalDescription(await this.pc.createOffer());
    await adressesTrouvees(this.pc);
    return JSON.stringify(this.pc.localDescription);
  }

  async accepter(offre) {
    const d = texteValide(offre, 'offer');
    if (!d) throw new Error('Invitation illisible');
    await this.pc.setRemoteDescription(d);
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    await adressesTrouvees(this.pc);
    return JSON.stringify(this.pc.localDescription);
  }

  async conclure(reponse) {
    const d = texteValide(reponse, 'answer');
    if (!d) throw new Error('Réponse illisible');
    await this.pc.setRemoteDescription(d);
  }

  fermer() {
    if (this.ferme) return;
    this.ferme = true;
    clearInterval(this.battement);
    try { this.canal?.close(); } catch { /* déjà fermé */ }
    try { this.pc.close(); } catch { /* déjà fermé */ }
    this.dispatchEvent(new Event('ferme'));
  }
}

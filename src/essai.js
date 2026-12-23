// Garder un essai de chant pour améliorer l'application. Seulement si la personne coche la case, une fois à la fois.
// Le fichier est créé sur l'appareil et n'est envoyé nulle part. Il contient la voix : il ne va jamais dans le dépôt public.

import { VERSION } from './version.js';

/** Enregistre le micro déjà ouvert. finir() rend { debut, type, son } ou null. */
export function enregistrer(flux) {
  if (!globalThis.MediaRecorder) return null;
  const morceaux = [];
  const appareil = new MediaRecorder(flux, { audioBitsPerSecond: 128000 });
  let debut = performance.now();
  appareil.onstart = () => { debut = performance.now(); };
  appareil.ondataavailable = (e) => { if (e.data.size) morceaux.push(e.data); };
  const fini = new Promise((ok) => { appareil.onstop = ok; appareil.onerror = ok; });
  appareil.start(1000);
  return {
    async finir() {
      if (appareil.state !== 'inactive') appareil.stop();
      await fini;
      const son = new Blob(morceaux, { type: appareil.mimeType });
      return son.size ? { debut, type: appareil.mimeType, son } : null;
    },
    oublier() { if (appareil.state !== 'inactive') appareil.stop(); morceaux.length = 0; },
  };
}

const enTexte = (son) => new Promise((ok, non) => { const l = new FileReader(); l.onload = () => ok(l.result.split(',')[1]); l.onerror = non; l.readAsDataURL(son); });
const rond = (x, n) => (x === null ? null : Math.round(x * 10 ** n) / 10 ** n);

/** Contenu du fichier : aucun nom, ni de la personne, ni de ses écouteurs. zero : début de la musique, sur l'horloge de performance.now(). */
export async function composerEssai({ prise, zero, trames, micro, ...details }) {
  return {
    format: 'piano-man-essai', numero: 1, version: VERSION, navigateur: navigator.userAgent, ...details, micro,
    trames: trames.map((f) => [Math.round(f.t), rond(f.midi, 2), rond(f.clarte, 2), rond(f.niveau, 1)]),
    son: prise && { type: prise.type, debut: Math.round(prise.debut - zero), donnees: await enTexte(prise.son) },
  };
}

export function telecharger(contenu, nom) {
  const lien = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([JSON.stringify(contenu)], { type: 'application/json' })), download: `${nom}.json` });
  lien.click();
  setTimeout(() => URL.revokeObjectURL(lien.href), 10000);
}

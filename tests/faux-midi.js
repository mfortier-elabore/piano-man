// Faux piano injecté dans la page : remplace Web MIDI, sans matériel.
(() => {
  const { nom = 'CASIO USB-MIDI', avecSortie = true, nomSortie = nom } = window.clavierEssai ?? {};
  const entree = { id: 'e1', name: nom, state: 'connected', type: 'input', onmidimessage: null };
  const envois = [];
  const sortie = { id: 's1', name: nomSortie, state: 'connected', type: 'output', send: (d) => envois.push({ d: [...d], t: performance.now() }) };
  const acces = { inputs: new Map([['e1', entree]]), outputs: new Map(avecSortie ? [['s1', sortie]] : []), onstatechange: null };
  navigator.requestMIDIAccess = async () => acces;
  const message = (...data) => entree.onmidimessage?.({ data: new Uint8Array(data), timeStamp: performance.now() });
  window.fauxPiano = {
    envois,
    enfoncer: (m, canal = 1, force = 80) => message(0x90 | (canal - 1), m, force),
    relacher: (m, canal = 1) => message(0x80 | (canal - 1), m, 0),
    pedale: (valeur, canal = 1) => message(0xb0 | (canal - 1), 64, valeur),
    brancher(oui) {
      entree.state = sortie.state = oui ? 'connected' : 'disconnected';
      acces.onstatechange?.();
    },
  };
})();

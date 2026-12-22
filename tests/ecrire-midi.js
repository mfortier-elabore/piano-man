// Fabrique un fichier MIDI pour les tests. pistes : [{ nom, canal, notes: [{ midi, debut, duree }] }]
export function ecrireMidi(pistes, { bpm = 120, num = 4, ppq = 480 } = {}) {
  const vlq = (n) => { const o = [n & 127]; while ((n >>= 7)) o.unshift((n & 127) | 128); return o; };
  const u32 = (n) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  const bloc = (o) => [0x4d, 0x54, 0x72, 0x6b, ...u32(o.length), ...o];
  const us = Math.round(6e7 / bpm);
  const tete = bloc([0, 0xff, 0x51, 3, us >> 16, (us >> 8) & 255, us & 255, 0, 0xff, 0x58, 4, num, 2, 24, 8, 0, 0xff, 0x2f, 0]);
  const corps = pistes.flatMap(({ nom, canal, notes }) => {
    const ev = notes.flatMap((n) => [
      { t: Math.round(n.debut * ppq), d: [0x90 | canal, n.midi, 80], o: 1 },
      { t: Math.round((n.debut + n.duree) * ppq), d: [0x90 | canal, n.midi, 0], o: 0 },
    ]).sort((a, b) => a.t - b.t || a.o - b.o);
    let t = 0;
    let statut = 0;
    const octets = [0, 0xff, 3, nom.length, ...[...nom].map((c) => c.charCodeAt(0))];
    for (const e of ev) {
      octets.push(...vlq(e.t - t), ...(e.d[0] === statut ? e.d.slice(1) : e.d)); // statut courant omis
      statut = e.d[0];
      t = e.t;
    }
    return bloc([...octets, 0, 0xff, 0x2f, 0]);
  });
  return new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, pistes.length + 1, ppq >> 8, ppq & 255, ...tete, ...corps]).buffer;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { caler, lireFichier, preparer, ranger, separerMains, signature } from '../src/importation.js';
import { proposerRoles } from '../src/fichier-midi.js';
import { canonique, TAILLE_MAX, verifier } from '../src/synchro.js';
import { ecrireMidi } from './ecrire-midi.js';

const air = (n, ecart = 1 / 3) => [{ nom: 'Piano', canal: 0, notes: Array.from({ length: n }, (_, i) => ({ midi: 60 + (i % 12), debut: i * ecart, duree: ecart })) }];
const fichier = (nom, octets) => new File([new Uint8Array(octets)], nom);

test('un MIDI importé peut être partagé et garde qui l’a ajouté', async () => {
  const { lu, titre } = await lireFichier(fichier('Mon_bel_air.mid', ecrireMidi(air(30))));
  assert.equal(titre, 'Mon bel air');
  const m = preparer(lu, proposerRoles(lu.pistes), { titre, dossier: 'Films', par: 'Léa' });
  assert.deepEqual([m.titre, m.dossier, m.par, m.horsPartage, m.notes.length], ['Mon bel air', 'Films', 'Léa', undefined, 30]);
  assert.ok(m.notes.every((n, i) => Math.abs(n.debut - i / 3) < 0.002 && String(n.debut).length <= 8));
  assert.deepEqual(verifier('morceau', m.id, canonique(m)), JSON.parse(canonique(m)));
});

test('le même fichier est reconnu, un autre ne l’est pas ; trop gros : gardé, mais signalé', async () => {
  const lire = async (pistes) => (await lireFichier(fichier('a.mid', ecrireMidi(pistes)))).lu;
  assert.equal(signature(await lire(air(30))), signature(await lire(air(30))));
  assert.notEqual(signature(await lire(air(30))), signature(await lire(air(31))));
  const gros = preparer(await lire(air(16000, 0.1)), ['DG'], { titre: 'Symphonie' });
  assert.ok(gros.horsPartage && canonique(gros).length > TAILLE_MAX);
});

test('rangement par dossier, puis par titre', () => {
  const m = (titre, dossier) => ({ titre, dossier });
  assert.deepEqual(ranger([m('B', 'Films'), m('Air 10'), m('Air 2'), m('A', 'Films'), m('C', 'Danse')]).map(([d, l]) => [d, ...l.map((x) => x.titre)]),
    [['', 'Air 2', 'Air 10'], ['Danse', 'C'], ['Films', 'A', 'B']]);
  assert.deepEqual(ranger([]), [['', []]]);
});

test('deux mains sur une piste : la frontière suit la musique, chaque main reste jouable', () => {
  const n = (debut, midi) => ({ debut, midi, duree: 1 });
  // Mélodie qui descend sous le do du milieu, puis accompagnement qui monte au-dessus.
  const grave = [0, 1, 2, 3].flatMap((t) => [n(t, 36), n(t, 43), n(t, 55 + (t % 2) * 2), n(t, 59)]);
  const aigu = [8, 9, 10, 11].flatMap((t) => [n(t, 60), n(t, 64), n(t, 67), n(t, 79), n(t, 84)]);
  const { D, G } = separerMains([...grave, ...aigu]);
  assert.deepEqual([...new Set(G.map((x) => x.midi))].sort((a, b) => a - b), [36, 43, 60, 64, 67]);
  assert.ok(D.every((x) => (x.debut < 8 ? x.midi >= 55 : x.midi >= 79)));
  assert.equal(D.length + G.length, grave.length + aigu.length);
  assert.equal(separerMains([n(0, 57), n(1, 64)]).G.length, 0, 'une mélodie seule reste à droite');
});

test('jeu presque en mesure : recalé ; interprétation libre : intacte', () => {
  const n = (debut) => ({ debut, midi: 60, duree: 0.5 });
  assert.deepEqual(caler([n(0.02), n(0.47), n(1.35)]).map((x) => x.debut), [0, 0.5, 4 / 3]);
  const libre = [0.1, 0.62, 1.17, 1.9].map(n);
  assert.equal(caler(libre), libre);
});

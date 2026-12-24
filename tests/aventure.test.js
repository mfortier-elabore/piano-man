import test from 'node:test';
import assert from 'node:assert/strict';
import { Combat, MONSTRES, OR_PAR_ETOILE, OR_REJOUER, SERIE_SPECIALE, activer, butin, fusionnerHeros, heros, monstreDe, rang } from '../src/aventure.js';
import { fusionner, canonique } from '../src/synchro.js';

const joueur = (h) => ({ id: 'a', nom: 'Léa', avatar: '🦊', lecons: {}, morceaux: {}, ...(h ? { heros: h } : {}) });
const JOUR = 86400000;
const MIDI = new Date(2026, 11, 24, 12).getTime();

test('monstre : toujours le même pour un morceau, plus coriace avec le niveau', () => {
  assert.deepEqual(monstreDe('clair', 1), monstreDe('clair', 1));
  for (const n of [1, 2, 3]) assert.ok(MONSTRES[n - 1].some(([d]) => d === monstreDe('joie', n).dessin));
  assert.ok(MONSTRES[0].some(([d]) => d === monstreDe('imp-x', undefined).dessin));
  assert.ok(MONSTRES[2].some(([d]) => d === monstreDe('x', 9).dessin));
});

test('combat : la vie descend avec les bonnes notes, une série donne un coup spécial, une fausse note la casse', () => {
  const c = new Combat(16);
  for (let i = 1; i < SERIE_SPECIALE; i++) assert.equal(c.coup(), false);
  assert.equal(c.coup(), true);
  assert.equal(c.vie, 0.5);
  c.coup();
  c.esquive();
  for (let i = 1; i < SERIE_SPECIALE; i++) assert.equal(c.coup(), false);
  assert.equal(c.vie, 0);
  assert.equal(new Combat(0).vie, 1);
});

test('butin : rien sans le mode, chaque nouvelle étoile rapporte, rejouer rapporte un peu une fois par jour', () => {
  const p = joueur();
  assert.deepEqual(butin(p, 'clair', 3, 0, MIDI), { or: 0, monte: null });
  assert.equal(p.heros, undefined);
  activer(p, true, MIDI);
  assert.equal(butin(p, 'clair', 0, 0, MIDI).or, 0);
  assert.equal(butin(p, 'clair', 2, 0, MIDI).or, 2 * OR_PAR_ETOILE);
  assert.equal(butin(p, 'clair', 2, 2, MIDI).or, 0, 'déjà battu aujourd’hui');
  assert.equal(butin(p, 'clair', 3, 2, MIDI).or, OR_PAR_ETOILE);
  assert.equal(butin(p, 'clair', 1, 3, MIDI + JOUR).or, OR_REJOUER);
  assert.equal(butin(p, 'joie', 1, 3, MIDI).or, OR_REJOUER, 'déjà trois étoiles avant l’aventure');
  assert.deepEqual([p.heros.or, p.heros.gagne], [34, 34]);
});

test('rang : monte avec l’or gagné, et le butin l’annonce', () => {
  assert.equal(rang(0).nom, 'Apprenti');
  assert.deepEqual([rang(50).suivant.manque, rang(50).suivant.part], [50, 0.5]);
  assert.equal(rang(5000).suivant, null);
  const p = joueur({ actif: true, or: 5, gagne: 95 });
  assert.equal(butin(p, 'a', 1, 0, MIDI).monte.nom, 'Aventurier');
  assert.equal(butin(p, 'b', 1, 0, MIDI).monte, null);
});

test('aventure reçue d’ailleurs : ce qui est étrange est corrigé', () => {
  assert.deepEqual(heros(joueur({ actif: 'oui', or: -4, gagne: 'x', battus: { a: 1, b: 'z' }, modif: 3.7 })), { actif: false, or: 0, gagne: 0, battus: { a: 1 }, modif: 3 });
  assert.deepEqual(heros({}), { actif: false, or: 0, gagne: 0, battus: {}, modif: 0 });
});

test('deux appareils : l’or ne se perd pas, le dernier choix d’activer gagne, l’ordre ne compte pas', () => {
  const ici = joueur({ actif: true, or: 30, gagne: 50, battus: { a: 20261224 }, modif: 10 });
  const ailleurs = joueur({ actif: false, or: 10, gagne: 10, battus: { a: 20261223, b: 20261222 }, modif: 20 });
  const f = fusionnerHeros(ici, ailleurs).heros;
  assert.deepEqual(f, { actif: false, or: 30, gagne: 50, battus: { a: 20261224, b: 20261222 }, modif: 20 });
  assert.deepEqual(fusionnerHeros(ailleurs, ici).heros, f);
  assert.deepEqual(fusionnerHeros(joueur(), joueur()), {});
  assert.equal(fusionnerHeros(joueur(), ici).heros.or, 30);
  // Un réglage changé plus tard sur un appareil sans aventure n'efface pas l'or.
  const a = fusionner('profil', { ...ici, modif: 1 }, { ...joueur(), modif: 99, notes: 'lettres' });
  assert.deepEqual([a.notes, a.heros.or], ['lettres', 30]);
  assert.equal(canonique(a), canonique(fusionner('profil', { ...joueur(), modif: 99, notes: 'lettres' }, { ...ici, modif: 1 })));
  assert.equal('heros' in fusionner('profil', joueur(), joueur()), false);
});

test('aventure venue du réseau : vérifiée avant d’être gardée', async () => {
  const { verifier } = await import('../src/synchro.js');
  assert.deepEqual(verifier('profil', 'a', JSON.stringify(joueur({ actif: true, or: 'beaucoup', gagne: 12 }))).heros, { actif: true, or: 0, gagne: 12, battus: {}, modif: 0 });
  assert.equal('heros' in verifier('profil', 'a', JSON.stringify(joueur())), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { envoyer, estDe, fusionnerSuivi, marquerLus, nonLus, noterEssai, recus, reussites, statistiques, verifierSuivi } from '../src/messages.js';
import { canonique, fusionner, verifier } from '../src/synchro.js';
import { correspond } from '../src/recherche.js';

const joueur = (id, nom) => ({ id, nom, avatar: '🦊', lecons: {}, morceaux: {} });
const monter = () => {
  const [ana, ben, zoe] = [joueur('a', 'Ana'), joueur('b', 'Ben'), joueur('z', 'Zoé')];
  const lecon = { id: 'maison-1', titre: 'Valse', icone: '🚀', auteur: 'Ana', parId: 'a', maison: true, date: 5 };
  return { ana, ben, zoe, tous: [ana, ben, zoe], lecon };
};

test('envoi : seul le destinataire le reçoit ; il reste neuf jusqu’à ce qu’on l’ouvre', () => {
  const { ana, ben, zoe, tous, lecon } = monter();
  envoyer(ana, ['b'], { ...lecon, mot: 'Pour toi !' }, 10);
  assert.deepEqual(recus(ben, tous).map((r) => [r.de.nom, r.titre, r.mot, r.lu]), [['Ana', 'Valse', 'Pour toi !', false]]);
  assert.deepEqual([recus(zoe, tous).length, recus(ana, tous).length, nonLus(ben, tous, [lecon])], [0, 0, 1]);
  assert.ok(marquerLus(ben, recus(ben, tous).map((r) => r.cle)));
  assert.equal(marquerLus(ben, recus(ben, tous).map((r) => r.cle)), false);
  assert.equal(nonLus(ben, tous, [lecon]), 0);
});

test('réussite : le créateur est avisé une fois, et les statistiques suivent', () => {
  const { ana, ben, zoe, tous, lecon } = monter();
  envoyer(ana, ['b', 'z'], lecon, 10);
  noterEssai(ben, lecon.id, { reussi: false }, 20);
  assert.equal(reussites(ana, tous, [lecon]).length, 0);
  noterEssai(ben, lecon.id, { reussi: true }, 30);
  noterEssai(ben, lecon.id, { reussi: true }, 40);
  ben.morceaux[lecon.id] = 3;
  assert.deepEqual(reussites(ana, tous, [lecon]).map((r) => [r.qui.nom, r.titre, r.etoiles, r.date, r.lu]), [['Ben', 'Valse', 3, 30, false]]);
  assert.equal(reussites(zoe, tous, [lecon]).length, 0);
  const [fiche] = statistiques(ana, tous, [lecon]);
  assert.deepEqual(fiche.joueurs.map((j) => [j.p.nom, j.n ?? 0, !!j.reussi, j.dernier]), [['Ben', 3, true, 40], ['Zoé', 0, false, 0]]);
  // Retiré par sa créatrice : l'envoi suffit à garder le titre.
  assert.equal(reussites(ana, tous, [])[0].titre, 'Valse');
});

test('morceau de l’application envoyé : la réussite compte après l’envoi, pas avant', () => {
  const { ana, ben, tous } = monter();
  noterEssai(ben, 'menuet', { reussi: true }, 5);
  envoyer(ana, ['b'], { id: 'menuet', titre: 'Menuet' }, 10);
  assert.equal(reussites(ana, tous, []).length, 0);
});

test('anciennes créations reconnues au prénom, joueurs réunis reconnus par leurs anciens identifiants', () => {
  const { ana, ben, tous } = monter();
  assert.ok(estDe({ maison: true, auteur: 'ana ' }, ana) && estDe({ par: 'Ana' }, ana) && !estDe({ par: 'Ana' }, ben));
  envoyer(ana, ['ancien'], { id: 'x', titre: 'X' });
  ben.anciens = ['ancien'];
  assert.equal(recus(ben, tous).length, 1);
});

test('deux appareils : envois, essais et messages lus se réunissent dans les deux sens', () => {
  const a = { ...joueur('a', 'Ana'), modif: 2 };
  const b = { ...joueur('a', 'Ana'), modif: 1 };
  envoyer(a, ['b'], { id: 'x', titre: 'X' }, 1);
  envoyer(b, ['z'], { id: 'y', titre: 'Y' }, 2);
  noterEssai(a, 'm', { reussi: true }, 9);
  noterEssai(b, 'm', {}, 12); noterEssai(b, 'm', { reussi: true }, 13);
  marquerLus(a, ['k'], 1);
  const ab = fusionner('profil', a, b);
  assert.equal(canonique(ab), canonique(fusionner('profil', b, a)));
  assert.equal(Object.keys(ab.envois).length, 2);
  assert.deepEqual([ab.essais.m, ab.lus], [{ n: 2, dernier: 13, reussi: 9 }, { k: 1 }]);
  assert.deepEqual(fusionnerSuivi(joueur('a'), joueur('a')), {}, 'rien à ajouter à un ancien joueur');
  assert.equal(canonique(verifier('profil', 'a', canonique(ab))), canonique(ab), 'le contrôle ne change pas un bon contenu');
});

test('contenu abîmé venu du réseau : écarté', () => {
  const r = verifierSuivi({ envois: { a: null, b: { a: 1 }, c: { a: 'x', id: 'y', titre: 't', quoi: 'virus', date: 1 } }, essais: { m: 'x', n: { n: 1 } }, lus: [1], anciens: 'x' });
  assert.deepEqual(r, { envois: {}, essais: {}, lus: {}, anciens: [] });
});

test('recherche : sans accents, plusieurs mots, apostrophes', () => {
  assert.ok(correspond('V’là l’bon vent', 'bon VENT') && correspond('Été, Noël', 'noel ete') && correspond('Au cœur', 'coeur'));
  assert.ok(!correspond('Menuet', 'menuet bach') && correspond('Menuet', ''));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { SAISONS, airDuBoss, joursDeSaison, saisonDe } from '../src/saison.js';
import { OR_BOSS, bossDe, butin, etatSaison, fusionnerHeros, heros, idBoss, objet, rangDe, recommencer, verrou } from '../src/aventure.js';

const a = (...d) => new Date(...d).getTime();
const JANVIER = a(2027, 0, 10, 12);
const S = SAISONS[0];
const joueur = (h = {}) => ({ id: 'p1', nom: 'Léa', avatar: '🦊', heros: { actif: true, ...h } });
const battre = (p, quand = JANVIER, plein = true) => butin(p, idBoss(S.cle), 2, plein, quand, bossDe(S.cle));

test('la saison suit le mois', () => {
  assert.equal(saisonDe(a(2026, 11, 31, 23, 59)), null);
  assert.equal(saisonDe(a(2027, 0, 1)), S);
  assert.equal(saisonDe(a(2027, 1, 1)), null);
  assert.deepEqual([a(2027, 0, 1), a(2027, 0, 31, 23)].map(joursDeSaison), [31, 1]);
});

test('chaque saison a un boss, un souvenir qui ne s’achète pas et trois airs', () => {
  for (const s of SAISONS) {
    assert.ok(bossDe(s.cle).nom);
    assert.equal(objet(s.souvenir).saison, s.cle);
    assert.ok(verrou(heros(joueur({ gagne: 99999 })), objet(s.souvenir)).saison);
    assert.equal(s.airs.length, 3);
    assert.ok(s.airs.includes(airDuBoss(s, true)) && s.airs.includes(airDuBoss(s, false)));
  }
});

test('deux airs battus, au piano ou à la voix, font venir le boss', () => {
  assert.equal(etatSaison(joueur(), S).manque, 2);
  assert.equal(etatSaison(joueur({ pleins: { [S.airs[0]]: 2 } }), S).manque, 1);
  assert.equal(etatSaison(joueur({ pleins: { [S.airs[0]]: 2 }, demis: { [S.airs[1]]: 1 } }), S).manque, 0);
});

test('le boss laisse son souvenir une seule fois, même l’année suivante, sans libérer de région', () => {
  const p = joueur();
  const b = battre(p);
  assert.ok(b.missions.some((m) => m.nom.includes(objet(S.souvenir).nom) && m.or === OR_BOSS));
  assert.equal(b.libere, null);
  assert.deepEqual(heros(p).boss, {});
  assert.equal(heros(p).porte.souvenir, S.souvenir);
  assert.equal(heros(p).or, heros(p).gagne);
  assert.equal(rangDe(heros(p)).numero, rangDe({ gagne: heros(p).gagne, boss: {} }).numero);
  assert.ok(!battre(p, a(2028, 0, 5)).missions.some((m) => m.nom.startsWith('Souvenir')));
  assert.equal(heros(p).objets.length, 1);
});

test('le combat doux ne donne pas le souvenir', () => {
  const p = joueur();
  battre(p, JANVIER, false);
  assert.equal(etatSaison(p, S).vaincu, false);
  assert.deepEqual(heros(p).objets, []);
});

test('fusion et nouveau départ', () => {
  const p = joueur(); battre(p);
  const autre = joueur({ gagne: 5 });
  assert.equal(etatSaison(fusionnerHeros(p, autre), S).vaincu, true);
  assert.equal(etatSaison(fusionnerHeros(autre, p), S).vaincu, true);
  recommencer(p, JANVIER + 1);
  assert.equal(etatSaison(p, S).vaincu, false);
});

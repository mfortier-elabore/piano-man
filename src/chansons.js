// Chansons du mode chant : les paroles, posées sur les airs du répertoire. Paroles traditionnelles ou du domaine public.
//   lu-ne   deux syllabes d'un mot        --   vrai trait d'union (Prê-te--moi)
//   _       la syllabe continue sur la note suivante        /   nouvelle ligne

import { MORCEAUX, iconeMorceau } from './lecons.js';

const PONT = `Sur le pont d’A-vi-gnon, l’on y dan-se, l’on y dan-se, /
  Sur le pont d’A-vi-gnon, l’on y dan-se tous en rond.`;
const DIVIN = `Il est né, le di-vin en-fant, / Jou-ez, haut-bois, ré-son-nez, mu-set-tes ! /
  Il est né, le di-vin en-fant, / Chan-tons tous son a-vè-ne-ment !`;
const GLORIA = 'Glo _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ ri-a /';

const PAROLES = {
  clair: 'Au clair de la lu-ne, mon a-mi Pier-rot, / Prê-te--moi ta plu-me pour é-crire un mot.',
  jacques: `Frè-re Jac-ques, Frè-re Jac-ques, / Dor-mez--vous ? Dor-mez--vous ? /
    Son-nez les ma-ti-nes, son-nez les ma-ti-nes, / Ding, ding, dong ! Ding, ding, dong !`,
  avignon: `${PONT} / Les mes-sieurs font comm’ ça, et puis en-cor’ comm’ ça. / ${PONT}`,
  choux: `Sa-vez--vous plan-ter les choux, à la mo-de, à la mo-de, / Sa-vez--vous plan-ter les choux, à la mo-de de chez nous ?`,
  navire: `Il é-tait un pe-tit na-vi-re, / Il é-tait un pe-tit na-vi-re, /
    Qui n’a-vait ja, ja, ja-mais na-vi-gué, / Qui n’a-vait ja, ja, ja-mais na-vi-gué.`,
  bergere: `Il é-tait un’ ber-gè-re, et ron, ron, ron, pe-tit pa-ta-pon, /
    Il é-tait un’ ber-gè-re, qui gar-dait ses mou-tons, ron, ron, / Qui gar-dait ses mou-tons.`,
  fontaine: `À la clai-re fon-tai-ne, m’en al-lant pro-me-ner, / J’ai trou-vé l’eau si bel-le que je m’y suis bai-gné. /
    Il y a long-temps que je t’aime, ja-mais je ne t’ou-blie-rai.`,
  aviron: `M’en re-ve-nant de la jo-lie Ro-chel-le, / J’ai ren-con-tré trois jo-lies de-moi-sel-les. /
    C’est l’a-vi-ron qui nous mè-ne, qui nous mè-ne, / C’est l’a-vi-ron qui nous mène en haut.`,
  sapin: `Mon beau sa-pin, roi des fo-rêts, que j’ai-me ta ver-du-re ! / Mon beau sa-pin, roi des fo-rêts, que j’ai-me ta ver-du-re ! /
    Quand, par l’hi-ver, bois et gué-rets / Sont dé-pouil-lés de leurs at-traits, / Mon beau sa-pin, roi des fo-rêts, tu gar-des ta pa-ru-re.`,
  'divin-enfant': `${DIVIN} / De-puis plus de qua-tre mille ans / Nous le pro-met-taient les pro-phè-tes, /
    De-puis plus de qua-tre mille ans / Nous at-ten-dions cet heu-reux temps. / ${DIVIN}`,
  anges: `Les an-ges dans nos cam-pagnes / Ont en-ton-né l’hymn’ des cieux, / Et l’é-cho de nos mon-tagnes / Re-dit ce chant mé-lo-dieux : /
    ${GLORIA} in ex-cel-sis De-o ! / ${GLORIA} in ex-cel-sis De _ o !`,
  'bergere-noel': `D’où viens--tu, ber-gè-re, d’où viens--tu ? / Je viens de l’é-ta-ble, de m’y pro-me-ner, / J’ai vu un mi-ra-cle ce soir ar-ri-vé.`,
};

/** Texte → lignes de syllabes { texte, finMot }. Une syllabe vide prolonge la précédente. */
function lireParoles(texte) {
  return texte.split('/').map((ligne) => ligne.trim().split(/\s+/)
    // La ponctuation détachée (« ? », « ! ») reste collée au mot d'avant.
    .reduce((mots, m) => { if (/^[?!:;]$/.test(m) && mots.length) mots[mots.length - 1] += `\u00a0${m}`; else mots.push(m); return mots; }, [])
    .flatMap((mot) => {
      if (mot === '_') return [{ texte: '', finMot: false }];
      const parts = mot.replace(/--/g, '\u2011-').split('-');
      return parts.map((t, i) => ({ texte: t, finMot: i === parts.length - 1 }));
    }));
}

function chanson(id, groupe) {
  const m = MORCEAUX[id];
  const voix = m.notes.filter((n) => n.main === 'D');
  const lignes = lireParoles(PAROLES[id]);
  const total = lignes.reduce((n, l) => n + l.length, 0);
  if (total !== voix.length) throw new Error(`${m.titre} : ${total} syllabes pour ${voix.length} notes`);
  let i = 0;
  return {
    id, groupe, titre: m.titre, icone: iconeMorceau(m), bpm: m.tempos[0].bpm, longueur: m.longueur, mesures: m.mesures,
    lignes: lignes.map((l) => l.map((s) => { const { midi, debut, duree } = voix[i++]; return { ...s, midi, debut, duree }; })),
    accompagnement: m.notes.filter((n) => n.main !== 'D'),
  };
}

export const GROUPES_CHANT = [['comptines', 'Comptines', 'vert'], ['ici', 'Chansons d’ici', 'bleu'], ['noel', 'Noël', 'corail']];
export const CHANSONS = [
  ...['clair', 'jacques', 'avignon', 'choux', 'navire', 'bergere'].map((id) => chanson(id, 'comptines')),
  ...['fontaine', 'aviron'].map((id) => chanson(id, 'ici')),
  ...['sapin', 'divin-enfant', 'anges', 'bergere-noel'].map((id) => chanson(id, 'noel')),
];

/** Décale la chanson pour que son milieu tombe sur la note confortable de la personne (voix, en demi-tons MIDI). */
export function transposer(c, voix) {
  const notes = c.lignes.flat();
  const poids = notes.reduce((s, n) => s + n.duree, 0);
  const milieu = notes.reduce((s, n) => s + n.midi * n.duree, 0) / poids;
  const ecart = Number.isFinite(voix) ? Math.round(voix - milieu) : 0;
  // L'accompagnement change de ton, mais reste dans son registre.
  const ton = ((((ecart + 6) % 12) + 12) % 12) - 6;
  return {
    ...c, ecart,
    lignes: c.lignes.map((l) => l.map((n) => ({ ...n, midi: n.midi + ecart }))),
    accompagnement: c.accompagnement.map((n) => ({ ...n, midi: n.midi + ton })),
  };
}

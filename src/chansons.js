// Chansons du mode chant : les paroles, posées sur les airs du répertoire. Paroles traditionnelles ou du domaine public.
// La façon d'écrire les syllabes est expliquée dans paroles.js.

import { MORCEAUX, iconeMorceau } from './lecons.js';
import { lireParoles } from './paroles.js';

const PONT = `Sur le pont d’A-vi-gnon, l’on y dan-se, l’on y dan-se, /
  Sur le pont d’A-vi-gnon, l’on y dan-se tous en rond.`;
const DIVIN = `Il est né, le di-vin en-fant, / Jou-ez, haut-bois, ré-son-nez, mu-set-tes ! /
  Il est né, le di-vin en-fant, / Chan-tons tous son a-vè-ne-ment !`;
const GLORIA = `Glo${'-_'.repeat(15)}-ri-a /`;

const DAGOBERT = 'Le bon roi Da-go-bert / A mis sa cu-lotte à l’en-vers,';
const CANADIENNE = 'Vi-ve la Ca-na-dien-ne et ses jo-lis _ yeux _ doux,';
const BONVENT = 'V’là l’bon vent, v’là l’jo-li vent, / V’là l’bon vent, ma mi-e';
const MOINE = 'Ah ! si mon moi-ne vou-lait dan-ser,';
const CAPUCHON = 'Un ca-pu-chon je lui don-ne-rais.';
const MALBROUGH = `Mal-brough s’en va--t\u2011en guer-re, / Mi-ron-ton, ton, ton, mi-ron-tai-ne, / Mal-brough s’en va--t\u2011en guer-re, / Ne sait quand re-vien-dra.`;
const FALALA = 'Fa la la la la, la la la la!';
const MACDONALD = 'Old Mac-Don-ald had a farm, / E--I--E--I--O.';

const JACQUES = `Pau-vre Jac-_-ques, quand j’é-tais près de toi, / Je ne sen-tais pas ma mi-sè-re ; / Mais à pré-sent _ que tu vis _ loin de moi, /
  Je man-que de tout sur la ter-_-re, / Je man-que de tout _ sur la ter-_-re.`;
const BOURBON = 'Au duc que de Bour-bon.';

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
    ${GLORIA} in ex-cel-sis De-o ! / ${GLORIA} in ex-cel-sis De-_-o !`,
  'bergere-noel': `D’où viens--tu, ber-gè-re, d’où viens--tu ? / Je viens de l’é-ta-ble, de m’y pro-me-ner, / J’ai vu un mi-ra-cle ce soir ar-ri-vé.`,
  tabac: 'J’ai du bon ta-bac dans ma ta-ba-tiè-re, / J’ai du bon ta-bac, tu n’en au-ras pas.',
  maman: `Ah ! vous di-rai--je, ma-man, / Ce qui cau-se mon tour-ment ? / Pa-pa veut que je rai-sonne /
    Comme u-ne gran-de per-sonne. / Moi, je dis que les bon-bons / Va-lent mieux que la rai-son.`,
  ane: `Mon âne, mon âne a / Bien mal à la têt’. / Ma-dam’ lui a fait fair’ / Un bon-net pour sa fêt’, / Un bon-net pour sa fêt’, /
    Et des sou-liers li-las, la la, / Et des sou-liers li-las.`,
  dagobert: `${DAGOBERT} / ${DAGOBERT} / Le grand saint É-loi lui dit : Ô mon roi ! / Vo-tre Ma-jes-té est mal cu-lot-tée. /
    C’est vrai, lui dit le roi, / Je vais la re-mettre à l’en-droit.`,
  cadet: `Ca-det Rous-selle a trois mai-sons, / Ca-det Rous-selle a trois mai-sons, / Qui n’ont ni pou-tres ni che-vrons, / Qui n’ont ni pou-tres ni che-vrons. /
    C’est pour lo-ger les hi-ron-del-les, / Que di-rez--vous d’Ca-det Rous-sel-le ? / Ah ! ah ! ah ! oui, vrai-ment, / Ca-det Rous-selle est bon en-fant.`,
  coquelicot: `J’ai des-cen-du dans mon jar-din, / J’ai des-cen-du dans mon jar-din / Pour y cueil-lir du ro-ma-rin. /
    Gen-til coq’-li-cot, mes-da-mes, / Gen-til coq’-li-cot nou-veau.`,
  guilleri: `Il é-tait un p’tit hom-me / Qui s’ap-p’lait Guil-le-ri, / Ca-ra-bi ; il s’en fut à la chas-se, / À la chasse aux per-drix, / Ca-ra-bi, /
    Ti-ti, ca-ra-bi, / To-to, ca-ra-bo, / Com-pè-re Guil-le-ri. / Te lai-ras--tu, te lai-ras--tu, / Te lai-ras--tu mou-_-rir ?`,
  tartine: `Il é-tait un’ da-me Tar-ti-ne / Dans un beau pa-lais de beurr’ frais. / La mu-raille é-tait de fa-ri-ne, / Le par-quet é-tait de cro-quets. /
    Sa chambre à cou-cher, / É-tait d’é-chau-dés, / Son lit de bis-cuits, / C’est fort bon la nuit.`,
  dumollet: `Bon vo-ya-ge, cher Du-mol-let, / À Saint--Ma-lo dé-bar-quez sans nau-fra-ge ! / Bon vo-ya-ge, cher Du-mol-let, / Et re-ve-nez si le pa-ys vous plaît !`,
  lapalisse: `Mes-sieurs, vous plaît--il d’ou-ïr / L’air du fa-meux La Pa-lis-se ? / Il pour-ra vous ré-jou-ir / Pour-vu qu’il vous di-ver-tis-se. /
    La Pa-lisse eut peu de bien / Pour sou-te-nir sa nais-san-ce, / Mais il ne man-qua de rien / Dès qu’il fut dans l’a-bon-dan-ce.`,
  bois: `Nous n’i-rons plus au bois, les lau-riers sont cou-_-pés. / La bel-le que voi-là i-ra les ra-mas-_-ser. /
    En-trez dans la dan-se, / Vo-yez comme on dan-se, / Sau-tez, dan-sez, / Em-bras-sez qui vous vou-drez.`,
  blonde: `Dans les jar-dins d’mon pè-re, / Les li-las sont fleu-ris, / Dans les jar-dins d’mon pè-re, / Les li-las sont fleu-ris, /
    Tous les oi-seaux du mon-de / Vien-nent y fair’ leurs nids. / Au-près de ma blon-de, / Qu’il fait bon, fait bon, fait bon, / Au-près de ma blon-de, / Qu’il fait bon dor-mir.`,
  alouette: 'A-lou-et-te, gen-tille a-lou-et-te, / A-lou-et-te, je te plu-me-rai.',
  canadienne: `Vi-ve la Ca-na-dien-_-ne, vo-le, mon cœur, / Vo-_-_-_-le, / ${CANADIENNE} / Et ses jo-lis yeux doux, doux, doux, / Et ses jo-lis yeux doux, /
    Et ses jo-lis yeux doux, doux, doux, / Et ses jo-lis yeux doux. / Vi-ve la Ca-na-dien-_-ne, vo-le, mon cœur, / Vo-_-_-_-le, / ${CANADIENNE}`,
  bonvent: `${BONVENT} m’ap-pel-le, / V’là l’bon vent, v’là l’jo-li vent, / V’là l’bon vent, ma mi-e m’at-tend. /
    Der-rièr’ chez nous y’a un é-tang, / Der-rièr’ chez nous y’a un é-tang, / Trois beaux ca-nards s’en vont bai-gnant. /
    ${BONVENT} m’ap-pel-le, / V’là l’bon vent, v’là l’jo-li vent, / V’là l’bon vent, ma mi-e m’at-tend.`,
  'saint-malo': `À Saint--Ma-lo, beau port de mer, / À Saint--Ma-lo, beau port de mer, / Trois gros na-vir’s sont ar-ri-vés. /
    Nous i-rons sur l’eau, / Nous y prom’, pro-me-ner, / Nous i-rons jou-er dans l’î-_-le.`,
  guignolee: `Bon-jour, le maître et la maî-tres-se, / Et tous les gens de la mai-son ! / Nous a-vons fait u-ne pro-mes-se / De v’nir vous voir u-ne fois l’an. /
    U-ne fois l’an, ce n’est pas grand’ cho-se, / Qu’un pe-tit mor-ceau de chi-gnée. / Bon-jour, le maître et la maî-tres-se, / Et tous les gens de la mai-son ! / Nous a-vons fait u-ne pro-mes-se / De v’nir vous voir u-ne fois l’an.`,
  moine: `${MOINE} / ${MOINE} / ${CAPUCHON} / ${CAPUCHON} / Dan-se, mon moi-ne, dan-se ! / Tu n’en-tends pas la dan-se, / T’en-tends pas mon mou-lin, lon la, / Tu n’en-tends pas mon mou-lin mar-cher.`,
  malbrough: `${MALBROUGH} / Ne sait quand re-vien-dra, / Ne sait quand re-vien-dra, / ${MALBROUGH}`,
  'pauvre-jacques': `${JACQUES} / Quand tu ve-nais par-ta-ger _ mes tra-vaux, / Je trou-vais ma tâ-_-che lé-gè-re, /
    T’en sou-vient--il ? _ tous les jours é-taient beaux. / Qui me ren-dra ce temps pros-pè-_-re ? / ${JACQUES}`,
  // Le début du premier couplet, puis la fin du deuxième : le reste parle de boire et de courtiser.
  'henri-quatre': `Vive Hen-ri qua-tre, / Vi-ve ce roi vail-lant ! / Que Dieu main-tien-ne / En paix ses des-cen-dants, /
    Jus-qu’à c’qu’on pren-ne / La lu-n’a-vec les dents, / Jus-qu’à ce qu’on pren-ne / La lu-n’a-vec les dents.`,
  'pleut-bergere': `Il pleut, il pleut, ber-gè-re, / Pres-se tes blancs mou-tons ; / Al-lons à ma chau-miè-re, / Ber-gè-re, vite, _ al-lons ! _ /
    J’en-tends sur le feuil-la-ge / L’eau qui tombe à grand bruit. _ / Voi-ci, voi-ci l’o-ra-ge, / Voi-là l’é-clair qui luit.`,
  'tour-garde': `La tour, prends gar-de, la tour, prends gar-de, / De te lais-ser a-bat-tre. / Nous n’a-vons gar-de, nous n’a-vons gar-de / De nous lais-ser a-bat-tre. /
    J’i-rai me plain-dre, j’i-rai me plain-dre / ${BOURBON} / Va--t’en te plain-dre, va--t’en te plain-dre / ${BOURBON} /
    Mon duc, mon prin-ce, mon duc, mon prin-ce, / Je viens me plaindre à vous. / Mon ca-pi-tai-ne, mon co-lo-nel-le, / Que me de-man-dez--vous ? /
    Un de vos gar-des, un de vos gar-des, / Pour a-bat-tre la tour. / Al-lez, mon gar-de, al-lez, mon gar-de, / Pour a-bat-tre la tour.`,
  minuit: `Mi-nuit, chré-tiens, c’est l’heu-re so-len-nel-le / Où l’Hom-me Dieu des-cen-dit jus-qu’à nous, /
    Pour ef-fa-cer la tache o-ri-gi-nel-le / Et de son Père ar-rê-ter le cour-roux. / Le monde en-tier tres-sail-le d’es-pé-ran-ce / À cet-te nuit qui lui donne un Sau-veur. /
    Peuple, à ge-noux, at-tends ta dé-li-vran-ce ! / No-ël, _ No-ël, voi-ci le Ré-demp-_-teur, / No-ël, No-ël, voi-ci le Ré-demp-_-teur !`,
  nuit: `Si-_-lent night, ho-_-ly night, / All is calm, all is bright, / Round yon Vir-_-gin, Moth-er and Child, / Ho-ly In-fant so ten-der and mild, /
    Sleep in heav-en-ly peace, _ / Sleep _ in heav-en-ly peace. _`,
  souhaits: `We wish you a mer-ry Christ-mas, / We wish you a mer-ry Christ-mas, / We wish you a mer-ry Christ-mas / And a hap-py New Year. /
    Good ti-dings we bring to you and your kin, / Good ti-dings for Christ-mas and a hap-py New Year.`,
  halls: `Deck the halls with boughs of hol-ly, / ${FALALA} / ’Tis the sea-son to be jol-ly, / ${FALALA} / Don we now our gay ap-par-el, / ${FALALA} /
    Troll the an-cient Yule-tide car-ol, / ${FALALA}`,
  monde: `Joy to the world, the Lord is come, / Let earth re-ceive her King. / Let ev-_-’ry _ heart _ _ pre-pare _ Him _ room, _ _ /
    And heav’n and na-ture _ sing, / And _ heav’n and na-ture _ sing, / And _ heav’n, _ and heav’n _ and _ na-ture sing.`,
  'trois-rois': `We three kings of O-ri-ent are, / Bear-ing gifts we trav-erse a-far, / Field and foun-tain, moor and moun-_-tain, / Fol-low-ing yon-der star. /
    O _ star of won-der, star of night, / Star with roy-al beau-ty bright, / West-ward lead-ing, still pro-ceed-ing, / Guide us to thy per-fect light.`,
  wenceslas: `Good King Wen-ces-las looked out / On the feast of Ste-phen, / When the snow lay round a-bout, / Deep and crisp and e-ven. /
    Bright-ly shone the moon that night, / Though the frost was cru-el, / When a poor man came in sight, / Gath-’ring win-ter fu-_-el.`,
  auld: `Faut--il nous quit-ter sans es-poir, / Sans es-poir de re-tour, / Faut--il nous quit-ter sans es-poir / De nous re-voir un jour ? /
    Ce n’est qu’un au re-voir, mes frères, / Ce n’est qu’un au re-voir, / Oui, nous nous re-ver-rons, mes frères, / Ce n’est qu’un au re-voir.`,
  joie: `Freu-de, schö-ner Göt-ter-fun-ken, / Toch-ter aus E-ly-si-um, / Wir be-tre-ten feu-er-trun-ken, / Himm-li-sche, dein Hei-lig-tum.`,
  mouton: `Ma-ry had a lit-tle lamb, / Lit-tle lamb, lit-tle lamb, / Ma-ry had a lit-tle lamb, / Its fleece was white as snow.`,
  mcdonald: `${MACDONALD} / And on his farm he had a cow, / E--I--E--I--O. / With a moo moo here and a moo moo there, /
    Here a moo, there a moo, ev-’ry-where a moo moo, / ${MACDONALD}`,
  saints: `Oh, when the saints go march-ing in, / Oh, when the saints go march-ing in, / Lord, I want to be in that num-ber, / Oh, when the saints go march-ing in.`,
  susanna: `Oh, I come from Al-a-bam-a / With my ban-jo on my knee, / I’m go-in’ to Lou’-si-an-a, / There my true love for to see. /
    Oh! Su-san-na, oh, don’t you cry for me, / For I come from Al-a-bam-a / With my ban-jo on my knee.`,
  grace: `A-maz-ing _ grace, how sweet the sound / That saved a _ wretch like me. / I once was _ lost, but now am found, / Was blind, but _ now I see.`,
  clementine: `In a cav-ern, in a can-yon, / Ex-ca-vat-ing for a mine, / Dwelt a min-er, for-ty--nin-er, / And his daugh-ter Clem-en-tine. /
    Oh my dar-ling, oh my dar-ling, / Oh my dar-ling Clem-en-tine, / You are lost and gone for-ev-er, / Dread-ful sor-ry, Clem-en-tine.`,
  bonnie: `My Bon-nie lies o-ver the o-cean, / My Bon-nie lies o-ver the sea, / My Bon-nie lies o-ver the o-cean, / Oh, bring back my Bon-nie to me. /
    Bring back, bring back, / Oh, bring back my Bon-nie to me, to me, / Bring back, bring back, / Oh, bring back my Bon-nie to me.`,
  riviere: `From this val-ley they say you are go-ing, / We will miss your bright eyes and sweet smile, / For they say you are tak-ing the sun-shine / That has bright-ened our path-way a-while.`,
  yankee: `Yan-kee Doo-dle went to town / A--rid-ing on a po-ny, / He stuck a feath-er in his cap / And called it mac-a-ro-ni. /
    Yan-kee Doo-dle, keep it up, / Yan-kee Doo-dle dan-_-dy, / Mind the mu-sic and the step / And with the girls be han-dy.`,
};

const ENSEMBLE = 0.05; // temps : des notes plus proches forment un accord, même enregistrées à la main
const TROP_VITE = 260; // ms : plus brève, une note ne se chante pas (voir COURTE dans chant.js)
const melodieDe = (notes) => (notes.some((n) => n.main === 'D') ? 'D' : 'G');
const base = (m) => ({ id: m.id, titre: m.titre, histoire: m.histoire, icone: iconeMorceau(m), niveau: m.niveau, bpm: m.tempos[0].bpm, longueur: m.longueur, mesures: m.mesures });
const poser = (s, { midi, debut, duree, autres }) => ({ ...s, midi, debut, duree, ...(autres ? { autres } : {}) });

function chanson(id, groupe, langue) {
  const m = MORCEAUX[id];
  const main = melodieDe(m.notes);
  const voix = m.notes.filter((n) => n.main === main);
  const lignes = lireParoles(PAROLES[id]);
  const total = lignes.reduce((n, l) => n + l.length, 0);
  if (total !== voix.length) throw new Error(`${m.titre} : ${total} syllabes pour ${voix.length} notes`);
  let i = 0;
  return { ...base(m), groupe, langue, lignes: lignes.map((l) => l.map((s) => poser(s, voix[i++]))), accompagnement: m.notes.filter((n) => n.main !== main) };
}

/** Le tempo du piano laisse le temps de trouver les touches. Pour ces airs, il est trop lent pour la voix : part à prendre en chantant. */
const ALLURES = { clair: 1.3, jacques: 1.3, maman: 1.2, joie: 1.2, 'joie-deux': 1.2, avignon: 1.2, sapin: 1.2, tabac: 1.15, mouton: 1.15, fontaine: 1.1, nuit: 1.1, auld: 1.1, 'divin-enfant': 1.1, 'pauvre-jacques': 1.1 };
export const allure = (id) => ALLURES[id] ?? 1;

export const GROUPES_CHANT = [['comptines', 'Comptines'], ['ici', 'Chansons d’ici'], ['ancienne', 'Ancienne France'], ['noel', 'Noël'], ['ailleurs', 'Airs d’ailleurs']];
const groupe = (cle, ids, langue) => ids.split(' ').map((id) => chanson(id, cle, langue));
export const CHANSONS = [
  ...groupe('comptines', 'clair jacques avignon choux navire bergere tabac maman ane dagobert cadet coquelicot tartine guilleri dumollet lapalisse bois blonde'),
  ...groupe('ici', 'fontaine aviron alouette canadienne bonvent saint-malo moine guignolee'),
  ...groupe('ancienne', 'pauvre-jacques henri-quatre pleut-bergere tour-garde malbrough'),
  ...groupe('noel', 'sapin divin-enfant anges bergere-noel minuit'),
  ...groupe('noel', 'nuit souhaits halls monde trois-rois wenceslas', 'En anglais'),
  ...groupe('ailleurs', 'auld'),
  ...groupe('ailleurs', 'joie', 'En allemand'),
  ...groupe('ailleurs', 'mouton mcdonald saints susanna grace clementine bonnie riviere yankee', 'En anglais'),
];

/* ---------- Airs créés dans la famille et morceaux sans paroles ---------- */

/** Mélodies qu'on peut tirer d'un morceau : la plus haute (toujours), la plus basse des accords, ou la main gauche. */
export const VOIES_CHANT = [['haut', 'La plus haute'], ['bas', 'La plus basse'], ['gauche', 'Main gauche']];
const mainDe = (notes, voie) => (voie === 'gauche' && notes.some((n) => n.main === 'G') ? 'G' : melodieDe(notes));

/** Notes de la mélodie, avec la note d'origine : [{ debut, duree, midi, autres, source }]. autres : le reste de l'accord. */
function tirerMelodie(morceau, voie) {
  const main = mainDe(morceau.notes, voie);
  const bas = voie === 'bas';
  // Des paroles déjà placées comptent sur les mêmes notes qu'avant : on ne regroupe et on n'écarte alors rien de plus.
  const fidele = !!morceau.paroles;
  const accords = [];
  for (const n of morceau.notes.filter((x) => x.main === main).sort((a, b) => a.debut - b.debut)) {
    const a = accords.at(-1);
    if (a && n.debut - a[0].debut < (fidele ? 1e-9 : ENSEMBLE)) a.push(n); else accords.push([n]);
  }
  const choisies = [];
  for (const accord of accords) {
    const n = accord.reduce((x, y) => ((bas ? y.midi < x.midi : y.midi > x.midi) ? y : x));
    // Une note qui sonne encore nettement au-dessus, c'est la mélodie qui tient : celle-ci n'est que l'accompagnement.
    const tenue = choisies.at(-1);
    if (!fidele && tenue && (bas ? tenue.source.midi < n.midi : tenue.source.midi > n.midi)
      && tenue.source.debut + tenue.source.duree > n.debut + Math.max(0.25, n.duree * 0.6)) continue;
    choisies.push({ source: n, accord });
  }
  const tri = choisies.map((c) => c.source.midi).sort((a, b) => a - b);
  const milieu = tri[Math.floor(tri.length / 2)] ?? 60;
  return choisies.map(({ source, accord }, i) => {
    const saut = Math.abs(source.midi - milieu) > 9 ? -12 * Math.round((source.midi - milieu) / 12) : 0;
    const autres = [...new Set(accord.map((n) => n.midi))].filter((m) => (m - source.midi) % 12).map((m) => m + saut);
    return { debut: source.debut, duree: Math.min(source.duree, (choisies[i + 1]?.source.debut ?? Infinity) - source.debut), midi: source.midi + saut, source, ...(autres.length ? { autres } : {}) };
  });
}

/** Une seule note à la fois : la plus haute de la main droite, sinon de la gauche. Les notes trop loin changent d'octave. */
export const melodieChantable = (morceau, voie = 'haut') => tirerMelodie(morceau, voie).map(({ source, ...n }) => n);

/** Les mélodies au choix pour ce morceau. Une seule quand le choix ne changerait rien. */
export function voiesDe(morceau) {
  if (morceau.paroles) return ['haut'];
  const melodie = tirerMelodie(morceau, 'haut');
  const accords = melodie.filter((n) => n.autres).length;
  const gauche = melodieDe(morceau.notes) === 'D' && morceau.notes.filter((n) => n.main === 'G').length >= 8;
  return ['haut', ...(accords >= Math.max(3, melodie.length * 0.1) ? ['bas'] : []), ...(gauche ? ['gauche'] : [])];
}

/** Temps battu : la noire, ou la noire pointée en 6/8. */
const temps = (m) => (m?.den === 8 ? 1.5 : 1);

/**
 * Un passage trop rapide pour la voix : on ne garde qu'une note par temps, la plus longue, sinon la première.
 * Renvoie les notes telles quelles si l'air se chante déjà.
 */
function simplifier(notes, { tempos, mesures }) {
  const ms = 60000 / tempos[0].bpm;
  if (notes.filter((n) => n.duree * ms < TROP_VITE).length <= notes.length * 0.4) return notes;
  const groupes = new Map();
  for (const n of notes) {
    const i = Math.max(0, mesures.findLastIndex((m) => m.debut <= n.debut + 1e-6));
    let pas = temps(mesures[i]);
    while (pas * ms < 400) pas *= 2;
    const cle = `${i}|${Math.floor((n.debut - (mesures[i]?.debut ?? 0)) / pas + 1e-6)}`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), n]);
  }
  return [...groupes.values()].map((g) => {
    const fin = g.at(-1).debut + g.at(-1).duree;
    let n = g.reduce((a, b) => (b.duree > a.duree + 1e-6 ? b : a));
    if ((fin - n.debut) * ms < TROP_VITE) [n] = g;
    return { ...n, duree: fin - n.debut };
  });
}

/** Un tempo qui change : on déplace les notes pour que la chanson, chantée à un seul tempo, dure pareil. */
function regulariser(c, tempos) {
  if (tempos.length < 2) return c;
  const [{ bpm }] = tempos;
  const cumul = [0];
  tempos.forEach((t, i) => { if (i) cumul.push(cumul[i - 1] + ((t.temps - tempos[i - 1].temps) * bpm) / tempos[i - 1].bpm); });
  const quand = (b) => { const i = Math.max(0, tempos.findLastIndex((t) => t.temps <= b)); return cumul[i] + ((b - tempos[i].temps) * bpm) / tempos[i].bpm; };
  const placer = (n) => ({ ...n, debut: quand(n.debut), duree: quand(n.debut + n.duree) - quand(n.debut) });
  return { ...c, longueur: quand(c.longueur), mesures: c.mesures.map(placer), lignes: c.lignes.map((l) => l.map(placer)), accompagnement: c.accompagnement.map(placer), ...(c.air ? { air: c.air.map(placer) } : {}) };
}

/** Coupe les notes sans paroles en lignes courtes, de préférence à un silence ou à une barre de mesure. */
function couperLignes(notes, mesures) {
  const lignes = [[]];
  notes.forEach((n, i) => {
    const l = lignes.at(-1);
    const avant = notes[i - 1];
    const silence = avant && n.debut - avant.debut - avant.duree >= 1;
    const barre = mesures.some((m) => Math.abs(m.debut - n.debut) < 1e-6);
    if ((silence && l.length >= 3) || (barre && l.length >= 6) || l.length >= 10) lignes.push([n]); else l.push(n);
  });
  return lignes;
}

/**
 * Leçon maison → chanson. Les paroles sont facultatives et peuvent mal compter :
 * les notes en trop se chantent sur « la », les syllabes en trop rejoignent la dernière note.
 */
export function chansonMaison(morceau, voie = 'haut') {
  const melodie = tirerMelodie(morceau, voie);
  const notes = morceau.paroles ? melodie : simplifier(melodie, morceau);
  const lignes = [];
  let i = 0;
  for (const syllabes of lireParoles(morceau.paroles ?? '')) {
    const ligne = syllabes.slice(0, notes.length - i).map((s) => poser(s, notes[i++]));
    if (ligne.length) lignes.push(ligne);
    const reste = syllabes.slice(ligne.length);
    if (reste.length) {
      const n = lignes.at(-1).at(-1);
      n.texte += (n.finMot ? ' ' : '') + reste.map((s) => s.texte + (s.finMot ? ' ' : '')).join('').trimEnd();
      n.finMot = true;
    }
  }
  if (i < notes.length) lignes.push(...couperLignes(notes.slice(i), morceau.mesures).map((l) => l.map((n) => poser({ texte: 'la', finMot: true }, n))));
  const main = mainDe(morceau.notes, voie);
  // Ce que la voix ne chante pas dans sa main (accords, notes rapides) : joué avec l'air, à la même octave.
  const chantees = new Map(melodie.map((n) => [n.source, n]));
  const reste = morceau.notes.filter((n) => n.main === main && !chantees.has(n));
  const air = reste.length || notes !== melodie ? [...melodie.map(({ debut, duree, midi }) => ({ debut, duree, midi })), ...reste.map(({ debut, duree, midi }) => ({ debut, duree, midi }))] : null;
  return regulariser({ ...base(morceau), auteur: morceau.auteur, maison: !!morceau.maison, lignes, accompagnement: morceau.notes.filter((n) => n.main !== main), ...(air ? { air } : {}) }, morceau.tempos);
}

/** N'importe quel morceau, à chanter : avec ses paroles si on les a, sinon sur « la ». */
export const chansonDe = (morceau, voie) => CHANSONS.find((c) => c.id === morceau.id) ?? chansonMaison(morceau, voie);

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
    lignes: c.lignes.map((l) => l.map((n) => ({ ...n, midi: n.midi + ecart, ...(n.autres ? { autres: n.autres.map((m) => m + ecart) } : {}) }))),
    ...(c.air ? { air: c.air.map((n) => ({ ...n, midi: n.midi + ecart })) } : {}),
    accompagnement: c.accompagnement.map((n) => ({ ...n, midi: n.midi + ton })),
  };
}

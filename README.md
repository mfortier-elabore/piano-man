# Piano-man

Application web pour apprendre le piano avec un vrai piano MIDI branché à une tablette. Elle écoute l'étudiant par l'entrée MIDI et l'accompagne par la sortie MIDI. Sans compte, sans serveur, utilisable hors ligne.

## Essayer

Il faut Chrome (Android, Windows, macOS ou Linux) et une page en HTTPS, ou `localhost`.

```
npm start            # puis http://localhost:8080
```

- `?essai` ajoute un clavier tactile, pour naviguer sans piano.
- `test-midi.html` vérifie la connexion, le délai et la sortie MIDI. `chant/` vérifie que le micro suit la voix.

## Tester

```
npm install
npm test                   # moteur, musique, import MIDI
npm run test:navigateur    # parcours complets dans Chrome, avec un faux piano
npm run test:navigateur -- import   # une partie seulement
node tests/chant-navigateur.mjs     # chant, avec un faux micro
```

La variable `CHROME` donne le chemin de Chrome s'il n'est pas à `/usr/bin/google-chrome`.

## Organisation

| Fichier | Rôle |
|---|---|
| `src/moteur.js` | Suit le jeu de l'étudiant et décide de l'accompagnement. Sans écran ni MIDI. |
| `src/midi.js`, `src/son.js` | Piano (entrée et sortie), son de la tablette |
| `src/scene.js`, `src/disposition.js` | Notes qui tombent et partition |
| `src/mains.js` | Les mains montrées sur le clavier : places calculées d'après les doigtés, déplacements, dessin. Une main dont une note n'a pas de doigté n'est pas montrée. |
| `src/posture.js` | Rappels de posture : un geste à la fois, au plus toutes les 15 minutes, avant une leçon ou un morceau |
| `src/lecteur.js`, `src/app.js`, `src/dessins.js` | Écrans, navigation, dessins |
| `src/seance.js`, `src/studio.js` | Improvisation en boucle et enregistrement de cinq pistes : moteur, puis écran |
| `src/boss-impro.js`, `src/ecran-boss.js` | Combat d'improvisation : règles, puis écran. Le boss joue un motif, le héros le rejoue pour parer, puis improvise ; le boss essaie de rejouer cette impro et chaque note ratée lui fait mal. Le compagnon du héros l'en empêche. Les notes sont dessinées par `src/scene.js`. `src/or-impro.js` dit combien d'or vaut chaque grille. La grille répète les accords d'un motif chaque fois qu'il est rejoué. Chaque grille d'improvisation a son bouton « Combat ». Les échanges et les forces sont au début de `boss-impro.js`. |
| `src/duel-impro.js`, `src/ecran-duel.js` | Duel d'improvisation à deux au même piano : l'un invente, on change de place, l'autre rejoue sur les mêmes accords, puis invente à son tour. L'écran reprend celui du combat. |
| `src/touches.js` | Clavier éclairé au bas des écrans d'improvisation |
| `src/essai.js` | Fichier d'essai pour améliorer la détection : créé sur l'appareil, seulement si on le demande, jamais envoyé. Il contient la voix : ne pas le mettre dans le dépôt. |
| `src/voix.js`, `src/paroles.js`, `src/chansons.js`, `src/chant.js` | Hauteur de la voix et pointage, syllabes, chansons, écran de chant. `chansonDe` tire une mélodie chantable de n'importe quel morceau : une note à la fois, une par temps si c'est trop rapide, et l'application joue le reste. Un joueur peut choisir la voix à la place du piano (`profil.chante`) ; ses étoiles, ses combats et ses fantômes se rangent sous `chant-<id>`. Le son du micro reste sur l'appareil. |
| `src/transcrire.js`, `src/air-voix.js` | Un air chanté devient des notes, puis une leçon maison |
| `src/liaison.js`, `src/reseau.js` | Jeu à deux en direct : messages vérifiés, horloge commune, pointage coop ou bataille (sans écran) ; liaison WebRTC entre deux appareils. L'invitation voyage dans le profil par la synchronisation. Le seul service extérieur (STUN) est nommé dans `reseau.js`. |
| `src/aventure.js` | Mode aventure, activé par chaque joueur : un monstre par morceau, combat féroce au tempo (moment et durée des notes, riposte, défaite) ou doux à son rythme, or selon les étoiles, rangs, boutique, défis en différé (le meilleur combat de chacun est gardé en trace et sert de fantôme aux autres joueurs). Sans écran. |
| `src/ambiance.js` | Ambiance de l'effet porté en aventure (neige, braises, étoiles), derrière les notes, allégée d'elle-même sur un appareil lent |
| `src/geant.js` | Géant de la semaine : une vie commune à la famille, blessée par les étoiles de chacun, et un coffre pour tous ceux qui ont aidé. Chacun n'écrit que sa part, dans son profil. Sans écran ni réseau. |
| `src/saison.js` | Saisons : un mois, un boss, un souvenir et trois airs. Pour en ajouter une : une ligne dans `SAISONS`, son souvenir dans la boutique et ses airs au répertoire. |
| `src/semaine.js` | Semaine du royaume : région envahie et cinq cibles par joueur, tirées de la date, payées une fois par semaine même sur un air connu. Sans écran ni réseau. |
| `src/rayons.js` | Rangement de Morceaux et de Chanter : portes par famille (les `GROUPES` de `src/lecons.js`, qui sont aussi les régions de la carte), Noël devant du 1er décembre au 6 janvier, préférés, raccourcis. Sans écran. |
| `src/carte.js` | Carte du royaume (territoires, frontières partagées entre voisins, route) et chemin de campagne de chaque région, en SVG |
| `src/arene.js` | Affichage du combat, partagé par l'écran de jeu et l'écran de chant : bandeau, grand monstre derrière les notes, coups critiques. En chantant, `src/chant.js` juge chaque note ; une voix absente ou mal captée n'est jamais une faute, et on ne peut perdre qu'avec des écouteurs. |
| `src/toucher.js` | Le toucher, sans écran : force des notes ramenée aux repères de chaque clavier (réglés avec quelques notes douces et fortes), monstre endormi, ruban des notes liées. Les airs à jouer doucement sont dans `BERCEUSES`. |
| `src/grilles.js` | Suites d'accords et styles d'accompagnement |
| `src/lecons.js`, `src/repertoire.js`, `src/defis.js`, `src/partition-texte.js` | Parcours, répertoire et petit langage pour écrire les morceaux. Les leçons `position` enseignent la place de la main et ses déplacements : elles se jouent sans monstre et ne ferment pas les leçons suivantes. |
| `src/fichier-midi.js`, `src/musicxml.js` | Import |
| `src/stockage.js` | Profils, progression, sauvegarde |

## Ajouter un morceau

Dans `src/repertoire.js`, avec `ecrire({ … })`, un `groupe` et un `niveau` de 1 à 3. `C4:.5` est une croche, `R` un silence, `^3` un doigté, `|` une barre de mesure. Une mesure au mauvais nombre de temps lève une erreur.

## Ajouter une chanson à chanter

Les airs de l'ancienne France viennent de « Chants et chansons populaires de la France » (Du Mersan, 1848). Dans `src/chansons.js`, placer les paroles sur un morceau du répertoire, une syllabe par note de la main droite. Un mauvais compte lève une erreur. Seulement des paroles du domaine public. La façon d'écrire les syllabes est expliquée dans `src/paroles.js`.

## Ajouter un monstre ou un objet

Dans `src/aventure.js`, ajouter `['dessin', 'Nom']` (ou `['dessin', 'Nom', 'fichier']` avec une image détourée `images/monstres/fichier.webp` de 384 pixels, à nommer aussi dans `sw.js` ; `python3 outils/detourer.py image.jpg fichier` la détoure depuis un fond magenta ; sa faiblesse et son trésor rare vont dans `SECRETS`) à une rangée de `MONSTRES` : la première pour les morceaux faciles, la troisième pour les plus difficiles. Les rangs et l'or par étoile sont au même endroit. Les objets de la boutique sont dans `BOUTIQUE`, au même endroit : un genre, un dessin, un nom, un prix, un `pouvoir` (la liste des pouvoirs possibles est écrite juste au-dessus) et un `effet`, la phrase qui l'explique au joueur.

## Ajouter une suite d'accords

Dans `src/grilles.js`, copier une entrée de `GRILLES` : les accords en lettres, `|` entre les mesures, les notes sûres et les styles permis.

## Publier

Changer `VERSION` dans `src/version.js` et le numéro du cache dans `sw.js` à chaque publication. Sinon, les tablettes gardent l'ancienne version.

## Limites connues

- Safari ne gère pas Web MIDI : pas d'iPad ni d'iPhone.
- Les reprises des fichiers MusicXML ne sont pas dépliées.
- Les triolets des fichiers importés sont joués correctement, mais écrits de façon approximative.

## Musique et polices

Mélodies du domaine public, arrangements écrits pour l'application. Les mélodies ont été comparées à des recueils ouverts : La Bonne Chanson et Gagnon (projet chanson-encoding), Mutopia, *Chansons de France* de Weckerlin (Project Gutenberg) et des recueils ABC. « Le blues du chat gris » est un air original. Polices Baloo 2 et Bravura sous licence SIL OFL (voir `fonts/`).

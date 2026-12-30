# Tasks

## 1. Paquet et cartes à effets existants

- [x] 1.1 Identifiants `EXT.1` à `EXT.42` dans `main_ext1.csv` ; `GameFactory` ajoute le fichier au paquet principal avec l'extension seulement (test : 182 cartes avec l'option, 140 sans ; `npm run bench:ai` : empreinte inchangée sans l'option)
- [x] 1.2 Colonnes Gain et Contrainte des cartes à effets existants (3, 4, 13, 23, 24, 26, 36, 40 et la partie Gain des autres), récompense `signaltoken` dans `parseRewards` (25) (test : `CardCatalog.test.ts`, `DataLoader.test.ts`)
- [x] 1.3 Planche des cartes de l'extension dans la documentation (3.2 ou une section dédiée) et rangement `EXT.` dans `CardGlossary` (vérifié dans l'aperçu)

## 2. Conditions de mission et missions déclenchables

- [x] 2.1 Conditions 7, 9 (extension de `GAIN_IF_COVERED`), 11, 16, 28, 35, 41, 42 : réalisables seulement condition vraie, récompense une fois (un test par condition, vraie et fausse, partie reçue intacte)
- [x] 2.2 Déclencheurs `GAIN_ON_VISIT_ORBITED` (21) et `GAIN_ON_PASS` (33) (tests : visite d'une planète avec/sans orbiteur ; passage)
- [x] 2.3 Faces : critères et conditions dessinés (`cardFaceModel`), aucun texte brut d'effet (`unsymbolizedParts` vide ou justifié)

## 3. Décomptes de fin de partie

- [x] 3.1 `SCORE_PER_RESERVE` (8, 10) et `SCORE_PER_PLANET` (31, 39) dans le décompte final, catégorie cartes Fin de partie (tests sur une partie terminée ; écran de fin)
- [x] 3.2 Faces des panneaux de fin de partie (symboles et PV)

## 4. Gains calculés et signaux

- [x] 4.1 Retour en main `KEEP_CARD_IF` (1, 5, 14) (tests : condition vraie → carte en main, fausse → défausse, historique)
- [x] 4.2 Gains 6, 12, 15, 18, 27, 30, 32, 34, 38 (un test par carte, partie reçue intacte ; avertissement avant de jouer quand la carte ne rapporte rien : 27)
- [x] 4.3 Signaux 22 et 37 sans donnée (tests : secteurs choisis, aucune donnée gagnée)

## 5. Cartes à choix

- [x] 5.1 Interactions 2, 17, 19, 20, 28, 29 (skill `ajouter-interaction` : registre, `InteractionChoices`, session, robots, fenêtre ; tests côté joueur, session et robot)
- [x] 5.2 Fenêtres de choix et documentation des fenêtres (captures `docMenus` si une fenêtre nouvelle est montrée)

## 6. Robots et vérification

- [x] 6.1 `CardValue` estime chaque nouveau gain ; `CardCatalog.test.ts` : chaque carte de l'extension jouée par un robot sans erreur ; parties de robots avec l'extension (`ExpansionRobotGame.test.ts`)
- [x] 6.2 `documentation.md` (règles des nouveaux effets, interprétations retenues), `.claude/rules/game-rules.md` (cartes de l'extension)
- [x] 6.3 `npm run check`, `npm run test:coverage` (100 % des lignes du moteur), `npm run bench:ai` (empreinte inchangée sans l'extension)

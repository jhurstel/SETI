## 1. Modèle et règles pures

- [x] 1.1 `AlienBoardType.AMIBE`, `Species.amoeba` (9 emplacements, organites `{ id, bonus }`), `Bonus.amoebaSection` et `Bonus.amoeba` ; entrées réclamées par le compilateur (`SPECIES_DOC`, `SPECIES_DOC_SECTIONS`, `SPECIES_SYMBOLS`) ; `cloneGame` copie l'état (test d'immutabilité)
- [x] 1.2 `src/core/amoeba.ts` : sections, emplacement suivant de chaque cercle, emplacements de départ, organites d'une section, `mutate` (tests : suivant libre, organite immobile sauté, voisins qui bougent ensemble, cercle intérieur antihoraire, changement de section, cercle plein)

## 2. Espèce et découverte

- [x] 2.1 `EXPANSION_SPECIES` et `GameFactory.createSpecies` (avec l'option seulement), pistes de 4 cases sans emplacement infini, pioche vide (test : tirage parmi 7 avec l'extension ; `npm run bench:ai` : empreinte inchangée sans l'option)
- [x] 2.2 `SpeciesSystem.setupAmoeba` à la découverte : 5 organites mélangés à graine sur les emplacements de départ (tests : emplacements occupés, reproductible, partie reçue intacte)

## 3. Gains et mutation

- [x] 3.1 Case de piste : bonus des organites de la section ajoutés aux gains puis mutation, message d'historique (tests : section à deux organites, section vide, organite carte piochée, piste pleine)
- [x] 3.2 `processBonuses` sans `ACQUIRING_ALIEN_CARD` quand la pioche et la rangée de l'espèce sont vides, avec note d'historique (test, toutes espèces)
- [x] 3.3 Symbole Amibe de carte dans `processBonuses` : section vide (note), un organite (gain direct), plusieurs (interaction `CHOOSING_ORGANELLE`, skill `ajouter-interaction` : registre, `InteractionChoices.chooseOrganelle`, `CHOICE_HANDLERS`, `ROBOT_HANDLERS`) (tests côté joueur et robot)
- [x] 3.4 Avertissement avant de jouer une carte dont un symbole Amibe ne rapporterait rien (test)
- [x] 3.5 Lecture du CSV : « 1 Amibe rouge » en gain immédiat (`DataLoader`) et `amibe_rouge:1` dans les récompenses (`CardSystem.parseRewards`) (tests de lecture sur une carte de test)

## 4. Robots

- [x] 4.1 Choix de l'organite par simulation dans `AIController` (test : robot face à deux organites)
- [x] 4.2 Parties complètes de l'extension avec l'Amibe en jeu, chaque niveau (`test/ExpansionRobotGame.test.ts`, graines où l'Amibe est tirée)

## 5. Interface

- [x] 5.1 Plateau des organites dans `AlienBoardUI` : deux cercles, sections colorées, flèches de mutation, organites en grand avec infobulle interactive (panneau gardé ouvert) (vérification dans le navigateur sur une partie où l'Amibe est découverte)
- [x] 5.2 Gains des cases : symbole Amibe de la section dans le badge, bonus des organites de la section dans l'infobulle (vérification dans le navigateur)
- [x] 5.3 Symbole Amibe de carte dans `BonusIcons`, `IMMEDIATE` de `cardFaceModel.ts`, fenêtre de choix de l'organite (`ChoiceModal`) (test de composant de la fenêtre ; rendu d'une carte de test avec le symbole)
- [x] 5.4 Historique : organites et symbole Amibe en symboles, mention de la mutation (test de `HistoryList`)
- [x] 5.5 Glossaire : organites, symbole de case et symbole de carte dans `SPECIES_SYMBOLS` (vérification dans la documentation)

## 6. Tutoriel et documentation

- [x] 6.1 Chapitre de l'Amibe dans `speciesChapters.ts` (découverte par la troisième trace, case qui rapporte les organites d'une section et les fait muter), textes dans `tutoriel.md` (résumé de 45 caractères au plus), graine (`npm run tutorial:seed`) et impasses (`npm run tutorial:dead-ends`) ; `TutorialChapters.test.ts`, `TutorialDeadEnds.test.ts`
- [x] 6.2 Graines des chapitres déjà faits avec l'extension revérifiées (`npm run tutorial:seed`), car le tirage change
- [x] 6.3 `documentation.md` : section `<!-- espece:Amibe -->` en 3.5 (règles **R1**…, `{{symboles-espece:Amibe}}` ; la planche `{{cartes-espece:Amibe}}` viendra avec les cartes), masquée tant que l'espèce n'est pas débloquée (`TutorialDocMask.test.ts`)
- [x] 6.4 Règles `.claude/rules/` (game-rules, ui, engine) et skill `ajouter-espece` mis à jour si un retour nouveau apparaît

## 7. Vérification

- [x] 7.1 `npm run check`, `npm run test:coverage` (100 % des lignes et fonctions du moteur), `npm run bench:ai` (empreinte inchangée sans l'extension)
- [x] 7.2 Partie de l'extension dans le navigateur avec l'Amibe découverte : plateau, gains, mutation, symbole de carte de test, fin de partie

## 8. Cartes de l'Amibe (fournies le 2026-12-08)

- [x] 8.1 `amibe.csv` (ET.66 à ET.75) codé : gains, missions, fin de partie ; coquilles du texte corrigées, ET.75 de type Action (confirmé) ; fichier chargé (`CARD_FILES`), plage `ET.66` dans `cardSpecies.ts`, `SPECIES_FILES` du glossaire, `CSVS` du catalogue (`test/CardCatalog.test.ts` : chaque carte lue, chaque effet traité, jouée par un robot)
- [x] 8.2 Effets nouveaux : décompte par trace d'une couleur pour l'espèce (ET.66 à ET.68), PV par case vide des pistes (ET.69), trace marquée pour l'espèce (ET.73), retrait d'un de ses marqueurs des pistes (ET.74, interaction `REMOVING_AMOEBA_MARKER`, joueur, session et robot) (tests dans `test/Amibe.test.ts`)
- [x] 8.3 Faces des cartes (décompte en symboles, déclencheur « pour cette espèce », « PV / case vide »), fenêtre de retrait d'un marqueur (test de composant), planche `{{cartes-espece:Amibe}}` dans la documentation (vérification dans le navigateur des 10 cartes)


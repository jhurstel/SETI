## 1. Modèle et règles pures

- [x] 1.1 `AlienBoardType.ARKHOS`, `ExplorationCard`, `Species.arkhos` (paquet, défausse, cartes mises de côté), `Player.arkhosSecurity`, `Bonus.explorationMinor` et `Bonus.explorationMajor` ; entrées réclamées par le compilateur (`SPECIES_DOC`, `SPECIES_DOC_SECTIONS`, `SPECIES_SYMBOLS`) ; `cloneGame` copie l'état, cartes Exploration figées et partagées (test d'immutabilité)
- [x] 1.2 `src/core/arkhos.ts` : niveau d'une case, cadenas requis, cadenas d'un joueur, couleur d'une carte Sécurité, refus motivé (tests : 0 à 3 cadenas, avant et après distribution)

## 2. Données

- [x] 2.1 Lecture de `arkhos_exploration.csv` (fonction pure, identifiants `EXP.1`–`EXP.9`, espaces et `;` final ignorés) ; écritures manquantes du lecteur de gains ajoutées (« PVs », « Techno quelconque », « Signal quelconque », « Trace Bleu/Jaune/Rouge »…) (test : les 9 cartes, mineure et majeure lues sans reste)
- [x] 2.2 `arkhos_securite.csv` : `CARD_FILES` hors pioche, type lu comme carte Action, action gratuite « Mineure » (`FreeActionType.EXPLORATION_MINOR`, `mapFreeActionType`, `FREE_ACTION_DISCARDS`), colonne `Gain` « 1 Exploration majeure » (skill `modifier-carte`) ; plage `ET.76`–`ET.87` (`SPECIES_CARD_RANGES`, `SPECIES_FILES`, `CSVS` de `CardCatalog.test`) ; récompense `exploration_mineure` de `parseRewards` (tests)

## 3. Espèce et découverte

- [x] 3.1 `EXPANSION_SPECIES` et `GameFactory.createSpecies` (avec l'option seulement), colonnes de 4 cases sans emplacement infini (test : tirage parmi 8 avec l'extension ; `npm run bench:ai` : empreinte inchangée sans l'option)
- [x] 3.2 `SpeciesSystem.setupArkhos` : paquet de 5 et 4 cartes de côté mélangés à graine, une carte Sécurité de chaque couleur par joueur, explorations mineures des marqueurs Découverte (neutres exclus, ordre du tour depuis le découvreur) (tests : distribution, main inchangée, reproductible, partie reçue intacte, 2 marqueurs = 2 explorations)

## 4. Explorations

- [x] 4.1 `SpeciesSystem.explore` et `processBonuses` : carte révélée, récompense mineure ou majeure, défausse, remélange des 9 cartes quand le paquet est vide, sonde majeure hors limite, historique nommant la carte (tests : mineure, deux d'affilée, paquet vide, sonde à la limite, récompense majeure à choix par la file habituelle)
- [x] 4.2 `viewFor` masque le paquet et les cartes mises de côté ; `Revelation` : une exploration est révélatrice (tests vue en ligne et annulation stricte)

## 5. Vaisseau, cadenas et cartes Sécurité

- [x] 5.1 Case de piste d'Arkhos : toute case libre d'un niveau accessible, refus motivé au-delà des cadenas, `lifeTraceOptions` et `speciesTrackWarning` tenant compte du joueur (tests : case de niveau 2 libre prise sans les cases au-dessus, niveau verrouillé, couleur des cartes indifférente, colonne pleine vers l'excédentaire, autres espèces inchangées)
- [x] 5.2 Interaction `DEACTIVATING_SECURITY` après un excédentaire d'Arkhos découverte (skill `ajouter-interaction` : registre, `InteractionChoices.deactivateSecurity`, `CHOICE_HANDLERS`, `ROBOT_HANDLERS`) (tests : acceptée, refusée, carte déjà désactivée, trace de couleur libre, marqueur Découverte avant la découverte sans effet)
- [x] 5.3 Carte Sécurité en main : limite de la main, action gratuite « Mineure », action principale à 2 crédits pour 1 exploration majeure, cadenas conservé une fois jouée ou défaussée (tests)

## 6. Robots

- [x] 6.1 `Determinize` mélange le paquet Exploration et les cartes mises de côté (test : choix du robot indépendant de l'ordre du paquet)
- [x] 6.2 Désactivation et cartes Sécurité par les mêmes opérations, choix par simulation (tests côté robot)
- [x] 6.3 Parties complètes de l'extension avec Arkhos en jeu, chaque niveau (`test/ExpansionRobotGame.test.ts`, graines où Arkhos est tirée)

## 7. Interface

- [x] 7.1 `ArkhosBoard` dans `AlienBoardUI` : colonnes, niveaux et cadenas, gains et marqueurs des cases, case grisée sans assez de cadenas (infobulle), paquet et défausse Exploration en infobulle (test de composant)
- [x] 7.2 Plateau joueur : cartes Sécurité devant le joueur et cadenas ; carte Sécurité en main avec son coin « Mineure »
- [x] 7.3 Symboles d'exploration mineure et majeure : `BonusIcons`, `IMMEDIATE` de `cardFaceModel.ts`, historique (`HistoryBoardUI`), glossaire (`SPECIES_SYMBOLS`) ; vérification visuelle des 12 cartes Sécurité et des 9 cartes Exploration
- [x] 7.4 Fenêtre de désactivation (`ChoiceModal`, refus par `RefuseIcon`) (test de composant)

## 8. Tutoriel et documentation

- [x] 8.1 Chapitre d'Arkhos (`speciesChapters.ts`, `tutoriel.md` : découverte, exploration, désactivation, case de niveau 1), graine (`npm run tutorial:seed`) et impasses (`npm run tutorial:dead-ends`) — la case de niveau 1 est présentée dans le texte, sans pose dans le chapitre
- [x] 8.2 `documentation.md`, section 3.5 : `<!-- espece:Arkhos -->`, règles **R1**…, symboles et cartes de l'espèce (masqués tant qu'elle n'est pas débloquée) ; `.claude/rules/engine.md` et `game-rules.md` (paragraphe Arkhos)
- [x] 8.3 Skill `ajouter-espece` : retours nouveaux (paquet propre à l'espèce, cartes devant le joueur, condition par joueur sur une piste)

## 9. Vérification

- [x] 9.1 `npm run check`, `npm run test:coverage` (100 % des lignes du moteur), `npm run bench:ai` (empreinte inchangée sans l'extension)
- [ ] 9.2 Relecture visuelle d'une partie de l'extension avec Arkhos (découverte, exploration, désactivation, niveaux)

## Workflow follow-up

- Archiver le changement (`/openspec-archive-change`) une fois appliqué et relu.

---
name: ajouter-espece
description: Ajouter une espèce Alien à SETI (de l'extension ou non) sur le modèle des Glyphides : modèle et jetons, symboles propres, pistes du plateau, cartes CSV et leur codage, mise en jeu à la découverte, gains, décompte, robots, dessin du plateau et des jetons, glossaire, tutoriel, documentation, sauvegardes, tests. À utiliser quand l'utilisateur décrit une nouvelle espèce (Arkhos, Amibe…).
---

# Ajouter une espèce

Référence : les Glyphides (`src/core/glyphs.ts`, `SpeciesSystem.setupGlyphides`, `test/Glyphides.test.ts`, `src/ui/components/GlyphIcon.tsx`, `TranslationBoard.tsx`). Règles de l'espèce : celles que l'utilisateur décrit (les fiches d'espèce ne sont pas dans les PDF du dépôt) ; vérifier les points douteux avec lui (moment de la mise en jeu, qui gagne quoi, lunes comprises ou non…) avant d'écrire la proposition. C'est une évolution notable : `/openspec-propose` (capacité propre à l'espèce + `game-rules`, `board-display`, `tutorial`, `robots`).

## 1. Modèle (core, pur)

- `AlienBoardType.<ESPECE>` (`src/core/model/enums.ts`) ; le compilateur réclame alors une entrée dans `SPECIES_DOC` (tutoriel), `SPECIES_DOC_SECTIONS` (`AlienBoardUI`) et `SPECIES_SYMBOLS` (`SymbolGlossary`).
- Espèce de l'extension : l'ajouter à `EXPANSION_SPECIES` (`src/engine/Board.ts`), **jamais** à `BASE_SPECIES` (même graine, même partie sans l'option ; l'empreinte de `npm run bench:ai` doit rester celle de `main`). Ne la créer dans `GameFactory.createSpecies` qu'avec l'option.
- État propre : un champ de `Species` (comme `glyphs?: GlyphState`) et, pour le joueur, un champ de `Player` (comme `glyphs`) ; nouveaux symboles en enum aux libellés français du CSV (`GlyphSymbol`). Règles pures (séries, décompte, emplacement ouvert, refus motivés) dans un module `src/core/<espece>.ts`.
- Gains propres aux cartes : un champ de `Bonus` (`glyph`), un pour les emplacements de piste (`glyphToken`).
- Sauvegardes : un champ obligatoire nouveau sur `Player` → `SAVE_VERSION` + migration (`src/core/GamePersistence.ts`), états du journal compris.

## 2. Cartes (`public/cards/<espece>.csv`, skill `modifier-carte`)

- Numéros `ET.n` **à la suite** des espèces existantes (Glyphides : ET.56 à ET.65) ; ajouter la plage à `SPECIES_CARD_RANGES` (`src/ui/cardSpecies.ts`) et le fichier à `CARD_FILES` (`GameFactory`), à `SPECIES_FILES` (`CardGlossary`) et à `CSVS` (`test/CardCatalog.test.ts`).
- Colonnes `Gain` et `Contrainte` : réutiliser les déclencheurs existants (`GAIN_ON_SCAN`, `GAIN_ON_TECH:<couleur>`, `GAIN_ON_LIFETRACE:any`, `GAIN_ON_ORBIT_OR_LAND`, `GAIN_ON_LAUNCH`, `GAIN_IF_LIFETRACES_ALL_COLORS:<espèce>`…), en ajoutant les récompenses propres à `CardSystem.parseRewards` ; un effet nouveau (choix « A OU B », fin de partie) dans `DataLoader.parsePassiveEffects`, traité par `PlayCardEffects` ou `ScoreManager`. Action gratuite propre : valeurs de `FreeActionType` + `FREE_ACTION_DISCARDS` (`CardSystem`) + `DataLoader.mapFreeActionType`.

## 3. Règles (systems)

- Mise en jeu : un cas dans `SpeciesSystem.discoverSpecies` (`setup<Espece>` : tirages par `random()`/`ResourceSystem.shuffle`, jamais `Math.random`).
- Pistes : `fixedSlots` / `infiniteSlots` dans `createSpecies` ; une récompense non standard est appliquée dans `SpeciesSystem.placeLifeTrace` (comme `takeBoardGlyph`).
- Gains sur le plateau commun : un appel court dans le système de l'événement (`ScanSystem.coverSector`, `ProbeSystem.orbitProbe` / `landProbe`, `TechnologySystem.acquireTechnology`), qui modifie la copie et rend le texte de l'historique.
- Action gratuite propre : commande (`src/session/commands.ts`) et cas de `GameSession.apply`, règle dans `SpeciesSystem` avec refus motivés.
- Choix à faire : une interaction (skill `ajouter-interaction` : registre, `InteractionChoices`, `CHOICE_HANDLERS`, `ROBOT_HANDLERS`).
- Décompte : `ScoreManager.calculateSpeciesBonuses` (détail dans `details.speciesBonuses`) et cartes de fin de partie.
- Information cachée (pile face cachée…) : la masquer dans `viewFor` (`src/session/PlayerView.ts`).

## 4. Robots

Mêmes opérations que le joueur : action gratuite candidate dans `AITurn.tryBestFreeAction` (comme `decipherOptions`), choix par simulation dans `AIController`, valeur d'un état dans `AIEvaluator` (le décompte final anticipé compte déjà ce que `ScoreManager` compte ; ajouter un poids seulement pour le potentiel, dans `EXPANSION_WEIGHTS`). Parties complètes : `test/ExpansionRobotGame.test.ts`.

## 5. Interface

- Jetons et symboles en SVG dans `src/ui/components/` (comme `GlyphIcon`), dos compris ; noms de cartes particuliers par `CardNameText`.
- Plateau de l'espèce : `AlienBoardUI` (jetons des emplacements, icône d'en-tête avec infobulle, plateau annexe cliquable comme `TranslationBoard`), jetons posés sur le plateau commun (`SectorDetails`, `PlanetBoardUI`, `TechnologyBoardUI`), compteurs du joueur (`PlayerResources`), fenêtre de choix (`GameModals`, `ChoiceModal`). Aucune règle dans un handler : une commande.
- Glossaire : `SPECIES_SYMBOLS` (`SymbolGlossary.tsx`).

## 6. Tutoriel et documentation

- Chapitre d'espèce dans `src/tutorial/speciesChapters.ts` (position reproductible, deux emplacements de découverte occupés, troisième trace par le joueur, mécanique principale pratiquée), textes dans `public/docs/tutoriel.md`, graine (`npm run tutorial:seed`) et impasses (`npm run tutorial:dead-ends`).
- `public/docs/documentation.md`, section 3.5 : `<!-- espece:Nom -->`, `#### Nom`, règles **R1**…, `{{symboles-espece:Nom}}`, `{{cartes-espece:Nom}}` (masquée tant que l'espèce n'est pas débloquée, `test/TutorialDocMask.test.ts`).

## 7. Tests et vérification

`test/<Espece>.test.ts` avec une vraie partie de l'extension où l'espèce occupe un plateau (`glyphidesGame()` : `alienBoards[0].speciesId`, `pendingDiscoveries` puis `resolvePendingDiscoveries`) : mise en jeu, chaque gain, chaque refus avec sa raison, partie reçue intacte, décompte, robot, vue en ligne. Composants : `test/components/`. Puis `npm run check`, `npm run test:coverage` (100 % des lignes du moteur) et `npm run bench:ai` (empreinte inchangée sans l'extension).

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

Aucune règle dans un handler : une commande. Les points ci-dessous sont les retours obtenus sur les Glyphides : les appliquer d'emblée.

### Jetons de l'espèce posés sur le plateau commun

- **Un jeton (ce qu'on gagne) et un symbole de carte (une ressource) ne se dessinent pas pareil.** Jeton : `GlyphIcon` (écusson, dos compris). Symbole qu'une carte rapporte : `GlyphCardSymbol` (sans écusson, contour d'emplacement, ressource en petit dans le coin en partie, « ? » estompé tant qu'il ne rapporte rien).
- Chaque jeton posé est dessiné **en grand**, avec l'infobulle commune `GlyphToken` / `GlyphTokenCaption` : « Jeton … », puis en italique comment le récupérer (« Couvrir le secteur pour récupérer », « Orbiter ou Atterrir pour récupérer », « Rechercher cette technologie pour récupérer »).
  - Secteur (`SectorDetails`) : dans le coin droit du secteur (fin du nom dans le sens de lecture), par-dessus la piste ; pas mêlé aux symboles du prochain gain de couverture.
  - Planète : dans **sa case du système solaire** (pas sur le panneau Planètes). Une planète d'un disque rotatif : position calculée dans le repère du disque et **contre-rotation** du jeton (`rotationAngle1/2/3`, Oumuamua +60°), sinon il tourne et se renverse. Dans la fenêtre de la planète (système solaire et panneau Planètes : `PlanetGlyphToken`), en grand dans le coin haut droit **du corps** de la fenêtre, pas de l'en-tête (l'en-tête du système solaire a une ligne de plus).
  - Tuile de technologie : coin bas droit, assez grand, avec sa propre infobulle (elle remplace celle de la tuile au survol), et ajouté aux « Gains immédiats » de `TechTooltip`.
- Une infobulle où la souris peut entrer, ouverte depuis un panneau repliable (plateau Alien), doit **garder le panneau ouvert** : `setIsPinnedTooltipOpen` d'`AlienBoardUI` (voir le plateau Traduction et `pinningTooltip` des cartes de la rangée Alien).

### Plateau de l'espèce (`AlienBoardUI`)

- Le jeton d'un emplacement de piste est un **gain comme les autres** : dans le badge des gains de la case (en bas à droite) et dans l'infobulle de la case ; une case sans gain (emplacement infini vide) n'affiche pas « Aucun » (`isEmptyBonus` → pas de ligne Bonus).
- Les jetons des joueurs ne vont **pas dans les ressources** du plateau joueur : dans l'infobulle de l'icône à côté du nom de l'espèce, en tableau (une colonne alignée par symbole, zéros compris, PV de la série en fin de ligne).
- Plateau annexe (comme `TranslationBoard`) : pas de cadre, de titre ni de liste de jetons ; emplacements assez grands ; dépendances entre emplacements montrées par des traits (pleins une fois la condition remplie). Le choix se fait **dans l'infobulle interactive de l'emplacement** : la liste des jetons posables (clic = commande), ou « Aucun … disponible ». Un emplacement rempli ne montre que sa ressource.
- L'icône de règles de l'en-tête mène à la section de l'espèce (`SPECIES_DOC_SECTIONS` = ancre du titre de 3.5).

### Cartes de l'espèce (`cardFaceModel.ts`, `CardFace`, `BonusIcons`)

- Tout nouveau champ de `Bonus` doit être **dessiné par `BonusIcons`** (sinon il ne s'affiche nulle part : coin d'action gratuite, gains, récompenses de mission) avec une infobulle qui dit ce qu'il rapporte.
- Toute nouvelle cible de la colonne Gain (`GAIN:<CIBLE>` lue par `DataLoader`) a son entrée dans `IMMEDIATE` (`cardFaceModel.ts`) : `GAIN:SIGNAL_TOKEN` et `GAIN:GLYPH` manquaient.
- Un effet de choix (« A OU B ») devient des segments `bonus`, `or`, `bonus` dans `describeCard` (pas un segment texte invisible). Un décompte de fin de partie a son entrée dans `SCORE_EFFECTS` et `scoreSymbols` (le jeton face cachée de l'espèce à la place de « jeton … » : `ConditionSymbol` dédié).
- Ressource dépendant de la partie (symbole déchiffré) : lue dans un contexte fourni par `BoardUI` (`GlyphRewardsContext`, `ui/glyphRewards.ts`), forcé à `null` dans la documentation (`DocumentationModal`) : la documentation ne montre jamais l'état d'une partie.
- Dans les cercles de mission, réduire le symbole (`zoom`) pour que son coin (ressource, « ? ») reste dans le cercle.
- Vérifier visuellement toutes les cartes de l'espèce (rendu direct de `CardFace` dans le navigateur, avec et sans contexte de partie) : chaque symbole doit être dessiné, rien ne doit manquer ni déborder.

### Historique, fenêtres, glossaire

- Historique (`HistoryBoardUI`) : les messages du moteur qui nomment les jetons ou symboles de l'espèce (« gagne le jeton … X », « 1 X », « X non déchiffré ») deviennent leurs icônes (motif dédié comme `GLYPH_PATTERN`, jeton en écusson, symbole de carte sans ressource) ; toute nouvelle ressource du joueur aussi (`RESOURCE_ICON_KINDS`, jeton Signal).
- Fenêtre de choix (`GameModals`, `ChoiceModal`) : mêmes symboles que les cartes.
- Glossaire : `SPECIES_SYMBOLS` (`SymbolGlossary.tsx`), jeton et symbole de carte décrits séparément.

### Retours d'Arkhos

- **Paquet propre à l'espèce** (cartes Exploration) : données figées et partagées (`cloneSpecies`), lues par une fonction pure (`parseExplorationCards`, chargée par `DataLoader.loadExpansion`) ; mélange à graine ; `viewFor` remplace les cartes cachées par des dos (nombre conservé), `Revelation` connaît les cartes révélées, `Determinize` redistribue les cartes cachées pour les robots.
- **Cartes devant le joueur** (Sécurité) : champ à part (`Player.arkhosSecurity`), jamais dans `player.cards` tant qu'elles ne sont pas en main (sinon toutes les règles de la main devraient les filtrer) ; copiées par `clonePlayer`.
- **Condition par joueur sur une piste** (cadenas) : refus motivé dans `placeLifeTrace`, et `lifeTraceOptions(game, couleur, joueur)` pour que robots, avertissement et interface n'offrent que les cases permises.
- Une espèce sans pioche Alien ni carte de découverte : sauter `distributeDiscoveryCards` et la rangée dans `discoverSpecies`, masquer `SpeciesCardArea`.

## 6. Tutoriel et documentation

- Chapitre d'espèce dans `src/tutorial/speciesChapters.ts` (position reproductible, deux emplacements de découverte occupés, troisième trace par le joueur, mécanique principale pratiquée), textes dans `public/docs/tutoriel.md` (résumé du chapitre : 45 caractères au plus, sinon coupé dans le menu ; vérifié par `test/TutorialText.test.ts`), graine (`npm run tutorial:seed`) et impasses (`npm run tutorial:dead-ends`).
- `public/docs/documentation.md`, section 3.5 : `<!-- espece:Nom -->`, `#### Nom`, règles **R1**…, `{{symboles-espece:Nom}}`, `{{cartes-espece:Nom}}` (masquée tant que l'espèce n'est pas débloquée, `test/TutorialDocMask.test.ts`).

## 7. Tests et vérification

`test/<Espece>.test.ts` avec une vraie partie de l'extension où l'espèce occupe un plateau (`glyphidesGame()` : `alienBoards[0].speciesId`, `pendingDiscoveries` puis `resolvePendingDiscoveries`) : mise en jeu, chaque gain, chaque refus avec sa raison, partie reçue intacte, décompte, robot, vue en ligne. Composants : `test/components/` (plateau annexe : choix dans l'infobulle, refus « Aucun … disponible »). Puis `npm run check`, `npm run test:coverage` (100 % des lignes du moteur) et `npm run bench:ai` (empreinte inchangée sans l'extension).

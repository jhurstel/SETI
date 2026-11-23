# Design

## Context

Le jeu de base a 5 espèces décrites dans `GameFactory.createSpecies` (pistes `fixedSlots` / `infiniteSlots`, cartes d'un CSV) et tirées par `BoardManager.createAlienBoards` (mélange de `Object.values(AlienBoardType)`). La mise en jeu propre à une espèce passe par `SpeciesSystem.discoverSpecies`. Le scan (`ScanSystem`, `ScanSectorAction`) crée `SELECTING_SCAN_CARD`, résolu par `InteractionChoices.selectScanCard` ; la rangée est réapprovisionnée à la fin de l'action (`GameSession`, `AITurn`). Les bonus sont un `Bonus` traité par `ResourceSystem.processBonuses` et lus du CSV par `DataLoader`. Sauvegardes en version 5.

L'extension arrive en trois temps ; ce changement pose le cadre (option), le jeton Signal et les Glyphides. Il doit laisser le jeu de base identique, robots compris, quand l'option est désactivée.

## Goals / Non-Goals

**Goals :**
- Une option de partie unique `expansion` (extension Agences spatiales), gardée dans `game.options`, qui sert aussi aux changements suivants (cartes, Arkhos, Amibe, agences).
- Jeton Signal : ressource et usage pendant l'action Scanner.
- Glyphides complètes : jetons, plateau, plateau Traduction, cartes, décompte, robots, interface, tutoriel, documentation.
- Une skill `ajouter-espece` tirée de ce travail.

**Non-Goals :**
- 42 cartes (`main_ext1.csv` vide), Arkhos, Amibe, agences, Démarrage rapide, 4 manches, signaux neutres.
- Réglage SPSA de nouveaux poids : on mesure, on ne règle que si l'écart est net.

## Decisions

### Option de partie (core, engine, session)
- `Game.options?: { expansion?: boolean }` (`core/model/game.ts`). `GameFactory.createGame(..., options)` et `GameSetup.newGame(seats, { expansion })`.
- **Tirage inchangé sans l'option** : `createAlienBoards(expansion)` mélange la liste des espèces de base (`BASE_SPECIES`) sans l'option, et `BASE_SPECIES + GLYPHIDES` avec. Ajouter `GLYPHIDES` à l'enum ne doit pas changer l'ordre des tirages du jeu de base : la liste de base est écrite explicitement, pas `Object.values`. Vérifié par un test : même graine sans l'option → même partie qu'avant (empreinte du banc `bench:ai` inchangée).
- Les cartes de l'extension (`glyphides.csv`, plus tard `main_ext1.csv`) sont toujours chargées par `DataLoader` (comme les autres espèces) mais seulement utilisées avec l'option.
- Alternative écartée : une option par contenu (cartes / espèces / agences) : l'utilisateur a choisi une seule option.

### Jeton Signal (core, systems, engine)
- `Player.signalTokens: number` (0 par défaut) ; `Bonus.signalToken?: number` (CSV « Jeton Signal »), appliqué par `ResourceSystem.processBonuses`.
- Pendant l'action Scanner : après `SELECTING_SCAN_CARD` (et ses suites), si le joueur a des jetons et qu'il en a utilisé moins de 2 dans cette action, une interaction facultative `USING_SIGNAL_TOKEN` (`{ used: number, sequenceId }`) lui propose de défausser un jeton puis de choisir une carte de la rangée ; le choix réutilise la règle de `selectScanCard` (défausse, secteur de sa couleur). Renoncer (`SKIP`) termine. Elle n'est créée que par `ScanSectorAction` (pas par les effets de carte qui marquent des signaux). Nouvelle interaction : skill `ajouter-interaction` (registre, `CHOICE_HANDLERS`, `ROBOT_HANDLERS`, `InteractionChoices.useSignalToken`).
- La rangée reste non réapprovisionnée jusqu'à la fin de l'action (comportement existant) : au plus 2 cartes restent après la carte du scan, d'où la limite de 2.

### Glyphides : modèle (core)
- `AlienBoardType.GLYPHIDES = "Glyphides"`, `GlyphSymbol` (7 valeurs FR : `Lune`, `Ampoule`, `Triangle`, `Carré`, `Rond`, `Etoile`, `Nuage`, utilisées par le CSV).
- `Species.glyphs?: GlyphState` : `pile: GlyphSymbol[]` (face cachée), `onSectors: Record<sectorId, GlyphSymbol>`, `onPlanets: Record<planetId, …>`, `onTechStacks: Record<stackId, …>`, `onBoard: { bottom: Record<LifeTraceType, …>, infinite: Record<LifeTraceType, …> }`, `translation: { slots: { reward: Bonus, glyph?: GlyphSymbol }[] }` (index 0–3 bas, 4–6 haut ; l'emplacement haut `i` est ouvert si `i-4` et `i-3` sont occupés).
- `Player.glyphs: GlyphSymbol[]`.
- `Bonus.glyph?: { symbol: GlyphSymbol, amount: number }[]` pour les symboles des cartes, et `Bonus.glyphToken?: boolean` pour « le jeton de l'emplacement » des pistes.
- `Bonus.choice?: Bonus[]` pour « A OU B » si le modèle n'a pas déjà un choix équivalent (à vérifier dans `DataLoader` : sinon, interaction de choix existante `CHOOSING_BONUS_ACTION`).

### Glyphides : règles (systems)
- Pistes dans `createSpecies` : `fixedSlots` = `[{ pv: 7, glyphToken: true }, { pv: 3, speciesCard: 1 }, { pv: 2, speciesCard: 1 }]` par couleur, `infiniteSlots` = `{ glyphToken: true }`.
- `SpeciesSystem.setupGlyphides(game)` appelé par `discoverSpecies` : mélange les 35 jetons (`random()`), en pose sur les 8 secteurs, les 7 planètes (hors Terre), les piles dont la technologie du dessus porte encore les 2 PV, les 6 emplacements du plateau ; le reste en pile.
- Gains : `SpeciesSystem.takeGlyph(game, playerId, where)` appelé par `ScanSystem` (couverture : le gagnant du secteur), `ProbeSystem` (orbite, atterrissage sur la planète ou ses lunes), `TechnologySystem` (recherche du dessus d'une pile), et par `processBonuses` pour `glyphToken` (emplacement marqué ; l'infini est réapprovisionné depuis la pile, sinon vide).
- Déchiffrer : action gratuite `DECIPHER_GLYPH { symbol, slotIndex }` (`session/commands.ts`), règle `SpeciesSystem.decipherGlyph` + `canDecipher` (`RuleCheck`), gain par `processBonuses`. Disponible pendant le tour du joueur, hors interaction en cours (règle des actions gratuites de `GameSession`).
- Symboles des cartes : `processBonuses` traduit `glyph` en la ressource de l'emplacement où le symbole est déchiffré, rien sinon (historique : « Triangle non déchiffré : aucun gain ») ; `ResourceSystem.lostBonusWarning` avertit avant une défausse pour action gratuite sans effet.
- Missions des cartes ET.3 à ET.10 : déclencheurs existants si possible (`GAIN_ON_ORBIT`/`LAND`, `GAIN_ON_TECH:<catégorie>`, `GAIN_ON_SCAN`, `GAIN_ON_LAUNCH`, `GAIN_ON_ANY_LIFETRACE`, condition « une trace de chaque couleur pour cette espèce ») avec une récompense Glyphe ; codage des colonnes `Gain` et `Contrainte` de `glyphides.csv` (skill `modifier-carte`), effet manquant ajouté au moteur avec son test du catalogue.
- Décompte : `ScoreManager` ajoute la catégorie « Jetons Glyphe » (séries : on retire une fois chaque symbole présent tant qu'il en reste, barème 1/3/5/8/11/15/20) et les cartes Fin de partie `GLYPH_MOST_SYMBOL:3` (ET.1) et `GLYPH_LARGEST_SET:1` (ET.9).

### Session et en ligne
- `GameSetup.newGame(seats, { expansion })`, `GameRoom` et `protocol.ts` : champ `expansion` à la création de salle, dans la liste et le salon. Version mineure (`package.json`, `GAME_VERSION`).
- `PlayerView.viewFor` masque l'ordre de la pile face cachée de jetons Glyphe (comme une pioche).

### Robots (ai)
- `ROBOT_HANDLERS.USING_SIGNAL_TOKEN` : simulation des cartes de la rangée par la même opération (meilleur secteur, ou renoncer).
- Déchiffrer : nouvelle action gratuite candidate dans `AITurn` (comme les échanges), évaluée par la simulation.
- `AIEvaluator` : valeur d'un jeton Signal et d'un jeton Glyphe non posé (via le barème des séries), poids par défaut raisonnables ; mesure `npm run tune:ai -- levels` et `compare` sur une cinquantaine de parties avec l'extension, et contrôle de l'empreinte `bench:ai` sans elle.

### Interface (ui)
- Case à cocher « Extension Agences spatiales » dans Nouvelle partie et dans la création de salle en ligne.
- Plateau joueur : compteurs de jetons Signal et Glyphe (par symbole, icône `GlyphToken`).
- Système solaire, planètes, technologies : jeton dessiné sur son emplacement, infobulle.
- `AlienBoardUI` : plateau des Glyphides (pistes, jetons des emplacements) surmonté du plateau Traduction cliquable (choix du jeton puis de l'emplacement).
- Glossaire : symboles des glyphes, jeton Signal, dos de jeton ; `{{symboles-espece:Glyphides}}`, `{{cartes-espece:Glyphides}}` ; faces de cartes (`CardFace`) avec les symboles Glyphe.

### Tutoriel
- `speciesChapters.ts` : chapitre `glyphides` (position avec `expansion: true`, deux traces posées, troisième par le joueur, gain d'un jeton, déchiffrement) ; textes dans `tutoriel.md` ; `npm run tutorial:seed` et `tutorial:dead-ends`.

### Sauvegardes
- `SAVE_VERSION` 6 : migration 5 → 6 qui ajoute `signalTokens: 0` et `glyphs: []` aux joueurs (états d'annulation compris) ; `options` absent = sans extension.

## Risks / Trade-offs

- [Changer les tirages du jeu de base] → liste d'espèces de base explicite, test de non-régression avec graine fixe et empreinte `bench:ai`.
- [Règles imprécises : moment exact du gain sur un secteur couvert, jetons d'un secteur re-couvert] → suivre les réponses de l'utilisateur (gagnant de la couverture, jeton non remplacé), noter tout cas douteux dans la documentation.
- [Coût des robots : nouvelle action gratuite à évaluer] → déchiffrer n'est proposé que si le joueur a un jeton et un emplacement permis ; mesurer le temps par étape au banc.
- [Interface chargée] → plateau Traduction dans le panneau de l'espèce, compteurs compacts sur le plateau joueur.

## Migration Plan

Sauvegardes migrées (5 → 6) ; protocole en ligne : version mineure, les anciens clients sont refusés comme d'habitude. Pas de retour arrière particulier : sans l'option, le jeu est inchangé.

## Open Questions

- Noms définitifs des cartes Glyphides (provisoires en attendant).
- Faces des jetons : dessins SVG faits à partir de la description (symbole sur fond de couleur, dos « atome » vert), sans l'image du jeu.

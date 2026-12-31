---
paths:
  - "src/core/expansion*.ts"
  - "src/core/agencyRules.ts"
  - "src/core/model/agencies.ts"
  - "src/core/{amoeba,arkhos,glyphs}.ts"
  - "src/systems/AgencySystem.ts"
  - "src/systems/ExpansionCardEffects.ts"
  - "src/systems/SpeciesSystem.ts"
  - "public/agencies/**"
  - "public/cards/*_ext1.csv"
---

# Extension Agences spatiales : moteur

- **Option** : `game.options.expansion` (`isExpansion`, `EXPANSION_SETUP`, `NEUTRAL_ID`, `core/expansion.ts`), fixée à la création (`GameFactory.createGame(…, options)`, `GameSetup.newGame(…, { expansion })`, salle en ligne). Sans elle, aucun tirage ni état de plus : `BASE_SPECIES` (`engine/Board.ts`) garde l'ordre du jeu de base, `createSpecies` n'ajoute les Glyphides qu'avec l'option.
- **Données** : `core/expansionData.ts` (pur : `parseResources`, `parseQuickStarts`, `parseAgencies`), lu par `DataLoader.loadExpansion` ; `game.expansion` garde les agences et les cartes Démarrage rapide (figées, partagées par les copies) et la pioche restante.
- **Agences** : `core/agencyRules.ts` (pur : `actionCost` des actions principales — Fenwick, Deep Sky, tuiles Xenolab —, `probeLimitBonus`, `hasTechAbility` pour toute capacité de technologie, qui tient compte des technologies posées par Helion et empruntées par Turing) ; `systems/AgencySystem.ts` (mise en place : `dealSetup`, `chooseSetup`, `resolveSetup`, `placeTop` ; action gratuite : `canUseAction`, `applyAction`, `rearmActions` aux revenus, `endTurn` ; crochets : `onResearch`, `onPlayCard`, `launchSignal`, `onLifeTrace` ; Futurespan : `prepareCard`, `takePreparedCard` ; emplacements Récompense de Cosmos et Helion, missions déclenchables de l'agence : `REWARD_SLOTS` et `rewardSlotsOf` de `agencyRules`, déclenchés par `onPlayCard`/`onResearch` dans `AgencyState.triggeredSlots`, recouverts par `claimRewardSlot`, comptés par `CardSystem.unclaimedMissionWarning`). Commandes : `SETUP_CHOICE` (acceptée de tout joueur en phase SETUP, la session fait choisir les robots, résout la mise en place puis enchaîne les réservations de l'agence), `AGENCY_ACTION`, `CLAIM_AGENCY_SLOT`, `PREPARE_CARD`, `PLAY_PREPARED_CARD`, drapeau `xenolab` de `LAUNCH_PROBE`, `SCAN`, `RESEARCH_TECH`. Skill `ajouter-agence`.
- **Jeton Signal** : `player.signalTokens`, `Bonus.signalToken`, interaction `USING_SIGNAL_TOKEN` créée par `ScanSystem.performScanAction` (`InteractionChoices.spendSignalToken`, 2 au plus).
- **Neutres** (2 joueurs) : marqueurs de propriétaire `NEUTRAL_ID` (signaux, orbiteurs, traces) ; `ScanSystem.coverSector` ne donne jamais la couverture au neutre.
- **Amibe** : `core/amoeba.ts` (pur : géométrie, départ, organites d'une section, `mutateOrganelles`, `amoebaSectionName`) ; `SpeciesSystem.setupAmoeba`, `takeSectionOrganelles` ; symbole de carte dans `ResourceSystem.processBonuses` ; interactions `CHOOSING_ORGANELLE` (`InteractionChoices.chooseOrganelle`) et `REMOVING_AMOEBA_MARKER` (ET.74 : `SpeciesSystem.removeAmoebaMarker`, `amoebaMarkers`, `InteractionChoices.removeAmoebaMarker`).
- **Arkhos** : `core/arkhos.ts` (pur : gains des niveaux `ARKHOS_LEVEL_BONUSES`, cadenas `padlocksOf`, refus `levelRefusal`, couleur des cartes Sécurité, lecture des cartes Exploration `parseExplorationCards`) ; `SpeciesSystem.setupArkhos` (paquet de 5, 4 de côté, cartes Sécurité devant les joueurs, explorations des marqueurs Découverte), `explore` (appelée par `ResourceSystem.processBonuses` pour `Bonus.explorationMinor` / `explorationMajor`), `deactivateSecurity` ; interaction `DEACTIVATING_SECURITY` (`InteractionChoices.deactivateSecurity`) après un emplacement excédentaire d'Arkhos découverte ; action gratuite `FreeActionType.EXPLORATION_MINOR` des cartes Sécurité.
- **Glyphides** : `core/glyphs.ts` (pur : lettres des noms, séries, plateau Traduction, refus du déchiffrement) ; `SpeciesSystem.setupGlyphides`, `takeGlyph`, `takeBoardGlyph`, `decipherGlyph` (commande `DECIPHER_GLYPH`) ; symboles des cartes convertis par `ResourceSystem.processBonuses` (`Bonus.glyph`) ; interaction `CHOOSING_GLYPH_GROUP`. Skill `ajouter-espece`.
- **Cartes du paquet principal** (`main_ext1.csv`) : `systems/ExpansionCardEffects.ts` (effets lus après les gains, importé par le seul `InteractionResolver`, hors du cycle des systèmes) et `core/expansionCards.ts` (pur : options des cartes à choix, `playCardWarning`) ; choix dans `InteractionChoices` (`revealSymbolCards`, `spendCredits`, `orbiterToProbe`, `discardForTripleAction`, `discardForRevenues`, `takeBackMission`) ; détail des règles : `.claude/rules/game-rules.md`.

# Design

## Context

Le jeu de base a 5 espèces décrites dans `GameFactory.createSpecies` (pistes `fixedSlots` / `infiniteSlots`, cartes d'un CSV) et tirées par `BoardManager.createAlienBoards` (mélange de `Object.values(AlienBoardType)`). La mise en jeu propre à une espèce passe par `SpeciesSystem.discoverSpecies`. La partie dure `GAME_CONSTANTS.MAX_ROUNDS` = 5 manches (`game.maxRounds`, piles de fin de manche 1 à 4 dans `initializeGame`) ; la phase `SETUP` fait réserver chaque joueur à tour de rôle (`TurnManager.advanceSetup`) avec les ressources et revenus de départ fixes (`createPlayer`, constantes `INITIAL_*`) ; les revenus sont perçus à la fin de chaque manche (`TurnManager`, `calculateRevenues`). Le scan (`ScanSystem`, `ScanSectorAction`) crée `SELECTING_SCAN_CARD`, la rangée est réapprovisionnée à la fin de l'action. Les secteurs ne connaissent que des marqueurs de joueurs (`Sector.signals[].markedBy`, `playerMarkers`) ; les traces neutres existent déjà (paliers neutres). Les actions gratuites des cartes sont un enum `FreeActionType`. Sauvegardes en version 5.

L'extension doit laisser le jeu de base identique, robots compris, quand l'option est désactivée.

## Goals / Non-Goals

**Goals :**
- Option de partie unique `expansion` (`game.options`) qui impose tout le contenu disponible de l'extension.
- Partie en 4 manches, mise en place avec agences et cartes Démarrage rapide, 11 agences, ajustement neutre à 2 joueurs.
- Jeton Signal ; Glyphides complètes (jetons, plateaux, cartes, décompte, robots, interface, tutoriel, documentation).
- Skills `ajouter-espece` et `ajouter-agence`, la seconde suivie pour chaque agence.

**Non-Goals :**
- 42 cartes (`main_ext1.csv` vide), Arkhos, Amibe, mode solo officiel, 5 manches avec agences, Démarrage rapide sans agences.
- Réglage SPSA de nouveaux poids : on mesure, on ne règle que si l'écart est net.

## Decisions

### Option de partie et mise en place (core, engine, session)
- `Game.options?: { expansion?: boolean }` ; `GameFactory.createGame(noms, humainPremier, graine, options)`, `GameSetup.newGame(seats, { expansion })`.
- **Tirages du jeu de base inchangés** : sans l'option, `createAlienBoards` mélange une liste explicite `BASE_SPECIES` (même ordre qu'aujourd'hui), et `initializeGame` fait exactement les mêmes tirages. Tous les tirages propres à l'extension (agences, Démarrage rapide, jetons Glyphe, plateau Traduction) ont lieu après ceux du jeu de base, et seulement avec l'option. Test : graine fixe sans l'option = état identique à avant ; empreinte `bench:ai` inchangée.
- **4 manches** : avec l'option, `currentRound = 2`, `maxRounds = 5`, piles de fin de manche 2 à 4, `mediaCoverage = 0`, ressources et revenus de départ à 0 (remplacés par l'agence et les cartes Démarrage rapide), main de départ de 4 cartes au lieu de 5. Tout ce qui suppose « manche 1 » ou « 5 manches » est relu (`AIController` ligne de manche, `AIEvaluator` manches restantes, `contextHints`, tutoriel qui fixe `currentRound`).
- **Choix de la mise en place** : nouvelle interaction `CHOOSING_SETUP` (`{ playerId, agencyIds: [2], quickStartIds: [3] }`), une par joueur, toutes en file au début de la phase `SETUP` (avant la réservation), sans ordre imposé : chaque joueur répond à la sienne (`InteractionChoices.chooseSetup(agencyId, quickStartIds[2])`). Choix gardés dans `player.setupChoice` et masqués par `viewFor` tant que tous n'ont pas choisi ; les propositions d'un joueur sont masquées aux autres. Quand la dernière est résolue, `AgencySystem.resolveSetup` applique dans l'ordre du tour : moitiés hautes puis basses des Démarrage rapide, départ de l'agence, puis crée les `RESERVING_CARD` de chaque joueur (une réservation à la fois, `count` = réservations de l'agence + celles des cartes Démarrage rapide, ressource gagnée aussitôt comme dans le jeu de base). Le passage à `PLAYING` reste `TurnManager.advanceSetup`.
- **Ajustement à 2 joueurs** : dans `initializeGame` avec l'option et 2 joueurs, 4 cartes Démarrage rapide tirées et défaussées après pose de leurs moitiés hautes en neutre (`placedBy: 'neutral'`), avant de distribuer les choix.

### Cartes Démarrage rapide (core)
- `early_start_ext1.csv` (colonnes du paquet, `Id;Nom` remplis) : `DataLoader.loadQuickStart` découpe le nom en **moitié haute** (`Signaux <étoile>` → `{ startSignals: { sector, amount } }`, `Orbiteur <planète> (sans gagner les bonus)` → `{ startOrbiter: planetId }`, `Trace <couleur>` → `{ startLifeTrace: color }`) et **moitié basse** (`Bonus` habituel : PV, Médias, Crédit, Énergie, Pioche, Donnée, Jeton Signal ; `Augmentez vos revenus de 1 <ressource> grâce à cette carte` → `{ revenueTuck: RevenueType }`, la carte reste sous les revenus). Les noms d'étoile du CSV sont rapprochés des noms de secteurs (`Kepler-22` ↔ `Kepler 22`, `l'Etoile de Barnard` ↔ `Barnard's Star`, `Proxima du Centaure`, `Vega`…) par une table explicite testée.
- Pose sans récompense : `ScanSystem.placeStartSignal`, `ProbeSystem.placeStartOrbiter`, `SpeciesSystem.placeStartLifeTrace` (emplacement Découverte de la couleur sur le plateau Alien de droite, `isFirstBoard: false`, sans choix ; le joueur gagne le bonus de l'emplacement, 3 PV et 1 Média ; trace neutre au même endroit, bonus gagné par personne). Un secteur rempli à la mise en place n'est pas résolu (impossible en pratique : 2 marqueurs par carte).

### Agences (core, systems)
- `public/agencies/agencies_ext1.csv` reçoit deux colonnes de code, `Code passif` et `Code action`, remplies comme `Contrainte` pour les cartes (skill `ajouter-agence`). `Départ` et `Revenus` utilisent la syntaxe de bonus existante, plus `Réservation(s)` et `Jeton Futurespan`. La ligne Futurespan a été corrigée par l'utilisateur (revenus « 2 Crédits + 1 Énergie + 1 Pioche »).
- Modèle : `Agency { id, number, name, flavor, start: Bonus, reservations, revenue: Bonus, passive: AgencyEffect[], freeAction: AgencyEffect }` figé et partagé ; `Player.agency?: { id, freeActionUsed: boolean, rewardSlots?: Record<string, boolean>, xenolabTiles?: Record<'launch'|'scan'|'research', boolean>, futurespan?: { position?: number, cardId?: string }, borrowedTech?: string, parkedTechs?: string[] }`.
- `AgencySystem` (systems, dans le groupe des règles) : `canUseFreeAction` (`RuleCheck`), `useFreeAction(game, playerId, params)` aiguillé par le code de l'action, et les crochets passifs appelés par les systèmes existants : `probeLimit` (ProbeSystem), `researchMediaCost` (TechnologySystem), `analyzeEnergyCost` (AnalyzeDataAction), `onResearch` (Turing, Helion), `onLaunch` (Sentinel), `onPlayCardMain` (Cosmos, Mission Relay, Sentinel : carte jouée ce tour retenue), `onLifeTrace` (Xenolab). Codes prévus :

| Agence | Code passif | Code action |
|---|---|---|
| 1 Orbital Dynamics | `PROBE_LIMIT:1` | `MOVE_PROBES:2` |
| 2 Fenwick | `RESEARCH_MEDIA:5` | `PAY_MEDIA_DRAW_FREE_ACTION:1` |
| 3 Stratus Core | — | `ROW_FREE_ACTIONS` |
| 4 Deep Sky Survey | `ANALYZE_NO_ENERGY` | `SWAP_HAND_ROW` |
| 5 Turing Systems | `ON_RESEARCH:computer:media:1` | `BORROW_TECH:exploration,observation` |
| 6 Cosmos | `REWARD_ON_PLAY_COLOR:jaune|noir:credit + …` | `DRAW_AND_FREE_SLOTS:1` |
| 7 Sentinel | `ON_LAUNCH_SIGNAL` | `REPLAY_FREE_ACTION` |
| 8 Mission Relay | `ON_PLAY_MISSION:media:1 + START_OBJECTIVE:mission` | `PAY_MEDIA_DRAW_REVENUE:2` |
| 9 Xenolab | `XENOLAB_TILES` | (aucune action gratuite par manche) |
| 10 Futurespan | `FUTURESPAN_TOKEN` | `ADVANCE_FUTURESPAN:3:card:1` |
| 11 Helion | `REWARD_ON_RESEARCH:exploration:energy + …` | `PARK_TECH_AND_FREE_SLOTS` |

- **Une fois par manche** : `freeActionUsed` remis à `false` par `TurnManager` au moment des revenus.
- **Xenolab** : coût alternatif d'une action principale ; `LAUNCH_PROBE`, `SCAN`, `RESEARCH_TECH` reçoivent `useXenolabTile?: boolean` (validé par l'action, coût remplacé, tuile retournée). Réactivation par `onLifeTrace(couleur)` : bleue → lancement, jaune → scan, rouge → recherche.
- **Futurespan** : action gratuite `PREPARE_CARD { cardId }` (jeton requis en main, une seule carte, carte hors main dans `futurespan.cardId`, position = score + 15/25/35/45 selon le coût) ; action principale `PLAY_PREPARED_CARD` acceptée quand `score >= position` (carte jouée sans payer, jeton repris). Action par manche : position + 3, pioche 1, refusée si le jeton n'est pas sur la piste.
- **Turing** : `borrowedTech` valable jusqu'à la fin du tour ; `TechnologySystem.hasTech` en tient compte, sans récompense.
- **Helion** : la technologie posée quitte les technologies actives mais compte comme acquise ; le joueur réserve une carte de sa main (`RESERVING_CARD`, count 1 : ressource gagnée aussitôt), puis ses emplacements Récompense sont libérés.
- **Mission Relay** : marqueur du joueur posé à la mise en place sur le dernier emplacement de la tuile Missions (celui qui rapporte le moins).

### Jeton Signal (core, systems, engine)
- `Player.signalTokens: number` ; `Bonus.signalToken?: number` (CSV « Jeton Signal ») ; `processBonuses`.
- Interaction facultative `USING_SIGNAL_TOKEN` (`{ used, sequenceId }`) créée seulement par `ScanSectorAction` après `SELECTING_SCAN_CARD`, tant que `used < 2` et que le joueur a un jeton ; le choix d'une carte reprend la règle de `selectScanCard`. Skill `ajouter-interaction`.

### Signaux et orbiteurs neutres (systems)
- Marqueur neutre de secteur : `markedBy: 'neutral'` ; `ScanSystem` (résolution) le compte comme un autre joueur, le neutre ne couvre jamais, au plus 2 neutres par secteur, neutre 2e → un marqueur neutre gardé en 1re position. Orbiteur neutre : sonde `ownerId: 'neutral'` en orbite, exclue des sondes des joueurs, prise en compte pour « premier orbiteur ».

### Glyphides
- Modèle : `AlienBoardType.GLYPHIDES`, `GlyphSymbol` (`Lune`, `Ampoule`, `Triangle`, `Carré`, `Rond`, `Etoile`, `Nuage`), `Species.glyphs?: GlyphState` (`pile`, `onSectors`, `onPlanets`, `onTechStacks`, `onBoard`, `translation.slots[7]` : 0–3 bas, 4–6 haut ; haut `i` ouvert si `i-4` et `i-3` occupés), `Player.glyphs`, `Bonus.glyph` (symboles des cartes), `Bonus.glyphToken` (jeton de l'emplacement). `FreeActionType` reçoit les 7 symboles pour les actions gratuites des cartes.
- Pistes : `[{ pv: 7, glyphToken }, { pv: 3, speciesCard: 1 }, { pv: 2, speciesCard: 1 }]`, infini `{ glyphToken }`.
- `SpeciesSystem.setupGlyphides` à la découverte ; `takeGlyph` appelé par `ScanSystem` (gagnant de la couverture), `ProbeSystem` (orbite, atterrissage, lunes comprises), `TechnologySystem` (dessus d'une pile), `processBonuses` (`glyphToken`, infini réapprovisionné depuis la pile).
- Déchiffrer : action gratuite `DECIPHER_GLYPH { symbol, slotIndex }`, `canDecipher` / `decipherGlyph`.
- Symboles des cartes : ressource de l'emplacement déchiffré, rien sinon (historique, `lostBonusWarning` avant une défausse sans effet). Choix « A OU B » : interaction de choix existante si elle convient, sinon `Bonus.choice`.
- Noms des cartes : suites de symboles Glyphe de longueur variable (3 à 8 symboles), coupées par 0 à 2 espaces comme des mots, tirées une fois pour toutes (hors partie) et écrites dans la colonne `Nom` de `glyphides.csv` avec une lettre par symbole (`L` lune, `A` ampoule, `T` triangle, `C` carré, `R` rond, `E` étoile, `N` nuage ; ex. `TRE LNCA`). Le moteur garde ce code comme nom de carte (messages, sauvegardes, recherche par nom) ; l'interface ne montre jamais les lettres : un composant `CardName` dessine le code en écussons, utilisé par la face (`CardFace`), les infobulles, les fenêtres de choix, le glossaire et l'historique. Dans l'historique, le nom cité entre guillemets est déjà reconnu comme carte (`HistoryBoardUI` : `findCardByName`, lien avec l'infobulle de la carte) ; pour une carte Glyphides, le lien affiche les écussons au lieu du texte. Le texte brut (journal de la partie, rapport de problème) garde le code en lettres.
- Codage `glyphides.csv` (skill `modifier-carte`) avec les déclencheurs existants ; décompte `ScoreManager` (séries 1/3/5/8/11/15/20, `GLYPH_MOST_SYMBOL:3`, `GLYPH_LARGEST_SET:1`).
- **Dos des jetons** : l'image du livret (page 3, fiche de l'espèce) ne fait qu'une douzaine de pixels ; le dos est redessiné en SVG d'après elle (écusson vert aux volutes claires), comme les 7 faces (symbole blanc sur écusson de couleur). Aucune image du livret n'est copiée dans le dépôt.

### Session et en ligne
- Commandes : `CHOOSE` pour `CHOOSING_SETUP` ; nouvelles `AGENCY_FREE_ACTION { params }`, `PREPARE_CARD`, `PLAY_PREPARED_CARD`, `DECIPHER_GLYPH` ; drapeau `useXenolabTile`.
- La session accepte une réponse à `CHOOSING_SETUP` de n'importe quel joueur concerné, dans n'importe quel ordre (pas seulement la tête de file) ; en ligne, chaque client affiche sa propre fenêtre et les robots choisissent pendant ce temps.
- `GameRoom`, `protocol.ts`, serveur, `RemoteClient` : `expansion` à la création, dans la liste et le salon. Version mineure.
- `viewFor` : propositions et choix de mise en place des autres, ordre de la pile de jetons Glyphe.

### Robots (ai)
- `ROBOT_HANDLERS` pour `CHOOSING_SETUP` (évaluation des combinaisons 2 × 3 par la simulation de la mise en place), `USING_SIGNAL_TOKEN` ; actions gratuites candidates dans `AITurn` : action d'agence, préparation Futurespan, déchiffrement ; action principale candidate : tuile Xenolab, carte préparée.
- `AIEvaluator` : jetons Signal, jetons Glyphe (barème des séries), action d'agence disponible ; poids par défaut, mesure `npm run tune:ai -- levels` avec l'extension (cinquantaine de parties) et empreinte `bench:ai` sans elle.

### Interface (ui)
- Case « Extension Agences spatiales » (Nouvelle partie, création de salle).
- `SetupChoiceModal` : 2 agences, 3 Démarrage rapide, 4 cartes, marqueurs neutres visibles.
- `AgencyFace` (comme `CardFace`) sur le plateau joueur : action gratuite cliquable et grisée, emplacements Récompense, tuiles Xenolab, carte préparée ; jeton Futurespan sur la piste de score ; couleur neutre.
- Glyphides : écussons, jetons sur secteurs, planètes et technologies, `AlienBoardUI` avec plateau Traduction cliquable, symboles sur les faces de cartes.
- Glossaire et documentation : agences (planche `{{agences}}`), Démarrage rapide, jeton Signal, glyphes.

### Tutoriel
- Chapitre `glyphides` (position avec l'option, mise en place faite d'office : agence et cartes Démarrage rapide fixes pour la graine), textes, graine et impasses. Les autres chapitres restent sans l'option.

### Skills
- `ajouter-espece` : écrite pendant les Glyphides, à partir de ce qui a été fait.
- `ajouter-agence` : écrite d'abord à partir du cadre des agences (codes du CSV, `AgencySystem`, crochets, interaction ou commande, robots, `AgencyFace`, documentation, tests avec une partie où le joueur a l'agence) ; chaque agence est ensuite ajoutée en la suivant, et la skill est corrigée quand une agence révèle un oubli.

### Sauvegardes
- `SAVE_VERSION` 6 : migration 5 → 6 qui ajoute `signalTokens: 0` et `glyphs: []` aux joueurs (états d'annulation compris) ; `options` et `agency` absents = sans extension.

## Risks / Trade-offs

- [Changer les tirages du jeu de base] → liste d'espèces de base explicite, tirages de l'extension à la fin, test de non-régression et empreinte du banc.
- [Choix simultanés dans une session pensée pour un joueur à la fois] → interaction par joueur acceptée hors de la tête de file pour ce seul type ; tests de session locale et en ligne (deux humains, robot).
- [11 capacités différentes qui touchent de nombreux systèmes] → crochets nommés dans `AgencySystem`, un test par agence, skill `ajouter-agence` pour garder la même démarche.
- [Robots plus lents : nouvelles actions gratuites et choix de mise en place] → candidats proposés seulement s'ils sont possibles ; temps par étape mesuré au banc.
- [Ambiguïtés de règles] → Open Questions ci-dessous, à trancher par l'utilisateur avant l'implémentation des agences concernées.

## Migration Plan

Sauvegardes migrées (5 → 6) ; protocole en ligne : version mineure, anciens clients refusés comme d'habitude. Sans l'option, le jeu est inchangé.

## Open Questions

Réponses de l'utilisateur (2026-11-23) intégrées ci-dessus : Mission Relay (dernier emplacement de la tuile Missions), Helion (réservation d'une carte de la main), Futurespan (CSV corrigé), Xenolab (pas d'action gratuite par manche, coût réduit d'action principale), cartes « Trace » (emplacement Découverte du plateau Alien de droite, bonus gagné), noms des cartes Glyphides (suites de symboles Glyphe).

Aucune question ouverte.

## Écarts à l'implémentation (notés pendant l'application)

- **Choix de mise en place** : pas d'interaction `CHOOSING_SETUP`, mais une commande `SETUP_CHOICE` acceptée de chaque joueur en phase SETUP, dans n'importe quel ordre ; la session fait choisir les robots (`AIController.bestSetupChoice`), résout la mise en place quand tous ont choisi, puis enchaîne les réservations de l'agence (`RESERVING_CARD` du compte de l'agence ; Helion : aucune). Plus simple en ligne : chaque client envoie sa commande sans file partagée.
- **Action d'agence** : commande `AGENCY_ACTION { params }` (pas `AGENCY_FREE_ACTION`) ; Orbital Dynamics utilise `MOVING_PROBE` avec `distinctProbes` (une case par sonde) ; Helion réserve par `RESERVING_CARD` (1).
- **Capacités de technologie** : toutes passent par `hasTechAbility` (`core/agencyRules.ts`), qui ignore les technologies posées par Helion et ajoute celle empruntée par Turing (au lieu de modifier `player.technologies`).
- **Cartes Glyphides** : renumérotées ET.56 à ET.65 (ET.1 à ET.10 étaient pris par les Mascamites) ; choix « A OU B » codé `GLYPH_CHOICE:carre*2,rond|etoile*2,nuage`, interaction `CHOOSING_GLYPH_GROUP`.
- **Banc des robots** : `SETI_EXPANSION=1` fait jouer le fil de calcul de `tools/spsa` par la session (mise en place comprise).
- **Mission Relay** : `ObjectiveTile.lastMarkers` (récompense « autres »), compté comme un marqueur posé pour les choix de tuile.

## Context

Arkhos est la troisième espèce de l'extension, après les Glyphides et l'Amibe, qui servent de modèle (skill `ajouter-espece`) : état propre de l'espèce (`Species.glyphs`, `Species.amoeba`), module pur des règles (`src/core/glyphs.ts`, `src/core/amoeba.ts`), mise en jeu dans `SpeciesSystem.discoverSpecies`, gains d'une case de piste dans `SpeciesSystem.placeLifeTrace`, choix par une interaction, plateau annexe dans `AlienBoardUI`.

Arkhos se distingue sur trois points : un **paquet caché** (Exploration), propre à l'espèce et remélangé ; des **cartes devant le joueur** (Sécurité) qui ne sont pas en main, puis y entrent ; une **condition par joueur** sur les cases de piste (cadenas), alors que les pistes actuelles acceptent toute case libre de la couleur, dans n'importe quel ordre (`freeSpeciesSlotIndices`, sans joueur).

Règles retenues avec l'utilisateur (2026-12-08) : toute case libre d'un niveau accessible (selon les cadenas du joueur) peut être marquée, sans ordre imposé dans la colonne, un marqueur par case ; niveau N = N cartes Sécurité désactivées, de couleur libre ; cartes Sécurité distribuées à la découverte ; seuls les emplacements excédentaires marqués après la découverte permettent de désactiver. Le livret de l'extension n'a pas pu être relu (PDF illisible sur ce poste) : les règles sont celles décrites par l'utilisateur.

## Goals / Non-Goals

**Goals :**
- Arkhos jouable de bout en bout avec l'extension : tirage, découverte, vaisseau et cadenas, explorations, cartes Sécurité, robots, interface, tutoriel, documentation.
- Explorations lues dans `arkhos_exploration.csv` avec la syntaxe des gains existante, pour qu'une correction de carte ne demande pas de code.
- Jeu de base inchangé (empreinte du banc des robots).

**Non-Goals :**
- Décompte de fin de partie propre à Arkhos, cartes Alien Arkhos autres que Sécurité.
- Réglage SPSA des poids propres à l'extension.

## Decisions

### Modèle
- `AlienBoardType.ARKHOS = "Arkhos"`, ajouté à `EXPANSION_SPECIES` (après l'Amibe) ; créé par `GameFactory.createSpecies` avec l'option seulement.
- Carte Exploration : `ExplorationCard { id, minor: Bonus, major: Bonus }`, figée et partagée entre les copies (comme les cartes). État de l'espèce : `Species.arkhos?: { deck: ExplorationCard[]; discard: ExplorationCard[]; aside: ExplorationCard[] }` (`aside` : les 4 cartes mises de côté). Remélange : `deck = 5 premières de shuffle([...deck, ...discard, ...aside])`, le reste en `aside`, défausse vide.
- Cartes Sécurité devant le joueur : `Player.arkhosSecurity?: Card[]` (pas dans `player.cards`, donc ni dans la main ni dans sa limite). Cadenas d'un joueur = `3 − arkhosSecurity.length` une fois les cartes distribuées (0 avant) : une carte jouée ou défaussée garde son cadenas sans état de plus.
- Gains : `Bonus.explorationMinor?: number`, `Bonus.explorationMajor?: number` (CSV « 1 Exploration mineure », « 1 Exploration majeure » ; récompenses de mission `exploration_mineure:1`).
- Règles pures dans `src/core/arkhos.ts` : niveau d'une case (= son index dans la colonne), cadenas requis, cadenas d'un joueur, refus motivé (« N cadenas : désactivez encore K carte(s) Sécurité »), couleur d'une carte Sécurité (d'après son type « Arkhos Sécurité Rouge »).
- Champs facultatifs (espèce, joueur) : pas de migration des sauvegardes.

**Alternative écartée** : garder les cartes Sécurité dans `player.cards` avec un drapeau (comme les cartes Exertiens) : toutes les règles de la main devraient les filtrer (`getHandCards`, défausse, réservation, robots), source d'oublis ; un champ à part est plus sûr, et la carte entre dans `player.cards` à la désactivation.

### Données
- `arkhos_exploration.csv` (`Type;Mineure;Majeure`) : lu par une fonction pure (`parseExplorationCards`, comme `core/expansionData.ts`) qui passe chaque colonne par le lecteur de gains existant ; les identifiants sont `EXP.1` à `EXP.9` dans l'ordre du fichier. Le lecteur ignore les espaces de tête et le `;` final. Écritures à vérifier et à accepter si besoin : « PVs », « Techno quelconque », « Signal quelconque », « Trace Bleu/Jaune/Rouge », « Jeton Signal », « Carte » (carte de la rangée, comme dans `main.csv`), « Pioche ».
- `arkhos_securite.csv` : ajouté à `CARD_FILES` mais **hors de la pioche** (comme les cartes d'espèce) ; type « Arkhos Sécurité … » lu comme une carte Action (`mapCardType`) ; action gratuite « Mineure » → nouvelle valeur `FreeActionType.EXPLORATION_MINOR` (`mapFreeActionType`, `FREE_ACTION_DISCARDS`) ; la colonne `Gain` (vide) est remplie avec « 1 Exploration majeure » (skill `modifier-carte`) : la carte jouée en action principale rapporte son gain comme toute carte, coût lu dans `Cout`.
- Plage `ET.76`–`ET.87` dans `SPECIES_CARD_RANGES`, `SPECIES_FILES` (`CardGlossary`), `CSVS` (`CardCatalog.test`).

### Règles
- **Découverte** (`SpeciesSystem.setupArkhos`, appelé par `discoverSpecies`) : paquet Exploration formé par `ResourceSystem.shuffle` (hasard à graine) ; chaque couleur Sécurité mélangée, une carte par joueur dans l'ordre du tour ; puis, par joueur dans l'ordre du tour à partir du découvreur, `processBonuses({ explorationMinor: n })` pour ses n marqueurs Découverte (neutres exclus). Les récompenses mineures du fichier sont toutes automatiques (PV, ressources, pioche, jeton Signal) : aucune interaction n'est ouverte pour un autre joueur que celui qui découvre.
- **Exploration** (`ResourceSystem.processBonuses`) : pour chaque exploration, `SpeciesSystem.explore(game, playerId, 'minor' | 'major')` révèle la carte du dessus (remélange si vide), la pose sur la défausse et ajoute sa récompense aux gains traités (récompense majeure avec `ignoreProbeLimit`). L'historique nomme la carte et la récompense. Les interactions des récompenses majeures (technologie, trace, scan, déplacements, signaux) passent par la file habituelle, menu des récompenses compris.
- **Vaisseau** : `fixedSlots` par couleur `[{ pv: 2, explorationMinor: 1 }, { explorationMinor: 2 }, { pv: 5, explorationMinor: 1 }, { pv: 7, explorationMinor: 1 }]`, sans `infiniteSlots`. Toute case libre de la colonne reste proposée par `freeSpeciesSlotIndices` (sans ordre imposé, comme les autres espèces) ; `placeLifeTrace` refuse une case dont le niveau dépasse les cadenas du joueur (refus motivé). `lifeTraceOptions` reçoit le joueur (paramètre facultatif) pour écarter ces cases : placement automatique des robots, choix de la case dans l'interface et avertissement `speciesTrackWarning` justes.
- **Désactivation** : après un placement sur un emplacement excédentaire (triangle) d'Arkhos découverte, si le joueur a la carte Sécurité de cette couleur devant lui, une interaction `DEACTIVATING_SECURITY { color, playerId, sequenceId }` (choix `ACCEPT`, renoncement possible) ; `InteractionChoices.deactivateSecurity` déplace la carte de `arkhosSecurity` vers `player.cards`. Skill `ajouter-interaction` (registre, `CHOICE_HANDLERS`, `ROBOT_HANDLERS`). Une trace « de n'importe quelle couleur » posée en excédentaire prend la couleur choisie pour l'emplacement : la désactivation suit cette couleur.
- **Action gratuite** « Mineure » : `CardSystem.discardFromHandForFreeAction` traite `EXPLORATION_MINOR` par `processBonuses({ explorationMinor: 1 })`.
- **Information cachée** : `viewFor` remplace les cartes du paquet et de `aside` par des dos (nombre conservé) ; la défausse et les cartes Sécurité devant chaque joueur restent visibles. `Revelation` : une exploration révèle une carte (barrière d'annulation stricte et en ligne).

### Robots
- Les robots passent par les mêmes opérations (placement de trace, `deactivateSecurity`, action gratuite, carte jouée).
- Pas de triche : `Determinize` mélange ensemble le paquet Exploration et les cartes mises de côté avant toute simulation ; la valeur d'une exploration est donc une espérance sur les cartes inconnues, sans nouveau poids.
- Désactivation : choix par simulation des deux options (accepter donne une carte et un cadenas ; refuser n'est meilleur que si la main est pleine en fin de manche).

### Interface
- `ArkhosBoard` dans `AlienBoardUI`, à la place des pistes classiques : 3 colonnes × 4 niveaux, cadenas dessinés à gauche de chaque niveau, gains de chaque case (symbole d'exploration mineure), marqueurs posés ; pendant un placement, case suivante grisée si le joueur n'a pas assez de cadenas (infobulle « N cadenas requis, vous en avez K »).
- Paquet Exploration : dos avec le nombre de cartes, défausse avec la dernière carte révélée (mineure et majeure), toutes en infobulle ; panneau gardé ouvert pour les infobulles interactives.
- Plateau joueur : cartes Sécurité devant le joueur en petit (face trace de vie de leur couleur), nombre de cadenas, à côté de l'icône de l'espèce ; carte Sécurité en main dessinée comme une carte normale (coin « Mineure »).
- Symboles `explorationMinor` / `explorationMajor` dans `BonusIcons`, `IMMEDIATE` de `cardFaceModel.ts`, historique (`HistoryBoardUI`), glossaire (`SPECIES_SYMBOLS`) ; fenêtre de désactivation (`ChoiceModal`, carte montrée, refus par `RefuseIcon`).

## Risks / Trade-offs

- [Règles décrites de mémoire, livret non relu] → points douteux tranchés avec l'utilisateur et notés ci-dessus ; à confirmer à la relecture du livret.
- [Tirage changé avec l'extension (8 espèces)] → graines du tutoriel avec l'extension revérifiées (`tutorial:seed`), sauvegardes inchangées.
- [Pistes : condition par joueur pour Arkhos seulement] → condition propre à l'espèce dans `placeLifeTrace` et `lifeTraceOptions`, test que les autres espèces ne sont pas touchées.
- [Paquet caché lu par les robots] → `Determinize` et test « pas de triche ».
- [Récompense majeure à plusieurs choix pendant la découverte d'un autre joueur] → impossible avec les cartes actuelles (mineures toutes automatiques) ; si une carte changeait, l'interaction porterait le `playerId` du bénéficiaire (mécanisme existant).

## Migration Plan

Pas de migration des sauvegardes (champs facultatifs de l'espèce et du joueur). Protocole en ligne : version mineure suivante, avec la prochaine version publiée. Sans l'option, aucun changement.

## Open Questions

- Dessin exact du vaisseau et des symboles d'exploration (fiche de l'espèce) : dessin provisoire à valider à la relecture visuelle.

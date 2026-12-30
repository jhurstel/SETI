# Design

## Context

Les cartes sont lues par `DataLoader` depuis des CSV : colonne `Gain` (gains immédiats en texte : « 1 Sonde + 1 Média ») et colonne `Contrainte` (mini-DSL : `GAIN_ON_TECH:yellow:energy:1`, `GAIN_IF_COVERED:red:pv:4`, `SCORE_PER_MEDIA:1`…). Les effets passent par `PlayCardEffects` (gains au moment de jouer), `CardSystem` (conditions de mission, réclamation, retour en main de `KEEP_CARD_IF_ONLY`), `ScoreManager` (fin de partie). `GameFactory` construit le paquet principal à partir de `main.csv`. `CardCatalog.test.ts` fait jouer chaque carte par un robot et vérifie que chaque type d'effet lu est traité.

Les identifiants `1` à `42` du fichier croisent ceux du jeu de base (`1` à `140`).

## Goals / Non-Goals

**Goals:**
- Réutiliser chaque effet existant quand le texte est le même ; un code d'effet nouveau seulement quand aucun ne convient, paramétré pour servir à plusieurs cartes quand c'est naturel.
- Sans extension : aucun tirage de plus (le fichier n'est même pas lu dans le paquet).

**Non-Goals:**
- Généraliser le DSL au-delà de ce que demandent ces 42 cartes.
- Revoir les cartes du jeu de base.

## Decisions

### Identifiants et paquet
Les identifiants deviennent `EXT.1` … `EXT.42` dans le CSV (affichés sur la face, comme `ET.x` pour les espèces). `GameFactory` ajoute `main_ext1` au paquet principal seulement si `isExpansion(game)`, avant le mélange. Alternative écartée : renuméroter 141–182 (rien ne dit que ce sont les numéros imprimés, et le préfixe range les cartes à part dans le glossaire).

### Correspondance carte par carte
Existant (CSV seulement) :
- 3 `3 Jeton Signal` ; 4 `1 Jeton Signal + 1 Déplacement` ; 13 `1 Scan + 1 Jeton Signal` ; 36 `1 Signal Jaune + 1 Signal Rouge + 1 Signal Bleu` ; 40 `5 Déplacements` ;
- 23 `1 Média` + `GAIN_ON_LAUNCH:card:1 + GAIN_ON_LAUNCH:pv:3` ; 24 `GAIN_ON_TECH:yellow:probe:1` ×2 ; 26 `GAIN_ON_TECH:blue:data:1` ×2 ;
- 9 gains `1 Rotation + 1 Tech Observation`, 7 `1 Rotation + 1 Tech Exploration`, 8 `1 Rotation + 1 Tech Informatique`, 10 `10 Médias`, 11 `1 Sonde + 1 Média`… (parties « Gain » des cartes à mission ou décompte).

Nouveaux codes (Contrainte), par famille :
- Retour en main : `KEEP_CARD_IF:<condition>` avec `land_landed_planet` (1 : planète, pas une lune, où se trouvait déjà un atterrisseur), `probe_adjacent_earth` (5), `opponent_probe_on_earth` (14). Évalué après les gains de la carte, sur la partie obtenue (pour 1 : la pose faite par l'action Atterrissage de la carte, mémorisée par un buff portant le `sequenceId` de la carte, sur le modèle d'Oumuamua).
- Conditions : `GAIN_IF_PROBES_ON_PLANETS:2` (7), `GAIN_IF_COVERED:any:3` en étendant le code existant (cible `any` + nombre) (9), `GAIN_IF_PROBE_ON_ANY_ASTEROID` (11, l'existant exige un champ adjacent à la Terre), `GAIN_IF_ZERO:media` (16), `GAIN_IF_ZERO:credits+energy+hand` (28), `GAIN_IF_DATA_TOTAL:12` (35), `GAIN_IF_SIGNAL_COLORS:yellow+red+blue+black` (41), `GAIN_IF_EVERY_SECTOR` (42) ; récompenses dans le format existant (`:pv:3:energy:2`).
- Missions déclenchables : `GAIN_ON_VISIT_ORBITED:energy:1` (21), `GAIN_ON_PASS:probe:1` (33), récompense `signaltoken` ajoutée à `parseRewards` (25).
- Fin de partie : `SCORE_PER_RESERVE:data:3` (8), `SCORE_PER_RESERVE:media:1` (10), `SCORE_PER_PLANET:landers2:6` (31), `SCORE_PER_PLANET:orbiter_or_lander:2` (39), décomptés par `ScoreManager` avec les autres cartes Fin de partie.
- Gains calculés : `SIGNAL_IN_LANDED_SECTOR` (6), `VISIT_DISTINCT_PLANETS:2:3` (12, Terre comprise), `TECH_TILE_BONUS_TWICE` (15), `ENERGY_PER_PROBE_IF_NO_ENERGY` (27), `DATA_PER_TECH:blue` (30), `CARD_PER_MAX_TECH_TYPE` (34, après `1 Réservation`), `PV_IF_SHARED_CELL:3` (38), `SET_MEDIA_ZERO` + `SHARED_TECH_ONLY` (18 : comme Collaboration Internationale mais avec rotation et bonus de tuile), `DISCARD_HAND` (32, avant `1 Média + 2 Pioches`).
- Signaux : `SIGNAL_IN_SECTOR_WITH:3:2` (22) et `SIGNAL_IN_EACH_SIGNALED_SECTOR` (37), avec `NO_DATA` existant.
- Choix (skill `ajouter-interaction`, une interaction chacune) : `REVEAL_SYMBOL_CARDS_FOR_BONUS` (2, généralise `REVEAL_MOVEMENT_CARDS_FOR_BONUS` avec un choix du symbole), `SPEND_CREDITS_FOR:pv:2:media:2` (17), `ORBITER_TO_PROBE` (19, sur le modèle de `ATMOSPHERIC_ENTRY`), `DISCARD_FOR_FREE_ACTION_X3` (20), `DISCARD_FOR_REVENUES` (28), `TAKE_BACK_MISSION:data:2` (29).

### Interprétations retenues (texte du CSV)
- 12 : « 2 planètes différentes » compte la Terre (comme Voile Solaire, qui le précise) ; les lunes ne sont pas des planètes.
- 1 : l'orbiteur peut être celui de n'importe quel joueur, déjà présent avant la pose.
- 5, 14, 38 : la condition est lue après les gains de la carte (le déplacement de 5 peut la remplir).
- 34 : « 1 Réservation » = glisser une carte de la main sous ses revenus (effet existant) ; ex aequo entre types : le nombre commun.
- 28 : le revenu d'une carte défaussée est gagné une fois (crédit, énergie ou carte piochée) ; les cartes défaussées vont à la défausse.
- 29 : une mission « pas encore accomplie » est une carte mission jouée devant le joueur dont aucun cercle n'est recouvert ; elle revient en main avec ses cercles libres.
- 8 et 10 : le décompte lit la réserve au moment du décompte final.
- 9 : « 3 secteurs couverts » compte les couvertures du joueur (un secteur couvert deux fois compte deux fois).
- 34 : les cartes de `CARD_PER_MAX_TECH_TYPE` sont piochées avant la réservation (l'ordre du texte est inverse) : une carte piochée peut être réservée.
- 41 : seuls les signaux présents sur le plateau comptent (pas les secteurs déjà résolus).
- 31 et 39 : les planètes du plateau seulement (pas les lunes, ni Oumuamua).
- 20 : « 3 fois l'action gratuite » vaut pour les actions gratuites du jeu de base (Média, Donnée, Déplacement et leurs variantes) ; une carte sans action gratuite de ce type n'est pas proposée.
- 17 : la fenêtre est un compteur (0 à tous les crédits), pas une liste d'options.

### Robots
Aucune règle recopiée : ils jouent la carte par `GameSession.applyRobotStep` ; chaque nouvelle interaction a son entrée `ROBOT_HANDLERS` (simulation des options, la mieux évaluée). `CardValue` estime les nouveaux gains (sinon la carte vaut 0 et n'est jamais jouée) : valeur fixe par code, ou calcul simple sur la partie quand la donnée est publique.

## Risks / Trade-offs

- [Beaucoup de codes nouveaux à la fois] → Livraison par familles, chacune testée (`CardCatalog.test.ts` vérifie qu'aucun code lu n'est ignoré) ; les cartes d'une famille non finie peuvent rester hors du paquet jusqu'à la fin.
- [Interprétations sans les cartes physiques] → Listées ci-dessus, faciles à corriger (un paramètre ou une condition), documentées dans `documentation.md`.
- [Robots qui surévaluent ou ignorent une carte] → Valeurs prudentes dans `CardValue`, mesure `npm run bench:ai` / parties de robots avec l'extension ; pas de réglage SPSA ici.
- [Couverture du moteur à 100 %] → Un test ciblé par code et par interaction, pas de dépendance aux parties entre robots.

## Migration Plan

Pas de migration : les sauvegardes de l'extension déjà en cours gardent leur paquet ; les nouvelles parties de l'extension ont les 42 cartes. Retour arrière : retirer `main_ext1` du paquet dans `GameFactory`.

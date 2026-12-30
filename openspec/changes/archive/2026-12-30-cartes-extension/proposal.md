# Proposal

## Why

L'extension Agences spatiales ajoute 42 cartes au paquet principal (`public/cards/main_ext1.csv`, déjà importé au format `;`). Elles ne sont ni lues ni jouables : une partie avec l'extension n'a que les cartes du jeu de base. Environ 8 cartes réutilisent des effets du jeu de base ; les autres demandent des effets nouveaux (conditions de mission, décomptes de fin de partie, cartes qui reviennent en main, choix du joueur).

## What Changes

- Avec l'option d'extension, les 42 cartes sont mélangées au paquet principal à la création de la partie. Sans l'option, rien ne change (même paquet, mêmes tirages, empreinte de `npm run bench:ai` inchangée).
- Identifiants des cartes : `EXT.1` à `EXT.42`, pour ne pas croiser les numéros 1 à 140 du jeu de base.
- Colonnes `Gain` et `Contrainte` du CSV remplies pour les 42 cartes : effets existants réutilisés quand le texte est le même ; nouveaux codes d'effet sinon.
- Nouveaux effets, regroupés par famille :
  - **carte qui revient en main** sous condition : 1 (pose sur une planète déjà en orbite), 5 (sonde adjacente à la Terre), 14 (sonde d'un adversaire sur Terre) ;
  - **conditions de mission** : 7 (2 sondes sur 2 planètes), 9 (3 secteurs couverts), 11 (sonde sur un champ d'astéroïdes), 16 (0 média), 28 (0 crédit, 0 énergie, main vide), 35 (12 données), 41 (signal dans un secteur de chaque couleur), 42 (signal ou couverture dans chaque secteur) ;
  - **missions déclenchables** : 21 (visite d'une planète où l'on a un orbiteur), 33 (passer), 25 (jeton Signal comme récompense) ;
  - **décomptes de fin de partie** : 8 (données en réserve), 10 (médias), 31 (planètes à 2 atterrisseurs), 39 (planètes avec orbiteur ou atterrisseur) ;
  - **gains calculés** : 6 (signal dans le secteur de l'atterrissage), 12 (2 planètes visitées), 15 (bonus de la tuile gagné deux fois), 27 (énergie par sonde si 0 énergie), 30 (donnée par technologie Informatique), 34 (pioche par technologie du type le plus possédé), 38 (sonde partageant sa case) ;
  - **signaux** : 22 (2 signaux dans un secteur où l'on a 3 signaux, sans donnée), 37 (1 signal dans chaque secteur où l'on a un signal, sans donnée) ;
  - **choix du joueur** (nouvelles interactions) : 2 (média, donnée ou déplacement, puis cartes révélées), 17 (crédits dépensés), 19 (orbiteur retiré, sonde posée), 20 (carte défaussée, action gratuite ×3), 28 (cartes défaussées pour leur revenu), 29 (mission reprise en main) ; 18 (média à 0, technologie déjà recherchée par un adversaire) et 32 (main défaussée) sans choix nouveau.
- Les faces des cartes dessinent ces effets (symboles existants, texte court pour ce qui n'a pas de symbole) ; les robots jouent ces cartes par le moteur et évaluent leurs gains.
- Documentation : planche des cartes de l'extension (`{{cartes}}` ou une planche dédiée) et règles des nouveaux effets.

Hors périmètre :
- les 4 cartes Adversaire du mode solo et les tuiles Objectif du mode solo ;
- un réglage des poids des robots propre à ces cartes (mesure au banc seulement) ;
- la relecture des cartes physiques : le texte du CSV fait foi, et les ambiguïtés sont tranchées dans le design.

Sauvegardes : les parties sans extension ne changent pas. Les parties de l'extension en cours gardent leur paquet (sans les nouvelles cartes) ; pas de migration nécessaire. Protocole en ligne : de nouvelles interactions passent par les commandes de choix existantes, pas de changement de version.

## Capabilities

### New Capabilities
- `expansion-cards`: les 42 cartes du paquet principal de l'extension : leur présence dans le paquet, et l'effet de chacune quand elle est jouée, ses missions et son décompte.

### Modified Capabilities
<!-- Aucune : le jeu de base et ses cartes ne changent pas. -->

## Impact

- Données : `public/cards/main_ext1.csv` (identifiants, colonnes Gain et Contrainte).
- Moteur : `DataLoader` (nouveaux codes), `GameFactory` (paquet avec l'extension), `CardSystem` (conditions de mission, retour en main), `PlayCardEffects`, `ScoreManager` (décomptes), `ScanSystem` (signaux), `ProbeSystem`, `TurnManager`/`PassAction` (mission au passage), interactions nouvelles (`InteractionChoices`, session, robots).
- Interface : `cardFaceModel` / `CardFace` (dessin des effets), fenêtres des nouveaux choix, glossaire des cartes.
- Tests : `CardCatalog.test.ts` (chaque carte jouée par un robot, chaque effet traité), un test par effet nouveau ; couverture du moteur à 100 %.

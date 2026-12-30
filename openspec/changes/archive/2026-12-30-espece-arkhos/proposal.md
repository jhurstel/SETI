## Why

L'extension « Agences spatiales » compte trois espèces : les Glyphides et l'Amibe sont jouables, Arkhos est la dernière. Ses règles sont décrites par l'utilisateur et ses cartes sont prêtes (`public/cards/arkhos_exploration.csv`, `public/cards/arkhos_securite.csv`) : on peut la rendre jouable en entier.

## What Changes

- Nouvelle espèce **Arkhos** (un immense objet extraterrestre abandonné qui traverse le système solaire), tirée au sort seulement avec l'option de l'extension (parmi 8 espèces au lieu de 7).
- **Plateau du vaisseau** : 3 colonnes (rouge, jaune, bleue) de 4 **niveaux de sécurité** (niveau 0 en haut, puis 1, 2, 3), un marqueur par case, sans emplacement infini. Toute case libre d'un niveau accessible au joueur (selon ses cadenas) peut être marquée, sans que les cases au-dessus soient occupées. Gains de chaque niveau, dans les trois colonnes : niveau 0, 2 PV et 1 exploration mineure ; niveau 1 (1 cadenas), 2 explorations mineures ; niveau 2 (2 cadenas), 5 PV et 1 exploration mineure ; niveau 3 (3 cadenas), 7 PV et 1 exploration mineure.
- **Cadenas** : marquer une case de niveau N demande d'avoir désactivé au moins N cartes Sécurité, de n'importe quelle couleur. Au départ, seul le niveau 0 est accessible ; sans carte Sécurité devant soi, toutes les cases le sont.
- **Cartes Exploration** (9 cartes, chacune avec une récompense **mineure** et une **majeure**) : à la découverte, les 9 cartes sont mélangées, 4 mises de côté et les 5 autres forment le paquet Exploration, face cachée. Une exploration révèle la carte du dessus, donne sa récompense et la pose sur la défausse, visible. Paquet vide : les 9 cartes sont remélangées et 5 forment un nouveau paquet. Une sonde gagnée par une exploration majeure ignore la limite de sondes dans l'espace.
- **Découverte** : chaque joueur reçoit 1 exploration mineure par marqueur posé sur les 3 emplacements Découverte d'Arkhos.
- **Cartes Sécurité** (12 cartes ET.76 à ET.87, 4 par couleur) : à la découverte, chaque joueur reçoit, face trace de vie visible devant lui, une carte rouge (Scan Extérieur), une bleue (Manœuvre de Proximité) et une jaune (Entrée en Force), tirées au sort.
- **Désactivation** : quand un joueur marque, après la découverte, un emplacement excédentaire sous le plateau d'Arkhos, il peut désactiver sa carte Sécurité de la couleur de la trace : elle vaut 1 cadenas et passe dans sa main. Une carte Sécurité en main compte dans la limite de la main et se joue comme une carte normale (scan de sa couleur, revenu, défausse) ; son action gratuite donne 1 exploration mineure ; jouée en action principale pour 2 crédits, elle donne 1 exploration majeure.
- Robots : ils jouent Arkhos par les mêmes opérations (case du vaisseau, désactivation, cartes Sécurité, explorations).
- Interface : plateau du vaisseau (colonnes, niveaux, cadenas, gains), paquet et défausse Exploration, cartes Sécurité devant le joueur, symboles d'exploration mineure et majeure (cartes, cases, historique, glossaire), fenêtre de désactivation.
- Tutoriel : chapitre d'Arkhos. Documentation : section de l'espèce (règles **R1**…, symboles, cartes).

Hors du périmètre : un décompte de fin de partie propre à Arkhos (aucun n'est décrit) ; des cartes Alien Arkhos autres que les cartes Sécurité ; le réglage des poids des robots propre à l'extension.

Compatibilité : état facultatif nouveau de l'espèce et du joueur (cartes Sécurité devant lui) : pas de migration des sauvegardes. Le tirage des espèces **avec** l'extension change (8 espèces) : une même graine ne redonne plus la même partie de l'extension ; sans l'option, rien ne change (empreinte du banc des robots inchangée). Protocole en ligne : version mineure suivante, comme toute évolution de l'état (le paquet Exploration est masqué dans la vue de chaque joueur).

## Capabilities

### New Capabilities
- `arkhos`: espèce Arkhos de l'extension : tirage, plateau du vaisseau et ses cadenas, paquet Exploration (mineure, majeure, défausse, remélange), cartes Sécurité (distribution, désactivation, usage en main), gains de la découverte.

### Modified Capabilities
- `tutorial`: ajout du chapitre d'Arkhos (verrouillé tant que l'espèce n'est pas découverte en partie).
- `robots`: les robots jouent Arkhos (case du vaisseau selon leurs cadenas, désactivation, cartes Sécurité, explorations).

## Impact

- Modèle : `AlienBoardType`, état de l'espèce (paquet et défausse Exploration), cartes Sécurité devant le joueur, `Bonus` (exploration mineure, majeure) ; module pur des règles d'Arkhos (`src/core/arkhos.ts` : niveau d'une case, cadenas, refus motivés).
- Données : lecture de `arkhos_exploration.csv` (récompenses mineure et majeure) et de `arkhos_securite.csv` (`DataLoader`, `CARD_FILES`), plage `ET.76`–`ET.87`.
- Moteur : création de l'espèce (`GameFactory`, `EXPANSION_SPECIES`), mise en jeu à la découverte (`SpeciesSystem`), cases du vaisseau et cadenas (`freeSpeciesSlotIndices`, `placeLifeTrace`), exploration (`ResourceSystem.processBonuses`), désactivation (interaction), action gratuite et action principale des cartes Sécurité (`CardSystem`, `PlayCardEffects`), vue en ligne (`viewFor`).
- Robots : `AIController`, `AIEvaluator`, `AITurn`, partie complète de l'extension.
- Interface : `AlienBoardUI` (plateau du vaisseau, paquet Exploration), plateau joueur (cartes Sécurité), `BonusIcons`, `cardFaceModel`, `GameModals`, `HistoryBoardUI`, `SymbolGlossary`, `CardGlossary`.
- Tutoriel (`speciesChapters.ts`, `tutoriel.md`), documentation (`documentation.md`), tests (`test/Arkhos.test.ts`, composants, parties de robots), skill `ajouter-espece` si un nouveau retour apparaît.

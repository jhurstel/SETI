# expansion-cards Specification

## Purpose
Décrit les 42 cartes du paquet principal de l'extension Agences spatiales : quand elles sont en jeu, et ce que fait chacune quand elle est jouée, ses missions et son décompte de fin de partie.

## Requirements

### Requirement: Paquet de l'extension
Avec l'option d'extension, les 42 cartes de l'extension SHALL être mélangées au paquet principal à la création de la partie ; sans l'option, le paquet principal SHALL rester celui du jeu de base, avec les mêmes tirages. Chaque carte de l'extension SHALL porter un identifiant distinct de ceux du jeu de base.

#### Scenario: Partie avec l'extension
- **WHEN** une partie est créée avec l'option d'extension
- **THEN** le paquet principal compte les cartes du jeu de base et les 42 cartes de l'extension, mélangées

#### Scenario: Partie sans l'extension
- **WHEN** une partie est créée sans l'option, avec une graine donnée
- **THEN** le paquet principal et tous les tirages sont identiques à ceux d'avant ce changement

### Requirement: Effets repris du jeu de base
Une carte de l'extension dont l'effet existe déjà dans le jeu de base SHALL se jouer exactement comme lui : gains immédiats (jetons Signal, signaux de couleur, scan, déplacements, sondes, médias, rotation et technologie d'une couleur), missions déclenchables par une technologie d'une couleur ou par le lancement d'une sonde.

#### Scenario: Radiotélescope Big Ear
- **WHEN** un joueur joue Radiotélescope Big Ear (2 crédits)
- **THEN** il marque un signal dans un secteur jaune, un dans un secteur rouge et un dans un secteur bleu, comme avec les cartes du jeu de base qui donnent des signaux de couleur

#### Scenario: Formation à la Flottabilité Neutre
- **WHEN** un joueur a joué Formation à la Flottabilité Neutre et lance une sonde
- **THEN** il peut réclamer la récompense d'un des deux cercles de la mission (1 carte piochée ou 3 PV)

### Requirement: Cartes qui reviennent en main
Une carte qui dit « reprenez cette carte en main » SHALL revenir dans la main du joueur au lieu d'aller à la défausse quand sa condition est remplie au moment où elle s'applique : Atterrisseur Réutilisable (la sonde se pose sur une planète, pas une lune, où se trouvait déjà un orbiteur, de n'importe quel joueur), Mission d'Entretien (après ses gains, le joueur a une sonde sur une case adjacente à la Terre), Lanceur Réutilisable (un autre joueur a une sonde sur la case de la Terre). Sinon la carte est défaussée.

#### Scenario: Atterrisseur Réutilisable sur une planète en orbite
- **WHEN** un joueur joue Atterrisseur Réutilisable et pose sa sonde sur Mars, où un adversaire a un orbiteur
- **THEN** la carte revient dans sa main et l'historique le dit

#### Scenario: Atterrisseur Réutilisable sur une lune
- **WHEN** le joueur pose la sonde sur une lune
- **THEN** la carte est défaussée

### Requirement: Conditions de mission de l'extension
Une mission conditionnelle de l'extension SHALL être réalisable quand sa condition est vraie, et rapporter sa récompense une seule fois :
- Sondes Jumelles : 2 sondes dans l'espace, sur 2 planètes différentes autres que la Terre ;
- Lunar Crater Radio Telescope : 3 secteurs couverts par le joueur ;
- Sonde Psyche : une sonde sur un champ d'astéroïdes, où qu'il soit ;
- Astronaut Training Experience : 0 média ;
- Restructuration : 0 crédit, 0 énergie et aucune carte en main ;
- Archives des Exoplanètes de la NASA : au moins 12 données entre l'ordinateur et la réserve ;
- Etude des Exoplanètes : un signal dans un secteur jaune, un rouge, un bleu et un noir ;
- Réseau LOFAR : dans chacun des 8 secteurs, un signal du joueur ou une couverture par le joueur.

#### Scenario: Astronaut Training Experience
- **WHEN** un joueur qui a joué Astronaut Training Experience a 0 média
- **THEN** il peut réaliser la mission et gagne 2 PV et 1 média

#### Scenario: Condition fausse
- **WHEN** la condition d'une mission conditionnelle n'est pas remplie
- **THEN** la mission ne peut pas être réalisée et reste devant le joueur

### Requirement: Missions déclenchables de l'extension
Ravitaillement Orbital SHALL rapporter 1 énergie par cercle quand le joueur visite une planète où il a un orbiteur ; Lancement Retardé SHALL rapporter 1 sonde quand le joueur passe ; LIGO SHALL rapporter 1 jeton Signal quand le joueur acquiert une technologie Observation ; Ascenseur Spatial, 1 sonde quand il acquiert une technologie Exploration ; Nouveaux Modèles d'IA, 1 donnée quand il acquiert une technologie Informatique.

#### Scenario: Lancement Retardé
- **WHEN** un joueur qui a joué Lancement Retardé passe
- **THEN** il peut réclamer 1 sonde (lancée depuis la Terre, dans la limite de sondes)

### Requirement: Décomptes de fin de partie de l'extension
Au décompte final, les cartes Fin de partie de l'extension jouées SHALL rapporter : Stockage de Données Quantiques, 3 PV par donnée de la réserve ; Premier Homme dans l'Espace, 1 PV par média ; Hélicoptère Ingenuity, 6 PV par planète (pas les lunes) où le joueur a au moins 2 atterrisseurs ; Programme Grand Tour, 2 PV par planète (pas les lunes) où le joueur a un orbiteur ou un atterrisseur. Ces PV SHALL apparaître dans la catégorie des cartes Fin de partie de l'écran de fin.

#### Scenario: Premier Homme dans l'Espace
- **WHEN** la partie se termine et un joueur a joué Premier Homme dans l'Espace avec 6 médias
- **THEN** la carte lui rapporte 6 PV au décompte final

### Requirement: Gains calculés au moment de jouer
Les cartes suivantes SHALL calculer leur gain au moment où elles s'appliquent :
- Diffusion en Direct de l'Atterrissage : un signal dans le secteur de la planète ou de la lune où la sonde s'est posée ;
- Manœuvre de Survol de Deux Planètes : 3 PV si le joueur visite au moins 2 planètes différentes ce tour-ci, Terre comprise ;
- Ingénierie Itérative : le bonus de la tuile de la technologie acquise, gagné une deuxième fois ;
- Meilleurs Panneaux Solaires : si le joueur a 0 énergie, 1 énergie par sonde dans l'espace ;
- Orbiteur Akatsuki : 1 donnée par technologie Informatique du joueur, après la mise en orbite ;
- Investissement du Secteur Privé : après la réservation, 1 carte piochée par technologie du type que le joueur possède en plus grand nombre (ex aequo : ce nombre) ;
- Rendez-vous Spatial : 3 PV si une sonde du joueur est sur une case qui contient une autre sonde (de n'importe quel joueur) ;
- Recherche sous Contrat : le média du joueur passe à 0, puis rotation et technologie qu'un autre joueur possède déjà, avec le bonus de la tuile ;
- Concours d'Idées MUREP : toute la main est défaussée, puis 1 média et 2 cartes piochées.

#### Scenario: Meilleurs Panneaux Solaires sans énergie
- **WHEN** un joueur avec 0 énergie et 2 sondes dans l'espace joue Meilleurs Panneaux Solaires
- **THEN** il gagne 2 énergies

#### Scenario: Meilleurs Panneaux Solaires avec de l'énergie
- **WHEN** le joueur a au moins 1 énergie
- **THEN** la carte ne rapporte rien (le jeu le signale avant de la jouer)

### Requirement: Signaux de l'extension
Satellite TESS SHALL marquer 2 signaux dans un secteur où le joueur a déjà au moins 3 signaux ; Satellite Pandora SHALL marquer 1 signal dans chaque secteur où le joueur a déjà un signal. Ces signaux NE SHALL rapporter aucune donnée.

#### Scenario: Satellite Pandora
- **WHEN** un joueur qui a des signaux dans 3 secteurs joue Satellite Pandora
- **THEN** il marque un signal dans chacun de ces 3 secteurs, sans gagner de donnée

### Requirement: Choix du joueur des cartes de l'extension
Les cartes à choix SHALL proposer leur choix au joueur (et aux robots par les mêmes opérations), avec renoncement quand la carte le permet :
- Satellites TDRS : média, donnée ou déplacement, puis 1 exemplaire par carte de la main ayant ce symbole d'action gratuite (les cartes restent en main) ;
- Couverture Médiatique Payante : un nombre de crédits de 0 au total du joueur, 2 PV et 2 médias par crédit ;
- Nouvelle Mission : un orbiteur du joueur retiré, une sonde posée sur la case de cette planète, hors limite de sondes ;
- Mission Accomplie : une carte non extraterrestre de la main défaussée, son action gratuite gagnée 3 fois ;
- Restructuration : des cartes de la main défaussées, le revenu de chacune gagné une fois (crédit, énergie ou carte piochée) ;
- Mission Abandonnée : une mission non accomplie du joueur reprise en main, pour 2 données.

#### Scenario: Couverture Médiatique Payante
- **WHEN** un joueur avec 3 crédits joue Couverture Médiatique Payante et choisit d'en dépenser 2
- **THEN** il perd 2 crédits et gagne 4 PV et 4 médias

#### Scenario: Choix impossible
- **WHEN** aucune option n'est possible (pas d'orbiteur pour Nouvelle Mission, pas de mission pour Mission Abandonnée)
- **THEN** le jeu le signale avant de jouer la carte et la carte, jouée quand même, ne rapporte rien de plus

### Requirement: Faces et robots
Chaque carte de l'extension SHALL avoir une face dessinée comme celles du jeu de base (effets en symboles, texte court pour un effet sans symbole) et SHALL pouvoir être jouée par un robot sans erreur.

#### Scenario: Catalogue des cartes
- **WHEN** chaque carte de l'extension est jouée par un robot dans une partie de test
- **THEN** aucune erreur n'apparaît et chaque type d'effet lu est traité par le moteur

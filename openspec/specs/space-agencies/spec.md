# space-agencies Specification

## Purpose
Partie avec l'extension « Agences spatiales » : déroulement en 4 manches, choix et effets des agences (ressources de départ, réservations, revenus, capacité passive, action gratuite par manche, tuiles et jetons propres), cartes Démarrage rapide et ajustement neutre à 2 joueurs.

## Requirements

### Requirement: Partie en 4 manches
Avec l'extension, la partie SHALL se jouer en 4 manches, numérotées 1 à 4 ; les piles de fin de manche SHALL être préparées pour les manches 1, 2 et 3 seulement ; tous les joueurs commencent avec une couverture médiatique de 0 et les PV de départ suivent l'ordre du tour.

#### Scenario: Début de partie
- **WHEN** une partie avec l'extension commence
- **THEN** l'historique annonce la manche 2 sur 5 et il existe trois piles de fin de manche (2, 3 et 4)

#### Scenario: Fin de partie
- **WHEN** tous les joueurs passent pendant la manche 4
- **THEN** le décompte final a lieu, après quatre manches jouées

### Requirement: Distribution de la mise en place
Avec l'extension, chaque joueur SHALL recevoir 2 agences et 3 cartes Démarrage rapide tirées au hasard, et 4 cartes du paquet principal ; il SHALL garder 1 agence et 2 cartes Démarrage rapide, rangées les autres. Les choix d'un joueur SHALL rester cachés aux autres jusqu'à ce que tous aient choisi.

#### Scenario: Choix secret
- **WHEN** le premier joueur a choisi son agence et que le deuxième n'a pas encore choisi
- **THEN** le deuxième ne voit ni l'agence choisie par le premier ni ses cartes Démarrage rapide

#### Scenario: Choix incomplet refusé
- **WHEN** un joueur valide sa mise en place avec une seule carte Démarrage rapide
- **THEN** le choix est refusé avec sa raison

### Requirement: Résolution de la mise en place
Quand tous ont choisi, les joueurs SHALL résoudre, dans l'ordre du tour : leurs 2 cartes Démarrage rapide (moitié haute : orbiteur ou signaux posés sans récompense, trace posée avec le bonus de son emplacement Découverte ; moitié basse : ressources, PV, revenu), puis les ressources de départ de leur agence, puis leurs réservations de revenus. Les revenus de l'agence ne sont pas perçus en début de partie.

#### Scenario: Orbiteur sans bonus
- **WHEN** un joueur résout la carte « 1 Orbiteur Vénus + 3 PV + 1 Média + 1 Énergie »
- **THEN** un de ses orbiteurs est posé sur Vénus sans la récompense d'orbite, et il gagne 3 PV, 1 Média et 1 Énergie

#### Scenario: Signaux de départ
- **WHEN** un joueur résout la carte « 2 Signaux Procyon »
- **THEN** deux de ses marqueurs sont posés dans le secteur de Procyon sans récompense de signal, et le secteur n'est pas résolu même s'il devenait plein

#### Scenario: Trace de départ
- **WHEN** un joueur résout la carte « 1 Trace Rouge (sans gagner les bonus) + 3 PV + 1 Média »
- **THEN** il pose une trace de vie rouge sur l'emplacement Découverte rouge du plateau Alien de droite sans gagner le bonus de cet emplacement, et gagne les 3 PV et 1 Média de la moitié basse

#### Scenario: Revenu par la carte
- **WHEN** un joueur résout la carte « 1 Orbiteur Neptune + Augmentez vos revenus de 1 Donnée »
- **THEN** la carte est glissée sous ses revenus, ses revenus augmentent de 1 Donnée et il gagne aussitôt 1 Donnée

### Requirement: Réservations de revenus
Chaque réservation de l'agence SHALL faire glisser une carte de la main sous les revenus du joueur et lui donner aussitôt la ressource de cette carte ; les réservations se font une à une, et une carte gagnée par une réservation précédente peut servir à la suivante.

#### Scenario: Trois réservations
- **WHEN** l'agence d'un joueur donne 3 réservations
- **THEN** il choisit trois fois une carte de sa main, gagne chaque fois sa ressource et ses revenus augmentent d'autant

### Requirement: Ressources et revenus de l'agence
L'agence SHALL remplacer la carte Revenus de départ : le joueur commence avec les ressources de départ de son agence et, au début des manches 3, 4 et 5, perçoit les revenus de l'agence en plus de ceux de ses cartes réservées.

#### Scenario: Revenus de la manche 3
- **WHEN** la manche 3 commence pour un joueur dont l'agence rapporte « 3 Crédits + 1 Énergie + 1 Pioche » et qui a réservé une carte à 1 Crédit
- **THEN** il gagne 4 Crédits, 1 Énergie et pioche 1 carte

### Requirement: Action gratuite une fois par manche
L'action gratuite d'une agence SHALL pouvoir être utilisée une fois par manche, pendant le tour de son propriétaire ; elle redevient disponible quand il perçoit ses revenus. Une action gratuite qui ne peut rien faire SHALL être indiquée impossible avec sa raison.

#### Scenario: Deuxième usage refusé
- **WHEN** un joueur a déjà utilisé l'action gratuite de son agence pendant cette manche
- **THEN** une nouvelle demande est refusée jusqu'à ses prochains revenus

#### Scenario: Réarmement
- **WHEN** la manche suivante commence
- **THEN** l'action gratuite de l'agence est de nouveau disponible

### Requirement: Capacités des agences
Chaque agence SHALL appliquer sa capacité passive et son action gratuite telles que décrites dans `public/agencies/agencies_ext1.csv` (colonnes Passif et Action gratuite) ; les exigences suivantes précisent les agences qui ont des emplacements, tuiles ou jetons propres.

#### Scenario: Limite de sondes
- **WHEN** un joueur d'Orbital Dynamics a déjà le nombre habituel de sondes dans le système solaire
- **THEN** il peut encore en lancer une

#### Scenario: Analyse sans énergie
- **WHEN** un joueur de Deep Sky Survey sans énergie analyse ses données
- **THEN** l'analyse est acceptée et ne lui coûte rien

#### Scenario: Amélioration empruntée
- **WHEN** un joueur de Turing Systems choisit avec son action gratuite une technologie Observation qu'il n'a pas
- **THEN** il peut utiliser son amélioration pendant ce tour, sans gagner sa récompense immédiate, et ne l'a plus au tour suivant

#### Scenario: Signal au lancement
- **WHEN** un joueur de Sentinel Probe Network lance une sonde
- **THEN** il marque aussi un signal dans le secteur où la sonde arrive

#### Scenario: Rangée sans défausse
- **WHEN** un joueur de Stratus Core utilise son action gratuite
- **THEN** il gagne l'action gratuite de chacune des 3 cartes de la rangée, qui restent dans la rangée

### Requirement: Emplacements Récompense
Les capacités de Helion Assembly et Cosmos Strategy Group SHALL être des emplacements Récompense joués comme des missions déclenchables : le déclencheur (technologie de sa catégorie recherchée ; carte jouée en action principale au signal de sa couleur ou noir) rend les emplacements libres réalisables, le joueur en recouvre un (action gratuite) pour sa récompense, et l'action gratuite de l'agence les libère.

#### Scenario: Emplacement recouvert
- **WHEN** un joueur de Helion Assembly recherche une technologie Exploration
- **THEN** l'emplacement Exploration devient réalisable, sans gain d'office ; en le recouvrant, il gagne 1 Énergie

#### Scenario: Emplacement déjà marqué
- **WHEN** un joueur de Helion Assembly recherche une deuxième technologie Exploration sans avoir libéré ses emplacements
- **THEN** l'emplacement ne redevient pas réalisable

#### Scenario: Déclencheur partagé
- **WHEN** un joueur de Cosmos Strategy Group joue en action principale une carte au signal noir qui remplit aussi une mission
- **THEN** les emplacements jaune, rouge et bleu libres deviennent réalisables, il n'en recouvre qu'un, et il peut aussi recouvrir la mission

#### Scenario: Emplacement oublié
- **WHEN** un joueur passe ou finit son tour avec un emplacement réalisable
- **THEN** une confirmation le lui rappelle ; un robot, lui, le recouvre dès que possible

#### Scenario: Technologie posée par Helion
- **WHEN** un joueur de Helion Assembly utilise son action gratuite sur une de ses technologies Exploration
- **THEN** la technologie est posée à côté de son plateau, il réserve une carte de sa main (elle passe sous ses revenus et lui donne aussitôt sa ressource), il ne peut plus utiliser la capacité de la technologie mais elle compte comme acquise, et ses emplacements Récompense sont libérés

### Requirement: Tuiles Xenolab
Xenolab SHALL commencer avec 3 tuiles sur leur face active : lancer une sonde pour 1 Crédit, scanner un secteur pour 2 Énergies, rechercher une technologie pour 4 Médias. En action principale, le joueur SHALL pouvoir payer le coût d'une tuile active au lieu du coût habituel de cette action ; la tuile passe alors sur sa face inactive. Une trace de vie bleue, jaune ou rouge marquée par le joueur SHALL réactiver respectivement la tuile de lancement, de scan ou de recherche.

#### Scenario: Lancement à 1 Crédit
- **WHEN** un joueur de Xenolab, tuile de lancement active, lance une sonde
- **THEN** il peut payer 1 Crédit au lieu de 2, et la tuile devient inactive

#### Scenario: Réactivation
- **WHEN** ce joueur marque ensuite une trace de vie bleue
- **THEN** la tuile de lancement redevient active

### Requirement: Jeton Futurespan
Futurespan Institute SHALL commencer avec un jeton Futurespan. En action gratuite, le joueur SHALL pouvoir préparer une carte de sa main, face visible, en plaçant le jeton devant son marqueur de score de 15, 25, 35 ou 45 cases selon le coût de la carte (1 à 4 Crédits). Une seule carte peut être préparée ; elle n'est plus en main.

#### Scenario: Deuxième carte refusée
- **WHEN** le joueur a déjà une carte préparée
- **THEN** il ne peut pas en préparer une autre

### Requirement: Carte préparée jouée
Quand le score d'un joueur de Futurespan atteint ou dépasse son jeton, il SHALL pouvoir reprendre le jeton et jouer la carte préparée gratuitement en action principale. L'action gratuite par manche de l'agence avance le jeton de 3 cases pour 1 carte, seulement si le jeton est sur la piste.

#### Scenario: Jeton pas sur la piste
- **WHEN** le joueur n'a pas de carte préparée
- **THEN** l'action gratuite de l'agence est indiquée impossible

#### Scenario: Carte préparée
- **WHEN** un joueur à 30 PV prépare une carte qui coûte 2 Crédits
- **THEN** la carte quitte sa main, face visible, et le jeton est posé sur la case 55 de la piste de score

#### Scenario: Jeton atteint
- **WHEN** son score atteint 55 PV
- **THEN** il peut, en action principale, jouer cette carte sans payer son coût et reprendre le jeton

### Requirement: Marqueur de départ de Mission Relay
Mission Relay SHALL commencer la partie avec un marqueur déjà posé sur le dernier emplacement de la tuile objectif Missions.

#### Scenario: Mise en place
- **WHEN** un joueur choisit Mission Relay
- **THEN** son marqueur occupe le dernier emplacement de la tuile objectif Missions dès le début de la partie

### Requirement: Ajustement neutre à 2 joueurs
Dans une partie à 2 joueurs avec l'extension, 4 cartes Démarrage rapide SHALL être révélées avant les choix ; les orbiteurs, signaux et traces de leur moitié haute sont posés en couleur neutre, leur moitié basse est ignorée, puis elles sont défaussées.

#### Scenario: Cartes neutres visibles avant les choix
- **WHEN** une partie à 2 joueurs avec l'extension commence
- **THEN** les joueurs voient les marqueurs neutres posés avant de choisir leur agence et leurs cartes Démarrage rapide

#### Scenario: Partie à 3 joueurs
- **WHEN** une partie à 3 joueurs avec l'extension commence
- **THEN** aucun marqueur neutre n'est posé par des cartes Démarrage rapide

### Requirement: Signaux neutres
À la résolution d'un secteur plein, les marqueurs neutres SHALL compter comme ceux d'un autre joueur ; un secteur ne peut pas en recevoir plus de 2 et la couleur neutre ne couvre jamais le secteur ; si le neutre a le 2e plus grand nombre de marqueurs, un marqueur neutre reste en 1re position.

#### Scenario: Neutre majoritaire
- **WHEN** un secteur plein contient 2 marqueurs neutres et des marqueurs des deux joueurs
- **THEN** le secteur est couvert par un joueur selon la règle habituelle, jamais par la couleur neutre

#### Scenario: Neutre deuxième
- **WHEN** un secteur plein est couvert par un joueur et que le neutre a le 2e plus grand nombre de marqueurs
- **THEN** un marqueur neutre reste en 1re position du secteur

### Requirement: Orbiteurs et traces neutres
Un orbiteur neutre SHALL occuper la planète comme celui d'un autre joueur (il prend la place du premier orbiteur) sans compter pour aucun joueur ; une trace neutre se pose, comme celle d'un joueur, sur l'emplacement Découverte de sa couleur du plateau Alien de droite, et son bonus n'est gagné par personne.

#### Scenario: Premier orbiteur
- **WHEN** Mars porte un orbiteur neutre et qu'un joueur met une sonde en orbite autour de Mars
- **THEN** il n'est pas le premier orbiteur de Mars

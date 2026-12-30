# robots Specification

## Purpose
Joueurs robots : niveaux de difficulté, façon de choisir leurs actions avec les règles du moteur, information à laquelle ils ont droit, rythme de jeu et réglage de leur évaluation par des parties entre robots.

## Requirements

### Requirement: Mêmes règles que le joueur humain
Un robot SHALL jouer par les mêmes opérations du moteur que le joueur humain (actions, actions gratuites, choix sur les interactions) ; aucune règle n'est recopiée dans le code des robots.

#### Scenario: Interaction résolue par un robot
- **WHEN** une interaction à choix est destinée à un robot
- **THEN** elle est résolue par la même opération que le clic d'un humain, avec le choix issu de la simulation du robot

#### Scenario: Toute interaction est gérée
- **WHEN** une nouvelle interaction est ajoutée au moteur
- **THEN** le compilateur et le test du catalogue exigent sa prise en charge par les robots

### Requirement: Niveaux de difficulté
Les niveaux Débutant, Avancé et Expert SHALL partager la même évaluation et la même simulation ; seuls diffèrent leur hésitation (température : Expert 0, Avancé 2, Débutant 12 points d'évaluation, jamais au-delà de 3 températures de la meilleure option) et, pour l'Expert, l'anticipation par suites jouées. Un niveau de test (PASS) joue des actions gratuites au hasard puis passe. Cibles : l'Expert gagne environ 2 parties sur 3 contre l'Avancé, l'Avancé environ 3 sur 4 contre le Débutant.

#### Scenario: Robot Expert sans bruit
- **WHEN** un Expert a plusieurs actions évaluées
- **THEN** il choisit toujours la mieux notée (après départage de ses 3 meilleures actions principales par 4 suites jouées)

#### Scenario: Passer
- **WHEN** aucune action n'améliore la position du robot
- **THEN** le robot passe

### Requirement: Évaluation d'une position
Un robot SHALL noter une position par les PV, les ressources et le potentiel pondérés selon les manches restantes, plus les points du décompte final déjà acquis, avec des poids qui dépendent du nombre de joueurs.

#### Scenario: Dernière manche
- **WHEN** la partie est à sa dernière manche
- **THEN** les points du décompte final comptent pleinement dans l'évaluation

### Requirement: Information cachée
Un robot SHALL ne jamais lire une information cachée à son joueur : mains adverses, pioche, piles de fin de manche et cartes Exertiens jouées sont redistribuées de son point de vue avant ses simulations, et il ne prévoit jamais de jouer une carte qu'il ne connaissait pas avant de la piocher face cachée.

#### Scenario: Échange contre la pioche
- **WHEN** le robot prépare une action en échangeant contre une carte de la pioche
- **THEN** son plan ne suppose pas qu'il jouera la carte piochée

### Requirement: Déterminisme et rythme
Le calcul d'une étape de robot SHALL partir de l'état du générateur aléatoire de la partie et le rendre avec l'étape, qu'il soit fait sur place, dans un Web Worker ou dans un fil du serveur ; une étape est jouée toutes les 1,5 s environ et le robot attend tant qu'une interaction attend un humain.

#### Scenario: Calcul déporté
- **WHEN** une même étape est calculée dans un fil séparé puis appliquée
- **THEN** la partie obtenue est identique à celle d'un calcul sur place

#### Scenario: Humain sollicité pendant le tour d'un robot
- **WHEN** l'action d'un robot crée une interaction destinée à un humain
- **THEN** le robot attend que l'humain y réponde avant de continuer

### Requirement: Réglage et mesure
Les poids de l'évaluation SHALL être réglés et validés par des parties entre robots en miroir (mêmes graines, sièges échangés), un réglage par nombre de joueurs ; un changement n'est appliqué que si sa validation à graines neuves montre un gain, et une optimisation de performance ne doit pas changer l'empreinte des résultats du banc.

#### Scenario: Optimisation de vitesse
- **WHEN** une optimisation du moteur ou des robots est mesurée au banc de performance
- **THEN** l'empreinte des parties à graines fixes est inchangée

### Requirement: Adversaire passif du tutoriel
Un niveau d'adversaire passif, réservé au tutoriel et absent du choix des niveaux d'une nouvelle partie, SHALL passer à chacun de ses tours sans action gratuite et sans tirer au hasard ; il passe par la même opération que le joueur humain.

#### Scenario: Tour de l'adversaire passif
- **WHEN** c'est au tour d'un adversaire passif
- **THEN** il passe, garde au plus 4 cartes comme tout joueur qui passe, et ne fait rien d'autre

#### Scenario: Partie reproductible
- **WHEN** une même position est jouée deux fois avec un adversaire passif
- **THEN** ses tours donnent la même partie les deux fois, quels que soient les poids des robots

#### Scenario: Nouvelle partie
- **WHEN** le joueur choisit les niveaux des robots d'une nouvelle partie ou d'une salle en ligne
- **THEN** l'adversaire passif ne figure pas parmi les niveaux proposés

### Requirement: Robots et Arkhos
Les robots SHALL jouer Arkhos par les mêmes opérations que le joueur humain : ils placent leurs traces sur le plateau du vaisseau selon leurs cadenas (sinon sur un emplacement excédentaire), décident de désactiver ou non une carte Sécurité, et utilisent leurs cartes Sécurité en main (action gratuite pour une exploration mineure, action principale pour une exploration majeure) d'après leur évaluation. La valeur qu'ils donnent à une exploration SHALL rester celle d'une récompense inconnue (le paquet est caché), sans lire les cartes du paquet.

#### Scenario: Désactivation par un robot
- **WHEN** un robot marque un emplacement excédentaire d'Arkhos et qu'il a encore la carte Sécurité de cette couleur devant lui
- **THEN** il répond au choix de désactivation par la même opération que le joueur humain, et la partie se poursuit sans blocage

#### Scenario: Pas de triche sur le paquet
- **WHEN** un robot évalue une exploration
- **THEN** son choix ne dépend pas de l'ordre des cartes du paquet Exploration

#### Scenario: Partie complète avec Arkhos
- **WHEN** des robots de chaque niveau jouent une partie complète de l'extension où Arkhos est en jeu
- **THEN** la partie arrive au décompte final sans erreur ni blocage

### Requirement: Robots et contenu de l'extension
Avec l'extension, un robot SHALL choisir son agence et ses cartes Démarrage rapide, faire ses réservations, utiliser l'action gratuite et les tuiles ou jetons de son agence, les jetons Signal pendant ses actions Scanner et déchiffrer ses jetons Glyphe, par les mêmes opérations que le joueur humain, et tenir compte de ces éléments dans son évaluation. Le réglage des robots SHALL être mesuré avec et sans l'extension.

#### Scenario: Choix de mise en place
- **WHEN** un robot reçoit 2 agences et 3 cartes Démarrage rapide
- **THEN** il en garde 1 et 2 par la même opération que le joueur humain, sans voir les choix des autres joueurs

#### Scenario: Action gratuite d'agence
- **WHEN** l'action gratuite de l'agence d'un robot est disponible et utile dans sa simulation
- **THEN** il l'utilise pendant son tour, une fois par manche

#### Scenario: Jeton Signal utile
- **WHEN** un robot qui a un jeton Signal fait l'action Scanner et qu'un signal de plus lui ferait couvrir un secteur
- **THEN** il peut défausser son jeton pour ce signal

#### Scenario: Déchiffrement
- **WHEN** un robot détient un jeton Glyphe dont le symbole n'est pas déchiffré et qu'un emplacement compatible est libre
- **THEN** il peut le déchiffrer en action gratuite pendant son tour

#### Scenario: Parties sans l'extension
- **WHEN** des robots jouent une partie sans l'extension
- **THEN** leurs décisions sont les mêmes qu'avant ce changement pour la même graine

### Requirement: Robots et organites de l'Amibe
Les robots SHALL jouer l'Amibe par les mêmes opérations que le joueur humain : ils choisissent l'organite d'un symbole Amibe de carte, et la valeur qu'ils donnent à une case de piste de l'Amibe tient compte des organites présents dans sa section au moment du choix.

#### Scenario: Choix de l'organite par un robot
- **WHEN** un robot gagne un symbole Amibe dont la section porte plusieurs organites
- **THEN** il choisit l'un d'eux par la même opération que le joueur humain, et la partie se poursuit sans blocage

#### Scenario: Partie complète avec l'Amibe
- **WHEN** des robots de chaque niveau jouent une partie complète de l'extension où l'Amibe est en jeu
- **THEN** la partie arrive au décompte final sans erreur ni blocage

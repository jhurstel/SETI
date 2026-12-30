# game-rules Specification

## Purpose
Règles du jeu SETI telles que le moteur les applique (commandes des joueurs, tours, interactions, cartes, espèces, fin de partie), indépendamment de l'interface et du mode de jeu (local ou en ligne). Référence : livret de règles et FAQ dans `public/docs/`.

## Requirements

### Requirement: Point d'entrée unique des commandes
Toute modification d'une partie SHALL passer par la session de jeu, qui vérifie qui joue et ce qui est permis (tour, interaction en cours et son destinataire, une seule action principale par tour, règles des actions gratuites), applique la règle, résout les interactions automatiques, termine les tours et renvoie les entrées d'historique et les annonces.

#### Scenario: Commande hors de son tour
- **WHEN** un joueur envoie une action principale alors que ce n'est pas son tour
- **THEN** la commande est refusée avec sa raison et la partie n'est pas modifiée

#### Scenario: Deuxième action principale
- **WHEN** un joueur qui a déjà fait son action principale en demande une autre dans le même tour
- **THEN** la commande est refusée

#### Scenario: Refus motivé
- **WHEN** une vérification de règle refuse une action
- **THEN** le refus porte une raison en français, affichable telle quelle

### Requirement: Partie immuable et reproductible
Une opération du moteur SHALL rendre une nouvelle partie sans modifier celle qu'elle a reçue, et tout tirage aléatoire SHALL venir du générateur à graine de la partie, dont l'état est gardé dans la partie et dans ses sauvegardes.

#### Scenario: Même graine, mêmes choix
- **WHEN** deux parties sont créées avec la même graine et reçoivent les mêmes commandes
- **THEN** elles aboutissent au même état

#### Scenario: Partie reçue intacte
- **WHEN** une opération du moteur est appliquée à une partie
- **THEN** la partie d'origine est identique à ce qu'elle était avant l'appel

### Requirement: Mise en place et premier joueur
La création d'une partie SHALL tirer ou fixer le premier joueur, donner les PV de départ dans l'ordre du tour (1 PV pour le premier joueur, selon les règles) et noter la graine de la partie.

#### Scenario: PV de départ
- **WHEN** une partie à 3 joueurs est créée avec le 2e joueur comme premier joueur
- **THEN** l'ordre du tour commence par ce joueur et les PV de départ suivent cet ordre

### Requirement: Interactions à plusieurs étapes
Une action qui demande des choix SHALL créer des interactions placées dans la file de la partie ; une interaction destinée à un autre joueur porte ce joueur et seul lui peut y répondre ; plusieurs gains à choix forment un menu dont le joueur fixe l'ordre ; les résolutions de secteur passent en dernier, et le choix de la carte de fin de manche après celles de la rotation.

#### Scenario: Interaction d'un autre joueur
- **WHEN** une interaction en tête de file est destinée au joueur B
- **THEN** une réponse du joueur A est refusée et celle de B est acceptée

#### Scenario: Interaction automatique
- **WHEN** une interaction sans choix (effet de carte, résolution de secteur, pioche et scan, validation de mission) arrive en tête de file
- **THEN** la session la résout aussitôt avec la même règle pour un humain et pour un robot

#### Scenario: Renoncement
- **WHEN** un joueur renonce à une interaction déclarée facultative
- **THEN** elle quitte la file sans effet ; une interaction obligatoire ne peut pas être ignorée

### Requirement: Historique et annulation
Chaque commande SHALL produire des entrées d'historique en français regroupées par action (l'action puis ses conséquences) ; un texte qui nomme une carte cachée SHALL n'être lisible que par son propriétaire. Un joueur humain SHALL pouvoir annuler sa dernière action ou son tour en jeu local, jusqu'au début de son avant-dernier tour, comme le décrit la capacité `undo`.

#### Scenario: Carte piochée par un adversaire
- **WHEN** un robot ou un adversaire pioche une carte face cachée
- **THEN** l'historique affiché aux autres joueurs mentionne la pioche sans nommer la carte

#### Scenario: Annuler le tour
- **WHEN** le joueur humain annule son tour en jeu local
- **THEN** la partie revient au début de ce tour, file d'interactions comprise

### Requirement: Missions
Un déclencheur de mission SHALL proposer tous les cercles non recouverts qu'il remplit, dans l'ordre choisi par le joueur, un seul par récompense identique sur une carte ; recouvrir un cercle SHALL vider les autres cercles du même déclencheur, toutes cartes confondues. Une mission conditionnelle reste réalisable tant que sa condition est remplie. Finir son tour ou passer avec un objectif encore validable demande confirmation.

#### Scenario: Déclencheur hors de son tour
- **WHEN** l'action d'un autre joueur rend réalisable un cercle de mission du joueur A
- **THEN** A se voit proposer ce cercle aussitôt, avec la possibilité d'y renoncer

#### Scenario: Un seul cercle par déclencheur
- **WHEN** un même déclencheur remplit deux cercles sur deux cartes et que le joueur en recouvre un
- **THEN** l'autre cercle de ce déclencheur n'est plus réalisable, mais ceux d'un autre déclencheur le restent

### Requirement: Cartes Exertiens
Les cartes Exertiens SHALL rester hors de la main : elles ne comptent pas dans la limite de cartes et ne peuvent être ni défaussées, ni réservées, ni jouées normalement ; chacune se joue face cachée à un palier Exertien, une fois par joueur et par palier (au 2e palier pour 1 crédit). À la découverte des Exertiens, à la fin du tour où elle a lieu, chaque joueur qui a des marqueurs de découverte peut en jouer une aussitôt par marqueur ; le joueur suivant ne commence qu'une fois ces choix faits.

#### Scenario: Deux marqueurs de découverte
- **WHEN** les Exertiens sont découverts et qu'un joueur a posé deux de leurs trois marqueurs de découverte
- **THEN** il peut jouer aussitôt jusqu'à deux cartes Exertiens, choisies dans la même fenêtre

#### Scenario: Choix à la fin du tour
- **WHEN** la troisième trace des Exertiens est posée pendant le tour d'un joueur
- **THEN** les cartes Exertiens ne sont distribuées et proposées qu'à la fin de ce tour, après ses paliers

#### Scenario: Défausse de fin de manche
- **WHEN** un joueur doit défausser jusqu'à la limite de cartes
- **THEN** ses cartes Exertiens ne sont ni comptées ni proposées

#### Scenario: Carte jouée cachée
- **WHEN** un joueur joue une carte Exertien
- **THEN** les adversaires n'en voient que le dos et le danger visible jusqu'au décompte final

### Requirement: Espèces et traces de vie
Toute découverte d'espèce SHALL passer par la même règle, qu'elle vienne d'une trace de vie ou d'un palier neutre, et produire l'annonce de découverte. La découverte SHALL se résoudre à la fin du tour où les 3 emplacements Découverte se remplissent, après tous les paliers de ce tour (règles, p. 20) : jusque-là, l'espèce reste face cachée. La première trace d'une couleur sur le triangle prend le bonus de découverte, les suivantes le bonus suivant. Les spécimens Mascamites restent face cachée sauf pour le joueur qui les a vus ; le contenu d'une capsule n'est visible que par son propriétaire.

#### Scenario: Découverte par palier neutre
- **WHEN** un palier neutre complète les traces d'une espèce
- **THEN** l'espèce est découverte à la fin de ce tour, avec sa mise en jeu propre et l'annonce de découverte

#### Scenario: Troisième trace posée pendant le tour
- **WHEN** un joueur pose la trace de vie qui occupe le dernier emplacement Découverte d'une espèce, puis continue son tour
- **THEN** l'espèce reste face cachée jusqu'à la fin du tour : ni sa mise en jeu, ni ses cartes Alien, ni sa piste ne sont disponibles pendant ce tour ; le bonus de l'emplacement Découverte est gagné aussitôt

#### Scenario: Paliers résolus avant la découverte
- **WHEN** le tour se termine alors qu'une espèce attend sa découverte et que le joueur a franchi un palier (objectif, palier neutre, palier Centaurien ou Exertien)
- **THEN** le palier est résolu d'abord, puis l'espèce est découverte, avant que le joueur suivant ne commence

#### Scenario: Deux espèces complétées dans le même tour
- **WHEN** les emplacements Découverte des deux espèces se remplissent pendant le même tour
- **THEN** les deux espèces sont découvertes à la fin de ce tour, dans l'ordre où leurs emplacements se sont remplis

#### Scenario: Capsule arrivée à destination
- **WHEN** une capsule de spécimen atteint la Terre (ou Mars pour la carte ET.4)
- **THEN** le joueur peut réclamer la mission en action gratuite : récompense de la carte et du spécimen, puis le spécimen rejoint la piste bleue

### Requirement: Fin de manche et carte de fin de manche
Un joueur qui passe SHALL défausser jusqu'à la limite de main puis choisir, pendant son tour, une carte de la pile de la manche, cachée aux autres jusqu'à sa passe ; la manche se termine quand tous les joueurs ont passé.

#### Scenario: Passe avec pile
- **WHEN** un joueur passe et qu'il reste une pile de fin de manche
- **THEN** il choisit sa carte avant que le joueur suivant ne prenne la main

### Requirement: Fin de partie et décompte final
À la fin de la dernière manche, le moteur SHALL calculer le décompte final (tuiles objectif, cartes Fin de partie, espèces, cartes Exertiens jouées et leurs conditions, évaluées une seule fois chacune) puis la pénalité de danger, enregistrer le détail par joueur et désigner le ou les gagnants ; aucune action n'est ensuite acceptée.

#### Scenario: Pénalité de danger
- **WHEN** les Exertiens sont découverts et qu'un ou plusieurs joueurs ont le danger positif le plus élevé
- **THEN** chacun d'eux perd 10 % de son total, arrondi à l'inférieur, après tous les autres PV

#### Scenario: Personne en danger
- **WHEN** aucun joueur n'a de danger positif
- **THEN** aucune pénalité n'est appliquée

#### Scenario: Partie terminée
- **WHEN** une commande arrive après le décompte final
- **THEN** elle est refusée

### Requirement: Cartes décrites par des données
Les cartes SHALL être lues depuis les fichiers CSV de `public/cards/` (avec ou sans BOM) ; chaque effet lu doit être traité par le moteur et chaque carte doit pouvoir être jouée par un robot sans erreur.

#### Scenario: Nouvel effet non géré
- **WHEN** une carte du CSV utilise un type d'effet que le moteur ne traite pas
- **THEN** le test du catalogue des cartes échoue

### Requirement: Sauvegardes versionnées
Une sauvegarde SHALL porter sa version, l'état du générateur aléatoire et être migrée à la lecture si elle est plus ancienne ; une sauvegarde plus récente que le jeu est refusée.

#### Scenario: Ancienne sauvegarde
- **WHEN** le joueur charge une sauvegarde d'une version antérieure du modèle
- **THEN** les migrations sont appliquées (états d'annulation compris) et la partie reprend

#### Scenario: Sauvegarde trop récente
- **WHEN** la sauvegarde vient d'une version plus récente du jeu
- **THEN** elle est refusée avec un message explicite

### Requirement: Disponibilité des actions principales
Le moteur SHALL dire, pour un joueur et chaque action principale, si elle est possible maintenant et sinon pourquoi, avec les mêmes vérifications et la même raison que le refus de la commande : partie terminée, tour d'un autre joueur, joueur qui a passé, action principale déjà faite, puis règle propre à l'action (coût, sonde au bon endroit, carte jouable, ligne d'ordinateur complète…).

#### Scenario: Disponibilité et commande concordent
- **WHEN** le moteur indique qu'une action principale est possible pour le joueur dont c'est le tour
- **THEN** la commande correspondante (avec une cible permise) est acceptée par la session

#### Scenario: Indisponibilité motivée
- **WHEN** le joueur n'a pas assez d'énergie pour analyser ses données
- **THEN** l'action « Analyser les données » est indiquée impossible, avec une raison en français affichable telle quelle, identique à celle du refus de la commande

#### Scenario: Raisons générales d'abord
- **WHEN** ce n'est pas le tour du joueur
- **THEN** toutes ses actions principales sont indiquées impossibles avec la raison « Ce n'est pas votre tour », quelle que soit la règle propre à chaque action

#### Scenario: Orbite et atterrissage sur l'une des sondes
- **WHEN** le joueur a deux sondes dans le système solaire, dont une seule sur une planète où il peut payer la mise en orbite
- **THEN** l'action « Mettre en orbite » est indiquée possible

#### Scenario: Partie reçue intacte
- **WHEN** le moteur calcule la disponibilité des actions principales
- **THEN** la partie reçue n'est pas modifiée

### Requirement: Option de l'extension Agences spatiales
Une partie SHALL être créée avec ou sans l'option de l'extension « Agences spatiales », désactivée par défaut et gardée dans la partie et ses sauvegardes. Sans l'option, le jeu SHALL être celui du jeu de base, mêmes tirages compris ; avec l'option, il SHALL imposer tout le contenu disponible de l'extension : partie en 4 manches avec agences et cartes Démarrage rapide, ajustement neutre à 2 joueurs, jetons Signal, espèces et cartes de l'extension.

#### Scenario: Option désactivée
- **WHEN** une partie est créée sans préciser l'option
- **THEN** elle se joue en 5 manches avec la carte Revenus de départ, sans agence, ni jeton Signal, ni espèce, ni carte de l'extension

#### Scenario: Option activée
- **WHEN** une partie est créée avec l'option
- **THEN** elle se joue en 4 manches avec agences et cartes Démarrage rapide, sans possibilité de garder les 5 manches

#### Scenario: Ancienne sauvegarde
- **WHEN** le joueur charge une sauvegarde antérieure à l'extension
- **THEN** la partie reprend sans l'option, sans jeton Signal ni jeton Glyphe

#### Scenario: Même graine
- **WHEN** deux parties sont créées avec la même graine, l'une avec l'option et l'autre sans
- **THEN** chacune est reproductible avec sa propre option, mais elles peuvent différer

### Requirement: Jeton Signal
Avec l'extension, un joueur SHALL pouvoir détenir des jetons Signal, sans limite, gagnés par les effets qui en donnent (carte, emplacement du plateau Traduction) ; ils sont visibles de tous et ne rapportent rien en fin de partie.

#### Scenario: Gain d'un jeton Signal
- **WHEN** un joueur joue une carte qui donne « 1 Jeton Signal »
- **THEN** son nombre de jetons Signal augmente de 1

### Requirement: Jetons Signal pendant l'action Scanner
Pendant une action Scanner, et seulement pendant elle, un joueur SHALL pouvoir défausser jusqu'à 2 jetons Signal ; chacun lui fait défausser une carte de plus de la rangée de son choix et marquer un signal dans le secteur de la couleur de cette carte. La rangée n'est réapprovisionnée qu'à la fin de l'action.

#### Scenario: Deux jetons utilisés
- **WHEN** un joueur qui a 3 jetons Signal fait l'action Scanner
- **THEN** après le signal de la carte de la rangée prévu par l'action, il peut défausser 1 puis 1 autre jeton pour marquer 2 signaux de plus, et pas un troisième

#### Scenario: Effet qui n'est pas une action Scanner
- **WHEN** une carte fait marquer des signaux sans être une action Scanner
- **THEN** aucun jeton Signal ne peut être utilisé

#### Scenario: Renoncer aux jetons
- **WHEN** un joueur qui a des jetons Signal fait l'action Scanner et choisit de ne pas les utiliser
- **THEN** l'action se termine normalement et il garde ses jetons

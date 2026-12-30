# arkhos Specification

## Purpose
Espèce Arkhos de l'extension « Agences spatiales » : un vaisseau extraterrestre abandonné dont les niveaux de sécurité s'ouvrent à mesure que le joueur désactive ses cartes Sécurité, et dont l'exploration (cartes Exploration, mineure ou majeure) rapporte des récompenses variées.

## Requirements

### Requirement: Arkhos tirée seulement avec l'extension
Arkhos SHALL faire partie des espèces tirées au sort (deux par partie) seulement si l'option de l'extension est activée. Sans l'option, le tirage et la partie SHALL rester ceux du jeu de base.

#### Scenario: Partie avec l'extension
- **WHEN** une partie est créée avec l'option de l'extension
- **THEN** les deux espèces sont tirées parmi 8 : les 5 du jeu de base, les Glyphides, l'Amibe et Arkhos

#### Scenario: Partie sans l'extension
- **WHEN** une partie est créée sans l'option, avec une graine donnée
- **THEN** Arkhos n'est jamais tirée et la partie est identique à celle du jeu de base pour cette graine

### Requirement: Plateau du vaisseau
Le plateau d'Arkhos SHALL compter 3 colonnes (rouge, jaune, bleue) de 4 cases, une par niveau de sécurité : niveau 0 en haut (sans cadenas), puis niveau 1 (1 cadenas), niveau 2 (2 cadenas) et niveau 3 (3 cadenas) en bas, comme sur le plateau du jeu ; les cadenas requis sont dessinés à gauche de chaque rangée. Une trace de vie d'une couleur SHALL pouvoir occuper n'importe quelle case libre de la colonne de cette couleur dont le niveau est accessible au joueur, même si les cases des niveaux inférieurs sont libres. Chaque case ne reçoit qu'un marqueur ; il n'y a pas d'emplacement infini.

#### Scenario: Case choisie sans ordre imposé
- **WHEN** un joueur qui a 2 cadenas marque une trace rouge alors que toute la colonne rouge est libre
- **THEN** il peut choisir la case de niveau 0, 1 ou 2 de la colonne rouge, mais pas celle de niveau 3

#### Scenario: Case occupée
- **WHEN** la case de niveau 0 de la colonne jaune est occupée et qu'un joueur sans cadenas marque une trace jaune
- **THEN** aucune case d'Arkhos ne lui est accessible ; il peut placer sa trace sur un emplacement excédentaire

#### Scenario: Colonne pleine
- **WHEN** les 4 cases d'une colonne sont occupées
- **THEN** une trace de cette couleur ne peut plus aller sur le plateau d'Arkhos ; elle peut aller sur un emplacement excédentaire

### Requirement: Gains des niveaux
Les gains de chaque niveau SHALL être les mêmes dans les trois colonnes : niveau 0, 2 PV et 1 exploration mineure ; niveau 1, 2 explorations mineures ; niveau 2, 5 PV et 1 exploration mineure ; niveau 3, 7 PV et 1 exploration mineure.

#### Scenario: Gains d'une case
- **WHEN** un joueur marque la case de niveau 2 d'une colonne
- **THEN** il gagne 5 PV et 1 exploration mineure

### Requirement: Cadenas
Un joueur SHALL pouvoir marquer une case de niveau N seulement s'il a désactivé au moins N de ses cartes Sécurité, de n'importe quelle couleur. Un refus SHALL en donner la raison (nombre de cadenas requis et nombre de cartes désactivées).

#### Scenario: Niveau 0 accessible au départ
- **WHEN** un joueur qui n'a désactivé aucune carte Sécurité marque une trace sur le plateau d'Arkhos
- **THEN** seule la case de niveau 0 de la colonne de sa couleur lui est proposée, si elle est libre

#### Scenario: Niveau verrouillé
- **WHEN** un joueur qui a désactivé une seule carte Sécurité veut marquer une case de niveau 2
- **THEN** le placement est refusé avec la raison « 2 cadenas : désactivez encore 1 carte Sécurité », et il peut placer sa trace sur un emplacement excédentaire

#### Scenario: Couleur des cartes indifférente
- **WHEN** un joueur a désactivé ses cartes Sécurité jaune et bleue et marque la case de niveau 2 de la colonne rouge
- **THEN** la trace est acceptée

### Requirement: Paquet Exploration
Le jeu SHALL compter 9 cartes Exploration, chacune avec une récompense mineure et une récompense majeure. À la découverte d'Arkhos, le jeu SHALL mélanger les 9 cartes, en mettre 4 de côté (cachées, hors du jeu) et former avec les 5 autres le paquet Exploration, face cachée.

#### Scenario: Paquet formé à la découverte
- **WHEN** Arkhos est découverte
- **THEN** le paquet Exploration compte 5 cartes face cachée, 4 cartes sont mises de côté et la défausse est vide

### Requirement: Exploration
Une **exploration mineure** (ou **majeure**) SHALL révéler la carte du dessus du paquet, donner au joueur sa récompense mineure (ou majeure) et la poser face visible sur la défausse Exploration. Quand le paquet est vide au moment d'une exploration, le jeu SHALL remélanger les 9 cartes et former un nouveau paquet de 5 cartes. Une sonde gagnée par une exploration majeure SHALL ignorer la limite de sondes dans l'espace.

#### Scenario: Exploration mineure
- **WHEN** un joueur gagne 1 exploration mineure et que la carte du dessus du paquet est « 1 PV + 1 Pioche / … »
- **THEN** la carte est révélée et posée sur la défausse, et le joueur gagne 1 PV et pioche 1 carte

#### Scenario: Plusieurs explorations
- **WHEN** un joueur gagne 2 explorations mineures
- **THEN** deux cartes sont révélées l'une après l'autre et il gagne leurs deux récompenses mineures

#### Scenario: Paquet épuisé
- **WHEN** une exploration a lieu alors que le paquet Exploration est vide
- **THEN** les 9 cartes sont remélangées, un nouveau paquet de 5 cartes est formé, et l'exploration révèle sa première carte

#### Scenario: Sonde d'une exploration majeure
- **WHEN** un joueur qui a déjà le maximum de sondes dans l'espace gagne une récompense majeure « 1 Sonde + … »
- **THEN** sa sonde est lancée malgré la limite

#### Scenario: Information cachée
- **WHEN** une partie en ligne a un paquet Exploration
- **THEN** aucun joueur ne voit l'ordre ni le contenu des cartes du paquet ni celui des 4 cartes mises de côté ; tous voient la défausse

#### Scenario: Tirage reproductible
- **WHEN** Arkhos est découverte dans deux parties de même graine, après les mêmes choix
- **THEN** le paquet Exploration et les cartes mises de côté sont les mêmes

### Requirement: Gains de la découverte
À la découverte d'Arkhos, chaque joueur SHALL recevoir 1 exploration mineure par marqueur qu'il a posé sur les 3 emplacements Découverte d'Arkhos (marqueurs excédentaires et neutres exclus), dans l'ordre du tour à partir du joueur qui a découvert l'espèce.

#### Scenario: Deux marqueurs
- **WHEN** Arkhos est découverte et qu'un joueur a 2 marqueurs sur ses emplacements Découverte
- **THEN** il reçoit 2 explorations mineures

#### Scenario: Marqueurs excédentaires
- **WHEN** Arkhos est découverte et qu'un joueur n'a que des marqueurs excédentaires, posés avant la découverte
- **THEN** il ne reçoit aucune exploration

### Requirement: Cartes Sécurité
Le jeu SHALL compter 12 cartes Sécurité (ET.76 à ET.87), 4 par couleur : rouge (Scan Extérieur), bleue (Manœuvre de Proximité), jaune (Entrée en Force). À la découverte d'Arkhos, chaque joueur SHALL recevoir une carte de chaque couleur, tirée au hasard parmi les 4 de cette couleur, posée devant lui face trace de vie visible. Les cartes Sécurité devant un joueur SHALL être visibles de tous et ne SHALL pas compter dans sa main.

#### Scenario: Distribution
- **WHEN** Arkhos est découverte dans une partie à 3 joueurs
- **THEN** chaque joueur a devant lui une carte Sécurité rouge, une bleue et une jaune, et sa main n'a pas changé

### Requirement: Désactivation d'une carte Sécurité
Quand un joueur marque, après la découverte d'Arkhos, un emplacement excédentaire du plateau d'Arkhos avec une trace d'une couleur, et qu'il a encore devant lui la carte Sécurité de cette couleur, il SHALL pouvoir la désactiver (choix facultatif) : elle compte alors pour 1 cadenas et passe dans sa main. Un marqueur posé sur un emplacement Découverte avant la découverte ne désactive aucune carte.

#### Scenario: Désactivation acceptée
- **WHEN** un joueur marque un emplacement excédentaire d'Arkhos avec une trace jaune et accepte de désactiver sa carte Sécurité jaune
- **THEN** la carte quitte le devant du joueur, entre dans sa main, et il a 1 cadenas de plus

#### Scenario: Désactivation refusée
- **WHEN** le joueur refuse de désactiver sa carte
- **THEN** la carte reste devant lui et son nombre de cadenas ne change pas

#### Scenario: Carte déjà désactivée
- **WHEN** un joueur marque un emplacement excédentaire d'Arkhos avec une trace bleue alors que sa carte Sécurité bleue est déjà en main
- **THEN** aucun choix de désactivation n'est proposé

### Requirement: Carte Sécurité en main
Une carte Sécurité en main SHALL compter dans la limite de la main et se jouer comme une carte normale (couleur de scan, revenu, défausse). Son action gratuite SHALL donner 1 exploration mineure. Jouée en action principale pour 2 crédits, elle SHALL donner 1 exploration majeure. Une carte Sécurité défaussée ou jouée SHALL rester comptée comme désactivée (cadenas acquis).

#### Scenario: Action gratuite
- **WHEN** un joueur défausse une carte Sécurité de sa main pour son action gratuite
- **THEN** il gagne 1 exploration mineure

#### Scenario: Action principale
- **WHEN** un joueur joue une carte Sécurité en action principale et paie 2 crédits
- **THEN** il gagne 1 exploration majeure

#### Scenario: Cadenas conservé
- **WHEN** un joueur a joué sa carte Sécurité rouge désactivée
- **THEN** il garde le cadenas qu'elle lui a donné

### Requirement: Affichage d'Arkhos
L'interface SHALL montrer le plateau du vaisseau (colonnes, niveaux, cadenas requis, gains et marqueurs de chaque case), le paquet Exploration (nombre de cartes) et sa défausse (dernière carte révélée, toutes en infobulle), les cartes Sécurité devant chaque joueur et le nombre de ses cadenas. Les explorations mineure et majeure SHALL avoir leur symbole, sur les cases, les cartes, dans l'historique et le glossaire.

#### Scenario: Niveau inaccessible
- **WHEN** le joueur qui place une trace n'a pas assez de cadenas pour la case suivante d'une colonne
- **THEN** cette case est grisée, avec en infobulle le nombre de cadenas requis

#### Scenario: Historique d'une exploration
- **WHEN** un joueur fait une exploration
- **THEN** l'historique nomme la carte révélée, le type d'exploration et la récompense gagnée

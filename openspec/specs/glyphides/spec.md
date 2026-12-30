# glyphides Specification

## Purpose
Espèce Glyphides de l'extension « Agences spatiales » : jetons Glyphe posés à la découverte et gagnés en jouant, plateau de l'espèce, plateau Traduction où l'on déchiffre les symboles, ressources des symboles Glyphe sur les cartes et décompte final des jetons non posés.

## Requirements

### Requirement: Glyphides tirées seulement avec l'extension
Les Glyphides SHALL faire partie des espèces tirées au sort (deux par partie, selon la règle habituelle) seulement si l'option de l'extension est activée ; leurs 10 cartes Alien SHALL venir de `public/cards/glyphides.csv`. Le nom d'une carte Glyphides SHALL être une suite fixe de symboles Glyphe de longueur variable, coupée par 0 à 2 espaces, toujours dessinée en symboles.

#### Scenario: Partie sans l'extension
- **WHEN** une partie est créée sans l'option de l'extension
- **THEN** les deux espèces sont tirées parmi les 5 du jeu de base

#### Scenario: Nom en glyphes
- **WHEN** une carte Glyphides est affichée ou nommée dans l'historique
- **THEN** son nom apparaît comme sa suite de symboles Glyphe (sur la carte, dans les infobulles, les fenêtres de choix, le glossaire et l'historique), la même à chaque partie, jamais en lettres

#### Scenario: Partie avec l'extension
- **WHEN** une partie est créée avec l'option de l'extension
- **THEN** les deux espèces sont tirées parmi les 6 espèces (5 du jeu de base et les Glyphides)

### Requirement: Jetons Glyphe
Le jeu SHALL compter 35 jetons Glyphe : 7 symboles (lune sur fond gris, ampoule sur fond jaune, triangle sur fond orange, carré sur fond violet, rond sur fond rouge, étoile sur fond bleu, nuage sur fond vert) en 5 exemplaires. Un jeton a la forme d'un écusson ; face cachée, il montre le dos commun dessiné page 3 du livret de l'extension (écusson vert aux reflets clairs). Les jetons d'un joueur sont visibles de tous.

#### Scenario: Pile face cachée
- **WHEN** les Glyphides sont découvertes
- **THEN** les jetons qui ne sont pas posés forment une pile face cachée, mélangée, dont personne ne connaît l'ordre

### Requirement: Mise en jeu à la découverte
À la découverte des Glyphides, le jeu SHALL poser au hasard un jeton face visible sur chacun des 8 secteurs, des 7 planètes autres que la Terre, des piles de technologies qui ont encore leur tuile 2 PV et des 6 emplacements du plateau de l'espèce (un par couleur en bas, un par couleur sur l'emplacement infini) ; le reste forme la pile face cachée.

#### Scenario: Pile de technologie déjà entamée
- **WHEN** les Glyphides sont découvertes alors que la tuile 2 PV d'une pile de technologies a déjà été prise
- **THEN** cette pile ne reçoit pas de jeton Glyphe

### Requirement: Gain des jetons Glyphe
Un joueur SHALL gagner le jeton Glyphe : d'un secteur qu'il couvre ; d'une planète sur laquelle il met une sonde en orbite ou atterrit, sur elle ou sur l'une de ses lunes ; de la pile d'une technologie qu'il recherche ; d'un emplacement du plateau des Glyphides qu'il marque. Un jeton pris quitte son emplacement ; celui d'un secteur, d'une planète ou d'une pile n'est pas remplacé.

#### Scenario: Secteur couvert
- **WHEN** un secteur qui porte un jeton Glyphe est couvert
- **THEN** le joueur qui le couvre gagne le jeton, et le secteur n'en porte plus aux couvertures suivantes

#### Scenario: Atterrissage sur une lune
- **WHEN** un joueur atterrit sur une lune de Jupiter alors que Jupiter porte un jeton Glyphe
- **THEN** il gagne ce jeton

#### Scenario: Recherche de technologie
- **WHEN** un joueur recherche la technologie du dessus d'une pile qui porte un jeton Glyphe
- **THEN** il gagne la tuile 2 PV et le jeton Glyphe

### Requirement: Plateau des Glyphides
Les trois pistes de traces de vie SHALL rapporter, de bas en haut : 7 PV et le jeton Glyphe de l'emplacement ; 3 PV et une carte Alien ; 2 PV et une carte Alien ; puis l'emplacement infini, qui rapporte le jeton Glyphe posé dessus, aussitôt remplacé par le jeton du dessus de la pile face cachée.

#### Scenario: Emplacement infini
- **WHEN** un joueur marque l'emplacement infini de la piste jaune
- **THEN** il gagne le jeton Glyphe qui s'y trouvait et un nouveau jeton de la pile est posé face visible à sa place

#### Scenario: Pile épuisée
- **WHEN** la pile face cachée est vide au moment de remplacer le jeton d'un emplacement infini
- **THEN** l'emplacement reste sans jeton et le marquer ne rapporte plus de jeton

### Requirement: Plateau Traduction
Le plateau Traduction SHALL avoir 7 emplacements, 4 en bas et 3 en haut, chacun avec une ressource. Les ressources du bas SHALL être tirées entre « 1 carte, 1 Média, 1 Donnée, 3 PV » et « 1 Donnée, 1 carte, 3 PV, 1 Média », celles du haut entre « 1 Crédit, 1 Énergie, 1 jeton Signal » et « 1 Énergie, 1 jeton Signal, 1 Crédit ». Un emplacement du haut n'est libre que si les deux emplacements du bas sous lui sont occupés. Chaque symbole n'y figure qu'une fois.

#### Scenario: Emplacement du haut fermé
- **WHEN** un seul des deux emplacements du bas sous un emplacement du haut est occupé
- **THEN** on ne peut pas encore déchiffrer sur cet emplacement du haut

#### Scenario: Symbole déjà déchiffré
- **WHEN** un jeton étoile occupe déjà un emplacement du plateau Traduction
- **THEN** aucun autre jeton étoile ne peut y être posé

### Requirement: Déchiffrer un glyphe
En action gratuite, pendant son tour, un joueur SHALL pouvoir poser l'un de ses jetons Glyphe sur un emplacement libre du plateau Traduction, si son symbole n'y est pas déjà, et gagner aussitôt la ressource de cet emplacement. Le symbole est alors déchiffré pour toute la partie et pour tous les joueurs.

#### Scenario: Déchiffrement
- **WHEN** un joueur pose son jeton nuage sur l'emplacement du bas qui porte 1 Média
- **THEN** il perd ce jeton, gagne 1 Média, et le nuage est déchiffré

### Requirement: Symboles Glyphe sur les cartes
Un symbole Glyphe dans l'effet, le gain de mission ou l'action gratuite d'une carte Glyphides SHALL rapporter la ressource de l'emplacement du plateau Traduction où ce symbole est déchiffré, et rien s'il n'est pas déchiffré ; il ne rapporte jamais de jeton Glyphe. Un choix « A OU B » laisse le joueur choisir l'un des deux groupes.

#### Scenario: Symbole non déchiffré
- **WHEN** un joueur défausse une carte dont l'action gratuite est « 1 Triangle » alors que le triangle n'est pas déchiffré
- **THEN** il ne gagne rien, et la confirmation l'en avertit avant la défausse

#### Scenario: Symbole déchiffré
- **WHEN** un joueur joue une carte qui donne « 2 Carrés et 1 Rond » alors que le carré est déchiffré sur l'emplacement 1 Donnée et le rond ne l'est pas
- **THEN** il gagne 2 Données

### Requirement: Décompte des jetons Glyphe
En fin de partie, les jetons Glyphe qu'un joueur n'a pas posés SHALL être regroupés en séries de symboles différents, aussi grandes que possible ; chaque série rapporte 1, 3, 5, 8, 11, 15 ou 20 PV pour 1 à 7 symboles différents. Les cartes Fin de partie Glyphides SHALL compter : ET.1, 3 PV par jeton du symbole que le joueur possède le plus ; ET.9, 1 PV par jeton de sa plus grande série.

#### Scenario: Deux séries
- **WHEN** un joueur finit avec les jetons lune, lune, étoile, carré
- **THEN** il forme une série de 3 (5 PV) et une série de 1 (1 PV), soit 6 PV

#### Scenario: Détail du décompte
- **WHEN** le décompte final est affiché
- **THEN** les PV des jetons Glyphe apparaissent dans le détail par joueur

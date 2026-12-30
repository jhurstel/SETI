# amibe Specification

## Purpose
Espèce Amibe de l'extension « Agences spatiales » : jetons organite posés à la découverte sur le plateau des organites, gagnés par les cases de piste et les symboles Amibe des cartes, et qui mutent (avancent sur leur cercle) à chaque gain.

## Requirements

### Requirement: Amibe tirée seulement avec l'extension
L'Amibe SHALL faire partie des espèces tirées au sort (deux par partie) seulement si l'option de l'extension est activée. Sans l'option, le tirage et la partie SHALL rester ceux du jeu de base.

#### Scenario: Partie avec l'extension
- **WHEN** une partie est créée avec l'option de l'extension
- **THEN** les deux espèces sont tirées parmi 7 : les 5 du jeu de base, les Glyphides et l'Amibe

#### Scenario: Partie sans l'extension
- **WHEN** une partie est créée sans l'option, avec une graine donnée
- **THEN** l'Amibe n'est jamais tirée et la partie est identique à celle du jeu de base pour cette graine

### Requirement: Jetons organite
Le jeu SHALL compter 5 jetons organite, chacun avec un bonus : 2 PV, 4 PV, 1 Média, 1 Donnée, 1 carte piochée. Ils sont toujours face visible : tous les joueurs voient le bonus et l'emplacement de chacun.

#### Scenario: Organites visibles de tous
- **WHEN** l'Amibe est découverte, en partie en ligne
- **THEN** chaque joueur voit le bonus de chaque organite et son emplacement

### Requirement: Plateau des organites
Le haut du plateau de l'Amibe SHALL compter 9 emplacements : 6 sur un cercle extérieur, 3 sur un cercle intérieur. Ils forment 3 sections (rouge en bas à gauche, jaune en haut, bleue en bas à droite), chacune de 2 emplacements extérieurs consécutifs et de l'emplacement intérieur voisin. Sur le cercle extérieur, les organites avancent dans le sens horaire ; sur le cercle intérieur, dans le sens antihoraire.

#### Scenario: Sections
- **WHEN** le plateau des organites est affiché
- **THEN** chaque emplacement montre la couleur de sa section, et des flèches relient les emplacements consécutifs de chaque cercle dans son sens de mutation

### Requirement: Mise en jeu à la découverte
À la découverte de l'Amibe, le jeu SHALL mélanger les 5 organites et les poser au hasard, face visible, sur les 2 emplacements extérieurs de la section rouge, les 2 emplacements extérieurs de la section jaune et l'emplacement intérieur de la section bleue.

#### Scenario: Placement de départ
- **WHEN** l'Amibe est découverte
- **THEN** les 4 emplacements extérieurs rouges et jaunes et l'emplacement intérieur bleu portent chacun un organite, et les 4 autres emplacements sont vides

#### Scenario: Placement reproductible
- **WHEN** l'Amibe est découverte dans deux parties de même graine, après les mêmes choix
- **THEN** les organites sont posés aux mêmes emplacements

### Requirement: Pistes de l'Amibe
Les trois pistes de traces de vie SHALL compter 4 cases chacune, sans emplacement infini. De la première case marquée à la dernière, elles rapportent : 1 PV, 1 carte Alien Amibe et le symbole Amibe de leur couleur ; 1 carte Alien Amibe et le symbole ; 1 PV et le symbole ; le symbole seul.

#### Scenario: Piste pleine
- **WHEN** les 4 cases d'une piste de l'Amibe sont marquées
- **THEN** aucune autre trace de cette couleur ne peut être posée sur cette piste

#### Scenario: Pioche de l'Amibe vide
- **WHEN** une case rapporte une carte Alien Amibe alors que la pioche de l'Amibe est vide
- **THEN** le joueur ne reçoit pas de carte et gagne le reste des gains de la case

### Requirement: Symbole Amibe d'une case de piste
Le symbole Amibe d'une case SHALL rapporter au joueur qui marque la case les bonus de tous les organites présents dans la section de la couleur de la piste, puis faire muter ces organites.

#### Scenario: Section avec deux organites
- **WHEN** un joueur marque une case de la piste rouge alors que la section rouge porte les organites 2 PV et 1 Média
- **THEN** il gagne 2 PV et 1 Média, puis ces deux organites mutent

#### Scenario: Section vide
- **WHEN** un joueur marque une case dont la section de couleur ne porte aucun organite
- **THEN** le symbole ne rapporte rien et aucun organite ne mute

### Requirement: Symbole Amibe d'une carte
Un symbole Amibe rouge, jaune ou bleu sur une carte SHALL rapporter le bonus d'un seul organite de la section de sa couleur, au choix du joueur, puis faire muter cet organite. Le symbole SHALL être lu dans les données des cartes et dessiné sur les faces des cartes.

#### Scenario: Choix entre plusieurs organites
- **WHEN** un joueur gagne un symbole Amibe jaune alors que la section jaune porte deux organites
- **THEN** il choisit l'un des deux, gagne son bonus, et seul cet organite mute

#### Scenario: Un seul organite
- **WHEN** la section du symbole ne porte qu'un organite
- **THEN** le joueur gagne son bonus sans choix à faire, et cet organite mute

#### Scenario: Aucun organite
- **WHEN** la section du symbole ne porte aucun organite
- **THEN** le symbole ne rapporte rien, et le joueur en est prévenu avant de jouer la carte

### Requirement: Mutation des organites
Chaque fois que des bonus d'organites sont gagnés, les organites concernés SHALL avancer ensemble d'un emplacement dans le sens de leur cercle. Un organite saute les emplacements occupés par un organite qui ne bouge pas ; un organite qui bouge libère sa place pour les autres. Un organite reste sur son cercle, mais peut changer de section.

#### Scenario: Emplacement suivant libre
- **WHEN** un organite d'un emplacement extérieur mute et l'emplacement suivant dans le sens horaire est vide
- **THEN** il s'y place

#### Scenario: Emplacement suivant occupé par un organite immobile
- **WHEN** un organite mute et l'emplacement suivant porte un organite qui ne mute pas
- **THEN** il saute cet emplacement et se place sur le premier emplacement libre après lui, dans le même sens

#### Scenario: Deux organites voisins mutent ensemble
- **WHEN** deux organites sur des emplacements extérieurs consécutifs mutent ensemble
- **THEN** chacun avance d'un emplacement : le premier prend la place libérée par le second

#### Scenario: Changement de section
- **WHEN** l'organite du second emplacement extérieur de la section jaune mute vers un emplacement libre
- **THEN** il passe dans la section bleue et compte désormais pour les symboles bleus

### Requirement: Historique des organites
L'historique SHALL indiquer pour chaque gain d'organites les bonus gagnés et les déplacements des organites.

#### Scenario: Gain par une case de piste
- **WHEN** un joueur gagne les organites d'une section en marquant une case
- **THEN** l'historique montre les bonus gagnés, dessinés en symboles, et indique que les organites ont muté

### Requirement: Cartes Alien de l'Amibe
L'Amibe SHALL avoir 10 cartes Alien (ET.66 à ET.75) dont les effets sont appliqués par le moteur : décompte par trace d'une couleur marquée pour l'espèce, PV par case vide des pistes à la réclamation d'une mission, missions déclenchées par une trace marquée pour l'espèce, retrait d'un de ses marqueurs des pistes de l'Amibe contre les organites de la section de sa couleur.

#### Scenario: Retrait d'un marqueur
- **WHEN** un joueur joue « Essais en Conditions Extrêmes » avec un marqueur bleu sur une case des pistes de l'Amibe
- **THEN** il choisit ce marqueur, la case redevient libre, la trace ne compte plus pour lui, et il gagne les organites de la section bleue, qui mutent

#### Scenario: PV par case vide
- **WHEN** un joueur qui a une trace de chaque couleur pour l'Amibe réclame « Théorie Révolutionnaire » alors que 9 cases des pistes sont vides
- **THEN** il gagne 9 PV

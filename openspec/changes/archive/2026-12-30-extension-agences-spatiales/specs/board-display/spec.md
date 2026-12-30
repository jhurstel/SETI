## ADDED Requirements

### Requirement: Agence sur le plateau du joueur
Avec l'extension, le plateau de chaque joueur SHALL montrer la face de son agence (nom, ressources de départ, revenus, capacité, action gratuite et si elle est déjà utilisée cette manche), ses emplacements Récompense marqués, les tuiles Xenolab avec leur face, et la carte préparée par Futurespan ; le jeton Futurespan SHALL apparaître sur la piste de score. L'action gratuite de l'agence se déclenche d'un clic sur la face, grisée avec sa raison quand elle est impossible.

#### Scenario: Action gratuite utilisée
- **WHEN** le joueur a utilisé l'action gratuite de son agence pendant cette manche
- **THEN** elle est marquée comme utilisée et grisée jusqu'à ses prochains revenus

#### Scenario: Tuile Xenolab inactive
- **WHEN** la tuile de scan de Xenolab est sur sa face inactive
- **THEN** elle montre la couleur de trace de vie qui la réactivera

### Requirement: Fenêtre de choix de la mise en place
Avec l'extension, chaque joueur humain SHALL choisir dans une fenêtre 1 agence parmi 2 et 2 cartes Démarrage rapide parmi 3, en voyant ses 4 cartes du paquet principal et, à 2 joueurs, les marqueurs neutres posés ; la validation n'est possible qu'avec un choix complet.

#### Scenario: Choix complet
- **WHEN** le joueur a sélectionné une agence et deux cartes Démarrage rapide
- **THEN** le bouton de validation devient actif

### Requirement: Marqueurs neutres
Les signaux, orbiteurs et traces neutres SHALL être dessinés dans une couleur neutre distincte de celles des joueurs, avec une infobulle qui les dit neutres.

#### Scenario: Signal neutre
- **WHEN** un secteur contient un signal neutre
- **THEN** il apparaît en couleur neutre et son infobulle indique « neutre »

### Requirement: Jetons de l'extension sur les plateaux
Avec l'extension, le plateau de chaque joueur SHALL montrer ses jetons Signal et ses jetons Glyphe (par symbole) ; les jetons Glyphe posés SHALL apparaître sur leur secteur, leur planète, leur pile de technologies et leurs emplacements du plateau des Glyphides, avec une infobulle qui dit comment les gagner.

#### Scenario: Jeton sur une planète
- **WHEN** les Glyphides sont découvertes et que Mars porte un jeton Glyphe
- **THEN** le jeton est dessiné sur Mars et son infobulle indique qu'une orbite ou un atterrissage le rapporte

#### Scenario: Partie sans l'extension
- **WHEN** l'option de l'extension est désactivée
- **THEN** aucun jeton Signal ni Glyphe n'apparaît

### Requirement: Plateau Traduction
Quand les Glyphides sont découvertes, leur plateau SHALL montrer au-dessus des pistes le plateau Traduction : ses 7 emplacements, la ressource de chacun, le jeton qui l'occupe et les emplacements du haut encore fermés. Pendant son tour, le joueur SHALL pouvoir y déchiffrer un jeton (choix du jeton puis de l'emplacement, seuls les emplacements permis réagissent).

#### Scenario: Déchiffrer depuis le plateau
- **WHEN** c'est le tour du joueur et qu'il a un jeton Glyphe dont le symbole n'est pas déchiffré
- **THEN** il choisit le jeton, les emplacements libres permis sont mis en avant, et un clic sur l'un d'eux le déchiffre

#### Scenario: Ressource d'un symbole sur une carte
- **WHEN** le joueur survole un symbole Glyphe sur une carte
- **THEN** l'infobulle indique la ressource qu'il rapporte, ou qu'il n'est pas encore déchiffré

## ADDED Requirements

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

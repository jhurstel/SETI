## ADDED Requirements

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

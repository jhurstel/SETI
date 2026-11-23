## ADDED Requirements

### Requirement: Robots et contenu de l'extension
Avec l'extension, un robot SHALL utiliser les jetons Signal pendant ses actions Scanner et déchiffrer ses jetons Glyphe par les mêmes opérations que le joueur humain, et tenir compte des jetons Glyphe et Signal dans son évaluation. Le réglage des robots SHALL être mesuré avec et sans l'extension.

#### Scenario: Jeton Signal utile
- **WHEN** un robot qui a un jeton Signal fait l'action Scanner et qu'un signal de plus lui ferait couvrir un secteur
- **THEN** il peut défausser son jeton pour ce signal, par la même opération que le joueur humain

#### Scenario: Déchiffrement
- **WHEN** un robot détient un jeton Glyphe dont le symbole n'est pas déchiffré et qu'un emplacement compatible est libre
- **THEN** il peut le déchiffrer en action gratuite pendant son tour

#### Scenario: Parties sans l'extension
- **WHEN** des robots jouent une partie sans l'extension
- **THEN** leurs décisions sont les mêmes qu'avant ce changement pour la même graine

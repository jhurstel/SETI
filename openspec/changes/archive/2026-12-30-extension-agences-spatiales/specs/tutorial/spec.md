## ADDED Requirements

### Requirement: Chapitre des Glyphides
Le tutoriel SHALL proposer un chapitre des Glyphides, sur le modèle des chapitres d'espèce : position reproductible avec l'extension activée, deux emplacements de découverte occupés, découverte par la troisième trace posée par le joueur, puis gain d'un jeton Glyphe et déchiffrement sur le plateau Traduction. Il SHALL être verrouillé tant que les Glyphides n'ont pas été découvertes dans une vraie partie, et leurs règles SHALL rester masquées dans la documentation jusque-là.

#### Scenario: Mécanique principale pratiquée
- **WHEN** le joueur suit les étapes du chapitre des Glyphides
- **THEN** il gagne un jeton Glyphe et le déchiffre sur le plateau Traduction avant la fin du chapitre

#### Scenario: Chapitre verrouillé
- **WHEN** le joueur n'a jamais découvert les Glyphides dans une vraie partie
- **THEN** le chapitre est verrouillé dans le menu et la section des Glyphides de la documentation est masquée

#### Scenario: Déblocage
- **WHEN** les Glyphides sont découvertes dans une vraie partie avec l'extension
- **THEN** leur chapitre est débloqué et leur section de la documentation devient lisible

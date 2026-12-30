## ADDED Requirements

### Requirement: Chapitre d'Arkhos
Le tutoriel SHALL proposer un chapitre d'Arkhos, sur le modèle des chapitres d'espèce : position reproductible avec l'extension activée, deux emplacements de découverte occupés, découverte par la troisième trace posée par le joueur (avec ses explorations mineures et la distribution des cartes Sécurité), puis une trace sur un emplacement excédentaire qui désactive une carte Sécurité, puis l'action gratuite de cette carte (une exploration mineure). Les cases de niveau 1 ouvertes par ce cadenas SHALL être présentées dans le texte, sans pose demandée. Il SHALL être verrouillé tant qu'Arkhos n'a pas été découverte dans une vraie partie, et ses règles SHALL rester masquées dans la documentation jusque-là.

#### Scenario: Mécanique principale pratiquée
- **WHEN** le joueur suit les étapes du chapitre d'Arkhos
- **THEN** il fait au moins une exploration, désactive une carte Sécurité et apprend que les cases de niveau 1 lui sont ouvertes avant la fin du chapitre

#### Scenario: Chapitre verrouillé
- **WHEN** le joueur n'a jamais découvert Arkhos dans une vraie partie
- **THEN** le chapitre est verrouillé dans le menu et la section d'Arkhos de la documentation est masquée

#### Scenario: Déblocage
- **WHEN** Arkhos est découverte dans une vraie partie avec l'extension
- **THEN** son chapitre est débloqué et sa section de la documentation devient lisible

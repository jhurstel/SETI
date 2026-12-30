## ADDED Requirements

### Requirement: Chapitre de l'Amibe
Le tutoriel SHALL proposer un chapitre de l'Amibe, sur le modèle des chapitres d'espèce : position reproductible avec l'extension activée, deux emplacements de découverte occupés, découverte par la troisième trace posée par le joueur, puis une trace sur une case de l'Amibe qui rapporte les organites d'une section et les fait muter. Il SHALL être verrouillé tant que l'Amibe n'a pas été découverte dans une vraie partie, et ses règles SHALL rester masquées dans la documentation jusque-là.

#### Scenario: Mécanique principale pratiquée
- **WHEN** le joueur suit les étapes du chapitre de l'Amibe
- **THEN** il gagne les bonus des organites d'une section en marquant une case de piste, et voit ces organites muter avant la fin du chapitre

#### Scenario: Chapitre verrouillé
- **WHEN** le joueur n'a jamais découvert l'Amibe dans une vraie partie
- **THEN** le chapitre est verrouillé dans le menu et la section de l'Amibe de la documentation est masquée

#### Scenario: Déblocage
- **WHEN** l'Amibe est découverte dans une vraie partie avec l'extension
- **THEN** son chapitre est débloqué et sa section de la documentation devient lisible

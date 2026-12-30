## ADDED Requirements

### Requirement: Robots et organites de l'Amibe
Les robots SHALL jouer l'Amibe par les mêmes opérations que le joueur humain : ils choisissent l'organite d'un symbole Amibe de carte, et la valeur qu'ils donnent à une case de piste de l'Amibe tient compte des organites présents dans sa section au moment du choix.

#### Scenario: Choix de l'organite par un robot
- **WHEN** un robot gagne un symbole Amibe dont la section porte plusieurs organites
- **THEN** il choisit l'un d'eux par la même opération que le joueur humain, et la partie se poursuit sans blocage

#### Scenario: Partie complète avec l'Amibe
- **WHEN** des robots de chaque niveau jouent une partie complète de l'extension où l'Amibe est en jeu
- **THEN** la partie arrive au décompte final sans erreur ni blocage

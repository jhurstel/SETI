## ADDED Requirements

### Requirement: Robots et Arkhos
Les robots SHALL jouer Arkhos par les mêmes opérations que le joueur humain : ils placent leurs traces sur le plateau du vaisseau selon leurs cadenas (sinon sur un emplacement excédentaire), décident de désactiver ou non une carte Sécurité, et utilisent leurs cartes Sécurité en main (action gratuite pour une exploration mineure, action principale pour une exploration majeure) d'après leur évaluation. La valeur qu'ils donnent à une exploration SHALL rester celle d'une récompense inconnue (le paquet est caché), sans lire les cartes du paquet.

#### Scenario: Désactivation par un robot
- **WHEN** un robot marque un emplacement excédentaire d'Arkhos et qu'il a encore la carte Sécurité de cette couleur devant lui
- **THEN** il répond au choix de désactivation par la même opération que le joueur humain, et la partie se poursuit sans blocage

#### Scenario: Pas de triche sur le paquet
- **WHEN** un robot évalue une exploration
- **THEN** son choix ne dépend pas de l'ordre des cartes du paquet Exploration

#### Scenario: Partie complète avec Arkhos
- **WHEN** des robots de chaque niveau jouent une partie complète de l'extension où Arkhos est en jeu
- **THEN** la partie arrive au décompte final sans erreur ni blocage

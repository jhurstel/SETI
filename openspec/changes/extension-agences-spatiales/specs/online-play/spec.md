## ADDED Requirements

### Requirement: Option de l'extension dans une salle
La création d'une salle SHALL permettre de choisir l'option de l'extension « Agences spatiales » ; la liste des salles et le salon SHALL indiquer si elle est activée, et la partie de la salle SHALL être créée avec cette option. Ce changement du protocole SHALL augmenter la version mineure du jeu.

#### Scenario: Salle avec l'extension
- **WHEN** un joueur crée une salle avec l'option de l'extension
- **THEN** les joueurs qui la rejoignent voient l'option dans la liste et le salon, et la partie lancée utilise le contenu de l'extension

#### Scenario: Choix des agences en ligne
- **WHEN** les joueurs d'une salle avec l'extension choisissent leur agence et leurs cartes Démarrage rapide
- **THEN** chacun choisit sur son propre écran en même temps que les autres, le serveur ne transmet à personne les cartes proposées ni les choix des autres avant que tous aient choisi, et les robots choisissent pendant ce temps

#### Scenario: Client d'une version mineure antérieure
- **WHEN** un client d'une version mineure antérieure se connecte au serveur
- **THEN** il est refusé avec le message habituel de version incompatible

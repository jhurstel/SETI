## ADDED Requirements

### Requirement: Option de l'extension Agences spatiales
Une partie SHALL être créée avec ou sans l'option de l'extension « Agences spatiales », désactivée par défaut et gardée dans la partie et ses sauvegardes. Sans l'option, le jeu SHALL être celui du jeu de base, mêmes tirages compris ; avec l'option, il SHALL imposer tout le contenu disponible de l'extension : partie en 4 manches avec agences et cartes Démarrage rapide, ajustement neutre à 2 joueurs, jetons Signal, espèces et cartes de l'extension.

#### Scenario: Option désactivée
- **WHEN** une partie est créée sans préciser l'option
- **THEN** elle se joue en 5 manches avec la carte Revenus de départ, sans agence, ni jeton Signal, ni espèce, ni carte de l'extension

#### Scenario: Option activée
- **WHEN** une partie est créée avec l'option
- **THEN** elle se joue en 4 manches avec agences et cartes Démarrage rapide, sans possibilité de garder les 5 manches

#### Scenario: Ancienne sauvegarde
- **WHEN** le joueur charge une sauvegarde antérieure à l'extension
- **THEN** la partie reprend sans l'option, sans jeton Signal ni jeton Glyphe

#### Scenario: Même graine
- **WHEN** deux parties sont créées avec la même graine, l'une avec l'option et l'autre sans
- **THEN** chacune est reproductible avec sa propre option, mais elles peuvent différer

### Requirement: Jeton Signal
Avec l'extension, un joueur SHALL pouvoir détenir des jetons Signal, sans limite, gagnés par les effets qui en donnent (carte, emplacement du plateau Traduction) ; ils sont visibles de tous et ne rapportent rien en fin de partie.

#### Scenario: Gain d'un jeton Signal
- **WHEN** un joueur joue une carte qui donne « 1 Jeton Signal »
- **THEN** son nombre de jetons Signal augmente de 1

### Requirement: Jetons Signal pendant l'action Scanner
Pendant une action Scanner, et seulement pendant elle, un joueur SHALL pouvoir défausser jusqu'à 2 jetons Signal ; chacun lui fait défausser une carte de plus de la rangée de son choix et marquer un signal dans le secteur de la couleur de cette carte. La rangée n'est réapprovisionnée qu'à la fin de l'action.

#### Scenario: Deux jetons utilisés
- **WHEN** un joueur qui a 3 jetons Signal fait l'action Scanner
- **THEN** après le signal de la carte de la rangée prévu par l'action, il peut défausser 1 puis 1 autre jeton pour marquer 2 signaux de plus, et pas un troisième

#### Scenario: Effet qui n'est pas une action Scanner
- **WHEN** une carte fait marquer des signaux sans être une action Scanner
- **THEN** aucun jeton Signal ne peut être utilisé

#### Scenario: Renoncer aux jetons
- **WHEN** un joueur qui a des jetons Signal fait l'action Scanner et choisit de ne pas les utiliser
- **THEN** l'action se termine normalement et il garde ses jetons

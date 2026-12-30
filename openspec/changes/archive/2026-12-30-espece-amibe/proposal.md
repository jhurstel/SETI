## Why

L'extension « Agences spatiales » compte trois espèces ; les Glyphides sont jouables, l'Amibe est la suivante. Ses règles sont connues (décrites par l'utilisateur), ses cartes viendront plus tard : on peut dès maintenant faire jouer son plateau, ses jetons organite et leur mutation, et préparer le symbole de carte qui les utilise.

## What Changes

- Nouvelle espèce **Amibe**, tirée au sort seulement avec l'option de l'extension (parmi 7 espèces au lieu de 6).
- **Jetons organite** (5 : 2 PV, 4 PV, 1 Média, 1 Donnée, 1 carte de la pioche), mélangés et posés face visible à la découverte sur 5 des 9 emplacements du **plateau des organites** (haut du plateau de l'espèce) : les 2 emplacements extérieurs des sections rouge et jaune, l'emplacement intérieur de la section bleue.
- Plateau des organites : 6 emplacements sur un cercle extérieur et 3 sur un cercle intérieur, en 3 sections de couleur (rouge en bas à gauche, jaune en haut, bleue en bas à droite : 2 emplacements extérieurs consécutifs et l'emplacement intérieur voisin) ; flèches dans le sens horaire sur le cercle extérieur, antihoraire sur l'intérieur.
- **Pistes** de l'Amibe : 3 colonnes de 4 cases, sans emplacement infini ; de la première case marquée à la dernière : 1 PV, 1 carte Alien Amibe et le symbole Amibe ; 1 carte Alien Amibe et le symbole ; 1 PV et le symbole ; le symbole seul. Le **symbole Amibe d'une case** rapporte les bonus de **tous** les organites de la section de sa couleur.
- **Symbole Amibe d'une carte** (rouge, jaune ou bleu) : le bonus d'**un** organite, au choix, de la section de sa couleur. Lu dans le CSV et dessiné sur les cartes, prêt pour les cartes à venir.
- **Mutation** : chaque fois qu'un joueur gagne des bonus d'organites, les organites concernés avancent ensemble d'un emplacement dans le sens de leur cercle, en sautant les emplacements occupés par un organite qui ne bouge pas (un organite qui bouge libère sa place). Un organite peut ainsi changer de section.
- Robots : ils jouent l'Amibe par les mêmes opérations (choix de l'organite, valeur des cases selon les organites présents).
- Interface : plateau des organites dans le plateau de l'espèce (cercles, sections, flèches, jetons en grand avec leur infobulle), gains des cases de piste, symbole de carte, fenêtre de choix, historique, glossaire.
- Tutoriel : chapitre de l'Amibe (découverte, puis une trace sur une case qui rapporte les organites d'une section et les fait muter). Documentation : section de l'espèce (règles **R1**…, symboles).

Hors du périmètre : les **cartes Alien de l'Amibe** (CSV fourni plus tard, avec ses numéros `ET.n` et leur vérification) ; en attendant, la pioche de l'Amibe est vide et une case qui rapporte une carte Alien Amibe n'en donne pas. L'espèce Arkhos. Le réglage des poids des robots propre à l'extension.

Compatibilité : nouvel état facultatif de l'espèce (pas de champ obligatoire du joueur) : pas de migration des sauvegardes. Le tirage des espèces **avec** l'extension change (7 espèces) : une partie de l'extension commencée avant ne change pas, mais une même graine ne redonne plus la même partie de l'extension. Sans l'option, rien ne change (empreinte du banc des robots inchangée). Protocole en ligne : version mineure suivante, comme toute évolution de l'état.

## Capabilities

### New Capabilities
- `amibe`: espèce Amibe de l'extension : tirage, jetons organite et leur mise en jeu, plateau des organites, pistes, symbole Amibe des cases et des cartes, mutation.

### Modified Capabilities
- `tutorial`: ajout du chapitre de l'Amibe (verrouillé tant que l'espèce n'est pas découverte en partie).
- `robots`: les robots jouent l'Amibe (choix de l'organite, prise en compte des organites dans la valeur des cases).

## Impact

- Modèle : `AlienBoardType`, état de l'espèce (organites et leurs emplacements), `Bonus` (symbole Amibe d'une case, d'une carte) ; module pur des règles des organites (`src/core/`).
- Moteur : création de l'espèce (`GameFactory`, `EXPANSION_SPECIES`), mise en jeu à la découverte (`SpeciesSystem`), gains des cases et des cartes, mutation, interaction de choix d'un organite (registre, `InteractionChoices`, `GameSession`, `AIController`), lecture du CSV (`CardSystem.parseRewards`, `DataLoader`).
- Robots : `AIController`, `AIEvaluator`, partie complète de l'extension.
- Interface : `AlienBoardUI` (plateau des organites), `BonusIcons`, `cardFaceModel`, `GameModals`, `HistoryBoardUI`, `SymbolGlossary`.
- Tutoriel (`speciesChapters.ts`, `tutoriel.md`), documentation (`documentation.md`), tests (`test/Amibe.test.ts`, composants, parties de robots), skill `ajouter-espece` si un nouveau retour apparaît.

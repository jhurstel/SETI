# Proposal

## Why

L'utilisateur possède l'extension « Agences spatiales » de SETI et veut l'ajouter au jeu en trois temps : nouvelles cartes et jeton Signal, trois nouvelles espèces, puis agences et cartes Démarrage rapide. Ce changement couvre ce qui est prêt : le cadre de l'extension (une option de partie), le jeton Signal et la première nouvelle espèce, les Glyphides, dont l'utilisateur a décrit les règles et fourni les cartes (`public/cards/glyphides.csv`).

## What Changes

- **Option de partie « Extension Agences spatiales »**, désactivée par défaut, proposée dans Nouvelle partie et à la création d'une salle en ligne. Désactivée, la partie est exactement celle du jeu de base. Activée, elle ajoute le contenu de l'extension disponible : jeton Signal, Glyphides (tirées au sort parmi les espèces avec les 5 du jeu de base), puis plus tard les 42 cartes du paquet (`main_ext1.csv`, encore vide), Arkhos, Amibe, agences et cartes Démarrage rapide (changements suivants).
- **Jeton Signal** : nouvelle ressource du joueur, gagnée par certains effets (carte Glyphides ET.5, emplacement du plateau Traduction). Pendant une action Scanner, défausser un jeton permet de défausser une carte de plus de la rangée et de marquer un signal dans le secteur de sa couleur ; au plus 2 jetons par action Scanner (la rangée n'est réapprovisionnée qu'à la fin de l'action). Un effet qui marque des signaux sans être une action Scanner ne permet pas d'utiliser de jeton.
- **Espèce Glyphides** :
  - plateau à 3 pistes (bas : 7 PV et le jeton Glyphe posé ; puis 3 PV et une carte Alien ; puis 2 PV et une carte Alien ; emplacement infini : le jeton Glyphe posé, aussitôt remplacé par un jeton de la pile face cachée) ;
  - 35 jetons Glyphe (7 symboles × 5), posés face visible à la découverte sur les 8 secteurs, les 7 planètes (hors Terre), les piles de technologies qui ont encore leur tuile 2 PV et les 6 emplacements du plateau ; le reste forme une pile face cachée ;
  - gain d'un jeton : couvrir un secteur qui en porte un (le joueur qui le couvre), première orbite ou premier atterrissage sur une planète qui en porte un (lunes comprises), recherche d'une technologie dont la pile en porte un, emplacement du plateau qui en porte un ;
  - plateau Traduction : 7 emplacements (4 en bas, 3 en haut), chacun avec une ressource tirée au sort entre deux dispositions ; un emplacement du haut s'ouvre quand les deux emplacements du bas qui le portent sont occupés ; un seul jeton de chaque symbole. **Déchiffrer** (action gratuite) : poser un de ses jetons sur un emplacement libre et gagner sa ressource ;
  - symboles Glyphe sur les cartes : ils rapportent la ressource de l'emplacement où le symbole est déchiffré, rien sinon ;
  - fin de partie : les jetons non posés rapportent par séries de symboles différents 1/3/5/8/11/15/20 PV (1 à 7 symboles) ; cartes Fin de partie ET.1 et ET.9.
- **Chapitre de tutoriel Glyphides**, avec déblocage et masquage dans la documentation comme les autres espèces.
- **Skill `ajouter-espece`** qui décrit l'ajout d'une espèce sur ce modèle (modèle, jetons et symboles, plateau, codage des cartes, robots, tutoriel, documentation, sauvegardes), pour Arkhos et Amibe ensuite.
- Sauvegardes : nouveaux champs (option de partie, jetons Signal et Glyphe, plateau Traduction) → `SAVE_VERSION` + migration (anciennes parties : extension désactivée, aucun jeton).
- Protocole en ligne : la création de salle porte l'option → version mineure.

## Hors périmètre

- Les 42 cartes du paquet principal : `public/cards/main_ext1.csv` ne contient aujourd'hui que la carte 1 du jeu de base, recopiée. Elles s'ajouteront quand le fichier sera rempli (skill `modifier-carte`, l'option les mélangera alors au paquet).
- Arkhos et Amibe (règles à venir), agences, cartes Démarrage rapide, partie en 4 manches et marqueurs neutres à 1-2 joueurs : changements suivants.
- Mode solo officiel de l'extension (automate) : le jeu se joue contre des robots.
- Noms des cartes Glyphides : absents du CSV, noms provisoires (« Glyphides 1 »…) que l'utilisateur remplacera.

## Capabilities

### New Capabilities
- `glyphides`: espèce Glyphides de l'extension : jetons Glyphe (mise en jeu, gain), plateau de l'espèce, plateau Traduction et déchiffrement, symboles Glyphe des cartes, décompte final.

### Modified Capabilities
- `game-rules`: option de partie de l'extension (contenu ajouté seulement si elle est activée) ; jeton Signal (gain, usage pendant l'action Scanner) ; espèces tirées parmi celles de l'extension.
- `online-play`: option de l'extension choisie à la création d'une salle, version mineure du protocole.
- `robots`: les robots utilisent les jetons Signal et déchiffrent les glyphes par les mêmes opérations que le joueur.
- `board-display`: affichage des jetons Signal du joueur, des jetons Glyphe sur les secteurs, planètes et technologies, du plateau Glyphides et du plateau Traduction.
- `tutorial`: chapitre d'espèce des Glyphides (déblocage, masquage dans la documentation).

## Impact

- `core/model` (option de partie, ressource `signalTokens`, jetons Glyphe, plateau Traduction, `AlienBoardType.GLYPHIDES`), `core/DataLoader` (symboles Glyphe dans `Gain`, `Action gratuite`), `core/GamePersistence` (migration).
- `systems` : `ScanSystem` (jetons Signal), `SpeciesSystem` (mise en jeu, gains, déchiffrement), `ResourceSystem` (bonus Glyphe et jeton Signal), `ProbeSystem`, `TechnologySystem` (gains de jetons), `engine/GameFactory` et `Board` (option, espèce), `ScoreManager` (décompte).
- `session` : option dans `GameSetup.newGame`, commande « déchiffrer », protocole (`GameRoom`, `protocol.ts`, serveur).
- `ai` : choix des jetons Signal et du déchiffrement.
- `ui` : option dans Nouvelle partie et salle en ligne, plateau Glyphides et Traduction, jetons sur le plateau, glossaire.
- `tutorial` : chapitre Glyphides ; `public/docs/documentation.md` et `tutoriel.md` ; `.claude/skills/ajouter-espece/`.

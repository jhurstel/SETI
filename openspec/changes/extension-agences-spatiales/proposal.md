# Proposal

## Why

L'utilisateur possède l'extension « Agences spatiales » de SETI et veut l'ajouter au jeu. Ce changement couvre tout ce dont les données sont prêtes : le cadre de l'extension (une option de partie), la partie en 4 manches avec agences et cartes Démarrage rapide, l'ajustement neutre à 2 joueurs, le jeton Signal et la première nouvelle espèce, les Glyphides. Les données viennent de `public/cards/glyphides.csv`, `public/cards/early_start_ext1.csv`, `public/agencies/agencies_ext1.csv`, du livret de l'extension et des règles décrites par l'utilisateur.

## What Changes

- **Option de partie « Extension Agences spatiales »**, désactivée par défaut, proposée dans Nouvelle partie et à la création d'une salle en ligne. Désactivée, la partie est exactement celle du jeu de base, mêmes tirages compris. Activée, elle impose tout le contenu disponible de l'extension : partie en 4 manches avec agences et cartes Démarrage rapide, jetons Signal, Glyphides parmi les espèces tirées, ajustement neutre à 2 joueurs, puis plus tard les 42 cartes du paquet, Arkhos et Amibe.
- **Partie en 4 manches** : on joue les manches 2 à 5 ; piles de fin de manche pour les manches 2, 3 et 4 ; couverture médiatique de départ 0 ; pas de revenus en début de partie, revenus au début des manches 3, 4 et 5.
- **Mise en place avec les agences** : chaque joueur reçoit 2 agences, 3 cartes Démarrage rapide et 4 cartes du paquet, garde 1 agence et 2 cartes Démarrage rapide (choix secrets) ; tous résolvent ensuite leurs cartes Démarrage rapide (moitié haute : orbiteur, signaux ou trace sans récompense ; moitié basse : ressources, PV, revenu), puis les ressources de départ de leur agence, puis leurs réservations de revenus (chacune donne aussitôt la ressource de la carte réservée).
- **11 agences** (`agencies_ext1.csv`) : ressources de départ, nombre de réservations, revenus propres, capacité passive et action gratuite une fois par manche (réarmée aux revenus). Particularités : tuiles Xenolab (coût réduit d'une action principale, tuile retournée puis réactivée par une trace de vie de sa couleur), jeton Futurespan (carte préparée jouée gratuitement quand le score atteint le jeton), emplacements Récompense de Helion Assembly et Cosmos Strategy Group (libérés par leur action gratuite), agence Mission Relay (marqueur de départ sur la tuile objectif Missions).
- **21 cartes Démarrage rapide** (`early_start_ext1.csv`) avec leurs deux moitiés.
- **Ajustement à 2 joueurs** : avant les choix, 4 cartes Démarrage rapide sont révélées ; orbiteurs, signaux et traces de leur moitié haute sont posés en couleur neutre, la moitié basse est ignorée. Signaux neutres : comptés comme un autre joueur pour la majorité d'un secteur, au plus 2 par secteur, ils ne couvrent jamais ; si le neutre est 2e, un marqueur neutre reste en 1re position.
- **Jeton Signal** : ressource gagnée par des effets (carte, agence, plateau Traduction) ; pendant l'action Scanner, au plus 2 jetons défaussés, chacun pour une carte de plus de la rangée et un signal dans le secteur de sa couleur.
- **Espèce Glyphides** : 35 jetons Glyphe (7 symboles × 5) posés à la découverte (secteurs, planètes hors Terre, piles de technologies avec leur tuile 2 PV, 6 emplacements du plateau), gagnés en couvrant, en orbitant ou atterrissant (lunes comprises), en recherchant, en marquant le plateau ; plateau Traduction (7 emplacements, déchiffrement en action gratuite) ; symboles des cartes qui rapportent la ressource déchiffrée ; décompte des séries 1/3/5/8/11/15/20 PV. Le dos des jetons reprend celui de la page 3 du livret (redessiné en SVG : l'image du livret fait une douzaine de pixels).
- **Chapitre de tutoriel Glyphides**, avec déblocage et masquage dans la documentation.
- **Skills** `ajouter-espece` (modèle, jetons et symboles, plateau, codage des cartes, robots, tutoriel, documentation) et `ajouter-agence` (codage CSV, capacité passive, action gratuite, robots, face de l'agence, documentation, tests), la seconde utilisée pour ajouter chacune des 11 agences.
- **Sauvegardes** : `SAVE_VERSION` 6 et migration (anciennes parties : sans extension). **Protocole en ligne** : création de salle avec l'option, choix des agences en ligne → version mineure.

## Hors périmètre

- Les 42 cartes du paquet principal : `public/cards/main_ext1.csv` ne contient que la carte 1 du jeu de base, recopiée. Elles s'ajouteront quand le fichier sera rempli.
- Arkhos et Amibe (règles à venir, avec la skill `ajouter-espece`).
- Mode solo officiel de l'extension (automate, objectifs à long terme) : le jeu se joue contre des robots.
- Parties en 5 manches avec les agences, et cartes Démarrage rapide sans agences (déconseillées par la FAQ de l'extension) ; recommandation de première partie (agences 1 à 4).
- Chapitres du tutoriel sur les agences : les chapitres existants restent sans l'extension ; seul le chapitre Glyphides l'active.
- Noms des cartes Glyphides : provisoires (« Glyphides 1 »…), à remplacer par l'utilisateur.

## Capabilities

### New Capabilities
- `space-agencies`: mise en place et déroulement d'une partie avec l'extension : 4 manches, choix et effets des agences (ressources, réservations, revenus, capacités, action gratuite par manche, tuiles et jetons propres), cartes Démarrage rapide, ajustement neutre à 2 joueurs.
- `glyphides`: espèce Glyphides : jetons Glyphe, plateau de l'espèce, plateau Traduction et déchiffrement, symboles Glyphe des cartes, décompte final.

### Modified Capabilities
- `game-rules`: option de l'extension (contenu ajouté seulement si elle est activée) ; jeton Signal (gain, usage pendant l'action Scanner).
- `online-play`: option à la création d'une salle, choix secrets des agences en ligne, version mineure.
- `robots`: les robots choisissent agence et cartes Démarrage rapide, utilisent l'action gratuite de leur agence, les jetons Signal et le déchiffrement par les mêmes opérations que le joueur.
- `board-display`: agence et ses tuiles sur le plateau du joueur, jeton Futurespan sur la piste de score, marqueurs neutres, jetons Signal et Glyphe, plateau Traduction.
- `tutorial`: chapitre d'espèce des Glyphides.

## Impact

- `core/model` (options, agence du joueur et son état, jetons Signal et Glyphe, plateau Traduction, marqueurs neutres de secteur et d'orbite, `AlienBoardType.GLYPHIDES`), `core/DataLoader` (agences, cartes Démarrage rapide, symboles Glyphe, jeton Signal), `core/GamePersistence` (migration).
- `systems` : `ScanSystem` (jetons Signal, signaux neutres), `SpeciesSystem` (Glyphides), `ResourceSystem`, `ProbeSystem`, `TechnologySystem`, `CardSystem` ; nouveau `AgencySystem` (capacités et actions gratuites des agences).
- `engine` : `GameFactory` et `Board` (option, 4 manches, mise en place des agences, ajustement neutre), `TurnManager` (revenus, réarmement), `ScoreManager` (décompte Glyphe), `InteractionChoices` (choix d'agence et de cartes Démarrage rapide, jetons Signal, réservations).
- `session` : option dans `GameSetup.newGame`, commandes (déchiffrer, action gratuite d'agence, Xenolab, Futurespan), protocole et salle en ligne, `PlayerView` (choix secrets, pile de jetons).
- `ai` : choix de mise en place, actions gratuites d'agence, jetons ; mesure au banc avec et sans l'extension.
- `ui` : option, fenêtre de choix de l'agence et des cartes Démarrage rapide, face des agences, tuiles et jetons, plateau Traduction, glossaire.
- `tutorial`, `public/docs/documentation.md`, `tutoriel.md`, `.claude/skills/ajouter-espece/` et `ajouter-agence/`, `.claude/rules/`.

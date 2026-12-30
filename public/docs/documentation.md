# Documentation de SETI (adaptation numérique)

Adaptation numérique du jeu de société **SETI** (Iello) : un joueur humain contre 1 à 3 robots, dans le navigateur, ou à plusieurs en ligne.
Les règles de référence restent celles du livret officiel et de la FAQ :

- [Règles du jeu (PDF)](docs/seti-rules-fr.pdf)
- [FAQ officielle (PDF)](docs/SETI-FAQ-FR.pdf)

Ce document présente l'interface, puis les règles telles qu'elles sont appliquées, chapitre par chapitre comme le tutoriel, et enfin le glossaire : symboles, cartes, technologies, objectifs et espèces Alien.

## 1. Interface

### 1.1 Écran d'accueil

![Écran d'accueil](docs/images/ecrans/accueil.png)

L'écran d'accueil s'ouvre au lancement, et par ⚙️ en cours de partie. Il propose des cartes de menu (continuer, tutoriel, nouvelle partie, partie en ligne) et, en bas, les liens vers les sauvegardes et la documentation. La version du jeu (et le commit du build) est écrite en bas à droite, et dans l'en-tête de cette documentation.

#### Continuer

- Présente quand une partie est sauvegardée dans le navigateur : elle reprend où elle s'était arrêtée.
- Sa barre de progression montre où en est la partie : un trait gris par manche, un trait de la couleur du joueur par tour (l'action principale du tour au survol).
- **Sauvegarde automatique** : l'état est enregistré dans le navigateur après chaque action, et quand la page est quittée.

#### Tutoriel

![Menu du tutoriel](docs/images/ecrans/accueil-tutoriel.png)

- Le tutoriel apprend le jeu en chapitres courts, joués sur le vrai plateau et dans n'importe quel ordre : l'écran et le tour, puis un chapitre par partie des règles (chapitre 2 de cette documentation), puis une première vraie partie. Au tout premier lancement (ni partie sauvegardée, ni tutoriel commencé), l'accueil le propose ; « Plus tard » ne le propose plus.
- **Chapitres des espèces** : un par espèce Alien, verrouillé (« Espèce inconnue ») tant que vous ne l'avez pas rencontrée. Une espèce se débloque dès qu'elle est découverte dans une vraie partie de ce navigateur (locale, en ligne ou reprise, quel que soit le joueur qui la découvre) ; un message annonce le nouveau chapitre, et le glossaire montre alors l'espèce. Les découvertes faites dans le tutoriel ne débloquent rien : dans « Traces de vie et espèces », l'espèce découverte reste anonyme si vous ne l'avez jamais rencontrée.
- Chaque chapitre part toujours de la même position préparée (votre adversaire, un robot passif, ne fait que passer). Une bulle explique chaque étape et met en avant la zone de l'écran concernée : « Suivant » pour une explication (parfois un saut dans le temps : « quelques tours plus tard ») ; pour une action, à vous de jouer. Les actions principales sans rapport avec l'étape sont désactivées (leur infobulle dit pourquoi) ; les infobulles, les actions gratuites, l'annulation et la documentation restent libres. « En savoir plus » ouvre la documentation à la bonne section.
- **Mode annulation** : si une action rend le chapitre impossible à terminer (énergie dépensée loin de l'objectif, trace posée sur la mauvaise espèce, carte du chapitre défaussée, médias dépensés avant une recherche…), la bulle le signale aussitôt et met en avant l'historique : annulez l'action fautive (flèche ↩), ou cliquez sur « Recommencer le chapitre ». En attendant, les actions principales et la fin du tour sont désactivées, pour que l'erreur reste annulable.
- Un chapitre n'est jamais sauvegardé et ne remplace pas votre partie sauvegardée ; recharger la page ramène à l'accueil. Les chapitres terminés sont cochés dans le menu (mémorisé par le navigateur).
- **Première vraie partie** : une partie normale contre un robot Débutant (sauvegardée comme les autres), avec des **conseils en partie** affichés une fois chacun quand une situation clé se présente (analyse possible, réserve de données pleine, palier en vue, espèce découverte, dernière manche). La case « Conseils en partie » de l'accueil les coupe ou les remet.

#### Nouvelle partie

![Nouvelle partie](docs/images/ecrans/accueil-nouvelle-partie.png)

- Votre nom (gardé pour la partie suivante, en solo comme en ligne), puis les places : la vôtre et 1 à 3 robots, chacun à sa couleur et avec son propre niveau (« + Ajouter un robot », ✕ pour en retirer un).
- **Annulation stricte** (case décochée par défaut, fixée pour toute la partie) : une action qui vous révèle une information cachée (carte piochée, nouvelle carte de la rangée, pile de fin de manche, spécimen regardé…) ne s'annule plus, ni ce qui la précède, comme en ligne ; une carte montrée par un robot aussi. Sans elle, tout s'annule librement.
- Le premier joueur est tiré au hasard au démarrage et annoncé par un radar, qui couvre tout l'écran avant que le plateau n'apparaisse : les joueurs sont des signaux autour d'un radiotélescope, le faisceau tourne, ralentit et se verrouille sur le premier joueur (« X commence ! ») ; un clic le ferme.
- **Extension Agences spatiales** (case décochée par défaut, fixée pour toute la partie) : partie en 4 manches avec agences et cartes Démarrage rapide, jetons Signal et nouvelles espèces (règles : 2.10 ; agences : 3.6). Sans elle, la partie est celle du jeu de base.
- La fenêtre garde le fond de l'accueil, même ouverte pendant une partie.

![Tirage du premier joueur](docs/images/ecrans/accueil-tirage.png)

**Niveaux des robots.** Les robots jouent avec les mêmes règles et les mêmes opérations que le joueur humain, sans jamais lire les cartes cachées. Les trois niveaux simulent chaque action avec le vrai moteur et notent la position obtenue de la même façon ; seule change leur hésitation entre les bonnes actions :

- **Expert** (3 barres) : joue toujours l'action la mieux évaluée, après avoir joué plusieurs suites possibles de la partie pour départager ses 3 meilleures actions.
- **Avancé** (2 barres) : joue le plus souvent la meilleure action, parfois une action presque aussi bonne.
- **Débutant** (1 barre) : hésite beaucoup entre ses bonnes actions (jamais un coup absurde).

L'Expert gagne environ 2 parties sur 3 contre l'Avancé, l'Avancé environ 3 sur 4 contre le Débutant. Écart de score moyen mesuré (novembre 2026, environ 100 parties par case) :

| Joueurs | Expert − Avancé | Avancé − Débutant | Expert − Débutant |
|---|---|---|---|
| 2 | +17 PV | +21 PV | +37 PV |
| 3 | +18 PV | +17 PV | +34 PV |
| 4 | +12 PV | +25 PV | +46 PV |

Un robot joue une étape toutes les 1,5 s ; son calcul ne fige pas l'interface.

#### Partie en ligne

![Partie en ligne : créer une salle](docs/images/ecrans/accueil-en-ligne-creer.png)

- Bouton présent quand un serveur est configuré.
- **Créer une salle** : même présentation que Nouvelle partie. Votre nom, puis les places, chacune à sa couleur : la vôtre et les autres (Humain avec sa silhouette, ou robot avec ses barres de niveau), de 2 à 4 joueurs en tout ; le premier joueur est tiré au hasard au démarrage. Le jeu donne un **code de 5 lettres** à transmettre aux autres joueurs.
- **Extension Agences spatiales** : même case qu'en Nouvelle partie, choisie à la création ; la liste des salles et le salon l'indiquent. Chaque joueur choisit son agence sur son écran, en même temps que les autres.
- **Rejoindre** : votre nom et le code de la salle, ou **Rejoindre** sur une des salles qui attendent des joueurs (liste relue toutes les 5 s : code, places à leurs couleurs, places libres). Les parties en cours sont listées dessous (joueurs, manche). Un salon resté vide plus d'un jour n'est plus listé. La partie commence dès que toutes les places humaines sont prises.

![Partie en ligne : rejoindre une salle](docs/images/ecrans/accueil-en-ligne-rejoindre.png)

![Salon](docs/images/ecrans/accueil-en-ligne-salon.png)

- Pendant le tour d'un autre joueur, le message au-dessus du plateau l'indique (« Tour de Bob », « En attente de Bob » s'il doit faire un choix) et le plateau reste consultable. Les robots jouent sur le serveur.
- Chacun ne voit que ce qu'il a le droit de voir : la main des autres et les cartes qu'ils piochent restent cachées.
- **Reprendre en ligne** : en cas de coupure, le jeu se reconnecte tout seul (pendant 2 minutes), et tout de suite au retour du réseau ou quand la page redevient visible (sortie de veille) ; une connexion restée ouverte mais muette est détectée en moins d'une minute. Après un rechargement de la page, la carte **Reprendre en ligne** retrouve votre place ; **Quitter la partie en ligne** la laisse reprenable. Le serveur gratuit est gardé éveillé et le jeu le réveille dès son ouverture ; s'il dormait quand même, la fenêtre affiche « Réveil du serveur… » avec le temps écoulé (environ une minute), puis le déclare injoignable après deux minutes. Un redémarrage du serveur efface les salles en cours.
- **Annuler en ligne** : seulement vos propres actions de votre tour en cours, tant que personne d'autre n'a joué depuis (fin de votre tour, choix d'un autre joueur, robot). Une action qui a révélé une information cachée à un joueur (carte piochée, nouvelle carte de la rangée, pile de fin de manche, spécimen regardé, espèce découverte, tirage au hasard) ne s'annule plus, ni celles d'avant ; les suivantes, si. La flèche ↩ grisée en donne la raison. La partie solo (sauvegarde automatique) n'est pas touchée : **Continuer** y revient.

#### Sauvegardes, documentation et options

- **Sauvegarder la partie** enregistre la partie dans un fichier JSON ; **Restaurer une sauvegarde** en recharge une. Une sauvegarde d'une version plus récente du jeu est refusée.
- **Documentation** ouvre ce document (aussi par le bouton 📖 à côté de ⚙️ en cours de partie) ; son en-tête ouvre le livret officiel et la FAQ (PDF).
- **Signaler un problème** : écrivez en quelques mots ce qui s'est passé, puis téléchargez le rapport (fichier `seti_rapport_<date>.json`) et envoyez-le au développeur par le moyen de votre choix. Il contient la version du jeu, votre navigateur, les dernières erreurs et la partie en cours (sauvegarde complète en solo ; en ligne, seulement ce que vous voyez, sans votre jeton de place). Rien n'est envoyé automatiquement.
- **En cas d'erreur** : si une action échoue, un message « Un problème est survenu » propose **Signaler** sans interrompre la partie. Si l'écran ne peut plus s'afficher, un écran d'erreur remplace la page blanche : **Recharger** (la partie reprend par **Continuer** ; en ligne, votre place reste reprenable), **Accueil**, ou **Signaler le problème**.
- **Conseils en partie** : affiche ou coupe les conseils de la première vraie partie.
- **Outils de débogage** (en développement seulement, absents de la version publiée) : un panneau pour modifier les ressources, piocher une carte précise, etc.

### 1.2 Écran de jeu

![Écran de jeu](docs/images/ecrans/jeu.png)

Le plateau du joueur est à gauche, le système solaire occupe le reste de l'écran. Les autres plateaux s'ouvrent depuis les boutons ronds du système solaire : à gauche, de haut en bas, les objectifs (PV), les technologies, la rangée de cartes et les planètes ; en bas à gauche et à droite, les deux espèces Alien (bouton gris tant que l'espèce n'est pas découverte, vert ensuite). L'historique est en haut à droite. Un panneau s'ouvre le temps du survol ; un clic sur son bandeau le garde ouvert (sa flèche s'inverse : ▲ le replie, ▼ le garde ouvert ; sens contraire pour les plateaux Alien, ouverts vers le haut), un nouveau clic le replie aussitôt et un clic ailleurs le referme. Le message au-dessus du plateau dit ce que le jeu attend (à la couleur du joueur qui a la main), et les éléments cliquables sont mis en avant. Les infobulles (survol) donnent le détail de chaque élément : une action montre son coût et son bonus en symboles (chacun avec son infobulle), puis ce que fait un clic ou la raison qui l'empêche.

**Sur téléphone** (écran étroit, en portrait) : tout tient sur un seul écran. Les boutons plein écran, documentation et paramètres sont en haut, à droite du message. Sous le système solaire, les onglets des joueurs : celui du joueur affiché s'ouvre sur un cadre à sa couleur, avec ses ressources, ses actions et sa main ; un appui sur l'onglet d'un autre joueur affiche les siens. L'onglet du joueur affiché porte aussi ses plateaux Exploration, Observation, Informatique et Missions, qui s'ouvrent par-dessus le bas du système solaire (nouvel appui ou appui ailleurs pour refermer ; l'Informatique s'ouvre d'elle-même quand il faut choisir une case de l'ordinateur ; les Missions se referment quand on valide une mission, pour laisser la place au choix de sa récompense). La rangée de cartes montre la pioche et ses 3 cartes sur toute la largeur, la main et le plateau Missions 3 cartes, et un plateau Alien ouvert se réduit pour tenir dans la hauteur du système solaire ; l'historique s'ouvre sur ses derniers messages. Prendre une carte de la rangée ou une carte Alien se fait dans une fenêtre au centre de l'écran (un appui sélectionne la carte et la montre en grand, **Prendre** la prend), quelle que soit l'origine du gain (achat, bonus d'une carte ou d'une technologie) ; de même pour choisir la carte de la rangée qui donne un signal (scan, bonus de signal de la rangée), avec le bouton **Marquer**. Deux doigts zooment sur le plateau, un doigt le déplace une fois zoomé, le bouton **1×** revient au plateau entier. Un appui sur un élément ouvre son infobulle (un nouvel appui la referme), un appui long aussi pour tout élément ; les boutons (actions, annuler, Jouer et Défausser d'une carte…), même grisés, et le cercle d'une mission à recouvrir agissent au premier appui : leur infobulle demande un appui long.

#### Système solaire

- 5 disques (A à E, du centre vers l'extérieur) × 8 secteurs, dont les 3 anneaux supérieurs **tournent** ; planètes, Terre, comètes, champs d'astéroïdes, sondes. Une case peut porter un microphone (+1 Média à la visite).
- Autour, les 8 secteurs de signaux, chacun à sa couleur et avec ses cases de signal. Avant le nom de chaque secteur, le symbole de ce que rapportera sa prochaine couverture au joueur majoritaire : la récompense de la première couverture (une trace de vie rouge, plus des PV pour les secteurs noirs), puis, une fois le secteur couvert, celle des suivantes (trace de vie ou PV selon le secteur) ; l'infobulle du secteur détaille les deux.
- **Plusieurs pièces sur une case** : vos sondes et capsules sont dessinées au-dessus des autres ; l'infobulle d'une pièce regroupe toutes celles de la case par joueur. Cliquer sur la case (une planète, la Terre comprise, ou une pièce d'un autre joueur) sélectionne votre sonde ou capsule qui s'y trouve, la suivante à chaque clic ; quand vous en avez une sur la Terre, le lancement se fait par le bouton de l'action.
- Pendant le tour d'un robot ou d'un autre joueur, le cadre du système solaire s'illumine : vos actions sont verrouillées, mais le plateau reste consultable.

#### Plateau du joueur

![Plateau du joueur](docs/images/ecrans/plateau-joueur.png)


- Les onglets en haut affichent le plateau de chaque joueur (devant le nom : silhouette pour un humain, barres de niveau pour un robot ; 👑 pour le premier joueur) ; le contour du plateau prend la couleur du joueur affiché. Seul le plateau défile, sous les onglets.
- Les sections n'ont pas de titre. En haut, les **ressources** : score, crédits, énergie, cartes en main, Médias et données, puis les revenus ; la limite d'une ressource est écrite sous son symbole (cartes : « Fin de tour : 4 », gardées en passant ; Médias : « (max 10) » ; données : « (max 6) »). L'infobulle d'une ressource montre ses actions gratuites (échanges, achat d'une carte), en boutons à icônes. La tuile des revenus montre les cartes réservées et les revenus de chaque manche ; son infobulle liste les cartes réservées.
- **Extension** : la tuile des jetons Signal (« Scan : 2 max »). Les ressources et les actions principales sont dans un cadre à la couleur de votre **agence**, à son nom (au survol : sa face). Ce qu'elle change y est dessiné : coût réduit sur l'hexagone (Fenwick : Rechercher à 5 Médias ; Deep Sky : Analyser à 0 Énergie), capacité ajoutée dans l'infobulle de l'action (Turing : « et si [Informatique]:[1 Média] » ; Sentinel : « et [signal] dans son secteur » ; Mission Relay : « si [carte Mission]:[1 Média] »), sonde de plus sur l'emplacement Exploration I (Orbital Dynamics). Les infobulles des actions gardent leur texte : le coût modifié y est dessiné, sans le nom de l'agence. Une 2e ligne, de hauteur fixe, montre ce qui se joue en plus : les missions de l'agence à gauche (Cosmos, Helion), les 3 tuiles Xenolab (coût réduit, sur la couleur de la trace qui la réactive ; un clic fait l'action avec la tuile ; retournée, la trace qui la réactive au centre et l'action dans le coin), les 2 actions du jeton Futurespan (préparer une carte, puis la jouer) et l'action gratuite **1×**. Comme un emplacement de l'ordinateur, chacune est entourée de vert si elle est jouable (un clic la lance), estompée sinon, cochée une fois utilisée dans la manche ; son infobulle dit ce qu'elle fait, et pourquoi elle est indisponible.
- Puis les **actions** : les 8 actions principales en hexagones (lancer, orbite, atterrir, scanner, analyser, jouer une carte, rechercher, passer) et, dans son propre cadre, la fin du tour ; leur infobulle donne le coût et le bonus sur une même ligne. Une action possible clignote ; une action impossible maintenant est grisée (pas votre tour, action principale déjà faite, ressources insuffisantes, pas de sonde sur une planète, aucune carte jouable…) et son infobulle dit pourquoi ; la fin du tour aussi, tant que l'action principale n'est pas faite.
- Dessous : sur une même ligne, les emplacements des technologies Exploration et les étapes du scan avec les technologies Observation (en petit : leur infobulle donne le détail) ; l'ordinateur de données ; les cartes en main (celles d'un robot qu'on n'a pas vues sont montrées de dos ; une carte Alien porte au dos le symbole de son espèce) ; les missions et les cartes jouées. Sur un écran étroit, Exploration et Observation passent l'une sous l'autre. Les cartes du plateau sont en petit : leur infobulle les montre en grand, et l'icône dans le coin de la main ouvre une fenêtre avec toute la main en grand, où les cartes ont les mêmes boutons (Échap, **Fermer** ou un clic à côté la referment).

![Main en grand](docs/images/ecrans/plateau-main.png) Une carte se lit comme la vraie : action gratuite en haut à gauche, couleur de secteur dans le triangle en haut à droite, numéro en petit en bas à droite de l'illustration, coût dans le badge à gauche du nom (doré : crédits, vert : énergie), effet en symboles au centre (en jaune, la partie qui n'a pas encore de symbole), panneau de mission (déclenchable : un onglet au-dessus de chaque cercle de récompense ; conditionnelle : la condition à gauche, la récompense à droite ; cercle recouvert d'un rond à la couleur du joueur ; une mission entièrement accomplie est retournée et empilée à gauche des missions, sa face visible au survol) ou de fin de partie (doré), et revenu en grand dans le coin inférieur droit, sur un liseré à sa couleur ; l'infobulle la montre en grand avec le texte propre à la carte (ce que les symboles ne disent pas). Toutes les cartes sont dans le glossaire (3.2).

#### Actions et tour

- À son tour, un joueur fait **une action principale** et autant d'**actions gratuites** qu'il veut, avant ou après, puis termine son tour (**Fin du tour**). Chaque tour s'ouvre sur une annonce à la couleur du joueur : « À vous de jouer » en grand pour votre tour, une bande plus petite pour celui d'un autre (un clic la ferme).
- Si un objectif de mission peut encore être validé (cercle qui clignote), finir son tour ou passer demande confirmation.
- Actions gratuites (symboles : glossaire 3.1) :

| Action gratuite | Coût | Effet |
|---|---|---|
| **Acheter un déplacement** | 1 énergie par case (ou un déplacement gratuit) | La sonde avance d'une case (voir 2.1). |
| **Échanger des ressources** | 2 crédits, 2 énergies ou 2 cartes | Contre 1 crédit, 1 énergie ou 1 carte (dans l'infobulle de la ressource dépensée). |
| **Acheter une carte** | 3 Médias | Une carte de la rangée ou de la pioche (dans l'infobulle des Médias). |
| **Défausser pour l'action gratuite** | Une carte de la main | Effet du coin de la carte : 1 déplacement, 1 donnée ou 1 Média. |
| **Transférer une donnée** | Une donnée en réserve | Place la donnée dans l'ordinateur (clic sur une case libre, voir 2.4). |
| **Accomplir une mission** | Condition remplie | Recouvre un cercle ou le carré d'une mission jouée et donne sa récompense (voir 2.5). |

#### Rangée de cartes

![Rangée de cartes](docs/images/ecrans/plateau-rangee.png)


- Les 3 cartes face visible et la pioche : on y prend une carte achetée ou gagnée « au choix », et le scan y choisit le secteur de son second signal (voir 2.3). La rangée est complétée après chaque action.

#### Technologies

![Technologies](docs/images/ecrans/plateau-technologies.png)

- Les 12 piles de technologies (Exploration, Observation, Informatique), chacune avec le bonus de son exemplaire du dessus et, tant que personne ne l'a prise, le badge de 2 PV du premier. L'infobulle d'un emplacement montre si la technologie est acquise, le pouvoir actuel du joueur et le bénéfice de la technologie (détail : 3.3).

#### Objectifs

![Objectifs](docs/images/ecrans/plateau-objectifs.png)

- Les 4 tuiles Score dorées, chacune sur sa face A ou B, avec les marqueurs posés aux paliers dorés (détail : 3.4). La piste de score montre les paliers à venir ; plusieurs paliers sur la même case (Centauriens de plusieurs joueurs, palier doré…) sont regroupés, et leur infobulle les liste tous.

#### Espèces Alien

![Espèce Alien](docs/images/ecrans/plateau-especes.png)


- Les deux plateaux d'espèce, face cachée jusqu'à la découverte : le triangle de découverte reçoit les traces de vie (voir 2.7). Une fois l'espèce découverte, le plateau montre sa piste et ses cartes, et le petit livre en exposant de son nom ouvre sa description dans le glossaire.

#### Planètes

![Planètes](docs/images/ecrans/plateau-planetes.png)


- Chaque planète, avec à côté une ligne par type de sonde présente (orbiteurs, atterrisseurs, lunes comprises) et une pastille de la couleur de chaque joueur, dans l'ordre d'arrivée. Son infobulle montre les cases de la planète ; chaque gain posé à côté d'une case a sa propre infobulle.

#### Historique

![Historique](docs/images/ecrans/plateau-historique.png)


- Toutes les actions de la partie, la dernière en bas ; les conséquences d'une action sont indentées sous elle. Les noms des cartes piochées face cachée ne sont visibles que de leur propriétaire.
- **Annuler** (↩) revient avant votre dernière action, avec toute sa séquence (l'action et ses conséquences, choix compris). Ouvrir un achat sans encore choisir compte comme une action : ↩ referme la fenêtre sans toucher à l'action d'avant. Pendant le tour d'un robot, ↩ n'est pas proposé.
- **Revenir au début du tour** (↩↩) rétablit l'état d'avant la première action du tour. Juste après le tour des robots, avant d'avoir rejoué, il ramène au début du tour qu'on vient de finir (le tour des robots est annulé lui aussi).
- **Annulation stricte** (choisie dans Nouvelle partie) : on ne revient jamais avant une action qui a révélé une information cachée ; ↩ grisé en donne la raison. Sans elle, une pioche, une passe ou une carte vue s'annulent (on retrouve alors la même carte : le hasard est rejoué à l'identique).
- La mémoire est bornée : l'annulation ne remonte pas plus loin que le début de l'avant-dernier tour du joueur. Après un rechargement de la page, la sauvegarde automatique garde les 8 dernières actions annulables et le début du dernier tour.
- En ligne : voir 1.1, Partie en ligne.

### 1.3 Pop-up

Quand le jeu attend une décision qui ne se prend pas directement sur le plateau, une fenêtre s'ouvre au centre de l'écran. Chaque option y est un symbole dans une tuile ; le survol donne son libellé, son détail et, si elle est grisée, la raison. Un gain d'une ressource montre sa quantité dans le symbole ; renoncer est une option comme les autres, marquée du cercle barré. Le bouton **Voir le plateau** cache la fenêtre le temps de regarder le jeu. Les autres choix (planète, secteur, technologie, emplacement d'une trace de vie, tuile objectif, carte de la rangée, carte Alien) se font sur le plateau, dont les cases possibles clignotent.

#### Sélection de cartes

![Sélection de cartes](docs/images/menus/defausse-fin-de-manche.png)

Les cartes sont dessinées comme sur le plateau joueur, l'attribut utile en surbrillance, sur une seule ligne tant que l'écran le permet (sur téléphone : en petit, 4 dans la largeur ; un appui sélectionne la carte et la montre en grand au-dessus) ; le compteur des cartes sélectionnées est au-dessus d'elles, le bouton de validation dessous, avec le symbole de l'action. Même fenêtre pour :

- **Réserver une carte** (mise en place, bonus de réservation) : la carte choisie est glissée sous le plateau ; son revenu, en surbrillance, est gagné aussitôt puis à chaque manche.
- **Défausse de fin de manche** : en passant, le joueur ne garde que 4 cartes ; il coche celles à défausser (action gratuite en surbrillance), puis **Défausser**.
- **Carte de fin de manche** : après avoir passé, le joueur découvre la pile de la manche, sélectionne une carte puis **Choisir**.
- **Échanger 2 cartes** (action gratuite) : 2 cartes de la main contre 1 crédit, 1 énergie ou 1 carte (le bouton **Échanger** montre la ressource gagnée) ; la touche Échap renonce à l'échange.
- **Défausser pour des signaux** (effet de carte) : jusqu'au nombre indiqué de cartes, chacune marquant un signal dans un secteur de sa couleur (en surbrillance).
- **Une seule carte à choisir** : quand le choix n'est pas obligatoire, un seul bouton bascule entre le renoncement (cercle barré) et la validation : cartes Exertiens (**Ne pas jouer** / **Jouer**), actions des agences (échange de Deep Sky Survey, carte préparée de Futurespan : **Annuler** / **Choisir**, **Échanger** ou **Préparer**).

#### Choix du bonus

![Choix du bonus](docs/images/menus/recompenses.png)

Une tuile par bonus possible, toutes de même taille sur une ligne (sur téléphone : plus petites, 5 par ligne). Même fenêtre pour :

- **Récompenses** (plusieurs gains à choix) : une action, une carte ou un secteur peut rapporter plusieurs gains qui demandent chacun un choix (une technologie à prendre, une trace de vie à placer, des déplacements gratuits…). Le joueur clique sur le gain qu'il veut résoudre en premier, fait son choix sur le plateau, puis revient au menu pour le suivant ; un gain résolu est coché. Les gains déjà appliqués d'office par le même bonus (PV, ressources, signal dans un secteur imposé…) sont montrés grisés et cochés, avant les choix. Le cercle barré (**Ne rien faire d'autre**) renonce aux récompenses qui restent ; quand toutes sont résolues, **Terminer** ferme le menu. L'ordre compte : placer une trace de vie avant de prendre une technologie peut débloquer une mission, se déplacer avant d'atterrir…
- **Observation II, III, IV** : à la fin d'un scan, le bonus de chaque technologie Observation acquise, ou le refus (voir 2.3).
- **Assistance gravitationnelle** (carte 19) : en arrivant sur une planète, 1 Média ou 1 déplacement gratuit.
- **Mission déclenchée** pendant le tour d'un autre joueur : le cercle à recouvrir (un seul, avec sa récompense en symboles), ou le cercle barré pour ne pas en profiter (voir 2.5).
- **Tuile à prendre** : les options déjà prises par un autre joueur sont grisées, avec son nom dans l'infobulle.

#### Extension : mise en place, jeton Signal

- **Mise en place** : gardez 1 agence parmi 2 et 2 cartes Démarrage rapide parmi 3 (haut de la carte : posé sans récompense ; bas : gagné), en voyant vos 4 cartes ; **Voir le plateau** montre les marqueurs neutres à 2 joueurs. **Valider** n'est actif qu'avec un choix complet. Les réservations de l'agence suivent, dans la fenêtre de réservation.
- **Jeton Signal** : pendant l'action Scanner, une option par carte de la rangée (signal dans le secteur de sa couleur) et « Ne pas utiliser de jeton ».

#### Confirmations

- **Attention** : finir son tour ou passer alors qu'une mission peut encore être recouverte demande confirmation (**Annuler** ou **Continuer quand même**).
- **Revenus perdus** : passer alors que vos revenus en Médias ou en Données dépasseront le maximum à la fin de la manche demande confirmation (la part perdue est annoncée, puis notée dans l'historique avec les revenus).
- **Piste d'espèce indisponible** : quand une trace de vie est à placer et que la piste des espèces découvertes ne peut pas la recevoir (emplacements occupés, ou coût impayable), un avertissement rappelle qu'il reste les emplacements de découverte et excédentaires (triangles).
- **Bonus perdu** : jouer une carte dont un effet ne peut pas s'appliquer (aucune sonde à retirer…) demande confirmation.

### 1.4 Écran de fin de partie

![Écran de fin de partie](docs/images/ecrans/fin-de-partie.png)

À la fin de la 5ᵉ manche, après le décompte final, l'écran de fin remplace le plateau.

- **Scores** : une ligne par joueur, du meilleur au moins bon. Devant chaque nom, une silhouette pour un humain ou la force d'un robot (barres) ; un trophée suit le nom du ou des vainqueurs. Les colonnes donnent le score avant le décompte (**Base**), les tuiles objectif (**Obj.**), les cartes Fin de partie (**Fin**), les espèces (**Esp.** : cartes Exertiens, moins la pénalité de danger, en rouge) et le **Total**. Le survol d'un nombre en donne le détail.
- **Résumé de la partie** : sous le titre de l'historique, une ligne par manche (son numéro dans une pastille, comme sur le plateau des objectifs ; un clic fait défiler l'historique jusqu'à elle) et une case par tour, à la couleur du joueur, dans l'ordre du jeu. Chaque case porte l'hexagone de l'action principale du tour (lancer une sonde, mise en orbite, atterrissage, scan, analyse, carte, technologie, passe) ; les actions gratuites n'y figurent pas.
- Le survol d'une case nomme le joueur, son action principale et sa cible : la planète d'une mise en orbite ou d'un atterrissage, la carte jouée, le secteur scanné, la technologie acquise (« Alice joue la carte « Observatoire de Vega » »).

![Résumé de la partie](docs/images/ecrans/fin-de-partie-resume.png)

- Un clic sur une case ou sur le nom d'une manche fait défiler l'historique complet, dessous, jusqu'à ce tour ou cette manche.
- **Voir le plateau** cache l'écran le temps de regarder le plateau final ; **Revoir le résumé** le rouvre. **Nouvelle partie** ramène à l'accueil.

## 2. Tutoriel et Règles

Les exigences (**R**) décrivent les règles telles que le jeu les applique ; la partie se joue en **5 manches**, chaque joueur commençant avec 4 crédits, 3 énergies, 4 Médias et 5 cartes, puis **réserve** une carte sous son plateau.

### 2.1 Sondes

Ce chapitre lance une sonde depuis la Terre, la déplace jusqu'à Mars et la met en orbite.

- **R1** Lancer une sonde (action principale) coûte 2 crédits et pose une sonde sur la case de la Terre ; un joueur n'a qu'une sonde à la fois dans le système solaire (2 avec Exploration I, qui rend aussi le lancement gratuit).
- **R2** Déplacer une sonde (action gratuite) l'avance d'une case adjacente pour 1 énergie, ou pour un déplacement gratuit reçu ; les déplacements gratuits d'une carte (« 2 déplacements ») se dépensent sonde par sonde et peuvent être abandonnés (clic à côté des cases, puis confirmation ; l'abandon est noté dans l'historique).
- **R3** Quitter un champ d'astéroïdes coûte un déplacement de plus (sauf Exploration II) ; une case à microphone ou une comète rapporte 1 Média à la visite.
- **R4** Les 3 anneaux supérieurs tournent (recherche d'une technologie, premier joueur à passer) et entraînent les sondes posées dessus.
- **R5** Une visite de planète déclenche les effets de cartes « quand vous visitez ».
- **R6** Mettre en orbite (action principale) coûte 1 crédit et 1 énergie, avec une sonde sur la case de la planète : elle devient un orbiteur et gagne la case d'orbite (le premier reçoit un bonus en plus). Si plusieurs planètes sont possibles, le jeu demande laquelle.
- **R7** Une planète n'a pas de limite d'orbiteurs : une fois les cases imprimées occupées, les suivants reçoivent le gain de la dernière case.

### 2.2 Atterrir et médias

Ce chapitre pose une sonde sur Mars, place la trace de vie jaune gagnée et achète une carte avec ses Médias.

- **R1** Atterrir (action principale) coûte 3 énergies, 2 si un orbiteur est déjà sur la planète ou avec Exploration III, 1 avec les deux ; l'atterrisseur gagne la case d'atterrissage.
- **R2** Une planète n'a pas de limite d'atterrisseurs (les suivants reçoivent le gain de la dernière case) ; une lune n'accueille qu'un atterrisseur et demande Exploration IV (*Dragonfly* permet de se poser sur une lune occupée).
- **R3** La couverture médiatique est limitée à 10 Médias.
- **R4** Acheter une carte (action gratuite) coûte 3 Médias : une carte de la rangée ou de la pioche.
- **R5** Échanger des ressources (action gratuite) : 2 crédits, 2 énergies ou 2 cartes contre 1 crédit, 1 énergie ou 1 carte.

### 2.3 Scanner

Ce chapitre scanne le ciel, pose des signaux, couvre un secteur et gagne des données.

- **R1** Scanner (action principale) coûte 1 crédit et 2 énergies : un signal dans le secteur de la Terre (ou un secteur adjacent avec Observation I), puis un signal dans le secteur de la couleur d'une carte choisie dans la rangée, qui est défaussée.
- **R2** Après le scan, chaque technologie Observation acquise propose son bonus : Observation II, payer 1 Média pour un signal sur Mercure ; Observation III, défausser une carte pour un signal de sa couleur ; Observation IV, payer 1 énergie pour lancer une sonde, ou gagner 1 déplacement. Dans la fenêtre Récompenses, un bonus devenu impossible est grisé avec sa raison (Observation II sans Média, III sans carte en main, IV sans énergie ni sonde) ; chaque fenêtre d'Observation permet d'y renoncer. Annuler (↩) après ces bonus annule tout le scan.
- **R3** Chaque secteur a une couleur (jaune, rouge, bleu, noir) et un nombre de cases ; un signal pose un marqueur et, si la case le prévoit, rapporte une **donnée** (réserve de 6 au plus).
- **R4** Un secteur plein est résolu une seule fois, à la fin des actions en cours ; les signaux posés avant (emplacement en pointillé) comptent pour la majorité.
- **R5** Le joueur majoritaire (en cas d'égalité, le dernier à avoir posé un marqueur, pointillé compris) reçoit la récompense du secteur : celle du premier à le couvrir, puis celle des suivants (souvent une trace de vie) ; chaque joueur présent gagne le bonus de présence.
- **R6** Le secteur résolu est vidé ; le deuxième (même départage) garde un marqueur sur la première case, les autres reprennent les leurs.
- **R7** Carte 50 (Square Kilometre Array) : 2 PV pour chaque secteur différent où elle marque un signal ; un 2e signal dans le même secteur ne rapporte pas ces PV.

### 2.4 Ordinateur et analyse

Ce chapitre transfère des données dans l'ordinateur, remplit sa ligne du haut et les analyse pour une trace de vie bleue.

- **R1** Transférer une donnée (action gratuite) la place dans l'ordinateur, ligne du haut d'abord ; certaines cases rapportent un bonus, une case de réservation sans carte en main perd son bonus.
- **R2** Analyser les données (action principale) coûte 1 énergie et n'est possible que si la ligne du haut est pleine : l'ordinateur est vidé et le joueur gagne une trace de vie **bleue**.
- **R3** Une technologie Informatique se pose sur une colonne de l'ordinateur : sa case du haut rapporte 2 PV et la case ajoutée en bas le gain de la technologie, quand une donnée y est transférée.

### 2.5 Cartes et missions

Ce chapitre joue des cartes, accomplit les trois sortes de missions et défausse une carte pour son action gratuite.

- **R1** Jouer une carte (action principale) coûte son prix (crédits ou énergie) et applique ses gains ; une mission reste devant le joueur, une carte Fin de partie est décomptée à la fin.
- **R2** Défausser une carte de la main (action gratuite) donne l'effet de son coin : 1 déplacement, 1 donnée ou 1 Média.
- **R3** La main n'a pas de limite pendant la manche ; au moment de passer, on n'en garde que 4.
- **R4** Mission conditionnelle (carré) : quand sa condition est remplie, le joueur la réclame (action gratuite) et gagne sa récompense, tant que la condition reste remplie.
- **R5** Mission déclenchable (cercles) : un même déclencheur ne recouvre qu'un cercle, toutes cartes confondues, au choix du joueur ; les cercles d'une carte se recouvrent dans l'ordre de son choix (carte 107 : 2 Médias ou 4 PV après une trace bleue). Deux déclencheurs (deux technologies acquises…) recouvrent deux cercles.
- **R6** Pendant son tour, le joueur clique sur le cercle surligné qu'il recouvre (les autres cercles du même déclencheur s'éteignent) ; si l'effet survient pendant le tour d'un autre joueur, une fenêtre lui propose aussitôt les cercles déclenchés, ou de ne pas en profiter.
- **R7** Missions déclenchées et conditionnelles sont indépendantes : recouvrir un cercle n'empêche pas d'accomplir une mission conditionnelle remplie, et inversement.
- **R8** Une carte Fin de partie rapporte ses points au décompte final selon sa condition.

### 2.6 Technologies

Ce chapitre recherche une technologie avec ses Médias et la place.

- **R1** Rechercher une technologie (action principale) coûte 6 Médias : le joueur prend une technologie sur le plateau, puis le système solaire tourne.
- **R2** Un joueur ne prend qu'une technologie par pile.
- **R3** Chaque pile a 4 exemplaires, chacun avec son gain immédiat (3 PV, 1 Média, 1 énergie ou une carte au choix dans la rangée ou la pioche, mélangés à la mise en place) ; l'exemplaire du dessus rapporte en plus 2 PV au premier à prendre la pile.
- **R4** Les effets des 12 technologies sont décrits dans le glossaire (3.3).

| Catégorie | I | II | III | IV |
|---|---|---|---|---|
| Exploration | 2 sondes, lancement gratuit | Astéroïdes : +1 Média, sortie à 1 déplacement | Atterrissage −1 énergie | Atterrissage sur les lunes |
| Observation | Scan d'un secteur adjacent à la Terre | 1 Média : signal sur Mercure | Défausse : signal de la couleur de la carte | 1 énergie : sonde, ou 1 déplacement |
| Informatique | 2 PV + 1 crédit | 2 PV + 1 carte | 2 PV + 1 énergie | 2 PV + 2 Médias |

### 2.7 Traces de vie et espèces

Ce chapitre place une trace de vie sur un plateau d'espèce et découvre une espèce Alien.

- **R1** Une trace de vie (rouge, jaune ou bleue) se place sur le plateau d'une espèce : sur l'emplacement de découverte de sa couleur, sur la piste de l'espèce, ou sur un emplacement excédentaire.
- **R2** Une trace « de la couleur de son choix » prend la couleur de l'emplacement choisi : elle déclenche les missions de cette couleur et celles qui portent sur n'importe quelle trace, pas celles des autres couleurs.
- **R3** Les emplacements de découverte et excédentaires (triangles) acceptent toujours une trace : elle n'est jamais perdue, même quand la piste de l'espèce est pleine ou trop chère.
- **R4** Deux espèces sont en jeu, face cachée ; une espèce est **découverte** quand ses trois emplacements de découverte (rouge, jaune, bleu) sont occupés. Une annonce le signale aussitôt, mais la découverte se résout **à la fin du tour**, après les paliers (livret, p. 20) : le plateau se révèle alors, ses règles s'appliquent, et une seconde annonce donne son nom et les joueurs qui l'ont découverte. Jusque-là, l'espèce reste face cachée : ni cartes Alien, ni piste. La première fois qu'une espèce est révélée dans une partie locale, cette annonce propose d'ouvrir son chapitre du tutoriel (la partie reste sauvegardée : « Continuer » la reprend).
- **R5** Le joueur qui a posé la première trace d'une couleur reçoit une **carte Alien** de l'espèce ; le dos des cartes Alien porte le symbole de leur espèce.
- **R6** Après la découverte, les traces vont sur la **piste** de l'espèce (récompenses dans l'ordre), puis sur l'**emplacement infini** quand l'espèce en a un : les traces déjà posées s'y empilent en pastilles de la couleur de leur joueur (les 3 dernières, « +n » au-delà).

### 2.8 Passer et fin de manche

Ce chapitre passe, prend une carte de fin de manche et reçoit les revenus.

- **R1** Passer (action principale) termine la manche du joueur : il garde au plus 4 cartes en main et défausse le reste ; il ne joue plus jusqu'à la fin de la manche.
- **R2** Le premier joueur à passer fait tourner le système solaire.
- **R3** La pile de fin de manche reste cachée tant qu'on n'a pas passé ; une fois la passe confirmée (elle ne s'annule plus en ligne ni en annulation stricte), le joueur la découvre et y prend une carte, que les autres joueurs ne connaissent pas.
- **R4** Passer termine le tour : les paliers de score sont vérifiés comme à la fin d'un tour (voir 2.9).
- **R5** Quand tous les joueurs ont passé, la manche se termine : chacun reçoit ses revenus (crédits, énergie, cartes) et le marqueur Premier joueur passe au joueur suivant.

### 2.9 Paliers et fin de partie

Ce chapitre franchit un palier de score, pose un marqueur sur une tuile objectif et termine la dernière manche.

- **R1** Les paliers sont vérifiés à la fin du tour (passe comprise) ; s'il y a un choix à faire, il est demandé avant le joueur suivant. Les espèces découvertes pendant le tour sont révélées ensuite, après tous les paliers (livret, p. 20).
- **R2** **Paliers dorés** à 25, 50 et 70 PV : le joueur qui les franchit pose un marqueur sur une tuile objectif (Technologies, Missions, Revenus, Autres).
- **R3** **Paliers neutres** à 20 et 30 PV (moins de 4 joueurs) : un marqueur neutre est posé ; sur le triangle d'un plateau Alien, il occupe le bonus de découverte de sa couleur (la trace suivante de cette couleur prend le bonus suivant).
- **R4** Les tuiles objectif rapportent leurs points au décompte final selon le rang du marqueur sur la tuile, pour chaque série ou paire (détail : 3.4).
- **R5** À la fin de la 5ᵉ manche, le décompte final ajoute les points des tuiles objectif et des cartes Fin de partie.
- **R6** L'écran de fin montre le détail des scores de chaque joueur par catégorie, le ou les vainqueurs, le résumé de la partie (action principale de chaque tour) et l'historique complet (voir 1.4).

### 2.10 Extension : Agences spatiales

Option de la partie (Nouvelle partie, Partie en ligne) ; sans elle, rien de ce qui suit ne s'applique.

- **R1** **4 manches**, numérotées 1 à 4 ; piles de fin de manche pour les manches 1, 2 et 3. Tous commencent avec une couverture médiatique de 0, les PV de départ suivant l'ordre du tour.
- **R2** **Mise en place** : chacun reçoit 2 agences, 3 cartes Démarrage rapide et 4 cartes du paquet, et garde 1 agence et 2 cartes Démarrage rapide ; les choix restent secrets jusqu'à ce que tous aient choisi (les robots choisissent aussitôt).
- **R3** Puis, dans l'ordre du tour : les **cartes Démarrage rapide** (moitié haute, posée sans gagner les bonus : orbiteur, signaux, ou trace de vie sur l'emplacement Découverte de sa couleur du plateau Alien de droite ; moitié basse : ressources, PV, revenu glissé sous vos revenus, dont la ressource est gagnée aussitôt), les **ressources de départ de l'agence**, puis ses **réservations** (chacune donne aussitôt la ressource de la carte réservée).
- **R4** L'**agence** remplace la carte Revenus de départ : ses revenus s'ajoutent à ceux des cartes réservées au début des manches 3, 4 et 5. Sa capacité passive s'applique toute la partie ; son **action gratuite** se joue une fois par manche, pendant votre tour, et redevient disponible avec les revenus.
- **R5** **À 2 joueurs**, 4 cartes Démarrage rapide sont révélées avant les choix : leurs orbiteurs, signaux et traces sont posés en **couleur neutre** (gris), leur moitié basse est ignorée. Un signal neutre compte comme celui d'un autre joueur pour la majorité, mais le neutre ne couvre jamais un secteur ; s'il est 2ᵉ, un marqueur neutre reste en 1ʳᵉ position. Au plus 2 marqueurs neutres par secteur. Un orbiteur neutre prend la place du premier orbiteur.
- **R6** **Jeton Signal** : pendant une action Scanner (ou un effet « Scan » de carte), défaussez-en au plus 2 : chacun défausse une carte de plus de la rangée et marque un signal dans le secteur de sa couleur. La rangée n'est réapprovisionnée qu'à la fin de l'action.
- **R7** **Orbital Dynamics** : son action fait avancer jusqu'à 2 sondes différentes d'une case chacune ; avec une seule sonde, l'action se termine après elle (l'historique note le déplacement inutilisé). Plus généralement, un déplacement gratuit gagné sans sonde dans le système solaire (action gratuite d'une carte prise par Fenwick, rangée de Stratus Core…) est perdu sans rien demander, avec un message dans l'historique ; quand le gain est connu d'avance (carte jouée, action de Stratus Core), le jeu demande d'abord confirmation.
- **R8** **Fenwick Research Center** : 1 Média pour une carte (rangée ou pioche) dont l'action gratuite s'applique aussitôt.
- **R9** **Turing Systems** : l'amélioration empruntée vaut jusqu'à la fin du tour, sans la récompense de la technologie. On la choisit parmi les tuiles Exploration et Observation dessinées dans la fenêtre ; sur le plateau joueur, sa tuile porte un petit sablier et son infobulle dit « Empruntée ». L'infobulle de Rechercher une technologie ajoute au bonus « et si [Informatique]:[1 Média] ».
- **R10** **Cosmos Strategy Group** et **Helion Assembly** : leurs emplacements Récompense sont des missions déclenchables, dessinées comme celles des cartes. Le déclencheur (couleur du signal de la carte jouée en action principale, ou catégorie de la technologie recherchée) rend l'emplacement réalisable : son cercle s'entoure de vert, cliquez dessus pour le recouvrir et gagner sa récompense (action gratuite). Une carte au signal noir déclenche les trois emplacements, mais vous n'en recouvrez qu'un. Passer ou finir son tour avec un emplacement réalisable demande confirmation. L'action de l'agence libère les emplacements recouverts ; celle de Cosmos fait aussi gagner 1 carte, au choix dans la rangée ou la pioche. Cosmos dit « Lorsque vous [Jouer une carte]: », chaque déclencheur dessiné en carte miniature au contour et au triangle du secteur (coin haut droit) de la couleur demandée. Comme pour une carte Mission, l'historique note « déclenche une mission à recouvrir », puis « valide un objectif de la mission "Cosmos Strategy Group" (rouge) et gagne … ».
- **R11** **Helion Assembly** : sa mission dit « Lorsque vous [Rechercher une technologie]: ». La technologie convertie reste sur votre plateau, marquée du symbole Réservation (infobulle « Convertie ») : elle compte toujours comme acquise, sans sa capacité, et vous réservez une carte de votre main (l'historique le dit : « convertit la technologie … pour gagner 1 Réservation »).
- **R12** **Mission Relay** : un marqueur occupe d'office le dernier emplacement de la tuile objectif Missions, déjà validée : ses emplacements libres sont grisés pour vous. L'infobulle de Jouer une carte ajoute au bonus « si [carte Mission]:[1 Média] ». Son action gratuite (2 Médias) fait gagner 1 carte au choix, dans la rangée ou la pioche, puis la ressource de son coin Revenus.
- **R13** **Xenolab** : pas d'action gratuite par manche ; chaque tuile active rend une action principale moins chère (lancer : 1 Crédit, scanner : 2 Énergies, rechercher : 4 Médias), puis passe sur sa face inactive jusqu'à votre prochaine trace de vie bleue, jaune ou rouge.
- **R14** **Futurespan Institute** : une seule carte préparée à la fois, hors de votre main ; le jeton avance de 15, 25, 35 ou 45 cases selon son coût (1 à 4 crédits : une carte à 0 crédit ne se prépare pas, elle est estompée dans la fenêtre) et apparaît sur la piste de score. La carte se joue gratuitement en action principale quand votre score atteint le jeton ; l'infobulle de cette action montre la carte sous son texte, et son nom dans l'historique montre la carte au survol. L'action gratuite (avancer le jeton de 3 cases) fait gagner 1 carte au choix, dans la rangée ou la pioche.
- **R15** **Cartes de l'extension** : 42 cartes (EXT.1 à EXT.42, planche en 3.8) sont mélangées au paquet principal. Leurs effets se lisent comme ceux du jeu de base ; les précisions suivantes s'appliquent.
- **R16** **Effets lus après les gains de la carte** : une carte qui fait atterrir, déplacer ou rechercher regarde le résultat une fois ses gains résolus. Atterrisseur Réutilisable (EXT.1 : planète, pas une lune, où se trouvait déjà un atterrisseur de n'importe quel joueur), Mission d'Entretien (EXT.5 : une de vos sondes voisine de la Terre) et Lanceur Réutilisable (EXT.14 : une sonde d'un autre joueur sur la Terre) reviennent alors en main au lieu d'être défaussées. Diffusion en Direct (EXT.6) marque un signal dans le secteur de la planète où la sonde s'est posée ; Ingénierie Itérative (EXT.15) donne une 2ᵉ fois le bonus de la tuile acquise ; Rendez-vous Spatial (EXT.38) rapporte 3 PV si une de vos sondes partage sa case avec une autre sonde. Le jeton Signal de Télescope James Clerk Maxwell (EXT.13) n'arrive qu'après son scan : il ne peut pas servir à ce scan.
- **R17** **Cartes à choix** : Satellites TDRS (EXT.2 : un symbole d'action gratuite, chaque carte de la main qui le porte est révélée et rapporte une fois ce gain), Couverture Médiatique Payante (EXT.17 : autant de crédits que voulu, 2 PV et 2 Médias chacun), Nouvelle Mission (EXT.19 : un de vos orbiteurs redevient une sonde sur la case de sa planète, hors limite de sondes), Mission Accomplie (EXT.20 : une carte non extraterrestre défaussée, son action gratuite 3 fois), Restructuration (EXT.28 : autant de cartes défaussées que voulu, chacune pour son revenu) et Mission Abandonnée (EXT.29 : une mission dont aucun cercle n'est recouvert revient en main, ses cercles sont retirés, 2 Données). Jouer une de ces cartes quand elle ne peut rien rapporter (pas d'orbiteur, pas de mission, aucune autre carte à défausser) demande confirmation, comme Meilleurs Panneaux Solaires (EXT.27) avec encore de l'énergie ou sans sonde dans l'espace.
- **R18** **Signaux sans donnée** : Satellite TESS (EXT.22) marque 2 signaux dans un même secteur où vous avez déjà au moins 3 signaux ; Satellite Pandora (EXT.37) en marque un dans chaque secteur où vous avez un signal. Aucune donnée n'est gagnée pour ces signaux ; sans secteur possible, ils sont perdus (l'historique le dit).
- **R19** **Missions et décomptes** : 3 couvertures (EXT.9) se comptent dans n'importe quels secteurs, un même secteur pouvant compter deux fois ; Étude des Exoplanètes (EXT.41) regarde vos signaux présents sur le plateau ; les planètes des cartes Fin de partie (EXT.31, EXT.39) ne comptent ni les lunes, ni la Terre ou Oumuamua. Lancement Retardé (EXT.33) se recouvre au moment de passer. Investissement du Secteur Privé (EXT.34) pioche ses cartes avant la réservation : une carte piochée peut être réservée.
- **R20** **Historique des agences** : écrit en phrases comme le reste (« joue l'action gratuite de "Stratus Core" et gagne … », « … grâce à "Sentinel Probe Network" »), le nom de l'agence entre guillemets montre sa face au survol. Sentinel Probe Network : une carte Alien jouée ne rend pas son action gratuite jouable ; comme pour Stratus Core, son action demande confirmation si son gain serait perdu (déplacement sans sonde, Médias à 10, Données à 6).

## 3. Glossaire

### 3.1 Symboles

{{glossaire}}

### 3.2 Cartes

{{cartes}}

### 3.3 Technologies

{{technologies}}

### 3.4 Objectifs

{{objectifs}}

### 3.5 Aliens

<!-- espece:Mascamites -->
#### Mascamites

![Plateau Mascamites](docs/images/aliens/mascamites.png)

- **R1** 7 jetons spécimen, mélangés à la découverte : 3 face cachée sur Jupiter, 3 sur Saturne, et le 7e face visible sur la 3e case de la piste bleue : sa récompense est le gain de cette case, gagné en y posant une trace.
- **R2** Certaines cartes permettent de **prélever un spécimen** sur Jupiter, Saturne ou leurs lunes : une fenêtre montre les spécimens restants de la planète et leur récompense, que le joueur voit ensuite seul dans l'infobulle des jetons (les autres joueurs ne les voient pas) ; le jeton choisi part dans une **capsule**, qui se déplace et se comporte comme une sonde : énergie ou déplacements gratuits (défausse d'une carte Déplacement, Observation IV…), coût de sortie d'un champ d'astéroïdes, Médias des cases, visites et missions déclenchées par un déplacement, signaux « dans un secteur où se trouve l'une de vos sondes » (carte 27…). Le spécimen d'une capsule n'est visible que par son propriétaire. Elle ne compte pas dans la limite de sondes et ne peut ni se mettre en orbite ni atterrir. Les robots simulent chaque spécimen et gardent la meilleure récompense.
- **R3** Une capsule arrivée sur la Terre (ou sur Mars pour ET.4) se réclame comme une mission : récompense de la carte plus celle du spécimen. L'historique annonce son arrivée (« déclenche une mission à recouvrir »), comme les autres missions.
- **R4** Une capsule ramenée à destination pose son spécimen sur la première case libre (sans bonus ni trace) de la piste bleue des Mascamites : sa récompense devient le gain de cette case. Une case de la piste bleue qui attend encore son spécimen est indisponible : on ne peut pas y poser de trace.
- **R5** D'autres cartes permettent de **consulter** un spécimen (gagner son bonus sans le retirer), choisi dans la même fenêtre.
- **R6** Pas d'emplacement infini.

{{symboles-espece:Mascamites}}

{{cartes-espece:Mascamites}}

<!-- espece:Anomalies -->
#### Anomalies

![Plateau Anomalies](docs/images/aliens/anomalies.png)

- **R1** 3 anomalies sont posées sur le disque D : dans le secteur de la Terre et à 3 secteurs de chaque côté. Chaque jeton montre une des deux faces de sa couleur, tirée au hasard.
- **R2** Quand une rotation amène la Terre sur une anomalie, le joueur dont le marqueur est le plus haut sur la piste de la couleur de l'anomalie reçoit sa récompense (affichée au centre du jeton). Si personne n'a de marqueur sur cette piste, personne ne gagne ; l'historique l'indique.
- **R3** Emplacement infini : 2 PV.

{{symboles-espece:Anomalies}}

{{cartes-espece:Anomalies}}

<!-- espece:Oumuamua -->
#### Oumuamua

![Plateau Oumuamua](docs/images/aliens/oumuamua.png)

- **R1** L'astéroïde entre dans le système solaire : c'est une **planète** (orbite et atterrissage possibles) avec son propre secteur de 3 signaux (1 PV, rien, 2 PV).
- **R2** Couvrir son secteur rapporte des **jetons** Oumuamua, dépensés sur la piste (25 PV pour 4 jetons sur la 1re case).
- **R3** Cartes qui défaussent des jetons : une fenêtre propose « Défausser 1 Token » ou d'y renoncer. *Échantillons d'Exofossiles* : 1 Donnée ; *Cartographie du Terrain* : 1 signal dans n'importe quel secteur ; *Adaptation des Sondes* : 2 Déplacements, autant de fois que voulu, puis 1 Atterrissage (en arrêtant, ou quand il n'y a plus de jeton). Les robots simulent la défausse et le renoncement et gardent le meilleur.
- **R4** *Visiteur Céleste* (2 PV par signal) et *Modification de Trajectoire* (1 jeton au premier signal) ne comptent que les signaux marqués sur Oumuamua pendant l'action de la carte.
- **R5** Emplacement infini : 6 PV pour 1 jeton.

{{symboles-espece:Oumuamua}}

{{cartes-espece:Oumuamua}}

<!-- espece:Centauriens -->
#### Centauriens

![Plateau Centauriens](docs/images/aliens/centauriens.png)

- **R1** À la découverte, chaque joueur pose un palier à son score + 15 PV : en l'atteignant, il choisit une **tuile Message** encore disponible (chaque tuile n'est prise qu'une fois ; s'il n'en reste plus, rien). Les 4 tuiles et leur récompense sont dans l'encart du symbole « Émission d'un message », plus bas.
- **R2** Les cartes Centauriens posent aussi un palier : en l'atteignant, l'effet **Réception** de la carte s'applique. Sur la carte, le symbole **+15** (marqueur sur son socle) rappelle ce palier, gain permanent de toutes les cartes Centauriens ; le panneau du bas indique « À réception du message », un chevron, puis ce qu'elle rapporte. Il n'y a rien à cliquer : la carte jouée reste devant le joueur, son étoile grise jusqu'au palier (son infobulle en donne le score). Une fois reçue, une carte « augmentez vos revenus » passe sous les revenus ; les autres sont défaussées (ce ne sont pas des missions).
- **R3** Piste : 15 PV pour 3 données ; emplacement infini : 6 PV pour 1 donnée (il faut avoir ces données pour y poser la trace ; l'infobulle de l'emplacement affiche « Coût » avant « Bonus »).

{{symboles-espece:Centauriens}}

{{cartes-espece:Centauriens}}

<!-- espece:Exertiens -->
#### Exertiens

![Plateau Exertiens](docs/images/aliens/exertiens.png)

- **R1** À la découverte, chaque joueur reçoit 3 cartes Exertiens (en plus des cartes des premiers marqueurs).
- **R2** Les cartes Exertiens ne sont pas en main : ni défaussées, ni réservées, ni jouées normalement. Chacune porte un DANGER et une condition de fin de partie.
- **R3** À la fin du tour qui révèle les Exertiens, chaque joueur qui a des marqueurs sur les emplacements de découverte peut **jouer tout de suite** une carte Exertien face cachée **par marqueur** (deux marqueurs : deux cartes, choisies dans la même fenêtre), ou y renoncer.
- **R4** Des **paliers Exertiens** apparaissent au meilleur score + 20 et + 40. À chaque palier, chaque joueur peut jouer une carte Exertien face cachée (une par palier) ; au **2e palier**, jouer sa carte coûte **1 crédit**. Sans crédit, « Prochain joueur » demande confirmation : le palier serait perdu.
- **R5** **Cartes cachées** : les cartes Exertiens des adversaires (en main ou jouées) restent face cachée jusqu'au décompte final, sur leur plateau comme dans l'infobulle ☣️ du plateau des Exertiens (deux piles par adversaire, cartes à jouer et cartes jouées, avec leur nombre ; les adversaires y sont côte à côte) ; leur nom n'apparaît pas dans l'historique quand ils les reçoivent. Leur danger n'y montre que celui de leurs marqueurs sur la piste, suivi de « + ? » s'ils ont joué une carte. Votre propre danger est complet.
- **R6** Les cases de la piste rapportent PV et ressources, mais ajoutent du **danger** (3, 3, 2, 2, 1). Pas d'emplacement infini.
- **R7** Fin de partie : les conditions des cartes jouées sont révélées (PV si remplies). Le joueur le plus exposé (somme du danger de ses cartes et de ses cases, ex aequo compris) perd **10 %** de son total, arrondi à l'inférieur. Aucune pénalité si personne n'a de danger.

{{symboles-espece:Exertiens}}

{{cartes-espece:Exertiens}}

<!-- espece:Glyphides -->
#### Glyphides

![Plateau Glyphides](docs/images/aliens/glyphides.png)

Espèce de l'extension Agences spatiales : elle n'est tirée que dans une partie avec l'extension.

- **R1** À la découverte, 35 **jetons Glyphe** (7 symboles en 5 exemplaires : lune, ampoule, triangle, carré, rond, étoile, nuage) sont posés face visible : un sur chacun des 8 secteurs, des 7 planètes autres que la Terre, des piles de technologies qui ont encore leur tuile 2 PV, et des 6 emplacements du plateau de l'espèce. Les autres forment une pile face cachée. Chaque jeton posé est dessiné en grand, avec une infobulle qui dit comment le récupérer : dans le coin droit du secteur, dans la case de la planète sur le système solaire (et en haut à droite de sa fenêtre), en bas à droite de la tuile de technologie (et dans ses gains immédiats), avec les gains de l'emplacement du plateau.
- **R2** On gagne un jeton en **couvrant** un secteur qui en porte un (le joueur qui le couvre), en mettant une sonde **en orbite** ou en **atterrissant** sur une planète qui en porte un (ses lunes comprises), en **recherchant** la technologie d'une pile qui en porte un, ou en marquant un emplacement du plateau qui en porte un. Un jeton pris n'est pas remplacé, sauf celui de l'emplacement infini (pioché dans la pile, tant qu'il en reste).
- **R3** Piste (bas vers haut) : 7 PV et le jeton de l'emplacement ; 3 PV et une carte Alien ; 2 PV et une carte Alien ; emplacement infini : son jeton.
- **R4** **Plateau Traduction** : 7 emplacements (4 en bas, 3 en haut), chacun avec une ressource tirée au sort ; un emplacement du haut s'ouvre quand les deux du bas sous lui sont occupés ; chaque symbole n'y figure qu'une fois. **Déchiffrer** (action gratuite) : poser un de ses jetons sur un emplacement libre et gagner sa ressource. Le symbole est alors déchiffré pour tous.
- **R5** Un symbole Glyphe sur une carte rapporte la ressource de l'emplacement où il est déchiffré, rien sinon (jamais de jeton). Il est dessiné sans écusson, dans le contour d'un emplacement du plateau Traduction : en partie, la ressource qu'il rapporte est dans son coin, ou un « ? » tant qu'il n'est pas déchiffré.
- **R6** Fin de partie : les jetons non posés forment des séries de symboles différents ; chaque série rapporte 1, 3, 5, 8, 11, 15 ou 20 PV pour 1 à 7 symboles.
- **R7** Fenêtres : une carte Glyphides à choix propose ses deux groupes de symboles ; un symbole non déchiffré est estompé. Le plateau Traduction se trouve au-dessus des pistes des Glyphides : l'infobulle d'un emplacement libre liste vos jetons qui peuvent y être déchiffrés (« Aucun glyphe disponible » sinon) ; cliquez sur l'un d'eux. Vos jetons, et ceux des autres joueurs avec les PV de leurs séries, sont dans l'infobulle du jeton à côté du nom des Glyphides.

{{symboles-espece:Glyphides}}

{{cartes-espece:Glyphides}}

<!-- espece:Amibe -->
#### Amibe

![Plateau Amibe](docs/images/aliens/amibe.png)

Espèce de l'extension Agences spatiales : elle n'est tirée que dans une partie avec l'extension.

- **R1** Le haut du plateau de l'Amibe est le **plateau des organites** : 6 emplacements sur un cercle extérieur, 3 sur un cercle intérieur, en 3 sections (rouge en bas à gauche, jaune en haut, bleue en bas à droite) de 2 emplacements extérieurs voisins et de l'emplacement intérieur en face.
- **R2** À la découverte, les 5 **organites** (2 PV, 4 PV, 1 Média, 1 Donnée, 1 carte piochée) sont mélangés et posés face visible sur les 2 emplacements extérieurs rouges, les 2 extérieurs jaunes et l'emplacement intérieur bleu.
- **R3** Pistes (première case marquée à la dernière, sans emplacement infini) : 1 PV, 1 carte Alien et le symbole Amibe ; 1 carte Alien et le symbole ; 1 PV et le symbole ; le symbole seul. Le **symbole Amibe de section** d'une case (trois cellules en triangle) rapporte les bonus de tous les organites de la section de sa couleur.
- **R4** Le **symbole Amibe d'une carte** (une seule cellule) rapporte le bonus d'un seul organite, au choix, de la section de sa couleur ; rien si la section est vide (le jeu prévient avant de jouer la carte).
- **R5** **Mutation** : chaque fois que des organites sont gagnés, ils avancent ensemble d'un emplacement dans le sens des flèches (horaire sur le cercle extérieur, antihoraire sur l'intérieur), en sautant les emplacements occupés par un organite qui ne bouge pas. Un organite reste sur son cercle mais peut changer de section.
- **R6** Survolez un emplacement du plateau des organites pour voir son bonus et comment le gagner, et une case de piste pour voir les ressources qu'elle rapporterait à cet instant.

{{symboles-espece:Amibe}}

{{cartes-espece:Amibe}}

<!-- espece:Arkhos -->
#### Arkhos

![Plateau Arkhos](docs/images/aliens/arkhos.png)

Espèce de l'extension Agences spatiales : elle n'est tirée que dans une partie avec l'extension.

- **R1** Le plateau d'Arkhos est un **vaisseau** : 3 colonnes (rouge, jaune, bleue) de 4 cases, une par **niveau de sécurité**, du niveau 0 en haut au niveau 3 en bas, rangées séparées par des pointillés, sans emplacement infini. Une trace d'une couleur peut aller sur n'importe quelle case libre de sa colonne dont le niveau vous est ouvert, même si les cases des niveaux inférieurs sont libres.
- **R2** Gains, les mêmes dans les trois colonnes : niveau 0, 2 PV et 1 exploration mineure ; niveau 1, 2 explorations mineures ; niveau 2, 5 PV et 1 exploration mineure ; niveau 3, 7 PV et 1 exploration mineure.
- **R3** **Cadenas** : une case de niveau N demande N cadenas, dessinés à gauche de sa rangée. Chaque carte Sécurité désactivée, de n'importe quelle couleur, vaut 1 cadenas, même une fois jouée ou défaussée : à chaque carte désactivée, le cadenas du haut de chaque rangée s'ouvre, puis le suivant. Pendant la pose d'une trace, une case verrouillée est grisée ; son infobulle dit quelles traces poser dans les emplacements excédentaires pour l'ouvrir. Le symbole Exploration gris, à côté du nom d'Arkhos, donne en infobulle les cadenas ouverts de chaque joueur.
- **R4** **Paquet Exploration** : 9 cartes, chacune avec une récompense mineure et une récompense majeure. À la découverte, elles sont mélangées : 4 sont mises de côté, cachées, et les 5 autres forment le paquet, face cachée. Une **exploration mineure** (ou **majeure**) révèle la carte du dessus, rapporte sa récompense mineure (ou majeure) et la pose sur la défausse, face visible. Paquet vide : les 9 cartes sont remélangées en un nouveau paquet de 5. Une sonde gagnée par une exploration majeure ignore la limite de sondes. Le paquet (nombre de cartes) et la défausse (pile avec son nombre de cartes, la dernière révélée dessus, toutes en infobulle) sont au-dessus du vaisseau ; l'historique nomme la carte révélée (montrée au survol) et dit si l'exploration est mineure ou majeure.
- **R5** À la découverte, chaque joueur reçoit 1 exploration mineure par marqueur qu'il a sur les 3 emplacements Découverte d'Arkhos (marqueurs excédentaires et neutres exclus), dans l'ordre du tour à partir du joueur qui l'a découverte. Arkhos ne donne pas de carte Alien de découverte.
- **R6** **Cartes Sécurité** : à la découverte, chaque joueur reçoit une carte de chaque couleur (rouge : Scan Extérieur, bleue : Manœuvre de Proximité, jaune : Entrée en Force), posée devant lui, hors de sa main ; le plateau d'Arkhos montre les vôtres face visible en tête de leur colonne, entre le paquet Exploration et les cases (celles des adversaires n'y sont pas) : une carte active est grisée sous un gros cadenas, l'emplacement d'une carte désactivée est vide.
- **R7** **Désactivation** : quand vous marquez un emplacement excédentaire (triangle) d'Arkhos découverte avec une trace d'une couleur, et que la carte Sécurité de cette couleur est encore devant vous, une fenêtre propose de la désactiver (ou de la laisser active) : elle vaut alors 1 cadenas et entre dans votre main.
- **R8** Une carte Sécurité en main compte dans la limite de la main et se joue comme une carte normale : son action gratuite (« Mineure ») donne 1 exploration mineure ; jouée en action principale pour 2 crédits, elle donne 1 exploration majeure.

{{symboles-espece:Arkhos}}

{{cartes-espece:Arkhos}}

### 3.6 Extension : Agences

{{agences}}

### 3.7 Extension : Démarrage rapide

{{demarrage-rapide}}

### 3.8 Extension : Cartes

{{cartes-extension}}

## 1. Option de l'extension et partie en 4 manches

- [x] 1.1 `Game.options.expansion`, `GameFactory.createGame` et `GameSetup.newGame` avec l'option ; liste explicite des espèces de base dans `createAlienBoards`, tirages de l'extension après ceux du jeu de base (test : même graine sans l'option = même partie qu'avant ; avec l'option, 6 espèces possibles)
- [x] 1.2 4 manches avec l'option : manche 2 à 5, piles de fin de manche 2 à 4, couverture 0, pas de ressources ni revenus de départ, 4 cartes en main ; relire ce qui suppose la manche 1 ou 5 manches (robots, aides au contexte) (tests)
- [x] 1.3 `SAVE_VERSION` 6 et migration 5 → 6 avec son test, états d'annulation compris
- [x] 1.4 Case « Extension Agences spatiales » dans Nouvelle partie (test de composant)
- [x] 1.5 Option à la création de salle, dans la liste et le salon (`GameRoom`, `protocol.ts`, serveur, `RemoteClient`) ; version mineure dans `package.json` (tests du protocole et de la salle)

## 2. Jeton Signal

- [x] 2.1 `Player.signalTokens`, `Bonus.signalToken`, lecture « Jeton Signal » dans `DataLoader`, gain par `processBonuses` (test)
- [x] 2.2 Interaction `USING_SIGNAL_TOKEN` (`InteractionChoices.spendSignalToken`) (skill `ajouter-interaction`), seulement pendant l'action Scanner, au plus 2 (tests : 2 jetons, pas de 3e, effet de carte sans jeton, renoncement, partie reçue intacte)
- [x] 2.3 Robots : `ROBOT_HANDLERS.USING_SIGNAL_TOKEN` (test)
- [x] 2.4 Interface : compteur sur le plateau joueur, choix pendant le scan, glossaire

## 3. Cartes Démarrage rapide, mise en place et neutres

- [x] 3.1 `DataLoader.loadQuickStart` : moitié haute (signaux d'une étoile, orbiteur, trace), moitié basse (bonus, revenu glissé) ; table des noms d'étoile ↔ secteurs (test du catalogue des 21 cartes)
- [x] 3.2 Poses de départ : signaux et orbiteur sans récompense, trace sur l'emplacement Découverte du plateau de droite avec son bonus (neutre : sans bonus) (tests)
- [x] 3.3 Marqueurs neutres : signaux (résolution, au plus 2, jamais couvrant, neutre 2e gardé en 1re position) et orbiteurs (premier orbiteur) (tests de la spec)
- [x] 3.4 Ajustement à 2 joueurs : 4 cartes révélées, moitiés hautes en neutre, défausse (test, partie à 3 sans neutre)
- [x] 3.5 Interaction `CHOOSING_SETUP` (une par joueur, hors tête de file, choix secrets dans `viewFor`) et `InteractionChoices.chooseSetup` ; `AgencySystem.resolveSetup` (Démarrage rapide, départ de l'agence, réservations une à une) ; passage à `PLAYING` (tests : choix incomplet refusé, ordre de résolution, réservations, partie reçue intacte)
- [x] 3.6 Robots : `ROBOT_HANDLERS.CHOOSING_SETUP` par simulation de la mise en place (test)
- [ ] 3.7 Interface : `SetupChoiceModal` (agences, Démarrage rapide, 4 cartes, neutres), choix en ligne simultanés (test de composant, test e2e d'une partie en ligne à deux avec l'extension)

## 4. Cadre des agences et skill `ajouter-agence`

- [x] 4.1 Modèle `Agency` et état `Player.agency` ; `DataLoader.loadAgencies` (`Départ`, `Revenus`, réservations, colonnes `Code passif` et `Code action`) (test du catalogue des agences : chaque code est traité)
- [x] 4.2 `AgencySystem` : `canUseFreeAction`, `useFreeAction`, crochets passifs ; commande `AGENCY_FREE_ACTION` ; réarmement aux revenus ; revenus de l'agence aux manches 3, 4, 5 (tests)
- [ ] 4.3 `AgencyFace` sur le plateau joueur (action gratuite cliquable, grisée avec sa raison), planche `{{agences}}` dans la documentation
- [ ] 4.4 Écrire `.claude/skills/ajouter-agence/SKILL.md` (codes du CSV, crochet ou action dans `AgencySystem`, commande ou interaction, robots, face, documentation, tests) à partir du cadre

## 5. Les 11 agences (chacune avec la skill `ajouter-agence`, test de sa capacité, de son action gratuite et d'un robot qui l'utilise)

- [x] 5.1 Orbital Dynamics (limite de sondes +1, déplacement de 2 sondes)
- [x] 5.2 Fenwick Research Center (recherche à 5 Médias, Média contre carte et son action gratuite)
- [x] 5.3 Stratus Core (actions gratuites des 3 cartes de la rangée)
- [x] 5.4 Deep Sky Survey (analyse sans énergie, échange main / rangée)
- [x] 5.5 Turing Systems (Média à la recherche informatique, amélioration empruntée pour le tour)
- [x] 5.6 Cosmos Strategy Group (emplacements Récompense par couleur de signal, pioche et libération)
- [x] 5.7 Sentinel Probe Network (signal au lancement, action gratuite d'une carte jouée ce tour)
- [x] 5.8 Mission Relay (Média par carte Mission, marqueur de départ sur le dernier emplacement de la tuile Missions, 2 Médias contre carte et ressource de revenu)
- [x] 5.9 Xenolab (3 tuiles : coût alternatif de lancement, scan, recherche ; réactivation par la trace de sa couleur ; drapeau `useXenolabTile`)
- [x] 5.10 Futurespan Institute (jeton, `PREPARE_CARD`, `PLAY_PREPARED_CARD`, avance de 3 cases contre une carte ; jeton sur la piste de score)
- [x] 5.11 Helion Assembly (emplacements Récompense par catégorie de technologie, technologie posée, réservation d'une carte de la main et libération)

## 6. Glyphides : modèle et mise en jeu

- [ ] 6.1 `AlienBoardType.GLYPHIDES`, `GlyphSymbol`, `GlyphState`, `Player.glyphs`, `Bonus.glyph`, `Bonus.glyphToken`, symboles dans `FreeActionType` ; `cloneGame` (test d'immutabilité)
- [ ] 6.2 Espèce dans `createSpecies` et cartes de `glyphides.csv` ; noms en suites de symboles de longueur variable (0 à 2 espaces), codés une lettre par symbole dans la colonne `Nom`
- [ ] 6.3 `SpeciesSystem.setupGlyphides` à la découverte (35 jetons, secteurs, planètes hors Terre, piles avec tuile 2 PV, 6 emplacements, pile ; plateau Traduction tiré) (tests, graine fixe)
- [ ] 6.4 `viewFor` masque l'ordre de la pile (test)

## 7. Glyphides : gains, déchiffrement, cartes, décompte

- [ ] 7.1 Gain des jetons : couverture, orbite et atterrissage (lunes comprises), recherche, emplacements du plateau (infini réapprovisionné, pile vide) (un test par source)
- [ ] 7.2 Action gratuite `DECIPHER_GLYPH` : `canDecipher`, `decipherGlyph` (tests de refus motivés et de gain)
- [ ] 7.3 Symboles des cartes dans `processBonuses`, avertissement de défausse sans effet (tests)
- [ ] 7.4 Codage de `glyphides.csv` (skill `modifier-carte`) : « A OU B », missions ET.3 à ET.10, fin de partie ET.1 et ET.9 ; test du catalogue et chaque carte jouée par un robot
- [ ] 7.5 Décompte « Jetons Glyphe » et cartes ET.1, ET.9 dans `ScoreManager` et l'écran de fin (tests des exemples de la spec)

## 8. Glyphides : robots et interface

- [ ] 8.1 Déchiffrer comme action gratuite candidate dans `AITurn` ; valeur des jetons dans `AIEvaluator` (tests)
- [ ] 8.2 Écussons SVG des 7 symboles et du dos (d'après la page 3 du livret), jeton Signal ; compteurs sur le plateau joueur
- [ ] 8.3 Jetons sur secteurs, planètes, piles de technologies, avec infobulles
- [ ] 8.4 `AlienBoardUI` : plateau des Glyphides et plateau Traduction cliquable
- [ ] 8.5 Faces de cartes avec les symboles Glyphe ; infobulle de la ressource d'un symbole ; composant `CardName` (nom en écussons) dans la face, les infobulles, les fenêtres de choix, le glossaire et l'historique (test de composant : aucune lettre du code affichée)

## 9. Robots : mesure

- [ ] 9.1 Actions candidates d'agence (action gratuite, tuile Xenolab, carte préparée Futurespan) dans `AITurn` ; valeur de l'action d'agence disponible dans `AIEvaluator` (tests)
- [ ] 9.2 `npm run bench:ai` (empreinte inchangée sans l'option, temps par étape avec), `npm run tune:ai -- levels` avec l'extension sur une cinquantaine de parties ; consigner dans `.claude/skills/mesurer-robots/resultats.md`

## 10. Tutoriel, documentation, skills, vérification

- [ ] 10.1 Chapitre `glyphides` dans `speciesChapters.ts` (mise en place de l'extension fixée), textes dans `tutoriel.md`, graine et impasses ; tests du tutoriel
- [ ] 10.2 `documentation.md` : option et partie en 4 manches (1.1, partie en ligne), fenêtre de mise en place (1.3), agences, Démarrage rapide, neutres, jeton Signal (règles et glossaire), section Glyphides de 3.5 avec `<!-- espece:Glyphides -->`, `{{symboles-espece:Glyphides}}`, `{{cartes-espece:Glyphides}}` ; captures (`SETI_DOC_SCREENSHOTS=1 npx playwright test docMenus`) ; `TutorialText.test` vert
- [ ] 10.3 Écrire `.claude/skills/ajouter-espece/SKILL.md` à partir des Glyphides (modèle, jetons et symboles, pistes, CSV et codage, mise en jeu, robots, plateau et glossaire, tutoriel, documentation, sauvegardes, tests)
- [ ] 10.4 Mettre à jour `.claude/rules/` (engine, game-rules, robots, ui, online) et CLAUDE.md (fichiers de cartes et d'agences, skills)
- [ ] 10.5 Vérification dans le navigateur : partie à 2 avec l'extension (neutres, choix de mise en place, agence, découverte des Glyphides en mode débogage)
- [ ] 10.6 `npm run check` et `npm run test:e2e` verts ; commits sur la branche `extension-agences-spatiales`

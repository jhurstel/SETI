## 1. Option de l'extension

- [ ] 1.1 `Game.options.expansion`, `GameFactory.createGame` et `GameSetup.newGame` avec l'option ; liste explicite des espèces de base dans `createAlienBoards` (test : même graine sans l'option = même partie qu'avant ; avec l'option, 6 espèces possibles)
- [ ] 1.2 `SAVE_VERSION` 6 et migration 5 → 6 (`signalTokens`, `glyphs`, `options` absent) avec son test, états d'annulation compris
- [ ] 1.3 Case « Extension Agences spatiales » dans Nouvelle partie (test de composant)
- [ ] 1.4 Option à la création de salle, dans la liste et le salon (`GameRoom`, `protocol.ts`, serveur, `RemoteClient`) ; version mineure dans `package.json` (tests du protocole et de la salle)

## 2. Jeton Signal

- [ ] 2.1 `Player.signalTokens`, `Bonus.signalToken`, lecture « Jeton Signal » dans `DataLoader`, gain par `processBonuses` (test)
- [ ] 2.2 Interaction `USING_SIGNAL_TOKEN` (skill `ajouter-interaction`) créée seulement par l'action Scanner, au plus 2 par action, rangée non réapprovisionnée avant la fin ; `InteractionChoices.useSignalToken` (tests : 2 jetons, pas de 3e, effet de carte sans jeton, renoncement, partie reçue intacte)
- [ ] 2.3 Robots : `ROBOT_HANDLERS.USING_SIGNAL_TOKEN` (test d'un robot qui couvre un secteur grâce au jeton)
- [ ] 2.4 Interface : compteur sur le plateau joueur, choix pendant le scan, icône dans le glossaire

## 3. Glyphides : modèle et mise en jeu

- [ ] 3.1 `AlienBoardType.GLYPHIDES`, `GlyphSymbol`, `GlyphState`, `Player.glyphs`, `Bonus.glyph` et `Bonus.glyphToken` ; `cloneGame` (test d'immutabilité)
- [ ] 3.2 Espèce dans `createSpecies` (pistes 7 PV + jeton, 3 PV + carte, 2 PV + carte, infini : jeton) et cartes de `glyphides.csv` avec noms provisoires
- [ ] 3.3 `SpeciesSystem.setupGlyphides` appelé à la découverte : 35 jetons, secteurs, planètes hors Terre, piles avec tuile 2 PV, 6 emplacements, pile face cachée ; plateau Traduction tiré entre les deux dispositions (bas et haut) (tests, graine fixe)
- [ ] 3.4 `viewFor` masque l'ordre de la pile face cachée (test)

## 4. Glyphides : gains, déchiffrement, cartes

- [ ] 4.1 Gain des jetons : couverture de secteur (gagnant), orbite et atterrissage (planète et lunes), recherche du dessus d'une pile, emplacements du plateau (infini réapprovisionné, pile vide) (un test par source)
- [ ] 4.2 Action gratuite `DECIPHER_GLYPH` : `canDecipher` (emplacement libre, haut ouvert, symbole unique, tour du joueur) et `decipherGlyph` (ressource gagnée, jeton Signal compris) ; commande dans `GameSession` (tests de refus motivés et de gain)
- [ ] 4.3 Symboles Glyphe des cartes dans `processBonuses` (déchiffré : ressource ; sinon rien et historique) et avertissement de défausse sans effet (tests)
- [ ] 4.4 Codage des colonnes `Gain` et `Contrainte` de `glyphides.csv` (skill `modifier-carte`) : choix « A OU B », missions déclenchables et conditionnelle ET.10, fin de partie ET.1 et ET.9 ; test du catalogue vert et chaque carte jouée par un robot
- [ ] 4.5 Décompte final : catégorie « Jetons Glyphe » (séries) et cartes ET.1, ET.9 dans `ScoreManager` et l'écran de fin (tests des exemples de la spec)

## 5. Glyphides : robots

- [ ] 5.1 Déchiffrer comme action gratuite candidate dans `AITurn` ; valeur des jetons Glyphe et Signal dans `AIEvaluator` (tests : le robot déchiffre ; décisions inchangées sans l'option)
- [ ] 5.2 Mesure : `npm run bench:ai` (empreinte inchangée sans l'option), `npm run tune:ai -- levels` avec l'extension sur une cinquantaine de parties ; consigner dans `.claude/skills/mesurer-robots/resultats.md`

## 6. Glyphides : interface

- [ ] 6.1 Icônes des 7 glyphes et du dos (SVG), jeton Signal ; compteurs sur le plateau joueur
- [ ] 6.2 Jetons dessinés sur secteurs, planètes, piles de technologies, avec infobulles
- [ ] 6.3 `AlienBoardUI` : plateau des Glyphides et plateau Traduction cliquable (choix du jeton puis de l'emplacement)
- [ ] 6.4 Faces de cartes (`CardFace`) avec les symboles Glyphe ; infobulle de la ressource d'un symbole
- [ ] 6.5 Vérification dans le navigateur (partie avec l'extension, découverte forcée en mode débogage)

## 7. Tutoriel, documentation, skill

- [ ] 7.1 Chapitre `glyphides` dans `speciesChapters.ts`, textes dans `tutoriel.md`, graine (`npm run tutorial:seed`) et impasses (`npm run tutorial:dead-ends`) ; tests du tutoriel
- [ ] 7.2 `documentation.md` : option de l'extension (1.1 Nouvelle partie, partie en ligne), jeton Signal (règles du scan, glossaire), section Glyphides de 3.5 avec `<!-- espece:Glyphides -->`, `{{symboles-espece:Glyphides}}`, `{{cartes-espece:Glyphides}}` ; `TutorialText.test` vert
- [ ] 7.3 Skill `.claude/skills/ajouter-espece/SKILL.md` : étapes d'ajout d'une espèce (modèle, jetons et symboles, pistes, CSV et codage, mise en jeu, robots, plateau et glossaire, tutoriel, documentation, sauvegardes, tests), à partir de ce qui a été fait pour les Glyphides
- [ ] 7.4 Mettre à jour `.claude/rules/` (game-rules, engine, ui) et CLAUDE.md si besoin
- [ ] 7.5 `npm run check` et `npm run test:e2e` verts ; commit sur la branche `extension-agences-spatiales`

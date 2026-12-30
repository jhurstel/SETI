## Context

L'Amibe est la deuxième espèce de l'extension, après les Glyphides, qui servent de modèle (skill `ajouter-espece`) : état propre de l'espèce (`Species.glyphs`), module pur des règles (`src/core/glyphs.ts`), mise en jeu dans `SpeciesSystem.discoverSpecies`, gain d'un emplacement de piste dans `SpeciesSystem.placeLifeTrace` (comme `takeBoardGlyph`), choix sur une carte par une interaction (`CHOOSING_GLYPH_GROUP`), plateau annexe dans `AlienBoardUI` (`TranslationBoard`). Les cartes de l'Amibe ne sont pas encore fournies : tout doit fonctionner avec une pioche vide, et le symbole de carte doit être prêt.

Règles retenues avec l'utilisateur (2026-12-04) : départ sur les 2 emplacements extérieurs rouges, les 2 extérieurs jaunes et l'intérieur bleu ; la « carte » des cases de piste est une carte Alien Amibe ; un organite qui mute libère sa place pour les autres ; tout sauf les cartes dans ce changement, chapitre du tutoriel compris.

## Goals / Non-Goals

**Goals :**
- Amibe jouable de bout en bout avec l'extension : tirage, découverte, pistes, organites, mutation, robots, interface, tutoriel, documentation.
- Symbole Amibe de carte lu dans le CSV (récompense et gain immédiat) et dessiné, avec son choix d'organite, pour que les cartes s'ajoutent ensuite sans code.
- Jeu de base inchangé (empreinte du banc des robots).

**Non-Goals :**
- Les cartes Alien de l'Amibe (CSV, numéros `ET.n`, plage de `cardSpecies.ts`) : changement suivant.
- Réglage SPSA des poids propres à l'extension.

## Decisions

### Modèle
- `AlienBoardType.AMIBE = "Amibe"`, ajouté à `EXPANSION_SPECIES` (après les Glyphides) ; créé par `GameFactory.createSpecies` avec l'option seulement.
- État de l'espèce : `Species.amoeba?: { slots: (Organelle | null)[] }`, 9 emplacements indexés : 0 à 5 le cercle extérieur dans le sens horaire en partant du haut, 6 à 8 le cercle intérieur. Un organite : `{ id, bonus }` (bonus 2 PV, 4 PV, 1 Média, 1 Donnée, 1 carte piochée). Champ facultatif d'une espèce : pas de migration des sauvegardes.
- Géométrie et règles pures dans `src/core/amoeba.ts` : section de chaque emplacement (jaune : extérieurs 0 et 1 et intérieur 6 ; bleue : extérieurs 2 et 3 et intérieur 7 ; rouge : extérieurs 4 et 5 et intérieur 8, l'intérieur placé face à sa section), emplacement suivant de chaque cercle (extérieur `i → (i+1) mod 6`, horaire ; intérieur `6 → 8 → 7 → 6`, antihoraire), emplacements de départ (extérieurs 4, 5, 0, 1 et intérieur 7), organites d'une section, et `mutate(slots, moving)`.
- Mutation : on retire d'abord tous les organites qui bougent, puis chacun cherche, dans le sens de son cercle à partir de l'emplacement suivant, le premier emplacement libre (ni occupé par un organite immobile, ni déjà pris par un autre organite qui bouge, traité dans l'ordre des emplacements d'origine). Un cercle plein d'organites qui bougent tous : chacun prend la place du suivant. Ce traitement rend le déplacement simultané et déterministe.
- `Bonus.amoebaSection?: AmoebaColor` (case de piste : tous les organites de la section) et `Bonus.amoeba?: { color, amount }[]` (carte : un organite au choix par symbole). Le CSV écrit « 1 Amibe rouge » (gain immédiat) et `amibe_rouge:1` dans les récompenses de mission (`CardSystem.parseRewards`).

### Règles
- Découverte : `SpeciesSystem.setupAmoeba` mélange les 5 organites par `ResourceSystem.shuffle` (hasard à graine) et les pose sur les 5 emplacements de départ.
- Pistes : `fixedSlots` de 4 cases par couleur, sans `infiniteSlots` (`hasInfiniteSlot` faux, comme les Mascamites et Exertiens) : `{ pv: 1, speciesCard: 1, amoebaSection }`, `{ speciesCard: 1, amoebaSection }`, `{ pv: 1, amoebaSection }`, `{ amoebaSection }`. L'ordre de la piste est celui des autres espèces (la première case marquée est la rangée 1 décrite par l'utilisateur).
- Gain d'une case : dans `SpeciesSystem.placeLifeTrace`, avant `processBonuses`, les bonus des organites de la section sont ajoutés aux gains de la case, puis ces organites mutent (`takeSectionOrganelles`, comme `takeBoardGlyph`). Le message d'historique nomme les bonus et « les organites mutent ».
- Symbole de carte : `ResourceSystem.processBonuses` traite `bonus.amoeba` : section vide → rien (note d'historique) ; un organite → gain direct puis mutation ; plusieurs → interaction `CHOOSING_ORGANELLE { color, organelleIds, playerId, sequenceId }` (skill `ajouter-interaction` : registre, `InteractionChoices.chooseOrganelle`, `CHOICE_HANDLERS`, `ROBOT_HANDLERS`). Avant de jouer une carte dont un symbole ne rapporterait rien, `ResourceSystem` donne un avertissement, comme pour un glyphe non déchiffré.
- Pioche de l'espèce vide : `processBonuses` ne crée pas `ACQUIRING_ALIEN_CARD` quand la pioche et la rangée de l'espèce sont vides (note « plus de carte Alien ») ; règle générale, utile tant que l'Amibe n'a pas de cartes.
- Aucune information cachée : rien à masquer dans `viewFor`.

### Robots
- Choix de l'organite : par simulation de chaque option, comme les autres choix d'`AIController`.
- Valeur d'une case : les robots simulent déjà la pose de la trace, organites compris (même opération) ; aucun nouveau poids. La mutation est prise en compte par la simulation.

### Interface
- `AmoebaBoard` dans `AlienBoardUI`, au-dessus des pistes : deux cercles en SVG, les 9 emplacements à la couleur de leur section, flèches de mutation sur chaque cercle, organites dessinés en grand (bonus dans un jeton rond), infobulle « Organite : bonus — marquer une case de la section … pour le gagner » ; panneau gardé ouvert pour les infobulles interactives.
- Gains des cases : le symbole Amibe d'une case (`AmoebaSectionIcon` de la couleur) dans le badge des gains, et dans l'infobulle de la case les bonus des organites de la section à ce moment.
- Symbole de carte : `BonusIcons` dessine `bonus.amoeba` (symbole Amibe de la couleur), `IMMEDIATE` de `cardFaceModel.ts` lit le gain ; fenêtre `OrganelleChoiceModal` (`ChoiceModal`) ; historique : motif des organites et du symbole ; glossaire `SPECIES_SYMBOLS`.

## Risks / Trade-offs

- [Tirage changé avec l'extension : une même graine ne redonne plus la même partie de l'extension] → les sauvegardes gardent leurs espèces ; tests et graines du tutoriel avec l'extension (`tutorial:seed`, chapitre des Glyphides) revérifiés.
- [Pioche vide tant que les cartes manquent] → cases à carte Alien sans carte, notées dans l'historique ; règle générale testée.
- [Collisions de la mutation] → traitement déterministe décrit ci-dessus, avec un test par cas (suivant libre, immobile sauté, voisins qui bougent, cercle plein).

## Migration Plan

Pas de migration des sauvegardes (champ facultatif de l'espèce). Protocole en ligne : version mineure suivante, avec la prochaine version publiée. Sans l'option, aucun changement.

## Open Questions

- Ordre des rangées : confirmé par l'utilisateur (2026-12-04), la rangée 1 est la première case marquée.
- Couleur et dessin exacts du symbole Amibe (fiche de l'espèce) : dessin provisoire à valider à la relecture visuelle.

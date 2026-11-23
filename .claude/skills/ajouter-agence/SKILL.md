---
name: ajouter-agence
description: Ajouter ou modifier une agence de l'extension « Agences spatiales » de SETI (ligne de public/agencies/agencies_ext1.csv, codes de capacité passive et d'action gratuite, AgencySystem, coûts d'agencyRules, robots, face sur le plateau, documentation, tests). À utiliser pour corriger une agence ou en ajouter une.
---

# Ajouter ou modifier une agence

Rappels : les agences n'existent qu'avec l'option de partie de l'extension (`core/expansion.ts`, `isExpansion`). Une agence remplace la carte Revenus de départ : ressources de départ, réservations de revenus, revenus des manches 3 à 5, une capacité passive et une action gratuite **une fois par manche** (réarmée aux revenus). Spec : `openspec/specs/space-agencies/spec.md` (après archivage du changement). Règle à vérifier dans le livret de l'extension (`public/docs/`, images seulement : le lire en rendant les pages avec pymupdf).

## Données

- `public/agencies/agencies_ext1.csv` (`;`, UTF-8 avec BOM) : `Id;Nom;Texte;Départ;Revenus;Passif;Action gratuite;Code passif;Code action`.
- `Départ` et `Revenus` : liste `3 Médias + 2 Crédits + 1 Pioche + 1 Jeton signal + 2 Réservations` (+ `1 Jeton Futurespan`), lue par `parseResources` (`src/core/expansionData.ts`). Toute partie non reconnue est une erreur (`DataLoader.loadExpansion` la signale, `test/ExpansionData.test.ts` exige zéro erreur).
- `Passif` et `Action gratuite` : textes affichés tels quels (face de l'agence, documentation).
- `Code passif` / `Code action` : `TYPE:param:param + TYPE` (`parseEffects`). Codes connus : `AgencySystem.PASSIVE_CODES` et `AgencySystem.ACTION_CODES` ; `test/Agencies.test.ts` vérifie que chaque code du CSV y figure.

## Si les codes existent déjà

1. Modifier ou ajouter la ligne du CSV (numéro = `Id`, identifiant `agency-<Id>`).
2. Couleur du bandeau dans `AGENCY_COLORS` (`src/ui/components/AgencyFace.tsx`).
3. `npx jest test/ExpansionData.test.ts test/Agencies.test.ts`.

## Si la capacité ou l'action est nouvelle

1. **Code** : l'ajouter à `PASSIVE_CODES` ou `ACTION_CODES` (`src/systems/AgencySystem.ts`).
2. **Règle** (toujours dans le moteur) :
   - coût d'une action principale ou limite simple : `src/core/agencyRules.ts` (`actionCost`, `probeLimitBonus`, `hasTechAbility`), lu par les systèmes, les robots et l'interface ;
   - réaction à un événement : un crochet d'`AgencySystem` appelé par le système de l'événement (`onResearch` par `TechnologySystem.acquireTechnology`, `onPlayCard` par `PlayCardAction`, `launchSignal` par `ProbeSystem.launchProbe`, `onLifeTrace` par `SpeciesSystem.placeLifeTrace`, `rearmActions` et `endTurn` par `TurnManager`) ; un nouveau crochet suit le même schéma (bonus rendu, appliqué par `ResourceSystem.processBonuses`, texte dans l'historique) ;
   - action gratuite : un cas dans `canUseAction` (refus motivé, en français) et dans `applyAction` (`AgencySystem`). Un paramètre choisi par le joueur (carte, technologie) passe par `AgencyActionParams` et `actionChoice` ; une suite à choix (déplacement, réservation) se renvoie en interaction (`newPendingInteractions`) ;
   - état propre (tuiles, jeton, emplacements) : champ d'`AgencyState` (`src/core/model/agencies.ts`), état de départ dans `AgencySystem.initialState`, mise en place particulière dans `resolveSetup` ;
   - action principale nouvelle (comme la carte préparée de Futurespan) : commande dans `src/session/commands.ts` et cas dans `GameSession.apply`.
   `AgencySystem` est dans le groupe des systèmes mutuellement récursifs admis par `tools/check-cycles.mjs` ; une règle pure va dans `core/agencyRules.ts`.
3. **Robots** : mêmes opérations que le joueur. L'action gratuite est déjà candidate (`AITurn.agencyActionOptions`, une option par paramètre permis) ; une action principale nouvelle s'ajoute à `AIBehavior.listMainActions` (et `AIDecision` dans `core/model/ai.ts`, `AITurn.playMainAction`) ; un état qui compte pour l'évaluation se pèse dans `AIEvaluator` (poids `EXPANSION_WEIGHTS`).
4. **Interface** : `src/ui/player/PlayerAgency.tsx` (action cliquable, fenêtre de choix des paramètres, tuiles et jetons propres), face `AgencyFace`, piste de score (`ObjectiveBoardUI`) si l'agence y pose un jeton. Aucune règle dans un handler : une commande (`onCommand`).
5. **Sauvegardes** : un champ d'état nouveau et incompatible demande `SAVE_VERSION` + migration (`src/core/GamePersistence.ts`).

## Tests (`test/Agencies.test.ts`, partie réelle par `agencyGame(numéro)`)

- la capacité (avant / après, partie reçue intacte) et ses refus avec leur raison ;
- l'action gratuite par la session (`AGENCY_ACTION`), une fois par manche ;
- un robot qui l'utilise (options de `AITurn` ou parties de `test/ExpansionRobotGame.test.ts`) ;
- composant si l'interface change (`test/components/PlayerAgency.test.tsx`).

## Documentation

Planche `{{agences}}` (`AgencyGlossary`, `src/ui/components/CardGlossary.tsx`) dans `public/docs/documentation.md` : rien à faire pour une agence de plus ; règle particulière → section des agences. Puis `npm run check` et `npm run test:coverage`.

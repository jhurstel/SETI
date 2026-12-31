---
paths:
  - "src/core/GamePersistence.ts"
  - "src/core/model/**"
  - "src/core/version.ts"
  - "src/core/trace.ts"
  - "src/ui/hooks/useAutosave.ts"
  - "server/RoomStore.ts"
---

# Persistance, version, traces

- **Persistance** : `GamePersistence` (pur) + `useAutosave` (`localStorage['seti_autosave']`, écriture différée de 500 ms, immédiate si la page est quittée) + export/import JSON dans `SettingsModal`. Les sauvegardes portent `saveVersion` : tout changement incompatible du modèle incrémente `SAVE_VERSION` et ajoute une migration dans `MIGRATIONS` (appliquée aussi aux états d'annulation du journal). Une sauvegarde plus récente que le jeu est refusée (`SaveVersionError`). Elle enregistre aussi l'état du générateur aléatoire (`rngState`), rétabli au chargement.
- **Version** : `GAME_VERSION` (`core/version.ts`) = version de `package.json` (vérifié par `test/Version.test.ts`), affichée dans le menu et la documentation avec le commit du build (`__BUILD_COMMIT__`, injecté par Vite). Le serveur refuse un client d'une autre version mineure. L'augmenter à chaque version publiée (skill `publier-version`).
- **Traces** : le moteur, les robots et la session n'appellent jamais `console` directement, mais `trace.info/warn/error` (`core/trace.ts`) : `[AI]` décisions des robots et `[Game]` action exécutée (info), passe forcée ou action impossible d'un robot (warn), erreurs de chargement des cartes ou de la session (error). Niveau `warn` par défaut (serveur, tests, version publiée) ; `info` en développement (`main.tsx` et `ai/aiWorker.ts`, d'après `__DEBUG_TOOLS__`). L'interface et le serveur gardent `console` pour leurs propres messages ; `core/Logger.ts` est le journal de partie, pas la console.

## Formats de sauvegarde

Le détail de chaque format est en tête de `GamePersistence.ts` (à compléter avec chaque migration, `MIGRATIONS[v]` : v → v + 1) :

- 1 : sans numéro de version (paliers Centauriens en simples scores)
- 2 : paliers Centauriens en marqueurs `{ id, score, … }`
- 3 : effets des cartes Oumuamua à jetons et à signal lus comme effets de la carte
- 4 : bonus de carte des tuiles Technologie au choix (`anycard`)
- 5 : signal d'ET.14 dans le secteur de la prochaine anomalie (`NEXT_ANOMALY`)
- 6 : jetons Signal et Glyphe des joueurs (`signalTokens`, `glyphs`)

---
paths:
  - "server/**"
  - "src/session/GameRoom.ts"
  - "src/session/protocol.ts"
  - "src/session/RemoteClient.ts"
  - "src/session/PlayerView.ts"
  - "src/ui/hooks/useOnlineSession.ts"
  - "src/ui/modals/OnlineModal.tsx"
  - "src/ui/serverUrl.ts"
  - "render.yaml"
  - "netlify.toml"
  - "test/{GameRoom,GameServer,RemoteClient,RobotPool,ServerLimits,RoomList,OnlineUndo}*.test.ts"
---

# Jeu en ligne et hébergement

Spec : `openspec/specs/online-play/spec.md`. Protocole : `session/protocol.ts` (messages JSON client → serveur `create`, `join`, `resume`, `command`, `undo`, `ping` ; serveur → client `welcome` (code, jeton, joueur), `state` (vue, historique filtré, annulations possibles), `notification`, `error`, `ack { requestId, error? }` envoyé après l'état qui découle de la commande, `pong`). Le client envoie `ping` toutes les 25 s et tient la connexion pour coupée après 50 s sans nouvelles. `GET /health` : version et nombre de salles.

## Serveur et salles

- **Jeu à distance** : `GameRoom` (pur, `test/GameRoom.test.ts`) tient la partie d'une salle et passe par `GameSession` ; `server/GameServer.ts` (WebSocket `ws`, `test/GameServer.test.ts` avec de vrais clients) gère les connexions, le rythme des robots (1,5 s), l'enregistrement des salles et les vues (`viewFor`, `viewEntries`). `server/` : `GameServer` (ws, salles, robots, fichiers), `RobotPool` + `robotWorker` (robots dans des worker_threads) ; `build/` et `data/` ignorés. Les cartes y sont lues sur disque (`DataLoader.setReader`).
- **Robots du serveur** : `GameRoom.robotStep(computer)` (asynchrone) fait calculer l'étape par un `RobotComputer` (`ai/robotCompute`) : sur place par défaut (tests), dans des `worker_threads` en production (`server/RobotPool.ts`, fil `server/robotWorker.ts` compilé par `server:build`, `ROBOT_THREADS` fils, 2 par défaut ; un fil qui tombe est remplacé et l'étape calculée sur place, `test/RobotPool.test.ts`) ; une étape dont la partie a changé pendant le calcul est abandonnée (`stale`) et recalculée ; une seule étape en calcul par salle (`GameServer.computing`). Plusieurs salles créent leur partie en même temps sans se gêner (voir Hasard dans `.claude/rules/engine.md`).
- **Premier joueur** tiré au hasard (le message `create` accepte un `firstPlayer`, gardé par la sauvegarde de la salle, que l'interface n'envoie plus).
- **Purge** : salles purgées après inactivité (`GameRoom.updatedAt`, `touch`, `isExpired`, `ROOM_EXPIRY` : terminée 6 h, salon 24 h, en cours 7 jours ; `GameServer.purge` au démarrage et toutes les heures, en mémoire et sur disque, jamais avec un joueur connecté) ; créations limitées (`maxRooms` 200, `createLimit` 5 par adresse IP en 10 min ; `test/ServerLimits.test.ts`). Adresse IP : `clientAddress` (dernière valeur de `X-Forwarded-For`, jamais la première que le client choisit, ou l'en-tête `CLIENT_IP_HEADER`, à vérifier sur Render). Connexions limitées (`maxConnectionsPerAddress` 20 par adresse, fermeture 4029) et débit par connexion (`messageRate` 40 d'affilée, 10/s, fermeture 4008).
- **Liste des salles** : `GameRoom.summary`, `GameServer.listRooms`, `GET /rooms` (CORS des origines autorisées, `test/RoomList.test.ts`), lue par l'onglet Rejoindre.
- **Annulation en ligne** (`GameRoom.undo`, message `undo`, `test/OnlineUndo.test.ts`, `test/UndoAudit.test.ts`) : seulement les commandes du joueur pendant son tour en cours, tant que personne d'autre n'a joué (points d'annulation en mémoire, effacés par la commande d'un autre joueur, une étape de robot ou la fin du tour). **Barrière d'information** : une commande qui révèle une information cachée à un joueur humain (`session/Revelation.ts`, `revealedTo` : nouvel élément connu dans sa vue `viewFor`, sauf une carte que l'auteur montre de sa main, ou tirage au hasard) efface les points sans en ajouter ; `undoFor` renvoie alors `reason` (`UndoAvailability.reason`, ↩ grisé). « Annuler » part du dernier point (une commande, même sans entrée d'historique) et remonte par séquences partagées (celles des entrées et de l'interaction laissée ouverte). Le jeu local n'utilise pas le serveur.
- **Versions** : le serveur refuse un client d'une autre version mineure (`isCompatibleVersion`, `protocol.ts`).
- Lancement local : `npm run server` (server:build esbuild → `server/build`, puis server:start ; `PORT=8787`, `SETI_DATA_DIR=server/data`, `ALLOWED_ORIGINS`, `ROBOT_THREADS=2`).

## Client

- `session/RemoteClient.ts` (pur, `test/RemoteClient.test.ts` contre le vrai serveur : commandes et annulations avec accusé de réception `ack`, reconnexion automatique par le jeton, battement de cœur `ping`/`pong` qui détecte une connexion muette, `reconnectNow` au retour du réseau ou de la page, place perdue oubliée) ; `ui/hooks/useOnlineSession.ts` (place gardée dans `localStorage['seti_online']`), `ui/modals/OnlineModal.tsx` (créer, rejoindre, salon).
- **Réveil du serveur** (`ui/serverWake.ts`, `test/ServerWake.test.ts`, `test/components/OnlineWake.test.tsx`) : `BoardUI` appelle une fois `GET /health` à son montage (`wakeServer`, `no-cors` car `/health` n'a pas d'en-têtes CORS ; `healthUrl` dans `protocol.ts`) ; l'onglet Rejoindre et l'écran de connexion affichent « Réveil du serveur… (N s) » puis, après 2 min (`WAKE_TIMEOUT_MS`, comme `maxRetryTime`), « Serveur injoignable ».
- Adresse du serveur : `__SERVER_URL__` injecté par Vite depuis `VITE_SERVER_URL` (en développement `ws://localhost:8787`), lu par `ui/serverUrl.ts` ; vide, le bouton « Partie en ligne » n'apparaît pas.
- Comportement de `BoardUI` en ligne (`run` asynchrone, `game`/`realGame`, attente, annulation par le serveur) : `.claude/rules/ui.md`. La partie solo (autosave) n'est jamais touchée par le jeu en ligne.

## Hébergement

- **Interface (Netlify, offre gratuite)** : https://my-seti.netlify.app (origine autorisée par le serveur, `ALLOWED_ORIGINS` dans `render.yaml`) ; site statique, `netlify.toml` (`npm run build`, publie `dist/`). Rien de plus à faire pour le jeu solo. Netlify ne peut pas héberger le serveur WebSocket (fonctions de courte durée). Pour le jeu en ligne, définir `VITE_SERVER_URL=wss://…` (adresse du serveur, en `wss://` car le site est en HTTPS) dans les variables d'environnement de Netlify. Offre gratuite : environ 300 crédits par mois (environ 10 crédits par Go de bande passante, comptes créés depuis septembre 2025 ; 100 Go par mois pour les plus anciens) ; les PDF de `public/docs` (52 Mo) ne se téléchargent qu'au clic.
- **Serveur (Render, offre gratuite, choisi)** : `render.yaml` (Blueprint : `npm ci && npm run server:build`, `npm run server:start`, `/health`, `ALLOWED_ORIGINS=https://my-seti.netlify.app`). WebSocket pris en charge ; le service s'endort après 15 min sans trafic (HTTP ou message WebSocket) et met environ 1 min à se réveiller. **Gardé éveillé** par `.github/workflows/keep-awake.yml` (GitHub Actions, `curl` sur `/health` toutes les 10 min, lancement manuel possible ; séparé de la CI). Un service éveillé en permanence consomme les 750 h gratuites du mois : un seul service gratuit sur le compte, sinon limiter le cron aux heures de jeu. GitHub peut retarder les exécutions planifiées (et les désactive après 60 jours sans commit) : le pré-réveil du client couvre les trous ; repli possible : cron-job.org ou UptimeRobot sur la même adresse. **Disque non conservé** : les salles enregistrées sont perdues à chaque redémarrage ou redéploiement (Render peut redémarrer à tout moment) ; accepté pour l'instant. Pour des parties durables : disque persistant payant, ou enregistrer les salles dans une base gratuite (remplacer l'écriture des salles de `GameServer`).
- **Extension** : le message `create` porte `expansion` (gardé par la salle et sa sauvegarde, montré dans la liste et le salon) ; la mise en place des agences se fait par la commande `SETUP_CHOICE` de chaque joueur, en même temps (choix cachés aux autres par `viewFor`).

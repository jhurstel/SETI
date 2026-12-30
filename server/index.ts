import * as os from 'os';
import * as path from 'path';
import { GameServer } from './GameServer';
import { RobotPool } from './RobotPool';
import { roomStoreFromEnv } from './RoomStore';
import { GAME_VERSION } from '../src/core/version';

/**
 * Serveur du jeu à distance : `npm run server`. Variables : PORT (8787 par défaut), SETI_DATA_DIR (server/data par
 * défaut, où chaque salle est enregistrée), UPSTASH_REDIS_REST_URL et UPSTASH_REDIS_REST_TOKEN (base Redis où les
 * salles sont enregistrées à la place du disque), ALLOWED_ORIGINS (origines des pages autorisées, séparées par des virgules ;
 * vide : toutes), CLIENT_IP_HEADER (en-tête du proxy portant l'adresse du client ; vide : X-Forwarded-For), ROBOT_THREADS (fils de calcul des robots, 2 par défaut, au plus le nombre de processeurs).
 */
// Compilé dans server/build/index.js : la racine du projet est deux dossiers au-dessus
const root = path.resolve(__dirname, '..', '..');
const port = Number(process.env.PORT) || 8787;
// Robots calculés dans des fils séparés (server/build/robotWorker.js, compilé avec index.js)
const threads = Math.max(1, Math.min(Number(process.env.ROBOT_THREADS) || 2, os.availableParallelism()));
const server = new GameServer({
  publicDir: path.join(root, 'public'),
  store: roomStoreFromEnv(process.env, process.env.SETI_DATA_DIR || path.join(root, 'server', 'data')),
  allowedOrigins: (process.env.ALLOWED_ORIGINS || '').split(',').map(origin => origin.trim()).filter(Boolean),
  clientIpHeader: process.env.CLIENT_IP_HEADER || undefined,
  robots: new RobotPool(path.join(__dirname, 'robotWorker.js'), threads),
});

server.listen(port).then(actual => {
  console.log(`[Serveur] SETI ${GAME_VERSION} : ws://localhost:${actual} (${server.rooms.size} salle(s) reprise(s), ${threads} fil(s) pour les robots)`);
});

const stop = () => server.close().then(() => process.exit(0));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

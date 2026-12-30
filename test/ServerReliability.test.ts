import * as fs from 'fs';
import * as http from 'http';
import { AddressInfo } from 'net';
import * as os from 'os';
import * as path from 'path';
import { WebSocket } from 'ws';
import { GameServer, GameServerOptions } from '../server/GameServer';
import { FileRoomStore, RedisRoomStore, RoomStore, roomStoreFromEnv } from '../server/RoomStore';
import { GameRoom, SavedRoom } from '../src/session/GameRoom';
import { RemoteClient, SocketLike } from '../src/session/RemoteClient';
import { GamePhase } from '../src/core/types';
import { GAME_VERSION } from '../src/core/version';
import { TEST_SEED } from './helpers/gameFixture';

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const SOLO = [{ type: 'human' as const }, { type: 'robot' as const, aiDifficulty: 'EASY' as const }];
const DUO = [{ type: 'human' as const }, { type: 'human' as const }];
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
async function until(done: () => boolean) {
  for (let i = 0; i < 300 && !done(); i++) await wait(10);
  expect(done()).toBe(true);
}

/** Faux Redis (API REST d'Upstash) : la table des salles en mémoire, pannes sur demande */
async function fakeRedis() {
  const hash = new Map<string, string>();
  const calls: string[] = [];
  const state = { failures: 0 };
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const answer = (status: number, value: unknown) => { res.writeHead(status); res.end(JSON.stringify(value)); };
      if (req.headers.authorization !== 'Bearer secret') return answer(401, { error: 'WRONGPASS' });
      const [name, , ...args] = JSON.parse(body) as string[];
      calls.push(name);
      if (state.failures > 0) { state.failures--; return answer(500, { error: 'panne' }); }
      if (name === 'HKEYS') return answer(200, { result: [...hash.keys()] });
      if (name === 'HMGET') return answer(200, { result: args.map(code => hash.get(code) ?? null) });
      if (name === 'HGET') return answer(200, { result: hash.get(args[0]) ?? null });
      if (name === 'HSET') { hash.set(args[0], args[1]); return answer(200, { result: 1 }); }
      hash.delete(args[0]);
      return answer(200, { result: 1 });
    });
  });
  await new Promise<void>(resolve => server.listen(0, resolve));
  return {
    hash, calls, state,
    url: `http://localhost:${(server.address() as AddressInfo).port}`,
    close: () => new Promise<void>(resolve => { server.closeAllConnections(); server.close(() => resolve()); }),
  };
}

let dir: string;
let errorSpy: jest.SpyInstance;
let warnSpy: jest.SpyInstance;
let logSpy: jest.SpyInstance;
const servers: GameServer[] = [];
const clients: RemoteClient[] = [];

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seti-reliability-'));
  errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
  logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(async () => {
  clients.splice(0).forEach(client => client.close());
  await Promise.all(servers.splice(0).map(server => server.close()));
  fs.rmSync(dir, { recursive: true, force: true });
  [errorSpy, warnSpy, logSpy].forEach(spy => spy.mockRestore());
});

async function start(options: Partial<GameServerOptions> = {}) {
  const server = new GameServer({ publicDir: PUBLIC_DIR, robotDelay: 0, seed: TEST_SEED, ...options });
  servers.push(server);
  return { server, port: await server.listen(0) };
}

function makeClient(port: number) {
  const client = new RemoteClient(`ws://localhost:${port}`, url => new WebSocket(url) as unknown as SocketLike, { onState: () => {}, heartbeat: 0 });
  clients.push(client);
  return client;
}

describe('serveur : une connexion fautive n\'arrête pas les parties', () => {
  test('message trop gros : cette connexion est fermée, le serveur et les autres joueurs continuent', async () => {
    const { server, port } = await start();
    const seat = await makeClient(port).create('Alice', DUO);
    const bad = new WebSocket(`ws://localhost:${port}`);
    bad.on('error', () => {});
    await new Promise(resolve => bad.on('open', resolve));
    const closed = new Promise<number>(resolve => bad.on('close', resolve));
    bad.send('x'.repeat(70 * 1024));
    expect(await closed).toBe(1009);
    await until(() => warnSpy.mock.calls.length > 0);
    expect(server.rooms.has(seat.code)).toBe(true);
    await expect(makeClient(port).join(seat.code, 'Bob')).resolves.toMatchObject({ code: seat.code });
  });

  test('état compressé pour les clients qui l\'acceptent, message décompressé trop gros refusé', async () => {
    const { server, port } = await start();
    const client = makeClient(port);
    const { code } = await client.create('Alice', SOLO, 0);
    await until(() => !!server.rooms.get(code)!.game);
    const raw = new WebSocket(`ws://localhost:${port}`);
    raw.on('error', () => {});
    let state = 0;
    raw.on('message', data => { if (data.toString().includes('"type":"state"')) state = data.toString().length; });
    await new Promise(resolve => raw.on('open', resolve));
    expect(raw.extensions).toContain('permessage-deflate');
    raw.send(JSON.stringify({ type: 'resume', version: GAME_VERSION, code, token: server.rooms.get(code)!.toSaved().seats[0].token }));
    await until(() => state > 0);
    const received = (raw as unknown as { _socket: { bytesRead: number } })._socket.bytesRead;
    expect(state).toBeGreaterThan(50_000);
    expect(received).toBeLessThan(state / 5);
    // La limite de taille vaut après décompression : pas de contournement par un message très compressible
    const closed = new Promise<number>(resolve => raw.on('close', resolve));
    raw.send('x'.repeat(1_000_000), { compress: true });
    expect(await closed).toBe(1009);
  });

  test('calcul des robots en panne : leur tour est terminé de force, la main revient au joueur', async () => {
    const broken = async (): Promise<never> => { throw new Error('panne'); };
    const { server, port } = await start({ robots: { playStep: broken, endTurn: broken } });
    const alice = makeClient(port);
    const { code } = await alice.create('Alice', SOLO, 1);
    const room = server.rooms.get(code)!;
    // Mise en place : le robot, premier joueur, est sauté ; Alice réserve, puis le robot en panne passe
    await until(() => room.game?.interaction?.type === 'RESERVING_CARD');
    await alice.send({ type: 'CHOOSE', choice: { kind: 'CARDS', cardIds: [room.game!.players[0].cards[0].id] } });
    await until(() => room.game!.phase === GamePhase.PLAYING && room.game!.currentPlayerIndex === 0);
    expect(room.game!.players[1].hasPassed).toBe(true);
  });
});

describe('enregistrement des salles', () => {
  const saved = () => GameRoom.create('ABCDE', 'Alice', 'tok', DUO).toSaved();

  test('fichiers : écrire, relire, supprimer ; un fichier illisible est ignoré', async () => {
    const store = new FileRoomStore(path.join(dir, 'salles'));
    expect(await store.loadAll()).toEqual([]);
    await store.save(saved());
    fs.writeFileSync(path.join(dir, 'salles', 'CASSE.json'), '{');
    expect((await store.loadAll()).map(room => room.code)).toEqual(['ABCDE']);
    expect((await store.load('ABCDE'))?.code).toBe('ABCDE');
    expect(await store.load('AUTRE')).toBeNull();
    await expect(store.load('CASSE')).rejects.toThrow();
    await store.remove('ABCDE');
    expect(await store.load('ABCDE')).toBeNull();
  });

  test('Redis : écrire, relire par lots, supprimer ; erreurs signalées', async () => {
    const redis = await fakeRedis();
    try {
      const store = new RedisRoomStore(redis.url, 'secret');
      for (let i = 0; i < 12; i++) await store.save({ ...saved(), code: `ROOM${i}` });
      redis.hash.set('CASSE', 'pas une salle');
      expect(await store.loadAll()).toHaveLength(12);
      expect(redis.calls.filter(name => name === 'HMGET')).toHaveLength(2);
      expect(await store.load('ROOM3')).toEqual({ ...saved(), code: 'ROOM3', createdAt: expect.any(Number), updatedAt: expect.any(Number) });
      await store.remove('ROOM3');
      expect(await store.load('ROOM3')).toBeNull();
      await expect(new RedisRoomStore(redis.url, 'faux').loadAll()).rejects.toThrow('WRONGPASS');
    } finally {
      await redis.close();
    }
  });

  test('choix d\'après l\'environnement : Redis si l\'adresse et le jeton sont donnés, sinon le disque', () => {
    expect(roomStoreFromEnv({ UPSTASH_REDIS_REST_URL: 'https://x', UPSTASH_REDIS_REST_TOKEN: 't' }, dir)).toBeInstanceOf(RedisRoomStore);
    expect(roomStoreFromEnv({}, dir)).toBeInstanceOf(FileRoomStore);
    expect(errorSpy).not.toHaveBeenCalled();
    expect(roomStoreFromEnv({ UPSTASH_REDIS_REST_URL: 'https://x' }, dir)).toBeInstanceOf(FileRoomStore);
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });

  test('redémarrage avec Redis : la partie en cours reprend, dernier coup compris (enregistré à l\'arrêt)', async () => {
    const redis = await fakeRedis();
    try {
      // Délai très long : seul l'arrêt du serveur peut enregistrer le dernier coup
      const store = () => new RedisRoomStore(redis.url, 'secret', 60_000);
      const first = await start({ store: store() });
      const alice = makeClient(first.port);
      const seat = await alice.create('Alice', SOLO, 0);
      const room = first.server.rooms.get(seat.code)!;
      await until(() => room.game?.interaction?.type === 'RESERVING_CARD' && redis.calls.includes('HSET'));
      const card = room.game!.players[0].cards[0].id;
      await alice.send({ type: 'CHOOSE', choice: { kind: 'CARDS', cardIds: [card] } });
      const writes = redis.calls.filter(name => name === 'HSET').length;
      alice.close();
      await first.server.close();
      expect(redis.calls.filter(name => name === 'HSET').length).toBeGreaterThan(writes);

      const second = await start({ store: store() });
      expect(second.server.rooms.get(seat.code)!.game!.players[0].reservedCards.map(c => c.id)).toEqual([card]);
      const back = makeClient(second.port);
      await expect(back.resume(seat)).resolves.toMatchObject({ playerId: seat.playerId });
    } finally {
      await Promise.all(servers.splice(0).map(server => server.close()));
      await redis.close();
    }
  });

  /** Lieu d'enregistrement en mémoire, avec des pannes sur demande */
  class MemoryStore implements RoomStore {
    readonly rooms = new Map<string, SavedRoom>();
    saves = 0;
    failLoads = 0;
    failSaves = 0;
    constructor(readonly saveInterval = 0) {}
    async loadAll() { if (this.failLoads-- > 0) throw new Error('panne'); return [...this.rooms.values()]; }
    async load(code: string) { if (this.failLoads-- > 0) throw new Error('panne'); return this.rooms.get(code) ?? null; }
    async save(room: SavedRoom) { this.saves++; if (this.failSaves-- > 0) throw new Error('panne'); this.rooms.set(room.code, room); }
    async remove(code: string) { this.rooms.delete(code); }
  }

  test('redéploiement : la version que l\'ancien serveur a enregistrée après le démarrage du nouveau est reprise', async () => {
    const store = new MemoryStore();
    const old = GameRoom.create('ABCDE', 'Alice', 'tok', [...DUO, DUO[0]]);
    store.rooms.set('ABCDE', old.toSaved());
    const { server, port } = await start({ store });
    // L'ancien serveur accepte encore Bob, et crée une autre salle, puis s'arrête
    old.claim('Bob', 'tok-b');
    old.touch(old.updatedAt + 1000);
    store.rooms.set('ABCDE', old.toSaved());
    store.rooms.set('NEUVE', GameRoom.create('NEUVE', 'Carol', 'tok-c', DUO).toSaved());

    await expect(makeClient(port).resume({ code: 'ABCDE', token: 'tok-b' })).resolves.toMatchObject({ playerId: 'player_1' });
    await expect(makeClient(port).join('NEUVE', 'Dan')).resolves.toMatchObject({ code: 'NEUVE' });
    // Relecture en panne : la salle en mémoire sert
    store.failLoads = 1;
    await expect(makeClient(port).join('AUTRE', 'Eve')).rejects.toThrow('Salle introuvable');
    expect(server.rooms.size).toBe(2);
  });

  test('base injoignable au démarrage : nouvel essai, puis démarrage sans les salles', async () => {
    const store = new MemoryStore();
    store.rooms.set('ABCDE', saved());
    store.failLoads = 1;
    expect((await start({ store, loadRetryDelay: 1 })).server.rooms.size).toBe(1);
    store.failLoads = 3;
    expect((await start({ store, loadRetryDelay: 1 })).server.rooms.size).toBe(0);
  });

  test('salle au contenu inutilisable : ignorée, les autres sont reprises', async () => {
    const store = new MemoryStore();
    store.rooms.set('CASSE', { code: 'CASSE' } as SavedRoom);
    store.rooms.set('ABCDE', saved());
    expect([...(await start({ store })).server.rooms.keys()]).toEqual(['ABCDE']);
  });

  test('changements rapprochés : une écriture par délai ; une écriture ratée est retentée', async () => {
    const store = new MemoryStore(100);
    store.failSaves = 1;
    const { port } = await start({ store });
    const alice = makeClient(port);
    const { code } = await alice.create('Alice', [...DUO, DUO[0]]);
    await makeClient(port).join(code, 'Bob');
    expect(store.saves).toBe(1);
    await until(() => store.rooms.has(code));
    expect(store.saves).toBe(2);
    expect(store.rooms.get(code)!.seats[1].name).toBe('Bob');
  });
});

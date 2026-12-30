import { promises as fs } from 'fs';
import * as path from 'path';
import { promisify } from 'util';
import { gunzip, gzip } from 'zlib';
import type { SavedRoom } from '../src/session/GameRoom';

/** Où les salles sont enregistrées, pour être reprises après un redémarrage du serveur */
export interface RoomStore {
  /** Toutes les salles enregistrées ; une salle illisible est signalée et ignorée */
  loadAll(): Promise<SavedRoom[]>;
  /** Une salle, null si elle n'est pas enregistrée */
  load(code: string): Promise<SavedRoom | null>;
  save(room: SavedRoom): Promise<void>;
  remove(code: string): Promise<void>;
  /** Délai minimal entre deux enregistrements d'une même salle (ms) */
  readonly saveInterval: number;
}

const unreadable = (name: string, error: unknown) => console.error(`[Serveur] salle ${name} illisible :`, error);

/** Un fichier JSON par salle (développement, hébergeur au disque conservé) */
export class FileRoomStore implements RoomStore {
  readonly saveInterval = 0;

  constructor(private readonly dir: string) {}

  private file(code: string): string {
    return path.join(this.dir, `${code}.json`);
  }

  async loadAll(): Promise<SavedRoom[]> {
    await fs.mkdir(this.dir, { recursive: true });
    const rooms: SavedRoom[] = [];
    for (const name of (await fs.readdir(this.dir)).filter(file => file.endsWith('.json'))) {
      try {
        rooms.push(JSON.parse(await fs.readFile(path.join(this.dir, name), 'utf-8')) as SavedRoom);
      } catch (error) {
        unreadable(name, error);
      }
    }
    return rooms;
  }

  async load(code: string): Promise<SavedRoom | null> {
    try {
      return JSON.parse(await fs.readFile(this.file(code), 'utf-8')) as SavedRoom;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  async save(room: SavedRoom): Promise<void> {
    // Écriture dans un fichier temporaire puis renommage : jamais de fichier à moitié écrit
    const tmp = `${this.file(room.code)}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(room));
    await fs.rename(tmp, this.file(room.code));
  }

  async remove(code: string): Promise<void> {
    await fs.rm(this.file(code), { force: true });
  }
}

/** Table Redis des salles : code → salle compressée */
const ROOMS_KEY = 'seti:rooms';
/** Salles lues par requête au démarrage (taille des réponses limitée) */
const LOAD_BATCH = 10;
const REQUEST_TIMEOUT = 10_000;

const encode = async (room: SavedRoom) => (await promisify(gzip)(JSON.stringify(room))).toString('base64');
const decode = async (value: string) => JSON.parse((await promisify(gunzip)(Buffer.from(value, 'base64'))).toString('utf-8')) as SavedRoom;

/**
 * Base Redis par son API REST (Upstash) : les salles survivent aux redémarrages d'un hébergeur dont le disque n'est
 * pas conservé (Render, offre gratuite). Salles compressées, et enregistrées au plus toutes les 5 s chacune pour
 * rester dans les limites d'une offre gratuite ; l'arrêt du serveur enregistre ce qui attend.
 */
export class RedisRoomStore implements RoomStore {
  constructor(private readonly url: string, private readonly token: string, readonly saveInterval = 5000) {}

  private async command(...args: string[]): Promise<unknown> {
    const response = await fetch(this.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT),
    });
    const body = await response.json().catch(() => ({})) as { result?: unknown; error?: string };
    if (!response.ok || body.error) throw new Error(`Redis ${args[0]} : ${body.error ?? `réponse ${response.status}`}`);
    return body.result;
  }

  async loadAll(): Promise<SavedRoom[]> {
    const codes = await this.command('HKEYS', ROOMS_KEY) as string[];
    const rooms: SavedRoom[] = [];
    for (let i = 0; i < codes.length; i += LOAD_BATCH) {
      const batch = codes.slice(i, i + LOAD_BATCH);
      const values = await this.command('HMGET', ROOMS_KEY, ...batch) as (string | null)[];
      for (const [index, value] of values.entries()) {
        if (!value) continue;
        try {
          rooms.push(await decode(value));
        } catch (error) {
          unreadable(batch[index], error);
        }
      }
    }
    return rooms;
  }

  async load(code: string): Promise<SavedRoom | null> {
    const value = await this.command('HGET', ROOMS_KEY, code) as string | null;
    return value ? decode(value) : null;
  }

  async save(room: SavedRoom): Promise<void> {
    await this.command('HSET', ROOMS_KEY, room.code, await encode(room));
  }

  async remove(code: string): Promise<void> {
    await this.command('HDEL', ROOMS_KEY, code);
  }
}

/** Base Redis si son adresse et son jeton sont donnés, sinon des fichiers dans `dataDir` */
export function roomStoreFromEnv(env: NodeJS.ProcessEnv, dataDir: string): RoomStore {
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token) return new RedisRoomStore(url, token);
  if (url || token) console.error('[Serveur] UPSTASH_REDIS_REST_URL et UPSTASH_REDIS_REST_TOKEN vont ensemble : salles enregistrées sur disque');
  return new FileRoomStore(dataDir);
}

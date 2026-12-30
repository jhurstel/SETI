import { createServer, IncomingMessage, Server, ServerResponse } from 'http';
import { randomInt, randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { AddressInfo } from 'net';
import * as path from 'path';
import { WebSocket, WebSocketServer } from 'ws';
import { DataLoader } from '../src/core/DataLoader';
import { GAME_VERSION } from '../src/core/version';
import { GameRoom, SavedRoom } from '../src/session/GameRoom';
import { FileRoomStore, RoomStore } from './RoomStore';
import { localRobotComputer, RobotComputer } from '../src/ai/robotCompute';
import { ClientMessage, RoomSummary, ServerMessage, isCompatibleVersion, parseClientMessage } from '../src/session/protocol';

export interface GameServerOptions {
  /** Dossier des données du jeu (public/ : cartes) */
  publicDir: string;
  /** Dossier où chaque salle est enregistrée (un fichier JSON par salle) ; absent : rien n'est écrit */
  dataDir?: string;
  /** Autre lieu d'enregistrement des salles (base Redis en production) ; prime sur `dataDir` */
  store?: RoomStore;
  /** Délai entre deux essais de lecture des salles au démarrage (ms), 2 s par défaut */
  loadRetryDelay?: number;
  /** Délai entre deux étapes d'un robot (ms), 1,5 s comme dans le jeu local */
  robotDelay?: number;
  /** Graine des parties (tests) ; absente : tirée au hasard */
  seed?: number;
  /** Origines des pages autorisées à se connecter (ex. https://seti.netlify.app) ; vide : toutes */
  allowedOrigins?: string[];
  /** Nombre maximal de salles (au-delà, une création est refusée après une purge) ; 200 par défaut */
  maxRooms?: number;
  /** Créations de salle permises par adresse IP pendant `windowMs` ; 5 en 10 minutes par défaut */
  createLimit?: { count: number; windowMs: number };
  /** Intervalle de la purge des salles expirées (ms), une heure par défaut */
  purgeInterval?: number;
  /**
   * Calcul des robots : fils séparés en production (RobotPool, server/index.ts), sur place par défaut (tests).
   * Arrêté avec le serveur s'il a une méthode `close`.
   */
  robots?: RobotComputer & { close?: () => Promise<void> };
  /**
   * En-tête posé par le proxy de l'hébergeur avec l'adresse du client (ex. true-client-ip) ; absent : la dernière
   * valeur de X-Forwarded-For (ajoutée par le proxy), jamais la première, que le client peut choisir
   */
  clientIpHeader?: string;
  /** Connexions simultanées permises par adresse IP ; 20 par défaut */
  maxConnectionsPerAddress?: number;
  /** Débit de messages permis par connexion : `burst` d'affilée, rechargés de `perSecond` par seconde ; 40 et 10 par défaut */
  messageRate?: { burst: number; perSecond: number };
}

/** Adresse IP du client (limite de création de salles) : voir GameServerOptions.clientIpHeader */
export function clientAddress(headers: IncomingMessage['headers'], remoteAddress: string | undefined, clientIpHeader?: string): string {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[value.length - 1] : value);
  const header = clientIpHeader ? first(headers[clientIpHeader.toLowerCase()])?.trim() : undefined;
  if (header) return header;
  const forwarded = first(headers['x-forwarded-for'])?.split(',').map(part => part.trim()).filter(Boolean);
  return forwarded?.[forwarded.length - 1] || remoteAddress || '';
}

/** Lettres des codes de salle (sans I, O ni chiffres, faciles à dicter) */
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const ROBOT_NAMES = ['R2-D2', 'C-3PO', 'HAL 9000', 'Wall-E', 'T-800', 'Data', 'Bender', 'Marvin', 'Bishop', 'GLaDOS', 'Auto', 'EVE'];
const MAX_MESSAGE = 64 * 1024;
/** Liste des salles : un salon resté sans joueurs plus d'un jour n'y figure plus */
const LOBBY_LISTED_FOR = 24 * 60 * 60 * 1000;
const MAX_LISTED_ROOMS = 30;
const LOAD_ATTEMPTS = 3;
/** Durée après le démarrage pendant laquelle une salle est relue au retour de son premier joueur (redéploiement) */
const REFRESH_WINDOW = 10 * 60 * 1000;

/** Une connexion : la salle et la place qu'elle occupe, une fois arrivée */
interface Client {
  socket: WebSocket;
  /** Adresse IP du joueur (derrière le proxy de l'hébergeur : la première de X-Forwarded-For) */
  address: string;
  code?: string;
  token?: string;
  alive: boolean;
  /** Messages encore permis (limite de débit : seau rechargé au fil du temps) et date de la dernière recharge */
  allowance: number;
  refilledAt: number;
}

/**
 * Serveur du jeu à distance : salles avec un code, places par jeton (reconnexion), robots joués sur le serveur,
 * salles enregistrées sur disque. Toute la règle passe par GameRoom (donc par GameSession).
 */
export class GameServer {
  readonly rooms = new Map<string, GameRoom>();
  private readonly clients = new Set<Client>();
  private readonly robotTimers = new Map<string, NodeJS.Timeout>();
  /** Salles dont une étape de robot est en cours de calcul (une seule à la fois par salle) */
  private readonly computing = new Set<string>();
  private readonly http: Server;
  private readonly wss: WebSocketServer;
  private heartbeat?: NodeJS.Timeout;
  private purgeTimer?: NodeJS.Timeout;
  /** Dates des dernières créations de salle par adresse (limite de création) */
  private readonly creations = new Map<string, number[]>();
  private readonly saving = new Set<string>();
  private readonly pendingSaves = new Set<string>();
  /** Enregistrements différés et date du dernier, par salle (`RoomStore.saveInterval`) */
  private readonly saveTimers = new Map<string, NodeJS.Timeout>();
  private readonly savedAt = new Map<string, number>();
  private readonly store?: RoomStore;
  private startedAt = 0;
  /** Arrêt en cours : plus aucune commande n'est acceptée, les salles sont enregistrées une dernière fois */
  private closing = false;

  constructor(private readonly options: GameServerOptions) {
    DataLoader.setReader(file => fs.readFile(path.join(options.publicDir, file), 'utf-8'));
    this.store = options.store ?? (options.dataDir ? new FileRoomStore(options.dataDir) : undefined);
    this.http = createServer((req, res) => this.onHttp(req, res));
    this.wss = new WebSocketServer({
      server: this.http,
      maxPayload: MAX_MESSAGE,
      // L'état complet part après chaque commande : compressé (environ 15 fois plus petit) si le navigateur l'accepte,
      // comme tous le font ; sans contexte gardé entre deux messages, pour la mémoire du serveur
      perMessageDeflate: { threshold: 1024, serverNoContextTakeover: true, clientNoContextTakeover: true, concurrencyLimit: 4 },
      // Seules les pages du jeu (origines autorisées) peuvent se connecter ; sans liste, toutes
      verifyClient: ({ origin }: { origin: string }) => !options.allowedOrigins?.length || options.allowedOrigins.includes(origin),
    });
    this.wss.on('connection', (socket, req) => this.onConnection(socket, req));
  }

  /** Reprend les salles enregistrées, puis démarre l'écoute (port 0 : un port libre) et renvoie le port */
  async listen(port: number): Promise<number> {
    await this.loadRooms();
    this.startedAt = Date.now();
    return new Promise(resolve => {
      this.http.listen(port, () => {
        // Connexions mortes (réseau coupé sans fermeture) : détectées par un ping toutes les 30 s
        this.heartbeat = setInterval(() => this.clients.forEach(client => {
          if (!client.alive) client.socket.terminate();
          client.alive = false;
          client.socket.ping();
        }), 30_000);
        // Salles expirées (terminées, abandonnées) : supprimées régulièrement, en mémoire et sur disque
        this.purgeTimer = setInterval(() => { this.purge(); }, this.options.purgeInterval ?? 60 * 60 * 1000);
        resolve((this.http.address() as AddressInfo).port);
      });
    });
  }

  async close(): Promise<void> {
    if (this.heartbeat) clearInterval(this.heartbeat);
    if (this.purgeTimer) clearInterval(this.purgeTimer);
    this.robotTimers.forEach(timer => clearTimeout(timer));
    this.robotTimers.clear();
    // Enregistrer avant de couper : un joueur qui se reconnecte aussitôt au nouveau serveur y retrouve son dernier coup
    this.closing = true;
    await this.flushSaves();
    this.clients.forEach(client => client.socket.terminate());
    await new Promise<void>(resolve => this.wss.close(() => resolve()));
    await new Promise<void>(resolve => this.http.close(() => resolve()));
    await this.options.robots?.close?.();
  }

  /**
   * Salles listées (`GET /rooms`) : les salons qui attendent des joueurs (plus récents d'abord), puis les parties
   * en cours ; ni les parties terminées, ni les salons de plus d'un jour
   */
  listRooms(now = Date.now()): RoomSummary[] {
    const summaries = [...this.rooms.values()]
      .map(room => room.summary())
      .filter((summary): summary is RoomSummary => !!summary && (summary.status === 'playing' || now - summary.createdAt < LOBBY_LISTED_FOR));
    const order = (summary: RoomSummary) => (summary.status === 'lobby' ? 0 : 1);
    return summaries.sort((a, b) => order(a) - order(b) || b.createdAt - a.createdAt).slice(0, MAX_LISTED_ROOMS);
  }

  private onHttp(req: IncomingMessage, res: ServerResponse) {
    if (req.url === '/rooms') {
      // Lue par les pages du jeu (autre origine) : autorisée pour les origines permises, toutes sans liste
      const origin = req.headers.origin;
      const allowed = !this.options.allowedOrigins?.length ? '*' : origin && this.options.allowedOrigins.includes(origin) ? origin : undefined;
      res.writeHead(200, { 'Content-Type': 'application/json', ...(allowed ? { 'Access-Control-Allow-Origin': allowed, Vary: 'Origin' } : {}) });
      res.end(JSON.stringify(this.listRooms()));
      return;
    }
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ version: GAME_VERSION, rooms: this.rooms.size, clients: this.clients.size }));
      return;
    }
    res.writeHead(404);
    res.end();
  }

  private onConnection(socket: WebSocket, req: IncomingMessage) {
    // Trame invalide ou trop grosse (MAX_MESSAGE) : `ws` ferme cette connexion et émet une erreur, qui arrêterait
    // le serveur (et toutes les parties) sans écouteur
    socket.on('error', error => console.warn('[Serveur] connexion fermée :', error.message));
    const address = clientAddress(req.headers, req.socket.remoteAddress, this.options.clientIpHeader);
    // Trop de connexions depuis cette adresse : refusée (une page n'en ouvre qu'une, quelques-unes par foyer)
    const maxConnections = this.options.maxConnectionsPerAddress ?? 20;
    if ([...this.clients].filter(other => other.address === address).length >= maxConnections) {
      socket.close(4029, 'Trop de connexions depuis cette adresse');
      return;
    }
    const { burst, perSecond } = this.options.messageRate ?? { burst: 40, perSecond: 10 };
    const client: Client = { socket, address, alive: true, allowance: burst, refilledAt: Date.now() };
    this.clients.add(client);
    socket.on('pong', () => { client.alive = true; });
    socket.on('message', data => {
      // Limite de débit : un client qui envoie trop de messages est déconnecté (il se reconnectera plus tard)
      const now = Date.now();
      client.allowance = Math.min(burst, client.allowance + ((now - client.refilledAt) / 1000) * perSecond);
      client.refilledAt = now;
      if (client.allowance < 1) {
        socket.close(4008, 'Trop de messages');
        return;
      }
      client.allowance -= 1;
      const message = parseClientMessage(data.toString());
      if (!message) return this.send(client, { type: 'error', message: 'Message invalide' });
      this.onMessage(client, message).catch(error => {
        console.error('[Serveur]', error);
        this.send(client, { type: 'error', message: 'Erreur du serveur' });
      });
    });
    socket.on('close', () => {
      this.clients.delete(client);
      if (client.code) this.broadcast(client.code);
    });
  }

  private async onMessage(client: Client, message: ClientMessage) {
    if (message.type === 'ping') return this.send(client, { type: 'pong' });
    // Le client se reconnectera au serveur suivant, qui reprend la salle telle qu'elle est enregistrée
    if (this.closing) return client.socket.close(1012, 'Redémarrage du serveur');
    if (message.type !== 'command' && message.type !== 'undo' && !isCompatibleVersion(message.version, GAME_VERSION)) {
      return this.send(client, { type: 'error', message: `Version du jeu incompatible (serveur ${GAME_VERSION}, client ${message.version})` });
    }
    switch (message.type) {
      case 'create': {
        const refused = this.creationRefused(client.address);
        if (refused) return this.send(client, { type: 'error', message: refused });
        const token = randomUUID();
        const robots = message.seats.filter(seat => seat.type === 'robot').length;
        const names = [...ROBOT_NAMES].sort(() => Math.random() - 0.5).slice(0, robots);
        let room: GameRoom;
        try {
          room = GameRoom.create(this.newCode(), message.name, token, message.seats, names, message.firstPlayer, message.expansion === true);
        } catch (error) {
          return this.send(client, { type: 'error', message: (error as Error).message });
        }
        this.rooms.set(room.code, room);
        this.creations.set(client.address, [...(this.creations.get(client.address) ?? []), Date.now()]);
        return this.enter(client, room, token);
      }
      case 'join': {
        await this.refresh(message.code);
        const room = this.rooms.get(message.code);
        if (!room) return this.send(client, { type: 'error', message: 'Salle introuvable' });
        const token = randomUUID();
        const claimed = room.claim(message.name, token);
        if ('error' in claimed) return this.send(client, { type: 'error', message: claimed.error });
        return this.enter(client, room, token);
      }
      case 'resume': {
        await this.refresh(message.code);
        const room = this.rooms.get(message.code);
        if (!room?.seatOf(message.token)) return this.send(client, { type: 'error', message: 'Place introuvable' });
        // Une seule connexion par place : l'ancienne (autre onglet, connexion perdue) est fermée
        this.clients.forEach(other => {
          if (other !== client && other.code === room.code && other.token === message.token) {
            other.code = undefined;
            other.socket.close(4000, 'Place reprise ailleurs');
          }
        });
        return this.enter(client, room, message.token);
      }
      case 'command': {
        const { requestId } = message;
        const room = client.code ? this.rooms.get(client.code) : undefined;
        if (!room || !client.token) return this.send(client, { type: 'ack', requestId, error: 'Rejoignez d\'abord une salle' });
        const result = room.command(client.token, message.command);
        if (result.error) return this.send(client, { type: 'ack', requestId, error: result.error });
        // L'état part avant l'accusé de réception : à sa réception, le client a déjà la partie à jour
        this.changed(room, result.notifications);
        this.send(client, { type: 'ack', requestId });
        return;
      }
      case 'undo': {
        const { requestId } = message;
        const room = client.code ? this.rooms.get(client.code) : undefined;
        if (!room || !client.token) return this.send(client, { type: 'ack', requestId, error: "Rejoignez d'abord une salle" });
        const result = room.undo(client.token, message.scope);
        if (result.error) return this.send(client, { type: 'ack', requestId, error: result.error });
        this.changed(room, []);
        this.send(client, { type: 'ack', requestId });
      }
    }
  }

  /** Le client occupe sa place : il reçoit son jeton, puis l'état ; la partie démarre quand la salle est pleine */
  private async enter(client: Client, room: GameRoom, token: string) {
    client.code = room.code;
    client.token = token;
    this.send(client, { type: 'welcome', version: GAME_VERSION, code: room.code, token, playerId: room.seatOf(token)!.playerId });
    if (room.status === 'lobby' && room.isReady) {
      await room.start(this.options.seed);
    }
    this.changed(room, []);
  }

  /** Après un changement : chacun reçoit sa vue, la salle est enregistrée, les robots reprennent */
  private changed(room: GameRoom, notifications: string[]) {
    room.touch();
    this.broadcast(room.code, notifications);
    this.save(room);
    this.scheduleRobot(room);
  }

  private scheduleRobot(room: GameRoom) {
    const code = room.code;
    if (this.closing || this.robotTimers.has(code) || this.computing.has(code) || !room.robotToPlay) return;
    this.robotTimers.set(code, setTimeout(() => {
      this.robotTimers.delete(code);
      this.computing.add(code);
      room.robotStep(this.options.robots ?? localRobotComputer)
        .then(step => {
          this.computing.delete(code);
          // Salle supprimée pendant le calcul (purge), ou arrêt du serveur : rien à faire
          if (this.closing || this.rooms.get(code) !== room) return;
          if (step.played) this.changed(room, step.notifications);
          // Partie changée pendant le calcul : l'étape est recalculée sur la nouvelle partie
          else if (step.stale) this.scheduleRobot(room);
        })
        .catch(error => {
          this.computing.delete(code);
          console.error(`[Serveur] étape de robot impossible dans la salle ${code} :`, error);
          if (this.closing || this.rooms.get(code) !== room) return;
          // Le tour du robot est terminé de force : la partie ne reste pas bloquée
          const forced = room.forceRobotTurn();
          if (forced.played) this.changed(room, forced.notifications);
        });
    }, this.options.robotDelay ?? 1500));
  }

  private broadcast(code: string, notifications: string[] = []) {
    const room = this.rooms.get(code);
    if (!room) return;
    const connected = (playerId: string) => [...this.clients].some(c => c.code === code && c.token && room.seatOf(c.token)?.playerId === playerId);
    this.clients.forEach(client => {
      if (client.code !== code || !client.token) return;
      const view = room.viewFor(client.token, connected);
      if (!view) return;
      this.send(client, { type: 'state', ...view });
      if (notifications.length > 0) this.send(client, { type: 'notification', messages: notifications });
    });
  }

  private send(client: Client, message: ServerMessage) {
    if (client.socket.readyState === WebSocket.OPEN) client.socket.send(JSON.stringify(message));
  }

  /**
   * Raison du refus d'une création de salle, sinon null : trop de créations récentes depuis cette adresse,
   * ou serveur plein (même après la purge des salles expirées)
   */
  private creationRefused(address: string, now = Date.now()): string | null {
    const { count, windowMs } = this.options.createLimit ?? { count: 5, windowMs: 10 * 60 * 1000 };
    const recent = (this.creations.get(address) ?? []).filter(time => now - time < windowMs);
    if (recent.length > 0) this.creations.set(address, recent);
    else this.creations.delete(address);
    if (recent.length >= count) return 'Trop de salles créées : réessayez dans quelques minutes';
    const maxRooms = this.options.maxRooms ?? 200;
    if (this.rooms.size >= maxRooms) this.purge(now);
    if (this.rooms.size >= maxRooms) return 'Le serveur est complet : réessayez plus tard';
    return null;
  }

  /**
   * Supprime les salles expirées (GameRoom.isExpired : terminées, salons vides, parties abandonnées), en mémoire et
   * sur disque, sauf celles où un joueur est connecté ou dont l'enregistrement est en cours. Renvoie leurs codes.
   */
  purge(now = Date.now()): string[] {
    const purged: string[] = [];
    for (const room of [...this.rooms.values()]) {
      if (!room.isExpired(now) || this.saving.has(room.code)) continue;
      if ([...this.clients].some(client => client.code === room.code)) continue;
      this.rooms.delete(room.code);
      const timer = this.robotTimers.get(room.code);
      if (timer) clearTimeout(timer);
      this.robotTimers.delete(room.code);
      this.pendingSaves.delete(room.code);
      clearTimeout(this.saveTimers.get(room.code));
      this.saveTimers.delete(room.code);
      this.savedAt.delete(room.code);
      this.store?.remove(room.code)
        .catch(error => console.error(`[Serveur] suppression de la salle ${room.code} impossible :`, error));
      purged.push(room.code);
    }
    if (purged.length > 0) console.log(`[Serveur] ${purged.length} salle(s) expirée(s) supprimée(s) : ${purged.join(', ')}`);
    return purged;
  }

  private newCode(): string {
    for (;;) {
      const code = Array.from({ length: 5 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
      if (!this.rooms.has(code)) return code;
    }
  }

  // --- Enregistrement des salles ---

  /**
   * Enregistre la salle. Une écriture à la fois par salle, espacée de la précédente (`saveInterval`) : les
   * changements faits entre-temps donnent une seule écriture ensuite, avec l'état le plus récent.
   */
  private save(room: GameRoom) {
    const { store } = this;
    if (!store) return;
    const { code } = room;
    if (this.saving.has(code)) {
      this.pendingSaves.add(code);
      return;
    }
    if (this.saveTimers.has(code)) return;
    const wait = (this.savedAt.get(code) ?? -Infinity) + store.saveInterval - Date.now();
    if (wait > 0 && !this.closing) {
      this.saveTimers.set(code, setTimeout(() => {
        this.saveTimers.delete(code);
        this.save(room);
      }, wait));
      return;
    }
    this.saving.add(code);
    this.savedAt.set(code, Date.now());
    store.save(room.toSaved())
      .catch(error => {
        console.error(`[Serveur] enregistrement de la salle ${code} impossible :`, error);
        // Base distante : nouvel essai après le délai (coupure passagère)
        if (store.saveInterval > 0 && !this.closing) this.pendingSaves.add(code);
      })
      .finally(() => {
        this.saving.delete(code);
        if (this.pendingSaves.delete(code)) this.save(room);
      });
  }

  /** Arrêt du serveur : enregistre aussitôt ce qui attendait et attend la fin des écritures (12 s au plus) */
  private async flushSaves(): Promise<void> {
    const waiting = [...this.saveTimers.keys()];
    this.saveTimers.forEach(timer => clearTimeout(timer));
    this.saveTimers.clear();
    waiting.forEach(code => this.save(this.rooms.get(code)!));
    for (let i = 0; i < 1200 && this.saving.size > 0; i++) await new Promise(resolve => setTimeout(resolve, 10));
  }

  /** Reprend les salles enregistrées ; trois essais, puis le serveur démarre sans elles plutôt que pas du tout */
  private async loadRooms(): Promise<void> {
    if (!this.store) return;
    for (let attempt = 1; attempt <= LOAD_ATTEMPTS; attempt++) {
      try {
        (await this.store.loadAll()).forEach(saved => this.restore(saved));
        break;
      } catch (error) {
        console.error(`[Serveur] lecture des salles impossible (essai ${attempt}/${LOAD_ATTEMPTS}) :`, error);
        if (attempt < LOAD_ATTEMPTS) await new Promise(resolve => setTimeout(resolve, this.options.loadRetryDelay ?? 2000));
      }
    }
    // Salles expirées pendant l'arrêt du serveur
    this.purge();
    // Les robots reprennent quand un joueur revient (`enter`) : pendant un redéploiement, l'ancien serveur peut
    // encore faire avancer la même partie
  }

  private restore(saved: SavedRoom) {
    try {
      const room = GameRoom.fromSaved(saved);
      this.rooms.set(room.code, room);
    } catch (error) {
      console.error(`[Serveur] salle ${saved.code} illisible :`, error);
    }
  }

  /**
   * Redéploiement : ce serveur a lu les salles pendant que l'ancien les faisait encore jouer. Au retour du premier
   * joueur d'une salle, peu après le démarrage, sa version enregistrée est reprise si elle est plus récente.
   */
  private async refresh(code: string): Promise<void> {
    if (!this.store || Date.now() - this.startedAt > REFRESH_WINDOW) return;
    const inUse = () => this.saving.has(code) || this.saveTimers.has(code) || [...this.clients].some(client => client.code === code);
    if (inUse()) return;
    try {
      const saved = await this.store.load(code);
      const room = this.rooms.get(code);
      if (saved && !inUse() && (!room || (saved.updatedAt ?? saved.createdAt) > room.updatedAt)) this.restore(saved);
    } catch (error) {
      console.error(`[Serveur] relecture de la salle ${code} impossible :`, error);
    }
  }
}

import {
  MAX_WS_PAYLOAD_BYTES,
  ServerMessage,
  TrimanRoomController,
  isValidRoomCode,
  normalizeRoomCode,
  parseClientMessage,
} from '../src/game/roomProtocol';

/**
 * Minimal Cloudflare Workers & Durable Objects runtime types
 * (avoids extra npm dependencies while remaining strictly type-safe under tsc).
 */
interface CFWebSocket extends WebSocket {
  accept(): void;
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
}

interface CFWebSocketPair {
  0: CFWebSocket;
  1: CFWebSocket;
}

declare const WebSocketPair: {
  new (): CFWebSocketPair;
};

declare const WebSocketRequestResponsePair: {
  new (request: string, response: string): unknown;
};

interface CFResponseInit extends ResponseInit {
  webSocket?: CFWebSocket;
}

interface CFDurableObjectStorage {
  get<T = unknown>(key: string): Promise<T | undefined>;
  put<T = unknown>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<boolean>;
  setAlarm(scheduledTime: number | Date): Promise<void>;
  deleteAlarm?(): Promise<void>;
}

interface CFDurableObjectState {
  storage: CFDurableObjectStorage;
  acceptWebSocket(ws: CFWebSocket, tags?: string[]): void;
  getWebSockets(tag?: string): CFWebSocket[];
  setWebSocketAutoResponse?(pair?: unknown): void;
  blockConcurrencyWhile<T>(fn: () => Promise<T>): Promise<T>;
}

interface CFDurableObjectStub {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

interface CFDurableObjectNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): CFDurableObjectStub;
}

interface CFFetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface Env {
  ASSETS: CFFetcher;
  TRIMAN_ROOMS: CFDurableObjectNamespace;
}

interface SocketAttachment {
  playerId: string | null;
}

const ROOM_STORAGE_KEY = 'triman_room_v1';
const ROOM_IDLE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours idle cleanup
const ALARM_REFRESH_INTERVAL_MS = 30 * 60 * 1000; // Refresh alarm row at most every 30 min
const MAX_SOCKETS_PER_ROOM = 24;

const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws: wss:; worker-src 'self'; manifest-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests",
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy':
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
};

const NO_CACHE_PATHS = new Set(['/', '/index.html', '/sw.js', '/registerSW.js']);

function safeSend(ws: CFWebSocket, msg: ServerMessage) {
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    // Ignore closed sockets
  }
}

/**
 * Cloudflare Durable Object (SQLite-backed, Hibernatable WebSockets)
 * One authoritative instance per room code (e.g., K7M4P).
 */
export class TrimanRoom {
  private ctx: CFDurableObjectState;
  private controller: TrimanRoomController;
  private hydrated = false;
  private lastAlarmScheduledAt = 0;

  constructor(ctx: CFDurableObjectState, _env: Env) {
    this.ctx = ctx;
    this.controller = new TrimanRoomController('ROOM');
    if (
      typeof WebSocketRequestResponsePair === 'function' &&
      typeof this.ctx.setWebSocketAutoResponse === 'function'
    ) {
      this.ctx.setWebSocketAutoResponse(
        new WebSocketRequestResponsePair('{"type":"ping"}', '{"type":"pong"}')
      );
    }
  }

  private async ensureHydrated(roomCodeHint?: string) {
    if (this.hydrated) return;
    await this.ctx.blockConcurrencyWhile(async () => {
      if (this.hydrated) return;
      const saved = await this.ctx.storage.get<{
        state?: TrimanRoomController['state'];
        tokens?: Array<[string, string]>;
      }>(ROOM_STORAGE_KEY);
      if (saved) {
        this.controller.hydrate(saved);
      } else if (roomCodeHint) {
        this.controller = new TrimanRoomController(roomCodeHint);
      }
      this.syncConnectionsFromSockets();
      this.hydrated = true;
    });
  }

  private syncConnectionsFromSockets() {
    const connectedIds = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (att?.playerId) {
        connectedIds.add(att.playerId);
      }
    }
    this.controller.syncConnectedPlayerIds(connectedIds);
  }

  private async persistAndScheduleCleanup(forceAlarm = false) {
    // Delete empty rooms immediately instead of holding SQLite state + alarm for 6 hours
    if (this.controller.state.players.length === 0) {
      await this.ctx.storage.delete(ROOM_STORAGE_KEY);
      if (typeof this.ctx.storage.deleteAlarm === 'function') {
        await this.ctx.storage.deleteAlarm();
      }
      this.lastAlarmScheduledAt = 0;
      return;
    }

    await this.ctx.storage.put(ROOM_STORAGE_KEY, this.controller.serialize());
    const now = Date.now();
    if (forceAlarm || now - this.lastAlarmScheduledAt >= ALARM_REFRESH_INTERVAL_MS) {
      await this.ctx.storage.setAlarm(now + ROOM_IDLE_TTL_MS);
      this.lastAlarmScheduledAt = now;
    }
  }

  private broadcastState() {
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (!att?.playerId) continue;
      safeSend(ws, {
        type: 'state',
        state: this.controller.state,
        youId: att.playerId,
      });
    }
  }

  async fetch(request: Request): Promise<Response> {
    const upgradeHeader = request.headers.get('Upgrade');
    if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
      return new Response('WebSocket upgrade required', { status: 426 });
    }

    const url = new URL(request.url);
    const match = url.pathname.match(/^\/api\/rooms\/([A-Za-z0-9]{4,8})\/ws$/);
    if (!match) {
      return new Response('Invalid room path', { status: 400 });
    }

    const roomCode = normalizeRoomCode(match[1]);
    if (!isValidRoomCode(roomCode)) {
      return new Response('Invalid room code', { status: 400 });
    }

    if (this.ctx.getWebSockets().length >= MAX_SOCKETS_PER_ROOM) {
      return new Response('Room connection limit reached', { status: 429 });
    }

    await this.ensureHydrated(roomCode);

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId: null } satisfies SocketAttachment);

    const responseInit: CFResponseInit = {
      status: 101,
      webSocket: client,
    };
    return new Response(null, responseInit);
  }

  async webSocketMessage(ws: CFWebSocket, message: string | ArrayBuffer) {
    await this.ensureHydrated();

    if (typeof message !== 'string') {
      safeSend(ws, { type: 'error', message: 'Format de message non supporté.' });
      return;
    }
    if (message.length > MAX_WS_PAYLOAD_BYTES) {
      safeSend(ws, { type: 'error', message: 'Message trop volumineux.' });
      return;
    }

    const parsed = parseClientMessage(message);
    if (!parsed) {
      safeSend(ws, { type: 'error', message: 'Action invalide.' });
      return;
    }

    if (parsed.type === 'ping') {
      safeSend(ws, { type: 'pong' });
      return;
    }

    const attachment = (ws.deserializeAttachment() as SocketAttachment | null) ?? {
      playerId: null,
    };

    if (parsed.type === 'join') {
      const joined = this.controller.handleJoin(parsed.token, parsed.name);
      if (!joined.ok) {
        safeSend(ws, { type: 'error', message: joined.error });
        return;
      }

      // Close any stale socket belonging to the exact same player (e.g. page refresh)
      for (const other of this.ctx.getWebSockets()) {
        if (other === ws) continue;
        const otherAtt = other.deserializeAttachment() as SocketAttachment | null;
        if (otherAtt?.playerId === joined.playerId) {
          other.serializeAttachment({ playerId: null } satisfies SocketAttachment);
          try {
            other.close(1000, 'Reconnected');
          } catch {
            // ignore
          }
        }
      }

      ws.serializeAttachment({ playerId: joined.playerId } satisfies SocketAttachment);
      this.syncConnectionsFromSockets();
      await this.persistAndScheduleCleanup();
      this.broadcastState();
      return;
    }

    if (!attachment.playerId) {
      safeSend(ws, { type: 'error', message: 'Rejoins d’abord le salon.' });
      return;
    }

    const result = this.controller.handleAction(attachment.playerId, parsed);
    if (result.error) {
      safeSend(ws, { type: 'error', message: result.error });
      return;
    }

    if (result.kickedPlayerId) {
      for (const other of this.ctx.getWebSockets()) {
        const otherAtt = other.deserializeAttachment() as SocketAttachment | null;
        if (otherAtt?.playerId === result.kickedPlayerId) {
          safeSend(other, {
            type: 'kicked',
            message: 'L’hôte t’a retiré du salon.',
          });
          other.serializeAttachment({ playerId: null } satisfies SocketAttachment);
          try {
            other.close(4001, 'Kicked');
          } catch {
            // ignore
          }
        }
      }
    }

    if (parsed.type === 'leave') {
      ws.serializeAttachment({ playerId: null } satisfies SocketAttachment);
      try {
        ws.close(1000, 'Left room');
      } catch {
        // ignore
      }
    }

    if (result.pokeEvent) {
      for (const other of this.ctx.getWebSockets()) {
        const otherAtt = other.deserializeAttachment() as SocketAttachment | null;
        if (!otherAtt?.playerId) continue;
        safeSend(other, { type: 'poke', ...result.pokeEvent });
      }
      return;
    }

    if (result.changed) {
      await this.persistAndScheduleCleanup(parsed.type === 'leave');
      this.broadcastState();
    }
  }

  async webSocketClose(ws: CFWebSocket) {
    await this.handleSocketDrop(ws);
  }

  async webSocketError(ws: CFWebSocket) {
    await this.handleSocketDrop(ws);
  }

  private async handleSocketDrop(ws: CFWebSocket) {
    await this.ensureHydrated();
    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (!att?.playerId) return;

    const playerId = att.playerId;
    ws.serializeAttachment({ playerId: null } satisfies SocketAttachment);

    let stillOpenElsewhere = false;
    let remainingActivePlayers = 0;
    for (const other of this.ctx.getWebSockets()) {
      if (other === ws) continue;
      const otherAtt = other.deserializeAttachment() as SocketAttachment | null;
      if (!otherAtt?.playerId) continue;
      remainingActivePlayers += 1;
      if (otherAtt.playerId === playerId) {
        stillOpenElsewhere = true;
      }
    }

    if (!stillOpenElsewhere) {
      this.controller.handleDisconnect(playerId);
      await this.persistAndScheduleCleanup(remainingActivePlayers === 0);
      this.broadcastState();
    }
  }

  async alarm() {
    // Clean up abandoned room state once all sockets are gone
    if (this.ctx.getWebSockets().length === 0) {
      await this.ctx.storage.delete(ROOM_STORAGE_KEY);
      this.hydrated = false;
      this.lastAlarmScheduledAt = 0;
    } else {
      const now = Date.now();
      await this.ctx.storage.setAlarm(now + ROOM_IDLE_TTL_MS);
      this.lastAlarmScheduledAt = now;
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Health endpoint
    if (url.pathname === '/api/health') {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      });
    }

    // Real-time WebSocket rooms routed to SQLite Durable Object
    const wsMatch = url.pathname.match(/^\/api\/rooms\/([A-Za-z0-9]{4,8})\/ws$/);
    if (wsMatch) {
      const upgradeHeader = request.headers.get('Upgrade');
      if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
        return new Response('WebSocket upgrade required', { status: 426 });
      }

      const originHeader = request.headers.get('Origin');
      if (!originHeader) {
        return new Response('Origine requise', { status: 403 });
      }
      try {
        if (new URL(originHeader).origin !== url.origin) {
          return new Response('Origine non autorisée', { status: 403 });
        }
      } catch {
        return new Response('Origine invalide', { status: 403 });
      }

      const code = normalizeRoomCode(wsMatch[1]);
      if (!isValidRoomCode(code)) {
        return new Response('Code de salon invalide', { status: 400 });
      }
      const id = env.TRIMAN_ROOMS.idFromName(code);
      const stub = env.TRIMAN_ROOMS.get(id);
      return stub.fetch(request);
    }

    // Serve static PWA assets & apply strict security + cache headers
    const assetResponse = await env.ASSETS.fetch(request);
    const headers = new Headers(assetResponse.headers);

    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      headers.set(key, value);
    }

    if (url.pathname === '/' || url.pathname === '/index.html') {
      headers.set('Cache-Control', 'no-cache, must-revalidate');
    } else if (NO_CACHE_PATHS.has(url.pathname) || url.pathname.startsWith('/workbox-')) {
      headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    } else if (url.pathname === '/manifest.webmanifest') {
      headers.set('Content-Type', 'application/manifest+json; charset=utf-8');
      headers.set('Cache-Control', 'no-cache, must-revalidate');
    } else if (url.pathname.startsWith('/assets/')) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (url.pathname.endsWith('.png') || url.pathname.endsWith('.ico') || url.pathname.endsWith('.svg')) {
      headers.set('Cache-Control', 'public, max-age=86400');
    }

    return new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    });
  },
};

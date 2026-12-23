import http from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket as NodeWebSocket, WebSocketServer } from 'ws';
import {
  MAX_WS_PAYLOAD_BYTES,
  ServerMessage,
  TrimanRoomController,
  isValidRoomCode,
  normalizeRoomCode,
  parseClientMessage,
} from './src/game/roomProtocol';

interface RoomEntry {
  controller: TrimanRoomController;
  sockets: Map<NodeWebSocket, string | null>;
  lastActiveAt: number;
}

const MAX_SOCKETS_PER_ROOM = 24;
const ROOM_IDLE_TTL_MS = 30 * 60 * 1000;
const ROOM_WS_PATH_RE = /^\/api\/rooms\/([A-Za-z0-9]{4,8})\/ws$/;

const rooms = new Map<string, RoomEntry>();

function getOrCreateRoom(roomCode: string): RoomEntry {
  let entry = rooms.get(roomCode);
  if (!entry) {
    entry = {
      controller: new TrimanRoomController(roomCode),
      sockets: new Map(),
      lastActiveAt: Date.now(),
    };
    rooms.set(roomCode, entry);
  }
  entry.lastActiveAt = Date.now();
  return entry;
}

function safeSend(ws: NodeWebSocket, msg: ServerMessage) {
  if (ws.readyState !== NodeWebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    // ignore broken pipe
  }
}

function broadcastRoom(entry: RoomEntry) {
  for (const [sock, playerId] of entry.sockets.entries()) {
    if (!playerId) continue;
    safeSend(sock, {
      type: 'state',
      state: entry.controller.state,
      youId: playerId,
    });
  }
}

function syncConnections(entry: RoomEntry) {
  const connectedIds = new Set<string>();
  for (const pid of entry.sockets.values()) {
    if (pid) connectedIds.add(pid);
  }
  entry.controller.syncConnectedPlayerIds(connectedIds);
}

// Periodically evict abandoned rooms
setInterval(() => {
  const now = Date.now();
  for (const [code, entry] of rooms.entries()) {
    if (entry.sockets.size === 0 && now - entry.lastActiveAt > ROOM_IDLE_TTL_MS) {
      rooms.delete(code);
    }
  }
}, 5 * 60 * 1000);

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true });
  });

  const server = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('/{*splat}', (req, res) => {
      if (/\.(?:png|ico|svg|webmanifest|js|css|woff2|jpg|jpeg|webp)$/i.test(req.path)) {
        res.status(404).end();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_WS_PAYLOAD_BYTES,
  });

  server.on('upgrade', (request, socket, head) => {
    const rawUrl = request.url ?? '';
    const pathname = rawUrl.split('?')[0];
    const match = pathname.match(ROOM_WS_PATH_RE);
    if (!match) {
      // Do not touch non-room upgrade requests
      return;
    }

    const code = normalizeRoomCode(match[1]);
    if (!isValidRoomCode(code)) {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    const entry = getOrCreateRoom(code);
    if (entry.sockets.size >= MAX_SOCKETS_PER_ROOM) {
      socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      attachRoomSocket(entry, ws);
    });
  });

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Triman server listening on http://0.0.0.0:${port}`);
  });
}

function attachRoomSocket(entry: RoomEntry, ws: NodeWebSocket) {
  entry.sockets.set(ws, null);
  entry.lastActiveAt = Date.now();

  ws.on('message', (data, isBinary) => {
    entry.lastActiveAt = Date.now();
    if (isBinary) {
      safeSend(ws, { type: 'error', message: 'Format de message non supporté.' });
      return;
    }

    const raw = typeof data === 'string' ? data : data.toString('utf8');
    if (raw.length > MAX_WS_PAYLOAD_BYTES) {
      safeSend(ws, { type: 'error', message: 'Message trop volumineux.' });
      return;
    }

    const parsed = parseClientMessage(raw);
    if (!parsed) {
      safeSend(ws, { type: 'error', message: 'Action invalide.' });
      return;
    }

    if (parsed.type === 'ping') {
      safeSend(ws, { type: 'pong' });
      return;
    }

    if (parsed.type === 'join') {
      const joined = entry.controller.handleJoin(parsed.token, parsed.name);
      if (!joined.ok) {
        safeSend(ws, { type: 'error', message: joined.error });
        return;
      }

      // Close stale socket for same player on reconnect
      for (const [other, otherPid] of entry.sockets.entries()) {
        if (other !== ws && otherPid === joined.playerId) {
          entry.sockets.set(other, null);
          try {
            other.close(1000, 'Reconnected');
          } catch {
            // ignore
          }
        }
      }

      entry.sockets.set(ws, joined.playerId);
      syncConnections(entry);
      broadcastRoom(entry);
      return;
    }

    const playerId = entry.sockets.get(ws);
    if (!playerId) {
      safeSend(ws, { type: 'error', message: 'Rejoins d’abord le salon.' });
      return;
    }

    const result = entry.controller.handleAction(playerId, parsed);
    if (result.error) {
      safeSend(ws, { type: 'error', message: result.error });
      return;
    }

    if (result.kickedPlayerId) {
      for (const [other, otherPid] of entry.sockets.entries()) {
        if (otherPid === result.kickedPlayerId) {
          safeSend(other, {
            type: 'kicked',
            message: 'L’hôte t’a retiré du salon.',
          });
          entry.sockets.set(other, null);
          try {
            other.close(4001, 'Kicked');
          } catch {
            // ignore
          }
        }
      }
    }

    if (parsed.type === 'leave') {
      entry.sockets.set(ws, null);
      try {
        ws.close(1000, 'Left room');
      } catch {
        // ignore
      }
    }

    if (result.pokeEvent) {
      for (const [sock, sockPlayerId] of entry.sockets.entries()) {
        if (!sockPlayerId) continue;
        safeSend(sock, { type: 'poke', ...result.pokeEvent });
      }
      return;
    }

    if (result.changed) {
      broadcastRoom(entry);
    }
  });

  const handleClose = () => {
    const playerId = entry.sockets.get(ws);
    entry.sockets.delete(ws);
    entry.lastActiveAt = Date.now();
    if (!playerId) return;

    const stillOpenElsewhere = Array.from(entry.sockets.values()).some(
      (pid) => pid === playerId
    );
    if (!stillOpenElsewhere) {
      entry.controller.handleDisconnect(playerId);
      broadcastRoom(entry);
    }
  };

  ws.on('close', handleClose);
  ws.on('error', handleClose);
}

startServer().catch((err) => {
  console.error('Failed to start Triman server:', err);
  process.exit(1);
});

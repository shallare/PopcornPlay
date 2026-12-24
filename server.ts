import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { createApiApp } from './server/apiApp.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = createApiApp();

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '365d',
        immutable: true,
      })
    );
    app.use(
      express.static(distDir, {
        maxAge: '1h',
      })
    );
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vitePromise = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        server: { middlewareMode: true, hmr: false, ws: false },
        appType: 'spa',
      })
    );
    vitePromise.catch((err) => {
      console.error('Failed to initialize Vite dev server:', err);
    });

    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const vite = await vitePromise;
        const result = await vite.transformRequest('/@vite/client');
        if (result?.code) {
          res.type('application/javascript');
          res.send(
            result.code.replace(
              'transport.connect(createHMRHandler',
              'void 0 && transport.connect(createHMRHandler'
            )
          );
          return;
        }
      } catch {
        // fallback to default vite middleware
      }
      next();
    });

    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    const reqUrl = req.url || '';
    if (reqUrl === '/ws' || reqUrl.startsWith('/ws?')) {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } else {
      socket.destroy();
    }
  });

  interface RoomPeer {
    ws: WebSocket;
    userId: string;
    displayName: string;
    speaking: boolean;
    alive: boolean;
  }

  interface RoomChannel {
    peers: Set<RoomPeer>;
    playback?: {
      status: 'playing' | 'paused';
      position: number;
      duration: number;
      updatedAt: number;
    };
    source?: {
      sourceType: string;
      sourceProvider?: string;
      sourceUrl: string;
    };
  }

  const roomChannels = new Map<string, RoomChannel>();

  const broadcastToRoom = (
    roomCode: string,
    payload: unknown,
    excludeWs?: WebSocket
  ) => {
    const channel = roomChannels.get(roomCode);
    if (!channel) return;
    const raw = JSON.stringify(payload);
    for (const peer of channel.peers) {
      if (peer.ws !== excludeWs && peer.ws.readyState === WebSocket.OPEN) {
        peer.ws.send(raw);
      }
    }
  };

  const leaveCurrentRoom = (peerRef: { roomCode: string | null; peer: RoomPeer | null }) => {
    if (!peerRef.roomCode || !peerRef.peer) return;
    const ch = roomChannels.get(peerRef.roomCode);
    if (ch) {
      ch.peers.delete(peerRef.peer);
      broadcastToRoom(peerRef.roomCode, {
        type: 'voice:speaking',
        userId: peerRef.peer.userId,
        speaking: false,
      });
      if (ch.peers.size === 0) {
        roomChannels.delete(peerRef.roomCode);
      }
    }
    peerRef.roomCode = null;
    peerRef.peer = null;
  };

  wss.on('connection', (ws) => {
    const peerRef: { roomCode: string | null; peer: RoomPeer | null } = {
      roomCode: null,
      peer: null,
    };

    ws.on('pong', () => {
      if (peerRef.peer) peerRef.peer.alive = true;
    });

    ws.on('message', (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(data.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';
      const rawCode = typeof msg.roomCode === 'string' ? msg.roomCode.trim().toUpperCase() : '';

      if (type === 'room:join' && rawCode && typeof msg.userId === 'string') {
        if (peerRef.roomCode !== rawCode) {
          leaveCurrentRoom(peerRef);
        }
        let ch = roomChannels.get(rawCode);
        if (!ch) {
          ch = { peers: new Set() };
          roomChannels.set(rawCode, ch);
        }
        const peer: RoomPeer = {
          ws,
          userId: msg.userId,
          displayName: typeof msg.displayName === 'string' ? msg.displayName : 'Membre',
          speaking: false,
          alive: true,
        };
        ch.peers.add(peer);
        peerRef.roomCode = rawCode;
        peerRef.peer = peer;

        if (!ch.playback && msg.playback && typeof msg.playback === 'object') {
          const pb = msg.playback as RoomChannel['playback'];
          if (pb) ch.playback = pb;
        }
        if (!ch.source && msg.source && typeof msg.source === 'object') {
          const src = msg.source as RoomChannel['source'];
          if (src) ch.source = src;
        }

        const speakingUsers: Record<string, boolean> = {};
        for (const p of ch.peers) {
          if (p.speaking) speakingUsers[p.userId] = true;
        }

        let syncedPlayback = ch.playback ?? null;
        if (syncedPlayback && syncedPlayback.status === 'playing' && syncedPlayback.updatedAt) {
          const elapsedSec = Math.max(0, (Date.now() - syncedPlayback.updatedAt) / 1000);
          const nextPos =
            syncedPlayback.duration > 0
              ? Math.min(syncedPlayback.duration, syncedPlayback.position + elapsedSec)
              : syncedPlayback.position + elapsedSec;
          syncedPlayback = {
            ...syncedPlayback,
            position: nextPos,
            updatedAt: Date.now(),
          };
        }

        ws.send(
          JSON.stringify({
            type: 'room:sync',
            playback: syncedPlayback,
            source: ch.source ?? null,
            speakingUsers,
          })
        );
        return;
      }

      if (!peerRef.roomCode || !peerRef.peer) return;
      const code = peerRef.roomCode;
      const ch = roomChannels.get(code);
      if (!ch) return;

      if (type === 'playback:command' && msg.playback && typeof msg.playback === 'object') {
        ch.playback = msg.playback as RoomChannel['playback'];
        broadcastToRoom(
          code,
          { type: 'playback:command', userId: peerRef.peer.userId, playback: ch.playback },
          ws
        );
      } else if (type === 'source:change' && msg.source && typeof msg.source === 'object') {
        ch.source = msg.source as RoomChannel['source'];
        broadcastToRoom(
          code,
          { type: 'source:change', userId: peerRef.peer.userId, source: ch.source },
          ws
        );
      } else if (type === 'reaction:burst' && msg.burst && typeof msg.burst === 'object') {
        broadcastToRoom(code, { type: 'reaction:burst', burst: msg.burst }, ws);
      } else if (type === 'voice:speaking') {
        const speaking = Boolean(msg.speaking);
        peerRef.peer.speaking = speaking;
        broadcastToRoom(
          code,
          { type: 'voice:speaking', userId: peerRef.peer.userId, speaking },
          ws
        );
      } else if (type === 'playback:heartbeat' && msg.playback && typeof msg.playback === 'object') {
        ch.playback = msg.playback as RoomChannel['playback'];
      } else if (
        type === 'webrtc:signal' &&
        typeof msg.toUid === 'string' &&
        typeof msg.kind === 'string'
      ) {
        const payloadStr = JSON.stringify({
          type: 'webrtc:signal',
          fromUid: peerRef.peer.userId,
          toUid: msg.toUid,
          kind: msg.kind,
          payload: msg.payload,
          sessionId: typeof msg.sessionId === 'string' ? msg.sessionId : '',
        });
        for (const peer of ch.peers) {
          if (peer.userId === msg.toUid && peer.ws.readyState === WebSocket.OPEN) {
            peer.ws.send(payloadStr);
          }
        }
      } else if (type === 'room:leave') {
        leaveCurrentRoom(peerRef);
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(peerRef);
    });
  });

  const heartbeat = setInterval(() => {
    for (const ch of roomChannels.values()) {
      for (const peer of ch.peers) {
        if (!peer.alive) {
          peer.ws.terminate();
          continue;
        }
        peer.alive = false;
        peer.ws.ping();
      }
    }
  }, 25_000);
  wss.on('close', () => clearInterval(heartbeat));

  server.on('error', (err) => {
    console.error('HTTP server error:', err);
    process.exit(1);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PopcornPlay live server & WebSocket hub running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

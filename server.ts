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

  interface RoomPlaybackState {
    status: 'playing' | 'paused';
    position: number;
    duration: number;
    rate?: number;
    updatedAt: number;
    seq?: number;
  }

  interface RoomChannel {
    hostId: string | null;
    seq: number;
    peers: Set<RoomPeer>;
    playback?: RoomPlaybackState;
    source?: {
      sourceType: string;
      sourceProvider?: string;
      sourceUrl: string;
    };
  }

  const roomChannels = new Map<string, RoomChannel>();

  const sanitizePlayback = (
    raw: unknown,
    serverNow: number,
    seq: number
  ): RoomPlaybackState | null => {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    const status: 'playing' | 'paused' = obj.status === 'playing' ? 'playing' : 'paused';
    const position =
      typeof obj.position === 'number' && Number.isFinite(obj.position) && obj.position >= 0
        ? obj.position
        : 0;
    const duration =
      typeof obj.duration === 'number' && Number.isFinite(obj.duration) && obj.duration > 0
        ? obj.duration
        : 0;
    const rate =
      typeof obj.rate === 'number' && Number.isFinite(obj.rate) && obj.rate >= 0.25 && obj.rate <= 4
        ? obj.rate
        : 1;
    const clampedPos = duration > 0 ? Math.min(duration, position) : position;
    return {
      status,
      position: clampedPos,
      duration,
      rate,
      updatedAt: serverNow,
      seq,
    };
  };

  const getCompensatedPlayback = (
    pb: RoomPlaybackState | undefined,
    serverNow: number
  ): RoomPlaybackState | null => {
    if (!pb) return null;
    if (pb.status === 'playing' && pb.updatedAt) {
      const rate = typeof pb.rate === 'number' && pb.rate > 0 ? pb.rate : 1;
      const elapsedSec = Math.max(0, (serverNow - pb.updatedAt) / 1000) * rate;
      const nextPos =
        pb.duration > 0 ? Math.min(pb.duration, pb.position + elapsedSec) : pb.position + elapsedSec;
      return { ...pb, position: nextPos, updatedAt: serverNow };
    }
    return { ...pb, updatedAt: serverNow };
  };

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
        try {
          peer.ws.send(raw);
        } catch {
          // Ignore send failure on closing socket
        }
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

    ws.on('error', () => {
      leaveCurrentRoom(peerRef);
    });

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
      const serverNow = Date.now();

      if (type === 'clock:ping') {
        ws.send(
          JSON.stringify({
            type: 'clock:pong',
            clientTime: typeof msg.clientTime === 'number' ? msg.clientTime : serverNow,
            serverTime: serverNow,
          })
        );
        return;
      }

      if (type === 'room:join' && rawCode && typeof msg.userId === 'string') {
        if (peerRef.roomCode !== rawCode) {
          leaveCurrentRoom(peerRef);
        }
        let ch = roomChannels.get(rawCode);
        if (!ch) {
          ch = { hostId: null, seq: 0, peers: new Set() };
          roomChannels.set(rawCode, ch);
        }

        // Lock hostId once known; never allow a viewer to overwrite the room hostId
        const claimedHostId =
          typeof msg.hostId === 'string' && msg.hostId.trim() ? msg.hostId.trim() : null;
        if (!ch.hostId && claimedHostId) {
          ch.hostId = claimedHostId;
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

        const isHostPeer = Boolean(ch.hostId && peer.userId === ch.hostId);
        if ((!ch.playback || isHostPeer) && msg.playback && typeof msg.playback === 'object') {
          const sanitized = sanitizePlayback(msg.playback, serverNow, ch.seq);
          if (sanitized && (!ch.playback || isHostPeer)) {
            ch.playback = sanitized;
          }
        }
        if ((!ch.source || isHostPeer) && msg.source && typeof msg.source === 'object') {
          const src = msg.source as RoomChannel['source'];
          if (src) ch.source = src;
        }

        const speakingUsers: Record<string, boolean> = {};
        for (const p of ch.peers) {
          if (p.speaking) speakingUsers[p.userId] = true;
        }

        const syncedPlayback = getCompensatedPlayback(ch.playback, serverNow);

        ws.send(
          JSON.stringify({
            type: 'room:sync',
            hostId: ch.hostId,
            seq: ch.seq,
            serverTime: serverNow,
            playback: syncedPlayback,
            source: ch.source ?? null,
            speakingUsers,
          })
        );
        broadcastToRoom(
          rawCode,
          {
            type: 'room:peer-joined',
            userId: peer.userId,
            displayName: peer.displayName,
          },
          ws
        );
        return;
      }

      if (!peerRef.roomCode || !peerRef.peer) return;
      const code = peerRef.roomCode;
      const ch = roomChannels.get(code);
      if (!ch) return;

      const isAuthorizedHost = Boolean(ch.hostId && peerRef.peer.userId === ch.hostId);

      if (type === 'playback:command' && msg.playback && typeof msg.playback === 'object') {
        if (!isAuthorizedHost) {
          ws.send(
            JSON.stringify({
              type: 'playback:rejected',
              reason: 'host_only',
              hostId: ch.hostId,
              seq: ch.seq,
              serverTime: serverNow,
              playback: getCompensatedPlayback(ch.playback, serverNow),
            })
          );
          return;
        }
        ch.seq += 1;
        const nextPb = sanitizePlayback(msg.playback, serverNow, ch.seq);
        if (!nextPb) return;
        ch.playback = nextPb;
        broadcastToRoom(
          code,
          {
            type: 'playback:command',
            userId: peerRef.peer.userId,
            hostId: ch.hostId,
            seq: ch.seq,
            serverTime: serverNow,
            forceSeek: msg.forceSeek !== false,
            playback: nextPb,
          },
          ws
        );
      } else if (type === 'playback:heartbeat' && msg.playback && typeof msg.playback === 'object') {
        if (!isAuthorizedHost) return;
        const nextPb = sanitizePlayback(msg.playback, serverNow, ch.seq);
        if (!nextPb) return;
        ch.playback = nextPb;
        broadcastToRoom(
          code,
          {
            type: 'playback:heartbeat',
            userId: peerRef.peer.userId,
            hostId: ch.hostId,
            seq: ch.seq,
            serverTime: serverNow,
            playback: nextPb,
          },
          ws
        );
      } else if (type === 'source:change' && msg.source && typeof msg.source === 'object') {
        if (!isAuthorizedHost) {
          ws.send(
            JSON.stringify({
              type: 'source:rejected',
              reason: 'host_only',
              source: ch.source ?? null,
            })
          );
          return;
        }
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

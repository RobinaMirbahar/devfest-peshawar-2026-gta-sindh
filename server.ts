import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const VALID_TTS_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
const ttsCache = new Map<string, Buffer>();
const ttsInFlight = new Map<string, Promise<Buffer>>();
const MAX_TTS_CACHE = 80;
const TTS_DISK_CACHE_DIR = path.join(os.tmpdir(), 'vice-bay-tts-cache');
try {
  fs.mkdirSync(TTS_DISK_CACHE_DIR, { recursive: true });
} catch {
  // ignore if temp dir is read-only
}
let ttsQuotaExhaustedUntil = 0;

function getTtsDiskPath(cacheKey: string): string {
  const hash = crypto.createHash('sha256').update(cacheKey).digest('hex').slice(0, 24);
  return path.join(TTS_DISK_CACHE_DIR, `${hash}.wav`);
}

function readDiskCachedTts(cacheKey: string): Buffer | null {
  try {
    const file = getTtsDiskPath(cacheKey);
    if (fs.existsSync(file)) {
      return fs.readFileSync(file);
    }
  } catch {
    // ignore disk cache miss
  }
  return null;
}

function writeDiskCachedTts(cacheKey: string, wav: Buffer): void {
  try {
    fs.writeFileSync(getTtsDiskPath(cacheKey), wav);
  } catch {
    // ignore disk write errors
  }
}

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface RemotePlayerState {
  id: string;
  accountUid: string;
  roomId: string;
  callsign: string;
  accentColor: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  vx: number;
  vz: number;
  mode: 'foot' | 'vehicle';
  vehicleKind: string | null;
  vehicleColor: string;
  wantedStars: number;
  health: number;
  cash: number;
  weapon: string;
  lastSeen: number;
}

interface ChatMessage {
  id: string;
  senderId: string;
  callsign: string;
  accentColor: string;
  text: string;
  timestamp: number;
}

interface Room {
  id: string;
  label: string;
  players: Map<string, RemotePlayerState>;
  sockets: Map<string, WebSocket>;
  chat: ChatMessage[];
}

const DEFAULT_ROOMS: Array<{ id: string; label: string }> = [
  { id: 'karachi-central', label: 'Sindh · Karachi Central (Saddar & Clifton)' },
  { id: 'peshawar-khyber', label: 'Peshawar · Qissa Khwani & Bab-e-Khyber' },
  { id: 'sindh-peshawar-gt', label: 'Sindh & Peshawar GT Road Free Roam' },
  { id: 'seaview-drift', label: 'Clifton Seaview Drift Club' },
];

const rooms = new Map<string, Room>();
for (const def of DEFAULT_ROOMS) {
  rooms.set(def.id, {
    id: def.id,
    label: def.label,
    players: new Map(),
    sockets: new Map(),
    chat: [],
  });
}

function getOrCreateRoom(rawId: unknown): Room {
  const cleaned =
    typeof rawId === 'string'
      ? rawId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24)
      : '';
  const id = cleaned.length >= 2 ? cleaned : 'karachi-central';
  let room = rooms.get(id);
  if (!room) {
    if (rooms.size >= 40) {
      return rooms.get('karachi-central')!;
    }
    room = {
      id,
      label: `Sindh Room: ${id}`,
      players: new Map(),
      sockets: new Map(),
      chat: [],
    };
    rooms.set(id, room);
  }
  return room;
}

function sanitizeCallsign(raw: unknown): string {
  if (typeof raw !== 'string') return 'SindhDriver';
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 24);
  return cleaned.length >= 2 ? cleaned : 'SindhDriver';
}

function sanitizeHexColor(raw: unknown, fallback = '#10b981'): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw)) {
    return raw;
  }
  return fallback;
}

function sanitizeAccountUid(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned.length >= 6 ? cleaned : null;
}

function clampNum(val: unknown, min: number, max: number, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function sanitizeChat(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 140);
}

const VALID_VEHICLES = new Set([
  'jingle_truck',
  'w11_bus',
  'w11_minibus',
  'peoples_bus',
  'green_line',
  'green_line_brt',
  'bolan',
  'suzuki_bolan',
  'cd70',
  'honda_cd70',
  'rickshaw',
  'civic',
  'mehran',
  'indus_gt',
  'sindh_police',
]);

const VALID_WEAPONS = new Set(['pistol', 'smg', 'shotgun']);

function broadcastRoom(room: Room, payload: unknown, excludeId?: string): void {
  const raw = JSON.stringify(payload);
  for (const [pid, ws] of room.sockets.entries()) {
    if (excludeId && pid === excludeId) continue;
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  // Live rooms summary API
  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values()).map((r) => ({
      id: r.id,
      label: r.label,
      playerCount: r.players.size,
    }));
    res.json({ rooms: list });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/maps-config', (_req, res) => {
    const apiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_PLATFORM_KEY ||
      '';
    res.json({ apiKey });
  });

  // Real human voice synthesis (Gemini 3.8 Flash Lite TTS) with memory + disk WAV caching & 429 backoff
  app.post('/api/tts', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const text = rawText.replace(/[\u0000-\u001F\u007F]/g, '').slice(0, 160);
    if (!text) {
      res.status(400).json({ error: 'Missing text for TTS.' });
      return;
    }

    const rawVoice = typeof req.body?.voice === 'string' ? req.body.voice : 'Puck';
    const voiceName = VALID_TTS_VOICES.has(rawVoice) ? rawVoice : 'Puck';
    const rawStyle = typeof req.body?.style === 'string' ? req.body.style.trim() : '';
    const style = rawStyle.slice(0, 120) || 'Expressive Pakistani street voice, lively and clear';

    const cacheKey = `${voiceName}|${style}|${text}`;
    const memCached = ttsCache.get(cacheKey);
    if (memCached) {
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(memCached);
      return;
    }

    const diskCached = readDiskCachedTts(cacheKey);
    if (diskCached) {
      ttsCache.set(cacheKey, diskCached);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(diskCached);
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
        code: 'NO_API_KEY',
      });
      return;
    }

    const nowMs = Date.now();
    if (nowMs < ttsQuotaExhaustedUntil) {
      const retryAfterSec = Math.max(1, Math.ceil((ttsQuotaExhaustedUntil - nowMs) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Gemini TTS free-tier daily quota reached. Upgrade your API key in Settings > Secrets for higher limits.',
        code: 'RESOURCE_EXHAUSTED',
        retryAfterSec,
      });
      return;
    }

    try {
      let pending = ttsInFlight.get(cacheKey);
      if (!pending) {
        pending = (async () => {
          const response = await ttsAi.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text,
                    speechMetadata: {
                      style,
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          });

          const base64Audio =
            response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
          if (!base64Audio) {
            throw new Error('No audio returned by TTS model.');
          }
          return Buffer.from(base64Audio, 'base64');
        })();
        ttsInFlight.set(cacheKey, pending);
      }

      const wavBuffer = await pending;
      ttsInFlight.delete(cacheKey);

      if (ttsCache.size >= MAX_TTS_CACHE) {
        const oldestKey = ttsCache.keys().next().value;
        if (oldestKey) ttsCache.delete(oldestKey);
      }
      ttsCache.set(cacheKey, wavBuffer);
      writeDiskCachedTts(cacheKey, wavBuffer);

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(wavBuffer);
    } catch (err) {
      ttsInFlight.delete(cacheKey);
      const message = err instanceof Error ? err.message : 'TTS generation failed';
      const isQuota =
        message.includes('429') ||
        message.includes('RESOURCE_EXHAUSTED') ||
        message.toLowerCase().includes('quota');

      if (isQuota) {
        // Parse retryDelay seconds if present, default to 15 minutes cooldown
        const match = message.match(/"retryDelay"\s*:\s*"(\d+)s"/);
        const retrySec = match ? Math.min(3600, Math.max(60, Number(match[1]))) : 900;
        ttsQuotaExhaustedUntil = Date.now() + retrySec * 1000;
        console.warn(`TTS quota exhausted (429); backing off server TTS calls for ${retrySec}s.`);
        res.setHeader('Retry-After', String(retrySec));
        res.status(429).json({
          error: 'Gemini TTS free-tier daily quota reached. Upgrade your API key in Settings > Secrets for higher limits.',
          code: 'RESOURCE_EXHAUSTED',
          retryAfterSec: retrySec,
        });
        return;
      }

      console.warn('TTS request failed:', message);
      res.status(502).json({ error: message });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });

  wss.on('connection', (ws) => {
    const playerId = crypto.randomBytes(6).toString('hex');
    let currentRoom: Room | null = null;
    let lastChatAt = 0;
    let lastShotAt = 0;

    ws.on('message', (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'player:join') {
        const accountUid = sanitizeAccountUid(msg.accountUid);
        if (!accountUid) {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                type: 'auth:required',
                message: 'Sign in with your own Google account to play multiplayer.',
              }),
            );
          }
          return;
        }

        if (currentRoom) {
          currentRoom.players.delete(playerId);
          currentRoom.sockets.delete(playerId);
          broadcastRoom(currentRoom, { type: 'player:left', id: playerId });
        }

        const room = getOrCreateRoom(msg.roomId);

        // Enforce 1 active multiplayer session per player account
        for (const [existingId, existingPlayer] of room.players.entries()) {
          if (existingPlayer.accountUid === accountUid && existingId !== playerId) {
            const oldWs = room.sockets.get(existingId);
            room.players.delete(existingId);
            room.sockets.delete(existingId);
            broadcastRoom(room, { type: 'player:left', id: existingId });
            if (oldWs && oldWs.readyState === WebSocket.OPEN) {
              try {
                oldWs.close(4001, 'Signed in from another session');
              } catch {
                // ignore
              }
            }
          }
        }

        currentRoom = room;

        const player: RemotePlayerState = {
          id: playerId,
          accountUid,
          roomId: room.id,
          callsign: sanitizeCallsign(msg.callsign),
          accentColor: sanitizeHexColor(msg.accentColor, '#10b981'),
          x: clampNum(msg.x, -260, 260, 0),
          y: clampNum(msg.y, 0, 40, 0),
          z: clampNum(msg.z, -260, 260, 12),
          rotY: clampNum(msg.rotY, -Math.PI * 4, Math.PI * 4, 0),
          vx: 0,
          vz: 0,
          mode: 'foot',
          vehicleKind: null,
          vehicleColor: '#10b981',
          wantedStars: 0,
          health: 100,
          cash: clampNum(msg.cash, 0, 999999999, 25000),
          weapon: 'pistol',
          lastSeen: Date.now(),
        };

        room.players.set(playerId, player);
        room.sockets.set(playerId, ws);

        // Send full initial state to joining player
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'room:init',
              selfId: playerId,
              roomId: room.id,
              roomLabel: room.label,
              players: Array.from(room.players.values()),
              chat: room.chat,
            }),
          );
        }

        // Notify other players in the room
        broadcastRoom(
          room,
          {
            type: 'player:joined',
            player,
          },
          playerId,
        );
        return;
      }

      if (!currentRoom) return;
      const self = currentRoom.players.get(playerId);
      if (!self) return;

      if (msg.type === 'player:state') {
        self.x = clampNum(msg.x, -280, 280, self.x);
        self.y = clampNum(msg.y, -2, 60, self.y);
        self.z = clampNum(msg.z, -280, 280, self.z);
        self.rotY = clampNum(msg.rotY, -Math.PI * 4, Math.PI * 4, self.rotY);
        self.vx = clampNum(msg.vx, -120, 120, 0);
        self.vz = clampNum(msg.vz, -120, 120, 0);
        self.mode = msg.mode === 'vehicle' ? 'vehicle' : 'foot';
        self.vehicleKind =
          typeof msg.vehicleKind === 'string' && VALID_VEHICLES.has(msg.vehicleKind)
            ? msg.vehicleKind
            : null;
        self.vehicleColor = sanitizeHexColor(msg.vehicleColor, self.vehicleColor);
        self.wantedStars = Math.round(clampNum(msg.wantedStars, 0, 5, 0));
        self.health = Math.round(clampNum(msg.health, 0, 100, 100));
        self.cash = Math.round(clampNum(msg.cash, 0, 999999999, self.cash));
        self.weapon =
          typeof msg.weapon === 'string' && VALID_WEAPONS.has(msg.weapon)
            ? msg.weapon
            : 'pistol';
        self.lastSeen = Date.now();
        return;
      }

      if (msg.type === 'player:profile') {
        self.callsign = sanitizeCallsign(msg.callsign);
        self.accentColor = sanitizeHexColor(msg.accentColor, self.accentColor);
        return;
      }

      if (msg.type === 'player:shot') {
        const now = Date.now();
        if (now - lastShotAt < 75) return;
        lastShotAt = now;

        const sx = clampNum(msg.x, -280, 280, self.x);
        const sy = clampNum(msg.y, 0, 40, self.y + 1.3);
        const sz = clampNum(msg.z, -280, 280, self.z);
        const dx = clampNum(msg.dx, -1, 1, 0);
        const dz = clampNum(msg.dz, -1, 1, 1);
        const weapon =
          typeof msg.weapon === 'string' && VALID_WEAPONS.has(msg.weapon)
            ? msg.weapon
            : 'pistol';

        broadcastRoom(
          currentRoom,
          {
            type: 'player:shot',
            shooterId: playerId,
            x: sx,
            y: sy,
            z: sz,
            dx,
            dz,
            weapon,
          },
          playerId,
        );

        // Server-authoritative PvP ray hit check
        const mag = Math.hypot(dx, dz) || 1;
        const ndx = dx / mag;
        const ndz = dz / mag;
        const dmg = weapon === 'shotgun' ? 24 : weapon === 'smg' ? 11 : 16;

        for (const [targetId, target] of currentRoom.players.entries()) {
          if (targetId === playerId) continue;
          const rx = target.x - sx;
          const rz = target.z - sz;
          const proj = rx * ndx + rz * ndz;
          if (proj < 0.5 || proj > 55) continue;
          const perp = Math.abs(rx * -ndz + rz * ndx);
          const hitRadius = target.mode === 'vehicle' ? 2.4 : 1.35;
          if (perp <= hitRadius) {
            const targetWs = currentRoom.sockets.get(targetId);
            if (targetWs && targetWs.readyState === WebSocket.OPEN) {
              targetWs.send(
                JSON.stringify({
                  type: 'player:damaged',
                  attackerId: playerId,
                  attackerName: self.callsign,
                  amount: dmg,
                }),
              );
            }
            break;
          }
        }
        return;
      }

      if (msg.type === 'player:horn') {
        const hornKind =
          typeof msg.vehicleKind === 'string' && VALID_VEHICLES.has(msg.vehicleKind)
            ? msg.vehicleKind
            : self.vehicleKind;
        broadcastRoom(
          currentRoom,
          {
            type: 'player:horn',
            playerId,
            x: self.x,
            z: self.z,
            vehicleKind: hornKind,
          },
          playerId,
        );
        return;
      }

      if (msg.type === 'chat:send') {
        const now = Date.now();
        if (now - lastChatAt < 700) return;
        const text = sanitizeChat(msg.text);
        if (!text) return;
        lastChatAt = now;

        const chatMsg: ChatMessage = {
          id: crypto.randomBytes(5).toString('hex'),
          senderId: playerId,
          callsign: self.callsign,
          accentColor: self.accentColor,
          text,
          timestamp: now,
        };
        currentRoom.chat.push(chatMsg);
        if (currentRoom.chat.length > 30) {
          currentRoom.chat.shift();
        }
        broadcastRoom(currentRoom, { type: 'chat:message', message: chatMsg });
      }
    });

    ws.on('close', () => {
      if (currentRoom) {
        currentRoom.players.delete(playerId);
        currentRoom.sockets.delete(playerId);
        broadcastRoom(currentRoom, { type: 'player:left', id: playerId });
        if (
          currentRoom.players.size === 0 &&
          !DEFAULT_ROOMS.some((d) => d.id === currentRoom!.id)
        ) {
          rooms.delete(currentRoom.id);
        }
      }
    });
  });

  // Authoritative 20Hz state broadcast per active room
  setInterval(() => {
    for (const room of rooms.values()) {
      if (room.players.size <= 1) continue;
      const snapshot = Array.from(room.players.values());
      broadcastRoom(room, { type: 'world:snapshot', players: snapshot });
    }
  }, 50);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Vice Bay Online server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

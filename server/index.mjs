import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const LB_FILE = path.join(DATA_DIR, 'leaderboard.json');
const PORT = Number(process.env.PORT || 8787);

const VALID_DURATIONS = new Set([60, 90, 120]);
const MAX_LB_ENTRIES = 100;
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// Lightweight booth-safety profanity filter (blocks slurs/explicit words on public screens)
const BLOCKED_WORDS = [
  'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'dick', 'pussy', 'cunt',
  'nigger', 'nigga', 'faggot', 'retard', 'whore', 'slut', 'cock', 'penis',
  'vagina', 'porn', 'nazi', 'hitler', 'rape', 'kys',
];

const PREFIXES = ['SKY', 'NOVA', 'FROST', 'APEX', 'ZERO', 'ECHO', 'PULSE', 'VOLT', 'DRIFT', 'RIFT', 'AERO', 'BLITZ'];
const SUFFIXES = ['FAN', 'STRIKE', 'VIPER', 'COMET', 'LOCK', 'DASH', 'SCOUT', 'SPARK', 'WAVE', 'CORE', 'PING', 'GLIDE'];

function makeTag() {
  return `${PREFIXES[Math.floor(Math.random() * PREFIXES.length)]}-${SUFFIXES[Math.floor(Math.random() * SUFFIXES.length)]}`;
}

function makeRoomCode() {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return code;
}

function sanitizeName(raw, fallback = '') {
  const cleaned = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9\-_ ]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 14);
  if (cleaned.length < 2) return fallback || makeTag();
  const compact = cleaned.toLowerCase().replace(/[\s\-_]/g, '');
  const hasBlocked = BLOCKED_WORDS.some((w) => compact.includes(w));
  if (hasBlocked) return fallback || makeTag();
  return cleaned;
}

function getLanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return '127.0.0.1';
}

// ---------- Persistent Real Leaderboard (Zero Hardcoded Scores!) ----------
function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadLeaderboard() {
  ensureDataDir();
  try {
    if (!fs.existsSync(LB_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(LB_FILE, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((e) => e && typeof e.score === 'number' && typeof e.tag === 'string')
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_LB_ENTRIES);
  } catch {
    return [];
  }
}

function saveLeaderboard(entries) {
  ensureDataDir();
  fs.writeFileSync(LB_FILE, JSON.stringify(entries.slice(0, MAX_LB_ENTRIES), null, 2), 'utf8');
}

let leaderboard = loadLeaderboard();

function addLeaderboardEntry(raw) {
  const score = Math.floor(Number(raw.score));
  const rounds = Math.max(0, Math.floor(Number(raw.rounds)));
  const tier = Math.max(1, Math.min(20, Math.floor(Number(raw.tier || 1))));
  const duration = VALID_DURATIONS.has(Number(raw.duration)) ? Number(raw.duration) : 90;
  const mode = raw.mode === 'solo' ? 'solo' : 'booth';
  const tag = sanitizeName(raw.tag);

  // Sanity / anti-cheat bounds
  const maxPossiblePerRound = 1600;
  if (!Number.isFinite(score) || score < 0 || score > Math.max(500, rounds * maxPossiblePerRound + 500)) {
    return { error: 'Invalid score payload' };
  }
  if (rounds > Math.ceil(duration / 2.2) + 8) {
    return { error: 'Invalid round count' };
  }

  const prevBestForDuration = leaderboard
    .filter((e) => e.duration === duration)
    .reduce((max, e) => Math.max(max, e.score), 0);

  const entry = {
    id: `run-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    tag,
    score,
    rounds,
    tier,
    mode,
    duration,
    createdAt: Date.now(),
  };

  leaderboard = [...leaderboard, entry]
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_LB_ENTRIES);
  saveLeaderboard(leaderboard);

  const sameDuration = leaderboard.filter((e) => e.duration === duration);
  const rank = sameDuration.findIndex((e) => e.id === entry.id) + 1;
  const isNewBest = score > prevBestForDuration;

  broadcastAll({ type: 'leaderboard_update', entries: leaderboard });
  return { entry, entries: leaderboard, rank: rank || 1, isNewBest };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 16384) {
        req.destroy();
        reject(new Error('Body too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res) {
  const [urlPath, queryStr] = (req.url || '/').split('?');
  const params = new URLSearchParams(queryStr || '');

  if (urlPath === '/api/info') {
    const lanIp = getLanIp();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        lanIp,
        port: PORT,
        liveFans: voters.size,
        activeRooms: rooms.size,
        voteActive: currentVote !== null,
      })
    );
    return;
  }

  if (urlPath === '/api/leaderboard' && req.method === 'GET') {
    const durParam = Number(params.get('duration'));
    const filtered = VALID_DURATIONS.has(durParam)
      ? leaderboard.filter((e) => e.duration === durParam)
      : leaderboard;
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ entries: filtered }));
    return;
  }

  if (urlPath === '/api/leaderboard' && req.method === 'POST') {
    readJsonBody(req)
      .then((body) => {
        const result = addLeaderboardEntry(body);
        if (result.error) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: result.error }));
          return;
        }
        res.writeHead(201, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(result));
      })
      .catch(() => {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Malformed JSON' }));
      });
    return;
  }

  let filePath = urlPath === '/' ? '/index.html' : urlPath === '/vote' ? '/vote.html' : urlPath;
  const safePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, '');
  const distCandidate = path.join(DIST, safePath);
  const pubCandidate = path.join(PUBLIC_DIR, safePath);

  const chosen =
    fs.existsSync(distCandidate) && fs.statSync(distCandidate).isFile()
      ? distCandidate
      : fs.existsSync(pubCandidate) && fs.statSync(pubCandidate).isFile()
        ? pubCandidate
        : null;

  if (!chosen) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  const ext = path.extname(chosen).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
  });
  fs.createReadStream(chosen).pipe(res);
}

const server = http.createServer(serveStatic);
const wss = new WebSocketServer({ server, path: '/ws' });

/** @type {Set<import('ws').WebSocket>} */
const hosts = new Set();
/** @type {Map<import('ws').WebSocket, { tag: string; lastChoice: 0 | 1 | null; roomCode: string | null }>} */
const voters = new Map();
/** @type {Map<import('ws').WebSocket, { id: string; tag: string; roomCode: string | null }>} */
const clientMeta = new Map();
/**
 * Synced-Seed Multiplayer Rooms
 * @type {Map<string, {
 *   code: string;
 *   seed: number;
 *   hostId: string;
 *   duration: number;
 *   mode: 'booth' | 'solo';
 *   status: 'lobby' | 'playing' | 'finished';
 *   players: Map<string, { id: string; ws: import('ws').WebSocket; tag: string; score: number; lives: number; rounds: number; finished: boolean; eliminated: boolean }>;
 *   updatedAt: number;
 * }>}
 */
const rooms = new Map();
let currentVote = null;

function sendJson(ws, payload) {
  if (ws && ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastHosts(payload) {
  for (const h of hosts) sendJson(h, payload);
}

function broadcastVoters(payload) {
  for (const v of voters.keys()) sendJson(v, payload);
}

function broadcastAll(payload) {
  broadcastHosts(payload);
  broadcastVoters(payload);
}

function broadcastFanCount() {
  const payload = { type: 'fan_count', count: voters.size };
  broadcastAll(payload);
}

function serializeRoom(room) {
  const standings = Array.from(room.players.values())
    .map((p) => ({
      id: p.id,
      tag: p.tag,
      score: p.score,
      lives: p.lives,
      rounds: p.rounds,
      finished: p.finished,
      eliminated: p.eliminated,
      isHost: p.id === room.hostId,
    }))
    .sort((a, b) => b.score - a.score || b.rounds - a.rounds || b.lives - a.lives);

  return {
    code: room.code,
    seed: room.seed,
    hostId: room.hostId,
    duration: room.duration,
    mode: room.mode,
    status: room.status,
    players: standings,
  };
}

function broadcastRoom(room, type = 'room_state', extra = {}) {
  const payload = { type, room: serializeRoom(room), ...extra };
  for (const p of room.players.values()) {
    sendJson(p.ws, payload);
  }
}

function removeFromRoom(ws) {
  const meta = clientMeta.get(ws);
  if (!meta || !meta.roomCode) return;
  const room = rooms.get(meta.roomCode);
  meta.roomCode = null;
  if (!room) return;

  room.players.delete(meta.id);
  if (room.players.size === 0) {
    rooms.delete(room.code);
    return;
  }
  if (room.hostId === meta.id) {
    const nextHost = room.players.values().next().value;
    if (nextHost) room.hostId = nextHost.id;
  }
  room.updatedAt = Date.now();
  broadcastRoom(room);
}

// Cleanup stale idle rooms every 10 minutes
setInterval(() => {
  const cutoff = Date.now() - 1000 * 60 * 30;
  for (const [code, room] of rooms.entries()) {
    if (room.updatedAt < cutoff) rooms.delete(code);
  }
}, 1000 * 60 * 10);

wss.on('connection', (ws) => {
  const clientId = `p-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  clientMeta.set(ws, { id: clientId, tag: makeTag(), roomCode: null });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    const meta = clientMeta.get(ws);
    if (!meta) return;

    if (msg.type === 'register_host') {
      hosts.add(ws);
      sendJson(ws, { type: 'welcome_host', clientId, count: voters.size, entries: leaderboard });
      return;
    }

    if (msg.type === 'register_voter') {
      const tag = sanitizeName(msg.tag);
      const roomCode = typeof msg.roomCode === 'string' ? msg.roomCode.toUpperCase().slice(0, 4) : null;
      voters.set(ws, { tag, lastChoice: null, roomCode });
      sendJson(ws, { type: 'welcome', tag, count: voters.size });
      if (currentVote) sendJson(ws, { type: 'vote_state', vote: currentVote });
      broadcastFanCount();
      return;
    }

    // ---------- Multiplayer Room Actions ----------
    if (msg.type === 'create_room') {
      removeFromRoom(ws);
      const tag = sanitizeName(msg.tag, meta.tag);
      meta.tag = tag;
      let code = makeRoomCode();
      while (rooms.has(code)) code = makeRoomCode();
      const duration = VALID_DURATIONS.has(Number(msg.duration)) ? Number(msg.duration) : 90;
      const mode = msg.mode === 'solo' ? 'solo' : 'booth';
      const seed = Math.floor(Math.random() * 2147483647);

      const room = {
        code,
        seed,
        hostId: meta.id,
        duration,
        mode,
        status: 'lobby',
        players: new Map(),
        updatedAt: Date.now(),
      };
      room.players.set(meta.id, {
        id: meta.id,
        ws,
        tag,
        score: 0,
        lives: 3,
        rounds: 0,
        finished: false,
        eliminated: false,
      });
      rooms.set(code, room);
      meta.roomCode = code;
      broadcastRoom(room);
      return;
    }

    if (msg.type === 'join_room') {
      const code = String(msg.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
      const room = rooms.get(code);
      if (!room) {
        sendJson(ws, { type: 'room_error', message: `Room "${code}" not found.` });
        return;
      }
      if (room.status === 'playing') {
        sendJson(ws, { type: 'room_error', message: `Room ${code} is already in progress.` });
        return;
      }
      if (room.players.size >= 16) {
        sendJson(ws, { type: 'room_error', message: `Room ${code} is full (16 max).` });
        return;
      }
      removeFromRoom(ws);
      const tag = sanitizeName(msg.tag, meta.tag);
      meta.tag = tag;
      meta.roomCode = code;
      room.players.set(meta.id, {
        id: meta.id,
        ws,
        tag,
        score: 0,
        lives: 3,
        rounds: 0,
        finished: false,
        eliminated: false,
      });
      room.updatedAt = Date.now();
      broadcastRoom(room);
      return;
    }

    if (msg.type === 'update_room_settings') {
      const room = meta.roomCode ? rooms.get(meta.roomCode) : null;
      if (!room || room.hostId !== meta.id || room.status !== 'lobby') return;
      if (VALID_DURATIONS.has(Number(msg.duration))) room.duration = Number(msg.duration);
      if (msg.mode === 'solo' || msg.mode === 'booth') room.mode = msg.mode;
      room.updatedAt = Date.now();
      broadcastRoom(room);
      return;
    }

    if (msg.type === 'leave_room') {
      removeFromRoom(ws);
      sendJson(ws, { type: 'room_left' });
      return;
    }

    if (msg.type === 'start_room') {
      const room = meta.roomCode ? rooms.get(meta.roomCode) : null;
      if (!room || room.hostId !== meta.id) return;
      room.seed = Math.floor(Math.random() * 2147483647);
      room.status = 'playing';
      room.updatedAt = Date.now();
      for (const p of room.players.values()) {
        p.score = 0;
        p.lives = 3;
        p.rounds = 0;
        p.finished = false;
        p.eliminated = false;
      }
      broadcastRoom(room, 'room_started');
      return;
    }

    if (msg.type === 'room_progress') {
      const room = meta.roomCode ? rooms.get(meta.roomCode) : null;
      if (!room) return;
      const p = room.players.get(meta.id);
      if (!p) return;
      p.score = Math.max(0, Math.floor(Number(msg.score || 0)));
      p.lives = Math.max(0, Math.min(3, Math.floor(Number(msg.lives ?? 3))));
      p.rounds = Math.max(0, Math.floor(Number(msg.rounds || 0)));
      p.eliminated = p.lives <= 0;
      p.finished = Boolean(msg.finished) || p.eliminated;
      room.updatedAt = Date.now();

      const allDone = Array.from(room.players.values()).every((pl) => pl.finished);
      if (allDone && room.status === 'playing') {
        room.status = 'finished';
      }
      broadcastRoom(room);
      return;
    }

    // ---------- Crowd Vote Actions ----------
    if (msg.type === 'vote_open' && hosts.has(ws)) {
      currentVote = msg.vote;
      for (const info of voters.values()) info.lastChoice = null;
      broadcastVoters({ type: 'vote_state', vote: currentVote });
      return;
    }

    if (msg.type === 'vote_update' && hosts.has(ws)) {
      currentVote = msg.vote;
      broadcastVoters({ type: 'vote_state', vote: currentVote });
      return;
    }

    if (msg.type === 'vote_close' && hosts.has(ws)) {
      currentVote = null;
      broadcastVoters({ type: 'vote_closed', winner: msg.winner || null });
      return;
    }

    if (msg.type === 'cast_vote' && voters.has(ws)) {
      const info = voters.get(ws);
      const choice = msg.index === 1 ? 1 : 0;
      if (!currentVote || info.lastChoice === choice) return;
      const prev = info.lastChoice;
      info.lastChoice = choice;
      broadcastHosts({ type: 'external_vote', index: choice, prevIndex: prev, tag: info.tag });
      sendJson(ws, { type: 'vote_ack', index: choice });
    }
  });

  ws.on('close', () => {
    removeFromRoom(ws);
    clientMeta.delete(ws);
    const wasVoter = voters.delete(ws);
    hosts.delete(ws);
    if (wasVoter) broadcastFanCount();
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const lanIp = getLanIp();
  console.log(`\n  BLITZ 5 Arena Server ready!`);
  console.log(`  Play Game:   http://localhost:${PORT}/`);
  console.log(`  Phone Vote:  http://${lanIp}:${PORT}/vote.html`);
  console.log(`  Leaderboard: ${leaderboard.length} real record(s) loaded\n`);
});

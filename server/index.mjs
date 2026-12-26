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
const PORT = Number(process.env.PORT || 8787);

const PREFIXES = ['SKY', 'NOVA', 'FROST', 'APEX', 'ZERO', 'ECHO', 'PULSE', 'VOLT', 'DRIFT', 'RIFT', 'AERO', 'BLITZ'];
const SUFFIXES = ['FAN', 'STRIKE', 'VIPER', 'COMET', 'LOCK', 'DASH', 'SCOUT', 'SPARK', 'WAVE', 'CORE', 'PING', 'GLIDE'];

function makeTag() {
  return `${PREFIXES[Math.floor(Math.random() * PREFIXES.length)]}-${SUFFIXES[Math.floor(Math.random() * SUFFIXES.length)]}`;
}

function getLanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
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
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/api/info') {
    const lanIp = getLanIp();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        lanIp,
        port: PORT,
        liveFans: voters.size,
        voteActive: currentVote !== null,
      })
    );
    return;
  }

  let filePath = urlPath === '/' ? '/index.html' : urlPath === '/vote' ? '/vote.html' : urlPath;
  const safePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, '');
  const distCandidate = path.join(DIST, safePath);
  const pubCandidate = path.join(PUBLIC_DIR, safePath);

  const chosen = fs.existsSync(distCandidate) && fs.statSync(distCandidate).isFile()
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
/** @type {Map<import('ws').WebSocket, { tag: string; lastChoice: 0 | 1 | null }>} */
const voters = new Map();
/** @type {null | { id: string; options: any[]; timeLeft: number; duration: number }} */
let currentVote = null;

function sendJson(ws, payload) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastHosts(payload) {
  for (const h of hosts) sendJson(h, payload);
}

function broadcastVoters(payload) {
  for (const v of voters.keys()) sendJson(v, payload);
}

function broadcastFanCount() {
  const payload = { type: 'fan_count', count: voters.size };
  broadcastHosts(payload);
  broadcastVoters(payload);
}

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }

    if (msg.type === 'register_host') {
      hosts.add(ws);
      sendJson(ws, { type: 'fan_count', count: voters.size });
      return;
    }

    if (msg.type === 'register_voter') {
      const tag = makeTag();
      voters.set(ws, { tag, lastChoice: null });
      sendJson(ws, { type: 'welcome', tag, count: voters.size });
      if (currentVote) {
        sendJson(ws, { type: 'vote_state', vote: currentVote });
      }
      broadcastFanCount();
      return;
    }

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
      broadcastHosts({
        type: 'external_vote',
        index: choice,
        prevIndex: prev,
        tag: info.tag,
      });
      sendJson(ws, { type: 'vote_ack', index: choice });
    }
  });

  ws.on('close', () => {
    const wasVoter = voters.delete(ws);
    hosts.delete(ws);
    if (wasVoter) broadcastFanCount();
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const lanIp = getLanIp();
  console.log(`\n  BLITZ 5 Crowd Server ready!`);
  console.log(`  Host Game:   http://localhost:${PORT}/`);
  console.log(`  Phone Vote:  http://${lanIp}:${PORT}/vote.html`);
  console.log(`  WebSocket:   ws://${lanIp}:${PORT}/ws\n`);
});

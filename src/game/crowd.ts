import { generateCallsign } from './leaderboard';
import {
  TWISTS,
  type GameMode,
  type LeaderboardEntry,
  type MatchDuration,
  type RoomState,
  type TwistDef,
  type TwistId,
  type VoteSnapshot,
} from './types';

const TWIST_POOL: TwistId[] = [
  'hyper',
  'blackout',
  'mirror',
  'swarm',
  'golden',
  'shield',
];

export interface ArenaNetworkCallbacks {
  onChange: () => void;
  onLeaderboard: (entries: LeaderboardEntry[]) => void;
  onRoomState: (room: RoomState | null) => void;
  onRoomStarted: (room: RoomState) => void;
  onRoomError: (message: string) => void;
}

/**
 * Unified real-time client:
 * - Connects to `/ws` on the Node server for:
 *   1) Live QR phone crowd voting (falls back seamlessly to simulated crowd if 0 phones)
 *   2) Synced-seed multiplayer rooms (CREATE / JOIN / LIVE RACE STANDINGS)
 *   3) Real-time shared leaderboard broadcasts
 */
export class CrowdVoteController {
  private active: VoteSnapshot | null = null;
  private simTimer = 0;
  private lastTwistId: TwistId | null = null;
  private ws: WebSocket | null = null;
  private liveFans = 0;
  private syncTimer = 0;
  private voteUrl = '';
  private baseJoinUrl = '';
  private clientId = '';
  private connected = false;
  private cb: ArenaNetworkCallbacks;

  constructor(cb: ArenaNetworkCallbacks) {
    this.cb = cb;
    this.voteUrl = `${window.location.origin}/vote.html`;
    this.baseJoinUrl = `${window.location.origin}/`;
    void this.fetchServerInfo();
    this.connectSocket();
  }

  public isConnected(): boolean {
    return this.connected;
  }

  public getClientId(): string {
    return this.clientId;
  }

  public getLiveFans(): number {
    return this.liveFans;
  }

  public getVoteUrl(): string {
    return this.voteUrl;
  }

  public getBaseJoinUrl(): string {
    return this.baseJoinUrl;
  }

  private async fetchServerInfo(): Promise<void> {
    try {
      const res = await fetch('/api/info');
      if (!res.ok) return;
      const data = (await res.json()) as { lanIp?: string; port?: number; liveFans?: number };
      if (data.lanIp && data.port) {
        const useLocalOrigin =
          window.location.hostname !== 'localhost' &&
          window.location.hostname !== '127.0.0.1';
        const origin = useLocalOrigin
          ? window.location.origin
          : `http://${data.lanIp}:${data.port}`;
        this.voteUrl = `${origin}/vote.html`;
        this.baseJoinUrl = `${origin}/`;
      }
      if (typeof data.liveFans === 'number') {
        this.liveFans = data.liveFans;
      }
      this.cb.onChange();
    } catch {
      // Static deploy without Node server
    }
  }

  public async fetchLeaderboard(): Promise<LeaderboardEntry[] | null> {
    try {
      const res = await fetch('/api/leaderboard');
      if (!res.ok) return null;
      const data = (await res.json()) as { entries?: LeaderboardEntry[] };
      if (Array.isArray(data.entries)) {
        return data.entries;
      }
    } catch {
      // Offline / static fallback
    }
    return null;
  }

  public async submitScore(payload: {
    tag: string;
    score: number;
    rounds: number;
    tier: number;
    mode: GameMode;
    duration: MatchDuration;
  }): Promise<{
    entry: LeaderboardEntry;
    entries: LeaderboardEntry[];
    rank: number;
    isNewBest: boolean;
  } | null> {
    try {
      const res = await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return null;
      return (await res.json()) as {
        entry: LeaderboardEntry;
        entries: LeaderboardEntry[];
        rank: number;
        isNewBest: boolean;
      };
    } catch {
      return null;
    }
  }

  private connectSocket(): void {
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${proto}//${window.location.host}/ws`);
      this.ws = socket;

      socket.addEventListener('open', () => {
        this.connected = true;
        socket.send(JSON.stringify({ type: 'register_host' }));
        this.cb.onChange();
      });

      socket.addEventListener('message', (ev) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        if (msg.type === 'welcome_host') {
          if (typeof msg.clientId === 'string') this.clientId = msg.clientId;
          if (typeof msg.count === 'number') this.liveFans = msg.count;
          if (Array.isArray(msg.entries)) {
            this.cb.onLeaderboard(msg.entries as LeaderboardEntry[]);
          }
          this.cb.onChange();
        } else if (msg.type === 'fan_count' && typeof msg.count === 'number') {
          this.liveFans = msg.count;
          if (this.active) {
            this.active.liveFans = this.liveFans;
            this.active.isLive = this.liveFans > 0;
          }
          this.cb.onChange();
        } else if (msg.type === 'leaderboard_update' && Array.isArray(msg.entries)) {
          this.cb.onLeaderboard(msg.entries as LeaderboardEntry[]);
        } else if (msg.type === 'room_state' && msg.room) {
          this.cb.onRoomState(msg.room as RoomState);
        } else if (msg.type === 'room_started' && msg.room) {
          this.cb.onRoomStarted(msg.room as RoomState);
        } else if (msg.type === 'room_left') {
          this.cb.onRoomState(null);
        } else if (msg.type === 'room_error' && typeof msg.message === 'string') {
          this.cb.onRoomError(msg.message);
        } else if (
          msg.type === 'external_vote' &&
          this.active &&
          this.active.winnerIndex === null
        ) {
          const idx: 0 | 1 = msg.index === 1 ? 1 : 0;
          if (msg.prevIndex === 0 || msg.prevIndex === 1) {
            this.active.options[msg.prevIndex].votes = Math.max(
              0,
              this.active.options[msg.prevIndex].votes - 1
            );
          }
          this.active.options[idx].votes += 1;
          this.active.options[idx].voterTag = String(msg.tag || 'LIVE-FAN');
        }
      });

      socket.addEventListener('close', () => {
        this.ws = null;
        this.connected = false;
        this.liveFans = 0;
        this.cb.onChange();
        window.setTimeout(() => this.connectSocket(), 3000);
      });

      socket.addEventListener('error', () => {
        socket.close();
      });
    } catch {
      this.ws = null;
      this.connected = false;
    }
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  // ---------- Multiplayer Room Commands ----------
  public createRoom(tag: string, duration: MatchDuration, mode: GameMode): void {
    this.send({ type: 'create_room', tag, duration, mode });
  }

  public joinRoom(code: string, tag: string): void {
    this.send({ type: 'join_room', code, tag });
  }

  public updateRoomSettings(duration: MatchDuration, mode: GameMode): void {
    this.send({ type: 'update_room_settings', duration, mode });
  }

  public startRoom(): void {
    this.send({ type: 'start_room' });
  }

  public leaveRoom(): void {
    this.send({ type: 'leave_room' });
  }

  public sendRoomProgress(score: number, lives: number, rounds: number, finished: boolean): void {
    this.send({ type: 'room_progress', score, lives, rounds, finished });
  }

  // ---------- Crowd Twist Voting ----------
  public startVote(lives: number, maxLives: number, duration = 3.2): VoteSnapshot {
    const candidates = TWIST_POOL.filter((id) => {
      if (id === 'shield' && lives >= maxLives) return false;
      if (id === this.lastTwistId) return false;
      return true;
    });

    const sabotage = candidates.filter((id) => TWISTS[id].category === 'SABOTAGE');
    const firstId =
      sabotage.length > 0
        ? sabotage[Math.floor(Math.random() * sabotage.length)]
        : candidates[Math.floor(Math.random() * candidates.length)];
    const remaining = candidates.filter((id) => id !== firstId);
    const secondId = remaining[Math.floor(Math.random() * remaining.length)];

    const isLive = this.liveFans > 0;
    const baseVotes = isLive ? 0 : 3;

    this.active = {
      options: [
        {
          twist: TWISTS[firstId],
          votes: isLive ? baseVotes : baseVotes + Math.floor(Math.random() * 4),
          voterTag: isLive ? 'WAITING' : generateCallsign(),
        },
        {
          twist: TWISTS[secondId],
          votes: isLive ? baseVotes : baseVotes + Math.floor(Math.random() * 4),
          voterTag: isLive ? 'WAITING' : generateCallsign(),
        },
      ],
      timeLeft: isLive ? Math.max(4.5, duration) : duration,
      duration: isLive ? Math.max(4.5, duration) : duration,
      playerChoice: null,
      winnerIndex: null,
      isLive,
      liveFans: this.liveFans,
    };
    this.simTimer = 0.16;
    this.syncTimer = 0;

    this.send({ type: 'vote_open', vote: this.active });
    return this.getSnapshot()!;
  }

  public castPlayerVote(index: 0 | 1, playerTag: string): void {
    if (!this.active || this.active.winnerIndex !== null) return;
    if (this.active.playerChoice === index) return;

    const weight = this.active.isLive ? 1 : 4;
    if (this.active.playerChoice !== null) {
      this.active.options[this.active.playerChoice].votes = Math.max(
        0,
        this.active.options[this.active.playerChoice].votes - weight
      );
    }
    this.active.playerChoice = index;
    this.active.options[index].votes += weight;
    this.active.options[index].voterTag = playerTag;
    this.send({ type: 'vote_update', vote: this.active });
  }

  public update(dt: number): { done: boolean; winner: TwistDef | null } {
    if (!this.active) return { done: true, winner: null };

    this.active.timeLeft = Math.max(0, this.active.timeLeft - dt);

    if (!this.active.isLive && this.active.timeLeft > 0.35 && this.active.winnerIndex === null) {
      this.simTimer -= dt;
      if (this.simTimer <= 0) {
        this.simTimer = 0.14 + Math.random() * 0.14;
        const pick: 0 | 1 = Math.random() < 0.5 ? 0 : 1;
        this.active.options[pick].votes += 1 + Math.floor(Math.random() * 2);
        this.active.options[pick].voterTag = generateCallsign();
      }
    }

    this.syncTimer -= dt;
    if (this.syncTimer <= 0) {
      this.syncTimer = 0.12;
      this.send({ type: 'vote_update', vote: this.active });
    }

    if (this.active.timeLeft <= 0) {
      const [a, b] = this.active.options;
      let winnerIndex: 0 | 1;
      if (a.votes === b.votes) {
        winnerIndex = this.active.playerChoice ?? (Math.random() < 0.5 ? 0 : 1);
      } else {
        winnerIndex = a.votes > b.votes ? 0 : 1;
      }
      this.active.winnerIndex = winnerIndex;
      const winner = this.active.options[winnerIndex].twist;
      this.lastTwistId = winner.id;
      this.send({ type: 'vote_close', winner });
      return { done: true, winner };
    }

    return { done: false, winner: null };
  }

  public clearVote(): void {
    if (this.active) {
      this.send({ type: 'vote_close', winner: null });
    }
    this.active = null;
  }

  public getSnapshot(): VoteSnapshot | null {
    if (!this.active) return null;
    return {
      options: [{ ...this.active.options[0] }, { ...this.active.options[1] }],
      timeLeft: this.active.timeLeft,
      duration: this.active.duration,
      playerChoice: this.active.playerChoice,
      winnerIndex: this.active.winnerIndex,
      isLive: this.active.isLive,
      liveFans: this.active.liveFans,
    };
  }
}

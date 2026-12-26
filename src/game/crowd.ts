import { generateCallsign } from './leaderboard';
import { TWISTS, type TwistDef, type TwistId, type VoteSnapshot } from './types';

const TWIST_POOL: TwistId[] = [
  'hyper',
  'blackout',
  'mirror',
  'swarm',
  'golden',
  'shield',
];

/**
 * Dual-mode Booth Crowd Controller:
 * - Connects to local/hosted WebSocket server (`/ws`) when available so real phones
 *   scanning the QR code control game difficulty live.
 * - Seamlessly falls back to simulated crowd votes when 0 phones are connected.
 */
export class CrowdVoteController {
  private active: VoteSnapshot | null = null;
  private simTimer = 0;
  private lastTwistId: TwistId | null = null;
  private ws: WebSocket | null = null;
  private liveFans = 0;
  private syncTimer = 0;
  private voteUrl = '';
  private onFanUpdate?: (count: number) => void;

  constructor(onFanUpdate?: (count: number) => void) {
    this.onFanUpdate = onFanUpdate;
    this.voteUrl = `${window.location.origin}/vote.html`;
    void this.fetchLanVoteUrl();
    this.connectSocket();
  }

  public getLiveFans(): number {
    return this.liveFans;
  }

  public getVoteUrl(): string {
    return this.voteUrl;
  }

  private async fetchLanVoteUrl(): Promise<void> {
    try {
      const res = await fetch('/api/info');
      if (!res.ok) return;
      const data = (await res.json()) as { lanIp?: string; port?: number; liveFans?: number };
      if (data.lanIp && data.port) {
        const useLocalOrigin =
          window.location.hostname !== 'localhost' &&
          window.location.hostname !== '127.0.0.1';
        this.voteUrl = useLocalOrigin
          ? `${window.location.origin}/vote.html`
          : `http://${data.lanIp}:${data.port}/vote.html`;
      }
      if (typeof data.liveFans === 'number') {
        this.liveFans = data.liveFans;
        this.onFanUpdate?.(this.liveFans);
      }
    } catch {
      // Static hosting without crowd server — keep graceful simulated fallback
    }
  }

  private connectSocket(): void {
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${proto}//${window.location.host}/ws`);
      this.ws = socket;

      socket.addEventListener('open', () => {
        socket.send(JSON.stringify({ type: 'register_host' }));
      });

      socket.addEventListener('message', (ev) => {
        let msg: {
          type?: string;
          count?: number;
          index?: number;
          prevIndex?: number | null;
          tag?: string;
        };
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        if (msg.type === 'fan_count' && typeof msg.count === 'number') {
          this.liveFans = msg.count;
          this.onFanUpdate?.(this.liveFans);
          if (this.active) {
            this.active.liveFans = this.liveFans;
            this.active.isLive = this.liveFans > 0;
          }
        } else if (msg.type === 'external_vote' && this.active && this.active.winnerIndex === null) {
          const idx: 0 | 1 = msg.index === 1 ? 1 : 0;
          if (msg.prevIndex === 0 || msg.prevIndex === 1) {
            this.active.options[msg.prevIndex].votes = Math.max(
              0,
              this.active.options[msg.prevIndex].votes - 1
            );
          }
          this.active.options[idx].votes += 1;
          this.active.options[idx].voterTag = msg.tag || 'LIVE-FAN';
        }
      });

      socket.addEventListener('close', () => {
        this.ws = null;
        this.liveFans = 0;
        this.onFanUpdate?.(0);
        window.setTimeout(() => this.connectSocket(), 3000);
      });

      socket.addEventListener('error', () => {
        socket.close();
      });
    } catch {
      this.ws = null;
    }
  }

  private sendHost(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public startVote(lives: number, maxLives: number, duration = 3.2): VoteSnapshot {
    const candidates = TWIST_POOL.filter((id) => {
      if (id === 'shield' && lives >= maxLives) return false;
      if (id === this.lastTwistId) return false;
      return true;
    });

    // Favor pairing a SABOTAGE twist against a HYPE/COMEBACK or another SABOTAGE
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

    this.sendHost({ type: 'vote_open', vote: this.active });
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
    this.sendHost({ type: 'vote_update', vote: this.active });
  }

  public update(dt: number): { done: boolean; winner: TwistDef | null } {
    if (!this.active) return { done: true, winner: null };

    this.active.timeLeft = Math.max(0, this.active.timeLeft - dt);

    // Simulated crowd only injects votes when NO real phones are connected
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
      this.sendHost({ type: 'vote_update', vote: this.active });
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
      this.sendHost({ type: 'vote_close', winner });
      return { done: true, winner };
    }

    return { done: false, winner: null };
  }

  public clear(): void {
    if (this.active) {
      this.sendHost({ type: 'vote_close', winner: null });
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

import { generateCallsign } from './leaderboard';
import { TWISTS, type TwistDef, type TwistId, type VoteSnapshot } from './types';

const TWIST_POOL: TwistId[] = [
  'turbo',
  'mirror',
  'glitch',
  'golden',
  'precision',
  'rally',
];

/**
 * Manages live Booth Crowd Twist votes.
 * Today: simulated booth audience so solo judges & laptop tests feel electric.
 * Stage 5 (optional): call `injectExternalVote(0 | 1, voterTag)` from a QR WebSocket listener.
 */
export class CrowdVoteController {
  private active: VoteSnapshot | null = null;
  private simTimer = 0;
  private lastTwistId: TwistId | null = null;

  public startVote(lives: number, maxLives: number, duration = 2.4): VoteSnapshot {
    const candidates = TWIST_POOL.filter((id) => {
      if (id === 'rally' && lives >= maxLives) return false;
      if (id === this.lastTwistId) return false;
      return true;
    });

    const firstId = candidates[Math.floor(Math.random() * candidates.length)];
    const remaining = candidates.filter((id) => id !== firstId);
    const secondId = remaining[Math.floor(Math.random() * remaining.length)];

    this.active = {
      options: [
        { twist: TWISTS[firstId], votes: 3 + Math.floor(Math.random() * 4), voterTag: generateCallsign() },
        { twist: TWISTS[secondId], votes: 3 + Math.floor(Math.random() * 4), voterTag: generateCallsign() },
      ],
      timeLeft: duration,
      duration,
      playerChoice: null,
      winnerIndex: null,
    };
    this.simTimer = 0.14;
    return this.getSnapshot()!;
  }

  /** Hook for booth click or future QR WebSocket phone voters */
  public castPlayerVote(index: 0 | 1, playerTag: string): void {
    if (!this.active || this.active.winnerIndex !== null) return;
    if (this.active.playerChoice === index) return;

    if (this.active.playerChoice !== null) {
      this.active.options[this.active.playerChoice].votes = Math.max(
        0,
        this.active.options[this.active.playerChoice].votes - 5
      );
    }
    this.active.playerChoice = index;
    this.active.options[index].votes += 5;
    this.active.options[index].voterTag = playerTag;
  }

  /** Stage 5 hook: push a real phone vote over WebSocket */
  public injectExternalVote(index: 0 | 1, voterTag: string): void {
    if (!this.active || this.active.winnerIndex !== null) return;
    this.active.options[index].votes += 1;
    this.active.options[index].voterTag = voterTag;
  }

  public update(dt: number): { done: boolean; winner: TwistDef | null } {
    if (!this.active) return { done: true, winner: null };

    this.active.timeLeft = Math.max(0, this.active.timeLeft - dt);

    if (this.active.timeLeft > 0.35 && this.active.winnerIndex === null) {
      this.simTimer -= dt;
      if (this.simTimer <= 0) {
        this.simTimer = 0.12 + Math.random() * 0.12;
        const pick: 0 | 1 = Math.random() < 0.5 ? 0 : 1;
        this.active.options[pick].votes += 1 + Math.floor(Math.random() * 2);
        this.active.options[pick].voterTag = generateCallsign();
      }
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
      return { done: true, winner };
    }

    return { done: false, winner: null };
  }

  public clear(): void {
    this.active = null;
  }

  public getSnapshot(): VoteSnapshot | null {
    if (!this.active) return null;
    return {
      options: [
        { ...this.active.options[0] },
        { ...this.active.options[1] },
      ],
      timeLeft: this.active.timeLeft,
      duration: this.active.duration,
      playerChoice: this.active.playerChoice,
      winnerIndex: this.active.winnerIndex,
    };
  }
}

import { SoundEngine } from './audio';
import { CrowdVoteController } from './crowd';
import { EffectsManager } from './effects';
import {
  generateCallsign,
  getSavedPlayerTag,
  loadLocalLeaderboard,
  sanitizeCallsign,
  saveLocalScore,
  savePlayerTag,
} from './leaderboard';
import { DodgeMicroGame } from './microgames/dodge';
import { FakeMicroGame } from './microgames/fake';
import { HoldMicroGame } from './microgames/hold';
import type { MicroGameContext, MicroGameInstance, PlayBounds } from './microgames/index';
import { LockMicroGame } from './microgames/lock';
import { SnapMicroGame } from './microgames/snap';
import { ArenaRenderer } from './renderer';
import {
  MICROGAME_META,
  MICROGAME_ORDER,
  PALETTE,
  type GameMode,
  type GameOverSummary,
  type GamePhase,
  type HudSnapshot,
  type InputState,
  type LeaderboardEntry,
  type LeaderboardFilter,
  type MatchDuration,
  type MicroGameId,
  type MicroGameMeta,
  type MicroGameOutcome,
  type RoomState,
  type TwistDef,
} from './types';

const MAX_LIVES = 3;
const INTRO_DURATION = 0.85;
const RESULT_DURATION = 0.72;

/** Deterministic seeded PRNG so multiplayer rooms share the exact same micro-game sequence */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audio = new SoundEngine();
  private fx = new EffectsManager();
  private arena = new ArenaRenderer();
  private net: CrowdVoteController;

  private rafId: number | null = null;
  private lastTs = 0;
  private onSnapshot: (snap: HudSnapshot) => void;
  private snapshotTimer = 0;

  private width = 1280;
  private height = 720;

  private phase: GamePhase = 'title';
  private mode: GameMode = 'booth';
  private duration: MatchDuration = 120;
  private lbFilter: LeaderboardFilter = 'all';

  private score = 0;
  private lives = MAX_LIVES;
  private combo = 0;
  private bestCombo = 0;
  private roundsCleared = 0;
  private roundsPlayed = 0;
  private tier = 1;
  private blitzTimeLeft = 120;
  private phaseTimer = 0;
  private roundDuration = 5.0;
  private roundTimeLeft = 5.0;
  private lastTickSecond = -1;

  private activeGame: MicroGameInstance | null = null;
  private activeMeta: MicroGameMeta | null = null;
  private activeTwist: TwistDef | null = null;
  private lastOutcome: HudSnapshot['lastOutcome'] = null;
  private bag: MicroGameId[] = [];
  private lastGameId: MicroGameId | null = null;
  private rng: () => number = Math.random;

  private playerTag = getSavedPlayerTag();
  private leaderboard: LeaderboardEntry[] = loadLocalLeaderboard();
  private gameover: GameOverSummary | null = null;
  private room: RoomState | null = null;
  private roomError: string | null = null;
  private inRoomMatch = false;

  private input: InputState = {
    pointerX: 640,
    pointerY: 360,
    pointerDown: false,
    pointerInside: false,
    keys: new Set<string>(),
  };

  constructor(canvas: HTMLCanvasElement, onSnapshot: (snap: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not initialize 2D canvas context');
    this.ctx = context;
    this.onSnapshot = onSnapshot;

    this.net = new CrowdVoteController({
      onChange: () => this.emitSnapshot(true),
      onLeaderboard: (entries) => {
        this.leaderboard = entries;
        this.emitSnapshot(true);
      },
      onRoomState: (room) => {
        this.room = room;
        this.roomError = null;
        if (!room) {
          this.inRoomMatch = false;
          if (this.phase === 'lobby') this.phase = 'title';
        } else if (room.status === 'lobby' && this.phase === 'title') {
          this.phase = 'lobby';
          this.duration = room.duration;
          this.mode = room.mode;
        }
        this.emitSnapshot(true);
      },
      onRoomStarted: (room) => {
        this.room = room;
        this.roomError = null;
        this.duration = room.duration;
        this.mode = room.mode;
        this.inRoomMatch = true;
        this.beginMatch(room.seed);
      },
      onRoomError: (message) => {
        this.roomError = message;
        this.emitSnapshot(true);
      },
    });

    void this.refreshLeaderboard();
    this.resize();
  }

  private async refreshLeaderboard(): Promise<void> {
    const serverEntries = await this.net.fetchLeaderboard();
    if (serverEntries !== null) {
      this.leaderboard = serverEntries;
      this.emitSnapshot(true);
    }
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTs = performance.now();
    this.emitSnapshot(true);
    const loop = (ts: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      this.tick(rawDt);
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(320, Math.floor(rect.width || window.innerWidth));
    this.height = Math.max(240, Math.floor(rect.height || window.innerHeight));
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ---------- User Configuration ----------
  public setPlayerTag(raw: string): boolean {
    const clean = sanitizeCallsign(raw);
    if (!clean) return false;
    this.playerTag = clean;
    savePlayerTag(clean);
    this.emitSnapshot(true);
    return true;
  }

  public fillRandomTag(): string {
    this.audio.unlock();
    this.audio.playClick();
    const fresh = generateCallsign();
    this.playerTag = fresh;
    savePlayerTag(fresh);
    this.emitSnapshot(true);
    return fresh;
  }

  public getPlayerTag(): string {
    return this.playerTag;
  }

  public setMode(mode: GameMode): void {
    this.audio.unlock();
    this.audio.playClick();
    this.mode = mode;
    if (this.room && this.room.hostId === this.net.getClientId()) {
      this.net.updateRoomSettings(this.duration, this.mode);
    }
    this.emitSnapshot(true);
  }

  public setDuration(duration: MatchDuration): void {
    this.audio.unlock();
    this.audio.playClick();
    this.duration = duration;
    if (this.room && this.room.hostId === this.net.getClientId()) {
      this.net.updateRoomSettings(this.duration, this.mode);
    }
    this.emitSnapshot(true);
  }

  public setLbFilter(filter: LeaderboardFilter): void {
    this.audio.unlock();
    this.audio.playClick();
    this.lbFilter = filter;
    this.emitSnapshot(true);
  }

  public toggleMute(): void {
    this.audio.toggleMute();
    this.emitSnapshot(true);
  }

  public clearRoomError(): void {
    this.roomError = null;
    this.emitSnapshot(true);
  }

  // ---------- Multiplayer Room Actions ----------
  public createRoom(rawName: string): void {
    this.audio.unlock();
    this.audio.playClick();
    this.roomError = null;
    if (!this.net.isConnected()) {
      this.roomError = 'Server offline — run `npm start` for live rooms.';
      this.emitSnapshot(true);
      return;
    }
    const clean = sanitizeCallsign(rawName) || this.playerTag || generateCallsign();
    this.playerTag = clean;
    savePlayerTag(clean);
    this.net.createRoom(clean, this.duration, this.mode);
    this.phase = 'lobby';
    this.emitSnapshot(true);
  }

  public joinRoom(code: string, rawName: string): void {
    this.audio.unlock();
    this.audio.playClick();
    this.roomError = null;
    if (!this.net.isConnected()) {
      this.roomError = 'Server offline — run `npm start` for live rooms.';
      this.emitSnapshot(true);
      return;
    }
    const cleanCode = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (cleanCode.length !== 4) {
      this.roomError = 'Enter a 4-letter room code.';
      this.emitSnapshot(true);
      return;
    }
    const clean = sanitizeCallsign(rawName) || this.playerTag || generateCallsign();
    this.playerTag = clean;
    savePlayerTag(clean);
    this.net.joinRoom(cleanCode, clean);
  }

  public startRoomMatch(): void {
    this.audio.unlock();
    this.audio.playTierUp();
    this.net.startRoom();
  }

  public leaveRoom(): void {
    this.audio.unlock();
    this.audio.playClick();
    this.net.leaveRoom();
    this.room = null;
    this.inRoomMatch = false;
    this.phase = 'title';
    this.emitSnapshot(true);
  }

  public castVote(index: 0 | 1): void {
    this.audio.unlock();
    this.audio.playClick();
    this.net.castPlayerVote(index, this.playerTag || 'PLAYER');
    this.emitSnapshot(true);
  }

  public startRun(rawName?: string): void {
    this.audio.unlock();
    if (rawName !== undefined) {
      const clean = sanitizeCallsign(rawName);
      if (clean) {
        this.playerTag = clean;
        savePlayerTag(clean);
      }
    }
    if (!this.playerTag) {
      this.playerTag = generateCallsign();
      savePlayerTag(this.playerTag);
    }

    // If in a multiplayer room lobby/post-match and host hits rematch, restart whole room!
    if (this.room && this.room.hostId === this.net.getClientId() && this.phase === 'gameover') {
      this.net.startRoom();
      return;
    }

    this.inRoomMatch = false;
    this.beginMatch(Math.floor(Math.random() * 2147483647));
  }

  private beginMatch(seed: number): void {
    this.audio.playTierUp();
    this.fx.clear();
    this.net.clearVote();

    this.rng = mulberry32(seed);
    this.score = 0;
    this.lives = MAX_LIVES;
    this.combo = 0;
    this.bestCombo = 0;
    this.roundsCleared = 0;
    this.roundsPlayed = 0;
    this.tier = 1;
    this.blitzTimeLeft = this.duration;
    this.activeTwist = null;
    this.lastOutcome = null;
    this.gameover = null;
    this.bag = [];
    this.lastGameId = null;

    if (this.inRoomMatch) {
      this.net.sendRoomProgress(0, MAX_LIVES, 0, false);
    }
    this.beginNextRound();
  }

  public returnToTitle(): void {
    this.audio.unlock();
    this.audio.playClick();
    this.fx.clear();
    this.net.clearVote();
    if (this.room) {
      this.net.leaveRoom();
      this.room = null;
    }
    this.inRoomMatch = false;
    this.activeGame = null;
    this.activeMeta = null;
    this.activeTwist = null;
    this.phase = 'title';
    this.emitSnapshot(true);
  }

  public setPointer(x: number, y: number, inside: boolean): void {
    const rect = this.canvas.getBoundingClientRect();
    this.input.pointerX = x - rect.left;
    this.input.pointerY = y - rect.top;
    this.input.pointerInside = inside;
  }

  public handlePointerDown(x: number, y: number): void {
    this.audio.unlock();
    const rect = this.canvas.getBoundingClientRect();
    const lx = x - rect.left;
    const ly = y - rect.top;
    this.input.pointerX = lx;
    this.input.pointerY = ly;
    this.input.pointerInside = true;
    this.input.pointerDown = true;

    if (this.phase === 'play' && this.activeGame?.onPointerDown) {
      const outcome = this.activeGame.onPointerDown(lx, ly, this.getMicroContext());
      if (outcome) this.resolveRound(outcome);
    }
  }

  public handlePointerUp(): void {
    this.input.pointerDown = false;
  }

  public handleKeyDown(code: string): void {
    this.audio.unlock();
    this.input.keys.add(code);

    // Do not hijack typing inside inputs!
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.phase === 'title' && (code === 'Space' || code === 'Enter')) {
      this.startRun();
      return;
    }

    if (this.phase === 'gameover' && (code === 'Space' || code === 'Enter' || code === 'KeyR')) {
      if (!this.inRoomMatch || this.room?.hostId === this.net.getClientId()) {
        this.startRun();
      }
      return;
    }

    if (this.phase === 'vote') {
      if (code === 'Digit1' || code === 'ArrowLeft' || code === 'KeyA') this.castVote(0);
      if (code === 'Digit2' || code === 'ArrowRight' || code === 'KeyD') this.castVote(1);
      return;
    }

    if (this.phase === 'play' && this.activeGame?.onKeyDown) {
      const outcome = this.activeGame.onKeyDown(code, this.getMicroContext());
      if (outcome) this.resolveRound(outcome);
    }
  }

  public handleKeyUp(code: string): void {
    this.input.keys.delete(code);
  }

  public getSpeedMultiplier(): number {
    const base = 1 + (this.tier - 1) * 0.14;
    const twistBoost = this.activeTwist?.id === 'hyper' ? 1.28 : 1;
    return Math.min(1.9, base * twistBoost);
  }

  private getPlayBounds(): PlayBounds {
    const padTop = 94;
    const padBottom = 38;
    const hasSideBoard = Boolean(this.inRoomMatch && this.room && this.room.players.length > 1);
    const sideReserve = hasSideBoard && this.width > 960 ? 220 : 0;
    const maxW = Math.min(this.width - 56 - sideReserve, 940);
    const maxH = Math.min(this.height - padTop - padBottom, 540);
    const w = Math.max(280, maxW);
    const h = Math.max(240, maxH);
    return {
      x: (this.width - sideReserve - w) / 2,
      y: padTop + (this.height - padTop - padBottom - h) / 2,
      w,
      h,
      canvasW: this.width,
      canvasH: this.height,
    };
  }

  private getMicroContext(): MicroGameContext {
    return {
      bounds: this.getPlayBounds(),
      tier: this.tier,
      speedMult: this.getSpeedMultiplier(),
      twist: this.activeTwist,
      duration: this.roundDuration,
      audio: this.audio,
      fx: this.fx,
      input: this.input,
    };
  }

  private drawNextGameId(): MicroGameId {
    if (this.bag.length === 0) {
      this.bag = [...MICROGAME_ORDER];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
      if (this.bag[0] === this.lastGameId && this.bag.length > 1) {
        [this.bag[0], this.bag[1]] = [this.bag[1], this.bag[0]];
      }
    }
    const next = this.bag.shift()!;
    this.lastGameId = next;
    return next;
  }

  private createMicroGame(id: MicroGameId): MicroGameInstance {
    switch (id) {
      case 'snap':
        return new SnapMicroGame();
      case 'dodge':
        return new DodgeMicroGame();
      case 'fake':
        return new FakeMicroGame();
      case 'lock':
        return new LockMicroGame();
      case 'hold':
        return new HoldMicroGame();
    }
  }

  private beginNextRound(): void {
    const id = this.drawNextGameId();
    const meta = MICROGAME_META[id];
    const speed = this.getSpeedMultiplier();

    this.activeMeta = meta;
    this.activeGame = this.createMicroGame(id);
    this.roundDuration = Math.max(5.4, meta.baseDuration / (0.88 + speed * 0.12));
    if (id === 'fake') {
      this.roundDuration = Math.max(7.2, this.roundDuration);
    }
    this.roundTimeLeft = this.roundDuration;
    this.lastTickSecond = -1;
    this.phase = 'intro';
    this.phaseTimer = INTRO_DURATION;
    this.lastOutcome = null;

    this.activeGame.init(this.getMicroContext());
    this.audio.playIntro();
    this.emitSnapshot(true);
  }

  private resolveRound(outcome: MicroGameOutcome): void {
    if (this.phase !== 'play') return;
    this.roundsPlayed++;
    const cx = this.width / 2;
    const cy = this.height / 2;

    if (outcome.success) {
      this.roundsCleared++;
      this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);

      const comboMult = Math.min(5, 1 + Math.floor((this.combo - 1) / 2));
      const twistMult = this.activeTwist?.scoreMult ?? 1;
      const totalPts = Math.round((120 + outcome.bonusPoints) * comboMult * twistMult);
      this.score += totalPts;

      let twistTag: string | undefined;
      if (this.activeTwist?.id === 'shield' && this.lives < MAX_LIVES) {
        this.lives++;
        twistTag = 'SHIELD RESTORED +1';
      }

      this.lastOutcome = {
        success: true,
        label: outcome.callout ?? 'CLEARED!',
        points: totalPts,
        twistTag,
      };
      this.audio.playWin(this.combo);
      this.fx.addHitstop(0.045);
      this.fx.flash(PALETTE.mint, 0.24);
      this.fx.burst(cx, cy, PALETTE.mint, 26, 320, 'shard');
      this.fx.popup(cx, cy - 10, `+${totalPts}`, PALETTE.mint, 32);

      const nextTier = 1 + Math.floor(this.roundsCleared / 3);
      if (nextTier > this.tier) {
        this.tier = nextTier;
        this.blitzTimeLeft = Math.min(this.duration + 12, this.blitzTimeLeft + 4);
        this.audio.playTierUp();
        this.fx.popup(cx, cy - 66, `TIER ${this.tier} · +4s BONUS!`, PALETTE.gold, 28);
      }
    } else {
      this.combo = 0;
      this.lives = Math.max(0, this.lives - 1);
      this.lastOutcome = {
        success: false,
        label: outcome.callout ?? 'MISS!',
        points: 0,
      };
      this.audio.playFail();
      this.fx.addHitstop(0.065);
      this.fx.flash(PALETTE.coral, 0.36);
      this.fx.shake(16);
    }

    if (this.inRoomMatch) {
      this.net.sendRoomProgress(this.score, this.lives, this.roundsCleared, false);
    }

    this.activeTwist = null;
    this.phase = 'result';
    this.phaseTimer = RESULT_DURATION;
    this.emitSnapshot(true);
  }

  private async finishRun(reason: 'lives' | 'time'): Promise<void> {
    this.activeGame = null;
    this.activeMeta = null;
    this.activeTwist = null;
    this.net.clearVote();

    if (this.inRoomMatch) {
      this.net.sendRoomProgress(this.score, this.lives, this.roundsCleared, true);
    }

    // Save to real server leaderboard (fallback to local only if server unreachable)
    const serverRes = await this.net.submitScore({
      tag: this.playerTag,
      score: this.score,
      rounds: this.roundsCleared,
      tier: this.tier,
      mode: this.mode,
      duration: this.duration,
    });

    let entryId = '';
    let rank = 1;
    let isNewBest = false;

    if (serverRes) {
      this.leaderboard = serverRes.entries;
      entryId = serverRes.entry.id;
      rank = serverRes.rank;
      isNewBest = serverRes.isNewBest;
    } else {
      const localRes = saveLocalScore(
        this.playerTag,
        this.score,
        this.roundsCleared,
        this.tier,
        this.mode,
        this.duration
      );
      this.leaderboard = localRes.entries;
      entryId = localRes.entryId;
      rank = localRes.rank;
      isNewBest = localRes.isNewBest;
    }

    this.gameover = {
      score: this.score,
      roundsCleared: this.roundsCleared,
      bestCombo: this.bestCombo,
      tier: this.tier,
      duration: this.duration,
      reason,
      isNewBest,
      rank,
      playerTag: this.playerTag,
      entryId,
      mode: this.mode,
      isRoomMatch: this.inRoomMatch,
    };
    this.phase = 'gameover';

    if (reason === 'time' || isNewBest) {
      this.audio.playGameOver(true);
      this.fx.confetti(this.width, this.height, isNewBest ? 72 : 38);
    } else {
      this.audio.playGameOver(false);
    }
    this.emitSnapshot(true);
  }

  private tick(rawDt: number): void {
    const dt = this.fx.consumeHitstop(rawDt);
    this.arena.update(
      dt,
      this.input.pointerX / Math.max(1, this.width),
      this.input.pointerY / Math.max(1, this.height)
    );
    this.fx.update(rawDt);

    const urgent =
      this.phase === 'play' && (this.roundTimeLeft <= 1.8 || this.blitzTimeLeft <= 10);
    this.audio.updateBeat(
      rawDt,
      this.phase === 'play',
      this.getSpeedMultiplier(),
      urgent
    );

    if (this.phase === 'intro') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = 'play';
        this.emitSnapshot(true);
      }
    } else if (this.phase === 'play') {
      this.blitzTimeLeft = Math.max(0, this.blitzTimeLeft - dt);
      this.roundTimeLeft = Math.max(0, this.roundTimeLeft - dt);

      const sec = Math.ceil(this.roundTimeLeft);
      if (this.roundTimeLeft <= 2.0 && this.roundTimeLeft > 0 && sec !== this.lastTickSecond) {
        this.lastTickSecond = sec;
        this.audio.playCountdownTick(this.roundTimeLeft <= 1.0);
      }

      if (this.activeGame) {
        const outcome = this.activeGame.update(dt, this.roundTimeLeft, this.getMicroContext());
        if (outcome) {
          this.resolveRound(outcome);
          return;
        }
      }

      if (this.roundTimeLeft <= 0) {
        const expireOutcome = this.activeGame?.getTimeBonusOnExpire?.() ?? {
          success: false,
          bonusPoints: 0,
          callout: 'TIME EXPIRED',
        };
        this.resolveRound(expireOutcome);
      }
    } else if (this.phase === 'result') {
      this.phaseTimer -= rawDt;
      if (this.phaseTimer <= 0) {
        if (this.lives <= 0) {
          void this.finishRun('lives');
          return;
        }
        if (this.blitzTimeLeft <= 0) {
          void this.finishRun('time');
          return;
        }
        if (this.mode === 'booth' && this.roundsPlayed > 0 && this.roundsPlayed % 3 === 0) {
          this.net.startVote(this.lives, MAX_LIVES, 3.0);
          this.phase = 'vote';
          this.audio.playVoteStart();
          this.emitSnapshot(true);
        } else {
          this.beginNextRound();
        }
      }
    } else if (this.phase === 'vote') {
      const res = this.net.update(rawDt);
      if (res.done && res.winner) {
        this.activeTwist = res.winner;
        this.audio.playTierUp();
        this.fx.popup(
          this.width / 2,
          this.height * 0.24,
          `${res.winner.category}: ${res.winner.label}`,
          res.winner.accent,
          28
        );
        this.beginNextRound();
        return;
      }
    }

    this.snapshotTimer -= rawDt;
    if (this.snapshotTimer <= 0) {
      this.snapshotTimer = 0.06;
      this.emitSnapshot(false);
    }
  }

  private render(): void {
    const c = this.ctx;
    const w = this.width;
    const h = this.height;
    const shake = this.fx.getShakeOffset();
    const accent = this.activeMeta?.accent ?? PALETTE.sky;
    const gameplayMode =
      this.phase === 'intro' ||
      this.phase === 'play' ||
      this.phase === 'result' ||
      this.phase === 'vote';
    const urgent =
      this.phase === 'play' && (this.roundTimeLeft <= 1.6 || this.blitzTimeLeft <= 10);

    c.save();
    c.translate(shake.x, shake.y);

    this.arena.drawBackdrop(
      c,
      w,
      h,
      accent,
      this.getSpeedMultiplier(),
      urgent,
      this.activeTwist,
      gameplayMode
    );

    if (this.activeGame && (this.phase === 'play' || this.phase === 'result')) {
      const b = this.getPlayBounds();
      c.save();
      c.fillStyle = 'rgba(6, 12, 24, 0.56)';
      c.strokeStyle = urgent
        ? 'rgba(255, 61, 94, 0.72)'
        : this.activeTwist
          ? this.activeTwist.accent
          : 'rgba(116, 224, 255, 0.34)';
      c.lineWidth = 2;
      this.chamferPanel(c, b.x, b.y, b.w, b.h, 20);
      c.fill();
      c.stroke();

      c.fillStyle = this.activeTwist?.accent ?? PALETTE.skyBright;
      c.fillRect(b.x + 28, b.y - 2, 70, 4);
      c.fillRect(b.x + b.w - 98, b.y + b.h - 2, 70, 4);
      c.restore();

      this.activeGame.render(c, this.roundTimeLeft, this.getMicroContext());

      this.arena.drawBlackoutMask(
        c,
        w,
        h,
        this.input.pointerInside ? this.input.pointerX : w / 2,
        this.input.pointerInside ? this.input.pointerY : h / 2,
        this.activeTwist
      );
    }

    this.arena.drawPostProcess(c, w, h);
    this.fx.render(c, w, h);
    c.restore();
  }

  private chamferPanel(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    cut: number
  ): void {
    c.beginPath();
    c.moveTo(x + cut, y);
    c.lineTo(x + w, y);
    c.lineTo(x + w, y + h - cut);
    c.lineTo(x + w - cut, y + h);
    c.lineTo(x, y + h);
    c.lineTo(x, y + cut);
    c.closePath();
  }

  private emitSnapshot(force: boolean): void {
    if (!force && (this.phase === 'title' || this.phase === 'lobby')) return;
    this.onSnapshot({
      phase: this.phase,
      mode: this.mode,
      duration: this.duration,
      lbFilter: this.lbFilter,
      score: this.score,
      bestScore: this.leaderboard[0]?.score ?? 0,
      lives: this.lives,
      maxLives: MAX_LIVES,
      combo: this.combo,
      roundsCleared: this.roundsCleared,
      tier: this.tier,
      speedMult: this.getSpeedMultiplier(),
      blitzTimeLeft: this.blitzTimeLeft,
      blitzDuration: this.duration,
      roundTimeLeft: this.roundTimeLeft,
      roundDuration: this.roundDuration,
      activeMeta: this.activeMeta,
      activeTwist: this.activeTwist,
      lastOutcome: this.lastOutcome,
      vote: this.net.getSnapshot(),
      liveFans: this.net.getLiveFans(),
      voteUrl: this.net.getVoteUrl(),
      baseJoinUrl: this.net.getBaseJoinUrl(),
      clientId: this.net.getClientId(),
      room: this.room,
      roomError: this.roomError,
      muted: this.audio.isMuted(),
      gameover: this.gameover,
      leaderboard: this.leaderboard,
      playerTag: this.playerTag,
      serverConnected: this.net.isConnected(),
    });
  }
}

import { PALETTE } from '../types';
import type { MicroGameContext, MicroGameInstance, PlayBounds } from './index';

type TeamHabit = 'RUSHER' | 'FAKER' | 'SPLITTER';

interface LaneRect {
  label: string;
  keyHint: string;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

interface EnemyDot {
  startX: number;
  startY: number;
  showLane: number;
  realLane: number;
  isDecoy: boolean;
  delay: number;
}

const LANE_LABELS = ['ALPHA', 'BETA', 'GAMMA'];

export class FakeMicroGame implements MicroGameInstance {
  public readonly id = 'fake' as const;
  private laneCount = 3;
  private habit: TeamHabit = 'RUSHER';
  private realLane = 0;
  private fakeLane = 1;
  private dots: EnemyDot[] = [];
  private elapsed = 0;
  private fogDropped = false;
  private fogTime = 1.65;
  private pickedLane: number | null = null;
  private revealTimer = 0;
  private hoveredLane: number | null = null;
  private pendingSuccess = false;
  private pendingBonus = 0;

  public init(ctx: MicroGameContext): void {
    this.elapsed = 0;
    this.fogDropped = false;
    this.pickedLane = null;
    this.revealTimer = 0;
    this.hoveredLane = null;
    this.pendingSuccess = false;
    this.pendingBonus = 0;

    this.laneCount = ctx.tier >= 2 || ctx.twist?.id === 'precision' ? 3 : 2;
    this.fogTime = Math.max(1.25, 1.85 / Math.min(1.4, ctx.speedMult));

    const habitRoll = Math.random();
    if (ctx.tier === 1 && habitRoll < 0.45) {
      this.habit = 'RUSHER';
    } else if (habitRoll < 0.34) {
      this.habit = 'RUSHER';
    } else if (habitRoll < 0.72) {
      this.habit = 'FAKER';
    } else {
      this.habit = 'SPLITTER';
    }

    this.realLane = Math.floor(Math.random() * this.laneCount);
    this.fakeLane = (this.realLane + 1 + Math.floor(Math.random() * (this.laneCount - 1))) % this.laneCount;

    this.dots = [];
    for (let i = 0; i < 5; i++) {
      let showLane = this.realLane;
      let realLane = this.realLane;
      let isDecoy = false;

      if (this.habit === 'FAKER') {
        showLane = this.fakeLane;
        realLane = this.realLane;
      } else if (this.habit === 'SPLITTER') {
        if (i < 2) {
          showLane = this.fakeLane;
          realLane = this.fakeLane;
          isDecoy = true;
        } else {
          showLane = this.realLane;
          realLane = this.realLane;
        }
      }

      this.dots.push({
        startX: 0.5 + (i - 2) * 0.055,
        startY: 0.86 + (i % 2) * 0.04,
        showLane,
        realLane,
        isDecoy,
        delay: i * 0.05,
      });
    }
  }

  private getLanes(b: PlayBounds): LaneRect[] {
    const gap = Math.max(16, b.w * 0.04);
    const totalPad = gap * (this.laneCount + 1);
    const lw = (b.w - totalPad) / this.laneCount;
    const lh = Math.min(138, b.h * 0.31);
    const ly = b.y + 52;
    const out: LaneRect[] = [];
    for (let i = 0; i < this.laneCount; i++) {
      const lx = b.x + gap + i * (lw + gap);
      out.push({
        label: LANE_LABELS[i],
        keyHint: `${i + 1}`,
        x: lx,
        y: ly,
        w: lw,
        h: lh,
        cx: lx + lw / 2,
        cy: ly + lh / 2,
      });
    }
    return out;
  }

  public update(dt: number, _timeLeft: number, ctx: MicroGameContext) {
    this.elapsed += dt;

    if (!this.fogDropped && this.elapsed >= this.fogTime) {
      this.fogDropped = true;
      ctx.audio.playFogDrop();
      ctx.fx.shake(4.5);
    }

    // Hover highlight
    if (this.pickedLane === null && ctx.input.pointerInside) {
      const lanes = this.getLanes(ctx.bounds);
      this.hoveredLane = null;
      for (let i = 0; i < lanes.length; i++) {
        const l = lanes[i];
        if (
          ctx.input.pointerX >= l.x &&
          ctx.input.pointerX <= l.x + l.w &&
          ctx.input.pointerY >= l.y &&
          ctx.input.pointerY <= ctx.bounds.y + ctx.bounds.h
        ) {
          this.hoveredLane = i;
          break;
        }
      }
    }

    // Brief dramatic reveal after player locks their call
    if (this.pickedLane !== null) {
      this.revealTimer += dt;
      if (this.revealTimer >= 0.72) {
        return {
          success: this.pendingSuccess,
          bonusPoints: this.pendingBonus,
          callout: this.pendingSuccess
            ? this.pendingBonus >= 100
              ? 'MIND READER!'
              : 'GOOD READ!'
            : 'OUTPLAYED!',
        };
      }
    }

    return null;
  }

  public onPointerDown(px: number, py: number, ctx: MicroGameContext) {
    if (this.pickedLane !== null) return null;
    const lanes = this.getLanes(ctx.bounds);
    for (let i = 0; i < lanes.length; i++) {
      const l = lanes[i];
      if (px >= l.x && px <= l.x + l.w && py >= l.y && py <= ctx.bounds.y + ctx.bounds.h) {
        return this.commitPick(i, ctx);
      }
    }
    return null;
  }

  public onKeyDown(code: string, ctx: MicroGameContext) {
    if (this.pickedLane !== null) return null;
    if (code === 'Digit1' || code === 'Numpad1') return this.commitPick(0, ctx);
    if (code === 'Digit2' || code === 'Numpad2') return this.commitPick(1, ctx);
    if ((code === 'Digit3' || code === 'Numpad3') && this.laneCount >= 3) {
      return this.commitPick(2, ctx);
    }
    return null;
  }

  private commitPick(laneIndex: number, ctx: MicroGameContext) {
    if (laneIndex < 0 || laneIndex >= this.laneCount) return null;
    this.pickedLane = laneIndex;
    this.fogDropped = true;
    const lanes = this.getLanes(ctx.bounds);
    const chosen = lanes[laneIndex];
    const correct = laneIndex === this.realLane;
    this.pendingSuccess = correct;
    this.pendingBonus = correct ? (this.elapsed < this.fogTime + 1.1 ? 110 : 50) : 0;

    if (correct) {
      ctx.audio.playCrit();
      ctx.fx.burst(chosen.cx, chosen.cy, PALETTE.mint, 22, 260, 'shard');
      ctx.fx.ring(chosen.cx, chosen.cy, PALETTE.mint, 110, 4);
      ctx.fx.popup(
        chosen.cx,
        chosen.y - 10,
        this.pendingBonus >= 100 ? 'FAST READ! +110' : 'LOCKED!',
        PALETTE.mint,
        22
      );
    } else {
      ctx.audio.playFail();
      ctx.fx.shake(11);
      ctx.fx.burst(chosen.cx, chosen.cy, PALETTE.coral, 18, 230, 'shard');
      ctx.fx.popup(chosen.cx, chosen.y - 10, 'BAITED!', PALETTE.coral, 22);
    }
    return null;
  }

  public render(c: CanvasRenderingContext2D, _timeLeft: number, ctx: MicroGameContext): void {
    const b = ctx.bounds;
    const lanes = this.getLanes(b);
    const revealing = this.pickedLane !== null;

    // Habit badge (tells skilled players the enemy pattern!)
    const badgeColor =
      this.habit === 'RUSHER'
        ? PALETTE.skyBright
        : this.habit === 'FAKER'
          ? PALETTE.gold
          : PALETTE.coral;
    const habitTip =
      this.habit === 'RUSHER'
        ? 'COMMITS STRAIGHT'
        : this.habit === 'FAKER'
          ? 'SHOWS THEN SWITCHES'
          : '3 REAL · 2 DECOY';

    c.save();
    c.font = '800 13px "Segoe UI", system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const badgeText = `ENEMY HABIT: ${this.habit}  ·  ${habitTip}`;
    const bw = Math.min(b.w - 24, c.measureText(badgeText).width + 32);
    const bx = b.x + b.w / 2 - bw / 2;
    const by = b.y + 10;
    c.fillStyle = 'rgba(17, 27, 51, 0.92)';
    c.strokeStyle = badgeColor;
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(bx, by, bw, 30, 8);
    c.fill();
    c.stroke();
    c.fillStyle = badgeColor;
    c.fillText(badgeText, b.x + b.w / 2, by + 15);
    c.restore();

    // Draw relay lanes
    for (let i = 0; i < lanes.length; i++) {
      const l = lanes[i];
      const isHovered = this.hoveredLane === i && !revealing;
      const isPicked = this.pickedLane === i;
      const isReal = i === this.realLane;

      let stroke: string = PALETTE.border;
      let fill = 'rgba(17, 27, 51, 0.72)';
      if (revealing) {
        if (isReal) {
          stroke = PALETTE.mint;
          fill = 'rgba(46, 242, 162, 0.16)';
        } else if (isPicked) {
          stroke = PALETTE.coral;
          fill = 'rgba(255, 77, 109, 0.16)';
        }
      } else if (isHovered) {
        stroke = PALETTE.skyBright;
        fill = 'rgba(0, 174, 239, 0.16)';
      }

      // Faint lane corridor guide down to spawn
      c.save();
      c.strokeStyle = isReal && revealing ? 'rgba(46, 242, 162, 0.35)' : 'rgba(124, 231, 255, 0.1)';
      c.lineWidth = 2;
      c.setLineDash([8, 8]);
      c.beginPath();
      c.moveTo(l.cx, l.y + l.h);
      c.lineTo(b.x + b.w * 0.5, b.y + b.h * 0.88);
      c.stroke();
      c.restore();

      // Relay card
      c.save();
      c.fillStyle = fill;
      c.strokeStyle = stroke;
      c.lineWidth = isHovered || (revealing && (isReal || isPicked)) ? 3.5 : 2;
      c.beginPath();
      c.roundRect(l.x, l.y, l.w, l.h, 14);
      c.fill();
      c.stroke();

      // Key badge
      c.fillStyle = 'rgba(245, 250, 255, 0.12)';
      c.beginPath();
      c.roundRect(l.x + 12, l.y + 12, 26, 24, 6);
      c.fill();
      c.fillStyle = PALETTE.ice;
      c.font = '800 13px "Segoe UI", system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(l.keyHint, l.x + 25, l.y + 24);

      // Lane name
      c.fillStyle = PALETTE.white;
      c.font = '900 22px "Segoe UI", system-ui, sans-serif';
      c.fillText(l.label, l.cx, l.cy + 2);

      // Sub label
      c.font = '700 12px "Segoe UI", system-ui, sans-serif';
      if (revealing) {
        c.fillStyle = isReal ? PALETTE.mint : isPicked ? PALETTE.coral : PALETTE.muted;
        c.fillText(isReal ? 'REAL STRIKE' : isPicked ? 'DECOY!' : 'CLEAR', l.cx, l.cy + 30);
      } else {
        c.fillStyle = isHovered ? PALETTE.skyBright : PALETTE.muted;
        c.fillText('CLICK TO DEFEND', l.cx, l.cy + 30);
      }
      c.restore();
    }

    // Fog veil when active (before reveal)
    const fogTop = lanes[0].y + lanes[0].h + 18;
    const fogH = Math.max(40, b.y + b.h - fogTop - 10);
    if (this.fogDropped && !revealing) {
      c.save();
      const grad = c.createLinearGradient(0, fogTop, 0, fogTop + fogH);
      grad.addColorStop(0, 'rgba(12, 20, 38, 0.88)');
      grad.addColorStop(1, 'rgba(7, 12, 23, 0.94)');
      c.fillStyle = grad;
      c.beginPath();
      c.roundRect(b.x + 12, fogTop, b.w - 24, fogH, 12);
      c.fill();

      c.strokeStyle = 'rgba(124, 231, 255, 0.2)';
      c.lineWidth = 1.5;
      c.stroke();

      // Subtle radar pulse clue at the REAL lane edge!
      const realLane = lanes[this.realLane];
      const pulse = (Math.sin(this.elapsed * 7.5) + 1) / 2;
      c.strokeStyle = `rgba(255, 209, 102, ${0.2 + pulse * 0.55})`;
      c.lineWidth = 3;
      const clueY = fogTop + 26;
      c.beginPath();
      c.arc(realLane.cx, clueY, 10 + pulse * 22, 0, Math.PI * 2);
      c.stroke();

      // Faint second noise decoy ring on Splitter/Faker? No — keep clue fair & readable!
      c.fillStyle = 'rgba(245, 250, 255, 0.72)';
      c.font = '800 16px "Segoe UI", system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillText('FOG ACTIVE — CALL THE REAL STRIKE!', b.x + b.w / 2, fogTop + fogH * 0.56);
      c.restore();
    }

    // Enemy dots (visible before fog OR during reveal!)
    if (!this.fogDropped || revealing) {
      const showRatio = Math.min(1, this.elapsed / Math.max(0.2, this.fogTime * 0.95));
      for (const dot of this.dots) {
        const sx = b.x + dot.startX * b.w;
        const sy = b.y + dot.startY * b.h;
        const target = lanes[revealing ? dot.realLane : dot.showLane];
        const moveT = revealing
          ? Math.min(1, 0.5 + this.revealTimer * 1.1)
          : Math.max(0, Math.min(0.68, showRatio - dot.delay));
        const dx = sx + (target.cx - sx) * moveT;
        const dy = sy + (target.y + target.h + 14 - sy) * moveT;

        c.save();
        if (revealing) {
          c.strokeStyle = dot.isDecoy ? 'rgba(255, 209, 102, 0.35)' : 'rgba(255, 77, 109, 0.6)';
          c.lineWidth = dot.isDecoy ? 2 : 3;
          c.beginPath();
          c.moveTo(sx, sy);
          c.lineTo(dx, dy);
          c.stroke();
        }
        c.fillStyle = dot.isDecoy && revealing ? PALETTE.gold : PALETTE.coral;
        c.beginPath();
        c.arc(dx, dy, dot.isDecoy && revealing ? 6 : 9, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = PALETTE.white;
        c.lineWidth = 2;
        c.stroke();
        c.restore();
      }
    }
  }
}

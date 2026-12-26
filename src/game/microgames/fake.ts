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

interface ReconUnit {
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
  private units: ReconUnit[] = [];
  private elapsed = 0;
  private fogDropped = false;
  private fogTime = 1.65;
  private pickedLane: number | null = null;
  private revealTimer = 0;
  private hoveredLane: number | null = null;
  private pendingSuccess = false;
  private pendingBonus = 0;
  private callsDone = 0;
  private readonly callsRequired = 2;
  private totalBonus = 0;

  public init(ctx: MicroGameContext): void {
    this.callsDone = 0;
    this.totalBonus = 0;
    this.setupWave(ctx, 0);
  }

  private setupWave(ctx: MicroGameContext, waveIndex: number): void {
    this.elapsed = 0;
    this.fogDropped = false;
    this.pickedLane = null;
    this.revealTimer = 0;
    this.hoveredLane = null;
    this.pendingSuccess = false;
    this.pendingBonus = 0;

    this.laneCount = waveIndex > 0 || ctx.tier >= 2 || ctx.twist?.id === 'swarm' ? 3 : 2;
    this.fogTime = Math.max(1.2, 1.78 / Math.min(1.42, ctx.speedMult));

    const roll = Math.random();
    if (waveIndex === 0 && ctx.tier === 1 && roll < 0.45) this.habit = 'RUSHER';
    else if (waveIndex > 0 && roll < 0.55) this.habit = 'FAKER';
    else if (roll < 0.32) this.habit = 'RUSHER';
    else if (roll < 0.7) this.habit = 'FAKER';
    else this.habit = 'SPLITTER';

    this.realLane = Math.floor(Math.random() * this.laneCount);
    this.fakeLane =
      (this.realLane + 1 + Math.floor(Math.random() * (this.laneCount - 1))) % this.laneCount;

    this.units = [];
    for (let i = 0; i < 5; i++) {
      let showLane = this.realLane;
      let realLane = this.realLane;
      let isDecoy = false;
      if (this.habit === 'FAKER') {
        showLane = this.fakeLane;
      } else if (this.habit === 'SPLITTER' && i < 2) {
        showLane = this.fakeLane;
        realLane = this.fakeLane;
        isDecoy = true;
      }
      this.units.push({
        startX: 0.5 + (i - 2) * 0.055,
        startY: 0.87 + (i % 2) * 0.035,
        showLane,
        realLane,
        isDecoy,
        delay: i * 0.05,
      });
    }
  }

  private getLanes(b: PlayBounds): LaneRect[] {
    const gap = Math.max(16, b.w * 0.035);
    const lw = (b.w - gap * (this.laneCount + 1)) / this.laneCount;
    const lh = Math.min(134, b.h * 0.3);
    const ly = b.y + 56;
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
      ctx.fx.shake(5);
    }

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

    if (this.pickedLane !== null) {
      this.revealTimer += dt;
      if (this.revealTimer >= 0.72) {
        if (this.pendingSuccess) {
          this.callsDone++;
          this.totalBonus += this.pendingBonus;
          if (this.callsDone < this.callsRequired) {
            this.setupWave(ctx, this.callsDone);
            ctx.audio.playIntro();
            ctx.fx.popup(
              ctx.bounds.x + ctx.bounds.w / 2,
              ctx.bounds.y + 42,
              `CALL ${this.callsDone + 1}/${this.callsRequired}!`,
              PALETTE.gold,
              22
            );
            return null;
          }
          return {
            success: true,
            bonusPoints: this.totalBonus,
            callout: this.totalBonus >= 180 ? 'MASTERMIND!' : 'GOOD READS!',
          };
        }
        return {
          success: false,
          bonusPoints: 0,
          callout: 'BAITED!',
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
    this.pendingBonus = correct ? (this.elapsed < this.fogTime + 1.15 ? 115 : 55) : 0;

    if (correct) {
      ctx.audio.playCrit();
      ctx.fx.burst(chosen.cx, chosen.cy, PALETTE.mint, 24, 280, 'shard');
      ctx.fx.ring(chosen.cx, chosen.cy, PALETTE.mint, 118, 4);
      ctx.fx.popup(
        chosen.cx,
        chosen.y - 10,
        this.pendingBonus >= 100 ? 'READ! +115' : 'LOCKED!',
        PALETTE.mint,
        22
      );
    } else {
      ctx.audio.playFail();
      ctx.fx.shake(12);
      ctx.fx.burst(chosen.cx, chosen.cy, PALETTE.coral, 20, 240, 'shard');
      ctx.fx.popup(chosen.cx, chosen.y - 10, 'FEINT!', PALETTE.coral, 22);
    }
    return null;
  }

  public render(c: CanvasRenderingContext2D, _timeLeft: number, ctx: MicroGameContext): void {
    const b = ctx.bounds;
    const lanes = this.getLanes(b);
    const revealing = this.pickedLane !== null;

    // Subtle topographic tactical table contour lines + radar sweep
    c.save();
    c.beginPath();
    c.rect(b.x + 10, b.y + 46, b.w - 20, b.h - 56);
    c.clip();

    const rcx = b.x + b.w / 2;
    const rcy = b.y + b.h * 0.88;
    c.strokeStyle = 'rgba(71, 210, 255, 0.08)';
    c.lineWidth = 1.5;
    for (let r = 80; r < b.w; r += 75) {
      c.beginPath();
      c.arc(rcx, rcy, r, Math.PI, Math.PI * 2);
      c.stroke();
    }

    // Rotating tactical radar sweep wedge
    const sweepA = Math.PI + ((this.elapsed * 0.9) % 1) * Math.PI;
    const sweep = c.createRadialGradient(rcx, rcy, 10, rcx, rcy, b.w * 0.72);
    sweep.addColorStop(0, 'rgba(0, 174, 239, 0.12)');
    sweep.addColorStop(1, 'rgba(0, 174, 239, 0)');
    c.fillStyle = sweep;
    c.beginPath();
    c.moveTo(rcx, rcy);
    c.arc(rcx, rcy, b.w * 0.72, sweepA - 0.18, sweepA);
    c.closePath();
    c.fill();
    c.restore();

    // Chamfered squad habit intel strip
    const badgeColor =
      this.habit === 'RUSHER'
        ? PALETTE.skyBright
        : this.habit === 'FAKER'
          ? PALETTE.gold
          : PALETTE.coral;
    const habitTip =
      this.habit === 'RUSHER'
        ? 'PUSHES STRAIGHT'
        : this.habit === 'FAKER'
          ? 'FEINTS THEN PIVOTS'
          : '3 REAL · 2 DECOY';

    c.save();
    c.font = '700 13px "Chakra Petch", "Segoe UI", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const text = `CALL ${this.callsDone + 1}/${this.callsRequired}  //  ${this.habit} — ${habitTip}`;
    const bw = Math.min(b.w - 24, c.measureText(text).width + 40);
    const bx = b.x + b.w / 2 - bw / 2;
    const by = b.y + 10;
    c.fillStyle = 'rgba(7, 14, 28, 0.94)';
    c.strokeStyle = badgeColor;
    c.lineWidth = 2;
    this.chamferRect(c, bx, by, bw, 32, 10);
    c.fill();
    c.stroke();
    c.fillStyle = badgeColor;
    c.fillText(text, b.x + b.w / 2, by + 16);
    c.restore();

    // Sector relay cards (chamfered military HUD)
    for (let i = 0; i < lanes.length; i++) {
      const l = lanes[i];
      const hovered = this.hoveredLane === i && !revealing;
      const picked = this.pickedLane === i;
      const isReal = i === this.realLane;

      let stroke: string = 'rgba(116, 224, 255, 0.28)';
      let fill = 'rgba(10, 18, 34, 0.86)';
      if (revealing) {
        if (isReal) {
          stroke = PALETTE.mint;
          fill = 'rgba(12, 46, 36, 0.88)';
        } else if (picked) {
          stroke = PALETTE.coral;
          fill = 'rgba(54, 14, 26, 0.88)';
        }
      } else if (hovered) {
        stroke = PALETTE.skyBright;
        fill = 'rgba(14, 38, 66, 0.92)';
      }

      // Dashed approach vector line
      c.save();
      c.strokeStyle = isReal && revealing ? 'rgba(43, 242, 162, 0.5)' : 'rgba(116, 224, 255, 0.14)';
      c.lineWidth = 2;
      c.setLineDash([6, 8]);
      c.beginPath();
      c.moveTo(l.cx, l.y + l.h);
      c.lineTo(rcx, rcy);
      c.stroke();
      c.restore();

      c.save();
      c.fillStyle = fill;
      c.strokeStyle = stroke;
      c.lineWidth = hovered || (revealing && (isReal || picked)) ? 3 : 1.5;
      this.chamferRect(c, l.x, l.y, l.w, l.h, 14);
      c.fill();
      c.stroke();

      // Top accent trim bar
      c.fillStyle = revealing && isReal ? PALETTE.mint : revealing && picked ? PALETTE.coral : hovered ? PALETTE.skyBright : 'rgba(116, 224, 255, 0.25)';
      c.fillRect(l.x + 16, l.y, l.w - 32, 3);

      // Key badge
      c.fillStyle = 'rgba(245, 250, 255, 0.1)';
      c.fillRect(l.x + 12, l.y + 12, 24, 22);
      c.fillStyle = PALETTE.ice;
      c.font = '700 13px "Chakra Petch", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(l.keyHint, l.x + 24, l.y + 23);

      c.fillStyle = PALETTE.white;
      c.font = '700 24px "Chakra Petch", "Segoe UI", sans-serif';
      c.fillText(l.label, l.cx, l.cy + 2);

      c.font = '700 12px "Rajdhani", "Segoe UI", sans-serif';
      if (revealing) {
        c.fillStyle = isReal ? PALETTE.mint : picked ? PALETTE.coral : PALETTE.muted;
        c.fillText(isReal ? 'PRIMARY STRIKE' : picked ? 'DECOY SECTOR' : 'SECURE', l.cx, l.cy + 30);
      } else {
        c.fillStyle = hovered ? PALETTE.skyBright : PALETTE.muted;
        c.fillText('DEFEND SECTOR', l.cx, l.cy + 30);
      }
      c.restore();
    }

    // Fog veil + live seismic clue pulse
    const fogTop = lanes[0].y + lanes[0].h + 18;
    const fogH = Math.max(46, b.y + b.h - fogTop - 10);
    if (this.fogDropped && !revealing) {
      c.save();
      const grad = c.createLinearGradient(0, fogTop, 0, fogTop + fogH);
      grad.addColorStop(0, 'rgba(6, 13, 27, 0.9)');
      grad.addColorStop(1, 'rgba(4, 8, 17, 0.96)');
      c.fillStyle = grad;
      this.chamferRect(c, b.x + 14, fogTop, b.w - 28, fogH, 12);
      c.fill();
      c.strokeStyle = 'rgba(116, 224, 255, 0.22)';
      c.lineWidth = 1.5;
      c.stroke();

      // Seismic ping clue on true lane
      const realLane = lanes[this.realLane];
      const p = (Math.sin(this.elapsed * 8) + 1) / 2;
      c.strokeStyle = `rgba(255, 206, 79, ${0.26 + p * 0.6})`;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(realLane.cx, fogTop + 26, 8 + p * 24, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(realLane.cx, fogTop + 26, 4 + p * 12, 0, Math.PI * 2);
      c.stroke();

      c.fillStyle = 'rgba(244, 249, 255, 0.78)';
      c.font = '700 17px "Chakra Petch", sans-serif';
      c.textAlign = 'center';
      c.fillText('SIGNAL JAMMED — CALL THE REAL STRIKE', b.x + b.w / 2, fogTop + fogH * 0.6);
      c.restore();
    }

    // Recon units (sharp diamond markers + glowing paths)
    if (!this.fogDropped || revealing) {
      const showRatio = Math.min(1, this.elapsed / Math.max(0.2, this.fogTime * 0.94));
      for (const u of this.units) {
        const sx = b.x + u.startX * b.w;
        const sy = b.y + u.startY * b.h;
        const target = lanes[revealing ? u.realLane : u.showLane];
        const moveT = revealing
          ? Math.min(1, 0.52 + this.revealTimer * 1.1)
          : Math.max(0, Math.min(0.68, showRatio - u.delay));
        const dx = sx + (target.cx - sx) * moveT;
        const dy = sy + (target.y + target.h + 14 - sy) * moveT;

        c.save();
        if (revealing) {
          c.strokeStyle = u.isDecoy ? 'rgba(255, 206, 79, 0.35)' : 'rgba(255, 61, 94, 0.65)';
          c.lineWidth = u.isDecoy ? 2 : 3;
          c.beginPath();
          c.moveTo(sx, sy);
          c.lineTo(dx, dy);
          c.stroke();
        }
        c.translate(dx, dy);
        c.rotate(Math.PI / 4);
        const s = u.isDecoy && revealing ? 6 : 8;
        c.fillStyle = u.isDecoy && revealing ? PALETTE.gold : PALETTE.coral;
        c.strokeStyle = PALETTE.white;
        c.lineWidth = 1.8;
        c.fillRect(-s, -s, s * 2, s * 2);
        c.strokeRect(-s, -s, s * 2, s * 2);
        c.restore();
      }
    }
  }

  private chamferRect(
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
}

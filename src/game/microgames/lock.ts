import { PALETTE } from '../types';
import type { MicroGameContext, MicroGameInstance } from './index';

function normalizeAngle(a: number): number {
  let r = a % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r;
}

function angleInArc(angle: number, start: number, span: number): boolean {
  const a = normalizeAngle(angle);
  const s = normalizeAngle(start);
  const diff = normalizeAngle(a - s);
  return diff <= span;
}

export class LockMicroGame implements MicroGameInstance {
  public readonly id = 'lock' as const;
  private needle = 0;
  private dir = 1;
  private speed = 2.9;
  private arcStart = 0;
  private arcSpan = 0.85;
  private locksRequired = 1;
  private locksDone = 0;
  private jamTimer = 0;

  public init(ctx: MicroGameContext): void {
    this.locksRequired = ctx.tier >= 3 ? 2 : 1;
    this.locksDone = 0;
    this.jamTimer = 0;
    this.dir = Math.random() < 0.5 ? 1 : -1;
    const isMicro = ctx.twist?.id === 'precision';
    this.arcSpan = isMicro ? 0.58 : Math.max(0.62, 0.94 - (ctx.tier - 1) * 0.06);
    this.speed = (2.8 + (ctx.tier - 1) * 0.25) * Math.min(1.42, ctx.speedMult);
    this.needle = Math.random() * Math.PI * 2;
    this.pickNewArc();
  }

  private pickNewArc(): void {
    // Keep target arc a fair distance away from the current needle
    this.arcStart = normalizeAngle(
      this.needle + this.dir * (1.7 + Math.random() * 2.2) - this.arcSpan / 2
    );
  }

  public update(dt: number, _timeLeft: number, _ctx: MicroGameContext) {
    if (this.jamTimer > 0) {
      this.jamTimer = Math.max(0, this.jamTimer - dt);
      return null;
    }
    this.needle = normalizeAngle(this.needle + this.dir * this.speed * dt);
    return null;
  }

  public onPointerDown(_x: number, _y: number, ctx: MicroGameContext) {
    return this.attemptLock(ctx);
  }

  public onKeyDown(code: string, ctx: MicroGameContext) {
    if (code === 'Space' || code === 'Enter') {
      return this.attemptLock(ctx);
    }
    return null;
  }

  private attemptLock(ctx: MicroGameContext) {
    if (this.jamTimer > 0) return null;
    const cx = ctx.bounds.x + ctx.bounds.w / 2;
    const cy = ctx.bounds.y + ctx.bounds.h * 0.52;
    const radius = Math.min(ctx.bounds.w, ctx.bounds.h) * 0.34;
    const tipX = cx + Math.cos(this.needle) * radius;
    const tipY = cy + Math.sin(this.needle) * radius;

    if (angleInArc(this.needle, this.arcStart, this.arcSpan)) {
      this.locksDone++;
      const arcMid = normalizeAngle(this.arcStart + this.arcSpan / 2);
      const distMid = Math.abs(normalizeAngle(this.needle - arcMid + Math.PI) - Math.PI);
      const perfect = distMid < this.arcSpan * 0.22;

      ctx.fx.addHitstop(0.045);
      ctx.fx.shake(perfect ? 8 : 5);
      ctx.fx.ring(cx, cy, perfect ? PALETTE.gold : PALETTE.mint, radius * 1.45, 5, 0.38);
      ctx.fx.burst(tipX, tipY, perfect ? PALETTE.gold : PALETTE.mint, 22, 280, 'shard');

      if (this.locksDone >= this.locksRequired) {
        ctx.audio.playCrit();
        return {
          success: true,
          bonusPoints: perfect ? 130 : 40,
          callout: perfect ? 'BULLSEYE!' : 'LOCKED!',
        };
      }

      // Stage 2 of double-lock!
      ctx.audio.playHit(4);
      this.dir *= -1;
      this.speed *= 1.12;
      this.arcSpan *= 0.88;
      this.pickNewArc();
      ctx.fx.popup(cx, cy - radius - 18, '1 MORE!', PALETTE.ice, 22);
      return null;
    }

    // Brief jam recoil on miss (fair & tense!)
    this.jamTimer = 0.42;
    ctx.audio.playFail();
    ctx.fx.shake(9);
    ctx.fx.burst(tipX, tipY, PALETTE.coral, 14, 210, 'shard');
    ctx.fx.popup(cx, cy - radius - 18, 'JAMMED!', PALETTE.coral, 20);
    return null;
  }

  public render(c: CanvasRenderingContext2D, _timeLeft: number, ctx: MicroGameContext): void {
    const cx = ctx.bounds.x + ctx.bounds.w / 2;
    const cy = ctx.bounds.y + ctx.bounds.h * 0.52;
    const radius = Math.min(ctx.bounds.w, ctx.bounds.h) * 0.34;
    const jammed = this.jamTimer > 0;

    c.save();
    // Outer decorative dial ring
    c.strokeStyle = 'rgba(124, 231, 255, 0.16)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(cx, cy, radius + 22, 0, Math.PI * 2);
    c.stroke();

    // Tick marks
    for (let i = 0; i < 24; i++) {
      const a = (Math.PI * 2 * i) / 24;
      const inner = i % 6 === 0 ? radius - 22 : radius - 14;
      c.strokeStyle = 'rgba(124, 231, 255, 0.25)';
      c.lineWidth = i % 6 === 0 ? 3 : 1.5;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      c.lineTo(cx + Math.cos(a) * (radius + 6), cy + Math.sin(a) * (radius + 6));
      c.stroke();
    }

    // Main dark track
    c.strokeStyle = 'rgba(17, 27, 51, 0.92)';
    c.lineWidth = 28;
    c.beginPath();
    c.arc(cx, cy, radius, 0, Math.PI * 2);
    c.stroke();

    // Glow target arc
    c.strokeStyle = jammed ? 'rgba(255, 77, 109, 0.45)' : PALETTE.skyBright;
    c.lineWidth = 24;
    c.lineCap = 'butt';
    c.beginPath();
    c.arc(cx, cy, radius, this.arcStart, this.arcStart + this.arcSpan);
    c.stroke();

    // Gold bullseye sweet spot in middle of target arc
    const mid = this.arcStart + this.arcSpan / 2;
    const sweet = this.arcSpan * 0.22;
    c.strokeStyle = PALETTE.gold;
    c.lineWidth = 26;
    c.beginPath();
    c.arc(cx, cy, radius, mid - sweet, mid + sweet);
    c.stroke();

    // Striker needle
    const tipX = cx + Math.cos(this.needle) * (radius + 18);
    const tipY = cy + Math.sin(this.needle) * (radius + 18);
    const tailX = cx + Math.cos(this.needle) * (radius - 26);
    const tailY = cy + Math.sin(this.needle) * (radius - 26);
    c.strokeStyle = jammed ? PALETTE.coral : PALETTE.white;
    c.lineWidth = 8;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(tailX, tailY);
    c.lineTo(tipX, tipY);
    c.stroke();

    // Center hub status
    c.fillStyle = PALETTE.panel;
    c.strokeStyle = jammed ? PALETTE.coral : PALETTE.sky;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(cx, cy, 48, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.fillStyle = jammed ? PALETTE.coral : PALETTE.white;
    c.font = '900 18px "Segoe UI", system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(
      jammed ? 'WAIT' : `${this.locksDone}/${this.locksRequired}`,
      cx,
      cy - 2
    );
    c.fillStyle = PALETTE.muted;
    c.font = '700 10px "Segoe UI", system-ui, sans-serif';
    c.fillText('SPACE / TAP', cx, cy + 16);

    c.restore();
  }
}

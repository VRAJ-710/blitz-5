import { PALETTE } from '../types';
import type { MicroGameContext, MicroGameInstance } from './index';

function normalizeAngle(a: number): number {
  let r = a % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r;
}

function angleInArc(angle: number, start: number, span: number): boolean {
  return normalizeAngle(normalizeAngle(angle) - normalizeAngle(start)) <= span;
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
  private gearAngle = 0;

  public init(ctx: MicroGameContext): void {
    this.locksRequired = ctx.twist?.id === 'swarm' || ctx.tier >= 3 ? 2 : 1;
    this.locksDone = 0;
    this.jamTimer = 0;
    this.dir = Math.random() < 0.5 ? 1 : -1;
    const isTight = ctx.twist?.id === 'swarm';
    this.arcSpan = isTight ? 0.56 : Math.max(0.62, 0.92 - (ctx.tier - 1) * 0.06);
    this.speed = (2.85 + (ctx.tier - 1) * 0.25) * Math.min(1.45, ctx.speedMult);
    this.needle = Math.random() * Math.PI * 2;
    this.pickNewArc();
  }

  private pickNewArc(): void {
    this.arcStart = normalizeAngle(
      this.needle + this.dir * (1.7 + Math.random() * 2.2) - this.arcSpan / 2
    );
  }

  public update(dt: number, _timeLeft: number, _ctx: MicroGameContext) {
    this.gearAngle += dt * 0.45 * -this.dir;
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
    if (code === 'Space' || code === 'Enter') return this.attemptLock(ctx);
    return null;
  }

  private attemptLock(ctx: MicroGameContext) {
    if (this.jamTimer > 0) return null;
    const cx = ctx.bounds.x + ctx.bounds.w / 2;
    const cy = ctx.bounds.y + ctx.bounds.h * 0.51;
    const radius = Math.min(ctx.bounds.w, ctx.bounds.h) * 0.34;
    const tipX = cx + Math.cos(this.needle) * radius;
    const tipY = cy + Math.sin(this.needle) * radius;

    if (angleInArc(this.needle, this.arcStart, this.arcSpan)) {
      this.locksDone++;
      const mid = normalizeAngle(this.arcStart + this.arcSpan / 2);
      const dist = Math.abs(normalizeAngle(this.needle - mid + Math.PI) - Math.PI);
      const perfect = dist < this.arcSpan * 0.22;

      ctx.fx.addHitstop(0.048);
      ctx.fx.shake(perfect ? 10 : 6);
      ctx.fx.ring(cx, cy, perfect ? PALETTE.gold : PALETTE.mint, radius * 1.5, 6, 0.4);
      ctx.fx.burst(tipX, tipY, perfect ? PALETTE.gold : PALETTE.mint, 26, 310, 'shard');

      if (this.locksDone >= this.locksRequired) {
        ctx.audio.playCrit();
        return {
          success: true,
          bonusPoints: perfect ? 135 : 45,
          callout: perfect ? 'DEAD CENTER!' : 'UNLOCKED!',
        };
      }

      ctx.audio.playHit(4);
      this.dir *= -1;
      this.speed *= 1.12;
      this.arcSpan *= 0.88;
      this.pickNewArc();
      ctx.fx.popup(cx, cy - radius - 22, 'ONE MORE!', PALETTE.ice, 22);
      return null;
    }

    this.jamTimer = 0.42;
    ctx.audio.playFail();
    ctx.fx.shake(10);
    ctx.fx.burst(tipX, tipY, PALETTE.coral, 16, 230, 'shard');
    ctx.fx.popup(cx, cy - radius - 22, 'JAMMED!', PALETTE.coral, 20);
    return null;
  }

  public render(c: CanvasRenderingContext2D, _timeLeft: number, ctx: MicroGameContext): void {
    const cx = ctx.bounds.x + ctx.bounds.w / 2;
    const cy = ctx.bounds.y + ctx.bounds.h * 0.51;
    const radius = Math.min(ctx.bounds.w, ctx.bounds.h) * 0.34;
    const jammed = this.jamTimer > 0;

    c.save();
    // Outer brushed-titanium mounting bezel
    c.strokeStyle = '#253652';
    c.lineWidth = 10;
    c.beginPath();
    c.arc(cx, cy, radius + 24, 0, Math.PI * 2);
    c.stroke();

    // 4 bolted corner clamps
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + Math.PI / 4;
      const bx = cx + Math.cos(a) * (radius + 24);
      const by = cy + Math.sin(a) * (radius + 24);
      c.save();
      c.translate(bx, by);
      c.rotate(a);
      c.fillStyle = '#3B5172';
      c.fillRect(-8, -6, 16, 12);
      c.fillStyle = PALETTE.ice;
      c.beginPath();
      c.arc(0, 0, 2.2, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // Counter-rotating inner gear teeth
    c.save();
    c.translate(cx, cy);
    c.rotate(this.gearAngle);
    c.strokeStyle = 'rgba(116, 224, 255, 0.16)';
    c.lineWidth = 2;
    for (let i = 0; i < 32; i++) {
      const a = (Math.PI * 2 * i) / 32;
      const inner = i % 4 === 0 ? radius - 34 : radius - 26;
      c.beginPath();
      c.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      c.lineTo(Math.cos(a) * (radius - 16), Math.sin(a) * (radius - 16));
      c.stroke();
    }
    c.restore();

    // Recessed dark track
    c.strokeStyle = '#070E1C';
    c.lineWidth = 30;
    c.beginPath();
    c.arc(cx, cy, radius, 0, Math.PI * 2);
    c.stroke();

    // Luminous plasma arc target
    c.strokeStyle = jammed ? 'rgba(255, 61, 94, 0.35)' : 'rgba(0, 174, 239, 0.35)';
    c.lineWidth = 34;
    c.beginPath();
    c.arc(cx, cy, radius, this.arcStart, this.arcStart + this.arcSpan);
    c.stroke();

    c.strokeStyle = jammed ? PALETTE.coral : PALETTE.skyBright;
    c.lineWidth = 22;
    c.beginPath();
    c.arc(cx, cy, radius, this.arcStart, this.arcStart + this.arcSpan);
    c.stroke();

    // Gold ignition sweet spot
    const mid = this.arcStart + this.arcSpan / 2;
    const sweet = this.arcSpan * 0.22;
    c.strokeStyle = PALETTE.gold;
    c.lineWidth = 24;
    c.beginPath();
    c.arc(cx, cy, radius, mid - sweet, mid + sweet);
    c.stroke();

    // Motion trail behind striker
    const trailArc = -this.dir * 0.28;
    c.strokeStyle = jammed ? 'rgba(255, 61, 94, 0.3)' : 'rgba(147, 238, 255, 0.25)';
    c.lineWidth = 14;
    c.beginPath();
    c.arc(
      cx,
      cy,
      radius,
      this.dir > 0 ? this.needle + trailArc : this.needle,
      this.dir > 0 ? this.needle : this.needle + trailArc
    );
    c.stroke();

    // Mechanical striker arm
    const tipX = cx + Math.cos(this.needle) * (radius + 20);
    const tipY = cy + Math.sin(this.needle) * (radius + 20);
    const tailX = cx + Math.cos(this.needle) * (radius - 28);
    const tailY = cy + Math.sin(this.needle) * (radius - 28);
    c.strokeStyle = jammed ? PALETTE.coral : PALETTE.white;
    c.lineWidth = 8;
    c.lineCap = 'square';
    c.beginPath();
    c.moveTo(tailX, tailY);
    c.lineTo(tipX, tipY);
    c.stroke();

    // Brushed center vault core
    const hub = c.createRadialGradient(cx - 12, cy - 12, 8, cx, cy, 56);
    hub.addColorStop(0, '#2D4164');
    hub.addColorStop(0.6, '#101B30');
    hub.addColorStop(1, '#060B16');
    c.fillStyle = hub;
    c.strokeStyle = jammed ? PALETTE.coral : PALETTE.skyBright;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(cx, cy, 52, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.fillStyle = jammed ? PALETTE.coral : PALETTE.white;
    c.font = '700 22px "Chakra Petch", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(jammed ? 'JAM' : `${this.locksDone}/${this.locksRequired}`, cx, cy - 4);
    c.fillStyle = PALETTE.muted;
    c.font = '700 11px "Rajdhani", sans-serif';
    c.fillText('SPACE / CLICK', cx, cy + 16);

    c.restore();
  }
}

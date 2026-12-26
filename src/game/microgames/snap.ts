import { PALETTE } from '../types';
import type { MicroGameContext, MicroGameInstance } from './index';

interface Target {
  x: number;
  y: number;
  radius: number;
  spawnTime: number;
  age: number;
  hit: boolean;
  hitAge: number;
  critWindowStart: number;
  critWindowEnd: number;
}

export class SnapMicroGame implements MicroGameInstance {
  public readonly id = 'snap' as const;
  private targets: Target[] = [];
  private elapsed = 0;
  private hits = 0;
  private crits = 0;

  public init(ctx: MicroGameContext): void {
    this.targets = [];
    this.elapsed = 0;
    this.hits = 0;
    this.crits = 0;

    const { x, y, w, h } = ctx.bounds;
    const isMicro = ctx.twist?.id === 'precision';
    const baseRadius = Math.max(28, Math.min(w, h) * (isMicro ? 0.088 : 0.112));
    const padX = baseRadius + 28;
    const padY = baseRadius + 28;
    const minDist = baseRadius * 2.75;

    for (let i = 0; i < 3; i++) {
      let tx = x + w / 2;
      let ty = y + h / 2;
      for (let attempt = 0; attempt < 36; attempt++) {
        const cx = x + padX + Math.random() * Math.max(10, w - padX * 2);
        const cy = y + padY + Math.random() * Math.max(10, h - padY * 2);
        const tooClose = this.targets.some((t) => Math.hypot(t.x - cx, t.y - cy) < minDist);
        if (!tooClose) {
          tx = cx;
          ty = cy;
          break;
        }
      }
      this.targets.push({
        x: tx,
        y: ty,
        radius: baseRadius,
        spawnTime: i * 0.18,
        age: 0,
        hit: false,
        hitAge: 0,
        critWindowStart: 0.2,
        critWindowEnd: 0.95,
      });
    }
  }

  public update(dt: number, _timeLeft: number, _ctx: MicroGameContext) {
    this.elapsed += dt;
    for (const t of this.targets) {
      if (t.hit) {
        t.hitAge += dt;
      } else if (this.elapsed >= t.spawnTime) {
        t.age += dt;
      }
    }
    return null;
  }

  public onPointerDown(px: number, py: number, ctx: MicroGameContext) {
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      if (t.hit || this.elapsed < t.spawnTime) continue;
      const dist = Math.hypot(px - t.x, py - t.y);
      if (dist <= t.radius * 1.18) {
        t.hit = true;
        this.hits++;
        const isCrit = t.age >= t.critWindowStart && t.age <= t.critWindowEnd;
        if (isCrit) {
          this.crits++;
          ctx.audio.playCrit();
          ctx.fx.addHitstop(0.038);
          ctx.fx.shake(7);
          ctx.fx.ring(t.x, t.y, PALETTE.gold, t.radius * 2.5, 5, 0.34);
          ctx.fx.burst(t.x, t.y, PALETTE.gold, 18, 290, 'shard');
          ctx.fx.popup(t.x, t.y - t.radius * 0.7, 'CRIT! +60', PALETTE.gold, 22);
        } else {
          ctx.audio.playHit(this.hits + 1);
          ctx.fx.shake(4);
          ctx.fx.ring(t.x, t.y, PALETTE.skyBright, t.radius * 2.1, 4, 0.28);
          ctx.fx.burst(t.x, t.y, PALETTE.skyBright, 13, 230, 'shard');
          ctx.fx.popup(t.x, t.y - t.radius * 0.65, 'SNAP!', PALETTE.ice, 19);
        }

        if (this.hits >= 3) {
          return {
            success: true,
            bonusPoints: this.crits * 60 + 40,
            callout: this.crits === 3 ? 'TRIPLE CRIT!' : this.crits > 0 ? 'SHARP!' : 'CLEAN!',
          };
        }
        return null;
      }
    }

    // Soft feedback on miss click
    ctx.fx.ring(px, py, 'rgba(255, 77, 109, 0.7)', 30, 2, 0.22);
    ctx.fx.shake(2.5);
    return null;
  }

  public render(c: CanvasRenderingContext2D, _timeLeft: number, ctx: MicroGameContext): void {
    // Remaining counter pills at top-center of play bounds
    const pillY = ctx.bounds.y + 18;
    const cx = ctx.bounds.x + ctx.bounds.w / 2;
    for (let i = 0; i < 3; i++) {
      const done = i < this.hits;
      c.save();
      c.translate(cx + (i - 1) * 34, pillY);
      c.fillStyle = done ? PALETTE.mint : 'rgba(124, 231, 255, 0.16)';
      c.strokeStyle = done ? PALETTE.mint : PALETTE.border;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, done ? 9 : 7.5, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.restore();
    }

    // Targets
    for (const t of this.targets) {
      if (this.elapsed < t.spawnTime || t.hit) continue;
      const pop = Math.min(1, t.age / 0.16);
      const scale = 0.55 + Math.sin(pop * Math.PI * 0.72) * 0.52;
      const r = t.radius * scale;
      const inCrit = t.age >= t.critWindowStart && t.age <= t.critWindowEnd;
      const critRatio = Math.max(0, 1 - t.age / (t.critWindowEnd + 0.12));

      c.save();
      c.translate(t.x, t.y);

      // Soft outer glow
      const glow = c.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.45);
      glow.addColorStop(0, inCrit ? 'rgba(255, 209, 102, 0.35)' : 'rgba(0, 174, 239, 0.3)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = glow;
      c.beginPath();
      c.arc(0, 0, r * 1.45, 0, Math.PI * 2);
      c.fill();

      // Shrinking gold crit timing ring
      if (critRatio > 0.02) {
        c.strokeStyle = inCrit ? PALETTE.gold : PALETTE.ice;
        c.lineWidth = inCrit ? 4 : 2.5;
        c.globalAlpha = 0.9;
        c.beginPath();
        c.arc(0, 0, r * (1.02 + critRatio * 0.68), 0, Math.PI * 2);
        c.stroke();
      }

      // Outer target ring
      c.globalAlpha = 1;
      c.fillStyle = 'rgba(10, 17, 32, 0.88)';
      c.strokeStyle = inCrit ? PALETTE.gold : PALETTE.skyBright;
      c.lineWidth = 4;
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      // Mid ring
      c.strokeStyle = PALETTE.white;
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(0, 0, r * 0.56, 0, Math.PI * 2);
      c.stroke();

      // Bullseye
      c.fillStyle = inCrit ? PALETTE.gold : PALETTE.coral;
      c.beginPath();
      c.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      c.fill();

      // Crosshair notches
      c.strokeStyle = PALETTE.ice;
      c.lineWidth = 2;
      for (let k = 0; k < 4; k++) {
        const a = (Math.PI / 2) * k;
        c.beginPath();
        c.moveTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82);
        c.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15);
        c.stroke();
      }
      c.restore();
    }

    // Crisp custom crosshair at pointer
    if (ctx.input.pointerInside) {
      const px = ctx.input.pointerX;
      const py = ctx.input.pointerY;
      c.save();
      c.translate(px, py);
      c.strokeStyle = PALETTE.white;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, 14, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.moveTo(-20, 0);
      c.lineTo(-9, 0);
      c.moveTo(9, 0);
      c.lineTo(20, 0);
      c.moveTo(0, -20);
      c.lineTo(0, -9);
      c.moveTo(0, 9);
      c.lineTo(0, 20);
      c.stroke();
      c.restore();
    }
  }
}

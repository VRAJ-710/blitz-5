import { PALETTE } from '../types';
import type { MicroGameContext, MicroGameInstance } from './index';

interface DroneTarget {
  x: number;
  y: number;
  radius: number;
  spawnTime: number;
  age: number;
  hit: boolean;
  rot: number;
  critStart: number;
  critEnd: number;
}

export class SnapMicroGame implements MicroGameInstance {
  public readonly id = 'snap' as const;
  private targets: DroneTarget[] = [];
  private elapsed = 0;
  private hits = 0;
  private crits = 0;
  private totalTargets = 3;

  public init(ctx: MicroGameContext): void {
    this.targets = [];
    this.elapsed = 0;
    this.hits = 0;
    this.crits = 0;
    this.totalTargets = ctx.twist?.id === 'swarm' ? 4 : 3;

    const { x, y, w, h } = ctx.bounds;
    const isTight = ctx.twist?.id === 'swarm';
    const baseRadius = Math.max(30, Math.min(w, h) * (isTight ? 0.092 : 0.112));
    const padX = baseRadius + 32;
    const padY = baseRadius + 32;
    const minDist = baseRadius * 2.55;

    for (let i = 0; i < this.totalTargets; i++) {
      let tx = x + w / 2;
      let ty = y + h / 2;
      for (let attempt = 0; attempt < 40; attempt++) {
        const cx = x + padX + Math.random() * Math.max(10, w - padX * 2);
        const cy = y + padY + Math.random() * Math.max(10, h - padY * 2);
        if (!this.targets.some((t) => Math.hypot(t.x - cx, t.y - cy) < minDist)) {
          tx = cx;
          ty = cy;
          break;
        }
      }
      this.targets.push({
        x: tx,
        y: ty,
        radius: baseRadius,
        spawnTime: i * 0.15,
        age: 0,
        hit: false,
        rot: Math.random() * Math.PI * 2,
        critStart: 0.18,
        critEnd: 0.96,
      });
    }
  }

  public update(dt: number, _timeLeft: number, _ctx: MicroGameContext) {
    this.elapsed += dt;
    for (const t of this.targets) {
      if (!t.hit && this.elapsed >= t.spawnTime) {
        t.age += dt;
        t.rot += dt * 1.1;
      }
    }
    return null;
  }

  public onPointerDown(px: number, py: number, ctx: MicroGameContext) {
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      if (t.hit || this.elapsed < t.spawnTime) continue;
      if (Math.hypot(px - t.x, py - t.y) <= t.radius * 1.2) {
        t.hit = true;
        this.hits++;
        const isCrit = t.age >= t.critStart && t.age <= t.critEnd;
        if (isCrit) {
          this.crits++;
          ctx.audio.playCrit();
          ctx.fx.addHitstop(0.042);
          ctx.fx.shake(8);
          ctx.fx.ring(t.x, t.y, PALETTE.gold, t.radius * 2.6, 5, 0.34);
          ctx.fx.burst(t.x, t.y, PALETTE.gold, 22, 320, 'shard');
          ctx.fx.burst(t.x, t.y, PALETTE.white, 8, 220, 'circle', 60);
          ctx.fx.popup(t.x, t.y - t.radius * 0.72, 'CRIT! +60', PALETTE.gold, 22);
        } else {
          ctx.audio.playHit(this.hits + 1);
          ctx.fx.shake(4.5);
          ctx.fx.ring(t.x, t.y, PALETTE.skyBright, t.radius * 2.2, 4, 0.28);
          ctx.fx.burst(t.x, t.y, PALETTE.skyBright, 16, 250, 'shard');
          ctx.fx.popup(t.x, t.y - t.radius * 0.65, 'KILL!', PALETTE.ice, 19);
        }

        if (this.hits >= this.totalTargets) {
          return {
            success: true,
            bonusPoints: this.crits * 60 + 40,
            callout:
              this.crits === this.totalTargets
                ? 'ACE!'
                : this.crits > 0
                  ? 'DEADEYE!'
                  : 'CLEARED!',
          };
        }
        return null;
      }
    }

    ctx.fx.ring(px, py, 'rgba(255, 61, 94, 0.68)', 28, 2, 0.22);
    ctx.fx.shake(2.5);
    return null;
  }

  public render(c: CanvasRenderingContext2D, _timeLeft: number, ctx: MicroGameContext): void {
    // Diegetic target count diamonds
    const pillY = ctx.bounds.y + 18;
    const cx = ctx.bounds.x + ctx.bounds.w / 2;
    for (let i = 0; i < this.totalTargets; i++) {
      const done = i < this.hits;
      c.save();
      c.translate(cx + (i - (this.totalTargets - 1) / 2) * 32, pillY);
      c.rotate(Math.PI / 4);
      c.fillStyle = done ? PALETTE.mint : 'rgba(12, 21, 40, 0.9)';
      c.strokeStyle = done ? PALETTE.mint : 'rgba(147, 238, 255, 0.45)';
      c.lineWidth = 2;
      c.fillRect(-7, -7, 14, 14);
      c.strokeRect(-7, -7, 14, 14);
      c.restore();
    }

    // Armored holographic hex-drone targets
    for (const t of this.targets) {
      if (this.elapsed < t.spawnTime || t.hit) continue;
      const pop = Math.min(1, t.age / 0.16);
      const r = t.radius * (0.55 + Math.sin(pop * Math.PI * 0.72) * 0.52);
      const inCrit = t.age >= t.critStart && t.age <= t.critEnd;
      const critRatio = Math.max(0, 1 - t.age / (t.critEnd + 0.14));
      const coreColor = inCrit ? PALETTE.gold : PALETTE.skyBright;

      c.save();
      c.translate(t.x, t.y);

      // Ambient plasma glow halo
      const halo = c.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.55);
      halo.addColorStop(0, inCrit ? 'rgba(255, 206, 79, 0.34)' : 'rgba(0, 174, 239, 0.28)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = halo;
      c.beginPath();
      c.arc(0, 0, r * 1.55, 0, Math.PI * 2);
      c.fill();

      // Shrinking locking calipers (Gold CRIT window)
      if (critRatio > 0.03) {
        const cr = r * (1.06 + critRatio * 0.72);
        c.strokeStyle = inCrit ? PALETTE.gold : PALETTE.ice;
        c.lineWidth = inCrit ? 3.5 : 2;
        for (let k = 0; k < 4; k++) {
          const a = k * (Math.PI / 2) + Math.PI / 4;
          c.beginPath();
          c.arc(0, 0, cr, a - 0.34, a + 0.34);
          c.stroke();
        }
      }

      // Armored rotating chassis segments (brushed gunmetal look)
      c.save();
      c.rotate(t.rot);
      for (let s = 0; s < 3; s++) {
        const a0 = (s * Math.PI * 2) / 3 + 0.16;
        const a1 = a0 + 1.55;
        c.strokeStyle = '#1D2D48';
        c.lineWidth = 11;
        c.beginPath();
        c.arc(0, 0, r * 0.94, a0, a1);
        c.stroke();

        c.strokeStyle = inCrit ? PALETTE.gold : '#6E91B8';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(0, 0, r * 1.01, a0 + 0.05, a1 - 0.05);
        c.stroke();
      }
      c.restore();

      // Metallic beveled dark plate
      const plate = c.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.08, 0, 0, r * 0.85);
      plate.addColorStop(0, '#2B3E5F');
      plate.addColorStop(0.55, '#101B30');
      plate.addColorStop(1, '#070C17');
      c.fillStyle = plate;
      c.beginPath();
      this.drawHex(c, 0, 0, r * 0.8);
      c.fill();
      c.strokeStyle = coreColor;
      c.lineWidth = 2.5;
      c.stroke();

      // Glowing iris shutter core
      c.strokeStyle = PALETTE.white;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      c.stroke();

      const coreGrad = c.createRadialGradient(0, 0, 2, 0, 0, r * 0.34);
      coreGrad.addColorStop(0, PALETTE.white);
      coreGrad.addColorStop(0.45, coreColor);
      coreGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = coreGrad;
      c.beginPath();
      c.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      c.fill();

      c.restore();
    }

    // Tactical esports reticle following pointer
    if (ctx.input.pointerInside) {
      const px = ctx.input.pointerX;
      const py = ctx.input.pointerY;
      c.save();
      c.translate(px, py);
      c.strokeStyle = PALETTE.ice;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, 15, 0.25, Math.PI - 0.25);
      c.stroke();
      c.beginPath();
      c.arc(0, 0, 15, Math.PI + 0.25, Math.PI * 2 - 0.25);
      c.stroke();
      c.fillStyle = PALETTE.coral;
      c.beginPath();
      c.arc(0, 0, 2.5, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.moveTo(-24, 0);
      c.lineTo(-10, 0);
      c.moveTo(10, 0);
      c.lineTo(24, 0);
      c.moveTo(0, -24);
      c.lineTo(0, -10);
      c.moveTo(0, 10);
      c.lineTo(0, 24);
      c.stroke();
      c.restore();
    }
  }

  private drawHex(c: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
    c.moveTo(cx + r, cy);
    for (let i = 1; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    c.closePath();
  }
}

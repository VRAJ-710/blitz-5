import { PALETTE } from '../types';
import type { MicroGameContext, MicroGameInstance } from './index';

interface HazardRing {
  x: number;
  y: number;
  radius: number;
  timer: number;
  duration: number;
  exploded: boolean;
  flash: number;
}

export class HoldMicroGame implements MicroGameInstance {
  public readonly id = 'hold' as const;
  private beaconX = 0.5;
  private beaconY = 0.52;
  private beaconVX = 0.14;
  private beaconVY = 0.09;
  private beaconR = 78;

  private playerX = 0.5;
  private playerY = 0.52;
  private targetX = 0.5;
  private targetY = 0.52;

  private charge = 0;
  private inside = true;
  private hazards: HazardRing[] = [];
  private hazardTimer = 0.7;
  private usingPointer = false;
  private lastPX: number | null = null;
  private lastPY: number | null = null;

  public init(ctx: MicroGameContext): void {
    this.beaconX = 0.5;
    this.beaconY = 0.52;
    const speed = 0.11 + (ctx.tier - 1) * 0.025;
    const ang = Math.random() * Math.PI * 2;
    this.beaconVX = Math.cos(ang) * speed;
    this.beaconVY = Math.sin(ang) * speed;

    const isMicro = ctx.twist?.id === 'precision';
    this.beaconR = Math.max(
      54,
      Math.min(ctx.bounds.w, ctx.bounds.h) * (isMicro ? 0.14 : 0.19)
    );

    this.playerX = 0.5;
    this.playerY = 0.52;
    this.targetX = 0.5;
    this.targetY = 0.52;
    this.charge = 0;
    this.inside = true;
    this.hazards = [];
    this.hazardTimer = 0.55;
    this.usingPointer = false;
    this.lastPX = null;
    this.lastPY = null;
  }

  public update(dt: number, _timeLeft: number, ctx: MicroGameContext) {
    const { x, y, w, h } = ctx.bounds;
    const mirrored = ctx.twist?.id === 'mirror';

    // Move beacon smoothly & bounce inside arena
    const padNormX = (this.beaconR + 24) / Math.max(1, w);
    const padNormY = (this.beaconR + 30) / Math.max(1, h);
    this.beaconX += this.beaconVX * Math.min(1.4, ctx.speedMult) * dt;
    this.beaconY += this.beaconVY * Math.min(1.4, ctx.speedMult) * dt;

    if (this.beaconX < padNormX) {
      this.beaconX = padNormX;
      this.beaconVX = Math.abs(this.beaconVX);
    } else if (this.beaconX > 1 - padNormX) {
      this.beaconX = 1 - padNormX;
      this.beaconVX = -Math.abs(this.beaconVX);
    }
    if (this.beaconY < padNormY) {
      this.beaconY = padNormY;
      this.beaconVY = Math.abs(this.beaconVY);
    } else if (this.beaconY > 1 - padNormY) {
      this.beaconY = 1 - padNormY;
      this.beaconVY = -Math.abs(this.beaconVY);
    }

    // Keyboard or pointer steering
    const dx =
      (ctx.input.keys.has('ArrowRight') || ctx.input.keys.has('KeyD') ? 1 : 0) -
      (ctx.input.keys.has('ArrowLeft') || ctx.input.keys.has('KeyA') ? 1 : 0);
    const dy =
      (ctx.input.keys.has('ArrowDown') || ctx.input.keys.has('KeyS') ? 1 : 0) -
      (ctx.input.keys.has('ArrowUp') || ctx.input.keys.has('KeyW') ? 1 : 0);

    if (dx !== 0 || dy !== 0) {
      this.usingPointer = false;
      const len = Math.hypot(dx, dy) || 1;
      const flip = mirrored ? -1 : 1;
      this.targetX = Math.max(0.05, Math.min(0.95, this.targetX + (dx / len) * flip * 0.85 * dt));
      this.targetY = Math.max(0.08, Math.min(0.92, this.targetY + (dy / len) * flip * 0.85 * dt));
    } else if (ctx.input.pointerInside) {
      const moved =
        this.lastPX === null ||
        this.lastPY === null ||
        Math.hypot(ctx.input.pointerX - this.lastPX, ctx.input.pointerY - this.lastPY) > 2;
      if (moved) this.usingPointer = true;
      this.lastPX = ctx.input.pointerX;
      this.lastPY = ctx.input.pointerY;
      if (this.usingPointer) {
        let nx = (ctx.input.pointerX - x) / Math.max(1, w);
        let ny = (ctx.input.pointerY - y) / Math.max(1, h);
        if (mirrored) {
          nx = 1 - nx;
          ny = 1 - ny;
        }
        this.targetX = Math.max(0.05, Math.min(0.95, nx));
        this.targetY = Math.max(0.08, Math.min(0.92, ny));
      }
    }

    this.playerX += (this.targetX - this.playerX) * Math.min(1, dt * 19);
    this.playerY += (this.targetY - this.playerY) * Math.min(1, dt * 19);

    const bx = x + this.beaconX * w;
    const by = y + this.beaconY * h;
    const px = x + this.playerX * w;
    const py = y + this.playerY * h;

    this.inside = Math.hypot(px - bx, py - by) <= this.beaconR + 8;

    if (this.inside) {
      this.charge += dt * 0.34; // ~2.95s inside to hit 100%!
      if (Math.random() < dt * 16) {
        ctx.fx.burst(px, py, PALETTE.mint, 1, 90, 'circle', -40);
      }
    } else {
      this.charge = Math.max(0, this.charge - dt * 0.14);
    }

    // Spawn dramatic coral artillery rings OUTSIDE the safe beacon
    this.hazardTimer -= dt;
    if (this.hazardTimer <= 0) {
      this.hazardTimer = Math.max(0.55, 0.95 / ctx.speedMult);
      const ang = Math.random() * Math.PI * 2;
      const dist = this.beaconR + 75 + Math.random() * 90;
      const hx = Math.max(x + 42, Math.min(x + w - 42, bx + Math.cos(ang) * dist));
      const hy = Math.max(y + 42, Math.min(y + h - 42, by + Math.sin(ang) * dist));
      this.hazards.push({
        x: hx,
        y: hy,
        radius: 56,
        timer: 0,
        duration: 0.65,
        exploded: false,
        flash: 0.25,
      });
    }

    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const hz = this.hazards[i];
      if (!hz.exploded) {
        hz.timer += dt;
        if (hz.timer >= hz.duration) {
          hz.exploded = true;
          ctx.audio.playSlam();
          ctx.fx.shake(4);
          ctx.fx.ring(hz.x, hz.y, PALETTE.coral, hz.radius * 1.4, 3, 0.28);
          ctx.fx.burst(hz.x, hz.y, PALETTE.coral, 10, 170, 'shard');
        }
      } else {
        hz.flash -= dt;
        if (hz.flash <= 0) this.hazards.splice(i, 1);
      }
    }

    if (this.charge >= 1) {
      ctx.audio.playCrit();
      ctx.fx.ring(bx, by, PALETTE.mint, this.beaconR * 2.2, 6, 0.42);
      ctx.fx.burst(bx, by, PALETTE.mint, 28, 300, 'shard');
      return {
        success: true,
        bonusPoints: 80,
        callout: 'ZONE SECURED!',
      };
    }

    return null;
  }

  public render(c: CanvasRenderingContext2D, _timeLeft: number, ctx: MicroGameContext): void {
    const { x, y, w, h } = ctx.bounds;
    const bx = x + this.beaconX * w;
    const by = y + this.beaconY * h;
    const px = x + this.playerX * w;
    const py = y + this.playerY * h;

    // Hazard telegraph rings
    for (const hz of this.hazards) {
      c.save();
      if (!hz.exploded) {
        const t = hz.timer / hz.duration;
        c.strokeStyle = PALETTE.coral;
        c.lineWidth = 2;
        c.globalAlpha = 0.35 + t * 0.55;
        c.beginPath();
        c.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
        c.stroke();

        c.fillStyle = PALETTE.coral;
        c.globalAlpha = 0.14 + t * 0.24;
        c.beginPath();
        c.arc(hz.x, hz.y, hz.radius * t, 0, Math.PI * 2);
        c.fill();
      } else {
        c.fillStyle = PALETTE.coral;
        c.globalAlpha = Math.max(0, hz.flash * 1.4);
        c.beginPath();
        c.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    // Safe beacon ring
    c.save();
    const glow = c.createRadialGradient(bx, by, 10, bx, by, this.beaconR * 1.25);
    glow.addColorStop(
      0,
      this.inside ? 'rgba(46, 242, 162, 0.26)' : 'rgba(255, 77, 109, 0.18)'
    );
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(bx, by, this.beaconR * 1.25, 0, Math.PI * 2);
    c.fill();

    c.strokeStyle = this.inside ? PALETTE.mint : PALETTE.coral;
    c.lineWidth = 4;
    c.setLineDash([12, 8]);
    c.beginPath();
    c.arc(bx, by, this.beaconR, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);

    // Charge progress arc on the beacon perimeter
    c.strokeStyle = PALETTE.white;
    c.lineWidth = 7;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(
      bx,
      by,
      this.beaconR + 10,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * Math.min(1, this.charge)
    );
    c.stroke();

    c.fillStyle = this.inside ? PALETTE.mint : PALETTE.coral;
    c.font = '900 18px "Segoe UI", system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(`${Math.round(this.charge * 100)}%`, bx, by - this.beaconR - 26);
    c.restore();

    // Player beacon avatar
    c.save();
    c.translate(px, py);
    c.fillStyle = this.inside ? PALETTE.white : PALETTE.coral;
    c.strokeStyle = this.inside ? PALETTE.mint : PALETTE.white;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(0, 0, 14, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();

    // Mirror note
    if (ctx.twist?.id === 'mirror') {
      c.save();
      c.fillStyle = 'rgba(123, 97, 255, 0.9)';
      c.font = '800 13px "Segoe UI", system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillText('⇄ STEERING MIRRORED', x + w / 2, y + 26);
      c.restore();
    }
  }
}

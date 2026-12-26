import { PALETTE } from '../types';
import type { MicroGameContext, MicroGameInstance } from './index';

interface OrbitalStrike {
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
  private strikes: OrbitalStrike[] = [];
  private strikeTimer = 0.7;
  private usingPointer = false;
  private lastPX: number | null = null;
  private lastPY: number | null = null;
  private rot = 0;

  public init(ctx: MicroGameContext): void {
    this.beaconX = 0.5;
    this.beaconY = 0.52;
    const speed = 0.11 + (ctx.tier - 1) * 0.025;
    const ang = Math.random() * Math.PI * 2;
    this.beaconVX = Math.cos(ang) * speed;
    this.beaconVY = Math.sin(ang) * speed;

    const isTight = ctx.twist?.id === 'swarm';
    this.beaconR = Math.max(54, Math.min(ctx.bounds.w, ctx.bounds.h) * (isTight ? 0.145 : 0.195));

    this.playerX = 0.5;
    this.playerY = 0.52;
    this.targetX = 0.5;
    this.targetY = 0.52;
    this.charge = 0;
    this.inside = true;
    this.strikes = [];
    this.strikeTimer = 0.5;
    this.usingPointer = false;
    this.lastPX = null;
    this.lastPY = null;
  }

  public update(dt: number, _timeLeft: number, ctx: MicroGameContext) {
    this.rot += dt * 0.7;
    const { x, y, w, h } = ctx.bounds;
    const mirrored = ctx.twist?.id === 'mirror';

    const padNormX = (this.beaconR + 28) / Math.max(1, w);
    const padNormY = (this.beaconR + 34) / Math.max(1, h);
    this.beaconX += this.beaconVX * Math.min(1.42, ctx.speedMult) * dt;
    this.beaconY += this.beaconVY * Math.min(1.42, ctx.speedMult) * dt;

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
      this.charge += dt * 0.34;
      if (Math.random() < dt * 18) {
        ctx.fx.burst(px, py, PALETTE.mint, 1, 100, 'circle', -50);
      }
    } else {
      this.charge = Math.max(0, this.charge - dt * 0.14);
    }

    this.strikeTimer -= dt;
    if (this.strikeTimer <= 0) {
      this.strikeTimer = Math.max(0.5, 0.92 / ctx.speedMult);
      const ang = Math.random() * Math.PI * 2;
      const dist = this.beaconR + 72 + Math.random() * 90;
      const hx = Math.max(x + 42, Math.min(x + w - 42, bx + Math.cos(ang) * dist));
      const hy = Math.max(y + 42, Math.min(y + h - 42, by + Math.sin(ang) * dist));
      this.strikes.push({
        x: hx,
        y: hy,
        radius: 56,
        timer: 0,
        duration: 0.62,
        exploded: false,
        flash: 0.28,
      });
    }

    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      if (!s.exploded) {
        s.timer += dt;
        if (s.timer >= s.duration) {
          s.exploded = true;
          ctx.audio.playSlam();
          ctx.fx.shake(5);
          ctx.fx.ring(s.x, s.y, PALETTE.coral, s.radius * 1.45, 3, 0.28);
          ctx.fx.burst(s.x, s.y, PALETTE.coral, 12, 190, 'shard');
        }
      } else {
        s.flash -= dt;
        if (s.flash <= 0) this.strikes.splice(i, 1);
      }
    }

    if (this.charge >= 1) {
      ctx.audio.playCrit();
      ctx.fx.ring(bx, by, PALETTE.mint, this.beaconR * 2.3, 6, 0.42);
      ctx.fx.burst(bx, by, PALETTE.mint, 30, 320, 'shard');
      return { success: true, bonusPoints: 80, callout: 'CAPTURED!' };
    }
    return null;
  }

  public render(c: CanvasRenderingContext2D, _timeLeft: number, ctx: MicroGameContext): void {
    const { x, y, w, h } = ctx.bounds;
    const bx = x + this.beaconX * w;
    const by = y + this.beaconY * h;
    const px = x + this.playerX * w;
    const py = y + this.playerY * h;

    // Orbital laser artillery strikes firing from overhead trusses
    for (const s of this.strikes) {
      c.save();
      if (!s.exploded) {
        const t = s.timer / s.duration;
        c.strokeStyle = PALETTE.coral;
        c.lineWidth = 2;
        c.globalAlpha = 0.32 + t * 0.6;
        c.beginPath();
        c.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        c.stroke();

        // Targeting cross ticks
        c.fillStyle = PALETTE.coral;
        c.globalAlpha = 0.1 + t * 0.22;
        c.beginPath();
        c.arc(s.x, s.y, s.radius * t, 0, Math.PI * 2);
        c.fill();
      } else {
        const a = Math.max(0, s.flash / 0.28);
        // Vertical orbital beam from stadium ceiling
        const beamGrad = c.createLinearGradient(s.x, y, s.x, s.y);
        beamGrad.addColorStop(0, 'rgba(255, 61, 94, 0)');
        beamGrad.addColorStop(1, `rgba(255, 61, 94, ${a * 0.85})`);
        c.fillStyle = beamGrad;
        c.fillRect(s.x - 16 * a, y, 32 * a, s.y - y);

        c.fillStyle = `rgba(255, 255, 255, ${a * 0.7})`;
        c.fillRect(s.x - 5 * a, y, 10 * a, s.y - y);

        c.fillStyle = PALETTE.coral;
        c.globalAlpha = a * 0.65;
        c.beginPath();
        c.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    // Forcefield hex pylon dome
    c.save();
    const glow = c.createRadialGradient(bx, by, 8, bx, by, this.beaconR * 1.3);
    glow.addColorStop(0, this.inside ? 'rgba(43, 242, 162, 0.28)' : 'rgba(255, 61, 94, 0.22)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(bx, by, this.beaconR * 1.3, 0, Math.PI * 2);
    c.fill();

    // Rotating armored boundary brackets
    c.save();
    c.translate(bx, by);
    c.rotate(this.rot);
    c.strokeStyle = this.inside ? PALETTE.mint : PALETTE.coral;
    c.lineWidth = 4;
    for (let i = 0; i < 6; i++) {
      const a0 = (i * Math.PI) / 3 + 0.1;
      c.beginPath();
      c.arc(0, 0, this.beaconR, a0, a0 + 0.82);
      c.stroke();
    }
    c.restore();

    // Segmented diegetic charge arc
    const totalSegs = 24;
    const filledSegs = Math.floor(this.charge * totalSegs);
    for (let i = 0; i < totalSegs; i++) {
      const a0 = -Math.PI / 2 + (i * Math.PI * 2) / totalSegs + 0.03;
      const a1 = a0 + (Math.PI * 2) / totalSegs - 0.06;
      c.strokeStyle = i < filledSegs ? PALETTE.white : 'rgba(244, 249, 255, 0.12)';
      c.lineWidth = 7;
      c.beginPath();
      c.arc(bx, by, this.beaconR + 12, a0, a1);
      c.stroke();
    }

    // Central orbital pylon core
    c.fillStyle = '#182842';
    c.strokeStyle = this.inside ? PALETTE.mint : PALETTE.coral;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(bx, by, 16, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = this.inside ? PALETTE.mint : PALETTE.coral;
    c.beginPath();
    c.arc(bx, by, 7, 0, Math.PI * 2);
    c.fill();

    // Energy tether connecting player to pylon core while charging!
    if (this.inside) {
      c.strokeStyle = 'rgba(43, 242, 162, 0.72)';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(bx, by);
      c.lineTo(px, py);
      c.stroke();
    }

    c.fillStyle = this.inside ? PALETTE.mint : PALETTE.coral;
    c.font = '700 20px "Chakra Petch", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(`${Math.round(this.charge * 100)}%`, bx, by - this.beaconR - 26);
    c.restore();

    // Player tactical shield drone marker
    c.save();
    c.translate(px, py);
    c.rotate(Math.PI / 4);
    c.fillStyle = this.inside ? PALETTE.white : PALETTE.coral;
    c.strokeStyle = this.inside ? PALETTE.mint : PALETTE.white;
    c.lineWidth = 2.5;
    c.fillRect(-10, -10, 20, 20);
    c.strokeRect(-10, -10, 20, 20);
    c.restore();

    if (ctx.twist?.id === 'mirror') {
      c.save();
      c.fillStyle = PALETTE.violet;
      c.font = '700 13px "Chakra Petch", sans-serif';
      c.textAlign = 'center';
      c.fillText('STEERING INVERTED', x + w / 2, y + 26);
      c.restore();
    }
  }
}

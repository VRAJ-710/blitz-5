import { PALETTE } from '../types';
import type { MicroGameContext, MicroGameInstance } from './index';

interface LaserWall {
  y: number;
  gapX: number;
  gapW: number;
  passed: boolean;
  thickness: number;
}

export class DodgeMicroGame implements MicroGameInstance {
  public readonly id = 'dodge' as const;
  private playerX = 0.5;
  private targetX = 0.5;
  private walls: LaserWall[] = [];
  private passedCount = 0;
  private closeCalls = 0;
  private trail: { x: number; y: number }[] = [];
  private lastPointerX: number | null = null;
  private usingPointer = false;

  public init(ctx: MicroGameContext): void {
    this.playerX = 0.5;
    this.targetX = 0.5;
    this.passedCount = 0;
    this.closeCalls = 0;
    this.trail = [];
    this.lastPointerX = null;
    this.usingPointer = false;
    this.walls = [];

    const isMicro = ctx.twist?.id === 'precision';
    const gapW = isMicro ? 0.19 : Math.max(0.21, 0.27 - (ctx.tier - 1) * 0.014);
    const waveCount = ctx.tier >= 3 ? 3 : 2;

    let prevGap = 0.5;
    for (let i = 0; i < waveCount; i++) {
      let gapX = 0.5;
      for (let a = 0; a < 12; a++) {
        const candidate = gapW * 0.65 + Math.random() * (1 - gapW * 1.3);
        if (Math.abs(candidate - prevGap) >= 0.24 || a === 11) {
          gapX = candidate;
          break;
        }
      }
      prevGap = gapX;
      this.walls.push({
        y: -0.08 - i * (waveCount === 3 ? 0.44 : 0.55),
        gapX,
        gapW,
        passed: false,
        thickness: 18,
      });
    }
  }

  public update(dt: number, _timeLeft: number, ctx: MicroGameContext) {
    const mirrored = ctx.twist?.id === 'mirror';
    const { x, y, w, h } = ctx.bounds;

    // Keyboard steering
    const left = ctx.input.keys.has('ArrowLeft') || ctx.input.keys.has('KeyA');
    const right = ctx.input.keys.has('ArrowRight') || ctx.input.keys.has('KeyD');
    const keyDir = (right ? 1 : 0) - (left ? 1 : 0);

    if (keyDir !== 0) {
      this.usingPointer = false;
      const move = keyDir * (mirrored ? -1 : 1) * (1.28 + (ctx.speedMult - 1) * 0.25);
      this.targetX = Math.max(0.06, Math.min(0.94, this.targetX + move * dt));
    } else if (ctx.input.pointerInside) {
      const moved =
        this.lastPointerX === null || Math.abs(ctx.input.pointerX - this.lastPointerX) > 2;
      if (moved) {
        this.usingPointer = true;
      }
      this.lastPointerX = ctx.input.pointerX;
      if (this.usingPointer) {
        const norm = (ctx.input.pointerX - x) / Math.max(1, w);
        const mapped = mirrored ? 1 - norm : norm;
        this.targetX = Math.max(0.06, Math.min(0.94, mapped));
      }
    }

    // Crisp responsive smoothing
    this.playerX += (this.targetX - this.playerX) * Math.min(1, dt * 22);

    const playerScreenX = x + this.playerX * w;
    const playerScreenY = y + h * 0.82;
    this.trail.push({ x: playerScreenX, y: playerScreenY });
    if (this.trail.length > 10) this.trail.shift();

    // Advance walls
    const wallSpeed = 0.44 * Math.min(1.48, ctx.speedMult);
    const shipHalf = 14 / Math.max(1, w);

    for (const wall of this.walls) {
      wall.y += wallSpeed * dt;
      const wallY = y + wall.y * h;
      const gapHalf = wall.gapW / 2;
      const gapLeft = wall.gapX - gapHalf;
      const gapRight = wall.gapX + gapHalf;

      // Collision window
      if (!wall.passed && Math.abs(wallY - playerScreenY) < wall.thickness * 0.72 + 12) {
        const insideGap =
          this.playerX - shipHalf > gapLeft && this.playerX + shipHalf < gapRight;
        if (!insideGap) {
          ctx.fx.burst(playerScreenX, playerScreenY, PALETTE.coral, 26, 300, 'shard');
          ctx.fx.ring(playerScreenX, playerScreenY, PALETTE.coral, 110, 5);
          ctx.fx.shake(14);
          return {
            success: false,
            bonusPoints: 0,
            callout: 'CLIPPED!',
          };
        }
      }

      if (!wall.passed && wallY > playerScreenY + 24) {
        wall.passed = true;
        this.passedCount++;
        const distLeft = Math.abs(this.playerX - gapLeft);
        const distRight = Math.abs(gapRight - this.playerX);
        const closeCall = Math.min(distLeft, distRight) < 0.055;
        if (closeCall) {
          this.closeCalls++;
          ctx.audio.playCloseCall();
          ctx.fx.popup(playerScreenX, playerScreenY - 34, 'CLOSE CALL! +60', PALETTE.gold, 20);
          ctx.fx.burst(playerScreenX, playerScreenY, PALETTE.gold, 12, 200, 'circle', 60);
        } else {
          ctx.audio.playHit(this.passedCount + 1);
          ctx.fx.burst(playerScreenX, playerScreenY, PALETTE.skyBright, 9, 170, 'circle', 40);
        }

        if (this.passedCount >= this.walls.length) {
          return {
            success: true,
            bonusPoints: this.closeCalls * 60 + 30,
            callout: this.closeCalls > 0 ? 'RAZOR CLEAN!' : 'EVADED!',
          };
        }
      }
    }

    return null;
  }

  public getTimeBonusOnExpire() {
    return {
      success: true,
      bonusPoints: this.closeCalls * 60,
      callout: 'SURVIVED!',
    };
  }

  public render(c: CanvasRenderingContext2D, _timeLeft: number, ctx: MicroGameContext): void {
    const { x, y, w, h } = ctx.bounds;
    const mirrored = ctx.twist?.id === 'mirror';

    // Subtle track guide lines
    c.save();
    c.strokeStyle = 'rgba(124, 231, 255, 0.14)';
    c.lineWidth = 2;
    c.strokeRect(x + 6, y + 6, w - 12, h - 12);

    if (mirrored) {
      c.fillStyle = 'rgba(123, 97, 255, 0.9)';
      c.font = '800 13px "Segoe UI", system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillText('⇄ STEERING MIRRORED', x + w / 2, y + 26);
    }

    // Laser walls
    for (const wall of this.walls) {
      const wy = y + wall.y * h;
      if (wy < y - 30 || wy > y + h + 30) continue;

      const gx = x + wall.gapX * w;
      const gw = wall.gapW * w;
      const leftEnd = gx - gw / 2;
      const rightStart = gx + gw / 2;

      // Safe gap floor glow preview
      c.fillStyle = 'rgba(46, 242, 162, 0.08)';
      c.fillRect(leftEnd, wy - 6, gw, 12);

      // Left laser beam
      if (leftEnd > x + 6) {
        this.drawBeamBar(c, x + 6, wy - wall.thickness / 2, leftEnd - (x + 6), wall.thickness);
      }
      // Right laser beam
      if (rightStart < x + w - 6) {
        this.drawBeamBar(
          c,
          rightStart,
          wy - wall.thickness / 2,
          x + w - 6 - rightStart,
          wall.thickness
        );
      }

      // Bright cyan gap pylons
      c.fillStyle = PALETTE.mint;
      c.fillRect(leftEnd - 4, wy - wall.thickness * 0.72, 8, wall.thickness * 1.44);
      c.fillRect(rightStart - 4, wy - wall.thickness * 0.72, 8, wall.thickness * 1.44);
    }

    // Player engine trail
    for (let i = 0; i < this.trail.length; i++) {
      const pt = this.trail[i];
      const a = (i + 1) / this.trail.length;
      c.globalAlpha = a * 0.42;
      c.fillStyle = PALETTE.skyBright;
      c.beginPath();
      c.arc(pt.x, pt.y + 12, 4 + a * 6, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;

    // Player chevron craft
    const px = x + this.playerX * w;
    const py = y + h * 0.82;
    const tilt = (this.targetX - this.playerX) * 1.6;
    c.save();
    c.translate(px, py);
    c.rotate(tilt);

    c.fillStyle = PALETTE.white;
    c.strokeStyle = PALETTE.sky;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, -22);
    c.lineTo(18, 16);
    c.lineTo(0, 8);
    c.lineTo(-18, 16);
    c.closePath();
    c.fill();
    c.stroke();

    c.fillStyle = PALETTE.skyBright;
    c.beginPath();
    c.arc(0, -2, 4.5, 0, Math.PI * 2);
    c.fill();
    c.restore();

    c.restore();
  }

  private drawBeamBar(
    c: CanvasRenderingContext2D,
    bx: number,
    by: number,
    bw: number,
    bh: number
  ): void {
    c.save();
    c.fillStyle = 'rgba(255, 77, 109, 0.28)';
    c.fillRect(bx, by - 5, bw, bh + 10);
    c.fillStyle = PALETTE.coral;
    c.fillRect(bx, by, bw, bh);
    c.fillStyle = 'rgba(255, 255, 255, 0.82)';
    c.fillRect(bx, by + bh * 0.36, bw, bh * 0.28);
    c.restore();
  }
}

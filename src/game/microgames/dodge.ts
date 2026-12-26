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
  private pulse = 0;

  public init(ctx: MicroGameContext): void {
    this.playerX = 0.5;
    this.targetX = 0.5;
    this.passedCount = 0;
    this.closeCalls = 0;
    this.trail = [];
    this.lastPointerX = null;
    this.usingPointer = false;
    this.walls = [];
    this.pulse = 0;

    const isSwarm = ctx.twist?.id === 'swarm';
    const gapW = isSwarm ? 0.19 : Math.max(0.21, 0.27 - (ctx.tier - 1) * 0.014);
    const waveCount = isSwarm || ctx.tier >= 3 ? 3 : 2;

    let prevGap = 0.5;
    for (let i = 0; i < waveCount; i++) {
      let gapX = 0.5;
      for (let a = 0; a < 14; a++) {
        const candidate = gapW * 0.65 + Math.random() * (1 - gapW * 1.3);
        if (Math.abs(candidate - prevGap) >= 0.24 || a === 13) {
          gapX = candidate;
          break;
        }
      }
      prevGap = gapX;
      this.walls.push({
        y: -0.08 - i * (waveCount === 3 ? 0.42 : 0.54),
        gapX,
        gapW,
        passed: false,
        thickness: 20,
      });
    }
  }

  public update(dt: number, _timeLeft: number, ctx: MicroGameContext) {
    this.pulse += dt * 10;
    const mirrored = ctx.twist?.id === 'mirror';
    const { x, y, w, h } = ctx.bounds;

    const left = ctx.input.keys.has('ArrowLeft') || ctx.input.keys.has('KeyA');
    const right = ctx.input.keys.has('ArrowRight') || ctx.input.keys.has('KeyD');
    const keyDir = (right ? 1 : 0) - (left ? 1 : 0);

    if (keyDir !== 0) {
      this.usingPointer = false;
      const move = keyDir * (mirrored ? -1 : 1) * (1.3 + (ctx.speedMult - 1) * 0.28);
      this.targetX = Math.max(0.06, Math.min(0.94, this.targetX + move * dt));
    } else if (ctx.input.pointerInside) {
      const moved =
        this.lastPointerX === null || Math.abs(ctx.input.pointerX - this.lastPointerX) > 2;
      if (moved) this.usingPointer = true;
      this.lastPointerX = ctx.input.pointerX;
      if (this.usingPointer) {
        const norm = (ctx.input.pointerX - x) / Math.max(1, w);
        this.targetX = Math.max(0.06, Math.min(0.94, mirrored ? 1 - norm : norm));
      }
    }

    this.playerX += (this.targetX - this.playerX) * Math.min(1, dt * 22);

    const playerScreenX = x + this.playerX * w;
    const playerScreenY = y + h * 0.82;
    this.trail.push({ x: playerScreenX, y: playerScreenY });
    if (this.trail.length > 12) this.trail.shift();

    const wallSpeed = 0.45 * Math.min(1.52, ctx.speedMult);
    const shipHalf = 15 / Math.max(1, w);

    for (const wall of this.walls) {
      wall.y += wallSpeed * dt;
      const wallY = y + wall.y * h;
      const gapHalf = wall.gapW / 2;
      const gapLeft = wall.gapX - gapHalf;
      const gapRight = wall.gapX + gapHalf;

      if (!wall.passed && Math.abs(wallY - playerScreenY) < wall.thickness * 0.68 + 12) {
        const insideGap =
          this.playerX - shipHalf > gapLeft && this.playerX + shipHalf < gapRight;
        if (!insideGap) {
          ctx.fx.burst(playerScreenX, playerScreenY, PALETTE.coral, 28, 340, 'shard');
          ctx.fx.ring(playerScreenX, playerScreenY, PALETTE.coral, 120, 5);
          ctx.fx.shake(16);
          return { success: false, bonusPoints: 0, callout: 'BREACHED!' };
        }
      }

      if (!wall.passed && wallY > playerScreenY + 24) {
        wall.passed = true;
        this.passedCount++;
        const closeCall =
          Math.min(Math.abs(this.playerX - gapLeft), Math.abs(gapRight - this.playerX)) < 0.056;
        if (closeCall) {
          this.closeCalls++;
          ctx.audio.playCloseCall();
          ctx.fx.popup(playerScreenX, playerScreenY - 36, 'GRAZE! +60', PALETTE.gold, 20);
          ctx.fx.burst(playerScreenX, playerScreenY, PALETTE.gold, 14, 220, 'circle', 60);
        } else {
          ctx.audio.playHit(this.passedCount + 1);
          ctx.fx.burst(playerScreenX, playerScreenY, PALETTE.skyBright, 10, 180, 'circle', 40);
        }

        if (this.passedCount >= this.walls.length) {
          return {
            success: true,
            bonusPoints: this.closeCalls * 60 + 30,
            callout: this.closeCalls > 0 ? 'GHOSTED!' : 'EVADED!',
          };
        }
      }
    }
    return null;
  }

  public getTimeBonusOnExpire() {
    return { success: true, bonusPoints: this.closeCalls * 60, callout: 'SURVIVED!' };
  }

  public render(c: CanvasRenderingContext2D, _timeLeft: number, ctx: MicroGameContext): void {
    const { x, y, w, h } = ctx.bounds;

    // Industrial corridor rails on left/right edges
    c.save();
    for (let ry = y; ry < y + h; ry += 38) {
      c.fillStyle = 'rgba(71, 210, 255, 0.1)';
      c.fillRect(x + 4, ry, 6, 18);
      c.fillRect(x + w - 10, ry, 6, 18);
    }

    if (ctx.twist?.id === 'mirror') {
      c.fillStyle = PALETTE.violet;
      c.font = '700 13px "Chakra Petch", "Segoe UI", sans-serif';
      c.textAlign = 'center';
      c.fillText('STEERING INVERTED', x + w / 2, y + 26);
    }

    // Laser emitter gates
    for (const wall of this.walls) {
      const wy = y + wall.y * h;
      if (wy < y - 34 || wy > y + h + 34) continue;

      const gx = x + wall.gapX * w;
      const gw = wall.gapW * w;
      const leftEnd = gx - gw / 2;
      const rightStart = gx + gw / 2;

      // Holographic emerald safe gate chevrons
      const chevAlpha = 0.25 + (Math.sin(this.pulse) + 1) * 0.14;
      c.fillStyle = `rgba(43, 242, 162, ${chevAlpha * 0.35})`;
      c.fillRect(leftEnd, wy - 14, gw, 28);
      c.strokeStyle = `rgba(43, 242, 162, ${chevAlpha * 1.4})`;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(gx - 18, wy + 5);
      c.lineTo(gx, wy - 6);
      c.lineTo(gx + 18, wy + 5);
      c.stroke();

      if (leftEnd > x + 6) {
        this.drawPlasmaBarrier(c, x + 6, wy - wall.thickness / 2, leftEnd - (x + 6), wall.thickness);
      }
      if (rightStart < x + w - 6) {
        this.drawPlasmaBarrier(
          c,
          rightStart,
          wy - wall.thickness / 2,
          x + w - 6 - rightStart,
          wall.thickness
        );
      }

      // Armored steel gate emitter caps
      this.drawPylonCap(c, leftEnd - 8, wy - 16);
      this.drawPylonCap(c, rightStart - 4, wy - 16);
    }

    // Dual plasma afterburner trails
    for (let i = 0; i < this.trail.length; i++) {
      const pt = this.trail[i];
      const a = (i + 1) / this.trail.length;
      c.globalAlpha = a * 0.52;
      c.fillStyle = PALETTE.skyBright;
      const offsetY = (this.trail.length - i) * 3.8;
      c.beginPath();
      c.arc(pt.x - 8, pt.y + 18 + offsetY, 2 + a * 4.5, 0, Math.PI * 2);
      c.arc(pt.x + 8, pt.y + 18 + offsetY, 2 + a * 4.5, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;

    // Detailed interceptor craft
    const px = x + this.playerX * w;
    const py = y + h * 0.82;
    const bank = (this.targetX - this.playerX) * 1.9;
    c.save();
    c.translate(px, py);
    c.rotate(bank);

    // Outer swept wings (dark titanium)
    c.fillStyle = '#1D2D48';
    c.strokeStyle = '#6A94BD';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(0, -18);
    c.lineTo(24, 15);
    c.lineTo(11, 20);
    c.lineTo(0, 12);
    c.lineTo(-11, 20);
    c.lineTo(-24, 15);
    c.closePath();
    c.fill();
    c.stroke();

    // Brushed metallic fuselage
    const hull = c.createLinearGradient(-10, -24, 10, 18);
    hull.addColorStop(0, PALETTE.white);
    hull.addColorStop(0.5, '#C4D7EC');
    hull.addColorStop(1, '#3B567A');
    c.fillStyle = hull;
    c.beginPath();
    c.moveTo(0, -26);
    c.lineTo(9, 10);
    c.lineTo(0, 16);
    c.lineTo(-9, 10);
    c.closePath();
    c.fill();

    // Glowing ice-blue cockpit canopy
    c.fillStyle = PALETTE.skyBright;
    c.beginPath();
    c.moveTo(0, -13);
    c.lineTo(4, 1);
    c.lineTo(0, 4);
    c.lineTo(-4, 1);
    c.closePath();
    c.fill();

    // Twin engine vents
    c.fillStyle = PALETTE.ice;
    c.fillRect(-10, 14, 5, 5);
    c.fillRect(5, 14, 5, 5);

    c.restore();
    c.restore();
  }

  private drawPlasmaBarrier(
    c: CanvasRenderingContext2D,
    bx: number,
    by: number,
    bw: number,
    bh: number
  ): void {
    c.save();
    // Heat bloom
    c.fillStyle = 'rgba(255, 61, 94, 0.25)';
    c.fillRect(bx, by - 7, bw, bh + 14);
    // Core crimson bar
    c.fillStyle = PALETTE.coral;
    c.fillRect(bx, by + 2, bw, bh - 4);
    // Crackling arc line
    c.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    c.lineWidth = 2.5;
    c.beginPath();
    const step = 18;
    c.moveTo(bx, by + bh / 2);
    for (let lx = bx + step; lx < bx + bw; lx += step) {
      const jitter = Math.sin(lx * 0.14 + this.pulse * 2.2) * 3.5;
      c.lineTo(lx, by + bh / 2 + jitter);
    }
    c.lineTo(bx + bw, by + bh / 2);
    c.stroke();
    c.restore();
  }

  private drawPylonCap(c: CanvasRenderingContext2D, x: number, y: number): void {
    c.save();
    c.fillStyle = '#263956';
    c.strokeStyle = PALETTE.mint;
    c.lineWidth = 2;
    c.fillRect(x, y, 12, 32);
    c.strokeRect(x, y, 12, 32);
    c.fillStyle = PALETTE.mint;
    c.fillRect(x + 3, y + 6, 6, 20);
    c.restore();
  }
}

import { PALETTE } from '../types';
import type { MicroGameContext, MicroGameInstance } from './index';

interface LaserWall {
  y: number;
  gapX: number;
  gapW: number;
  driftVX: number;
  passed: boolean;
  thickness: number;
}

interface SniperBeam {
  x: number;
  timer: number;
  warnDuration: number;
  fireDuration: number;
  firing: boolean;
  hitChecked: boolean;
}

export class DodgeMicroGame implements MicroGameInstance {
  public readonly id = 'dodge' as const;
  private playerX = 0.5;
  private targetX = 0.5;
  private walls: LaserWall[] = [];
  private beams: SniperBeam[] = [];
  private beamTimer = 1.1;
  private passedCount = 0;
  private closeCalls = 0;
  private trail: { x: number; y: number }[] = [];
  private lastPointerX: number | null = null;
  private usingPointer = false;
  private pulse = 0;
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDir = 1;
  private pattern: 'shift' | 'sniper' | 'blitz' = 'shift';

  public init(ctx: MicroGameContext): void {
    this.playerX = 0.5;
    this.targetX = 0.5;
    this.passedCount = 0;
    this.closeCalls = 0;
    this.trail = [];
    this.beams = [];
    this.beamTimer = 0.85;
    this.lastPointerX = null;
    this.usingPointer = false;
    this.walls = [];
    this.pulse = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;

    const patterns: ('shift' | 'sniper' | 'blitz')[] = ['shift', 'sniper', 'blitz'];
    this.pattern = patterns[Math.floor(Math.random() * patterns.length)];

    const isSwarm = ctx.twist?.id === 'swarm';
    const gapW = isSwarm ? 0.19 : Math.max(0.2, 0.255 - (ctx.tier - 1) * 0.012);
    const waveCount = this.pattern === 'blitz' || isSwarm ? 7 : 6;

    let prevGap = 0.5;
    for (let i = 0; i < waveCount; i++) {
      let gapX = 0.5;
      for (let a = 0; a < 16; a++) {
        const candidate = gapW * 0.65 + Math.random() * (1 - gapW * 1.3);
        if (Math.abs(candidate - prevGap) >= 0.26 || a === 15) {
          gapX = candidate;
          break;
        }
      }
      prevGap = gapX;
      const shouldDrift = this.pattern === 'shift' || i >= 3;
      const driftSpd =
        shouldDrift ? (Math.random() < 0.5 ? -1 : 1) * (0.2 + ctx.tier * 0.03) : 0;

      this.walls.push({
        y: -0.06 - i * (waveCount >= 7 ? 0.35 : 0.4),
        gapX,
        gapW,
        driftVX: driftSpd,
        passed: false,
        thickness: 20,
      });
    }
  }

  public onKeyDown(code: string, ctx: MicroGameContext) {
    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
      this.triggerDash(ctx);
    }
    return null;
  }

  public onPointerDown(_x: number, _y: number, ctx: MicroGameContext) {
    this.triggerDash(ctx);
    return null;
  }

  private triggerDash(ctx: MicroGameContext): void {
    if (this.dashCooldown > 0) return;
    const left = ctx.input.keys.has('ArrowLeft') || ctx.input.keys.has('KeyA');
    const right = ctx.input.keys.has('ArrowRight') || ctx.input.keys.has('KeyD');
    const dir = (right ? 1 : 0) - (left ? 1 : 0);
    if (dir !== 0) {
      this.dashDir = dir * (ctx.twist?.id === 'mirror' ? -1 : 1);
    } else {
      this.dashDir = this.playerX > 0.5 ? -1 : 1;
    }
    this.dashTimer = 0.2;
    this.dashCooldown = 0.85;
    this.targetX = Math.max(0.06, Math.min(0.94, this.playerX + this.dashDir * 0.18));
    ctx.audio.playHit(6);
    const sx = ctx.bounds.x + this.playerX * ctx.bounds.w;
    const sy = ctx.bounds.y + ctx.bounds.h * 0.82;
    ctx.fx.ring(sx, sy, PALETTE.ice, 54, 3, 0.24);
    ctx.fx.burst(sx, sy, PALETTE.ice, 12, 240, 'shard', 40);
  }

  public update(dt: number, _timeLeft: number, ctx: MicroGameContext) {
    this.pulse += dt * 11;
    if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - dt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);

    const mirrored = ctx.twist?.id === 'mirror';
    const { x, y, w, h } = ctx.bounds;

    const left = ctx.input.keys.has('ArrowLeft') || ctx.input.keys.has('KeyA');
    const right = ctx.input.keys.has('ArrowRight') || ctx.input.keys.has('KeyD');
    const keyDir = (right ? 1 : 0) - (left ? 1 : 0);

    if (keyDir !== 0) {
      this.usingPointer = false;
      const move = keyDir * (mirrored ? -1 : 1) * (1.35 + (ctx.speedMult - 1) * 0.3);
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

    this.playerX += (this.targetX - this.playerX) * Math.min(1, dt * (this.dashTimer > 0 ? 32 : 22));

    const playerScreenX = x + this.playerX * w;
    const playerScreenY = y + h * 0.82;
    this.trail.push({ x: playerScreenX, y: playerScreenY });
    if (this.trail.length > 14) this.trail.shift();

    // Sniper vertical beams (active in 'sniper' pattern or Tier 3+!)
    if (this.pattern === 'sniper' || ctx.tier >= 3) {
      this.beamTimer -= dt;
      if (this.beamTimer <= 0) {
        this.beamTimer = Math.max(1.05, 1.55 / ctx.speedMult);
        this.beams.push({
          x: this.playerX,
          timer: 0,
          warnDuration: 0.72,
          fireDuration: 0.24,
          firing: false,
          hitChecked: false,
        });
      }
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      const bm = this.beams[i];
      bm.timer += dt;
      if (!bm.firing && bm.timer >= bm.warnDuration) {
        bm.firing = true;
        ctx.audio.playSlam();
        ctx.fx.shake(5);
      }
      if (bm.firing && !bm.hitChecked && this.dashTimer <= 0) {
        if (Math.abs(this.playerX - bm.x) < 0.042) {
          bm.hitChecked = true;
          ctx.fx.burst(playerScreenX, playerScreenY, PALETTE.coral, 26, 320, 'shard');
          return { success: false, bonusPoints: 0, callout: 'SNIPED!' };
        }
      }
      if (bm.timer >= bm.warnDuration + bm.fireDuration) {
        this.beams.splice(i, 1);
      }
    }

    // Advance & drift laser walls
    const wallSpeed = (this.pattern === 'blitz' ? 0.5 : 0.44) * Math.min(1.58, ctx.speedMult);
    const shipHalf = 14 / Math.max(1, w);

    for (const wall of this.walls) {
      wall.y += wallSpeed * dt;
      if (wall.driftVX !== 0) {
        wall.gapX += wall.driftVX * dt;
        const margin = wall.gapW * 0.58;
        if (wall.gapX < margin) {
          wall.gapX = margin;
          wall.driftVX = Math.abs(wall.driftVX);
        } else if (wall.gapX > 1 - margin) {
          wall.gapX = 1 - margin;
          wall.driftVX = -Math.abs(wall.driftVX);
        }
      }

      const wallY = y + wall.y * h;
      const gapHalf = wall.gapW / 2;
      const gapLeft = wall.gapX - gapHalf;
      const gapRight = wall.gapX + gapHalf;

      if (
        !wall.passed &&
        this.dashTimer <= 0 &&
        Math.abs(wallY - playerScreenY) < wall.thickness * 0.68 + 11
      ) {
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
          Math.min(Math.abs(this.playerX - gapLeft), Math.abs(gapRight - this.playerX)) < 0.062;
        if (closeCall) {
          this.closeCalls++;
          ctx.audio.playCloseCall();
          ctx.fx.popup(playerScreenX, playerScreenY - 38, 'GRAZE! +65', PALETTE.gold, 20);
          ctx.fx.burst(playerScreenX, playerScreenY, PALETTE.gold, 14, 220, 'circle', 60);
        } else {
          ctx.audio.playHit(this.passedCount + 1);
        }

        if (this.passedCount >= this.walls.length) {
          return {
            success: true,
            bonusPoints: this.closeCalls * 65 + 40,
            callout: this.closeCalls > 0 ? 'GHOSTED!' : 'EVADED!',
          };
        }
      }
    }
    return null;
  }

  public getTimeBonusOnExpire() {
    return { success: true, bonusPoints: this.closeCalls * 65, callout: 'SURVIVED!' };
  }

  public render(c: CanvasRenderingContext2D, _timeLeft: number, ctx: MicroGameContext): void {
    const { x, y, w, h } = ctx.bounds;

    // Pattern callout badge
    c.save();
    c.font = '700 12px "Chakra Petch", sans-serif';
    c.textAlign = 'center';
    const label =
      this.pattern === 'shift'
        ? 'SHIFTING GATES'
        : this.pattern === 'sniper'
          ? 'SNIPER LOCKS ACTIVE'
          : 'RAPID BARRAGE';
    c.fillStyle = PALETTE.ice;
    c.fillText(
      `${label}${ctx.twist?.id === 'mirror' ? ' · MIRRORED' : ''}`,
      x + w / 2,
      y + 22
    );

    // Side rails
    for (let ry = y; ry < y + h; ry += 38) {
      c.fillStyle = 'rgba(71, 210, 255, 0.1)';
      c.fillRect(x + 4, ry, 6, 18);
      c.fillRect(x + w - 10, ry, 6, 18);
    }

    // Vertical Sniper Beams
    for (const bm of this.beams) {
      const bx = x + bm.x * w;
      if (!bm.firing) {
        const t = bm.timer / bm.warnDuration;
        c.strokeStyle = `rgba(255, 206, 79, ${0.3 + t * 0.6})`;
        c.lineWidth = 2;
        c.setLineDash([8, 6]);
        c.beginPath();
        c.moveTo(bx, y);
        c.lineTo(bx, y + h);
        c.stroke();
        c.setLineDash([]);
        c.fillStyle = `rgba(255, 61, 94, ${0.08 + t * 0.16})`;
        c.fillRect(bx - 16 * t, y, 32 * t, h);
      } else {
        c.fillStyle = 'rgba(255, 61, 94, 0.32)';
        c.fillRect(bx - 28, y, 56, h);
        c.fillStyle = PALETTE.coral;
        c.fillRect(bx - 12, y, 24, h);
        c.fillStyle = PALETTE.white;
        c.fillRect(bx - 4, y, 8, h);
      }
    }

    // Laser emitter gates
    for (const wall of this.walls) {
      const wy = y + wall.y * h;
      if (wy < y - 34 || wy > y + h + 34) continue;
      const gx = x + wall.gapX * w;
      const gw = wall.gapW * w;
      const leftEnd = gx - gw / 2;
      const rightStart = gx + gw / 2;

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
      this.drawPylonCap(c, leftEnd - 8, wy - 16);
      this.drawPylonCap(c, rightStart - 4, wy - 16);
    }

    // Afterburner trail
    for (let i = 0; i < this.trail.length; i++) {
      const pt = this.trail[i];
      const a = (i + 1) / this.trail.length;
      c.globalAlpha = a * (this.dashTimer > 0 ? 0.78 : 0.48);
      c.fillStyle = this.dashTimer > 0 ? PALETTE.ice : PALETTE.skyBright;
      const offsetY = (this.trail.length - i) * 3.8;
      c.beginPath();
      c.arc(pt.x - 8, pt.y + 18 + offsetY, 2 + a * 4.5, 0, Math.PI * 2);
      c.arc(pt.x + 8, pt.y + 18 + offsetY, 2 + a * 4.5, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;

    // Interceptor ship
    const px = x + this.playerX * w;
    const py = y + h * 0.82;
    const bank = (this.targetX - this.playerX) * 2.1;
    c.save();
    c.translate(px, py);
    c.rotate(bank);
    if (this.dashTimer > 0) {
      c.strokeStyle = PALETTE.ice;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, 0, 30, 0, Math.PI * 2);
      c.stroke();
    }
    c.fillStyle = '#1D2D48';
    c.strokeStyle = this.dashTimer > 0 ? PALETTE.white : '#6A94BD';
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

    c.fillStyle = PALETTE.skyBright;
    c.beginPath();
    c.moveTo(0, -13);
    c.lineTo(4, 1);
    c.lineTo(0, 4);
    c.lineTo(-4, 1);
    c.closePath();
    c.fill();
    c.restore();

    // Small Dash Ready indicator under ship
    const readyRatio = 1 - this.dashCooldown / 0.85;
    c.fillStyle = 'rgba(244,249,255,0.16)';
    c.fillRect(px - 20, py + 30, 40, 4);
    c.fillStyle = readyRatio >= 1 ? PALETTE.ice : PALETTE.sky;
    c.fillRect(px - 20, py + 30, 40 * Math.max(0, Math.min(1, readyRatio)), 4);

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
    c.fillStyle = 'rgba(255, 61, 94, 0.25)';
    c.fillRect(bx, by - 7, bw, bh + 14);
    c.fillStyle = PALETTE.coral;
    c.fillRect(bx, by + 2, bw, bh - 4);
    c.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(bx, by + bh / 2);
    for (let lx = bx + 18; lx < bx + bw; lx += 18) {
      c.lineTo(lx, by + bh / 2 + Math.sin(lx * 0.14 + this.pulse * 2.2) * 3.5);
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

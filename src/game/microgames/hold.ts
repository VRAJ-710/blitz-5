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
  hitChecked: boolean;
}

interface EnergyOrb {
  x: number;
  y: number;
  life: number;
  taken: boolean;
}

export class HoldMicroGame implements MicroGameInstance {
  public readonly id = 'hold' as const;
  private beaconX = 0.5;
  private beaconY = 0.52;
  private beaconVX = 0.16;
  private beaconVY = 0.11;
  private baseR = 88;
  private beaconR = 88;

  private playerX = 0.5;
  private playerY = 0.52;
  private targetX = 0.5;
  private targetY = 0.52;

  private charge = 0;
  private inside = true;
  private strikes: OrbitalStrike[] = [];
  private orbs: EnergyOrb[] = [];
  private strikeTimer = 0.72;
  private orbTimer = 0.8;
  private hitInvuln = 0;
  private hitsTaken = 0;
  private orbsGrabbed = 0;
  private usingPointer = false;
  private lastPX: number | null = null;
  private lastPY: number | null = null;
  private rot = 0;

  public init(ctx: MicroGameContext): void {
    this.beaconX = 0.5;
    this.beaconY = 0.52;
    const speed = 0.15 + (ctx.tier - 1) * 0.032;
    const ang = Math.random() * Math.PI * 2;
    this.beaconVX = Math.cos(ang) * speed;
    this.beaconVY = Math.sin(ang) * speed;

    const isTight = ctx.twist?.id === 'swarm';
    this.baseR = Math.max(60, Math.min(ctx.bounds.w, ctx.bounds.h) * (isTight ? 0.16 : 0.215));
    this.beaconR = this.baseR;

    this.playerX = 0.5;
    this.playerY = 0.52;
    this.targetX = 0.5;
    this.targetY = 0.52;
    this.charge = 0;
    this.inside = true;
    this.strikes = [];
    this.orbs = [];
    this.strikeTimer = 0.65;
    this.orbTimer = 0.75;
    this.hitInvuln = 0;
    this.hitsTaken = 0;
    this.orbsGrabbed = 0;
    this.usingPointer = false;
    this.lastPX = null;
    this.lastPY = null;
  }

  public update(dt: number, _timeLeft: number, ctx: MicroGameContext) {
    this.rot += dt * (0.85 + this.charge * 0.9);
    if (this.hitInvuln > 0) this.hitInvuln = Math.max(0, this.hitInvuln - dt);

    const { x, y, w, h } = ctx.bounds;
    const mirrored = ctx.twist?.id === 'mirror';

    // Beacon smoothly tightens slightly as charge climbs!
    this.beaconR = this.baseR * (1 - this.charge * 0.22);

    const padNormX = (this.beaconR + 28) / Math.max(1, w);
    const padNormY = (this.beaconR + 34) / Math.max(1, h);
    this.beaconX += this.beaconVX * Math.min(1.48, ctx.speedMult) * dt;
    this.beaconY += this.beaconVY * Math.min(1.48, ctx.speedMult) * dt;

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
      this.targetX = Math.max(0.05, Math.min(0.95, this.targetX + (dx / len) * flip * 0.9 * dt));
      this.targetY = Math.max(0.08, Math.min(0.92, this.targetY + (dy / len) * flip * 0.9 * dt));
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

    this.playerX += (this.targetX - this.playerX) * Math.min(1, dt * 21);
    this.playerY += (this.targetY - this.playerY) * Math.min(1, dt * 21);

    const bx = x + this.beaconX * w;
    const by = y + this.beaconY * h;
    const px = x + this.playerX * w;
    const py = y + this.playerY * h;

    this.inside = Math.hypot(px - bx, py - by) <= this.beaconR + 8;

    if (this.inside) {
      this.charge += dt * 0.165;
      if (Math.random() < dt * 16) {
        ctx.fx.burst(px, py, PALETTE.mint, 1, 95, 'circle', -45);
      }
    } else {
      this.charge = Math.max(0, this.charge - dt * 0.11);
    }

    // Bonus Charge Orbs spawning inside the dome edge (risk-reward pickups!)
    this.orbTimer -= dt;
    if (this.orbTimer <= 0 && this.orbs.length < 2) {
      this.orbTimer = 1.65;
      const a = Math.random() * Math.PI * 2;
      const r = this.beaconR * (0.45 + Math.random() * 0.35);
      this.orbs.push({
        x: bx + Math.cos(a) * r,
        y: by + Math.sin(a) * r,
        life: 3.1,
        taken: false,
      });
    }

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.life -= dt;
      if (o.life <= 0) {
        this.orbs.splice(i, 1);
        continue;
      }
      if (Math.hypot(px - o.x, py - o.y) < 26) {
        o.taken = true;
        this.orbsGrabbed++;
        this.charge = Math.min(1, this.charge + 0.15);
        ctx.audio.playCrit();
        ctx.fx.ring(o.x, o.y, PALETTE.gold, 56, 3, 0.25);
        ctx.fx.burst(o.x, o.y, PALETTE.gold, 14, 210, 'shard');
        ctx.fx.popup(o.x, o.y - 18, '+15% BOOST!', PALETTE.gold, 18);
        this.orbs.splice(i, 1);
      }
    }

    // REAL Threat: Orbital strikes target directly near/inside the beacon!
    this.strikeTimer -= dt;
    if (this.strikeTimer <= 0) {
      this.strikeTimer = Math.max(0.62, 1.02 / ctx.speedMult);
      const aimAtPlayer = Math.random() < 0.72;
      const sx = aimAtPlayer
        ? px + (Math.random() - 0.5) * 32
        : bx + (Math.random() - 0.5) * this.beaconR * 1.4;
      const sy = aimAtPlayer
        ? py + (Math.random() - 0.5) * 32
        : by + (Math.random() - 0.5) * this.beaconR * 1.4;

      this.strikes.push({
        x: Math.max(x + 36, Math.min(x + w - 36, sx)),
        y: Math.max(y + 36, Math.min(y + h - 36, sy)),
        radius: 44,
        timer: 0,
        duration: 0.85,
        exploded: false,
        flash: 0.26,
        hitChecked: false,
      });
    }

    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      if (!s.exploded) {
        s.timer += dt;
        if (s.timer >= s.duration) {
          s.exploded = true;
          ctx.audio.playSlam();
          ctx.fx.shake(7);
          ctx.fx.ring(s.x, s.y, PALETTE.coral, s.radius * 1.5, 4, 0.28);
          ctx.fx.burst(s.x, s.y, PALETTE.coral, 14, 210, 'shard');

          if (!s.hitChecked && this.hitInvuln <= 0 && Math.hypot(px - s.x, py - s.y) < s.radius) {
            s.hitChecked = true;
            this.hitsTaken++;
            this.hitInvuln = 0.55;
            this.charge = Math.max(0, this.charge - 0.22);
            ctx.audio.playFail();
            ctx.fx.flash(PALETTE.coral, 0.3);
            ctx.fx.shake(14);
            ctx.fx.popup(px, py - 24, 'HIT! -22%', PALETTE.coral, 21);
            if (this.hitsTaken >= 3) {
              return { success: false, bonusPoints: 0, callout: 'OVERWHELMED!' };
            }
          }
        }
      } else {
        s.flash -= dt;
        if (s.flash <= 0) this.strikes.splice(i, 1);
      }
    }

    if (this.charge >= 1) {
      ctx.audio.playCrit();
      ctx.fx.ring(bx, by, PALETTE.mint, this.beaconR * 2.3, 6, 0.42);
      ctx.fx.burst(bx, by, PALETTE.mint, 32, 330, 'shard');
      return {
        success: true,
        bonusPoints: 70 + this.orbsGrabbed * 50,
        callout: this.hitsTaken === 0 ? 'UNTOUCHED!' : 'CAPTURED!',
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

    // Bonus charge orbs
    for (const o of this.orbs) {
      c.save();
      c.translate(o.x, o.y);
      c.rotate(this.rot * 2);
      c.fillStyle = PALETTE.gold;
      c.strokeStyle = PALETTE.white;
      c.lineWidth = 2;
      c.fillRect(-8, -8, 16, 16);
      c.strokeRect(-8, -8, 16, 16);
      c.restore();
    }

    // Orbital laser artillery strikes (REAL dodgeable hazards!)
    for (const s of this.strikes) {
      c.save();
      if (!s.exploded) {
        const t = s.timer / s.duration;
        c.strokeStyle = PALETTE.coral;
        c.lineWidth = 2.5;
        c.globalAlpha = 0.45 + t * 0.55;
        c.beginPath();
        c.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        c.stroke();

        c.fillStyle = PALETTE.coral;
        c.globalAlpha = 0.14 + t * 0.34;
        c.beginPath();
        c.arc(s.x, s.y, s.radius * t, 0, Math.PI * 2);
        c.fill();
      } else {
        const a = Math.max(0, s.flash / 0.26);
        const beamGrad = c.createLinearGradient(s.x, y, s.x, s.y);
        beamGrad.addColorStop(0, 'rgba(255, 61, 94, 0)');
        beamGrad.addColorStop(1, `rgba(255, 61, 94, ${a * 0.9})`);
        c.fillStyle = beamGrad;
        c.fillRect(s.x - 16 * a, y, 32 * a, s.y - y);
        c.fillStyle = PALETTE.coral;
        c.globalAlpha = a * 0.72;
        c.beginPath();
        c.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    // Pylon forcefield dome
    c.save();
    const glow = c.createRadialGradient(bx, by, 8, bx, by, this.beaconR * 1.3);
    glow.addColorStop(0, this.inside ? 'rgba(43, 242, 162, 0.26)' : 'rgba(255, 61, 94, 0.2)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(bx, by, this.beaconR * 1.3, 0, Math.PI * 2);
    c.fill();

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

    c.fillStyle = '#182842';
    c.strokeStyle = this.inside ? PALETTE.mint : PALETTE.coral;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(bx, by, 15, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    if (this.inside) {
      c.strokeStyle = 'rgba(43, 242, 162, 0.65)';
      c.lineWidth = 2.5;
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

    // Player marker (flashes briefly during invuln)
    c.save();
    c.translate(px, py);
    c.rotate(Math.PI / 4);
    if (this.hitInvuln > 0 && Math.floor(this.hitInvuln * 20) % 2 === 0) {
      c.globalAlpha = 0.45;
    }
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

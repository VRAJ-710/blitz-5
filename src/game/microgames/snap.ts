import { PALETTE } from '../types';
import type { MicroGameContext, MicroGameInstance } from './index';

type DroneKind = 'normal' | 'gold' | 'trap';

interface Drone {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseX: number;
  baseY: number;
  radius: number;
  spawnTime: number;
  age: number;
  hit: boolean;
  rot: number;
  kind: DroneKind;
  phase: number;
  orbitAmp: number;
  orbitFreq: number;
}

interface LaserTrace {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
}

export class SnapMicroGame implements MicroGameInstance {
  public readonly id = 'snap' as const;
  private drones: Drone[] = [];
  private traces: LaserTrace[] = [];
  private elapsed = 0;
  private hits = 0;
  private crits = 0;
  private requiredHits = 4;
  private trapsHit = 0;
  private speedPenalty = 0;

  public init(ctx: MicroGameContext): void {
    this.drones = [];
    this.traces = [];
    this.elapsed = 0;
    this.hits = 0;
    this.crits = 0;
    this.trapsHit = 0;
    this.speedPenalty = 0;

    const isSwarm = ctx.twist?.id === 'swarm';
    this.requiredHits = isSwarm ? 9 : ctx.tier >= 2 ? 8 : 7;
    const { x, y, w, h } = ctx.bounds;
    const baseR = Math.max(26, Math.min(w, h) * (isSwarm ? 0.08 : 0.092));
    const speed = Math.min(1.75, ctx.speedMult);

    const spawnSafe = (existing: Drone[], radius: number): { px: number; py: number } => {
      const padX = radius + 48;
      const padY = radius + 42;
      for (let a = 0; a < 40; a++) {
        const cx = x + padX + Math.random() * Math.max(10, w - padX * 2);
        const cy = y + padY + Math.random() * Math.max(10, h - padY * 2);
        if (!existing.some((d) => Math.hypot(d.x - cx, d.y - cy) < radius * 2.55)) {
          return { px: cx, py: cy };
        }
      }
      return { px: x + w / 2, py: y + h / 2 };
    };

    // Two escalating waves of moving target drones
    const wave1Count = Math.ceil(this.requiredHits / 2);
    for (let i = 0; i < this.requiredHits; i++) {
      const isWave2 = i >= wave1Count;
      const isGold = i === wave1Count - 1 || i === this.requiredHits - 1;
      const r = isGold ? baseR * 0.88 : baseR;
      const { px, py } = spawnSafe(this.drones, r);
      const driftAngle = Math.random() * Math.PI * 2;
      const baseSpd = (isGold ? 168 : 74 + ctx.tier * 22) * speed;
      this.drones.push({
        x: px,
        y: py,
        baseX: px,
        baseY: py,
        vx: Math.cos(driftAngle) * baseSpd,
        vy: Math.sin(driftAngle) * baseSpd * (isGold ? 0.35 : 0.72),
        radius: r,
        spawnTime: isWave2 ? 2.4 + (i - wave1Count) * 0.28 : i * 0.16,
        age: 0,
        hit: false,
        rot: Math.random() * Math.PI * 2,
        kind: isGold ? 'gold' : 'normal',
        phase: Math.random() * Math.PI * 2,
        orbitAmp: isGold ? 18 : 10 + ctx.tier * 3,
        orbitFreq: isGold ? 4.2 : 2.3 + Math.random() * 1.4,
      });
    }

    // Decoy red X trap drones (2–3 across the longer round!)
    const trapCount = isSwarm || ctx.tier >= 2 ? 3 : 2;
    for (let t = 0; t < trapCount; t++) {
      const r = baseR * 0.92;
      const { px, py } = spawnSafe(this.drones, r);
      const ang = Math.random() * Math.PI * 2;
      const spd = 88 * speed;
      this.drones.push({
        x: px,
        y: py,
        baseX: px,
        baseY: py,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        radius: r,
        spawnTime: 0.22 + t * 1.15,
        age: 0,
        hit: false,
        rot: 0,
        kind: 'trap',
        phase: Math.random() * Math.PI * 2,
        orbitAmp: 8,
        orbitFreq: 2.8,
      });
    }
  }

  public update(dt: number, _timeLeft: number, ctx: MicroGameContext) {
    this.elapsed += dt;
    const { x, y, w, h } = ctx.bounds;

    for (let i = this.traces.length - 1; i >= 0; i--) {
      this.traces[i].life -= dt;
      if (this.traces[i].life <= 0) this.traces.splice(i, 1);
    }

    for (const d of this.drones) {
      if (d.hit || this.elapsed < d.spawnTime) continue;
      d.age += dt;
      d.rot += dt * (d.kind === 'gold' ? 3.2 : d.kind === 'trap' ? -1.8 : 1.4);

      d.baseX += d.vx * dt;
      d.baseY += d.vy * dt;

      const pad = d.radius + 20;
      if (d.baseX < x + pad) {
        d.baseX = x + pad;
        d.vx = Math.abs(d.vx);
      } else if (d.baseX > x + w - pad) {
        d.baseX = x + w - pad;
        d.vx = -Math.abs(d.vx);
      }
      if (d.baseY < y + pad + 18) {
        d.baseY = y + pad + 18;
        d.vy = Math.abs(d.vy);
      } else if (d.baseY > y + h - pad) {
        d.baseY = y + h - pad;
        d.vy = -Math.abs(d.vy);
      }

      d.x = d.baseX + Math.sin(d.age * d.orbitFreq + d.phase) * d.orbitAmp;
      d.y = d.baseY + Math.cos(d.age * d.orbitFreq * 0.8 + d.phase) * d.orbitAmp * 0.6;
    }
    return null;
  }

  public onPointerDown(px: number, py: number, ctx: MicroGameContext) {
    const gunX = ctx.bounds.x + ctx.bounds.w / 2;
    const gunY = ctx.bounds.y + ctx.bounds.h + 12;

    for (let i = this.drones.length - 1; i >= 0; i--) {
      const d = this.drones[i];
      if (d.hit || this.elapsed < d.spawnTime) continue;
      if (Math.hypot(px - d.x, py - d.y) <= d.radius * 1.2) {
        d.hit = true;

        if (d.kind === 'trap') {
          this.trapsHit++;
          this.speedPenalty += 1;
          this.traces.push({ x1: gunX, y1: gunY, x2: px, y2: py, color: PALETTE.coral, life: 0.16 });
          ctx.audio.playFail();
          ctx.fx.shake(12);
          ctx.fx.flash(PALETTE.coral, 0.25);
          ctx.fx.ring(d.x, d.y, PALETTE.coral, d.radius * 2.5, 5, 0.3);
          ctx.fx.burst(d.x, d.y, PALETTE.coral, 20, 290, 'shard');
          ctx.fx.popup(d.x, d.y - d.radius, 'DECOY!', PALETTE.coral, 22);
          if (this.trapsHit >= 2) {
            return { success: false, bonusPoints: 0, callout: 'TRAPPED!' };
          }
          return null;
        }

        this.hits++;
        const isGold = d.kind === 'gold';
        const isFast = d.age < 1.05;
        const traceCol = isGold ? PALETTE.gold : PALETTE.ice;
        this.traces.push({ x1: gunX, y1: gunY, x2: d.x, y2: d.y, color: traceCol, life: 0.14 });

        if (isGold || isFast) {
          this.crits++;
          ctx.audio.playCrit();
          ctx.fx.addHitstop(0.036);
          ctx.fx.shake(isGold ? 9 : 6.5);
          ctx.fx.ring(d.x, d.y, PALETTE.gold, d.radius * 2.6, 5, 0.34);
          ctx.fx.burst(d.x, d.y, PALETTE.gold, isGold ? 26 : 18, 320, 'shard');
          ctx.fx.popup(
            d.x,
            d.y - d.radius * 0.72,
            isGold ? 'OVERDRIVE +100' : 'SNAP CRIT +55',
            PALETTE.gold,
            21
          );
        } else {
          ctx.audio.playHit(this.hits + 1);
          ctx.fx.shake(4);
          ctx.fx.ring(d.x, d.y, PALETTE.skyBright, d.radius * 2.1, 4, 0.26);
          ctx.fx.burst(d.x, d.y, PALETTE.skyBright, 15, 240, 'shard');
        }

        if (this.hits >= this.requiredHits) {
          const bonus = Math.max(0, this.crits * 55 + 45 - this.speedPenalty * 50);
          return {
            success: true,
            bonusPoints: bonus,
            callout:
              this.trapsHit === 0 && this.crits >= this.requiredHits - 1
                ? 'DEADEYE!'
                : this.trapsHit > 0
                  ? 'RECOVERED!'
                  : 'CLEARED!',
          };
        }
        return null;
      }
    }

    // Missed shot trace
    this.traces.push({ x1: gunX, y1: gunY, x2: px, y2: py, color: 'rgba(147,238,255,0.45)', life: 0.1 });
    ctx.fx.ring(px, py, 'rgba(255, 61, 94, 0.55)', 24, 2, 0.18);
    return null;
  }

  public render(c: CanvasRenderingContext2D, _timeLeft: number, ctx: MicroGameContext): void {
    // Muzzle laser traces
    for (const tr of this.traces) {
      const a = Math.max(0, tr.life / 0.16);
      c.save();
      c.globalAlpha = a;
      c.strokeStyle = tr.color;
      c.lineWidth = 4 * a + 1;
      c.beginPath();
      c.moveTo(tr.x1, tr.y1);
      c.lineTo(tr.x2, tr.y2);
      c.stroke();
      c.restore();
    }

    // Diegetic target count diamonds
    const pillY = ctx.bounds.y + 18;
    const cx = ctx.bounds.x + ctx.bounds.w / 2;
    for (let i = 0; i < this.requiredHits; i++) {
      const done = i < this.hits;
      c.save();
      c.translate(cx + (i - (this.requiredHits - 1) / 2) * 30, pillY);
      c.rotate(Math.PI / 4);
      c.fillStyle = done ? PALETTE.mint : 'rgba(12, 21, 40, 0.9)';
      c.strokeStyle = done ? PALETTE.mint : 'rgba(147, 238, 255, 0.45)';
      c.lineWidth = 2;
      c.fillRect(-6.5, -6.5, 13, 13);
      c.strokeRect(-6.5, -6.5, 13, 13);
      c.restore();
    }

    // Render drones
    for (const d of this.drones) {
      if (d.hit || this.elapsed < d.spawnTime) continue;
      const pop = Math.min(1, d.age / 0.16);
      const r = d.radius * (0.5 + Math.sin(pop * Math.PI * 0.72) * 0.56);

      c.save();
      c.translate(d.x, d.y);

      if (d.kind === 'trap') {
        // Pulsing Crimson Decoy Hazard (DO NOT SHOOT!)
        const pulse = (Math.sin(this.elapsed * 12) + 1) / 2;
        c.strokeStyle = `rgba(255, 61, 94, ${0.45 + pulse * 0.5})`;
        c.lineWidth = 3;
        c.setLineDash([6, 5]);
        c.beginPath();
        c.arc(0, 0, r * 1.18, 0, Math.PI * 2);
        c.stroke();
        c.setLineDash([]);

        c.fillStyle = '#2B0A14';
        c.strokeStyle = PALETTE.coral;
        c.lineWidth = 3;
        c.beginPath();
        this.drawHex(c, 0, 0, r * 0.85);
        c.fill();
        c.stroke();

        // Crisp hazard X
        c.strokeStyle = PALETTE.white;
        c.lineWidth = 5;
        c.lineCap = 'square';
        c.beginPath();
        c.moveTo(-r * 0.34, -r * 0.34);
        c.lineTo(r * 0.34, r * 0.34);
        c.moveTo(r * 0.34, -r * 0.34);
        c.lineTo(-r * 0.34, r * 0.34);
        c.stroke();
        c.restore();
        continue;
      }

      const isGold = d.kind === 'gold';
      const coreColor = isGold ? PALETTE.gold : PALETTE.skyBright;

      const halo = c.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.55);
      halo.addColorStop(0, isGold ? 'rgba(255, 206, 79, 0.4)' : 'rgba(0, 174, 239, 0.3)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = halo;
      c.beginPath();
      c.arc(0, 0, r * 1.55, 0, Math.PI * 2);
      c.fill();

      // Rotating armored segments
      c.save();
      c.rotate(d.rot);
      for (let s = 0; s < 3; s++) {
        const a0 = (s * Math.PI * 2) / 3 + 0.18;
        const a1 = a0 + 1.5;
        c.strokeStyle = isGold ? '#4D3B10' : '#1D2D48';
        c.lineWidth = 10;
        c.beginPath();
        c.arc(0, 0, r * 0.94, a0, a1);
        c.stroke();
        c.strokeStyle = coreColor;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(0, 0, r * 1.02, a0 + 0.05, a1 - 0.05);
        c.stroke();
      }
      c.restore();

      // Metallic hex core
      const plate = c.createRadialGradient(-r * 0.25, -r * 0.25, 4, 0, 0, r * 0.85);
      plate.addColorStop(0, isGold ? '#6C541A' : '#2B3E5F');
      plate.addColorStop(1, '#080E1B');
      c.fillStyle = plate;
      c.beginPath();
      this.drawHex(c, 0, 0, r * 0.8);
      c.fill();
      c.strokeStyle = coreColor;
      c.lineWidth = 2.5;
      c.stroke();

      c.fillStyle = PALETTE.white;
      c.beginPath();
      c.arc(0, 0, r * 0.24, 0, Math.PI * 2);
      c.fill();

      c.restore();
    }

    // Tactical reticle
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

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'circle' | 'shard' | 'square';
  rot: number;
  vrot: number;
  gravity: number;
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export class EffectsManager {
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private texts: FloatingText[] = [];
  private shakeMag = 0;
  private hitstopTimer = 0;
  private flashAlpha = 0;
  private flashColor = '#00AEEF';

  public clear(): void {
    this.particles = [];
    this.shockwaves = [];
    this.texts = [];
    this.shakeMag = 0;
    this.hitstopTimer = 0;
    this.flashAlpha = 0;
  }

  public addHitstop(seconds: number): void {
    this.hitstopTimer = Math.max(this.hitstopTimer, seconds);
  }

  public consumeHitstop(rawDt: number): number {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      return rawDt * 0.12; // crisp near-freeze that keeps visuals alive
    }
    return rawDt;
  }

  public shake(magnitude: number): void {
    this.shakeMag = Math.min(26, Math.max(this.shakeMag, magnitude));
  }

  public flash(color: string, alpha = 0.28): void {
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
  }

  public burst(
    x: number,
    y: number,
    color: string,
    count = 16,
    speed = 240,
    shape: Particle['shape'] = 'shard',
    gravity = 260
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const spd = speed * (0.45 + Math.random() * 0.85);
      const maxLife = 0.28 + Math.random() * 0.34;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 3 + Math.random() * 5,
        life: maxLife,
        maxLife,
        color,
        shape,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        gravity,
      });
    }
  }

  public confetti(width: number, height: number, count = 48): void {
    const colors = ['#00AEEF', '#7CE7FF', '#F5FAFF', '#FFD166', '#2EF2A2'];
    for (let i = 0; i < count; i++) {
      const maxLife = 1.1 + Math.random() * 0.8;
      this.particles.push({
        x: width * (0.15 + Math.random() * 0.7),
        y: height * (0.15 + Math.random() * 0.25),
        vx: (Math.random() - 0.5) * 320,
        vy: -140 - Math.random() * 240,
        size: 5 + Math.random() * 5,
        life: maxLife,
        maxLife,
        color: colors[i % colors.length],
        shape: 'square',
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 16,
        gravity: 420,
      });
    }
  }

  public ring(x: number, y: number, color: string, maxR = 96, lineWidth = 4, duration = 0.36): void {
    this.shockwaves.push({
      x,
      y,
      r: 8,
      maxR,
      life: duration,
      maxLife: duration,
      color,
      lineWidth,
    });
  }

  public popup(x: number, y: number, text: string, color: string, size = 24): void {
    this.texts.push({
      x,
      y,
      vy: -68,
      text,
      color,
      size,
      life: 0.78,
      maxLife: 0.78,
    });
  }

  public getShakeOffset(): { x: number; y: number } {
    if (this.shakeMag < 0.25) return { x: 0, y: 0 };
    return {
      x: (Math.random() * 2 - 1) * this.shakeMag,
      y: (Math.random() * 2 - 1) * this.shakeMag,
    };
  }

  public update(dt: number): void {
    this.shakeMag *= Math.pow(0.001, dt);
    if (this.shakeMag < 0.2) this.shakeMag = 0;

    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.45);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.28, dt);
      p.rot += p.vrot * dt;
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = 1 - s.life / s.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      s.r = 8 + (s.maxR - 8) * eased;
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const f = this.texts[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.texts.splice(i, 1);
        continue;
      }
      f.y += f.vy * dt;
      f.vy *= Math.pow(0.18, dt);
    }
  }

  public render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    // Shockwave rings
    for (const s of this.shockwaves) {
      const alpha = Math.max(0, s.life / s.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.lineWidth * alpha + 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'shard') {
        const w = p.size * 1.9;
        const h = p.size * 0.72;
        ctx.beginPath();
        ctx.moveTo(w, 0);
        ctx.lineTo(-w * 0.4, h);
        ctx.lineTo(-w * 0.65, 0);
        ctx.lineTo(-w * 0.4, -h);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      }
      ctx.restore();
    }

    // Radial edge flash
    if (this.flashAlpha > 0.01) {
      const g = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.25,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.72
      );
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, this.flashColor);
      ctx.save();
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    // Floating score popups
    for (const f of this.texts) {
      const t = f.life / f.maxLife;
      const pop = t > 0.8 ? 1 + (1 - (t - 0.8) / 0.2) * 0.25 : 1;
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 1.4);
      ctx.translate(f.x, f.y);
      ctx.scale(pop, pop);
      ctx.font = `900 ${f.size}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(7, 12, 23, 0.85)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
  }
}

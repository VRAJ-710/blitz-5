import { PALETTE, type TwistDef } from './types';

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
}

export class ArenaRenderer {
  private bgImage: HTMLImageElement | null = null;
  private emblemReady = false;
  private dust: AmbientParticle[] = [];
  private time = 0;

  constructor() {
    this.loadOptionalAsset('./assets/arena-bg.png', (img) => {
      this.bgImage = img;
    });
    this.loadOptionalAsset('./assets/title-emblem.png', () => {
      this.emblemReady = true;
    });
    for (let i = 0; i < 42; i++) {
      this.dust.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.012,
        vy: -0.008 - Math.random() * 0.018,
        r: 1 + Math.random() * 2.2,
        alpha: 0.14 + Math.random() * 0.34,
      });
    }
  }

  public hasTitleEmblem(): boolean {
    return this.emblemReady;
  }

  private loadOptionalAsset(src: string, onLoad: (img: HTMLImageElement) => void): void {
    const img = new Image();
    img.onload = () => onLoad(img);
    img.onerror = () => {
      // Optional Higgsfield/Krita drop-in asset not added yet
    };
    img.src = src;
  }

  public update(dt: number): void {
    this.time += dt;
    for (const d of this.dust) {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.y < -0.02) {
        d.y = 1.02;
        d.x = Math.random();
      }
      if (d.x < -0.02) d.x = 1.02;
      if (d.x > 1.02) d.x = -0.02;
    }
  }

  public drawBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    accent: string,
    speedMult: number,
    urgent: boolean
  ): void {
    // Rich midnight navy vertical gradient
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#070C17');
    bg.addColorStop(0.5, '#0A1326');
    bg.addColorStop(1, '#081020');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Optional Higgsfield / Krita arena background image
    if (this.bgImage) {
      ctx.save();
      ctx.globalAlpha = 0.24;
      const scale = Math.max(w / this.bgImage.width, h / this.bgImage.height);
      const dw = this.bgImage.width * scale;
      const dh = this.bgImage.height * scale;
      ctx.drawImage(this.bgImage, (w - dw) / 2, (h - dh) / 2, dw, dh);
      ctx.restore();
    }

    // Sweeping esports stadium spotlight beams
    ctx.save();
    const beamSway = Math.sin(this.time * (0.45 + speedMult * 0.1)) * 0.14;
    this.drawBeam(ctx, w * 0.16, -40, w * (0.42 + beamSway), h * 0.95, 220, accent, 0.085);
    this.drawBeam(ctx, w * 0.84, -40, w * (0.58 - beamSway), h * 0.95, 220, PALETTE.sky, 0.085);
    ctx.restore();

    // Horizon glow
    const horizon = h * 0.62;
    const glow = ctx.createRadialGradient(w / 2, horizon, 10, w / 2, horizon, Math.max(w, h) * 0.62);
    glow.addColorStop(0, urgent ? 'rgba(255, 77, 109, 0.16)' : 'rgba(0, 174, 239, 0.13)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Subtle animated arena floor grid (perspective)
    ctx.save();
    ctx.strokeStyle = urgent ? 'rgba(255, 77, 109, 0.12)' : 'rgba(71, 210, 255, 0.09)';
    ctx.lineWidth = 1;

    const gridTop = h * 0.56;
    const vanishX = w / 2;
    const cols = 14;
    for (let i = -cols; i <= cols; i++) {
      const bottomX = vanishX + i * (w / 10);
      const topX = vanishX + i * (w / 52);
      ctx.beginPath();
      ctx.moveTo(topX, gridTop);
      ctx.lineTo(bottomX, h);
      ctx.stroke();
    }

    const scroll = (this.time * 0.48 * speedMult) % 1;
    const rows = 9;
    for (let r = 0; r < rows; r++) {
      const p = (r + scroll) / rows;
      const eased = p * p;
      const y = gridTop + eased * (h - gridTop);
      ctx.globalAlpha = 0.25 + eased * 0.75;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();

    // Subtle corner brackets framing the arena viewport
    ctx.save();
    const pad = Math.min(w, h) * 0.032;
    const len = 26;
    ctx.strokeStyle = urgent ? 'rgba(255, 77, 109, 0.45)' : 'rgba(124, 231, 255, 0.28)';
    ctx.lineWidth = 2;
    // top-left
    ctx.beginPath();
    ctx.moveTo(pad, pad + len);
    ctx.lineTo(pad, pad);
    ctx.lineTo(pad + len, pad);
    // top-right
    ctx.moveTo(w - pad - len, pad);
    ctx.lineTo(w - pad, pad);
    ctx.lineTo(w - pad, pad + len);
    // bottom-left
    ctx.moveTo(pad, h - pad - len);
    ctx.lineTo(pad, h - pad);
    ctx.lineTo(pad + len, h - pad);
    // bottom-right
    ctx.moveTo(w - pad - len, h - pad);
    ctx.lineTo(w - pad, h - pad);
    ctx.lineTo(w - pad, h - pad - len);
    ctx.stroke();
    ctx.restore();

    // Ambient floating dust motes
    ctx.save();
    for (const d of this.dust) {
      ctx.globalAlpha = d.alpha;
      ctx.fillStyle = PALETTE.ice;
      ctx.beginPath();
      ctx.arc(d.x * w, d.y * h, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBeam(
    ctx: CanvasRenderingContext2D,
    ox: number,
    oy: number,
    tx: number,
    ty: number,
    spread: number,
    color: string,
    alpha: number
  ): void {
    const grad = ctx.createLinearGradient(ox, oy, tx, ty);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(ox - 24, oy);
    ctx.lineTo(ox + 24, oy);
    ctx.lineTo(tx + spread, ty);
    ctx.lineTo(tx - spread, ty);
    ctx.closePath();
    ctx.fill();
  }

  /** Animated pulsing ring & crosshair motif behind the Title screen */
  public drawAttractMode(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const cx = w / 2;
    const cy = h * 0.48;
    const baseR = Math.min(w, h) * 0.28;

    ctx.save();
    // Outer rotating dashed ring
    ctx.translate(cx, cy);
    ctx.rotate(this.time * 0.16);
    ctx.strokeStyle = 'rgba(0, 174, 239, 0.24)';
    ctx.lineWidth = 2;
    ctx.setLineDash([14, 18]);
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 1.18, 0, Math.PI * 2);
    ctx.stroke();

    // Inner counter-rotating precision arc
    ctx.rotate(-this.time * 0.42);
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(124, 231, 255, 0.34)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.92, 0.2, Math.PI * 0.72);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.92, Math.PI + 0.2, Math.PI * 1.72);
    ctx.stroke();

    // Pulsing orbiting nodes representing the 5 micro-games
    for (let i = 0; i < 5; i++) {
      const a = (Math.PI * 2 * i) / 5 + this.time * 0.35;
      const nx = Math.cos(a) * baseR * 1.18;
      const ny = Math.sin(a) * baseR * 1.18;
      ctx.fillStyle = i === 2 ? PALETTE.gold : i === 1 ? PALETTE.coral : i === 4 ? PALETTE.mint : PALETTE.skyBright;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(nx, ny, 5.5 + Math.sin(this.time * 4 + i) * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Optional scanline glitch veil overlay when GLITCH twist is active */
  public drawGlitchVeil(ctx: CanvasRenderingContext2D, w: number, h: number, twist: TwistDef | null): void {
    if (!twist || twist.id !== 'glitch') return;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 17, 32, 0.26)';
    for (let y = 0; y < h; y += 8) {
      const drift = Math.sin(this.time * 14 + y * 0.08) * 1.5;
      if (drift > -0.2) {
        ctx.fillRect(0, y, w, 3);
      }
    }
    // Occasional electric horizontal slice
    if (Math.sin(this.time * 19) > 0.72) {
      const sliceY = ((this.time * 240) % h);
      ctx.fillStyle = 'rgba(255, 77, 109, 0.14)';
      ctx.fillRect(0, sliceY, w, 12);
    }
    ctx.restore();
  }
}

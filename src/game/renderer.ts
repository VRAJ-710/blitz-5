import { PALETTE, type TwistDef } from './types';

interface HazeMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
}

export class ArenaRenderer {
  private bgImage: HTMLImageElement | null = null;
  private grainCanvas: HTMLCanvasElement;
  private motes: HazeMote[] = [];
  private time = 0;
  private camX = 0;
  private camY = 0;

  constructor() {
    this.grainCanvas = this.buildGrainTexture();
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0) this.bgImage = img;
    };
    img.src = './assets/arena-bg.png';

    for (let i = 0; i < 48; i++) {
      this.motes.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.016,
        vy: -0.008 - Math.random() * 0.018,
        r: 1 + Math.random() * 2.1,
        alpha: 0.1 + Math.random() * 0.34,
      });
    }
  }

  private buildGrainTexture(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 160;
    const g = c.getContext('2d');
    if (g) {
      const img = g.createImageData(c.width, c.height);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.floor(Math.random() * 255);
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = v;
        img.data[i + 3] = 16;
      }
      g.putImageData(img, 0, 0);
    }
    return c;
  }

  public update(dt: number, normPointerX = 0.5, normPointerY = 0.5): void {
    this.time += dt;
    const tx = (normPointerX - 0.5) * -18;
    const ty = (normPointerY - 0.5) * -10;
    this.camX += (tx - this.camX) * Math.min(1, dt * 4.5);
    this.camY += (ty - this.camY) * Math.min(1, dt * 4.5);

    for (const m of this.motes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.y < -0.02) {
        m.y = 1.02;
        m.x = Math.random();
      }
      if (m.x < -0.02) m.x = 1.02;
      if (m.x > 1.02) m.x = -0.02;
    }
  }

  public drawBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    accent: string,
    speedMult: number,
    urgent: boolean,
    twist: TwistDef | null,
    gameplayMode: boolean
  ): void {
    // Deep stadium base
    ctx.fillStyle = PALETTE.bgDeep;
    ctx.fillRect(0, 0, w, h);

    // Real Higgsfield stadium arena with subtle camera parallax
    if (this.bgImage && gameplayMode) {
      const scale = Math.max((w + 48) / this.bgImage.width, (h + 36) / this.bgImage.height);
      const dw = this.bgImage.width * scale;
      const dh = this.bgImage.height * scale;
      ctx.save();
      ctx.globalAlpha = twist?.id === 'blackout' ? 0.32 : 0.72;
      ctx.drawImage(
        this.bgImage,
        (w - dw) / 2 + this.camX,
        (h - dh) / 2 + this.camY,
        dw,
        dh
      );
      ctx.restore();
    } else if (!gameplayMode) {
      // On Title/GameOver the live <video> stadium loop renders underneath the transparent canvas
      ctx.clearRect(0, 0, w, h);
    }

    // Dynamic broadcast mood wash
    if (gameplayMode) {
      const shade = ctx.createRadialGradient(
        w * 0.5,
        h * 0.52,
        Math.min(w, h) * 0.14,
        w * 0.5,
        h * 0.52,
        Math.max(w, h) * 0.72
      );
      shade.addColorStop(0, 'rgba(5, 10, 20, 0.35)');
      shade.addColorStop(1, urgent ? 'rgba(65, 8, 22, 0.82)' : 'rgba(4, 8, 17, 0.84)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle colored volumetric rim pulse matching active micro-game / twist
    const pulse = 0.06 + Math.sin(this.time * (2.1 * speedMult)) * 0.025;
    ctx.save();
    const beamColor = twist?.accent ?? (urgent ? PALETTE.coral : accent);
    const beamTop = ctx.createLinearGradient(0, 0, 0, h * 0.55);
    beamTop.addColorStop(0, beamColor);
    beamTop.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = gameplayMode ? pulse * 1.45 : pulse * 0.9;
    ctx.fillStyle = beamTop;
    ctx.fillRect(0, 0, w, h * 0.55);
    ctx.restore();

    // Atmospheric drifting embers / haze motes
    ctx.save();
    for (const m of this.motes) {
      ctx.globalAlpha = m.alpha * (gameplayMode ? 0.75 : 0.95);
      ctx.fillStyle = twist?.id === 'golden' ? PALETTE.gold : PALETTE.ice;
      ctx.beginPath();
      ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Real Blackout twist — plunges the arena into darkness except a crisp tactical spotlight */
  public drawBlackoutMask(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    spotX: number,
    spotY: number,
    twist: TwistDef | null
  ): void {
    if (!twist || twist.id !== 'blackout') return;
    ctx.save();
    const r = Math.min(w, h) * 0.24;
    const g = ctx.createRadialGradient(spotX, spotY, r * 0.35, spotX, spotY, r * 1.25);
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(0.7, 'rgba(2, 5, 11, 0.76)');
    g.addColorStop(1, 'rgba(2, 4, 9, 0.94)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle tactical lens ring
    ctx.strokeStyle = 'rgba(255, 61, 94, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(spotX, spotY, r * 0.72, this.time * 0.5, this.time * 0.5 + Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /** Subtle film grain & broadcast scanline vignette so nothing feels flat or plastic */
  public drawPostProcess(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    // Tiled micro film grain
    const pattern = ctx.createPattern(this.grainCanvas, 'repeat');
    if (pattern) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // Ultra-light broadcast scanlines
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.09)';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1);
    }
    ctx.restore();
  }
}

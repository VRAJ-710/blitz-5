import type { SoundEngine } from '../audio';
import type { EffectsManager } from '../effects';
import type { InputState, MicroGameId, MicroGameOutcome, TwistDef } from '../types';

export interface PlayBounds {
  x: number;
  y: number;
  w: number;
  h: number;
  canvasW: number;
  canvasH: number;
}

export interface MicroGameContext {
  bounds: PlayBounds;
  tier: number;
  speedMult: number;
  twist: TwistDef | null;
  duration: number;
  audio: SoundEngine;
  fx: EffectsManager;
  input: InputState;
}

export interface MicroGameInstance {
  id: MicroGameId;
  init(ctx: MicroGameContext): void;
  update(dt: number, timeLeft: number, ctx: MicroGameContext): MicroGameOutcome | null;
  render(canvasCtx: CanvasRenderingContext2D, timeLeft: number, ctx: MicroGameContext): void;
  onPointerDown?(x: number, y: number, ctx: MicroGameContext): MicroGameOutcome | null;
  onKeyDown?(code: string, ctx: MicroGameContext): MicroGameOutcome | null;
  getTimeBonusOnExpire?(): MicroGameOutcome;
}

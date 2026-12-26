export const PALETTE = {
  bgDeep: '#070C17',
  bgArena: '#0A1120',
  panel: '#111B33',
  panelSoft: 'rgba(17, 27, 51, 0.84)',
  border: 'rgba(124, 231, 255, 0.22)',
  sky: '#00AEEF',
  skyBright: '#47D2FF',
  ice: '#7CE7FF',
  white: '#F5FAFF',
  muted: '#8FA8C9',
  coral: '#FF4D6D',
  coralDark: '#7A1B31',
  mint: '#2EF2A2',
  gold: '#FFD166',
  violet: '#7B61FF',
} as const;

export type GamePhase =
  | 'title'
  | 'vote'
  | 'intro'
  | 'play'
  | 'result'
  | 'gameover';

export type GameMode = 'booth' | 'solo';

export type MicroGameId = 'snap' | 'dodge' | 'fake' | 'lock' | 'hold';

export type TwistId =
  | 'turbo'
  | 'mirror'
  | 'glitch'
  | 'golden'
  | 'precision'
  | 'rally';

export interface TwistDef {
  id: TwistId;
  label: string;
  shortDesc: string;
  accent: string;
  scoreMult: number;
}

export const TWISTS: Record<TwistId, TwistDef> = {
  turbo: {
    id: 'turbo',
    label: 'TURBO',
    shortDesc: '+20% SPEED · 2× PTS',
    accent: PALETTE.skyBright,
    scoreMult: 2,
  },
  mirror: {
    id: 'mirror',
    label: 'MIRROR',
    shortDesc: 'FLIPPED STEERING · 2× PTS',
    accent: PALETTE.violet,
    scoreMult: 2,
  },
  glitch: {
    id: 'glitch',
    label: 'GLITCH',
    shortDesc: 'SCANLINE VEIL · 2× PTS',
    accent: PALETTE.coral,
    scoreMult: 2,
  },
  golden: {
    id: 'golden',
    label: 'GOLDEN',
    shortDesc: 'JACKPOT ROUND · 3× PTS',
    accent: PALETTE.gold,
    scoreMult: 3,
  },
  precision: {
    id: 'precision',
    label: 'MICRO',
    shortDesc: 'TIGHT ZONES · 2× PTS',
    accent: PALETTE.ice,
    scoreMult: 2,
  },
  rally: {
    id: 'rally',
    label: 'RALLY',
    shortDesc: 'CLEAR TO HEAL +1 LIFE',
    accent: PALETTE.mint,
    scoreMult: 1.5,
  },
};

export interface MicroGameMeta {
  id: MicroGameId;
  command: string;
  hint: string;
  accent: string;
  icon: string;
  baseDuration: number;
}

export const MICROGAME_META: Record<MicroGameId, MicroGameMeta> = {
  snap: {
    id: 'snap',
    command: 'SNAP!',
    hint: 'CLICK 3 TARGETS',
    accent: PALETTE.sky,
    icon: '◎',
    baseDuration: 5.0,
  },
  dodge: {
    id: 'dodge',
    command: 'DODGE!',
    hint: 'A·D / MOVE TO GAP',
    accent: PALETTE.coral,
    icon: '⇄',
    baseDuration: 5.2,
  },
  fake: {
    id: 'fake',
    command: 'FAKE?',
    hint: 'READ FOG · PICK 1–3',
    accent: PALETTE.gold,
    icon: '◈',
    baseDuration: 5.8,
  },
  lock: {
    id: 'lock',
    command: 'LOCK!',
    hint: 'SPACE / CLICK IN ZONE',
    accent: PALETTE.ice,
    icon: '⌖',
    baseDuration: 4.8,
  },
  hold: {
    id: 'hold',
    command: 'HOLD!',
    hint: 'STAY INSIDE BEACON',
    accent: PALETTE.mint,
    icon: '◉',
    baseDuration: 5.2,
  },
};

export const MICROGAME_ORDER: MicroGameId[] = [
  'snap',
  'dodge',
  'fake',
  'lock',
  'hold',
];

export interface InputState {
  pointerX: number;
  pointerY: number;
  pointerDown: boolean;
  pointerInside: boolean;
  keys: Set<string>;
}

export interface MicroGameOutcome {
  success: boolean;
  bonusPoints: number;
  callout?: string;
}

export interface VoteOptionState {
  twist: TwistDef;
  votes: number;
  voterTag: string;
}

export interface VoteSnapshot {
  options: [VoteOptionState, VoteOptionState];
  timeLeft: number;
  duration: number;
  playerChoice: 0 | 1 | null;
  winnerIndex: 0 | 1 | null;
}

export interface LeaderboardEntry {
  id: string;
  tag: string;
  score: number;
  rounds: number;
  tier: number;
  mode: GameMode;
  createdAt: number;
}

export interface GameOverSummary {
  score: number;
  roundsCleared: number;
  bestCombo: number;
  tier: number;
  reason: 'lives' | 'time';
  isNewBest: boolean;
  rank: number;
  playerTag: string;
  entryId: string;
  mode: GameMode;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  score: number;
  bestScore: number;
  lives: number;
  maxLives: number;
  combo: number;
  roundsCleared: number;
  tier: number;
  speedMult: number;
  blitzTimeLeft: number;
  blitzDuration: number;
  roundTimeLeft: number;
  roundDuration: number;
  activeMeta: MicroGameMeta | null;
  activeTwist: TwistDef | null;
  lastOutcome: {
    success: boolean;
    label: string;
    points: number;
    twistTag?: string;
  } | null;
  vote: VoteSnapshot | null;
  muted: boolean;
  gameover: GameOverSummary | null;
  leaderboard: LeaderboardEntry[];
  playerTag: string;
}

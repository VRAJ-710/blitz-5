export const PALETTE = {
  bgDeep: '#040811',
  bgArena: '#070E1C',
  panel: 'rgba(9, 15, 29, 0.86)',
  panelSolid: '#0C1528',
  border: 'rgba(116, 224, 255, 0.28)',
  sky: '#00AEEF',
  skyBright: '#47D2FF',
  ice: '#93EEFF',
  white: '#F4F9FF',
  muted: '#849EC0',
  coral: '#FF3D5E',
  coralDark: '#5D1020',
  mint: '#2BF2A2',
  gold: '#FFCE4F',
  violet: '#8B6EFF',
  steel: '#1E2C44',
  steelLight: '#3B4F70',
} as const;

export type GamePhase =
  | 'title'
  | 'lobby'
  | 'vote'
  | 'intro'
  | 'play'
  | 'result'
  | 'gameover';

export type GameMode = 'booth' | 'solo';

export type MatchDuration = 60 | 90 | 120;

export const MATCH_DURATIONS: MatchDuration[] = [60, 90, 120];

export type LeaderboardFilter = 'all' | MatchDuration;

export type MicroGameId = 'snap' | 'dodge' | 'fake' | 'lock' | 'hold';

export type TwistId =
  | 'hyper'
  | 'blackout'
  | 'mirror'
  | 'swarm'
  | 'golden'
  | 'shield';

export type TwistCategory = 'SABOTAGE' | 'HYPE' | 'COMEBACK';

export interface TwistDef {
  id: TwistId;
  label: string;
  shortDesc: string;
  category: TwistCategory;
  accent: string;
  scoreMult: number;
}

export const TWISTS: Record<TwistId, TwistDef> = {
  hyper: {
    id: 'hyper',
    label: 'HYPER',
    shortDesc: '+28% SPEED · 2× PTS',
    category: 'SABOTAGE',
    accent: '#47D2FF',
    scoreMult: 2,
  },
  blackout: {
    id: 'blackout',
    label: 'BLACKOUT',
    shortDesc: 'SPOTLIGHT ONLY · 2.5× PTS',
    category: 'SABOTAGE',
    accent: '#FF3D5E',
    scoreMult: 2.5,
  },
  mirror: {
    id: 'mirror',
    label: 'MIRROR',
    shortDesc: 'FLIPPED STEERING · 2× PTS',
    category: 'SABOTAGE',
    accent: '#8B6EFF',
    scoreMult: 2,
  },
  swarm: {
    id: 'swarm',
    label: 'SWARM',
    shortDesc: 'EXTRA WAVE / TIGHT ZONES · 2× PTS',
    category: 'SABOTAGE',
    accent: '#FF8A3D',
    scoreMult: 2,
  },
  golden: {
    id: 'golden',
    label: 'GOLDEN',
    shortDesc: 'JACKPOT OVERDRIVE · 3× PTS',
    category: 'HYPE',
    accent: '#FFCE4F',
    scoreMult: 3,
  },
  shield: {
    id: 'shield',
    label: 'SHIELD',
    shortDesc: 'CLEAR TO HEAL +1 LIFE',
    category: 'COMEBACK',
    accent: '#2BF2A2',
    scoreMult: 1.5,
  },
};

export interface MicroGameMeta {
  id: MicroGameId;
  command: string;
  hint: string;
  accent: string;
  code: string;
  baseDuration: number;
}

export const MICROGAME_META: Record<MicroGameId, MicroGameMeta> = {
  snap: {
    id: 'snap',
    command: 'SNAP!',
    hint: 'CLEAR WAVES · AVOID RED X',
    accent: PALETTE.skyBright,
    code: '01',
    baseDuration: 9.2,
  },
  dodge: {
    id: 'dodge',
    command: 'DODGE!',
    hint: 'SURVIVE GAUNTLET · SPACE DASH',
    accent: PALETTE.coral,
    code: '02',
    baseDuration: 9.6,
  },
  fake: {
    id: 'fake',
    command: 'FAKE?',
    hint: 'READ 2 CALLS IN FOG (1–3)',
    accent: PALETTE.gold,
    code: '03',
    baseDuration: 10.2,
  },
  lock: {
    id: 'lock',
    command: 'LOCK!',
    hint: 'CHAIN LOCKS IN PLASMA ARC',
    accent: PALETTE.ice,
    code: '04',
    baseDuration: 8.6,
  },
  hold: {
    id: 'hold',
    command: 'HOLD!',
    hint: 'HOLD DOME · DODGE STRIKES',
    accent: PALETTE.mint,
    code: '05',
    baseDuration: 10.2,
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
  isLive: boolean;
  liveFans: number;
}

export interface LeaderboardEntry {
  id: string;
  tag: string;
  score: number;
  rounds: number;
  tier: number;
  mode: GameMode;
  duration: MatchDuration;
  createdAt: number;
}

export interface RoomPlayer {
  id: string;
  tag: string;
  score: number;
  lives: number;
  rounds: number;
  finished: boolean;
  eliminated: boolean;
  isHost: boolean;
}

export interface RoomState {
  code: string;
  seed: number;
  hostId: string;
  duration: MatchDuration;
  mode: GameMode;
  status: 'lobby' | 'playing' | 'finished';
  players: RoomPlayer[];
}

export interface GameOverSummary {
  score: number;
  roundsCleared: number;
  bestCombo: number;
  tier: number;
  duration: MatchDuration;
  reason: 'lives' | 'time';
  isNewBest: boolean;
  rank: number;
  playerTag: string;
  entryId: string;
  mode: GameMode;
  isRoomMatch: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  duration: MatchDuration;
  lbFilter: LeaderboardFilter;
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
  liveFans: number;
  voteUrl: string;
  baseJoinUrl: string;
  clientId: string;
  room: RoomState | null;
  roomError: string | null;
  muted: boolean;
  gameover: GameOverSummary | null;
  leaderboard: LeaderboardEntry[];
  playerTag: string;
  serverConnected: boolean;
}

import type { GameMode, LeaderboardEntry } from './types';

const STORAGE_KEY = 'blitz5_leaderboard_v1';
const TAG_KEY = 'blitz5_player_tag_v1';
const MAX_ENTRIES = 8;

const PREFIXES = [
  'SKY',
  'NOVA',
  'FROST',
  'APEX',
  'ZERO',
  'ECHO',
  'PULSE',
  'VOLT',
  'DRIFT',
  'RIFT',
  'AERO',
  'BLITZ',
  'STRATOS',
  'KINETIC',
  'HALO',
];

const SUFFIXES = [
  'FALCON',
  'STRIKE',
  'VIPER',
  'COMET',
  'LOCK',
  'DASH',
  'SCOUT',
  'SPARK',
  'KESTREL',
  'WAVE',
  'GUARD',
  'CORE',
  'PING',
  'GLIDE',
  'VECTOR',
];

export function generateCallsign(): string {
  const p = PREFIXES[Math.floor(Math.random() * PREFIXES.length)];
  const s = SUFFIXES[Math.floor(Math.random() * SUFFIXES.length)];
  return `${p}-${s}`;
}

export function getSavedPlayerTag(): string {
  try {
    const saved = localStorage.getItem(TAG_KEY);
    if (saved && saved.length >= 3) return saved;
  } catch {
    // ignore storage errors
  }
  const fresh = generateCallsign();
  savePlayerTag(fresh);
  return fresh;
}

export function savePlayerTag(tag: string): void {
  try {
    localStorage.setItem(TAG_KEY, tag);
  } catch {
    // ignore storage errors
  }
}

const DEFAULT_ENTRIES: LeaderboardEntry[] = [
  {
    id: 'seed-1',
    tag: 'STRATOS-CORE',
    score: 2850,
    rounds: 10,
    tier: 4,
    mode: 'booth',
    createdAt: Date.now() - 86400000 * 3,
  },
  {
    id: 'seed-2',
    tag: 'SKY-KESTREL',
    score: 2240,
    rounds: 9,
    tier: 3,
    mode: 'booth',
    createdAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'seed-3',
    tag: 'FROST-PULSE',
    score: 1710,
    rounds: 7,
    tier: 3,
    mode: 'solo',
    createdAt: Date.now() - 86400000,
  },
  {
    id: 'seed-4',
    tag: 'ZERO-ECHO',
    score: 1280,
    rounds: 6,
    tier: 2,
    mode: 'solo',
    createdAt: Date.now() - 3600000 * 8,
  },
  {
    id: 'seed-5',
    tag: 'VOLT-PING',
    score: 860,
    rounds: 4,
    tier: 2,
    mode: 'booth',
    createdAt: Date.now() - 3600000 * 2,
  },
];

export function loadLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...DEFAULT_ENTRIES];
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [...DEFAULT_ENTRIES];
    }
    return parsed.sort((a, b) => b.score - a.score).slice(0, MAX_ENTRIES);
  } catch {
    return [...DEFAULT_ENTRIES];
  }
}

export function recordScore(
  tag: string,
  score: number,
  rounds: number,
  tier: number,
  mode: GameMode
): { entries: LeaderboardEntry[]; entryId: string; rank: number; isNewBest: boolean } {
  const existing = loadLeaderboard();
  const prevBest = existing[0]?.score ?? 0;
  const entryId = `run-${Date.now()}-${Math.floor(Math.random() * 9999)}`;
  const entry: LeaderboardEntry = {
    id: entryId,
    tag,
    score,
    rounds,
    tier,
    mode,
    createdAt: Date.now(),
  };

  const merged = [...existing, entry].sort((a, b) => b.score - a.score);
  const rank = merged.findIndex((e) => e.id === entryId) + 1;
  const clipped = merged.slice(0, MAX_ENTRIES);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clipped));
  } catch {
    // ignore storage errors
  }

  return {
    entries: clipped,
    entryId,
    rank,
    isNewBest: score > prevBest,
  };
}

export function renameLeaderboardEntry(entryId: string, newTag: string): LeaderboardEntry[] {
  const entries = loadLeaderboard();
  const target = entries.find((e) => e.id === entryId);
  if (target) {
    target.tag = newTag;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // ignore storage errors
    }
  }
  return entries;
}

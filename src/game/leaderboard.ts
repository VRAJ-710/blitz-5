import type { GameMode, LeaderboardEntry, MatchDuration } from './types';

const STORAGE_KEY = 'blitz5_real_leaderboard_v2';
const TAG_KEY = 'blitz5_player_tag_v2';
const MAX_ENTRIES = 50;

const BLOCKED_WORDS = [
  'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'dick', 'pussy', 'cunt',
  'nigger', 'nigga', 'faggot', 'retard', 'whore', 'slut', 'cock', 'penis',
  'vagina', 'porn', 'nazi', 'hitler', 'rape', 'kys',
];

const PREFIXES = [
  'SKY', 'NOVA', 'FROST', 'APEX', 'ZERO', 'ECHO',
  'PULSE', 'VOLT', 'DRIFT', 'RIFT', 'AERO', 'BLITZ',
];

const SUFFIXES = [
  'FALCON', 'STRIKE', 'VIPER', 'COMET', 'LOCK', 'DASH',
  'SCOUT', 'SPARK', 'WAVE', 'CORE', 'PING', 'GLIDE',
];

export function generateCallsign(): string {
  const p = PREFIXES[Math.floor(Math.random() * PREFIXES.length)];
  const s = SUFFIXES[Math.floor(Math.random() * SUFFIXES.length)];
  return `${p}-${s}`;
}

export function sanitizeCallsign(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9\-_ ]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 14);
  if (cleaned.length < 2) return '';
  const compact = cleaned.toLowerCase().replace(/[\s\-_]/g, '');
  if (BLOCKED_WORDS.some((w) => compact.includes(w))) return '';
  return cleaned;
}

export function getSavedPlayerTag(): string {
  try {
    const saved = localStorage.getItem(TAG_KEY);
    if (saved) {
      const clean = sanitizeCallsign(saved);
      if (clean) return clean;
    }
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

/** Local fallback ONLY used when the Node backend is unreachable (zero fake entries!) */
export function loadLocalLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((e) => e && typeof e.score === 'number' && typeof e.tag === 'string')
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_ENTRIES);
  } catch {
    return [];
  }
}

export function saveLocalScore(
  tag: string,
  score: number,
  rounds: number,
  tier: number,
  mode: GameMode,
  duration: MatchDuration
): { entries: LeaderboardEntry[]; entryId: string; rank: number; isNewBest: boolean } {
  const existing = loadLocalLeaderboard();
  const prevBest = existing
    .filter((e) => e.duration === duration)
    .reduce((max, e) => Math.max(max, e.score), 0);
  const entryId = `local-${Date.now()}-${Math.floor(Math.random() * 9999)}`;
  const entry: LeaderboardEntry = {
    id: entryId,
    tag,
    score,
    rounds,
    tier,
    mode,
    duration,
    createdAt: Date.now(),
  };

  const merged = [...existing, entry].sort((a, b) => b.score - a.score).slice(0, MAX_ENTRIES);
  const sameDur = merged.filter((e) => e.duration === duration);
  const rank = sameDur.findIndex((e) => e.id === entryId) + 1;

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage errors
  }

  return {
    entries: merged,
    entryId,
    rank: rank || 1,
    isNewBest: score > prevBest,
  };
}

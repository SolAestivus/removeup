// Local statistics. Pure functions over a plain object so they are easy to test and easy to
// mirror to Google Play Games later.

import { DIFFICULTY_ORDER } from '../core/config.js';

export function defaultStats() {
  return {
    byDifficulty: Object.fromEntries(DIFFICULTY_ORDER.map((id) => [id, { played: 0, won: 0 }])),
    streak: { current: 0, best: 0 },
    matches: { played: 0, won: 0 },
  };
}

/** Fill in anything missing (older saves, hand-edited storage). */
export function normalizeStats(raw) {
  const base = defaultStats();
  if (!raw || typeof raw !== 'object') return base;
  for (const id of DIFFICULTY_ORDER) {
    const r = raw.byDifficulty?.[id];
    if (r && Number.isFinite(r.played) && Number.isFinite(r.won)) base.byDifficulty[id] = { played: r.played, won: r.won };
  }
  if (raw.streak && Number.isFinite(raw.streak.current) && Number.isFinite(raw.streak.best)) base.streak = { ...raw.streak };
  if (raw.matches && Number.isFinite(raw.matches.played) && Number.isFinite(raw.matches.won)) base.matches = { ...raw.matches };
  return base;
}

export function recordGame(stats, { difficulty, won }) {
  const row = stats.byDifficulty[difficulty];
  row.played += 1;
  if (won) {
    row.won += 1;
    stats.streak.current += 1;
    stats.streak.best = Math.max(stats.streak.best, stats.streak.current);
  } else {
    stats.streak.current = 0;
  }
  return stats;
}

export function recordMatch(stats, { won }) {
  stats.matches.played += 1;
  if (won) stats.matches.won += 1;
  return stats;
}

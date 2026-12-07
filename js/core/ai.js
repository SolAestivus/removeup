// The computer opponent.
//
// It cannot see your row. It starts from the odds (your candies came from the shared pool of 55,
// minus the ones it holds) and tightens them using what it observes: every time it names a color it
// learns how many candies you removed. (If the rules are set to hide that, it plays on the odds alone.)
//
// Every level runs this same reasoning. Levels differ only in how often the computer "blunders" and
// names a random color instead (see DIFFICULTY in config.js).

import { COLORS, POOL, FEEDBACK, DIFFICULTY } from './config.js';

/** Tuning knobs (exported so the tests and tools/tune can adjust them). */
export const TUNING = {
  samples: 700,
  shrinkWeight: 0.5, // how much a big removal is worth next to a game-winning one
};

/**
 * @param {object} opts
 * @param {string} opts.level                 'easy' | 'normal'
 * @param {object} opts.rng                   from createRng()
 * @param {string[]} opts.ownLineup           the computer's own colors (removed from the pool it assumes you drew from)
 * @param {number} opts.opponentCandies       how many candies the opponent holds
 * @param {string} [opts.feedback]            FEEDBACK.COUNT or FEEDBACK.NONE
 */
export function createBrain({ level, rng, ownLineup, opponentCandies, feedback = FEEDBACK.COUNT }) {
  const cfg = DIFFICULTY[level];
  if (!cfg) throw new Error(`Unknown difficulty: ${level}`);

  // What the opponent could hold: the pool minus the computer's own candies.
  const available = { ...POOL };
  for (const c of ownLineup) available[c] -= 1;

  const n = opponentCandies;
  let length = n; // how many of the opponent's candies the computer believes are still standing
  const forced = new Array(n).fill(null); // slot -> color known to be there
  const forbid = Array.from({ length: n }, () => new Set()); // slot -> colors known NOT to be there
  const timesNamed = Object.fromEntries(COLORS.map((c) => [c, 0]));

  /** Weighted random lineups consistent with everything observed so far. */
  function sampleLineups(count) {
    const samples = [];
    // Forced slots first: they consume pool counts before the free slots are drawn.
    const order = [];
    for (let i = 0; i < n; i++) if (forced[i]) order.push(i);
    for (let i = 0; i < n; i++) if (!forced[i]) order.push(i);

    for (let s = 0; s < count; s++) {
      const left = { ...available };
      let total = COLORS.reduce((a, c) => a + left[c], 0);
      let weight = 1;
      const row = new Array(n);
      for (const i of order) {
        let allowedTotal = 0;
        const allowed = [];
        for (const c of COLORS) {
          if (forced[i] ? c !== forced[i] : forbid[i].has(c)) continue;
          if (left[c] > 0) {
            allowed.push(c);
            allowedTotal += left[c];
          }
        }
        if (allowedTotal === 0) {
          weight = 0;
          break;
        }
        weight *= allowedTotal / total;
        let r = rng.next() * allowedTotal;
        let chosen = allowed[allowed.length - 1];
        for (const c of allowed) {
          r -= left[c];
          if (r < 0) {
            chosen = c;
            break;
          }
        }
        row[i] = chosen;
        left[chosen] -= 1;
        total -= 1;
      }
      if (weight > 0) samples.push({ row, weight });
    }
    return samples;
  }

  /** Score each color: chance it wins on the spot, plus a bonus for how much it is expected to remove. */
  function scoreColors() {
    const samples = sampleLineups(TUNING.samples);
    const score = Object.fromEntries(COLORS.map((c) => [c, 0]));
    let totalWeight = 0;
    for (const { row, weight } of samples) {
      totalWeight += weight;
      for (const c of COLORS) {
        let idx = -1;
        for (let i = length - 1; i >= 0; i--) {
          if (row[i] === c) {
            idx = i;
            break;
          }
        }
        if (idx === -1) continue;
        score[c] += weight * (idx === 0 ? 1 + TUNING.shrinkWeight : (TUNING.shrinkWeight * (length - idx)) / length);
      }
    }
    if (totalWeight > 0) for (const c of COLORS) score[c] /= totalWeight;
    return score;
  }

  return {
    level,

    /** Pick a color to name. */
    chooseColor() {
      let color;
      if (rng.next() < cfg.blunder) {
        color = rng.pick(COLORS);
      } else {
        const score = scoreColors();
        if (feedback === FEEDBACK.NONE) {
          // Nothing to learn between turns, so avoid naming the same color every single time.
          for (const c of COLORS) score[c] *= Math.pow(0.8, timesNamed[c]);
        }
        let best = [];
        let bestScore = -1;
        for (const c of COLORS) {
          if (score[c] > bestScore + 1e-9) {
            bestScore = score[c];
            best = [c];
          } else if (Math.abs(score[c] - bestScore) <= 1e-9) {
            best.push(c);
          }
        }
        color = rng.pick(best);
      }
      timesNamed[color] += 1;
      return color;
    },

    /** Tell the brain what happened after it named `color`. `removedCount` is ignored when feedback is hidden. */
    observe({ color, removedCount }) {
      if (feedback !== FEEDBACK.COUNT) return;
      if (removedCount === 0) {
        for (let i = 0; i < length; i++) forbid[i].add(color);
        return;
      }
      const k = length - removedCount; // slot of the removed color's lowest candy
      forced[k] = color;
      for (let i = k + 1; i < length; i++) forbid[i].add(color);
      length = k;
    },

    /** Exposed for tests and debugging. */
    _debug: { scoreColors, sampleLineups, get length() { return length; } },
  };
}

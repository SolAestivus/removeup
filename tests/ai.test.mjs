import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, POOL, FEEDBACK } from '../js/core/config.js';
import { createRng } from '../js/core/rng.js';
import { createBrain, TUNING } from '../js/core/ai.js';
import { matchup, simulateGame } from '../js/core/sim.js';

const own = ['red', 'red', 'blue', 'green', 'brown', 'yellow', 'orange', 'blue'];

test('sampled lineups respect the pool and all observations', () => {
  const brain = createBrain({ level: 'normal', rng: createRng(1), ownLineup: own, opponentCandies: 8 });
  brain.observe({ color: 'yellow', removedCount: 0 }); // no yellow anywhere
  brain.observe({ color: 'green', removedCount: 3 }); // lowest green sat at slot 5 (8 - 3)
  const samples = brain._debug.sampleLineups(400);
  assert.ok(samples.length > 300);
  for (const { row } of samples) {
    assert.equal(row.length, 8);
    assert.equal(row[5], 'green');
    assert.ok(!row.slice(0, 5).includes('yellow'));
    assert.ok(!row.slice(5).includes('yellow'));
    for (const c of COLORS) {
      const avail = POOL[c] - own.filter((x) => x === c).length;
      assert.ok(row.filter((x) => x === c).length <= avail);
    }
  }
});

test('the computer names the winning color once it is the only one left', () => {
  const brain = createBrain({ level: 'normal', rng: createRng(5), ownLineup: own, opponentCandies: 6 });
  brain.observe({ color: 'blue', removedCount: 0 });
  brain.observe({ color: 'orange', removedCount: 0 });
  brain.observe({ color: 'green', removedCount: 0 });
  brain.observe({ color: 'yellow', removedCount: 0 });
  brain.observe({ color: 'red', removedCount: 5 }); // slot 1 is red; one candy left standing (slot 0)
  assert.equal(brain._debug.length, 1);
  // Slot 0 can't be blue/orange/green/yellow (never seen) so it must be red or brown. Brown is the only unknown.
  for (let i = 0; i < 20; i++) {
    const b = createBrain({ level: 'normal', rng: createRng(100 + i), ownLineup: own, opponentCandies: 6, feedback: FEEDBACK.COUNT });
    ['blue', 'orange', 'green', 'yellow'].forEach((c) => b.observe({ color: c, removedCount: 0 }));
    b.observe({ color: 'red', removedCount: 5 });
    b.observe({ color: 'red', removedCount: 0 }); // red isn't above slot 1 either
    const scores = b._debug.scoreColors();
    const best = COLORS.reduce((a, c) => (scores[c] > scores[a] ? c : a));
    assert.equal(best, 'brown');
  }
});

test('with hidden feedback the computer ignores observations', () => {
  const brain = createBrain({ level: 'normal', rng: createRng(2), ownLineup: own, opponentCandies: 8, feedback: FEEDBACK.NONE });
  brain.observe({ color: 'red', removedCount: 4 });
  assert.equal(brain._debug.length, 8);
});

test('difficulty levels are ordered: normal > easy', () => {
  const saved = TUNING.samples;
  TUNING.samples = 250;
  try {
    const normalEasy = matchup('normal', 'easy', { games: 400, candies: 8, seed: 900 });
    assert.ok(normalEasy > 0.52, `normal vs easy ${normalEasy}`);
  } finally {
    TUNING.samples = saved;
  }
});

test('games always terminate, for every candy count, in both feedback modes', () => {
  const saved = TUNING.samples;
  TUNING.samples = 60;
  try {
    for (const feedback of [FEEDBACK.COUNT, FEEDBACK.NONE]) {
      for (let n = 6; n <= 10; n++) {
        const r = simulateGame({ levelA: 'normal', levelB: 'easy', candies: n, seed: n * 11, feedback });
        assert.ok(['A', 'B'].includes(r.winner));
        assert.ok(r.turns >= 1);
      }
    }
  } finally {
    TUNING.samples = saved;
  }
});

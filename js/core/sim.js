// Headless computer-vs-computer games. Used by the tests to check that the difficulty levels
// really are ordered, and handy from the console when tuning js/core/ai.js.

import { FEEDBACK } from './config.js';
import { createRng } from './rng.js';
import { dealHands, createGame, nameColor, resolveRemoval, endTurn } from './engine.js';
import { createBrain } from './ai.js';

/**
 * Play one game between two computer players with random rows.
 * @returns {{winner:'A'|'B', turns:number}}
 */
export function simulateGame({ levelA, levelB, candies = 8, seed = 1, aFirst = true, feedback = FEEDBACK.COUNT }) {
  const rng = createRng(seed);
  const [handA, handB] = dealHands(2, candies, rng);
  const players = [
    { id: 'A', name: 'A', kind: 'cpu' },
    { id: 'B', name: 'B', kind: 'cpu' },
  ];
  const state = createGame({
    players,
    lineups: { A: handA, B: handB },
    firstPlayerId: aFirst ? 'A' : 'B',
  });
  const brains = {
    A: createBrain({ level: levelA, rng: createRng(seed * 7 + 1), ownLineup: handA, opponentCandies: candies, feedback }),
    B: createBrain({ level: levelB, rng: createRng(seed * 13 + 5), ownLineup: handB, opponentCandies: candies, feedback }),
  };
  let guard = 0;
  while (!state.winnerId) {
    if (++guard > 500) throw new Error('Simulation did not terminate');
    const brain = brains[state.pickerId];
    const color = brain.chooseColor();
    nameColor(state, color);
    const result = resolveRemoval(state);
    brain.observe({ color, removedCount: result.removedCount });
    endTurn(state);
  }
  return { winner: state.winnerId, turns: state.log.length };
}

/** Win rate of level A against level B over `games` games (first move alternates). */
export function matchup(levelA, levelB, { games = 200, candies = 8, seed = 100, feedback } = {}) {
  let aWins = 0;
  for (let g = 0; g < games; g++) {
    const { winner } = simulateGame({ levelA, levelB, candies, seed: seed + g, aFirst: g % 2 === 0, feedback });
    if (winner === 'A') aWins++;
  }
  return aWins / games;
}

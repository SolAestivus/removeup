// A session is a run of games between the same players: who starts each game,
// the running tally, and (for Best-of Series) when the match is decided.

import { NEXT_GAME_RULES, SESSION_MODES, BEST_OF_OPTIONS, effectForGame } from './config.js';

export function winsNeeded(bestOf) {
  return Math.floor(bestOf / 2) + 1;
}

/**
 * Who names first in the next game.
 *  makeItTakeIt : the winner
 *  standard     : the loser (first player eliminated; with two players, simply the other one)
 *  alternating  : the player after whoever started the previous game
 */
export function nextFirstPlayer({ rule, playerIds, previousFirstId, winnerId }) {
  switch (rule) {
    case NEXT_GAME_RULES.MAKE_IT_TAKE_IT:
      return winnerId;
    case NEXT_GAME_RULES.STANDARD: {
      const losers = playerIds.filter((id) => id !== winnerId);
      return losers[0];
    }
    case NEXT_GAME_RULES.ALTERNATING:
      return playerIds[(playerIds.indexOf(previousFirstId) + 1) % playerIds.length];
    default:
      throw new Error(`Unknown next-game rule: ${rule}`);
  }
}

export function createSession({ mode, bestOf = 3, rule, playerIds, firstPlayerId }) {
  if (!Object.values(SESSION_MODES).includes(mode)) throw new Error('Unknown session mode');
  if (!Object.values(NEXT_GAME_RULES).includes(rule)) throw new Error('Unknown next-game rule');
  if (mode === SESSION_MODES.BEST_OF && !BEST_OF_OPTIONS.includes(bestOf)) {
    throw new RangeError('Best-of must be 3, 5 or 7');
  }
  if (!playerIds.includes(firstPlayerId)) throw new Error('Unknown first player');
  const wins = {};
  for (const id of playerIds) wins[id] = 0;
  return {
    mode,
    bestOf,
    rule,
    playerIds: playerIds.slice(),
    gameNumber: 1,
    firstPlayerId,
    wins,
    results: [], // { gameNumber, firstPlayerId, winnerId }
    matchWinnerId: null,
  };
}

export function sessionEffect(session) {
  return effectForGame(session.gameNumber);
}

/**
 * Record the game just finished. Returns { matchOver, matchWinnerId, nextFirstPlayerId }.
 * Call startNextGame() afterwards if the match is not over.
 */
export function finishGame(session, winnerId) {
  if (!session.playerIds.includes(winnerId)) throw new Error('Unknown winner');
  session.wins[winnerId] += 1;
  session.results.push({
    gameNumber: session.gameNumber,
    firstPlayerId: session.firstPlayerId,
    winnerId,
  });
  if (session.mode === SESSION_MODES.BEST_OF && session.wins[winnerId] >= winsNeeded(session.bestOf)) {
    session.matchWinnerId = winnerId;
  }
  const nextFirstPlayerId = nextFirstPlayer({
    rule: session.rule,
    playerIds: session.playerIds,
    previousFirstId: session.firstPlayerId,
    winnerId,
  });
  return {
    matchOver: session.matchWinnerId !== null,
    matchWinnerId: session.matchWinnerId,
    nextFirstPlayerId,
  };
}

export function startNextGame(session, nextFirstPlayerId) {
  if (session.matchWinnerId) throw new Error('Match is over');
  session.gameNumber += 1;
  session.firstPlayerId = nextFirstPlayerId;
}

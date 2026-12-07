// RemoveUp rules engine. Pure functions over plain data; no DOM, no timers.
//
// Vocabulary
//   lineup / slots : a player's hidden vertical row. Index 0 is the TOP, the last index is the BOTTOM.
//   length         : how many candies are still standing. Removal always takes a candy and everything
//                    below it, so the survivors are always the first `length` slots of the original row.
//   picker         : the player who names a color this turn.
//   target         : the opponent, who must remove their LOWEST candy of that color and all below it.
//   win            : the picker wins when the removal takes the target's TOP candy (length becomes 0).

import { COLORS, POOL, POOL_SIZE, SUPPORTED_PLAYER_COUNTS, MIN_CANDIES, MAX_CANDIES } from './config.js';

/** A full shuffled pool of 55 candies (array of color names). */
export function buildPool() {
  const pool = [];
  for (const color of COLORS) for (let i = 0; i < POOL[color]; i++) pool.push(color);
  return pool;
}

/**
 * Deal `perPlayer` random candies to each of `playerCount` players from the shared pool.
 * Returns an array of arrays (one per player, in the order dealt).
 */
export function dealHands(playerCount, perPlayer, rng) {
  if (perPlayer < MIN_CANDIES || perPlayer > MAX_CANDIES) {
    throw new RangeError(`Candies per player must be ${MIN_CANDIES}-${MAX_CANDIES}`);
  }
  if (playerCount * perPlayer > POOL_SIZE) throw new RangeError('Not enough candies in the pool');
  const pool = rng.shuffle(buildPool());
  const hands = [];
  for (let p = 0; p < playerCount; p++) hands.push(pool.slice(p * perPlayer, (p + 1) * perPlayer));
  return hands;
}

/**
 * @param {object} opts
 * @param {{id:string,name:string,kind:string}[]} opts.players
 * @param {Record<string,string[]>} opts.lineups  playerId -> colors, top to bottom
 * @param {string} opts.firstPlayerId             who names the first color
 */
export function createGame({ players, lineups, firstPlayerId }) {
  if (!SUPPORTED_PLAYER_COUNTS.includes(players.length)) {
    throw new RangeError(`Unsupported player count: ${players.length}`);
  }
  const ids = players.map((p) => p.id);
  if (!ids.includes(firstPlayerId)) throw new Error('Unknown first player');
  const state = {
    players: players.map((p) => {
      const slots = lineups[p.id];
      if (!slots || slots.length < MIN_CANDIES || slots.length > MAX_CANDIES) {
        throw new RangeError(`Bad lineup for ${p.id}`);
      }
      return { id: p.id, name: p.name, kind: p.kind, slots: slots.slice(), length: slots.length };
    }),
    order: ids,
    pickerId: firstPlayerId,
    targetId: nextPlayerId(ids, firstPlayerId),
    pending: null, // { color } while a named color awaits removal
    winnerId: null,
    turnNumber: 1,
    log: [],
  };
  return state;
}

export function nextPlayerId(order, id) {
  return order[(order.indexOf(id) + 1) % order.length];
}

export function getPlayer(state, id) {
  const p = state.players.find((x) => x.id === id);
  if (!p) throw new Error(`No such player: ${id}`);
  return p;
}

/** Index of the LOWEST standing candy of `color`, or -1 if the player has none. */
export function lowestIndex(player, color) {
  for (let i = player.length - 1; i >= 0; i--) if (player.slots[i] === color) return i;
  return -1;
}

/** The picker names a color. Nothing is removed until the target resolves it. */
export function nameColor(state, color) {
  if (state.winnerId) throw new Error('Game is over');
  if (state.pending) throw new Error('A color is already awaiting removal');
  if (!COLORS.includes(color)) throw new RangeError(`Unknown color: ${color}`);
  state.pending = { color };
  return { color, pickerId: state.pickerId, targetId: state.targetId };
}

/** What would be removed right now if the target resolved the pending color correctly. */
export function removalPreview(state) {
  if (!state.pending) throw new Error('No color named');
  const target = getPlayer(state, state.targetId);
  const index = lowestIndex(target, state.pending.color);
  return { index, count: index === -1 ? 0 : target.length - index };
}

/**
 * Check a human target's tap on slot `slotIndex`.
 * reasons: 'empty' (already removed slot; ignore), 'noSuchColor', 'wrongColor', 'notLowest'.
 */
export function validateTap(state, slotIndex) {
  if (!state.pending) throw new Error('No color named');
  const target = getPlayer(state, state.targetId);
  if (slotIndex < 0 || slotIndex >= target.length) return { ok: false, reason: 'empty' };
  const { color } = state.pending;
  const lowest = lowestIndex(target, color);
  if (lowest === -1) return { ok: false, reason: 'noSuchColor', tappedColor: target.slots[slotIndex] };
  if (target.slots[slotIndex] !== color) {
    return { ok: false, reason: 'wrongColor', tappedColor: target.slots[slotIndex] };
  }
  if (slotIndex !== lowest) return { ok: false, reason: 'notLowest', tappedColor: color };
  return { ok: true, index: slotIndex };
}

/** A human target pressed OK without removing anything. Only legal if they hold none of the color. */
export function validateOkWithoutRemoval(state) {
  const { index } = removalPreview(state);
  return index === -1 ? { ok: true } : { ok: false, reason: 'stillHave' };
}

/**
 * Apply the removal for the pending color (used directly for computer targets and after a
 * human's correct tap). Returns what happened. Sets winnerId if the target's top candy went.
 */
export function resolveRemoval(state) {
  const { color } = state.pending;
  const picker = getPlayer(state, state.pickerId);
  const target = getPlayer(state, state.targetId);
  const index = lowestIndex(target, color);
  const removedIndices = [];
  if (index !== -1) {
    for (let i = index; i < target.length; i++) removedIndices.push(i);
    target.length = index;
  }
  const won = target.length === 0;
  if (won) state.winnerId = picker.id;
  const result = {
    turnNumber: state.turnNumber,
    pickerId: picker.id,
    targetId: target.id,
    color,
    index,
    removedIndices,
    removedCount: removedIndices.length,
    won,
  };
  state.log.push(result);
  state.pending = null;
  return result;
}

/** Hand play to the next player. No-op once the game has a winner. */
export function endTurn(state) {
  if (state.winnerId) return;
  state.pickerId = state.targetId;
  state.targetId = nextPlayerId(state.order, state.pickerId);
  state.turnNumber += 1;
}

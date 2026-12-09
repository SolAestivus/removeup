import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, lowestIndex, getPlayer } from '../js/core/engine.js';
import { runGame, createPassController } from '../js/game/controllers.js';

test('pass and play: one handoff per turn, and only the holder\'s row is ever shown', async () => {
  const players = [{ id: 'p1', name: 'Player 1', kind: 'human' }, { id: 'p2', name: 'Player 2', kind: 'human' }];
  const row = ['red', 'blue', 'green', 'red', 'blue', 'green'];
  const state = createGame({ players, lineups: { p1: row, p2: row }, firstPlayerId: 'p1' });
  const calls = ['green', 'blue', 'red'];
  let n = 0;
  let holder = 'p1';
  let covered = false;
  let handoffs = 0;
  const view = new Proxy({
    handoff: async ({ toId }) => { assert.notEqual(toId, holder); holder = toId; covered = true; handoffs += 1; },
    setSeat: (id) => { assert.equal(id, holder); covered = false; },
    pickColor: async () => { assert.equal(covered, false); assert.equal(state.pickerId, holder); return calls[n++ % calls.length]; },
    removalAction: async () => {
      assert.equal(state.targetId, holder);
      const target = getPlayer(state, state.targetId);
      const index = lowestIndex(target, state.pending.color);
      return index === -1 ? { type: 'ok' } : { type: 'tap', index };
    },
    animateRemoval: async () => {},
  }, { get: (t, k) => t[k] ?? (() => {}) });
  // After a correct tap the controller waits for OK.
  const tapOnce = view.removalAction;
  let tapped = false;
  view.removalAction = async () => {
    if (tapped) { tapped = false; return { type: 'ok' }; }
    const act = await tapOnce();
    tapped = act.type === 'tap';
    return act;
  };
  const audio = { wrong() {} };
  const platform = { haptic() {} };
  const controllers = Object.fromEntries(players.map((p) => [p.id, createPassController({ playerId: p.id, view, audio, platform })]));
  const { winnerId, turns } = await runGame({ state, controllers, view });
  assert.ok(winnerId);
  assert.equal(handoffs, turns);
});

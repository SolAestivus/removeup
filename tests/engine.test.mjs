import test from 'node:test';
import assert from 'node:assert/strict';
import { POOL, POOL_SIZE, COLORS, MIN_CANDIES, MAX_CANDIES, NEXT_GAME_RULES, SESSION_MODES, effectForGame } from '../js/core/config.js';
import { createRng } from '../js/core/rng.js';
import {
  buildPool, dealHands, createGame, lowestIndex, nameColor, removalPreview,
  validateTap, validateOkWithoutRemoval, resolveRemoval, endTurn, getPlayer,
} from '../js/core/engine.js';
import { createSession, finishGame, startNextGame, nextFirstPlayer, winsNeeded } from '../js/core/session.js';

const players = [
  { id: 'p1', name: 'You', kind: 'human' },
  { id: 'p2', name: 'Computer', kind: 'cpu' },
];
const game = (p1, p2, first = 'p1') => createGame({ players, lineups: { p1, p2 }, firstPlayerId: first });

test('pool is exactly the specified 55 candies', () => {
  assert.equal(POOL_SIZE, 55);
  assert.deepEqual({ ...POOL }, { blue: 12, orange: 9, green: 9, yellow: 9, red: 9, brown: 7 });
  const pool = buildPool();
  assert.equal(pool.length, 55);
  for (const c of COLORS) assert.equal(pool.filter((x) => x === c).length, POOL[c]);
});

test('dealing never exceeds the pool and respects the 6-10 range', () => {
  const rng = createRng(42);
  for (let n = MIN_CANDIES; n <= MAX_CANDIES; n++) {
    for (let g = 0; g < 50; g++) {
      const [a, b] = dealHands(2, n, rng);
      assert.equal(a.length, n);
      assert.equal(b.length, n);
      for (const c of COLORS) {
        const used = [...a, ...b].filter((x) => x === c).length;
        assert.ok(used <= POOL[c], `${c} used ${used} > ${POOL[c]}`);
      }
    }
  }
  assert.throws(() => dealHands(2, 5, rng), RangeError);
  assert.throws(() => dealHands(2, 11, rng), RangeError);
});

test('same seed deals the same hands', () => {
  assert.deepEqual(dealHands(2, 8, createRng(7)), dealHands(2, 8, createRng(7)));
});

test('naming a color removes the LOWEST instance and everything below it', () => {
  const g = game(['red', 'blue', 'green', 'blue', 'orange', 'yellow'], ['brown', 'blue', 'red', 'blue', 'green', 'red']);
  nameColor(g, 'blue'); // p1 names; p2 holds blue at 1 and 3 -> lowest is index 3
  assert.deepEqual(removalPreview(g), { index: 3, count: 3 });
  const r = resolveRemoval(g);
  assert.deepEqual(r.removedIndices, [3, 4, 5]);
  assert.equal(getPlayer(g, 'p2').length, 3);
  assert.equal(r.won, false);
  assert.equal(g.winnerId, null);
});

test('naming a color the target lacks removes nothing', () => {
  const g = game(['red', 'blue', 'green', 'blue', 'orange', 'yellow'], ['brown', 'blue', 'red', 'blue', 'green', 'red']);
  nameColor(g, 'yellow');
  assert.deepEqual(removalPreview(g), { index: -1, count: 0 });
  assert.deepEqual(validateOkWithoutRemoval(g), { ok: true });
  const r = resolveRemoval(g);
  assert.equal(r.removedCount, 0);
  assert.equal(getPlayer(g, 'p2').length, 6);
});

test('removing the top candy wins the game for the player who named the color', () => {
  const g = game(['red', 'blue', 'green', 'blue', 'orange', 'yellow'], ['brown', 'blue', 'red', 'blue', 'green', 'red']);
  nameColor(g, 'brown'); // p2's only brown is the top candy
  const r = resolveRemoval(g);
  assert.equal(r.won, true);
  assert.equal(g.winnerId, 'p1');
  assert.equal(getPlayer(g, 'p2').length, 0);
});

test('a top color that appears lower down is protected until the lower ones are gone', () => {
  const g = game(['red', 'blue', 'green', 'blue', 'orange', 'yellow'], ['red', 'blue', 'orange', 'red', 'green', 'blue']);
  nameColor(g, 'red');
  let r = resolveRemoval(g); // lowest red is index 3 -> removes 3..5, top survives
  assert.equal(r.won, false);
  assert.equal(getPlayer(g, 'p2').length, 3);
  endTurn(g);
  endTurn(g);
  nameColor(g, 'red'); // now the top red is the only red left
  r = resolveRemoval(g);
  assert.equal(r.won, true);
});

test('survivors are always the top of the original row', () => {
  const rng = createRng(3);
  for (let t = 0; t < 200; t++) {
    const [a, b] = dealHands(2, 9, rng);
    const g = game(a, b);
    while (!g.winnerId) {
      nameColor(g, rng.pick(COLORS));
      resolveRemoval(g);
      const tgt = getPlayer(g, g.targetId);
      assert.deepEqual(tgt.slots.slice(0, tgt.length), (g.targetId === 'p1' ? a : b).slice(0, tgt.length));
      endTurn(g);
    }
  }
});

test('tap validation: wrong color, not lowest, none held, already removed', () => {
  const g = game(['red', 'blue', 'green', 'blue', 'orange', 'yellow'], ['brown', 'blue', 'red', 'blue', 'green', 'red']);
  nameColor(g, 'blue');
  g.pickerId = 'p2'; g.targetId = 'p1'; // p1 (human) must now remove: lowest blue of p1 is index 3
  assert.deepEqual(validateTap(g, 0), { ok: false, reason: 'wrongColor', tappedColor: 'red' });
  assert.deepEqual(validateTap(g, 1), { ok: false, reason: 'notLowest', tappedColor: 'blue' });
  assert.deepEqual(validateTap(g, 3), { ok: true, index: 3 });
  assert.equal(validateOkWithoutRemoval(g).ok, false);
  assert.equal(validateTap(g, 9).reason, 'empty');
  resolveRemoval(g);
  assert.equal(validateTap({ ...g, pending: { color: 'blue' } }, 4).reason, 'empty');

  const h = game(['red', 'green', 'green', 'orange', 'orange', 'yellow'], ['brown', 'blue', 'red', 'blue', 'green', 'red']);
  nameColor(h, 'blue');
  h.pickerId = 'p2'; h.targetId = 'p1';
  assert.equal(validateTap(h, 0).reason, 'noSuchColor');
});

test('endTurn alternates the picker and the target', () => {
  const g = game(['red','blue','green','blue','orange','yellow'], ['brown','blue','red','blue','green','red'], 'p2');
  assert.equal(g.pickerId, 'p2');
  assert.equal(g.targetId, 'p1');
  nameColor(g, 'green'); resolveRemoval(g); endTurn(g);
  assert.equal(g.pickerId, 'p1');
  assert.equal(g.targetId, 'p2');
});

test('invalid inputs are rejected', () => {
  assert.throws(() => game(['red'], ['blue']), RangeError);
  const g = game(['red','blue','green','blue','orange','yellow'], ['brown','blue','red','blue','green','red']);
  assert.throws(() => nameColor(g, 'purple'), RangeError);
  nameColor(g, 'red');
  assert.throws(() => nameColor(g, 'blue'), /already/);
});

test('next-first-player rules', () => {
  const ids = ['p1', 'p2'];
  assert.equal(nextFirstPlayer({ rule: NEXT_GAME_RULES.MAKE_IT_TAKE_IT, playerIds: ids, previousFirstId: 'p1', winnerId: 'p2' }), 'p2');
  assert.equal(nextFirstPlayer({ rule: NEXT_GAME_RULES.MAKE_IT_TAKE_IT, playerIds: ids, previousFirstId: 'p1', winnerId: 'p1' }), 'p1');
  assert.equal(nextFirstPlayer({ rule: NEXT_GAME_RULES.STANDARD, playerIds: ids, previousFirstId: 'p1', winnerId: 'p2' }), 'p1');
  assert.equal(nextFirstPlayer({ rule: NEXT_GAME_RULES.STANDARD, playerIds: ids, previousFirstId: 'p1', winnerId: 'p1' }), 'p2');
  assert.equal(nextFirstPlayer({ rule: NEXT_GAME_RULES.ALTERNATING, playerIds: ids, previousFirstId: 'p1', winnerId: 'p1' }), 'p2');
  assert.equal(nextFirstPlayer({ rule: NEXT_GAME_RULES.ALTERNATING, playerIds: ids, previousFirstId: 'p2', winnerId: 'p2' }), 'p1');
});

test('Play Forever keeps going; Best-of ends when someone reaches a majority', () => {
  const forever = createSession({ mode: SESSION_MODES.FOREVER, rule: NEXT_GAME_RULES.STANDARD, playerIds: ['p1', 'p2'], firstPlayerId: 'p1' });
  for (let i = 0; i < 12; i++) {
    const r = finishGame(forever, 'p1');
    assert.equal(r.matchOver, false);
    startNextGame(forever, r.nextFirstPlayerId);
  }
  assert.equal(forever.wins.p1, 12);

  assert.equal(winsNeeded(3), 2);
  assert.equal(winsNeeded(5), 3);
  assert.equal(winsNeeded(7), 4);
  const bo5 = createSession({ mode: SESSION_MODES.BEST_OF, bestOf: 5, rule: NEXT_GAME_RULES.ALTERNATING, playerIds: ['p1', 'p2'], firstPlayerId: 'p2' });
  const order = ['p1', 'p2', 'p2', 'p1', 'p1'];
  const firsts = [];
  let last;
  for (const w of order) {
    firsts.push(bo5.firstPlayerId);
    last = finishGame(bo5, w);
    if (!last.matchOver) startNextGame(bo5, last.nextFirstPlayerId);
  }
  assert.equal(last.matchOver, true);
  assert.equal(last.matchWinnerId, 'p1');
  assert.deepEqual(firsts, ['p2', 'p1', 'p2', 'p1', 'p2']); // alternates every game
  assert.throws(() => startNextGame(bo5, 'p1'), /over/);
});

test('removal effect alternates by game number', () => {
  assert.deepEqual([1, 2, 3, 4].map(effectForGame), ['dissolve', 'disappear', 'dissolve', 'disappear']);
});

import { defaultStats, normalizeStats, recordGame, recordMatch } from '../js/game/stats.js';

test('stats: wins, losses, streaks, matches and tolerant loading', () => {
  const s = defaultStats();
  recordGame(s, { difficulty: 'normal', won: true });
  recordGame(s, { difficulty: 'normal', won: true });
  recordGame(s, { difficulty: 'easy', won: false });
  recordGame(s, { difficulty: 'normal', won: true });
  assert.deepEqual(s.byDifficulty.normal, { played: 3, won: 3 });
  assert.deepEqual(s.byDifficulty.easy, { played: 1, won: 0 });
  assert.deepEqual(s.streak, { current: 1, best: 2 });
  recordMatch(s, { won: true });
  recordMatch(s, { won: false });
  assert.deepEqual(s.matches, { played: 2, won: 1 });
  assert.deepEqual(normalizeStats(null), defaultStats());
  assert.deepEqual(normalizeStats({ byDifficulty: { normal: { played: 'x' } } }), defaultStats());
  // A saved Hard record from an older version is dropped.
  const old = normalizeStats({ byDifficulty: { hard: { played: 5, won: 4 }, easy: { played: 2, won: 1 } } });
  assert.equal(old.byDifficulty.hard, undefined);
  assert.deepEqual(old.byDifficulty.easy, { played: 2, won: 1 });
});

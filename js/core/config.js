// RemoveUp — shared constants. No DOM access anywhere in js/core/.

export const APP = {
  name: 'RemoveUp',
  maker: 'Sol Aestivus Apps',
  version: '1.1.0',
  email: 'solaestivus@aol.com',
};

/** Candy colors in palette order. */
export const COLORS = ['blue', 'orange', 'green', 'yellow', 'red', 'brown'];

export const COLOR_LABELS = {
  blue: 'Blue',
  orange: 'Orange',
  green: 'Green',
  yellow: 'Yellow',
  red: 'Red',
  brown: 'Brown',
};

/** The shared pool every game is dealt from (55 candies). */
export const POOL = Object.freeze({
  blue: 12,
  orange: 9,
  green: 9,
  yellow: 9,
  red: 9,
  brown: 7,
});

export const POOL_SIZE = Object.values(POOL).reduce((a, b) => a + b, 0); // 55

export const MIN_CANDIES = 6;
export const MAX_CANDIES = 10;
export const DEFAULT_CANDIES = 8;

/**
 * v1 ships 2-player games. The data model (players[], controllers, target/picker)
 * already handles more; raise this list when the multi-player rules are decided.
 */
export const SUPPORTED_PLAYER_COUNTS = [2];
export const MAX_PLAYERS_FUTURE = 4;

export const PLAYER_KINDS = { HUMAN: 'human', CPU: 'cpu', REMOTE: 'remote' };

export const NEXT_GAME_RULES = {
  MAKE_IT_TAKE_IT: 'makeItTakeIt', // winner plays first next game
  STANDARD: 'standard', // loser plays first next game
  ALTERNATING: 'alternating', // first player alternates every game
};

export const SESSION_MODES = { FOREVER: 'forever', BEST_OF: 'bestOf' };
export const BEST_OF_OPTIONS = [3, 5, 7];

/**
 * What the player who NAMED a color learns afterwards.
 *  'count' — they are told how many candies the opponent removed (0 = none).
 *  'none'  — they learn nothing; the game is pure guesswork until it ends.
 */
export const FEEDBACK = { COUNT: 'count', NONE: 'none' };

/**
 * The computer always runs the same inference engine. Levels differ only in how
 * often it throws that away and just names a random color.
 */
export const DIFFICULTY = {
  easy: { id: 'easy', label: 'Easy', blunder: 0.85, blurb: 'Mostly guesses blindly.' },
  normal: { id: 'normal', label: 'Normal', blunder: 0.25, blurb: 'Plays it smart most of the time.' },
};
export const DIFFICULTY_ORDER = ['easy', 'normal'];

/** Pacing (ms) for the computer so turns feel human. Kept identical whatever the outcome. */
export const PACING = { cpuThink: 1100, cpuNamedPause: 900, cpuRemove: 1300, resultPause: 1500, revealPause: 1100 };

/** Removal animation alternates by game number: odd = dissolve, even = disappear. */
export function effectForGame(gameNumber) {
  return gameNumber % 2 === 1 ? 'dissolve' : 'disappear';
}

/** 1912 preparatory-school textbooks. One is chosen at random per game. */
export const BOOKS = [
  { id: 'history', title: 'A School History', sub: 'of the United States', cloth: '#6e1f24', spine: '#4d1418' },
  { id: 'physics', title: 'Elements of Physics', sub: 'for Secondary Schools', cloth: '#1d2f52', spine: '#122039' },
  { id: 'mathematics', title: 'School Mathematics', sub: 'Arithmetic & Geometry', cloth: '#1f4a35', spine: '#12301f' },
  { id: 'algebra', title: 'First Course in Algebra', sub: 'with Exercises', cloth: '#7a5424', spine: '#553a17' },
  { id: 'calculus', title: 'Elements of the Calculus', sub: 'Differential & Integral', cloth: '#2d3036', spine: '#1a1c20' },
  { id: 'biology', title: 'A Text-Book of Biology', sub: 'Plants & Animals', cloth: '#4d5a2a', spine: '#333d1a' },
  { id: 'chemistry', title: 'Principles of Chemistry', sub: 'Laboratory Edition', cloth: '#1f4a4f', spine: '#12302f' },
  { id: 'literature', title: 'English Literature', sub: 'Selected Readings', cloth: '#5a2f1c', spine: '#3d1f12' },
];

export const STORAGE_KEYS = {
  settings: 'removeup.settings.v1',
  stats: 'removeup.stats.v1',
  setup: 'removeup.setup.v1',
};

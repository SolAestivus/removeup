// Menu, setup, how-to-play, settings and About screens. Each function returns a DOM element;
// app.js decides when to show it.

import { h } from './dom.js';
import { candyEl } from './candy.js';
import {
  APP,
  COLORS,
  MIN_CANDIES,
  MAX_CANDIES,
  DIFFICULTY,
  DIFFICULTY_ORDER,
  NEXT_GAME_RULES,
  SESSION_MODES,
  BEST_OF_OPTIONS,
  FEEDBACK,
  POOL,
  POOL_SIZE,
} from '../core/config.js';

const backBar = (title, onBack) =>
  h(
    'header',
    { class: 'topbar plain' },
    h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: onBack, html: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>' }),
    h('h1', { class: 'bar-title' }, title),
    h('span', { class: 'bar-spacer' }),
  );

/** Radio-style segmented control. Returns { el, set(value) }. */
function segmented({ name, options, value, onChange }) {
  const wrap = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': name });
  const buttons = new Map();
  const set = (v) => {
    for (const [val, b] of buttons) {
      b.classList.toggle('on', val === v);
      b.setAttribute('aria-checked', String(val === v));
    }
  };
  for (const o of options) {
    const b = h('button', { class: 'seg', type: 'button', role: 'radio', 'aria-checked': 'false' }, o.label);
    b.addEventListener('click', () => {
      set(o.value);
      onChange(o.value);
    });
    buttons.set(o.value, b);
    wrap.append(b);
  }
  set(value);
  return { el: wrap, set };
}

function toggleRow({ label, hint, value, onChange }) {
  const input = h('input', { type: 'checkbox', class: 'switch-input' });
  input.checked = !!value;
  input.addEventListener('change', () => onChange(input.checked));
  return h('label', { class: 'row' }, h('span', { class: 'row-text' }, h('span', { class: 'row-label' }, label), hint ? h('span', { class: 'row-hint' }, hint) : null), h('span', { class: 'switch' }, input, h('span', { class: 'switch-track' })));
}

// ---------------------------------------------------------------- menu
export function menuScreen({ onPlay, onTwoPlayer, onHow, onSettings, onAbout }) {
  const stack = h('div', { class: 'logo-stack', 'aria-hidden': 'true' });
  ['blue', 'orange', 'green', 'yellow', 'red', 'brown'].forEach((c, i) => {
    const el = candyEl(c, { size: 54 });
    el.style.setProperty('--i', String(i));
    stack.append(el);
  });
  return h(
    'div',
    { class: 'screen menu' },
    h(
      'div',
      { class: 'menu-inner' },
      stack,
      h('h1', { class: 'logo' }, 'RemoveUp'),
      h('p', { class: 'tagline' }, h('span', {}, 'Order Your Colors.'), ' ', h('span', {}, 'Take Their Top Candy.')),
      h('div', { class: 'menu-buttons' },
        h('button', { class: 'btn primary big', onclick: onPlay }, 'Play the Computer'),
        h('button', { class: 'btn primary big', onclick: onTwoPlayer }, 'Two Players'),
        h('button', { class: 'btn', onclick: onHow }, 'How to Play'),
        h('button', { class: 'btn', onclick: onSettings }, 'Settings'),
        h('button', { class: 'btn', onclick: onAbout }, 'About'),
      ),
      h('p', { class: 'byline' }, `by ${APP.maker}`),
    ),
  );
}

// ---------------------------------------------------------------- setup
export function setupScreen({ initial, twoPlayer = false, onStart, onBack }) {
  const s = { ...initial };

  const countVal = h('output', { class: 'count-val', 'aria-live': 'polite' }, String(s.candies));
  const minus = h('button', { class: 'step', type: 'button', 'aria-label': 'Fewer candies' }, '−');
  const plus = h('button', { class: 'step', type: 'button', 'aria-label': 'More candies' }, '+');
  const syncCount = () => {
    countVal.textContent = String(s.candies);
    minus.disabled = s.candies <= MIN_CANDIES;
    plus.disabled = s.candies >= MAX_CANDIES;
  };
  minus.addEventListener('click', () => {
    s.candies = Math.max(MIN_CANDIES, s.candies - 1);
    syncCount();
  });
  plus.addEventListener('click', () => {
    s.candies = Math.min(MAX_CANDIES, s.candies + 1);
    syncCount();
  });
  syncCount();

  const diffBlurb = h('p', { class: 'hint' }, DIFFICULTY[s.difficulty].blurb);
  const diff = segmented({
    name: 'Opponent difficulty',
    options: DIFFICULTY_ORDER.map((id) => ({ value: id, label: DIFFICULTY[id].label.toUpperCase() })),
    value: s.difficulty,
    onChange: (v) => {
      s.difficulty = v;
      diffBlurb.textContent = DIFFICULTY[v].blurb;
    },
  });

  const first = segmented({
    name: 'Who goes first',
    options: [
      { value: 'p1', label: twoPlayer ? 'Player 1' : 'You (Player 1)' },
      { value: 'p2', label: twoPlayer ? 'Player 2' : 'Computer (Player 2)' },
    ],
    value: s.firstPlayerId,
    onChange: (v) => (s.firstPlayerId = v),
  });

  const ruleHints = {
    [NEXT_GAME_RULES.MAKE_IT_TAKE_IT]: 'The winner names first in the next game.',
    [NEXT_GAME_RULES.STANDARD]: 'The loser names first in the next game.',
    [NEXT_GAME_RULES.ALTERNATING]: 'The first turn trades sides every game.',
  };
  const ruleHint = h('p', { class: 'hint' }, ruleHints[s.rule]);
  const rule = segmented({
    name: 'After a game',
    options: [
      { value: NEXT_GAME_RULES.MAKE_IT_TAKE_IT, label: 'Make-it-take-it' },
      { value: NEXT_GAME_RULES.STANDARD, label: 'Standard' },
      { value: NEXT_GAME_RULES.ALTERNATING, label: 'Alternating' },
    ],
    value: s.rule,
    onChange: (v) => {
      s.rule = v;
      ruleHint.textContent = ruleHints[v];
    },
  });

  const bestOfRow = h('div', { class: 'sub-field' }, h('div', { class: 'field-label small' }, 'Best of'));
  const bestOf = segmented({
    name: 'Best of how many games',
    options: BEST_OF_OPTIONS.map((n) => ({ value: n, label: String(n) })),
    value: s.bestOf,
    onChange: (v) => (s.bestOf = v),
  });
  bestOfRow.append(bestOf.el);
  const syncMode = () => (bestOfRow.hidden = s.mode !== SESSION_MODES.BEST_OF);
  const mode = segmented({
    name: 'Session type',
    options: [
      { value: SESSION_MODES.FOREVER, label: 'Play Forever' },
      { value: SESSION_MODES.BEST_OF, label: 'Best-of Series' },
    ],
    value: s.mode,
    onChange: (v) => {
      s.mode = v;
      syncMode();
    },
  });
  syncMode();

  const feedback = segmented({
    name: "Opponent's removals",
    options: [
      { value: FEEDBACK.COUNT, label: 'Tell me how many' },
      { value: FEEDBACK.NONE, label: 'Keep it secret' },
    ],
    value: s.feedback,
    onChange: (v) => (s.feedback = v),
  });

  const field = (label, ...body) => h('section', { class: 'field' }, h('div', { class: 'field-label' }, label), ...body);

  return h(
    'div',
    { class: 'screen setup' },
    backBar(twoPlayer ? 'Two Players' : 'New Game', onBack),
    h(
      'div',
      { class: 'scroll' },
      h('div', { class: 'form' },
        field('Candies each', h('div', { class: 'stepper' }, minus, countVal, plus), h('p', { class: 'hint' }, `Between ${MIN_CANDIES} and ${MAX_CANDIES}. Everyone is dealt from the same ${POOL_SIZE}-candy pool.`)),
        twoPlayer
          ? field('Pass and play', h('p', { class: 'hint' }, 'Share this device. A cover screen hides the candies each time you hand it over.'))
          : field('Opponent', diff.el, diffBlurb),
        field('Who goes first?', first.el),
        field('After a game', rule.el, ruleHint),
        field('Session', mode.el, bestOfRow),
        h('details', { class: 'advanced' },
          h('summary', {}, 'Advanced rules'),
          field("When you name a color, you're told…", feedback.el, h('p', { class: 'hint' }, `"Keep it secret" (the default) means you learn nothing until the game ends. "Tell me how many" lets you hear how many candies the other player took${twoPlayer ? ', shown when it is your turn to name again.' : ', a clue the computer gets too.'}`)),
        ),
      ),
    ),
    h('div', { class: 'bottom-bar' }, h('button', { class: 'btn primary wide big', onclick: () => onStart({ ...s }) }, 'Deal the candies')),
  );
}

// ---------------------------------------------------------------- how to play
export function howToScreen({ onBack }) {
  const swatches = h('div', { class: 'howto-candies', 'aria-hidden': 'true' }, COLORS.map((c) => candyEl(c, { size: 36 })));
  return h(
    'div',
    { class: 'screen howto' },
    backBar('How to Play', onBack),
    h(
      'div',
      { class: 'scroll' },
      h('div', { class: 'prose' },
        swatches,
        h('ol', {},
          h('li', {}, h('strong', {}, 'The deal. '), `Each player gets the same number of candies (your choice, ${MIN_CANDIES}–${MAX_CANDIES}) drawn from one pool of ${POOL_SIZE}: ${COLORS.map((c) => `${POOL[c]} ${c}`).join(', ')}.`),
          h('li', {}, h('strong', {}, 'Line up. '), "Put your candies in a vertical row in any order. A textbook hides your opponent's row from you, and yours from them."),
          h('li', {}, h('strong', {}, 'Name a color. '), 'On your turn, name any color. Your opponent must find their lowest candy of that color and remove it and every candy below it.'),
          h('li', {}, h('strong', {}, 'None of that color? '), 'Then they just press OK. Nothing is removed and the turn passes.'),
          h('li', {}, h('strong', {}, 'Removing your own. '), 'When your opponent names a color, tap your lowest candy of that color. Tap the wrong one and a red X will tell you. Then press OK.'),
          h('li', {}, h('strong', {}, 'Win. '), "Name the color of your opponent's top candy when it is their only one of that color, and their whole row goes. You win!"),
          h('li', {}, h('strong', {}, 'Two players, one device. '), 'Each of you arranges in secret. After naming a color, hand the device over. The other player uncovers, removes, then names a color and hands it back.'),
        ),
        h('p', { class: 'tip' }, h('strong', {}, 'Tip: '), 'a top candy whose color appears again lower down is safe until those lower ones are gone. Think about which colors you put on top.'),
      ),
    ),
  );
}

// ---------------------------------------------------------------- settings
export function settingsScreen({ settings, stats, onChange, onResetStats, onBack }) {
  const rows = DIFFICULTY_ORDER.map((id) => {
    const r = stats.byDifficulty[id];
    const pct = r.played ? Math.round((r.won / r.played) * 100) : 0;
    return h('tr', {}, h('th', { scope: 'row' }, DIFFICULTY[id].label), h('td', {}, String(r.played)), h('td', {}, String(r.won)), h('td', {}, r.played ? `${pct}%` : '—'));
  });
  return h(
    'div',
    { class: 'screen settings' },
    backBar('Settings', onBack),
    h(
      'div',
      { class: 'scroll' },
      h('div', { class: 'form' },
        h('div', { class: 'rows' },
          toggleRow({ label: 'Sound effects', value: settings.sound, onChange: (v) => onChange({ sound: v }) }),
          toggleRow({ label: 'Color names beside candies', hint: 'Writes each color\'s name next to its candy, so you never have to rely on color alone. On by default.', value: settings.labels, onChange: (v) => onChange({ labels: v }) }),
          toggleRow({ label: 'Shape marks on candies', hint: 'Adds a small symbol (triangle, square, plus, star, diamond, hexagon) to each candy as a second clue.', value: settings.marks, onChange: (v) => onChange({ marks: v }) }),
        ),
        h('section', { class: 'field' },
          h('div', { class: 'field-label' }, 'Your record against the computer'),
          h('table', { class: 'stats' },
            h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Games'), h('th', {}, 'Wins'), h('th', {}, 'Win %'))),
            h('tbody', {}, rows),
          ),
          h('p', { class: 'hint' }, `Win streak: ${stats.streak.current} · Best streak: ${stats.streak.best} · Series won: ${stats.matches.won} of ${stats.matches.played}`),
          h('button', { class: 'btn ghost danger-text', onclick: onResetStats }, 'Reset record'),
        ),
      ),
    ),
  );
}

// ---------------------------------------------------------------- about
export function aboutScreen({ onBack }) {
  return h(
    'div',
    { class: 'screen about' },
    backBar('About', onBack),
    h(
      'div',
      { class: 'scroll' },
      h('div', { class: 'about-card' },
        h('h2', { class: 'about-title' }, APP.name),
        h('p', { class: 'about-by' }, `by ${APP.maker}`),
        h('p', { class: 'about-line' }, h('span', { class: 'about-label' }, 'Feedback? Let us know at:'), h('a', { href: `mailto:${APP.email}` }, APP.email)),
        h('p', { class: 'fine' }, `Version ${APP.version}. The 道 stamp is drawn from Noto Serif CJK (SIL Open Font License).`),
      ),
    ),
  );
}

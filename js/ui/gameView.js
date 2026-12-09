// The game table: your row of candies, the textbook hiding the opponent's row, and the control panel.
// This module only draws and reports what the player does. All rules live in js/core/engine.js.

import { h, clear, waitFor, sleep, prefersReducedMotion } from './dom.js';
import { candyEl, wrongXEl, COLOR_HEX } from './candy.js';
import { textbookEl } from './textbook.js';
import { COLORS, COLOR_LABELS, DIFFICULTY, SESSION_MODES, FEEDBACK, NEXT_GAME_RULES, STORAGE_KEYS } from '../core/config.js';
import { winsNeeded } from '../core/session.js';

const HEAD = 64; // height of the book title / "your candies" header, px
const PAD = 10; // padding above the first and below the last slot, px
const MIN_CELL = 30;
const MAX_CELL = 62;

const icon = {
  menu: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
};

const colorChip = (c) => h('span', { class: 'chip', style: { background: COLOR_HEX[c] }, 'aria-hidden': 'true' });
const colorWord = (c) => h('strong', { class: 'colorword' }, colorChip(c), COLOR_LABELS[c]);

export function createGameView({ services, onMenu }) {
  const { audio } = services;

  // ---------- static skeleton ----------
  const soundBtn = h('button', { class: 'icon-btn', 'aria-label': 'Sound', html: icon.soundOn });
  const menuBtn = h('button', { class: 'icon-btn', 'aria-label': 'Menu', html: icon.menu });
  const gameLine = h('div', { class: 'sb-game' });
  const tallyLine = h('div', { class: 'sb-tally' });
  const tableEl = h('main', { class: 'table' });
  const statusEl = h('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const controlsEl = h('div', { class: 'controls' });
  const panelEl = h('footer', { class: 'panel' }, statusEl, controlsEl);
  const coverEl = h('div', { class: 'cover', hidden: true });
  const el = h(
    'div',
    { class: 'screen game', hidden: true },
    h('header', { class: 'topbar' }, menuBtn, h('div', { class: 'scoreboard' }, gameLine, tallyLine), soundBtn),
    tableEl,
    panelEl,
    coverEl,
  );

  const syncSoundIcon = () => {
    soundBtn.innerHTML = audio.enabled ? icon.soundOn : icon.soundOff;
    soundBtn.setAttribute('aria-pressed', String(!audio.enabled));
  };
  soundBtn.addEventListener('click', () => {
    audio.setEnabled(!audio.enabled);
    syncSoundIcon();
    services.storage.get(STORAGE_KEYS.settings, {}).then((s) => services.storage.set(STORAGE_KEYS.settings, { ...s, sound: audio.enabled }));
    audio.tap();
  });
  menuBtn.addEventListener('click', () => onMenu?.());

  // ---------- per-game state ----------
  let cfg = null; // mount() options
  let cell = 40;
  let candy = 34;
  let items = []; // [{ id, color, el }] in slot order; el becomes null once removed
  let slotsEl = null;
  let floorEl = null;
  let labelOpp = null;
  let labelMe = null;
  let phase = 'idle';
  let selectedIdx = null; // tap-to-swap selection while arranging
  let selectedColor = null;
  let lastNamed = null;
  let wrongTimer = null;
  let teardownDrag = null;
  let resizeObs = null;

  const n = () => cfg.candies;
  const slotTop = (i) => PAD + i * cell + (cell - candy) / 2;

  function setStatus(content, tone = 'info') {
    clear(statusEl);
    statusEl.dataset.tone = tone;
    for (const part of [content].flat()) {
      if (part === null || part === undefined) continue;
      statusEl.append(part.nodeType ? part : document.createTextNode(String(part)));
    }
  }
  const setControls = (...nodes) => {
    clear(controlsEl);
    controlsEl.append(...nodes.flat().filter(Boolean));
  };
  const dots = () => h('span', { class: 'dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));

  // ---------- geometry ----------
  function fit() {
    if (!cfg) return;
    const avail = tableEl.clientHeight - 26 /* label */ - HEAD - 2 * PAD - 16;
    cell = Math.max(MIN_CELL, Math.min(MAX_CELL, Math.floor(avail / n())));
    candy = Math.round(cell * 0.86);
    el.style.setProperty('--cell', `${cell}px`);
    el.style.setProperty('--candy', `${candy}px`);
    el.style.setProperty('--head', `${HEAD}px`);
    el.style.setProperty('--pad', `${PAD}px`);
    el.style.setProperty('--n', String(n()));
    // Resizing must not animate candies sliding to their new spots (only reordering should).
    el.classList.add('fitting');
    layout();
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('fitting')));
  }

  function layout(skipEl = null) {
    items.forEach((it, i) => {
      if (it.el && it.el !== skipEl) it.el.style.top = `${slotTop(i)}px`;
    });
  }

  // ---------- building the table ----------
  function buildTable(book) {
    clear(tableEl);
    const stageH = `calc(var(--head) + var(--n) * var(--cell) + 2 * var(--pad))`;

    labelOpp = h('div', { class: 'col-label' }, h('span', { class: 'who' }, cfg.opponent.name), h('span', { class: 'badge' }));
    labelMe = h('div', { class: 'col-label' }, h('span', { class: 'who' }, cfg.you.name), h('span', { class: 'badge' }));

    const bookEl = textbookEl(book, n());
    const reveal = h('div', { class: 'reveal', 'aria-hidden': 'true' });
    const oppStage = h('div', { class: 'stage', style: { height: stageH } }, reveal, bookEl);

    slotsEl = h('div', { class: 'slots' });
    for (let i = 0; i < n(); i++) slotsEl.append(h('div', { class: 'slot' }));
    const meHead = h('div', { class: 'me-head' }, h('div', { class: 'me-title' }, 'Your candies'), h('div', { class: 'me-sub' }, '▲ top · bottom ▼'));
    const meStage = h('div', { class: 'stage', style: { height: stageH } }, meHead, slotsEl);

    floorEl = h(
      'div',
      { class: 'floor' },
      h('section', { class: 'col col-opp' }, labelOpp, oppStage),
      h('section', { class: 'col col-me' }, labelMe, meStage),
    );
    tableEl.append(floorEl);
  }

  function renderItems() {
    for (const it of items) it.el?.remove();
    items.forEach((it) => {
      if (it.gone) return;
      it.el = candyEl(it.color, { marks: cfg.marks, label: cfg.labels });
      slotsEl.append(it.el);
    });
    layout();
  }

  // ---------- public API ----------
  const view = {
    el,
    get phase() {
      return phase;
    },

    /** Set up a fresh game. `hand` is your dealt colors (unordered). */
    mount(options) {
      view.teardown();
      cfg = { ...options, players: { [options.you.id]: options.you.name, [options.opponent.id]: options.opponent.name } };
      phase = 'idle';
      selectedIdx = null;
      selectedColor = null;
      lastNamed = null;
      el.hidden = false;
      el.dataset.effect = cfg.effect;
      syncSoundIcon();
      buildTable(cfg.book);
      items = cfg.hand.map((color, i) => ({ id: i, color, el: null }));
      renderItems();
      fit();
      view.updateScoreboard(cfg.session);
      resizeObs = new ResizeObserver(() => fit());
      resizeObs.observe(tableEl);
      setControls();
      setStatus('Dealing candies…');
    },

    teardown() {
      teardownDrag?.();
      teardownDrag = null;
      resizeObs?.disconnect();
      resizeObs = null;
      clearTimeout(wrongTimer);
      view.uncover();
    },

    hide() {
      view.teardown();
      el.hidden = true;
    },

    // ----- pass and play -----
    uncover() {
      el.classList.remove('covered');
      coverEl.hidden = true;
      clear(coverEl);
    },

    /**
     * Hide everything and wait for `toId` to say they have the device. The previous player's candies
     * are taken off the page, not just painted over. `color` is the color just named, if any.
     */
    handoff({ toId, color = null, signal }) {
      phase = 'handoff';
      for (const it of items) it.el?.remove();
      items = [];
      setStatus([]);
      setControls();
      const name = cfg.players[toId];
      const button = h('button', { class: 'btn primary big wide' }, `I'm ${name}`);
      clear(coverEl);
      coverEl.append(
        h(
          'div',
          { class: 'cover-card' },
          h('p', { class: 'cover-pass' }, 'Pass the device to'),
          h('h2', { class: 'cover-name' }, name),
          color ? h('p', { class: 'cover-named' }, 'The color named is ', colorWord(color), '.') : null,
          button,
          h('p', { class: 'cover-note' }, 'No peeking at each other\u2019s candies.'),
        ),
      );
      el.classList.add('covered');
      coverEl.hidden = false;
      const shownAt = performance.now();
      return waitFor(signal, (resolve) => {
        const onTap = () => {
          // Ignore the second half of an accidental double tap on the previous button.
          if (performance.now() - shownAt < 400) return;
          audio.tap();
          resolve();
        };
        button.addEventListener('click', onTap);
        return () => {
          button.removeEventListener('click', onTap);
          view.uncover();
        };
      });
    },

    /** Show the table from `playerId`'s side. `player` is { slots, length }: their row as it stands. */
    setSeat(playerId, player) {
      const otherId = Object.keys(cfg.players).find((id) => id !== playerId);
      cfg.you = { id: playerId, name: cfg.players[playerId] };
      cfg.opponent = { id: otherId, name: cfg.players[otherId] };
      labelMe.querySelector('.who').textContent = cfg.you.name;
      labelOpp.querySelector('.who').textContent = cfg.opponent.name;
      for (const it of items) it.el?.remove();
      items = player.slots.map((color, i) => ({ id: i, color, el: null, gone: i >= player.length }));
      renderItems();
    },

    /** Game over in pass-and-play: both full rows side by side, removed candies faded. */
    revealBoth(left, right) {
      view.setSeat(right.id, { slots: right.slots, length: right.slots.length });
      items.forEach((it, i) => i >= right.length && it.el.classList.add('taken'));
      el.querySelector('.me-title').textContent = 'Final row';
      view.revealOpponent(left.slots, left.length);
    },

    updateScoreboard(session) {
      const bo = session.mode === SESSION_MODES.BEST_OF;
      gameLine.textContent = bo ? `Game ${session.gameNumber} · Best of ${session.bestOf}` : `Game ${session.gameNumber} · Play Forever`;
      const [a, b] = session.playerIds; // fixed order, whoever is holding the device
      tallyLine.textContent = `${cfg.players[a]} ${session.wins[a]} – ${session.wins[b]} ${cfg.players[b]}`;
    },

    /** Highlight who is naming and who is removing. */
    syncTurn(state) {
      const youPick = state.pickerId === cfg.you.id;
      labelMe.querySelector('.badge').textContent = youPick ? 'Naming' : 'Removing';
      labelOpp.querySelector('.badge').textContent = youPick ? 'Removing' : 'Naming';
      labelMe.dataset.active = youPick ? 'name' : 'remove';
      labelOpp.dataset.active = youPick ? 'remove' : 'name';
    },

    // ----- arranging -----
    arrange({ signal }) {
      phase = 'arrange';
      floorEl.classList.add('arranging');
      setStatus([
        h('strong', {}, 'Arrange your candies. '),
        'Drag them up or down into the order you want, or tap one candy and then another to swap. Your top candy is the one you most need to protect.',
      ]);
      const ready = h('button', { class: 'btn primary wide' }, "I'm ready");
      setControls(ready);
      return waitFor(signal, (resolve) => {
        const finish = () => {
          audio.tap();
          resolve(items.map((it) => it.color));
        };
        ready.addEventListener('click', finish);
        enableDrag();
        return () => {
          ready.removeEventListener('click', finish);
          teardownDrag?.();
          teardownDrag = null;
          floorEl?.classList.remove('arranging');
          clearSelection();
          phase = 'idle';
        };
      });
    },

    // ----- you name a color -----
    showPickPrompt(lastCall = null) {
      phase = 'pick';
      selectedColor = null;
      const took = lastCall?.removedCount;
      setStatus([
        h('strong', {}, cfg.passAndPlay ? `${cfg.you.name}, your turn. ` : 'Your turn. '),
        lastCall ? ['Last time, ', colorWord(lastCall.color), ` removed ${took === 0 ? 'nothing' : `${took} ${took === 1 ? 'candy' : 'candies'}`}. `] : null,
        'Name a color. Your opponent must remove their lowest candy of that color, and everything below it.',
      ].flat());
    },

    pickColor({ signal }) {
      const confirm = h('button', { class: 'btn primary wide', disabled: true }, 'Pick a color');
      const buttons = COLORS.map((c) =>
        h(
          'button',
          { class: 'swatch', dataset: { color: c }, role: 'radio', 'aria-checked': 'false', 'aria-label': COLOR_LABELS[c] },
          candyEl(c, { marks: cfg.marks }),
          h('span', { class: 'swatch-name' }, COLOR_LABELS[c]),
        ),
      );
      const palette = h('div', { class: 'palette', role: 'radiogroup', 'aria-label': 'Pick a color' }, buttons);
      setControls(palette, confirm);
      return waitFor(signal, (resolve) => {
        const onPick = (e) => {
          const b = e.target.closest('.swatch');
          if (!b) return;
          selectedColor = b.dataset.color;
          buttons.forEach((x) => {
            const on = x === b;
            x.classList.toggle('selected', on);
            x.setAttribute('aria-checked', String(on));
          });
          confirm.disabled = false;
          confirm.textContent = `Name ${COLOR_LABELS[selectedColor]}`;
          audio.select();
        };
        const onConfirm = () => {
          if (!selectedColor) return;
          audio.name();
          resolve(selectedColor);
        };
        palette.addEventListener('click', onPick);
        confirm.addEventListener('click', onConfirm);
        return () => {
          palette.removeEventListener('click', onPick);
          confirm.removeEventListener('click', onConfirm);
        };
      });
    },

    showYouNamed(color) {
      phase = 'wait';
      lastNamed = color;
      setStatus(['You named ', colorWord(color), '.']);
      setControls();
    },

    showOpponentRemoving() {
      phase = 'wait';
      setStatus([lastNamed ? ['You named ', colorWord(lastNamed), '. '] : null, `${cfg.opponent.name} is removing candies`, dots()]);
      setControls();
    },

    showOpponentResult(result) {
      const who = cfg.opponent.name;
      if (result.won) {
        setStatus([h('strong', {}, `That was ${who}'s top candy!`)]);
      } else if (cfg.feedback === FEEDBACK.NONE) {
        setStatus(`${who} pressed OK.`);
      } else if (result.removedCount === 0) {
        setStatus([`${who} had none to remove — `, h('strong', {}, 'nothing removed.')]);
      } else {
        setStatus([`${who} removed `, h('strong', {}, `${result.removedCount} ${result.removedCount === 1 ? 'candy' : 'candies'}`), '.']);
      }
    },

    // ----- the computer names a color -----
    showCpuThinking() {
      phase = 'wait';
      setStatus([`${cfg.opponent.name} is choosing a color`, dots()]);
      setControls();
    },

    showCpuNamed(color) {
      lastNamed = color;
      audio.name();
      setStatus([`${cfg.opponent.name} names `, colorWord(color), '.']);
    },

    // ----- you remove -----
    showRemovalPrompt(color) {
      phase = 'remove';
      lastNamed = color;
      floorEl.classList.add('removing');
      setStatus([
        `${cfg.opponent.name} named `,
        colorWord(color),
        '. Tap your ',
        h('strong', {}, `lowest ${COLOR_LABELS[color]}`),
        ' — it and everything below it will go. Have none? Just press OK.',
      ]);
      const ok = h('button', { class: 'btn primary wide ok-btn', dataset: { role: 'ok' } }, 'OK');
      setControls(ok);
    },

    removalAction({ signal }) {
      const okBtn = controlsEl.querySelector('[data-role="ok"]');
      return waitFor(signal, (resolve) => {
        const onClick = (e) => {
          const c = e.target.closest('.candy');
          if (!c) return;
          const index = items.findIndex((it) => it.el === c);
          if (index >= 0) resolve({ type: 'tap', index });
        };
        const onOk = () => resolve({ type: 'ok' });
        slotsEl.addEventListener('click', onClick);
        okBtn?.addEventListener('click', onOk);
        return () => {
          slotsEl.removeEventListener('click', onClick);
          okBtn?.removeEventListener('click', onOk);
        };
      });
    },

    flashWrong(index, message) {
      const it = items[index];
      if (!it?.el) return;
      const x = wrongXEl();
      it.el.append(x);
      it.el.classList.remove('shake');
      void it.el.offsetWidth; // restart the animation
      it.el.classList.add('shake');
      setTimeout(() => {
        x.remove();
        it.el?.classList.remove('shake');
      }, 1100);
      setStatus(message, 'warn');
    },

    say(message, tone = 'info') {
      setStatus(message, tone);
    },

    /** Dissolve (odd games) or disappear (even games) the given slots. */
    async animateRemoval(indices) {
      const effect = cfg.effect;
      const slow = prefersReducedMotion() ? 0.35 : 1;
      const stagger = (effect === 'dissolve' ? 120 : 60) * slow;
      const dur = (effect === 'dissolve' ? 950 : 280) * slow;
      effect === 'dissolve' ? audio.dissolve() : audio.disappear();
      indices.forEach((idx, k) => {
        const it = items[idx];
        if (!it?.el) return;
        const node = it.el;
        it.el = null; // stops further taps landing on it
        node.style.pointerEvents = 'none';
        node.style.animationDuration = `${dur}ms`;
        node.style.animationDelay = `${k * stagger}ms`;
        node.classList.add(effect === 'dissolve' ? 'rm-dissolve' : 'rm-disappear');
        setTimeout(() => node.remove(), k * stagger + dur + 60);
      });
      await sleep((indices.length - 1) * stagger + dur + 80);
    },

    showRemovalDone(result) {
      const ok = controlsEl.querySelector('[data-role="ok"]');
      ok?.classList.add('pulse');
      if (result.won) {
        setStatus([h('strong', {}, 'That was your top candy. '), `${cfg.opponent.name} wins this game. Press OK.`]);
      } else {
        setStatus([`Removed ${result.removedCount} ${result.removedCount === 1 ? 'candy' : 'candies'}. `, h('strong', {}, 'Press OK'), ' to finish your turn.']);
      }
    },

    // ----- game over -----
    revealOpponent(lineup, finalLength) {
      const reveal = el.querySelector('.reveal');
      clear(reveal);
      lineup.forEach((color, i) => {
        const c = candyEl(color, { marks: cfg.marks, label: cfg.labels });
        c.style.top = `${PAD + i * cell + (cell - candy) / 2}px`;
        if (i >= finalLength) c.classList.add('taken');
        reveal.append(c);
      });
      el.querySelector('.book').classList.add('lifted');
    },

    /**
     * Result card in the panel. Resolves with 'again' | 'newMatch' | 'menu'.
     */
    showGameOver({ youWon, session, matchOver, nextFirstName, signal }) {
      phase = 'over';
      floorEl.classList.remove('removing');
      for (const label of [labelMe, labelOpp]) {
        label.querySelector('.badge').textContent = '';
        delete label.dataset.active;
      }
      view.updateScoreboard(session);
      const pass = cfg.passAndPlay;
      const good = pass || youWon; // with two people someone in the room always won
      good ? audio.win() : audio.lose();
      const bo = session.mode === SESSION_MODES.BEST_OF;
      const you = session.wins[cfg.you.id];
      const opp = session.wins[cfg.opponent.id];
      let headline;
      let detail;
      if (pass) {
        const [a, b] = session.playerIds;
        const winnerId = session.results.at(-1).winnerId;
        const winner = cfg.players[winnerId];
        const loser = cfg.players[winnerId === a ? b : a];
        headline = matchOver ? `${winner} wins the series!` : `${winner} wins!`;
        detail = matchOver
          ? `Final score ${session.wins[a]} – ${session.wins[b]} in a best of ${session.bestOf}.`
          : `${winner} named the color of ${loser}'s top candy.`;
        if (bo && !matchOver) detail += ` First to ${winsNeeded(session.bestOf)} takes the series.`;
      } else if (matchOver) {
        headline = youWon ? 'You win the series!' : `${cfg.opponent.name} wins the series`;
        detail = `Final score ${you} – ${opp} in a best of ${session.bestOf}.`;
      } else {
        headline = youWon ? 'You win!' : `${cfg.opponent.name} wins`;
        detail = youWon
          ? `You named the color of ${cfg.opponent.name}'s top candy.`
          : `${cfg.opponent.name} named the color of your top candy.`;
        if (bo) detail += ` First to ${winsNeeded(session.bestOf)} takes the series.`;
      }
      setStatus([
        h('div', { class: `result ${good ? 'won' : 'lost'}` }, headline),
        h('div', { class: 'result-detail' }, detail),
        matchOver ? null : h('div', { class: 'result-next' }, `${nextFirstName} ${nextFirstName === 'You' ? 'start' : 'starts'} first next game.`),
      ]);
      const again = h('button', { class: 'btn primary', dataset: { act: 'again' } }, matchOver ? 'New match' : 'Next game');
      const menu = h('button', { class: 'btn ghost', dataset: { act: 'menu' } }, 'Menu');
      setControls(h('div', { class: 'btn-row' }, menu, again));
      return waitFor(signal, (resolve) => {
        const onAgain = () => resolve(matchOver ? 'newMatch' : 'again');
        const onMenuClick = () => resolve('menu');
        again.addEventListener('click', onAgain);
        menu.addEventListener('click', onMenuClick);
        return () => {
          again.removeEventListener('click', onAgain);
          menu.removeEventListener('click', onMenuClick);
        };
      });
    },
  };

  // ---------- arranging: drag to reorder, tap to swap ----------
  function clearSelection() {
    if (selectedIdx !== null) items[selectedIdx]?.el?.classList.remove('selected');
    selectedIdx = null;
  }

  function enableDrag() {
    let drag = null;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    const onDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      const c = e.target.closest('.candy');
      if (!c) return;
      const index = items.findIndex((it) => it.el === c);
      if (index < 0) return;
      drag = { el: c, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, moved: false, index, item: items[index] };
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
        /* older WebViews */
      }
      e.preventDefault();
    };

    const onMove = (e) => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      if (!drag.moved) {
        if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
        drag.moved = true;
        clearSelection();
        drag.el.classList.add('dragging');
      }
      const rect = slotsEl.getBoundingClientRect();
      const centerY = e.clientY - rect.top;
      drag.el.style.top = `${clamp(centerY - candy / 2, PAD, PAD + n() * cell - candy)}px`;
      const target = clamp(Math.floor((centerY - PAD) / cell), 0, n() - 1);
      if (target !== drag.index) {
        items.splice(drag.index, 1);
        items.splice(target, 0, drag.item);
        drag.index = target;
        layout(drag.el);
        audio.tap();
      }
    };

    const onUp = (e) => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const d = drag;
      drag = null;
      try {
        d.el.releasePointerCapture(d.pointerId);
      } catch {
        /* ignore */
      }
      d.el.classList.remove('dragging');
      if (d.moved) {
        layout();
        return;
      }
      // A tap: select, or swap with the selected candy.
      const idx = items.indexOf(d.item);
      if (selectedIdx === null) {
        selectedIdx = idx;
        d.el.classList.add('selected');
        audio.select();
      } else if (selectedIdx === idx) {
        clearSelection();
      } else {
        const a = selectedIdx;
        clearSelection();
        [items[a], items[idx]] = [items[idx], items[a]];
        layout();
        audio.tap();
      }
    };

    slotsEl.addEventListener('pointerdown', onDown);
    slotsEl.addEventListener('pointermove', onMove);
    slotsEl.addEventListener('pointerup', onUp);
    slotsEl.addEventListener('pointercancel', onUp);
    teardownDrag = () => {
      slotsEl?.removeEventListener('pointerdown', onDown);
      slotsEl?.removeEventListener('pointermove', onMove);
      slotsEl?.removeEventListener('pointerup', onUp);
      slotsEl?.removeEventListener('pointercancel', onUp);
    };
  }

  return view;
}

export const RULE_LABELS = {
  [NEXT_GAME_RULES.MAKE_IT_TAKE_IT]: 'Make-it-take-it',
  [NEXT_GAME_RULES.STANDARD]: 'Standard',
  [NEXT_GAME_RULES.ALTERNATING]: 'Alternating',
};

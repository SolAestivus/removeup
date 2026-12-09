// RemoveUp — application shell: navigation, settings, statistics and the match loop.

import { createServices } from './services/index.js';
import {
  APP,
  BOOKS,
  PACING,
  STORAGE_KEYS,
  DEFAULT_CANDIES,
  DIFFICULTY,
  FEEDBACK,
  NEXT_GAME_RULES,
  SESSION_MODES,
} from './core/config.js';
import { createRng, randomSeed } from './core/rng.js';
import { dealHands, createGame, getPlayer } from './core/engine.js';
import { createBrain } from './core/ai.js';
import { createSession, finishGame, startNextGame, sessionEffect } from './core/session.js';
import { runGame, createHumanController, createCpuController, createPassController } from './game/controllers.js';
import { defaultStats, normalizeStats, recordGame, recordMatch } from './game/stats.js';
import { AbortedError, sleep, confirmDialog } from './ui/dom.js';
import { installCandyDefs } from './ui/candy.js';
import { createGameView, RULE_LABELS } from './ui/gameView.js';
import { menuScreen, setupScreen, howToScreen, settingsScreen, aboutScreen } from './ui/screens.js';

const DEFAULT_SETUP = {
  candies: DEFAULT_CANDIES,
  difficulty: 'normal',
  firstPlayerId: 'p1',
  rule: NEXT_GAME_RULES.MAKE_IT_TAKE_IT,
  mode: SESSION_MODES.FOREVER,
  bestOf: 3,
  feedback: FEEDBACK.NONE, // secret by default; 'Tell me how many' is an Advanced rules option
};

const YOU = { id: 'p1', name: 'You', kind: 'human' };

export async function boot() {
  const params = new URLSearchParams(location.search);
  // ?seed=N makes every deal repeatable (handy for bug reports and tests). ?fast=1 shortens the pauses.
  const fixedSeed = params.has('seed') ? Number(params.get('seed')) >>> 0 : null;
  if (params.has('fast')) Object.assign(PACING, { cpuThink: 40, cpuNamedPause: 40, cpuRemove: 40, resultPause: 60, revealPause: 60 });

  const services = createServices();
  const { storage, audio } = services;
  installCandyDefs();

  const settings = { sound: true, marks: false, labels: true, ...(await storage.get(STORAGE_KEYS.settings, {})) };
  let stats = normalizeStats(await storage.get(STORAGE_KEYS.stats, null));
  let setup = { ...DEFAULT_SETUP, ...(await storage.get(STORAGE_KEYS.setup, {})) };
  // Older saves may name a level that no longer exists (Hard was removed).
  if (!DIFFICULTY[setup.difficulty]) setup.difficulty = DEFAULT_SETUP.difficulty;
  await storage.set(STORAGE_KEYS.stats, stats); // normalizeStats already dropped the old Hard record
  audio.setEnabled(settings.sound);
  await Promise.allSettled([services.ads.init(), services.iap.init()]);

  const root = document.getElementById('app');
  let current = null;
  let matchAbort = null;
  let lastBookId = null;
  let gamesThisSession = 0;

  const view = createGameView({
    services,
    onMenu: async () => {
      if (!matchAbort) return;
      if (view.phase !== 'over') {
        const leave = await confirmDialog(root, {
          title: 'Leave this match?',
          body: 'Your current game will be lost.',
          yes: 'Leave',
          no: 'Keep playing',
          danger: true,
        });
        if (!leave) return;
      }
      matchAbort?.abort();
    },
  });
  root.append(view.el);

  function show(screen) {
    current?.remove();
    view.el.hidden = true;
    current = screen;
    root.append(screen);
    screen.querySelector('.scroll')?.scrollTo?.(0, 0);
  }

  // ---------------------------------------------------------------- navigation
  const goMenu = () =>
    show(menuScreen({ onPlay: () => goSetup(false), onTwoPlayer: () => goSetup(true), onHow: goHow, onSettings: goSettings, onAbout: goAbout }));
  const goHow = () => show(howToScreen({ onBack: goMenu }));
  const goAbout = () => show(aboutScreen({ onBack: goMenu }));
  const goSetup = (twoPlayer) =>
    show(
      setupScreen({
        initial: setup,
        twoPlayer,
        onBack: goMenu,
        onStart: async (chosen) => {
          setup = chosen;
          await storage.set(STORAGE_KEYS.setup, setup);
          audio.tap();
          playMatch(setup, twoPlayer);
        },
      }),
    );
  const goSettings = () =>
    show(
      settingsScreen({
        settings,
        stats,
        onBack: goMenu,
        onChange: async (patch) => {
          Object.assign(settings, patch);
          if ('sound' in patch) audio.setEnabled(settings.sound);
          await storage.set(STORAGE_KEYS.settings, settings);
        },
        onResetStats: async () => {
          const ok = await confirmDialog(root, { title: 'Reset your record?', body: 'This clears your wins, losses and streaks on this device.', yes: 'Reset', no: 'Cancel', danger: true });
          if (!ok) return;
          stats = defaultStats();
          await storage.set(STORAGE_KEYS.stats, stats);
          goSettings();
        },
      }),
    );

  // ---------------------------------------------------------------- the match loop
  function pickBook(rng) {
    const choices = BOOKS.filter((b) => b.id !== lastBookId);
    const book = rng.pick(choices);
    lastBookId = book.id;
    return book;
  }

  async function playMatch(chosen, twoPlayer) {
    const abort = new AbortController();
    matchAbort = abort;
    const { signal } = abort;
    const first = twoPlayer ? { id: 'p1', name: 'Player 1', kind: 'human' } : YOU;
    const second = twoPlayer
      ? { id: 'p2', name: 'Player 2', kind: 'human' }
      : { id: 'p2', name: 'Computer', kind: 'cpu', difficulty: chosen.difficulty };
    const players = [first, second];
    const makeSession = () =>
      createSession({
        mode: chosen.mode,
        bestOf: chosen.bestOf,
        rule: chosen.rule,
        playerIds: [first.id, second.id],
        firstPlayerId: chosen.firstPlayerId,
      });
    let session = makeSession();
    let dealCounter = 0;
    view.el.hidden = false;
    current?.remove();
    current = null;

    try {
      for (;;) {
        const seed = fixedSeed === null ? randomSeed() : fixedSeed + dealCounter;
        dealCounter += 1;
        const rng = createRng(seed);
        const hands = dealHands(2, chosen.candies, rng);
        const lineups = { [first.id]: hands[0], [second.id]: hands[1] };
        const book = pickBook(rng);

        view.mount({
          session,
          you: first,
          opponent: second,
          passAndPlay: twoPlayer,
          candies: chosen.candies,
          book,
          hand: twoPlayer ? [] : lineups[first.id], // never draw a row before its owner uncovers it
          effect: sessionEffect(session),
          marks: settings.marks,
          labels: settings.labels,
          feedback: chosen.feedback,
        });
        view.syncTurn({ pickerId: session.firstPlayerId });

        if (twoPlayer) {
          // Whoever names first arranges last, so they can start without another handoff.
          const order = [...players].sort((a) => (a.id === session.firstPlayerId ? 1 : -1));
          for (const p of order) {
            await view.handoff({ toId: p.id, signal });
            view.setSeat(p.id, { slots: lineups[p.id], length: chosen.candies });
            view.syncTurn({ pickerId: session.firstPlayerId });
            lineups[p.id] = await view.arrange({ signal });
          }
        } else {
          lineups[first.id] = await view.arrange({ signal });
        }

        const state = createGame({ players, lineups, firstPlayerId: session.firstPlayerId });
        const human = { view, audio, platform: services.platform };
        const controllers = {};
        if (twoPlayer) {
          for (const p of players) controllers[p.id] = createPassController({ playerId: p.id, feedback: chosen.feedback, ...human });
        } else {
          const brain = createBrain({
            level: chosen.difficulty,
            rng: createRng(seed ^ 0x9e3779b9),
            ownLineup: lineups[second.id],
            opponentCandies: chosen.candies,
            feedback: chosen.feedback,
          });
          controllers[first.id] = createHumanController({ playerId: first.id, ...human });
          controllers[second.id] = createCpuController({
            playerId: second.id,
            brain,
            view,
            feedback: chosen.feedback,
            jitter: () => Math.round(Math.random() * 500),
          });
        }

        const { winnerId, turns } = await runGame({ state, controllers, view, signal });
        const youWon = winnerId === first.id;

        if (twoPlayer) view.revealBoth(getPlayer(state, first.id), getPlayer(state, second.id));
        else view.revealOpponent(lineups[second.id], getPlayer(state, second.id).length);
        const outcome = finishGame(session, winnerId);
        gamesThisSession += 1;

        // Only games against the computer go in the saved record.
        if (!twoPlayer) {
          recordGame(stats, { difficulty: chosen.difficulty, won: youWon });
          if (outcome.matchOver) recordMatch(stats, { won: youWon });
          await storage.set(STORAGE_KEYS.stats, stats);
          services.playGames.submitGameResult({ difficulty: chosen.difficulty, won: youWon, turns, sessionMode: chosen.mode }).catch(() => {});
          if (outcome.matchOver) services.playGames.submitMatchResult({ difficulty: chosen.difficulty, won: youWon, bestOf: chosen.bestOf }).catch(() => {});
        }
        services.ads.onGameOver({ gamesThisSession, matchOver: outcome.matchOver }).catch(() => {});

        await sleep(PACING.revealPause, signal);
        const nextFirstName = players.find((p) => p.id === outcome.nextFirstPlayerId).name;
        const choice = await view.showGameOver({
          youWon,
          session,
          matchOver: outcome.matchOver,
          nextFirstName,
          signal,
        });

        if (choice === 'menu') break;
        if (choice === 'newMatch') {
          session = makeSession();
        } else {
          startNextGame(session, outcome.nextFirstPlayerId);
        }
      }
    } catch (err) {
      if (!(err instanceof AbortedError)) {
        console.error('RemoveUp: unexpected error', err);
      }
    } finally {
      if (matchAbort === abort) matchAbort = null;
      view.hide();
      goMenu();
    }
  }

  goMenu();

  // Small handle for debugging in the console.
  window.removeup = { version: APP.version, services, get stats() { return stats; }, get setup() { return setup; } };
}

void RULE_LABELS; // exported for UI reuse; imported here so bundlers keep the module graph obvious
void DIFFICULTY;

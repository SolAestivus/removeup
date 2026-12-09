// Controllers decide what each seat does on its turn. The game loop (runGame) never cares whether a
// seat is a person, the computer or — later — a friend on another phone: it just awaits the controller.
//
//   chooseColor({ state, signal })            -> color name
//   performRemoval({ state, color, signal })  -> result from engine.resolveRemoval (the controller applies it)
//   observe({ state, result, color })         -> called on the PICKER after the target has resolved
//
// A future RemoteController implements the same three methods by sending/receiving messages.

import { COLOR_LABELS, FEEDBACK, PACING } from '../core/config.js';
import { nameColor, resolveRemoval, endTurn, validateTap, validateOkWithoutRemoval, getPlayer } from '../core/engine.js';
import { sleep } from '../ui/dom.js';

export async function runGame({ state, controllers, view, signal }) {
  view.syncTurn(state);
  while (!state.winnerId) {
    const picker = controllers[state.pickerId];
    const target = controllers[state.targetId];
    const color = await picker.chooseColor({ state, signal });
    nameColor(state, color);
    const result = await target.performRemoval({ state, color, signal });
    await picker.observe?.({ state, result, color, signal });
    endTurn(state);
    view.syncTurn(state);
  }
  return { winnerId: state.winnerId, turns: state.log.length };
}

function wrongTapMessage(v, color) {
  const name = COLOR_LABELS[color];
  switch (v.reason) {
    case 'wrongColor':
      return `That one is ${COLOR_LABELS[v.tappedColor]}, not ${name}. Find your lowest ${name}.`;
    case 'notLowest':
      return `You have a ${name} lower down. Tap your lowest ${name}.`;
    case 'noSuchColor':
      return `You have no ${name} candies, so just press OK.`;
    default:
      return 'Try again.';
  }
}

/** A person at this device. All interaction goes through the view. */
export function createHumanController({ playerId, view, audio, platform }) {
  return {
    kind: 'human',
    playerId,

    async chooseColor({ signal }) {
      view.showPickPrompt();
      const color = await view.pickColor({ signal });
      view.showYouNamed(color);
      return color;
    },

    async performRemoval({ state, color, signal }) {
      view.showRemovalPrompt(color);
      let result = null;
      for (;;) {
        const act = await view.removalAction({ signal });
        if (act.type === 'tap') {
          if (result) continue; // already removed; waiting for OK
          const v = validateTap(state, act.index);
          if (!v.ok) {
            if (v.reason === 'empty') continue;
            audio.wrong();
            platform.haptic();
            view.flashWrong(act.index, wrongTapMessage(v, color));
            continue;
          }
          result = resolveRemoval(state);
          await view.animateRemoval(result.removedIndices);
          view.showRemovalDone(result);
        } else {
          if (result) return result;
          const v = validateOkWithoutRemoval(state);
          if (!v.ok) {
            audio.wrong();
            view.say(`You still have a ${COLOR_LABELS[color]}. Tap your lowest ${COLOR_LABELS[color]} first.`, 'warn');
            continue;
          }
          result = resolveRemoval(state);
          return result;
        }
      }
    },

    async observe({ result, signal }) {
      // We named a color and the opponent has resolved it.
      view.showOpponentResult(result);
      await sleep(PACING.resultPause, signal);
    },
  };
}

/**
 * A person sharing one device with another person ("pass and play").
 * The device changes hands once per turn: the picker names a color, a cover screen goes up, and the
 * target uncovers, removes, then names a color on the same screen.
 */
export function createPassController({ playerId, view, audio, platform, feedback = FEEDBACK.NONE }) {
  const human = createHumanController({ playerId, view, audio, platform });
  let lastCall = null; // what happened to the color this player named last

  return {
    kind: 'human',
    playerId,

    async chooseColor({ signal }) {
      // This player is already holding the device with their own row showing.
      view.showPickPrompt(feedback === FEEDBACK.COUNT ? lastCall : null);
      const color = await view.pickColor({ signal });
      view.showYouNamed(color);
      return color;
    },

    async performRemoval({ state, color, signal }) {
      await view.handoff({ toId: playerId, color, signal });
      view.setSeat(playerId, getPlayer(state, playerId));
      view.syncTurn(state);
      return human.performRemoval({ state, color, signal });
    },

    async observe({ result }) {
      // The OTHER player is holding the device now, so show nothing. Remember it for our next turn.
      lastCall = { color: result.color, removedCount: result.removedCount };
    },
  };
}

/** The computer. `brain` is a createBrain() instance. */
export function createCpuController({ playerId, brain, view, feedback = FEEDBACK.COUNT, jitter = () => 0 }) {
  return {
    kind: 'cpu',
    playerId,

    async chooseColor({ signal }) {
      view.showCpuThinking();
      await sleep(PACING.cpuThink + jitter(), signal);
      const color = brain.chooseColor();
      view.showCpuNamed(color);
      await sleep(PACING.cpuNamedPause, signal);
      return color;
    },

    async performRemoval({ state, signal }) {
      // Same pause whatever happens, so timing never gives anything away.
      view.showOpponentRemoving();
      await sleep(PACING.cpuRemove, signal);
      return resolveRemoval(state);
    },

    async observe({ result }) {
      brain.observe({ color: result.color, removedCount: result.removedCount });
    },
  };
}

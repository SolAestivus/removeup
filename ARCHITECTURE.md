# RemoveUp architecture

## Layers

```
ui/ (draws, reports taps)  <-  game/ (controllers, runGame)  <-  core/ (rules, session, AI; pure)
                                       ^
                                  services/ (storage, audio, ads, IAP, Play Games)
```

- **core/** has no DOM and no timers. `engine.js` knows lineups, naming, removal and winning. `session.js` knows who goes first and when a match ends. `ai.js` is the computer. All of it is unit-tested.
- **game/controllers.js** is the seam for new player types. `runGame` loops: ask the picker's controller for a color, ask the target's controller to remove, tell the picker what happened, end the turn. Every controller implements `chooseColor`, `performRemoval` and `observe`.
- **ui/** only draws and reports taps. `gameView.js` exposes promise-based prompts (`pickColor`, `removalAction`, `arrange`) so controllers can simply `await` a person.
- **services/** is created once in `services/index.js`. Swap an entry to change platform behaviour.

Pass and play uses `createPassController`: its `performRemoval` raises the cover (`view.handoff`), then redraws the table from that player's side (`view.setSeat`).

## Key rule facts (engine.js)

- A row is an array, index 0 = top. Removal always takes a candy and everything below it, so the survivors are always the first `length` candies of the original row.
- The picker wins when a removal empties the target's row.
- `validateTap` returns `wrongColor`, `notLowest`, `noSuchColor` or `empty`; the UI turns these into the red X and a message.

## The computer (ai.js)

It cannot see your row. It samples rows that fit the pool (55 minus its own candies) and everything it has learned from removal counts, then names the color with the best chance of winning now plus the biggest expected removal. Difficulty is only the chance it throws that away for a random color. `js/core/sim.js` plays computer against computer; a test asserts Normal beats Easy.

Honest note: the game is luck-heavy, so the levels are separated by a modest margin (Normal beats Easy roughly 55-60% of the time in simulation). Making Normal much stronger would mean letting it see your row, which the brief rules out.

## Roadmap map

| Future item | Where it plugs in |
| --- | --- |
| Android app | `npm run build` produces `dist/`. Add Capacitor (`npm i @capacitor/core @capacitor/cli @capacitor/android`, `npx cap init RemoveUp com.solaestivus.removeup --web-dir dist`, `npx cap add android`). `services/platform.js` already detects native. Not yet tried on a device. |
| Google Play Games progress | Implement `services/playgames.js` (`submitGameResult`, `submitMatchResult`, `unlockAchievement`). `app.js` already calls it after every game and series. Local stats live in `game/stats.js`. |
| Ads | Implement `services/ads.js`. `app.js` calls `ads.onGameOver` after every game. |
| Paid ad-free version | Implement `services/iap.js` (`isAdFree`, `purchase`, `restorePurchases`); have the ads service return early when `iap.isAdFree()`. Add a button on the Settings screen. |
| Play against friends | Add a `RemoteController` with the same three methods, sending/receiving messages. `rng.js` is seedable so both phones can deal from one shared seed (each player must still arrange privately). Needs a backend or Play Games real-time matches. |
| 3-4 players | State already holds `players[]`, `order[]`, `pickerId`, `targetId`. Open decisions: who a picker targets, whether everyone removes, and how a game ends. Raise `SUPPORTED_PLAYER_COUNTS` once decided; the pool (55) already fits 4 x 10. The table view is laid out for two columns today and needs a redesign for more. |
| Mix humans and computers | Controllers are per seat, so a seat is just human, cpu or remote. The setup screen needs a seat picker. |
| Apple app | Same Capacitor project (`@capacitor/ios`) plus a Game Center version of `playgames.js`. |
| Custom tokens | Candy art is isolated in `ui/candy.js` (`candySvg`, `candyEl`). Add a theme object choosing the artwork and keep the six color names as the rule-level identity. |

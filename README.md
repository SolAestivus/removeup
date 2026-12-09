# RemoveUp

by **Sol Aestivus Apps** · solaestivus@aol.com

A digital version of the "remove up to" candy game. Hide your row of candies behind a 1912 school textbook, name a color, and try to take your opponent's top candy. Play the computer (Easy or Normal), or two people can share one device (pass and play). The code is organised so Android, ads, a paid ad-free unlock, online friends, and 3-4 players can be added without rewriting the game.

## Play it

Easiest: open `dist/index.html` in a browser (it is one self-contained file).

From the source folder:

```
npm install        # only needed for the build step
npm start          # http://localhost:8080  (PORT=3000 npm start to change it)
```

Handy URL options while developing: `?seed=123` makes every deal repeatable, `?fast=1` shortens the computer's pauses.

## Test and build

```
npm test           # 21 rule, session, pass-and-play, stats and computer-opponent tests (Node 20+, no dependencies)
npm run build      # writes dist/index.html, one file with CSS + JS + icon inlined
```

## Publish on GitHub Pages

1. Create a repository (for example `removeup`) and push this folder to it.
2. In the repository go to Settings, then Pages. Under Branch choose `main` and `/ (root)`, then Save. The root `index.html` runs as is, so no build step is needed.
3. Optional: `dist/index.html` is a single self-contained file, so you can also copy it to wherever you host other games.

(Vercel also works, but nothing here needs it.)

## The rules as built

- 6 to 10 candies each, dealt from one shared pool of **55**: Blue 12, Orange 9, Green 9, Yellow 9, Red 9, Brown 7.
- You drag your candies into any vertical order. A textbook hides the opponent's row; its dotted circles never change.
- Name a color. The opponent removes their lowest candy of that color and everything below it. None of that color? They press OK and nothing happens.
- When the computer names a color, tap your lowest candy of that color. A thick red X corrects a wrong tap. Then press OK.
- Removed candies dissolve in odd-numbered games and disappear in even-numbered games.
- You win by naming the color that takes the opponent's top candy.
- Two Players: each arranges in secret, and a cover screen hides both rows at every handoff (one per turn). Both rows are revealed at the end. The score lasts for that match only.
- After a game: Make-it-take-it (winner first), Standard (loser first) or Alternating. Sessions are Play Forever or Best-of 3, 5 or 7.

### Choices made where the brief was silent

| Question | What I built | Where to change it |
| --- | --- | --- |
| Does the player who names a color learn anything afterwards? | No, by default: the opponent just presses OK. An "Advanced rules" option, "Tell me how many", tells you how many candies the opponent removed (like hearing them taken); the computer then gets the same clue. | `FEEDBACK` in `js/core/config.js` |
| How do the difficulty levels differ? | Same reasoning at every level; the lower levels just name a random color more often (Easy 85%, Normal 25%). | `DIFFICULTY` in `js/core/config.js` |
| Color-blind help | Color names are written beside every candy by default, the color picker is always labelled, and optional shape marks add a second clue. Both are switches in Settings. | Settings screen, `js/ui/candy.js` |

## Project map

```
index.html            page shell
css/styles.css        all styling
js/main.js            entry point
js/app.js             navigation, settings, stats, match loop
js/core/              rules, session, computer AI, rng (no DOM, fully tested)
js/game/              controllers (who acts each turn) and statistics
js/services/          storage, audio, ads, in-app purchases, Play Games (stubs where noted)
js/ui/                screens, the game table, candy and textbook art
fonts/                textbook lettering (embedded by the build)
tests/                node --test suites
tools/                dev server and build script
```

See `ARCHITECTURE.md` for how the pieces fit and the plan for each future feature.

## Credits

The 道 stamp is the outline of that character from Noto Serif CJK (SIL Open Font License 1.1).

The textbook lettering is IM Fell English SC and IM Fell English Italic (Igino Marini, via Fontsource), also under the SIL Open Font License 1.1. The font files live in `fonts/` and `npm run build` embeds them in `dist/index.html`.

# A game's settings file

`references/games/<game>.json` tells the driver everything that is particular to one game. The file's name is the
game's short name (`--game <name>`). Expressions are small pieces of JavaScript worked out in the game's page, where
`K` is the game's test hook (`window[hook]`).

## Contents

- The fields
- The play loop
- Checks and facts
- Playing inside the VR Portal home
- A rules file, for a game with checks of its own
- Adding a game: the steps

## The fields

| Field | What it is |
|---|---|
| `name` | The game's name, as the summary prints it. |
| `repoNames` | Folder names of the game's checkout. The driver picks the settings file whose list has the current folder's name. |
| `titleMatch` | Fallback: text found in the page's `<title>` (for a checkout in a folder with another name). |
| `siteFolder` | The game's folder on the site (`Skeet-Game`). The home looks for the game there, so inside mode needs it. |
| `page` | The page to open, relative to the repo (`index.html`). |
| `query` | What follows `?` in the address. `stereo=1` gives the split view on a desktop; `n=4&t=8` are Skeet's and Fruit Slicer's short rounds. |
| `hook` | The name of the test hook on `window` (`__skeet`). The driver waits for it; if it never appears the script stopped early. |
| `title` | Expression for the title shown in the summary. |
| `modes` | Which of `gaze` and `hand` the game has. |
| `lensKey` | The `localStorage` key of the lens fitting (`vrLens`), set from `--lens` before the page loads. Leave out for a game that keeps it elsewhere. |
| `hand.start` | What the stand-in hand starts as (`window.__fake`). `{ "on": true, "u": 0.5, "v": 0.45, "hw": 0.11, "thumb": 0.6 }` is a hand in view from the start; `{ "on": false, "pinch": false }` is no hand until a check puts one there. See the header of `stand-in-hand.mjs` for every setting. |
| `hand.crop` | `"roi"` when the game's hook has `K.roi` with `lUsed, tUsed, sUsed` (the part of the camera picture being looked at): the stand-in hand is then found only where the game looks, as the real one is. |
| `setup.gaze`, `setup.hand` | Ticks and clicks on the start page before Start. Each is one of `{ "check": "selector" }`, `{ "uncheck": "selector" }`, `{ "click": "selector" }`, `{ "wait": 300 }`, `{ "eval": "expression" }`. Add `"optional": true` to skip quietly when the page has no such element, `"if": "practice"` / `"unless": "practice"` to depend on a driver option (`practice`, `record`, `replay`). |
| `start` | Selector of the Start button (`#go`). |
| `ready` | Expression true when the game has started and waits for the player (`K.S.phase === 'wait'`). Picture `02-ready` is taken here. Leave out if the game goes straight to play. |
| `tapToBegin` | `true` if a tap on the screen (the viewer's button) begins the round. |
| `playing` | Expression true while the round is on. |
| `finished` | Expression true when the round is over. The run fails if it never is. |
| `finishedName` | The words of that check. |
| `phase` | Expression shown when the round did not finish ("still at: ..."). |
| `recording` | Expression giving the game's recording of the hand as JSON text (for `--record`). |
| `rules` | The name of a rules file beside the settings file, if the game has one. |

## The play loop

Every 80 ms (`play.tickMs`), up to 900 times (`play.maxTicks`), until `finished`:

- `play.target` - expression giving the thing to aim at now, or nothing. It may be an object with `.m.position`
  (as the games keep their clays and fruit), a three.js object, or a position.
- Gaze mode: the head is turned to the target with `play.gaze.look` (default `K.look(yaw, pitch)`; `yaw` is degrees
  to the left, `right` the same to the right, `pitch` degrees up). `play.gaze.sweepDeg` swings the look that many
  degrees either side on alternate ticks, for a game where the gaze must move across the target (Fruit Slicer's
  blade only cuts while moving).
- Hand mode: `play.hand` works the stand-in hand: for `for` ticks out of every `every`, `window.__fake` is given
  `during`; for the rest, `rest`. Skeet's thumb drop is `{ "every": 12, "for": 4, "during": { "thumb": 0.2 },
  "rest": { "thumb": 0.6 } }`; a pinch game would use `{ "pinch": true }` and `{ "pinch": false }`.
- Picture `03-play` is taken the first time there is a target; `04-end` when the loop ends.

## Checks and facts

- `facts` - name and expression pairs, read at the end and printed under the mode in the summary. Not pass or fail:
  they are what Claude reads to judge whether the run was healthy. A fact whose expression fails shows as `n/a`.
- `checks` - a list of `{ "name": "plain words", "expr": "expression", "modes": ["gaze"], "show": "expression" }`.
  A check passes only when `expr` gives exactly `true`. `modes` limits it to some modes (leave out for all).
  `show` is what to print when it fails (default: what `expr` gave).

Every run also gets, without being asked: the page's script reads as whole statements; the hook appeared; the
round finished; every picture shows something (not all one colour); no error on the page. A game that loads
`vr-engine.js` is not run at all without a VR-Portal checkout to serve it from (exit 2, with a plain message).

Every game's settings file should hold one gaze check with a stated bar: how many hits a healthy gaze round must
reach (Skeet: every clay; Fruit Slicer: three in four). Set it no lower than the game's old driver or notes did.

Write a check's name as the rule in plain words ("aimed by gaze, every clay thrown is hit"), because the owner may
be shown it. A check must be seen to fail: break the game in a scratch copy and run the driver.

## Playing inside the VR Portal home

`inside` makes `--mode inside` possible: the driver opens the checkout's `home.html`, starts the home, selects the
game's tile, presses Open on its card, waits for the game to start in the home, takes a picture, presses Exit, and
checks the home is back.

| Field | What it is |
|---|---|
| `inside.tile` | Text (a regular expression) found in the tile's name in the home's `apps.json`. |
| `inside.store` | Choices to leave in the engine's store first, as the game's own start page would have (`{ "zombieVRBoth": true }`). |
| `inside.started` | Expression true once the game is on inside the home (`K && K.S.on`). |
| `inside.playing` | Expression that must be true for "it is being played on the home's own picture". |
| `inside.exit` | Selector of the game's Exit button (`#leave`). |

## A rules file, for a game with checks of its own

Most games need none. A game whose rules deserve a check each (Zombie Siege), or with a step the play loop cannot
describe (Skeet's practice), has `<game>.rules.cjs` beside its settings file. It exports any of:

- `run(run)` - plays the whole game on its own page in place of the play loop. Called for gaze and for hand
  (`run.mode`), after the page has loaded and the hook is there.
- `afterStart(run)` - called right after Start in the ordinary play loop; answers `true` if it has carried the game
  into the round itself.
- `inside.playing(run, frame)` - extra checks while the game is on inside the home (`frame` is the game's frame).
- `inside.after(run)` - extra checks after Exit has gone back to the home.

`run` offers: `page` (Playwright's), `Z(fn, arg)` (run a function in the page), `K('expression', a)` (work out an
expression in the page with the hook as `K`), `until('expression', 'what is waited for')`, `wait(ms)`,
`ok(name, pass, got)` (record a check), `shot(name)` (take a picture), `mode`, `opt` (the driver's options),
`settings`, `portal`, and in inside mode `openHome()`, `selectTile()`, `pressOpen()`, `gameFrame()`, `leave(frame)`.

Keep only page-side code and pass conditions in a rules file. Anything every game needs belongs in the driver.

## Adding a game: the steps

1. Make sure the game has a test hook on `window` with its state and a `look(yaw, pitch)`.
2. Copy `games/fruit-slicer.json` to `games/<game>.json`; change `name`, `repoNames`, `titleMatch`, `siteFolder`,
   `hook`, `query`, the `setup` ticks, `ready` / `playing` / `finished`, `play.target`, `facts` and `checks`.
3. Run `node <this skill's scripts/ folder>/vr-driver.cjs --repo <the game> --mode both`. Fix the settings until it
   is green and the four pictures show what they should.
4. Break the game on purpose in a scratch copy (a `throw` where the round starts): the driver must go red.
5. If the home has a tile for it, add `inside` and run `--mode inside`.

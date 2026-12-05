---
name: vr-game-driver
description: Runs, plays, tests and screenshots the owner's phone-VR games (Skeet VR, Fruit Slicer VR, Zombie Siege VR, any game on the VR-Portal engine) in gaze mode, hand mode and inside the VR Portal home, with a stand-in camera and hand, and prints pass/fail. Use when asked to run, play, test, check or screenshot a VR game, and before pushing any change to a game or to the engine.
---

# VR game driver

One test player for all of the owner's Cardboard VR games. It replaces the copies that each game repo carried
(`run-skeet-game`, `run-vr-fruitslicer`, `run-zombie-siege`), which had to be kept identical by hand.

The owner is not a programmer and cannot read a test log. Run the driver, look at the pictures yourself, and report
in plain words: what was played, whether it passed, and what the picture showed. Never say something was "tested on a
phone": this is a desktop browser with a made-up hand. Only the owner tests on the phone.

## What is in this skill

- **this skill's scripts/ folder**
  - `vr-driver.cjs` - the driver. Serves the game's repository, opens it in headless Chromium, stubs the camera and
    MediaPipe, plays, takes pictures, collects page errors, prints the summary.
  - `stand-in-hand.mjs` - the one stand-in hand, served in place of MediaPipe's `vision_bundle.mjs`. The page's
    `window.__fake` says what the hand finder "sees". Its header lists every setting.
- **this skill's references/ folder**
  - `games/<game>.json` - one small settings file per game (page, how to start, what "playing" looks like, what to
    check, which modes). `games/<game>.rules.cjs` - only for a game with rule checks of its own.
  - `settings-file.md` - every field of a settings file, and how to add a game. Read it before adding or changing one.

## Run it

From the game's folder (or anywhere, with `--repo`):

```bash
node <this skill's scripts/ folder>/vr-driver.cjs                    # gaze mode, then hand mode
node <this skill's scripts/ folder>/vr-driver.cjs --mode all         # gaze, hand, and inside the VR Portal home
node <this skill's scripts/ folder>/vr-driver.cjs --mode inside      # only: opened from the home's own tile
node <this skill's scripts/ folder>/vr-driver.cjs --repo ../Skeet-Game --mode hand --out $TMPDIR/skeet-hand
node <this skill's scripts/ folder>/vr-driver.cjs --list             # the games it knows
```

The game is recognised from the folder's name or the page's title; name it with `--game skeet` if it is not.

| Option | Meaning |
|---|---|
| `--mode gaze\|hand\|both\|inside\|all` | default `both`. The house rule is "checked in gaze and hand modes": do not push on one mode alone. |
| `--repo DIR` | the game's checkout (default: the current folder) |
| `--portal DIR` | the VR-Portal checkout to take the engine and the home from (default: `../vr-portal` or `../VR-Portal` beside the game) |
| `--out DIR` | where pictures and `summary.json` go (default: the system temp folder, `vr-game-driver/<game>/`) |
| `--lens on\|off` | the Cardboard lens fitting, for games that keep it in `localStorage.vrLens` (default on) |
| `--size 852x393` | the screen size |
| `--eval 'JS'` | a value read out of the page at the end; `K` is the game's test hook. Appears in the summary as `eval`. |
| `--practice` | Skeet, hand mode: go through the three practice discs first |
| `--record FILE` / `--replay FILE` | save the game's recording of the hand / play a recording (the driver's, or one from the owner's phone) back as the hand |
| `--json` | also print the whole summary as JSON |

Exit code: `0` all passed, `1` something failed, `2` it could not run (wrong folder, no settings file).

### Before the first run in a session

- **Playwright** is pre-installed in Claude's cloud container. The driver looks for it in node's usual places, then
  `NODE_PATH`, `/opt/node-tools/node_modules` and `npm root -g`. Chromium needs no install.
- **The VR-Portal checkout must sit beside the game** as `../vr-portal` (or be named with `--portal`). The games load
  the engine from the live site, which a sandbox cannot reach; the driver serves the checkout's `v1/vr-engine.js` in
  its place. That is also the point: an engine change is tried against the game before it goes live.
- **Bring that checkout up to date first** (`git -C ../vr-portal pull`). A game can need a newer engine than an old
  checkout has; the hand checks then fail for a reason that has nothing to do with the change being tested. The
  summary's first line and each mode's `engine` figure say which engine was used: check them when hand checks fail.
  Seen once: Zombie Siege 1.7.0 against a VR-Portal 2.51.0 checkout (engine 1.16.2; it needs 1.22.0) fails four hand
  checks here (steady shot, forgiving shots, the arm, hands held apart). The old driver failed six on that checkout:
  the same four, plus two caused by the old checkout's own stand-in hand, which had no `real`/`hs` hands yet.
- three.js r128 is taken from npm once (into the temp folder, `vr-run-three`) because cdnjs is blocked in a sandbox.

## Read the result

The driver prints one line per check (`ok` / `FAIL`, with what it got), then:

```
===== Skeet VR: PASS =====
  PASS  files  1 of 1 checks
  PASS  gaze   6 of 6 checks, 4 pictures in $TMPDIR/.../gaze
          {"title":"...","version":"v0.29","mode":"head","round":{"hit":4,"thrown":4,...}}
  PASS  hand   6 of 6 checks, 4 pictures in $TMPDIR/.../hand
```

Then do the part the driver cannot:

1. **Look at the pictures** (Read the `.png` files). A run can be green while the picture is wrong: an empty sky, a
   board behind the player, words too small. Round games save `01-setup`, `02-ready`, `03-play`, `04-end`; Zombie
   Siege saves `wave1`, `over`, `gun`; inside mode saves `01-home`, `inside-home`, `back-home`.
2. **Read the figures** on the line under each mode. Healthy: Skeet gaze hits 4 of 4; Fruit Slicer gaze slices most
   of the fruit; hand mode shows `"mode":"hand"`, a hand finder (`GPU`) and hundreds of hand sightings. In hand mode
   the stand-in hand does not chase targets, so few or no hits there is normal.
3. **Tell the owner** in plain words, with the pictures' paths, and say it was a desktop browser.

When something fails:

- `the page's script reads as whole statements` - a typing slip in `index.html`; the message names it. Fix that first.
- `the game's page loads and its script runs` - the script stopped early. The page error is quoted. If there is no
  error, the engine did not load: see "Before the first run".
- `every picture shows something` - a picture came out all one colour: the game drew nothing. Look at it.
- `No VR-Portal checkout to take the engine from` (exit 2) - see "Before the first run".
- `the driver got through the ... run without getting stuck` - it waited for something that never came; the message
  says what. Look at `99-stuck.png`.
- `mode` is `head` in a hand run - the camera or the hand finder did not start; read `#status` on the page.
- "GPU stall due to ReadPixels" warnings come from screenshots with software rendering. Harmless.

## House rules this serves

- Before a push to a game: both modes green, pictures looked at. **A new check must be seen to fail with the fix taken
  out.** The push is a command of its own, never chained after the driver. Read GitHub's result afterwards.
- When `v1/` of the engine changes: run every game's driver in gaze and hand modes against that checkout.
- Do not edit a game's repo just to make the driver pass. If a check is wrong, change the settings file here.

## Adding a game, or a check

A new game needs exactly this, and no new driver code:

1. **A settings file**, `references/games/<game>.json`. Copy `fruit-slicer.json` (the plainest one) and change the
   page, the hook name, the start-page ticks, the "playing" and "finished" expressions, the target, the facts, and
   the gaze bar (how many hits a healthy gaze round must reach). Read `references/settings-file.md` first.
2. **A test hook on the game's page**, `window.__<game>` (as `__skeet`, `__fruitVR`, `__zombie` are), giving its
   state (`S`) and a `look(yaw, pitch)`. This one line or two goes in the game's own repo.
3. **A `<game>.rules.cjs` only if the game has checks of its own** beyond "it plays a round through". Zombie Siege
   has one: 26 rule checks (16 in gaze mode, 10 in hand mode), which with "no error on the page" make the old
   driver's 27, plus 4 more inside the home. It holds only each check's page-side code and pass condition; the
   plumbing stays in the driver.

After changing a settings file or rules file, prove it: run the game green, then break the game on purpose in a
scratch copy (never the real repo) and see the driver go red.

## What the old drivers checked, and where it is now

Nothing was dropped. "New" marks checks the old drivers did not have.

**Skeet VR and Fruit Slicer VR** (old: one shared `driver.cjs`, exit 1 on a page error or if the round did not end)

| Old | Now |
|---|---|
| Timed out if the game's hook never appeared | check: "the game's page loads and its script runs" (with the page error quoted) |
| Exit 1 unless `phase` reached `end` | check: "the round plays through to its end (phase: end)" |
| Exit 1 on any page error | check: "no error on the page" |
| "Check the page parses" (a command in the old SKILL.md) | check: "the page's script reads as whole statements", run every time |
| Summary: title, version, mode, lens, handFinder, handSightings, crosshairOrBlade, practice, round | the same figures, on the line under each mode and in `summary.json` |
| "Healthy gaze run: hit 4 of 4" / "most of the fruit sliced" (advice only) | new check, gaze: Skeet every clay thrown is hit; Fruit Slicer at least three in four sliced (a full bar flakes: 8 of 9 and 9 of 10 were seen) |
| - | new check: every picture shows something (one all one colour, as when no frames are drawn, fails) |
| - | no VR-Portal checkout: stops before any browser with a plain message, exit 2 (it used to time out) |
| "`mode` is `head` when you asked for hand", "`handSightings` is 0" (troubleshooting notes) | new check, hand: mode is hand, the finder started, the hand was seen |
| - | new check: the round is kept in the list of rounds |
| `--mode`, `--lens`, `--out`, `--size`, `--eval`, `--practice`, `--record`, `--replay` | the same options; practice also gets a check of its own |
| 4 pictures (+ `02a-practice`) | the same names, in a folder per mode |

**Zombie Siege VR** (old: 27 checks in one run, 10 with `--inside`)

| Old | Now |
|---|---|
| start page; Start; zombies from in front; hit; miss; hold to fire; reload; reach; next wave; round over; play again; the island; Exit and Start again; target range (3) - 16 checks | gaze mode, same names, same text |
| (16 gaze + 10 hand rule checks + "no error on the page" = the old 27) | (the new driver counts 19 in gaze and 15 in hand: each mode adds "the page loads", "every picture shows something" and "no error", and hand mode checks the start page and Start again) |
| a hand is a gun (2); steady shot; forgiving shots; aim from rest; the arm; one gun; both hands; hands held apart; hands-are-guns off - 10 checks | hand mode, same names, same text (start page and Start are checked again first) |
| "no error on the page" | at the end of every mode |
| "the hand checks need ../vr-portal (its stand-in hand)" | gone: the stand-in hand is in this skill. The engine still comes from the checkout. |
| `--inside`: tile, Open, starts by itself, played on the home's picture, Exit goes back - 5 checks | `--mode inside`, the same five, now for every game with an `inside` part |
| `--inside`: the home lends its two-hand finder; two hands are two guns there; Target range picked on the card; a home too old to find hands held apart - 4 checks | `--mode inside`, from `zombie-siege.rules.cjs`, same text |
| pictures `wave1`, `over`, `gun`, `inside-home` | the same, plus `01-setup`, `01-home`, `back-home` |

**The stand-in hands.** `stand-in-hand.mjs` takes the settings of all four old ones: Skeet's and Fruit Slicer's
(`u, v, hw, thumb, label`, replay, the part-of-the-picture search), VR-Portal's `fake-hands-v2.mjs` (`pinch, two,
swap, ox, oy, dx, pinch2, real, hs, cropOf`, the gesture recogniser, refusing a repeated time) and the atlas's
(`fail`, the `__mp` counters; its hand outline with `outline: true`). VR-Portal's own engine tests and the atlas's
tests still use their own copies; they have not been switched over.

## Retiring a repo's old run-* skill (the owner's choice)

The old skills still work and can stay. To retire one, in that game's repo and only when the owner says so:

1. Run the old driver and this one on the same checkout, both modes; confirm they agree.
2. Delete `.claude/skills/run-<game>/` (the SKILL.md, `driver.cjs`, and `fake-hands.mjs` where there is one).
3. Change the lines that name the old driver: the game's `CLAUDE.md` ("Before a push: `node .claude/skills/...`
   must pass") and VR-Portal's `CLAUDE.md` ("each game's driver in gaze and hand modes") to name this skill.
4. Keep anything from the old SKILL.md that was about the game, not the driver (what the hook offers, "after a
   change raise VERSION and add to the README") in the game's `CLAUDE.md`.
5. Commit that as its own change. A game with no `.claude/skills/run-*` folder is tested by this skill alone.

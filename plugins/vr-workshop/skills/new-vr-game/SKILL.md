---
name: new-vr-game
description: Starts a brand-new browser VR game for tbirdpower3000's Cardboard set-up - one command makes a complete repo folder on the shared VR-Portal v1 engine (a small playable original scene, CLAUDE.md, README, PRIVACY, DISCLAIMER, LICENSE, .nojekyll, a GitHub check, and the vr-game-driver with the game's own settings file), then it is proven in gaze and hand mode and given a home tile. Use whenever the owner says "make a new game", "start a new VR game", "new repo for a game", "set up a game like Zombie Siege", or has a game idea that needs somewhere to live, even if they only describe the idea.
---

# new-vr-game

A new game repo needs a dozen files that must agree with each other and with the house rules: the page on the
shared engine, the public pages, the driver's settings file, the GitHub check. Copying an old game and cutting it
down drags its name, its keys and its bugs along. Run this skill's script instead; it makes a small working game
that already passes the driver, so the owner's idea is built on something green.

## Before you start

1. Read VR-Portal's `CLAUDE.md` (it wins over this skill). The rules that shape a game are copied into the new
   repo's `CLAUDE.md`: engine first, every change bumps `VERSION` and the README's version list, words in the viewer
   2.3 degrees tall or more, things to pick 3 degrees across or more, original work only, never claim a phone test.
2. Have a VR-Portal checkout that is up to date (the driver takes the engine from it). Work in a copy if you will
   add a tile; never push from this skill.
3. Choose with the owner: the game's name (ends in "VR" by habit), the repo name (letters, digits and dashes:
   it becomes the GitHub repo and the site folder), and an about line of 35 letters at most (it is also the
   home tile's line). Icon and colour are optional.

## Make the folder

```
node <this skill's scripts/new-game.cjs> --name "My Game VR" --repo My-Game-VR --out <parent folder> \
  --about "One short line." [--icon 🎲] [--color "#3b4f8a"] [--driver <vr-game-driver skill folder>] [--dry-run]
```

It refuses a folder that already exists, and never runs git. It finds the `vr-game-driver` skill beside this one,
in `.claude/skills/` or `~/.claude/skills/`; name it with `--driver` otherwise. What it makes (from this skill's
`references/template/`):

| File | What it is |
|---|---|
| `index.html` | the starter game: three.js r128 from cdnjs, then `VRE` from `tbirdpower3000.github.io/VR-Portal/v1/vr-engine.js`; `VERSION = '0.1.0'` shown on the page; a guard that refuses to start with a plain message if engine parts are missing; `VRE.homeStart(start)`, Exit through `VRE.exitTo`, `VRE.host.ready()` inside the home; a back-home link; the test hook `window.__<key>` with `look(yaw, pitch)` and `setMode('head' / 'hand')` |
| `CLAUDE.md`, `README.md`, `PRIVACY.md`, `DISCLAIMER.md`, `LICENSE`, `.nojekyll`, `.gitignore` | the repo's rules and public pages, filled in with the name and repo |
| `.github/workflows/test.yml` | checks out the game and `tbirdpower3000/VR-Portal` (as `vr-portal`), node 22, Playwright Chromium, then runs the driver in gaze and hand modes and keeps the pictures |
| `tests/vr-game-driver/scripts/` | an exact copy of the vr-game-driver skill's `vr-driver.cjs` and `stand-in-hand.mjs` |
| `tests/vr-game-driver/references/games/<repo-lowercase>.json` | the game's driver settings file (gaze, hand and inside) |

**Why the driver is copied into the repo.** GitHub cannot see Claude's skills, so a check that calls the skill's
driver could never run there. The copy keeps the same folder shape as the skill (`scripts/` next to
`references/games/`), so it is the same driver reading the same kind of settings file: no second driver is written.
When the skill's driver changes, copy its two scripts into each game's `tests/vr-game-driver/scripts/` again. Also
put the settings file into the skill's own `references/games/` so the skill knows the game by name.

**The starter game** is a night meadow where lights appear one at a time in front of the player. Look at one and
pinch, press the viewer's button, or keep looking for 0.8 s to catch it; ten lights or sixty seconds (`?n=` and `?t=`
shorten it, which the driver uses). It shows every part a game needs (start page, lens fitting, two eyes, head,
camera and hand finder lent inside the home, pinch, sound, rounds kept in `<key>Rounds`, end board, play again by
looking) in about 300 lines. Replace the scene and the rules with the owner's idea; keep the parts. It is the
owner's work to grow, not a copy of any existing game.

## Prove it

```
NODE_PATH=/opt/node-tools/node_modules node <new repo>/tests/vr-game-driver/scripts/vr-driver.cjs \
  --repo <new repo> --mode both --portal <VR-Portal checkout> --out <pictures folder>
```

Expect `PASS gaze 6 of 6` (every light caught by looking) and `PASS hand 7 of 7` (`"mode":"hand"`, the finder on
`GPU`, hundreds of hand sightings, pinches seen; in hand mode the head does not aim, so none caught is normal).
Then **look at the pictures** (`gaze/03-play.png`, `gaze/04-end.png`, `hand/03-play.png`): a light with its halo,
the ring in the middle, the line of figures below it readable, the end board. A green run with a wrong picture is
not done.

After each change to the game, run it again. If you change what the game's hook offers, change its settings file
(both copies) rather than the driver.

## The home tile

Use the `portal-tile` skill on a VR-Portal copy (baseline `quick.test.cjs` first):

```
node <portal-tile>/scripts/add-tile.cjs --repo <VR-Portal copy> --kind page --name "My Game VR" \
  --url ../My-Game-VR/ --icon 🎲 --color "#3b4f8a" --about "One short line." --group games --inside
```

`--inside` only because the driver shows it: with the tile in place, run the driver with `--mode inside` (the
starter passes 6 of 6: tile, Open, starts by itself, played on the home's picture, Exit goes back). If the owner's
changes stop that passing, leave `--inside` off until it passes again.

A new game tile also needs three things in VR-Portal that portal-tile does not do yet (VR-Portal 2.83.0; without
them `quick.test.cjs` goes red, 51 of 54, as seen on the first try):

1. **A drawing for its sign.** Every tile's badge is one of the home's own line drawings, chosen by name in
   `v2/src/parts/14-icons.js`: add a drawing to `DRAW` and a `[/<words in the name>/i, '<drawing>']` row to
   `BY_NAME` (or reuse an existing drawing), then `node scripts/build-v2.cjs`. Otherwise "no emoji left over" fails.
2. **Room in the games row.** `groupRow` in `home.html`'s `VRE.home({ ... })` call must be at least the number of
   games (seven games: 7; an eighth: 8). Otherwise the new tile wraps to a row under straight ahead and "at Start the
   ring is on no tile" fails.
3. **The wheel's count** in `tests/quick.test.cjs` ("the wheel: a third layout"): `whl.up.pick` and `whl.up.shown`
   are the number of games (`'8,0,0'` for eight).

Then `NODE_PATH=/opt/node-tools/node_modules node tests/quick.test.cjs` in the VR-Portal copy must be all green,
`node scripts/build-v2.cjs --check` must match, and portal-tile's own "still by hand" list applies (CHANGELOG,
README line, version bump).

## Never

- Write a second driver, or edit the copy in `tests/` by hand.
- Run git init, commit or push from this skill; the owner's hand-off list does that.
- Name the tools used to build it in public text (README, start page, privacy and safety pages).
- Say the game was tested on a phone.

## Hand-off list (tell the owner, in plain words)

1. Make the GitHub repo `tbirdpower3000/<Repo>` (public), and put the folder in it.
2. Turn on GitHub Pages (Settings, Pages, deploy from the main branch, root folder). The game is then at
   `https://tbirdpower3000.github.io/<Repo>/`.
3. Add the home tile with the `portal-tile` skill in VR-Portal (with `--inside` once the inside run passes).
4. Ship each repo with the `safe-push` skill: the driver green in both modes, the pictures looked at, the push a
   command of its own, GitHub's result read after.
5. The owner tries it on the phone in the viewer, by itself and from the home tile. Until then the README says
   "not yet confirmed on a phone".

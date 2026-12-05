---
name: cross-game-rollout
description: Survey all of tbirdpower3000's VR game repos (VR-Portal engine, Skeet-Game, VR-FruitSlicer, Zombie-Siege-VR, planetary-atlas-v15mk2, Coastline-Challenge-VR) and print a status table plus the safe order to roll a change out across them. Use whenever a change touches the shared VR engine, when the owner says "roll this out to all the games", "update every game", "which games need the new engine", or asks what state the games are in.
---

# Cross-game rollout

The games load the shared engine live from the VR-Portal site
(`https://tbirdpower3000.github.io/VR-Portal/v1/vr-engine.js`). A game pushed
before the engine is live can break on a phone in Cardboard. So the engine
always goes first, the games after.

## Steps

1. Get fresh checkouts. The survey script never touches the network, so you do it.
   In a working folder, for each repo that is missing:
   `git clone --depth 1 https://github.com/tbirdpower3000/<repo>`
   and for each that exists: `git -C <repo> pull`. Repos: VR-Portal, Skeet-Game,
   VR-FruitSlicer, Zombie-Siege-VR, planetary-atlas-v15mk2, Coastline-Challenge-VR.
2. Run the survey from this skill's scripts/ folder:
   `node <this skill>/scripts/survey.cjs --root <folder holding the checkouts>`
   Add `--json` for machine-readable output. It only reads files and exits 0 (a missing
   `--root` prints usage and exits 2). Any problem is a printed warning, never a quiet blank.
3. Read the table: version, engine version each game needs, which engine it loads
   (v1, v2 or none), whether it has CI, whether it has CLAUDE.md.
4. Follow the printed rollout order:
   1. VR-Portal first: make the v1 change, run `node scripts/build-v2.cjs`, run its
      checks, push, then wait until the site serves the new engine.
   2. Games with CI first: a red check there catches a problem before the unchecked
      games get the same change.
   3. Games with no checks last, flagged: tell the owner there is no CI and no
      CLAUDE.md, so extra care is needed.
   Each game bumps its `VERSION` and its README version list.

## Rollout procedure (after the survey)

1. Confirm the engine is live before any game. Fetch
   `https://tbirdpower3000.github.io/VR-Portal/v1/vr-engine.js` and read its
   `const VRE = { version: '...' }`. It must be at least the highest "engine needed"
   in the table. If not, wait and fetch again; do not start the games.
2. For each game in the printed order:
   1. Read that repo's CLAUDE.md (if any) and follow it.
   2. Apply the change.
   3. Run that game's own checks/driver in both gaze mode and hand mode.
   4. Bump `VERSION` in index.html and add the entry to the README version list.
   5. Grade the result with the repo's `grader` skill (in VR-Portal: `.claude/skills/grader/SKILL.md`; follow it for games that have none). 85% or more and no hard stop to go on; under that, stop and tell the owner what is missing.
   6. Push, as its own command (one repo, nothing chained).
   7. Read the GitHub CI result for that push (games without CI: say so).
3. If one goes red: fix that game or revert its push before moving on. Never leave
   the engine ahead of a game that refuses it; if a game cannot be fixed, tell the
   owner and hold the rest.
4. When all are done, run the survey again on fresh pulls and show the owner the
   final table.
5. Only add the "phone-ok" tag after the owner confirms on the phone, in Cardboard.
   Passing checks is not enough.

## Rules

- Read each repo's CLAUDE.md before touching that repo; it wins over this skill.
- One push per repo, each as its own separate command, never chained. Wait for
  each to succeed before the next repo.
- If a warning says a game needs a newer engine than the VR-Portal checkout has,
  the checkout is behind GitHub, not broken. Pull and run the survey again; tell the
  user. Do not treat it as a fault.
- Do not run the games' tests just to survey; the survey is read-only and does not
  change any checkout (check with `git status --short` before and after if unsure).
- The owner is not a programmer: report in plain words (what is done, what is
  waiting, what needs a decision).

## How the script decides

- Version: `const VERSION = '...'` in index.html; the atlas has none, so it takes the
  `>v15mk2.NN</span>` label.
- Games are found by scanning --root for any folder whose index.html loads vr-engine.js.
- Engine source: the engine script tag URL, v1 or v2, else none.
- Engine needed: highest requirement the game states with the same major as the loaded
  engine: a `?v=N.N.N` on the engine script tag, a `VRE.version` guard, or `engine N.N.N`
  inside a code comment (how the games note it today); other majors are shown as "also names"; none gives "none stated".
- Engine row: v1 from `const VRE = { version: ... }` in v1/vr-engine.js, v2 from line 1
  of v2/src/spatial.js.

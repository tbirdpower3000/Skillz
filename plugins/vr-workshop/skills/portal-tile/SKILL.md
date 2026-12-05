---
name: portal-tile
description: Adds a new tile (a window the home provides, or a link to a web page) to the VR-Portal home screen, doing every file the checks expect. Use whenever the owner says "add a tile", "new icon on the home", "put X in the VR portal", "new window/tool/app in the portal", or wants a game page shown as a tile, even if they do not say apps.json.
---

# portal-tile

A VR-Portal tile touches several files that must agree (apps.json, a v2 part, home.html, the built engine, the test counts). Doing it by hand is where mistakes happen, so run this skill's script instead of editing those files yourself.

## Before you start

1. Read the repo's `CLAUDE.md` (it wins over this skill) and `AGENTS.md` ("Adding a tile", "How a tile should behave in the headset").
2. Work in a checkout or copy. Never commit or push unless the owner asks.
3. Baseline first, so a later red is yours and not old:
   `NODE_PATH=/opt/node-tools/node_modules node tests/quick.test.cjs` (about 45 s).

## Decide the kind

- **window**: opens something the home draws itself (a tool, a viewer). Needs `--app <key>`: lowercase letters and digits, starts with a letter, becomes `VRE.<key>`.
- **page**: opens a web page (a game). Needs `--url` (`../My-Game/`, `apps/x/`, or `https://...`). Add `--inside` only if that page loads engine 1.6.0+ and starts by itself inside the home.

Pick `--group games|tools|home`. Left out, a page goes to games and a window to tools.

## Run

```
node <this skill's scripts/add-tile.cjs> --repo <path> --kind window --name "Compass" --app compass \
  --icon 🧭 --color "#35507a" --about "Which way you are facing." --group tools
node <this skill's scripts/add-tile.cjs> --repo <path> --kind page --name "My Game" --url ../My-Game/ \
  --icon 🎲 --color "#3b4f8a" --about "A short line." --inside
```

`--badge <drawing>` names one of the home's own line drawings (the list is in `v2/src/parts/14-icons.js`, `DRAW`; the script prints it when needed). Every tile needs one: a window gets a `BY_APP` row, a page a `BY_NAME` row matching its name. If the home already resolves one for the tile, `--badge` may be left out. If none of the drawings fits, the script refuses and you draw a new one by hand in `DRAW` first; do not invent art in the script.

`--about` is 35 characters at most (words in the viewer are large); no quotes, backslashes or angle brackets in name or about. `--dry-run` lists what would change. The script refuses a duplicate name, app key or url, and says which tile has it.

It prints each file it changed:

- `apps.json`: one entry, before Settings (windows) or at the end (pages).
- window only: `v2/src/parts/NN-<key>.js` (next number), the `APPS` entry in `home.html`, and `v2/vr-engine.js` rebuilt with `node scripts/build-v2.cjs`.
- `v2/src/parts/14-icons.js`: the badge row (pages too: the engine is rebuilt for them as well).
- `home.html`: `groupRow` raised to the size of the tile's group if it is smaller, so a full games row does not wrap under the ring at Start.
- `tests/quick.test.cjs`: the wheel check's per-group count (`'7,0,0'` style) raised for the tile's group.
- `tests/engine-v2.test.cjs`: the two tile counts raised by one, and the group row's names, angles and number word updated.

The generated window is a placeholder that shows the about line. Put the real behaviour in the new part file (never in `v2/vr-engine.js`), then rebuild. See `references/window-rules.md` for what a part and a window must obey.

## Afterwards

1. Run `NODE_PATH=/opt/node-tools/node_modules node tests/quick.test.cjs`. Expect all checks green; the line "every window tile opens something and closes again" must list the new tile's name. That is the proof it opens and closes.
2. The repo's CLAUDE.md governs when to run `tests/engine-v2.test.cjs` (seven minutes). It says run the full set locally when its own checks were changed, which this skill does (counts, row names, the new open/close check), so do it once before pushing; otherwise GitHub runs it.
3. Do by hand what the script prints: a check in engine-v2.test.cjs that the new tile opens and closes (it must fail without the new code), a CHANGELOG.md entry, one line in README "Recent versions" (newest five), and the version bump CLAUDE.md asks for. The CHANGELOG entry and the version bump come before any push. The script never bumps the version, because the owner decides that.
4. Before any push, the grader's 85% rule applies: the work must score at least 85% from the grader, or it does not go out.

## Finish with the ship gate

In the VR-Portal repo, finish with its own `ship-gate` skill (`.claude/skills/ship-gate/SKILL.md`: `node .claude/skills/ship-gate/prepush.cjs`, which must say PASS). Run it after the grader and the commit, and not in the same command as the push.

## Never

- Edit `v2/vr-engine.js` by hand. It is built; `node scripts/build-v2.cjs --check` fails otherwise.
- Touch `v1/` (it only grows).
- Leave the engine unbuilt after a part changes.

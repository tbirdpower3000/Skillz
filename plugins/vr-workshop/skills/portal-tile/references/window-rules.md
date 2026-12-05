# Rules for a window tile and its part

From CLAUDE.md rule 0 and AGENTS.md.

## The part file (window tiles)
- Path `v2/src/parts/NN-<key>.js`; the name must match `/^\d\d-[a-z0-9-]+\.js$/`. The script takes the next number after the highest one there.
- It is a stretch of the engine's one enclosing function, not a module. It must parse alone (`new Function(text)`), end with a newline, and indent 2 spaces.
- Start with a heading comment `// ---------- <key>: <what it is> ----------`, then define `VRE.<key> = function (o) { ... }`. See `21-tracker.js` for a full one.
- After any change run `node scripts/build-v2.cjs`; check with `--check`. The build also keeps `home.html`'s `v2/vr-engine.js?v=` equal to line 1 of `v2/src/spatial.js`.
- Never hand-edit `v2/vr-engine.js`; never change `v1/` behaviour.

## The home.html entry
- In `const APPS = {` the key is the tile's `app`. Pattern: `<key>: () => wins.open({ id, title, w, h, draw(x, W) {...}, spots: [...] }),`. Without it, `openApp` says "That app is not here yet".
- `spots` are the pinch targets inside the window; `wins.text(x, W, [lines], { px, y })` draws words.

## Behaviour in the headset
- Head aims, hand gives orders (pinch) by default; hands-as-pointers may be offered as a choice, with the low-effort way still available.
- Smooth before sharp: nothing may drop the frame rate or make the view jump.
- Labels large, short, plain. No jargon.
- A window must close and give the tiles back (use `wins.open` as Settings, Paint, Room measure do).
- Original things only; do not recreate a specific existing game or product.

## Tiles on the home
- apps.json `about`: about 35 letters. Groups: games, tools, home. Rows are 16.2 degrees apart, centred; 7 tools now sit at -48.6..48.6.
- Page tiles: `inside: true` only for pages that load engine 1.6.0+ and start by themselves.

## Checks
- engine-v2.test.cjs holds exact counts (`pure.real[0] === N`, `h0.icons === N`) and the row names/angles line. The script updates them.
- quick.test.cjs needs no edit: it selects and closes every window tile except Recenter and names each one in its output.

## Badges, rows and the wheel (2.83+)
- A tile's sign in the home's looks is a drawing from `14-icons.js` (`DRAW`), picked by `BY_APP[app]` or the first `BY_NAME` regex matching the name. No match: quick.test fails.
- `groupRow` in home.html is how many tiles a row holds before wrapping; keep it at or above the biggest group.
- quick.test's wheel check holds the per-group counts as strings like `'8,0,0'`.

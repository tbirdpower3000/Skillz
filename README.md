# tbird-plugins

Skills by tbirdpower3000 for Claude Code: VR game workshop tools, VR bots, research bots, writing, workspace helpers and home help and Unreal Engine work.

## Install

```
/plugin marketplace add tbirdpower3000/skillz
/plugin install <plugin>@tbird-plugins
```

## Plugins

### vr-workshop (1.1.0)

Tools for building and shipping the VR-Portal browser VR games: start a new game, add home tiles, test any game in gaze and hand mode, put 3D models in the viewer, roll a change across every game, and push safely, make game art the house way, and drive Copper Creek.

- `portal-tile`: Adds a new tile (a window the home provides, or a link to a web page) to the VR-Portal home screen, doing every file the checks expect.
- `cross-game-rollout`: Survey all of tbirdpower3000's VR game repos (VR-Portal engine, Skeet-Game, VR-FruitSlicer, Zombie-Siege-VR, planetary-atlas-v15mk2, Coastline-Challenge-VR) and print a status table plus the safe o...
- `vr-model-viewer`: Puts any 3D model into the VR Portal 3D viewer (tbirdpower3000/VR-Portal), so it can be seen in the phone viewer, turned, pulled apart, stepped through part by part and measured.
- `safe-push`: Publishes a finished change the owner's safe way - parse, build, the repo's own checks, version and records, grade, rebase onto other sessions' pushes, push as a command of its own, then wait for G...
- `vr-game-driver`: Runs, plays, tests and screenshots the owner's phone-VR games (Skeet VR, Fruit Slicer VR, Zombie Siege VR, any game on the VR-Portal engine) in gaze mode, hand mode and inside the VR Portal home, w...
- `new-vr-game`: Starts a brand-new browser VR game for tbirdpower3000's Cardboard set-up - one command makes a complete repo folder on the shared VR-Portal v1 engine (a small playable original scene, CLAUDE.md, RE...
- `asset-pipeline`: Make and replace game art in tbirdpower3000's VR projects the way Zombie Siege's zombies were done - block out a blocky stand-in model first (written as a short list of boxes, turned into a .glb by...
- `run-copper-creek`: Run, drive, time and screenshot Copper Creek (the third-person western in apps/frontier/).

Install: `/plugin install vr-workshop@tbird-plugins`

### vr-bots (1.1.0)

The VR-Portal team of bots: dispatcher, grader, ship gate, QC, soak tester, efficiency, feel tuner, game design, art director and art sheet, product engineering, phone reports, project state and camera handoff.

- `dispatcher`: Decide which bots and skills a task needs, call them without being asked, and hand out the work properly.
- `grader`: Grade a finished change against the owner's requirements before it is pushed.
- `qc-bot`: Run the QC bot: an independent check of a fix or change before it goes live (the atlas, the phone VR games, the shared engine).
- `efficiency-bot`: Run the efficiency bot: makes software run faster and lighter on the hardware it has (phone ARM chips and their graphics, memory, storage, battery) without giving up quality or content.
- `game-design-bot`: Run the game design bot: reviews or plans a game (the phone VR games, the hand-control games) for fun, clarity, feel, difficulty and comfort, and turns the findings into small, testable changes.
- `product-engineer-bot`: Run the product engineer bot: decides what is worth building next and in what size, ships it as the smallest thing the owner can try on the phone, and then uses the phone's report to keep, tune or ...
- `camera-handoff-bot`: Run the camera hand-off bot: makes sure the camera (and with it the hand finder, sound and motion) passes cleanly from the VR Portal home screen to a game and back, and between pages, with nothing ...
- `art-director`: The house rules for how tbirdpower3000's VR Portal and its games look - the layered badge icons, one family of signs, the six styles, colour, light, depth, sizes in degrees for the lenses, and what...
- `art-sheet`: Take a picture of every tile of the VR Portal home in every style, and of the view as the headset shows it, and set the before and the after side by side.
- `feel-tuner`: Find and tune the numbers that decide how the home and the games feel (how long to rest before a pick, how far a head must turn to count, how much arm the brush needs, how often the tracker looks),...
- `phone-report`: Read a report the owner copied from the phone (the home's Copy report, or a game's Copy results), compare it with an earlier one, and say plainly what got better, what got worse and what could not ...
- `project-state`: Keep and read the project's memory between sessions (STATE.md): what is live, what is waiting to be tried on the phone, what is known to be wrong, what has been tried and failed, and the three-stri...
- `ship-gate`: The gate before every push in tbirdpower3000's VR-Portal.
- `soak-tester`: Run the checks several times over to find the flaky ones (checks that pass on some runs and fail on others, which is what turns GitHub red by timing alone), and compare two sets of runs to say what...
- `hardware-meter`: Measure how much of the machine a run of helpers and checks uses (processor, memory, browsers open at once, time waiting for the processor) and say plainly which machine it was.

Install: `/plugin install vr-bots@tbird-plugins`

### research-bots (1.0.0)

Research and design bots: hand-control research, planetary maps, browser science data fetching, fractal symmetry design and a feature-building dev bot.

- `hand-control-research-bot`: Run the hand-control research bot: finds novel ways to make webcam hand control (MediaPipe, browser) more accurate, steadier, less tiring and more forgiving, and maps the best ideas onto the atlas ...
- `planetary-maps-bot`: Run the maps bot: finds global planetary maps (NASA, USGS and other countries' space and mapping agencies), checks licences and projections, and returns download-ready entries.
- `browser-science-fetch`: Use when planetary or science data (NASA Mars Trek WMTS, ArcGIS tiles, PDS, ESA PSA, Zenodo, journal supplements) is needed but the sandbox shell can't reach it.
- `fractal-symmetry-design-bot`: Run the fractal-symmetry design bot: reviews or plans a coding/design project (repos, GitHub Pages, WebGL visuals) so it follows the self-similar cell structure and shared symmetry/recursion engines.
- `builder-dev-bot`: Run the builder dev bot: turns the user's plain-language description of what a feature should do into industry-standard, tested, documented code, guided by the classic computer-science books.

Install: `/plugin install research-bots@tbird-plugins`

### workspace (1.0.0)

Everyday workspace helpers: a token-saving task router (standard and turbo modes), a project assistant, a patcher for very large single-file pages, and a packer that groups skills into plugins.

- `token-router`: Splits a multi-step request and sends each step to the cheapest model likely to pass (Haiku ranks), checks the results and retries or escalates.
- `project-assistant`: Personal project assistant: keeps the user's project board (Tasks artifact) current, gives start/end-of-session recaps, keeps version/file/repo naming consistent, and routes work to their bots.
- `big-artifact-patch`: Use when editing a very large (multi-MB) single-file HTML page or artifact: anchor-checked patches, fast script syntax check, short smoke test, versioned backups, standalone rebuild, publish.
- `plugin-packer`: Gathers the owner's Claude skills, groups them into Claude Code plugins, and writes a validated, privacy-checked public marketplace folder (marketplace.json, one plugin per group, READMEs, LICENSE).

Install: `/plugin install workspace@tbird-plugins`

### writing (1.0.0)

Writing helpers: an AI-slop detector that finds the habits that make text read as machine-written and rewrites it plainly, keeping every fact.

- `ai-slop-detector`: Finds and removes the patterns that make text read as machine-written (\"AI slop\": stock words like delve and seamless, \"It's not X, it's Y\", reflexive lists of three, em-dash overuse, filler op...

Install: `/plugin install writing@tbird-plugins`

### home-help (1.0.0)

Help around the house: find the right manual for home and building equipment and appliances.

- `manual-finder`: Find the right manual for a piece of home or building equipment (furnaces, air conditioners and heat pumps, air handlers, mini-splits, boilers, water heaters, thermostats and controls, and househol...

Install: `/plugin install home-help@tbird-plugins`

### unreal-workshop (1.0.0)

Work in Unreal Engine with Claude: connect Claude to a running Unreal Editor (on top of Epic's Unreal MCP plugin), port a web phone-VR game to Unreal C++, and the house rules for Unreal work.

- `unreal-setup`: Connects Claude Code to tbirdpower3000's running Unreal Editor, end to end - finds the .uproject and the engine (E:\UE_5.2, the Epic launcher's list, the registry), checks the engine really has Epi...
- `unreal-port`: Turns one of tbirdpower3000's web phone-VR games (Skeet VR, Fruit Slicer VR, Zombie Siege VR, or any game on the VR-Portal engine) into an Unreal Engine C++ game in the HandGame style - hand input ...
- `unreal-house-rules`: tbirdpower3000's house rules (from VR-Portal's CLAUDE.md, the grader, art-director and feel-tuner) as they apply to Unreal Engine work - frame time first, the head aims and the hand gives orders, d...

Install: `/plugin install unreal-workshop@tbird-plugins`

### everything (1.0.0)

Installs every tbirdpower3000 plugin in one step: vr-workshop, vr-bots, research-bots, workspace, writing, home-help and unreal-workshop.



Install: `/plugin install everything@tbird-plugins`

## License

MIT

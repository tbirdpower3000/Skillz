---
name: unreal-port
description: Turns one of tbirdpower3000's web phone-VR games (Skeet VR, Fruit Slicer VR, Zombie Siege VR, or any game on the VR-Portal engine) into an Unreal Engine C++ game in the HandGame style - hand input over OSC from hand-hub, code only, no Blueprint assets - keeping the game's rules, numbers and feel. Reads the web game, writes PORT_PLAN.md first, then builds it step by step and checks it without a phone. Use whenever the owner says "port X to Unreal", "make Skeet in Unreal", "Unreal version of my game", "bring Fruit Slicer to HandGame", or asks how a web game would work in Unreal.
---

# unreal-port

The owner's web games are tuned by hand over many versions: every number (gravity, hit spread, dwell time) was
felt on the phone. A port that "looks about right" throws that away. So: read the game's real numbers and rules,
write them into a plan the owner can read, and only then write C++, one playable step at a time.

Read the **unreal-house-rules** skill before you start; it decides sizes, comfort and what counts as done.

## 1. Read the web game

```
node "<this skill's scripts/read-web-game.cjs>" <game repo folder> --out <work folder>/facts.json
```

It prints JSON: name, `VERSION`, the test hook (`window.__skeet`, `__fruitVR`, `__zombie`) and what it exposes,
every tunable constant (UPPER_CASE = number, with the comment beside it and its line), URL switches, the named
sounds, the saved-data keys, the VRE engine parts used, the three.js objects, and the README's controls. Then read,
yourself:

- the README's **Play** section and newest **Versions** entries: the rules as the owner states them;
- the code around each constant the JSON lists (the round plan, spawning, hit test, scoring, end of round);
- the sound recipes (`sfx(name)` → `tone(...)`/`hiss(...)` frequencies and lengths), which port one to one.

The reader catches top-level constants only. Numbers written inline (Skeet's throw ranges `2.5 + rand*2.2`,
Fruit Slicer's swipe speed in `THR`) must be found by reading; put each in the plan.

## 2. Write PORT_PLAN.md first (and show it to the owner)

Put it in the Unreal project folder (or the work folder) before any C++. Sections, in this order:

1. **What it is**: the web game, its version, one paragraph of rules in plain words.
2. **Where it goes**: a new game inside HandGame (preferred: `EHandGame::<Name>`, the next number key, its own
   `<Name>Game.h/.cpp`, reusing `AHandInput`, `AHandHUD`, `PlayTone`), or a new project (only if the owner asks:
   copy HandGame's skeleton and rename the module everywhere: `.uproject` Modules, `*.Target.cs`, `Build.cs`,
   the `HANDGAME_API` macro).
3. **What changes because it is a flat screen with a webcam hand**, not a phone in a viewer: the view does not
   turn with the head; what aimed by head or finger now aims by the hand cursor; what fired by thumb or tap now
   fires by a deliberate pinch or a key. Say plainly what is lost (e.g. two-eyed view, lens fitting).
4. **The map**: a table from each web part to its Unreal part (scene objects → actors/props, gaze/head → camera,
   `VRE.hands` pinch → `AHandInput` OSC pinch, sounds → `PlayTone` recipes, HUD text → `AHandHUD`, rounds/scoring →
   game state, saved rounds → `USaveGame`/`Saved/`, test hook → console commands + automation tests). Use this
   skill's `references/concept-map.md`; it has the unit and axis conversion (metres → cm, −Z forward → +X forward,
   vertical → horizontal FOV).
5. **The numbers**: every constant, its web value and unit, its Unreal value and unit. Keep the feel numbers the
   same in degrees and seconds; convert only units.
6. **Sizes in degrees**: the checks from unreal-house-rules for the targets and words, with the arithmetic.
7. **Build steps**: each step leaves something that builds and runs (e.g. 1 spawn and fly, 2 aim and hit,
   3 round and score, 4 sounds and HUD, 5 saved best, 6 tests). Each names its files.
8. **How it will be checked**, and **what is not done / open questions** for the owner (at most three).

## 3. Build it, one step at a time

- **C++ like HandGame.** Spawn everything in code from `/Engine/BasicShapes`, colour through dynamic material
  instances, sounds through `PlayTone`, words through `AHandHUD`. No Blueprint assets, maps or imported art unless
  the owner asks. A new part is a new file pair, not more lines in `HandGameMode.cpp`.
- **When the editor is connected** (the unreal-setup skill; `/mcp` lists `unreal-mcp`): use Epic's unreal-mcp
  skill to read the level, run Live Coding after a C++ edit, and run automation tests. Save before bulk changes.
- **When it is not** (UE 5.2 has no MCP plugin): edit the files, then build:
  `"E:\UE_5.2\Engine\Build\BatchFiles\Build.bat" HandGameEditor Win64 Development -Project="%CD%\HandGame.uproject" -WaitMutex`
- Keep the web game's version beside the port's own: "port of Skeet VR v0.29" in the README and plan.
- Bump the project's version and README/CHANGELOG at each step (house rules).

## 4. Check it without a phone

In this order, and report each result line exactly:

1. **Build**: Build.bat must end with `Result: Succeeded`. Fix every warning you added.
2. **Automation tests** for the rules that can be checked by a machine: a round plan has the right count of
   singles and doubles, a shot inside the spread breaks a target and outside does not, a non-deliberate pinch does
   nothing, the score and end of round. Put them in `Source/HandGame/Tests/` (`IMPLEMENT_SIMPLE_AUTOMATION_TEST`,
   `WITH_DEV_AUTOMATION_TESTS`). Run them through the automation toolset over unreal-mcp when connected, or:
   `"E:\UE_5.2\Engine\Binaries\Win64\UnrealEditor-Cmd.exe" "%CD%\HandGame.uproject" -ExecCmds="Automation RunTests HandGame" -TestExit="Automation Test Queue Empty" -unattended -nopause -nullrhi -log`
3. **Run it**: `UnrealEditor.exe "%CD%\HandGame.uproject" -game -windowed -ResX=1600 -ResY=900`, with the
   tracker or with the console commands that stand in for the hand (`<Name>Hand 0.5 0.4`, `<Name>Pinch`), and
   `stat unit` for the frame time. Only the owner can run it on their PC with a real hand: say what to try.
4. **Grade it** with the grader's table (unreal-house-rules says how) before anything is pushed.

Never say it was tried in a headset, on a phone, or with a real hand unless the owner did it and said so. Write
"built and tested here with stand-in input; not yet tried by you" instead.

## Original work only

Port the owner's own games. Do not copy another studio's game, characters, art, levels or name; describe a look by
its qualities. Engine sample content (`/Engine/BasicShapes`) is fine.

## Files

- `scripts/read-web-game.cjs`: facts out of a web game repo, as JSON (reads only).
- `references/concept-map.md`: web engine ↔ Unreal, part by part, with units and axes.

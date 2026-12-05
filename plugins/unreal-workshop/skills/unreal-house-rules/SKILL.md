---
name: unreal-house-rules
description: tbirdpower3000's house rules (from VR-Portal's CLAUDE.md, the grader, art-director and feel-tuner) as they apply to Unreal Engine work - frame time first, the head aims and the hand gives orders, doubtful sightings do nothing, words and targets sized in degrees (with the Unreal arithmetic), easy on the body, plain public text, version and README/CHANGELOG every change, grade 85% before pushing, never claim a headset or phone test. Use before and after any change to the owner's Unreal projects (HandGame or a port), when sizing HUD text or targets, and before any commit or push there.
---

# Unreal house rules

The owner's rules were written for phone VR in the browser. They hold in Unreal too; this is what each one means
here. If the project's own `CLAUDE.md` says otherwise, it wins.

## 1. Smooth before sharp

- Budget: **16.7 ms a frame** (60 fps) on the owner's PC for a flat-screen game; **11.1 ms** (90 fps) if it ever
  runs in a headset. Measure with `stat unit` (Game, Draw, GPU) and `stat unitgraph`; for a hitch,
  `-trace=default` and Unreal Insights. Say the numbers, measured, not guessed.
- **No hitches:** nothing is loaded, created or compiled mid-play. `LoadObject` and mesh/material set-up happen in
  `BeginPlay` (as HandGame does); actors that come and go are pooled or few; no `NewObject` per frame; no
  synchronous file or socket work on the game thread beyond HandInput's non-blocking polls.
- Smoothing input beats sharp input: a jittery cursor is a bug even if it is "accurate".

## 2. The head aims; the hand gives orders and never holds the view

- Never tie the camera's rotation or position to the hand. On HandGame's flat screen the camera is fixed and the
  hand moves a cursor; in a headset the head moves the view and the hand only acts.
- **A false or doubtful sighting does nothing.** Act only on `OnPinchStart` with `bDeliberate == true`; while
  `!bHandVisible`, or `StatusProblem()` is not empty, hold (no shot, no drop, no pick) and say why on the HUD.
- Every action also has a key or click (the viewer's button rule), so a lost hand never blocks play.

## 3. Sizes in degrees

| Thing | At least |
|---|---|
| a word (letter height) | **2.3°** |
| a thing to pick or hit | **3°** across |

**In the world** (Unreal units are centimetres): size `s = 2 · d · tan(θ/2)`, angle `θ = 2 · atan(s / 2d)`, with
`d` the distance from the camera in cm. At HandGame's play plane (`PlaneX = 600`): a word ≥ 24.1 cm tall, a target
≥ 31.4 cm across (HandGame's cursor hit sphere, radius 18, is 3.4°: passes). A 1.6 m clay at 17 m is 5.4°.

**On the HUD** (Canvas pixels): `f = (ViewportWidth / 2) / tan(FOV / 2)` with Unreal's **horizontal** FOV, then
`pixels = 2 · f · tan(θ/2)`. HandGame (FOV 75, 1600 wide): f = 1042.6, a word ≥ 42 px, a target ≥ 55 px. Compute
from the live viewport size, not a fixed number.

**Flat screen, as the eye sees it:** in-game FOV is not the player's. For a monitor `W` cm wide seen from `D` cm,
the screen spans `2 · atan(W / 2D)` degrees; pixels per degree = screen pixels ÷ that. Use `AHandInput::DistanceCm`
(sent by HandTracker) for `D` when it is there; otherwise the farthest the owner plays from. Size for the larger
of the two answers.

## 4. Easy on the body

No raised arm held for long, no fast swipe required, nothing outside the reach the owner calibrated (`C` key,
`CalibratedCursor`). Keep targets where the clays/fruit are in the web game: within the comfortable box, not the
corners. No motion of the view the player did not make; no bright full-screen flashes; shake the thing hit, never
the camera.

## 5. Look (art-director, short)

One light from above; one look held everywhere (flat-shaded basic shapes are fine); five or six colours a game with
one accent for what matters; feedback for every action (flash, burst, a `PlayTone` sound). Cheap first: no extra
passes, dynamic shadows or big textures without measuring the frame time.

## 6. Feel numbers (feel-tuner, short)

Change one feel number at a time, by a step that can be felt (a quarter to a third), say which way and why, and
write what the owner said after trying it. Put feel numbers in one place (`static constexpr` at the top of the
game's file, or a config section) so they can be found.

## 7. Plain public text

READMEs and anything a player sees: plain, accurate, professional; no working notes, no tool names beyond the
credits, no private details, no claims of tests that did not happen.

## 8. Version and notes every change

- Bump the version each change: `ProjectVersion` in `Config/DefaultGame.ini`
  (`[/Script/EngineSettings.GeneralProjectSettings]`), shown on the HUD. HandGame has none yet: start at 0.1.0.
- Add a line to the README's version list (newest first) or `CHANGELOG.md`, with the date and what changed for the
  player.
- One part per file pair; split a file that has grown two jobs.

## 9. Grade before pushing (the 85% rule)

Use VR-Portal's `grader` skill table as it stands. In Unreal the checks are: **Build.bat ends `Result: Succeeded`**
and the project's automation tests pass (a red or unrun check is a hard stop). Score each line full / half / none
with one line of evidence; 85% or more and no hard stop may be pushed; below, it waits on a branch and the owner
gets two lines on what is missing. Anything only the owner can judge (feel, comfort, readability on their screen
or in a headset) gets at most half marks until they have tried it. Put the grade on the last line of the commit
message: `Grade: 90% (asked 20, safe 20, smooth 15, body 5, owner 10, clear 10, rules 5, house 5)`.

## 10. Never claim a test that did not happen

The test rig is this PC with stand-in input (console commands, automation tests). Never say a change was tried on
the phone, in a headset, or with the owner's hand unless the owner did it and said so.

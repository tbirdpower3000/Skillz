# vr-workshop

Tools for building and shipping the VR-Portal browser VR games: start a new game, add home tiles, test any game in gaze and hand mode, put 3D models in the viewer, roll a change across every game, and push safely, make game art the house way, and drive Copper Creek.

Part of the `tbird-plugins` marketplace.

## Skills

- `portal-tile`: Adds a new tile (a window the home provides, or a link to a web page) to the VR-Portal home screen, doing every file the checks expect.
- `cross-game-rollout`: Survey all of tbirdpower3000's VR game repos (VR-Portal engine, Skeet-Game, VR-FruitSlicer, Zombie-Siege-VR, planetary-atlas-v15mk2, Coastline-Challenge-VR) and print a status table plus the safe o...
- `vr-model-viewer`: Puts any 3D model into the VR Portal 3D viewer (tbirdpower3000/VR-Portal), so it can be seen in the phone viewer, turned, pulled apart, stepped through part by part and measured.
- `safe-push`: Publishes a finished change the owner's safe way - parse, build, the repo's own checks, version and records, grade, rebase onto other sessions' pushes, push as a command of its own, then wait for G...
- `vr-game-driver`: Runs, plays, tests and screenshots the owner's phone-VR games (Skeet VR, Fruit Slicer VR, Zombie Siege VR, any game on the VR-Portal engine) in gaze mode, hand mode and inside the VR Portal home, w...
- `new-vr-game`: Starts a brand-new browser VR game for tbirdpower3000's Cardboard set-up - one command makes a complete repo folder on the shared VR-Portal v1 engine (a small playable original scene, CLAUDE.md, RE...
- `asset-pipeline`: Make and replace game art in tbirdpower3000's VR projects the way Zombie Siege's zombies were done - block out a blocky stand-in model first (written as a short list of boxes, turned into a .glb by...
- `run-copper-creek`: Run, drive, time and screenshot Copper Creek (the third-person western in apps/frontier/).

## Install

```
/plugin marketplace add tbirdpower3000/skillz
/plugin install vr-workshop@tbird-plugins
```

Installed as a plugin, skills are namespaced, for example `/vr-workshop:portal-tile`.

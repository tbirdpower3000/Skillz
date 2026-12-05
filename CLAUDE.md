# skillz: tbirdpower3000's Claude skills and plugins

This repository is a Claude Code plugin marketplace named `tbird-plugins`. It holds every skill the owner uses
across the VR Portal games, the Unreal project and general work, grouped into plugins.

## Install (any Claude Code session or computer)

```
/plugin marketplace add tbirdpower3000/skillz
/plugin install everything@tbird-plugins
```

`everything` installs all the plugins below in one step. Each plugin can also be installed on its own, for example
`/plugin install vr-workshop@tbird-plugins`. In claude.ai, a skill is added by saving its `.skill` file to the profile.

## The skills

| Plugin | Skill | What it is for |
|---|---|---|
| vr-workshop | safe-push | Finish and publish a change in any repo: checks, version records, rebase, push, then GitHub's result |
| vr-workshop | new-vr-game | Start a complete new phone-VR game on the shared engine |
| vr-workshop | portal-tile | Add a tile to the VR Portal home screen |
| vr-workshop | vr-game-driver | One headless test player for every game, in gaze and hand mode |
| vr-workshop | cross-game-rollout | Make one change in every game, engine first |
| vr-workshop | vr-model-viewer | Put a 3D model (Blender, STL or a description) into the VR Portal 3D viewer |
| vr-workshop | asset-pipeline | Make and replace game art the house way: block-out models, FBX to GLB, inspect and pack |
| vr-workshop | run-copper-creek | Drive, time and screenshot the Copper Creek western |
| vr-bots | dispatcher, grader, ship-gate, qc-bot, soak-tester, hardware-meter, efficiency-bot, feel-tuner, game-design-bot, art-director, art-sheet, product-engineer-bot, phone-report, project-state, camera-handoff-bot | The VR Portal team of review and build bots (they also live in the VR-Portal repo) |
| research-bots | hand-control-research-bot, planetary-maps-bot, browser-science-fetch, fractal-symmetry-design-bot, builder-dev-bot | Research and design helpers |
| workspace | token-router | Sends each part of a job to the cheapest model likely to do it right; standard and turbo modes |
| workspace | project-assistant | Project board, session recaps, naming |
| workspace | big-artifact-patch | Safe edits to very large single-file pages |
| workspace | plugin-packer | Groups skills into these plugins, checks privacy, validates |
| writing | ai-slop-detector | Finds machine-sounding writing and rewrites it plainly, keeping every fact |
| home-help | manual-finder | Finds the manual for home and building equipment |
| unreal-workshop | unreal-setup | Connects Claude to a running Unreal Editor (on top of Epic's Unreal MCP plugin) |
| unreal-workshop | unreal-port | Turns a web phone-VR game into an Unreal C++ version |
| unreal-workshop | unreal-house-rules | The owner's rules applied to Unreal work |

## Working in this repository

- The owner is not a programmer: plain words, few questions, working results.
- Do not hand-edit the packed copies under `plugins/`. Change the source skill, then re-pack with the
  `plugin-packer` skill, which bumps only the plugins that changed, runs the privacy scan and `claude plugin validate`.
- A new skill: build it with the `skill-creator` skill, test it, then add it to the right plugin with `plugin-packer`
  (or a new plugin if nothing fits) and to the table above.
- Nothing private is ever published here: no e-mail addresses, keys, machine paths or session links. The packer's
  privacy scan must pass before every push.
- Public text is plain, accurate and professional (check it with `ai-slop-detector`). Never claim a phone or headset
  test that did not happen.
- Push with `safe-push`, as its own command, after the checks.

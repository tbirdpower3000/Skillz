# unreal-workshop

Work in Unreal Engine with Claude: connect Claude to a running Unreal Editor (on top of Epic's Unreal MCP plugin), port a web phone-VR game to Unreal C++, and the house rules for Unreal work.

Part of the `tbird-plugins` marketplace.

## Skills

- `unreal-setup`: Connects Claude Code to tbirdpower3000's running Unreal Editor, end to end - finds the .uproject and the engine (E:\UE_5.2, the Epic launcher's list, the registry), checks the engine really has Epi...
- `unreal-port`: Turns one of tbirdpower3000's web phone-VR games (Skeet VR, Fruit Slicer VR, Zombie Siege VR, or any game on the VR-Portal engine) into an Unreal Engine C++ game in the HandGame style - hand input ...
- `unreal-house-rules`: tbirdpower3000's house rules (from VR-Portal's CLAUDE.md, the grader, art-director and feel-tuner) as they apply to Unreal Engine work - frame time first, the head aims and the hand gives orders, d...

## Install

```
/plugin marketplace add tbirdpower3000/skillz
/plugin install unreal-workshop@tbird-plugins
```

Installed as a plugin, skills are namespaced, for example `/unreal-workshop:unreal-setup`.

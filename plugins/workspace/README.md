# workspace

Everyday workspace helpers: a token-saving task router (standard and turbo modes), a project assistant, a patcher for very large single-file pages, and a packer that groups skills into plugins.

Part of the `tbird-plugins` marketplace.

## Skills

- `token-router`: Splits a multi-step request and sends each step to the cheapest model likely to pass (Haiku ranks), checks the results and retries or escalates.
- `project-assistant`: Personal project assistant: keeps the user's project board (Tasks artifact) current, gives start/end-of-session recaps, keeps version/file/repo naming consistent, and routes work to their bots.
- `big-artifact-patch`: Use when editing a very large (multi-MB) single-file HTML page or artifact: anchor-checked patches, fast script syntax check, short smoke test, versioned backups, standalone rebuild, publish.
- `plugin-packer`: Gathers the owner's Claude skills, groups them into Claude Code plugins, and writes a validated, privacy-checked public marketplace folder (marketplace.json, one plugin per group, READMEs, LICENSE).

## Install

```
/plugin marketplace add tbirdpower3000/skillz
/plugin install workspace@tbird-plugins
```

Installed as a plugin, skills are namespaced, for example `/workspace:token-router`.

---
name: plugin-packer
description: Gathers the owner's Claude skills, groups them into Claude Code plugins, and writes a validated, privacy-checked public marketplace folder (marketplace.json, one plugin per group, READMEs, LICENSE). Use whenever the owner says "pack my skills", "make a plugin", "publish my skills", "update the marketplace", "add this skill to the plugins", or finishes a new skill that should be shared, even if they never say marketplace.
---

# plugin-packer

Turns loose skill folders into a public Claude Code marketplace that others install with two commands. The scripts do the copying, versioning and checking, so the result is the same every time and nothing private leaks. This skill never pushes anything.

Scripts live in this skill's scripts/ folder and need only Node 22. The `claude` CLI must be on PATH (or set `CLAUDE_BIN`) for validation.

## 1. Gather

Run `node scripts/collect.cjs <folder>...` on the places skills live (for example the personal skills folder, the repo's `.claude/skills`, and any new skill folders). Add `--json` for machine output. It lists each skill: name, one-line purpose, source path, file count, and flags duplicate names.

Decide what is eligible:
- Include only skills the owner made. In the personal skills folder, `manifest.json` has a `source` per skill; skip `anthropic` and `anthropic-example`. Skip third-party packs (for example the `founder-*` skills), and skills still being built.
- Repo skills are read only: never edit a source skill.
- Duplicate names: ask which source wins.

## 2. Propose groups

From what each skill does and which ones call or mention each other, propose plugins of 3 to 8 related skills. Good groups share an audience and a workflow (for example: tools for one repo, a bot team, research helpers, everyday helpers). Show the owner a short table: plugin name, one-sentence description, skills. Wait for a yes or edits.

A new skill that fits no group: suggest a new plugin for it rather than forcing it in. A skill that is not ready yet stays out until the owner says it is done; then add it to its group and re-pack.

Then write the groups file (see references/groups.example.json): JSON with `name` (marketplace), `owner` {name} only, `repo` (owner/repo used in install lines), and `plugins`: [{name, description, skills: [source folder paths], keywords?}]. Keep it outside the published folder, because it holds machine paths. Never put an email or other private detail in it.

## 3. Pack

`node scripts/pack.cjs --groups <groups.json> --out <marketplace folder>`

It does this, in order:
1. Copies each skill whole (scripts/, references/, evals/ kept; `NOTES-FOR-OWNER.md`, `.git`, `node_modules` skipped; `--drop-evals` removes evals).
2. Checks every SKILL.md frontmatter (name matches the folder, description present) and reports extra keys.
3. Rewrites machine paths and private claude.ai links in the copied `.md` files only (`$TMPDIR/x` becomes `$TMPDIR/x`, home paths become `~/`, private links are dropped) and lists each line it changed. If a finding is in a script or data file it is not rewritten; fix it in the copy by hand and tell the owner, or ask them to fix the source.
4. Writes `.claude-plugin/marketplace.json`, each plugin's `plugin.json` and README, the root README and an MIT LICENSE, and runs `git init` if needed.
5. Versions: each plugin starts at 1.0.0. A content hash per plugin is kept in `.pack-state.json` in the marketplace folder; when only one plugin's content changes, only that plugin gets a minor bump. Keep `.pack-state.json` in the repo, or every plugin restarts at 1.0.0.
6. Runs `scripts/privacy-scan.cjs` on the whole folder, then `claude plugin validate` on the marketplace and on each plugin.
7. Prints a plain summary. Versions are saved only if everything passed.

## 4. Check and report

If the run says FAILED, fix the named lines and run again. Report to the owner: each plugin with version and skill count, the validate lines, what privacy fixes were made in copies, and anything left out.

`node scripts/privacy-scan.cjs <folder>` can be run alone; it exits 1 and lists `file:line` for any email address, token or key-like string, absolute machine path (home or temp folders), or session URL. Links to the owner's own github.com or github.io pages are allowed. Do not weaken the patterns to make a run pass. A finding that is truly public (for example a font licence's own copyright e-mail) may be allowed by adding an exact, escaped regex to `privacyAllow` in the groups file, with a note why; tell the owner each one.

## 5. Ship

This skill stops at a local folder. To publish, use the safe-push skill or the repo's own rules, and let the owner create the GitHub repo. After a push, the install lines are in the root README: `/plugin marketplace add <owner>/<repo>` then `/plugin install <plugin>@<marketplace>`.

## Adding a skill later

Add its source path to the right group in the groups file (or a new plugin entry), run pack again: only that plugin's version moves.

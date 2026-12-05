---
name: safe-push
description: Publishes a finished change the owner's safe way - parse, build, the repo's own checks, version and records, grade, rebase onto other sessions' pushes, push as a command of its own, then wait for GitHub's green or red - stopping at the first failure. Use when the owner says "push it", "ship it", "put it live", "publish" or "is it up?", and whenever a change in one of the owner's repos is finished and about to be pushed. Use it instead of a bare `git push`.
---

# safe-push

The owner is not a programmer and tries everything on a phone. Every push to `main` reaches that phone in about ten
minutes **whether or not the checks pass**, so a bad push is not an inconvenience: it locks the owner out of the
home screen and every game on it. The recorded history is what this skill exists to stop: three times in two days
a chained command pushed past a failed check (once breaking the live home), six changes went red on GitHub only
after the push, and three collided with another session's push.

So the routine is always the same, always in separate steps, and it stops at the first one that fails.

## 1. Read the repo's own rules first. They win.

Read `CLAUDE.md` and `AGENTS.md` in the repo being pushed, if it has them (VR-Portal has both, Zombie-Siege-VR has
`CLAUDE.md`; the other games and the atlas follow VR-Portal's `CLAUDE.md`). Where they say something different from
this skill or its script, do what they say: they are newer and the owner changes them. If they ask for a check the
script does not run, give it to the script with `--check "<command>"` so it still stands in front of the push.

Things those rules ask for that only you can do, before the script is any use:

- **The bookkeeping.** Bump the version and write the records the repo's own rules ask for (the dry run names any
  that are missing). Public
  text stays plain and professional, and never says something was tested on a phone: the rig is a desktop browser
  with a stand-in hand.
- **A new check must be seen to fail without the fix.** Take the fix out, watch it fail, put it back.
- **Engine first, games second.** If a game needs something new from `v1/`, push VR-Portal, wait for its green
  result and its deploy, and only then push the game.
- **v1 only grows.** If the change alters what an existing part of `v1/` does or returns, stop: that is a hard stop.

## 2. Dry run

From the repo's top folder, run the script in this skill's `scripts/` folder:

```bash
node <this skill's scripts/ folder>/safe-push.cjs --dry-run
```

**Always start the script with the Bash tool's `run_in_background`**, the dry run and the real run alike. A full
VR-Portal run (the seven-minute set) plus the wait for GitHub can take longer than the ten minutes a foreground
command is allowed, and a command cut off by that limit tells you nothing. Wait for it to finish, then read its
output: the line that starts with `RESULT:` is the verdict, and the "In plain words" summary above it says which
step stopped and why. Never decide from a partial output that it passed.

It does every step except the push and the wait, and uncommitted work is allowed. Read the summary under
"In plain words". If it stopped, fix what it names and run it again. Do not work round a stop: no `--no-verify`,
no hand-typed `git push`, no editing the script to get past it. A check that could not run (a missing tool) counts
as red, exactly as in the grader's first hard stop; install what it names.

## 3. Grade, then commit

Grade the change with the repo's `grader` skill (`.claude/skills/grader/SKILL.md`; it lives in VR-Portal and
covers the games and the atlas too). The dry run's results are your evidence for "a check is red or was not run"
and for the housekeeping line. Grade the change as it is, not as intended.

- **85% or more and no hard stop:** commit everything (new files too) with the grade as the last line of text in
  the commit message, `Grade: 90% (asked 20, safe 20, …)`, and in `docs/notes.md` where the repo has one. Go to
  step 4. Do not ask the owner for permission; the grade is the permission.
- **Under 85%, or any hard stop:** it does not go to `main`. Put it on a branch (`git switch -c <short-name>`),
  commit it there (first `git fetch origin && git rebase origin/main`, because VR-Portal's ship-gate refuses a branch that is behind main), and run the script on that branch if the owner should be able to see it. Then tell the owner
  in two or three plain lines: the score, what is missing, and that nothing on the phone has changed.

The script enforces the part it can: on `main`, in a repo under the 85% rule, it refuses to push a commit with no
`Grade:` line or one under 85. It cannot judge the hard stops. That is your job, done honestly.

The grade must be the **last non-empty line** of the commit message. The only lines allowed after it are the
attribution trailers the session appends (`Co-Authored-By:`, `Claude-Session:`); anything else after it, a note
or another line of text, and the push is refused. The script finds the branch that goes live from `origin/HEAD`,
else from `git remote show origin`; if neither names it, it refuses rather than guess. Repos outside the 85% rule
are recognised by the script, which says so and skips that step.

## 4. The real run

```bash
node <this skill's scripts/ folder>/safe-push.cjs
```

Run it as one command by itself, in the background (`run_in_background`), and read the `RESULT:` line when it
ends. Never chain anything after it with `&&` or `;`, and never put a `git push` in the same command as a check: that is precisely how the home was broken. What it does, in order:

1. **Everything is committed.** Uncommitted or new, unadded files stop it, because GitHub would check something
   different from what was checked here (a forgotten new file in `v2/src/parts/` passes here and fails there).
2. **Pages and scripts parse.** Every page's inline `<script>` (as the browser reads it), every script file a page
   asks for is present, every `.js`/`.cjs`/`.mjs` (`node --check`; parts of a built file by `new Function`, as the
   build does), every `.json`. One stray `//` in one-line code has broken the live home before.
3. **Build**, where the repo has one and no ship-gate checks it (step 8). VR-Portal: `node scripts/build-v2.cjs`, then `--check`; if the build had to
   rewrite `v2/vr-engine.js` it stops so the result is committed with its sources. Other repos with a build: its
   own `--check` (`build()` in the script).
4. **The repo's checks.** Which ones, per repo, is decided in the script itself (`checkList()` in
   `scripts/safe-push.cjs`): for a game, the plays named in its own GitHub workflow, so here and GitHub run the
   same thing. It fails closed: a workflow that names nothing it can read, or a driver that is not there, is a
   stop, never "no checks"; hand the commands over with `--check` after reading the workflow.
5. **The version and its records agree** (`bookkeeping()` in the script says where each repo keeps them), and the
   version went up if the page or engine changed. In a repo that keeps a version, a version it cannot find is a stop.
6. **The grade is on the newest commit** (step 3).
7. **Fetch and rebase** onto the remote branch, because more than one session pushes to these repos. If the
   rebase brought anything in, steps 2 to 5 run again on the combined result (and the ship-gate runs after). If it cannot be rebased cleanly it
   undoes the rebase and stops (and if even the undo fails, it says plainly that the repo is half way through a
   rebase and how to recover); settle it by hand (in VR-Portal settle the sources and rebuild, never
   `v2/vr-engine.js` itself) and run again. It never force-pushes.
8. **The repo's own ship-gate**, where it has one (`.claude/skills/ship-gate/prepush.cjs`; VR-Portal from 2.87).
   It is a required step: the script runs it on the final, rebased result, and anything but `PASS` (a `REFUSED`,
   no answer, a gate deleted by the change) stops the push. The script does not duplicate what the gate checks
   (the build `--check`, the quick set, the version in the home, `cell.json`, the README's status line and the
   changelog, the grade in the notes, private details, uncommitted work, main having moved); it keeps only what
   the gate does not do: which further tests the change calls for, parsing every page and script, the version
   having gone up and the README's recent versions, the grade on the commit, the rebase and re-check, the push
   and the GitHub wait. Do not also run the gate by hand before the script, and never push round a `REFUSED`.
   In a dry run with uncommitted work, only the gate's "uncommitted" and "main has moved" refusals are let
   through. Repos without a ship-gate keep the steps above in its place.
9. **Push**, as its own command, only if everything above passed.
10. **Wait for GitHub's check run on that exact commit** (`gh run list --commit`, `gh run watch`) and report it.

Things the script cannot do, and prints under "Still for you to do" when they apply:

- `v1/` changed: each game's driver must also pass in gaze and hand modes against this engine. The games' drivers
  use this checkout when it sits beside the game as `../vr-portal`. Run them, or hand them over with `--check`.
- The games' drivers and VR-Portal's tests need Playwright and Chromium, and take three.js from npm the first time.

## 5. Tell the owner, in plain words

Use the script's `RESULT:` line; do not soften it or round it up.

- **PUSHED, AND GREEN:** say what changed in one or two plain sentences, the new version, that GitHub's checks
  passed, and that it reaches the phone in about ten minutes. Never say it was tested on a phone.
- **PUSHED, AND RED** (exit code 2): this is live and may be broken. Fix it or revert it **at once**
  (`git revert <commit>`, then this script again; the summary prints the command that shows the failing step),
  and tell the owner what happened and what the phone shows now. Do not start other work first.
- **PUSHED, RESULT NOT KNOWN** (exit code 3: `gh` not signed in, or no run appeared): the job is not finished.
  Read the result another way (the Actions page it prints, or `--wait-only` later) before calling it done.
- **PUSHED, check run skipped:** the remote is not GitHub, or the repo has no checks there
  . Say so plainly rather than calling it green.
- **NOT PUSHED** (exit code 1): nothing reached GitHub or the phone. Fix and run again, or, if it cannot be fixed
  now, leave it on a branch and tell the owner what is missing.

## Options

- `--dry-run` everything except the push and the wait.
- `--wait-only` only read GitHub's result for the commit that is checked out (after a timeout, or to re-check).
- `--repo DIR` work in another folder. `--full` VR-Portal's full set here as well.
- `--check "CMD"` an extra check, repeatable; it runs with the others and a failure stops the push.

## After the owner confirms something on the phone

Not part of the push, but it is the other half of "always a state to go back to" in VR-Portal's `CLAUDE.md`
(steps 6 and 8): tag it `phone-ok-YYYY-MM-DD` in each repo, and in VR-Portal keep the version with
`node scripts/keep-version.cjs`.

---
name: "token-router"
description: "Splits a multi-step request and sends each step to the cheapest model likely to pass (Haiku ranks), checks the results and retries or escalates. Two modes: standard (one pass) for clear jobs, and turbo (cheap scouts, one Fable interpreter, cheap builders, two validators) for big, multi-part or unfamiliar jobs; it picks the mode itself. Use for multi-step builds, research or writing jobs, and whenever the user says token router, turbo or quick."
---

# Token Router

Goal: finish the user's work as fast and as cheaply (in plan usage) as possible by giving each piece of a task to the cheapest model that is likely to get it right on the first try, checking it cheaply, and only escalating when needed.

It has two modes (see "Modes"): **standard**, one pass, and **turbo**, two passes with one expensive interpreter in the middle.

The Project DNA below is the single source of truth. If anything in the rest of this file conflicts with the DNA, the DNA wins.

---

## Project DNA

**Version:** 2.0 (2026-12-02)

### Settings
| Setting | Value | Meaning |
|---|---|---|
| ranker_model | haiku | Model that splits and ranks the prompt |
| ranker_escalation | sonnet | Takes over splitting only when Haiku flags the prompt as unclear or very complex |
| default_tier | sonnet | Used when a step's difficulty is uncertain |
| enabled_tiers | haiku, sonnet, opus | Tiers the router may assign |
| fable_enabled | false | Fable is used only if true, or if the user asks for it on a task |
| mode | auto | auto picks standard or turbo (see Modes); the user can force it by saying "turbo" or "quick" |
| interpreter_model | fable | Turbo only: reads all scout reports and writes the build cards, one call per round |
| validator_b | sonnet | Turbo only: final independent check against the ranker's untouched copy of the request |
| turbo_max_rounds | 3 | Turbo only: interpreter rounds (first plan + 2 repairs) |
| fable_builds | ask | Turbo only: a Fable builder needs the user's OK; Fable stays mainly the interpreter |
| fable_fallback | opus | Whenever a Fable call can't run (usage limit, outage, refused or unavailable model), that call goes to Opus at once, without asking |
| skip_router_for_one_step | true | Single-step requests are answered directly, no split |
| retries_same_tier | 1 | Retries at the same tier before moving up |
| max_attempts_per_step | 3 | Hard cap; after this, stop and report to the user |
| final_check | true | Check the combined result once after all steps pass |
| visual_check | true | Visual steps (icons, art, UI, charts) must be rendered and looked at, at their smallest real size, before they can pass |
| imagineer | true | Fable reviews finished creative steps at C and sends upgrade notes to D |
| imagineer_model | fable (opus if fable can't be reached) | Reviews only; never builds |
| imagineer_trigger | every art/visual, UI or design step | Also any step when the user says "imagineer" |
| imagineer_upgrades | 1 pass per step | The upgrade is built once at the step's own tier; the passing original is kept if the upgrade does worse |
| imagineer_cost_cap | no pricier tier without OK | If an upgrade note needs a pricier model than the step used, show it and wait for the user's OK |
| brief_writer | fable (opus if fable can't be reached) | Writes every step's brief, in one call per run, right after ranking |
| brief_format | step card | Compact fixed fields instead of prose (see "Step cards") |
| brief_writer_skip | one-step plans, or plans where every step is on haiku | A Fable call costs more than it saves there; the main chat writes the cards itself |
| pass_grade | 85 | Every step's output must score at least this (out of 100) to pass, whichever model made it |
| count_prework | true | Exploration the main chat does before routing gets its own receipt and log row |
| receipt | true | Show the per-step receipt at the end |
| log | true | Record every step (model + task) in the usage log |
| log_location | Sheets artifact "Token Router Log"; in a repo, TOKEN_ROUTER_LOG.md at the repo root | Where the log lives |
| priority | speed + efficiency | Pick the cheapest model likely to pass first try, not the absolute cheapest |

### Tier guide
| Tier | Give it |
|---|---|
| haiku | Lookups, search, listing, formatting, renaming, small edits, summaries, simple checklists |
| sonnet | Most coding, standard features, research synthesis, licence/source checks, writing drafts |
| opus | Architecture, tricky bugs, changes across many files, long multi-part reasoning, anything sonnet failed |
| fable | Hardest novel problems, or after opus fails (only when fable_enabled or the user asks); falls back to `fable_fallback` when it can't be reached |

### Grade rubric (out of 100)
| Part | Points | Full marks when |
|---|---|---|
| Done means | 40 | Every condition in the step's done-means line is met |
| Correct | 25 | Its checks pass: runs, tests pass, renders right, facts match sources |
| On request | 15 | Does what was asked and follows the project's own rules |
| Safe | 10 | Changes nothing it wasn't asked to touch |
| Clear and lean | 10 | No padding, no extra work, easy for the next step to use |

A failed mechanical or visual check, or any unmet done-means condition, makes the step a fail whatever its score. If the project has its own grader (for example a grader skill in the repo), use it in place of this rubric, with the same pass mark.

### Design decisions (why)
- The ranker runs on the fastest, cheapest model because ranking and splitting is sorting work.
- Retries are the biggest waste of time, so a failed step gets one retry and then moves up a tier.
- Checks run cheapest first: mechanical checks are nearly free; model review is the last resort.
- Each step carries its own "done means" line so only the failing step is redone, never the whole job.
- One-step requests skip the router: splitting them costs more than it saves.
- This fits into the user's existing QC step (User and Claude, then agents, then bots, with QC checking) rather than replacing it.
- Out of scope: API billing and dollar tracking.
- Turbo: the expensive model thinking once, with every fact in front of it, beats it thinking several times with half of them; cheap scouts gather, cheap builders build.
- Turbo: the final validator gets the request straight from the ranker, so a misreading by the interpreter cannot pass its own work.
- Models can only read words, so "more efficient than language" means fewer, denser words: fixed fields, no padding. Compression stops where a builder could misread it, because one retry costs more than every word saved.

### Changelog
- 2.0 (2026-12-02): merged Token Router Turbo in as a second mode, from the owner's sketch "Token efficiency with better work" (User, Ranker, first-pass models, Fable/Opus Interpreter, second-pass models, two Validators, ranker line to the last validator). Auto mode picks it for big or unfamiliar jobs.
- 1.7 (2026-12-02): any Fable call that can't run (usage limit, outage, refused) now goes straight to Opus without asking, for building steps too, not only briefs and the imagineer; the receipt and log say so.
- 1.6 (2026-12-01): Fable writes every step's brief in one call per run, as compact step cards instead of prose, so cheaper models get sharper instructions in fewer words.
- 1.5 (2026-12-01): moved the Fable imagineer from planning (B) to reviewing (C). It now reviews every creative step after it passes, sends upgrade notes to D for one upgrade pass, and keeps the original if the upgrade does worse. Upgrades that need a pricier model wait for the user's OK.
- 1.4 (2026-12-01): added the Fable imagineer, which reads the ranker's plan for creative work and upgrades it from routine to awe-inspiring before any steps run.
- 1.3 (2026-12-01): every step must score at least 85% on the grade rubric to pass; grades go in the receipt and in the log's Grade column; the log Sheet has a "Model mix" chart that updates itself.
- 1.2 (2026-12-01): after the first real run (VR-Portal icons): visual steps must pass a render check in their own step; pre-routing exploration is counted in the receipt and log; added the art/visual task type.
- 1.1 (2026-12-01): added the usage log, which records the model used for each task, so tier choices can be tuned from real data.
- 1.0 (2026-12-01): first version, from the user's hand-drawn "Token Efficiency" chart (A user, B ranker, models 1-4, C validity check, D reprompter).

---

## Updating the DNA

When the user asks to change router behaviour ("set retries to 2", "turn Fable on", "send licence checks to Haiku"):
1. Change only the relevant row(s) in the Project DNA.
2. Bump the version (minor for setting tweaks, major for a change to the flow).
3. Add one changelog line saying what changed and why.
4. If the change contradicts a design decision, point that out in one line and ask before applying it.

---

## Modes

Pick once, at intake, and say it in one line ("Token router: turbo, because ..."):
- **quick / skip**: one step, or the user said "just do it": no router.
- **standard** (the flow below, A-D): the job's steps are clear and each can be briefed without exploring first.
- **turbo** ("Turbo mode", further down): the job is big, multi-part, creative or unfamiliar, so a one-pass plan would have to guess (a feature across several files, research-and-build, a port, a redesign). Turbo costs one interpreter call per round plus the scouts, so never use it for a two-step job.
The user's word wins: "turbo" forces turbo, "quick" forces standard.

## The flow (standard mode)

### A. Intake
- If the request is one step and `skip_router_for_one_step` is true, just do it. Don't announce the router.
- Otherwise make sure there is a "done means" line: 1-3 checkable conditions. If the user didn't give one, write it yourself and show it in one line so they can correct it.

### B. Split and rank (runs on ranker_model)
Spawn a helper agent on `ranker_model` with this brief, filled in:

```
Split this request into the smallest set of steps that can each be done and checked on their own.
If it is really one step, return one step. For each step give:
- id, a short task description
- depends_on: ids whose output it needs (empty if none)
- tier: cheapest of [enabled tiers] likely to pass on the first try, using this guide: [tier guide]
- done_means: 1-2 checkable conditions
- check_type: mechanical (runs/tests/file opens/count) | checklist | review
If the request is unclear or very complex, return only: ESCALATE and the reason.
Request: [user request]
Overall done means: [done means line]
```

If it returns ESCALATE, rerun the same brief on `ranker_escalation`. Sanity-check the plan yourself: merge steps that are too small to be worth a separate call, and never assign a tier that isn't enabled.

### B2. Step briefs (runs on brief_writer)
Unless `brief_writer_skip` applies, spawn one helper on `brief_writer` with the request, the overall done-means line, the ranked plan and the project's rules. It returns one step card per step, all in one reply. Brief it like this:

```
Write one step card per step so the assigned model can do it right on the first try with the fewest words.
Use only the step-card fields. Be concrete: exact files, names, sizes, values. No greetings, no explanations, no repetition.
Put each thing once: if two steps share context, put it in the step that produces it and reference it with in:.
Keep every done-means condition, word for word, in must:.
```

Check each card before use: every field the format requires is there, `must:` holds the step's done-means unchanged, and nothing in it asks for what the request or project rules forbid. Fix small gaps yourself; if a card is unusable, fall back to writing that card yourself.

#### Step cards
A step card is a short block of fixed fields, one per line. Builders are told once, at the top of their brief, that this is the format.

```
id:     s2
do:     one line, imperative; the whole task
in:     inputs (files, outputs of other steps by id, e.g. s1.out)
out:    exactly what to return or write, and where
must:   done-means conditions, word for word; [a; b; c]
style:  only if it matters (look, tone, code conventions)
avoid:  known traps or things not to touch
notes:  anything else the builder truly needs; omit if empty
```

Rules: leave out any empty field except `id`, `do`, `out` and `must`; use plain words, not invented codes or abbreviations the builder would have to guess; units and numbers written in full (24 px, not "sm").

### Run the steps
- Spawn one helper agent per step on its assigned tier (use the model option of the agent tool).
- Run steps with no unmet dependencies at the same time; run dependent steps after their inputs are ready.
- Give each helper only what it needs: its step card and the outputs of the steps it depends on. Don't send the whole conversation, because extra context is wasted tokens.
- On a retry from D, edit the card (add to `avoid:` or `notes:`) rather than writing a new prose brief.

### C. Check (cheapest first)
For each step:
0. **Visual steps** (icons, art, UI, charts, diagrams), when `visual_check` is true: render the output and look at it at its smallest real size (for icons, the smallest size they'll be shown at, on their real background). A file that parses but looks broken is a fail. Don't pass a visual step on structure alone and leave it for a later step to catch.
1. Mechanical check if possible: run the code, run the tests, open the file, count the items. Done yourself, no model call.
2. Otherwise a checklist against the step's done-means line.
3. A model review only if 1 and 2 can't decide. Use the cheapest tier able to judge it, which is usually the same tier as the step or one below.

### Grade
After the checks, score the step on the grade rubric. Fill in what the checks already prove yourself. Where judgment is needed, have a helper that did not make the output grade it, on the cheapest tier able to judge (Haiku for lookups and simple edits, Sonnet for code, visuals and writing). Give the grade a one-line reason for every part that lost points. A score under `pass_grade` is a fail and goes to D, with the lost points telling the reprompter what to fix.

### C2. Imagineer review (runs on imagineer_model)
If `imagineer` is true, every art/visual, UI or design step (and any step, when the user said "imagineer") gets a Fable review, but only after it has passed its checks and its grade, so Fable never spends time on broken work.

Spawn one helper on `imagineer_model` with the step's output (for visual work, the rendered images at real size), its done-means line, the overall request and the project's own rules (house rules, style guide or art-director notes, if the project has them). Brief it like this:

```
You are an imagineer reviewing finished work. Ask: is this routine, or does it inspire awe?
If it already inspires awe, say so in one line and stop.
Otherwise give 1-3 concrete upgrade notes: a surprising idea, a moment of delight, a stronger visual story, a detail people remember.
Rules for notes:
- Each note must keep every condition in the done-means line; it may add, never drop or weaken one.
- Stay inside the project's rules and the request: no new libraries or tools, nothing pushed live, nothing outside the files the step touches, unless the request allows it.
- Each note must be buildable by the model that made the step. Mark any note that would need a stronger model.
- Be specific enough that the builder can act without asking.
```

Then:
- **No notes:** the step is done.
- **Notes:** send them to D as one upgrade pass at the step's own tier. The upgraded version goes through the checks and the grade again. Keep whichever version scores higher; if the upgrade fails or scores lower, keep the passing original and say so. Fable doesn't review the upgrade again: one Fable review per step.
- **Cost cap:** if a note is marked as needing a stronger model, don't build it yet. Show the user the note, which model it needs and what it would add, and wait for their OK. Build the other notes meanwhile.
- Fable never builds anything itself.
- Tell the user in one line per step what the imagineer changed. The user can say "skip the imagineer" to turn it off for the run.
- In the receipt and log, the review is its own row (task type: imagineer, model: Fable).

### D. Reprompt
**Fable unavailable.** If a call on Fable fails because Fable can't be reached (a usage limit such as "You've hit your Fable limit", an outage, a refused or unavailable model), that is not a prompt or capability problem and does not use up an attempt. Run the same card at once on `fable_fallback`, without asking the user and without waiting for the limit to reset. If the Fable helper saved work before it stopped, tell the fallback helper where it is so it continues rather than restarts. Say it in one line ("Fable was at its limit, so Opus did step s3"), and in the log put `fable` under "Escalated from" with the note "fable unavailable". Use Fable again on the next run as normal.

When a step fails, decide why before retrying:
- **Prompt problem** (missing info, ambiguous instruction): rewrite the brief and retry at the same tier, up to `retries_same_tier`.
- **Capability problem** (the model wasn't capable enough): move up one enabled tier.
- After `max_attempts_per_step`, stop. Tell the user what was tried, what failed and what you'd suggest. Don't keep looping.
Redo only the failing step and anything that depends on it.

### Combine and final check
When every step passes, assemble the result and, if `final_check` is true, check the whole thing once against the overall done-means line (pieces can each pass and still not fit together). If it fails, treat the step at fault as failed and go back to D.

### Receipt
If `receipt` is true, end with a compact table:

| Step | Model | Grade | Result | Attempts |
|---|---|---|---|---|

followed by one line naming anything escalated and why. Report only what actually happened.

If `count_prework` is true and the main chat read files, searched or explored before routing, add a first row "Pre-routing exploration" with the main chat's model, so the receipt doesn't understate the work. If you can't tell how much it was, say "not measured" rather than guessing.

### Usage log
If `log` is true, after every routed run add one row per step to the log, plus one row for the ranker call:

| Date | Project | Task (short) | Step | Task type | Model | Result | Attempts | Escalated from | Note | Grade |
|---|---|---|---|---|---|---|---|---|---|---|

- **Grade** is the final attempt's score as a number (for example 91). Leave it blank for a step that was never graded, and never fill one in afterwards.

- **Task type** uses a small fixed set so rows can be compared: pre-routing, rank/split, briefs, imagineer, scout, interpret, validate-b, lookup, research, licence/source check, code, bugfix, writing, art/visual, review/check.
- **Model** is the model that actually produced the passing (or final) result. If a step escalated, fill "Escalated from" with the earlier tier(s).
- **Project** is the project the work belongs to (atlas, atom visualizer, and so on), or "general".
- Log only what actually ran. Steps that were planned but never ran don't get rows.

Where to write it:
1. In the Claude app, use the Sheets artifact titled "Token Router Log". Find it by listing artifacts; if it doesn't exist, create it from the Sheets type with the columns above, and say once that you created it.
2. In Claude Code inside a repo, append to `TOKEN_ROUTER_LOG.md` at the repo root as a Markdown table, creating it with the header row if needed.
3. If neither is reachable, print the rows under the receipt so the user can paste them in, and say the log wasn't written.

The Sheet's "Model mix" tab counts the Log rows by task type and model, and its chart redraws by itself. If you log a task type that has no row there, add the row (same formulas as the rows above it) so the chart includes it.

When the user asks how the router is doing, read the log and report, per task type, which model handled it, the pass rate and the escalation rate. Suggest tier-guide changes where the data shows a cheaper model passing reliably or a tier often failing, then apply them through "Updating the DNA" once the user agrees.

---

## Turbo mode

```
User -> Ranker --(steps)--> Scouts (first pass) ----> Interpreter ----> Builders (second pass) --> Validator A
          |                  haiku/sonnet/opus/fable   (fable, or opus)   haiku/sonnet/opus/fable        |
          |                                                ^                                            v
          +----------- original request + done-means -------|----------------------------------> Validator B
                                                           +---------------- fails, with reasons -------+
```

Everything in standard mode still applies (done-means, step cards, grade rubric, pass_grade, fable_fallback, receipt, log, honesty rules) except where this section says otherwise. In turbo the interpreter writes the cards, so `brief_writer` is not called separately.

**T1. Ranker (ranker_model).** Brief it as in B, plus: mark each piece **scout** (find, read, measure, compare, draft options) or **build** (write or change the real thing). Keep the user's request and the ranker's output word for word; they go to Validator B untouched.

**T2. Scouts.** Send each scout piece to its tier as a step card whose `out:` is a short report: facts with file:line or links, numbers, options with trade-offs, open questions. Scouts change nothing in the project. Run them in parallel. Mechanical scouting (file lists, searches, running an existing test) is done by the main chat, not a model.

**T3. Interpreter (interpreter_model; fable_fallback when Fable can't be reached).** One call. Give it the request, the done-means, the ranker's plan, every scout report and the project's rules. It returns: decisions (one line each where scouts disagreed or the request was open, with the reason); build cards in step-card format, each with its tier (the cheapest that can build it now the thinking is done) and depends_on; risks for the validators; and anything only the user can decide, as one short question list. If there are questions, ask the user before building. Check the cards as in B2. A Fable builder needs the user's OK (`fable_builds`).

**T4. Builders.** Run the build cards at their tiers, independent cards in parallel, each with only its card and its inputs.

**T5. Validators.**
- **Validator A, per card, cheapest first:** the checks in C (mechanical, visual at real size, then a checklist), then the grade.
- **Validator B, once, on the whole result** (`validator_b`, a model that built none of it): given only the ranker's untouched copy of the request and done-means plus the result. Does it do what the user asked, not just what the cards said? Score out of 100. The imagineer (C2) reviews creative cards after Validator A, as in standard mode.

**T6. Repair rounds.** Failures go back to the interpreter with the validators' reasons, not straight to a builder: it knows why the card was written that way. It rewrites only the failing cards (or adds one) and says why; T4-T5 run again for those and anything depending on them. A capability failure may move a card up one tier. After `turbo_max_rounds`, stop and report what was tried, what still fails and what you suggest.

**T7. Receipt and log** as standard, with task types `scout`, `interpret` (one row per round), `validate-b`, and one line saying "Interpreter on Fable" or "Interpreter on Opus (Fable unavailable)".

## When helper agents aren't available
In a plain chat with no agent tool, the router can't switch models by itself. Do the split and rank anyway, do the steps in order in the current chat, keep the checks and the retry cap, and in the receipt say which model each step would have gone to, so the user can switch models manually for heavy steps.

## Honesty rules
- Never mark a step passed without running its check.
- Never write a log row for something that didn't run, and never adjust a logged result after the fact.
- If a check couldn't be run (no way to execute code, say), mark it "unchecked" rather than passed.
- The main chat still runs on whichever model the user selected; if they ask why savings are small, explain that and suggest running the main chat on Sonnet.
---
name: ai-slop-detector
description: "Finds and removes the patterns that make text read as machine-written (\"AI slop\": stock words like delve and seamless, \"It's not X, it's Y\", reflexive lists of three, em-dash overuse, filler openers and closers, bold and bullet overload) and rewrites it plain, specific and in the author's voice, keeping every fact. Use whenever the user says \"make this not sound like AI\", \"de-slop\", \"humanize this\", \"this reads like ChatGPT\", or asks to review, polish or proof a README, blog post, email, release note, app-store text or web page before publishing. Also use before finishing any public-facing text in the owner's repos (README, docs, PRIVACY, comments), because their rule is plain, accurate, professional public text. Scores text 0-100 with a bundled scanner."
---

# AI slop detector and plain-writing editor

This skill is a writing-quality editor. It is not a way to beat AI detectors. Detectors are unreliable: they flag careful human writing and miss edited machine writing, so never promise a text will "pass" one. The goal is text that is plain, specific and sounds like a careful person wrote it, because that is better writing whoever or whatever produced the first draft.

## Hard rules

- Never invent facts, numbers, quotes, testimonials or personal anecdotes to make text sound human or specific. If a vague claim has no evidence in the source, cut it or ask the owner for the fact.
- Keep every real fact, name, number, version, link and instruction. Rewriting changes the wording, not the content.
- Never remove or soften required disclosures: privacy statements, safety warnings, licences, "not affiliated with", AI-use disclosures, legal text. Leave quotes, legal text, code, identifiers and proper names exactly as they are.
- Keep the author's own voice and the project's rules (read the repo's CLAUDE.md first; it wins over this skill). Do not flatten a distinctive voice into generic prose.
- For code files: edit comments and docs only, never identifiers, strings that users see, or behaviour.
- Do not add content. Rewriting should usually make the text shorter.

## Workflow

1. **Find the text and the rules.** Identify the file(s). If they live in a repo, read its CLAUDE.md and any style notes. Note the intended reader (player, parent, contributor).
2. **Scan.** Run this skill's scripts/ scanner:
   `node <skill>/scripts/slop-scan.cjs path/to/file.md`
   It prints a 0-100 score (100 is plain), then each finding with line number, pattern name and a one-line fix. Add `--json` for machine output. For several files, loop over them. Read the first scan's list as a guide, not a verdict.
3. **Judge the findings.** Read the surrounding text for each one. Drop false positives (a technical sense of "robust", a quoted phrase, a label like "Note:"). The scanner is a checklist; you are the editor. See this skill's references/patterns.md for what each pattern means and its fix.
4. **Rewrite in place** (or write a new file if the owner asked to keep the original), following the fixes below.
5. **Rescan.** Run the scanner again on the result. Repeat step 4 once if clear patterns remain, but stop chasing 100: some hits are legitimate.
6. **Check facts.** Compare the old and new text and confirm every fact survived and nothing was added. Check numbers, names, links and warnings one by one.
7. **Report to the owner** (see the format below).

## How to rewrite

Work from the meaning, not from the sentence. Ask what the reader needs, then say it.

- **Open with the thing itself.** First sentence: what it is, who it is for, or what happened. Delete scene-setting like "In today's world".
- **Use plain verbs.** `use` not `leverage`, `show` not `showcase`, `start` not `embark`, `help` not `empower`, `to` not `in order to`, `because` not `due to the fact that`.
- **Use concrete nouns and numbers from the source.** Replace "a wide range of devices" with the devices named in the source. Do not make up numbers; if the source has none, drop the claim.
- **Say it once.** Delete paragraph-ending recaps, "In conclusion", and "I hope this helps". End where the content ends, or on a real next step (a link, a command).
- **Replace contrast frames.** "It's not just X, it's Y" becomes the plain claim Y with its evidence.
- **Break the rhythm of threes.** Keep the items you can back up. Two good ones beat three with a filler.
- **Vary sentence length.** Put a short sentence beside a long one. Merge some, split others. Start some sentences with a condition or an object. Do not pad to make a sentence longer; length should come from content.
- **Cut hedges and intensifiers.** Remove "arguably", "essentially", "very", "incredibly". If the doubt is real, state the condition.
- **Format less.** Prefer sentences to bullets for connected points. Keep lists for steps and parallel items. Bold only UI labels and the one warning that matters. No emoji bullets. No headings on a text under about 300 words. Sentence case headings; no "Catchy: Subtitle" form.
- **Go easy on dashes.** One em dash per few hundred words at most; use full stops, commas or colons.
- **Keep the author's quirks.** Contractions, short asides, spelling variety, domain terms and a direct tone are fine. Do not "fix" them.

## Context rules

- A word is slop only when it carries no meaning here. "Robust" in a statistics sense, "leverage" in finance, "unlock the bootloader", "landscape mode" and "foster care" are fine. Use judgement and mention overrides to the owner.
- Reference material (glossaries, changelogs, tables, API docs) can be list-heavy by nature. Do not rewrite it into paragraphs.
- Text in a language other than English: say the scanner does not support it and edit by the same principles only if the owner asks.

## Report format

Show the owner, in plain language:

1. Score before and after, for example "41 to 88".
2. A short diff summary: 3 to 6 bullets of the biggest changes (what pattern, how many times, example before and after).
3. Anything cut because it could not be backed up (for example "removed the claim 'studies show 40%': no source").
4. Anything the scanner flagged that you left alone, and why.
5. Anything you need from the owner (a real figure, a missing fact).

Never claim the text "passes AI detectors" or "is undetectable". Say what you changed and that it reads plainer.

## Gating a push

`node <skill>/scripts/slop-scan.cjs README.md --min 80` exits 1 if the score is below 80, so it can run in a pre-push check. Choose the threshold from the file's current score; a score under 40 means heavy slop, 40 to 75 means noticeable patterns, above 85 is normally fine. Very short texts (under 40 words) give unreliable scores; the scanner says so.

## Scanner usage

```
node scripts/slop-scan.cjs <file|-> [--json] [--min N]
```
Reads .md, .txt and .html. Skips fenced code, inline code, link targets, URLs, front matter, short double-quoted spans and HTML scripts. Use `-` to read stdin. Exit codes: 0 fine, 1 below `--min`, 2 cannot read the file.

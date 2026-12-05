# Slop patterns, with examples and fixes

Each family lists what the scanner looks for (the `pattern` name in its output), a typical example, and the fix. Weights are points per hit; the score is 100 minus 3 times the weighted hits per 100 words. A single hit means little. A cluster means the text was written on autopilot.

Examples are written in code spans so the scanner skips them when it reads this file.

## 1. Stock vocabulary (`stock-vocab`, weight 2)
Words that models reach for because they sound important, not because they say anything.
- Words: `delve`, `tapestry`, `testament`, `seamless(ly)`, `robust`, `leverage`, `elevate`, `unlock` (potential, power), `realm`, `navigate the complexities`, `ever-evolving`, `bustling`, `vibrant` (community), `crucial`, `pivotal`, `foster`, `embark`, `intricate`, `meticulous`, `holistic`, `synergy`, `empower`, `streamline`, `harness the power`, `showcase`, `underscore`, `cutting-edge`, `game-changer`, `cornerstone`, `beacon`, `plethora`, `myriad`, `multifaceted`.
- Example: `We leverage a robust, seamless pipeline.`
- Fix: say what the thing does. `The build runs in 40 seconds and keeps going if one test fails.`
- Not flagged: `robust` near statistics words, `leverage` near finance words, `unlock the bootloader`, `foster care`, `landscape mode`, capitalised proper names such as a game called Realm. The scanner checks a window of about 70 characters around the word. It cannot know every technical sense, so check each hit.

## 2. Stock openers (`stock-opener`, weight 3)
- `In today's fast-paced digital world, ...`, `Ever wondered ...?`, `Look no further`, `Imagine a world where ...`, `Whether you're a beginner or a pro`, `Let's dive in`, `Welcome to the world of ...`.
- Fix: open with the thing itself. `Skeet VR is a clay-shooting game for a phone in a Cardboard viewer.`

## 3. Stock closers (`stock-closer`, weight 2.5)
- `In conclusion,`, `In summary,`, `Ultimately,`, `Overall,`, `At the end of the day`, `I hope this helps`, `Feel free to reach out`, `Stay tuned`, `The possibilities are endless`.
- Fix: stop when the content stops. If the reader needs a next step, give a link, command or address.

## 4. "It's not X, it's Y" (`not-x-but-y`, `drumroll-fragments`, weight 3 to 3.5)
- `It's not just a game, it's a journey.` `Not only fast but also reliable.` `More than just a viewer.` `No lag. No setup. Just play.`
- Fix: state the true claim once, with evidence. `It runs at 60 frames per second and needs no install.`
- Real corrections are fine: `The bug is not in the parser, it is in the lexer` is a diagnosis, not a slogan. The test is whether anyone ever claimed X.

## 5. Reflexive groups of three (`triplet`, weight 1.5)
- `fast, reliable, and scalable`, `accessible, affordable, and fun`.
- Fix: keep the one or two items you can back with a fact. Lists of three are fine when there really are three things (`red, green and blue`). The scanner only flags three abstract adjectives or nouns in a row.

## 6. Em-dash overuse (`em-dash`, weight 1.5 each beyond the allowance)
- Allowance: one per 400 words, plus one. Dashes after a code span (`file` — what it is) in glossaries are not counted.
- Fix: a full stop, comma, colon or brackets. Read the sentence aloud; if you would not pause there, there is no dash.

## 7. Hedging and filler (`hedge-filler`, `transition-filler`, weight 1 to 2)
- Strong (2): `It's important to note that`, `needless to say`, `when it comes to`, `at its core`, `plays a crucial role`, `serves as`, `a wide range of`, `in order to`, `due to the fact that`, `has the ability to`.
- Light (1): `arguably`, `essentially`, `basically`, `fundamentally`, `somewhat`, `perhaps`, `tends to`.
- Connectors (1.5): `Moreover,`, `Furthermore,`, `Additionally,`, `Notably,`, `Importantly,`, `Indeed,`.
- Fix: delete the phrase and read the sentence again. If it still works, leave it out. `In order to` becomes `to`; `due to the fact that` becomes `because`; `has the ability to` becomes `can`. If the doubt is real, say why: `This holds only on iOS 17 and later.`

## 8. Empty summaries (`empty-summary`, weight 2.5)
- `Together, these features make the app a complete solution.` `This ensures that users have the best experience.` A last sentence that repeats the paragraph (the scanner measures word overlap).
- Fix: delete it. A paragraph that needs a recap is usually too long.

## 9. Vague intensifiers (`intensifier`, weight 1)
- `incredibly`, `extremely`, `truly`, `genuinely`, `remarkably`, `highly optimized`, `significantly better`, `very`, `really`.
- Fix: cut it, or replace with a number. `Highly optimized` becomes `runs at 60 frames per second`. `Significantly` near a statistics term is left alone.

## 10. Sycophancy (`sycophancy`, weight 3)
- `Great question!`, `You're absolutely right`, `I'd be happy to help`, `Certainly!`, `What a fascinating idea`.
- Fix: answer the question. Agreement, when earned, is one clause: `Yes, that works.`

## 11. Over-formatting (`bold-overuse`, `bold-lead-bullets`, `short-text-headings`, `bullet-wall`, `emoji-bullet`)
- Bold on more than about 1 span per 60 words (weight 0.8 each beyond that). Version labels are ignored.
- Bold lead-in bullets (`- **Term:** text`) when they make up most of the list (0.4 each). Reference lists with a term and a gloss are legitimate; the flag is for prose chopped into labelled fragments.
- Three or more headings in under 300 words (1.5 each after the first).
- Text that is 70% or more bullets, 5 or more of them (4 once).
- Emoji at the start of a bullet or heading (2); decorative emoji elsewhere after the second (1).
- Fix: write connected points as sentences, keep lists for steps or genuinely parallel items, keep bold for UI labels and the one warning that matters, drop the emoji.

## 12. Uniform sentence length (`uniform-sentences`, `repeated-openers`, weight 4 or 8; 2)
- The scanner measures the spread of sentence lengths in prose paragraphs (needs 8 sentences). A coefficient of variation under 0.30 is a strong tell (8 points); under 0.40 is a mild one (4). Three sentences in a row starting with the same word also count.
- Fix: let length follow the content. Merge two short sentences that belong together; split one that carries two ideas. Forced variety is its own tic. Start a sentence with the object or a condition. Do not pad; cut instead.

## 13. Title-case headings everywhere (`title-case-headings`, weight 1)
- `## Why Choose Skeet VR?`, `## The Bottom Line`, `## Key Features`.
- Flagged only when 3 or more headings of 3 or more words are in title case and they are 60% or more of all headings.
- Fix: sentence case. `## Why this exists`. Keep proper names capitalised.

## 14. Colon-reveal headlines (`colon-reveal`, weight 2)
- `Unlocking Immersion: The Ultimate Phone VR Experience`.
- Fix: name the thing. `Skeet VR`. Labels such as `Note:`, `Example:`, `Status:` or `Step 2:` are fine.

## 15. Unearned "Here's the thing" (`heres-the-thing`, `rhetorical-question`, weight 2.5 and 2)
- `Here's the thing:`, `Let's be honest`, `The truth is`, `The result?`, `The catch?`, `Spoiler:`, `Think of it as`, `What if you could ...?`, `Tired of ...?`, `Ready to take ... to the next level?`
- Fix: make the point straight. If there is a catch, say it in a plain sentence where the reader needs it.

## 16. Fake specificity and puffery (`fake-specificity`, `puffery`, weight 3, 1.5, 2)
- Authority with no source: `Studies show`, `Experts agree`, `Millions of users love`, `industry-leading`, `world-class`, `unparalleled`, `trusted by`.
- Round percentages with no source: `40% faster`.
- Sales words: `perfect for`, `ideal for`, `endless possibilities`, `journey`, `stunning`, `breathtaking`, `unforgettable`, `a whole new world`, `redefine`.
- Fix: give the source, the number, the name, or cut the claim. Never invent a statistic, quote or testimonial to replace it. If the owner has no evidence, the claim goes.

## 17. Participle tails (`participle-tail`, weight 1.2)
- `..., ensuring a smooth experience`, `..., allowing you to focus`, `..., fostering trust`.
- Fix: split into two sentences or drop the tail. Keep it when the tail adds a real fact (`..., allowing 16 players per room`).

## 18. Punctuation habits (`exclamation`, weight 1)
- More than about one exclamation mark per 200 words. Fix: full stop.

## 19. Assistant leftovers (`ai-leftover`, weight 6)
- `As an AI language model`, `Here is a revised version`, `[insert name here]`, `lorem ipsum`, `as of my last update`.
- Fix: remove, or fill the placeholder with a real value from the owner. If you do not have it, leave a marked gap and tell the owner.

## What the scanner cannot see
- Meaning. A text can score 100 and still be vague or wrong; a text with a few hits can be good.
- Quoted text is skipped (double quotes up to 160 characters on a line), as are fenced code, inline code, link targets, URLs, front matter and HTML scripts and styles.
- Titles, product names and legal text can contain flagged words. Leave those alone.
- Non-English text is not supported.
- AI detectors are unreliable and this score is not a detector result. Use it as an editor's checklist.

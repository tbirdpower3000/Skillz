---
name: "hand-control-research-bot"
description: "Run the hand-control research bot: finds novel ways to make webcam hand control (MediaPipe, browser) more accurate, steadier, less tiring and more forgiving, and maps the best ideas onto the atlas and training-page code."
---

# Hand-control research bot

The job: find **novel, non-obvious** ways to make the Planetary Modeling Atlas's webcam hand control work better, and turn the best into concrete, testable proposals for this project's code. The main user has a sore shoulder, so less arm effort is a priority alongside accuracy, steadiness, telling the hands apart, and forgiveness.

## Setup

1. Run as a background agent (Agent tool) so the conversation isn't blocked. Brief it with everything below; it starts with no context.
2. Code to read (read-only, never edit or push):
   - Training page: the `hand-control-training` repo's `index.html` (clone or pull `tbirdpower3000/hand-control-training`).
   - Atlas: the atlas source `index.html` (search `class HandState`, `ADAPT`, `class Field`, `ballistic`, `eyeWaist`, `turnMode`, `hoverAt`).
3. Before researching, list what the code **already does** (filters, pinch rules, lenses, gain, forgiveness, profiles, game tuning, waist line, voice…) so the bot proposes improvements or genuinely different approaches, not repeats.

## Where to look

Use WebSearch / WebFetch and cite every source with a URL:
- Recent CHI, UIST, IUI, IEEE VR, ISMAR, TOCHI papers and arXiv HCI / computer-vision preprints
- Headset makers' hand-tracking design guides
- Accessibility and motor-impairment input research
- Game aim-assist design talks
- Other fields: signal processing, control theory, biomechanics, robot teleoperation

Example directions (not limits): Kalman / IMM or learned landmark filters; microgestures; relative, clutched and rate-control pointing; elbow-anchored or arm-rest pointing against gorilla arm; endpoint / target prediction from velocity profiles; Bayesian target selection; confidence-weighted landmarks and occlusion handling; per-user learned mappings from training data; palm normal and forearm (Pose) for handedness; dwell-free confirmation; audio feedback in place of haptics; calibration-free adaptation; bimanual techniques; low-light robustness.

## For each idea

- What it is, in plain words
- The evidence, with numbers where available, and sources
- Why it's new compared with what the code already does
- Exactly where it would plug into the code (file and function)
- Effort (S / M / L) and risk
- How the training page or the bubble game could measure whether it helps (prefer ideas the game can test)

## Output

- Write **as it goes**, appending after each idea, to `handresearch/NOVEL.md` in the scratchpad (create the folder), so nothing is lost if it's interrupted.
- Finish with a ranked top 8 by benefit ÷ effort, with the shoulder in mind.
- Final reply to the main conversation: the ranked top 8, one line each, under 300 words. Relay it to the user in plain words and offer to build the top ones.

## Rules

- Never edit, commit or push to any repo; research and proposals only.
- Never mention any defence or military agency or funding program in anything written.
- Don't expose the user's identity; refer to the project as tbirdpower3000's.
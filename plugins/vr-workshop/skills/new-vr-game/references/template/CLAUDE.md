# Working in {{NAME}}

This game is one of tbirdpower3000's VR projects and follows the house rules in the VR-Portal repository's
`CLAUDE.md` (the engine it is built on); where the two differ, VR-Portal's wins. The ones that matter most here:

- The owner is not a programmer: plain words, few questions, working results. Nothing is "tested on a phone" unless
  the owner did it; the driver is a desktop browser with a stand-in hand.
- Every change bumps `VERSION` in `index.html` and adds a line to the README's version list.
- Before a push: `node tests/vr-game-driver/scripts/vr-driver.cjs --portal ../vr-portal` must pass in gaze and hand
  modes, and its pictures must be looked at (a run can be green while the picture is wrong). The push is a command of
  its own; read GitHub's result after.
- The driver in `tests/vr-game-driver/` is a copy of the `vr-game-driver` skill's, so GitHub can run it. Never change
  it here: change the skill, then copy `scripts/` across again. What is particular to this game is its settings
  file, `tests/vr-game-driver/references/games/{{ID}}.json`; keep the skill's copy of that file the same.
- The game loads `v1/vr-engine.js` live from the VR-Portal site. If it needs something new from the engine, the
  engine is pushed first. The page refuses to start, with a plain message, when engine parts it uses are missing:
  add any new part it relies on to that check.
- Use the engine's parts (screen, lens, head, eyes, camera, hands, sound, homeStart, exitTo) rather than writing
  your own; inside the VR Portal home the camera and hand finder are the home's, lent.
- Words in the viewer are 2.3 degrees tall or more; anything to look at or pick is 3 degrees across or more.
- The head aims; the hand gives the order. Flat ground is laid in rings of small pieces, never one fan of long ones.
- Original work only: do not copy a specific existing game's name, characters, art or levels.
- Public text (README, start page, privacy and safety pages) is plain, accurate and professional.

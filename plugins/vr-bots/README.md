# vr-bots

The VR-Portal team of bots: dispatcher, grader, ship gate, QC, soak tester, efficiency, feel tuner, game design, art director and art sheet, product engineering, phone reports, project state and camera handoff.

Part of the `tbird-plugins` marketplace.

## Skills

- `dispatcher`: Decide which bots and skills a task needs, call them without being asked, and hand out the work properly.
- `grader`: Grade a finished change against the owner's requirements before it is pushed.
- `qc-bot`: Run the QC bot: an independent check of a fix or change before it goes live (the atlas, the phone VR games, the shared engine).
- `efficiency-bot`: Run the efficiency bot: makes software run faster and lighter on the hardware it has (phone ARM chips and their graphics, memory, storage, battery) without giving up quality or content.
- `game-design-bot`: Run the game design bot: reviews or plans a game (the phone VR games, the hand-control games) for fun, clarity, feel, difficulty and comfort, and turns the findings into small, testable changes.
- `product-engineer-bot`: Run the product engineer bot: decides what is worth building next and in what size, ships it as the smallest thing the owner can try on the phone, and then uses the phone's report to keep, tune or ...
- `camera-handoff-bot`: Run the camera hand-off bot: makes sure the camera (and with it the hand finder, sound and motion) passes cleanly from the VR Portal home screen to a game and back, and between pages, with nothing ...
- `art-director`: The house rules for how tbirdpower3000's VR Portal and its games look - the layered badge icons, one family of signs, the six styles, colour, light, depth, sizes in degrees for the lenses, and what...
- `art-sheet`: Take a picture of every tile of the VR Portal home in every style, and of the view as the headset shows it, and set the before and the after side by side.
- `feel-tuner`: Find and tune the numbers that decide how the home and the games feel (how long to rest before a pick, how far a head must turn to count, how much arm the brush needs, how often the tracker looks),...
- `phone-report`: Read a report the owner copied from the phone (the home's Copy report, or a game's Copy results), compare it with an earlier one, and say plainly what got better, what got worse and what could not ...
- `project-state`: Keep and read the project's memory between sessions (STATE.md): what is live, what is waiting to be tried on the phone, what is known to be wrong, what has been tried and failed, and the three-stri...
- `ship-gate`: The gate before every push in tbirdpower3000's VR-Portal.
- `soak-tester`: Run the checks several times over to find the flaky ones (checks that pass on some runs and fail on others, which is what turns GitHub red by timing alone), and compare two sets of runs to say what...
- `hardware-meter`: Measure how much of the machine a run of helpers and checks uses (processor, memory, browsers open at once, time waiting for the processor) and say plainly which machine it was.

## Install

```
/plugin marketplace add tbirdpower3000/skillz
/plugin install vr-bots@tbird-plugins
```

Installed as a plugin, skills are namespaced, for example `/vr-bots:dispatcher`.

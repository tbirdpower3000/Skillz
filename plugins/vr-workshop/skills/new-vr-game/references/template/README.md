# {{NAME}}

{{ABOUT}} A small game in VR for a phone in a Google Cardboard viewer, played in the browser: lights drift into a
night meadow around you, and you catch each one by looking at it and pinching, or by keeping your eyes on it.

**[Play {{NAME}}](https://tbirdpower3000.github.io/{{REPO}}/)** · [Privacy](PRIVACY.md) · [Safety and disclaimer](DISCLAIMER.md) · [VR Portal](https://github.com/tbirdpower3000/VR-Portal)

Nothing to install and no account. The game is built on the shared [VR Portal engine](https://github.com/tbirdpower3000/VR-Portal)
(two-eyed view, lens correction, head tracking, hand tracking, sound). The camera is used only to find your hand, on
the phone, and only if you leave "Use your hands" on.

> **Status:** version 0.1.0. Checked in a desktop browser; not yet confirmed on a phone in a viewer.

## Play

Open <https://tbirdpower3000.github.io/{{REPO}}/> on the phone, press **Start**, allow motion if asked, turn the
phone sideways and put it in the viewer.

- **Aim** by looking: the small ring in the middle of your view.
- **Catch** a light by pinching (thumb to index finger, hand held out in front of the viewer), by pressing the
  viewer's button, or by keeping the ring on it until the ring fills.
- A round is ten lights or one minute, whichever comes first. Look at the board at the end for two seconds to play
  again.
- On a computer: drag to look, click or press Space to catch.

## Versions

- **0.1.0** ({{DATE}}): first version: a round of lights to catch by looking, pinching or the viewer's button.

## For developers

One page, `index.html`, with no build step. It loads three.js r128 and `v1/vr-engine.js` from the VR Portal site and
refuses to start, with a plain message, if the engine is missing or too old. The numbers that set the feel (how far
off the lights float, how long a look must rest) are named at the top of the script.

```bash
node tests/vr-game-driver/scripts/vr-driver.cjs --portal ../vr-portal   # plays a round in gaze mode and in hand mode
```

The driver needs the VR-Portal repository checked out beside this one as `../vr-portal`; it uses that
copy of the engine. GitHub runs the same check on every push.

## Credits and licence

Made by tbirdpower3000 and contributors. 3D by three.js (MIT). Lens figures from Google's Cardboard viewer profile.
This project is not affiliated with or endorsed by Google or any other company whose software or hardware it uses.

Released under the MIT licence (see [LICENSE](LICENSE)).

# Privacy Policy

**{{NAME}}**
Effective {{DATE}}

{{NAME}} runs entirely in your phone's browser. It has no accounts, no analytics, no advertising and no server of
its own. This page says what the game uses, what it keeps, and which outside services your browser contacts.

## Summary

- With "Use your hands" on, the phone's rear camera is used to find your hand. The picture is processed on your phone
  and is never sent, recorded or saved. With it off, the camera is not used. The microphone is never used.
- A few results and settings are kept in your browser on your phone, and nowhere else.
- Nothing is shared unless you copy it yourself.

## Camera

With "Use your hands" switched on, and with your permission, the page uses the phone's rear camera. A hand-tracking
library (Google MediaPipe) runs inside your browser to find your hand, so that a pinch can catch a light. Each
picture is examined on the phone and then discarded. No picture or video is sent, recorded or saved. Leaving the game
switches the camera off.

## Motion sensors

With your permission, the page reads the phone's orientation to follow your head. The readings are used only to draw
the view and are not saved.

## What is kept on your phone

After each round a short record is saved in your browser's local storage (`{{KEY}}Rounds`, at most 200 rounds): the
time, the game's version, how many lights were caught and how, how long the round lasted, whether hands were used and
how often a hand was found, the frame rate, the screen size and whether it was played inside the VR Portal home. Your
choices on the start page (use your hands, sound) and the lens fitting are saved too. The shared engine may keep a
few figures about how your pinch looks to the camera, so it can be recognised better; they contain no picture.

These stay in that browser. **Clear** on the start page deletes the rounds. **Copy results** puts them on your
clipboard only when you press it.

## Services your browser contacts

Loading the page fetches files from these services, which see your IP address as any website does:

| Service | What is fetched |
|---|---|
| GitHub Pages | The game itself and the shared VR engine |
| cdnjs (Cloudflare) | The three.js graphics library |
| jsDelivr | The MediaPipe hand-tracking library, when "Use your hands" is on |
| Google Cloud Storage | The MediaPipe hand-tracking model, when "Use your hands" is on |

The game sets no cookies.

## Opened from the VR Portal home screen

When the game is opened from the [VR Portal](https://github.com/tbirdpower3000/VR-Portal) home screen it runs inside
that page and uses the camera the home screen has already opened, under the same rule: the picture stays on the
phone. The home screen has its own [privacy policy](https://github.com/tbirdpower3000/VR-Portal/blob/main/PRIVACY.md).

## Children

The game is not directed at children and collects no personal information from anyone. Viewer makers publish their
own age and safety advice; please follow it.

## Changes

Changes to this policy are made in this file, with a new date at the top. The file's history is public in the
repository.

## Contact

Questions or concerns: open an issue at <https://github.com/tbirdpower3000/{{REPO}}/issues>.

See also the [safety notes and disclaimer](DISCLAIMER.md).

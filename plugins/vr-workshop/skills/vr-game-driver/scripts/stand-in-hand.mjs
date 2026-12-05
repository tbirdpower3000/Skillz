// The one stand-in hand: served by vr-driver.cjs in place of MediaPipe's vision_bundle.mjs, so a game's hand code
// runs with no camera and no network. It replaces the four copies that had grown apart (Skeet's and Fruit Slicer's
// fake-hands.mjs, VR-Portal's tests/fake-hands-v2.mjs, the atlas's tests/fake-hands.mjs) and understands all of
// their settings, so a check written for any of them still means the same thing.
//
// The page's window.__fake says what the hand finder "sees". Three ways to place a hand; the first that applies wins:
//
//   1. real: true, hs: [{ x, y, size, pinch, close }, ...]      (VR-Portal's "real" mode; Zombie Siege's hand checks)
//        Each hand's middle knuckle at (x, y) across and down the whole camera picture. Found only in the part of the
//        picture being looked at, and only when large enough there (a hand at arm's length is 0.08 of the picture
//        wide: too small in the whole picture, findable in a half-size part), as the real finder behaves.
//        close: the thumb part of the way to the finger (0 to 1); pinch: all the way. The first hand is named Left.
//   2. u, v (and hw, thumb, label)                               (Skeet's and Fruit Slicer's hand)
//        The index fingertip at (u, v); the hand hw of the picture wide (0.11 unless given); thumb about 0.6 up and
//        0.2 dropped onto the finger (Skeet's trigger). Not found when narrower than a fifth of the part looked at.
//        pinch: true closes the thumb onto the fingertip instead. outline: true lays the points out as a real open
//        hand's outline (the atlas's stand-in) rather than a square grid.
//   3. neither                                                   (VR-Portal's plain hand; the home and Zombie Siege)
//        A hand low and left of the middle, moved by ox, oy; pinch: thumb and finger together. two: a second hand
//        dx (0.3) to its right, pinching when pinch2 is set; swap: the finder lists the second hand first.
//
// For all three: on (false: no hand at all), fail (true: break the finder once, as a lost graphics context does),
// cropOf(src) -> { l, t, s } (which part of the picture a look covers; vr-driver.cjs fills it in from the game's
// settings file), headQ(q) (turns the head during a replay), gesture / gscore / noGestures (the gesture recogniser).
// window.__replay: a recording of a real hand (a game's "Record my hand"), played back in place of the made-up one.
//
// Like the real finder it refuses a picture whose time is not later than the last one's, and then every picture after
// that until a new finder is made: a page that asks twice in one moment fails here as it would on the phone.
// Counters for checks: window.__mp { made, calls, throws, repeats, closed }, window.__made (the graphics or processor
// choice asked for each time), window.__looks (the time of every look). window.__gpuFails: refuse the graphics chip.
export const FilesetResolver = { forVisionTasks: async () => ({}) };

const NONE = () => ({ landmarks: [], worldLandmarks: [], handednesses: [] });
const WHOLE = { l: 0, t: 0, s: 1 };
// the outline of an open right hand, in hundredths of the picture's height from the wrist (the atlas's stand-in)
const OUTLINE = [3, 33, -3, 29, -8, 24, -11, 19, -13, 15, -2, 16, -1, 10, 0, 5, 0, 0, 3, 15, 3.5, 8, 4, 2, 4, -2, 7, 16, 8, 10, 8.5, 5, 9, 1, 10, 19, 11.5, 14, 12.5, 10, 13, 7];
const zeros = () => Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));

function replayed(R, f, src) { // one recorded look, handed back once, as one camera picture is
  const t = performance.now() - (R.start = R.start || performance.now());
  let i = R.i || 0; while (i + 1 < R.f.length && R.f[i + 1][0] <= t) i++;
  R.i = i; const r = R.f[i];
  R.done = i + 1 >= R.f.length;
  let j = R.j || 0; while (j + 1 < R.f.length && R.f[j + 1][0] - R.f[j + 1][1] <= t) j++; // the head as it is now, not as it was when the picture was taken
  R.j = j; if (f && f.headQ) f.headQ(R.f[j].slice(2, 6).map((v) => v / 1e4));
  if (R.done || !r[6] || r === R.last) return NONE();
  R.last = r;
  const c = (f && f.cropOf && f.cropOf(src)) || WHOLE, lm = [], w = [];
  for (let k = 0; k < 21; k++) { lm.push({ x: (r[7 + 2 * k] / 1e4 - c.l) / c.s, y: (r[8 + 2 * k] / 1e4 - c.t) / c.s, z: 0 }); w.push({ x: r[49 + 3 * k] / 1e4, y: r[50 + 3 * k] / 1e4, z: r[51 + 3 * k] / 1e4 }); }
  if (lm.some((q) => q.x < 0 || q.x > 1 || q.y < 0 || q.y > 1)) return NONE(); // outside the part of the picture being looked at
  R.seen = (R.seen || 0) + 1;
  return { landmarks: [lm], worldLandmarks: r[112] ? [w] : [], handednesses: [[{ categoryName: 'Right' }]] };
}

function placedHands(f, src) { // way 1: hands with real places
  const c = (f.cropOf && f.cropOf(src)) || WHOLE, out = NONE();
  (f.hs || []).forEach((h, n) => {
    const size = (h.size || 0.08) / c.s, x = (h.x - c.l) / c.s, y = (h.y - c.t) / c.s;
    if (size < 0.1 || x < 0.06 || x > 0.94 || y < 0.06 || y > 0.94) return;
    const lm = zeros();
    for (let i = 0; i < 21; i++) { lm[i].x = x + ((i % 5) - 2) * 0.22 * size; lm[i].y = y + (Math.floor(i / 5) - 1) * 0.22 * size; }
    lm[9].x = x; lm[9].y = y; lm[0].x = x + (n ? -0.3 : 0.3) * size; lm[0].y = y + 0.6 * size;
    const w = zeros(), k = h.pinch ? 1 : Math.max(0, Math.min(1, h.close || 0));
    w[9] = { x: 0, y: -0.09, z: 0 }; w[8] = { x: -0.02, y: -0.16, z: 0 }; w[4] = { x: -0.09 + 0.068 * k, y: -0.1 - 0.055 * k, z: 0 };
    out.landmarks.push(lm); out.worldLandmarks.push(w); out.handednesses.push([{ categoryName: n ? 'Right' : 'Left', score: 0.9 }]);
  });
  return out;
}

function fingertipHand(f, src) { // way 2: one hand by its index fingertip
  if (f.outline) { // the atlas's: the whole picture, no part-of-the-picture search
    const lm = Array.from({ length: 21 }, (_, i) => ({ x: f.u + OUTLINE[i * 2] * 0.01 * 0.5625, y: f.v + OUTLINE[i * 2 + 1] * 0.01, z: 0 }));
    const w = lm.map((p) => ({ x: p.x, y: p.y, z: 0 }));
    if (f.pinch) w[4] = { x: w[8].x + 0.005, y: w[8].y, z: 0 };
    return { landmarks: [lm], worldLandmarks: [w], handednesses: [[{ categoryName: f.label || 'Right' }]] };
  }
  const c = (f.cropOf && f.cropOf(src)) || WHOLE, size = (f.hw || 0.11) / c.s, x = (f.u - c.l) / c.s, y = (f.v - c.t) / c.s;
  if (size < 0.2 || x - size / 2 < 0 || x + size / 2 > 1 || y < 0 || y + size > 1) return NONE();
  const lm = Array.from({ length: 21 }, (_, i) => ({ x: x - size / 2 + (size * (i % 5)) / 4, y: y + (size * Math.floor(i / 5)) / 4, z: 0 }));
  lm[8] = { x, y, z: 0 };
  // a hand in metres. The thumb's tip sits (thumb x hand size) from the base of the index finger, so thumb 0.6 is a
  // wide gap (up) and 0.2 a closed one (dropped onto the finger), which is what Skeet's trigger reads.
  const w = zeros();
  w[9] = { x: 0, y: -0.09, z: 0 }; w[5] = { x: -0.02, y: -0.085, z: 0 }; w[6] = { x: -0.02, y: -0.125, z: 0 }; w[8] = { x: -0.02, y: -0.165, z: 0 }; w[17] = { x: 0.04, y: -0.075, z: 0 };
  w[2] = { x: -0.04, y: -0.05, z: 0 }; w[4] = f.pinch ? { x: -0.022, y: -0.16, z: 0 } : { x: -0.02 - 0.086 * (f.thumb == null ? 0.6 : f.thumb), y: -0.1, z: 0 }; w[3] = { x: (w[2].x + w[4].x) / 2, y: (w[2].y + w[4].y) / 2, z: 0 };
  return { landmarks: [lm], worldLandmarks: [w], handednesses: [[{ categoryName: f.label || 'Right' }]] };
}

function plainHands(f) { // way 3: the plain hand, and a second beside it
  const lm = Array.from({ length: 21 }, (_, i) => ({ x: 0.35 + (f.ox || 0) + (i % 5) * 0.06, y: 0.55 + (f.oy || 0) + Math.floor(i / 5) * 0.06, z: 0 }));
  const w = zeros(), thumb = (pinched) => (pinched ? { x: -0.022, y: -0.155, z: 0 } : { x: -0.09, y: -0.1, z: 0 });
  w[9] = { x: 0, y: -0.09, z: 0 }; w[8] = { x: -0.02, y: -0.16, z: 0 }; w[4] = thumb(f.pinch);
  if (!f.two) return { landmarks: [lm], worldLandmarks: [w], handednesses: [[{ categoryName: 'Right' }]] };
  const lm2 = lm.map((q) => ({ x: q.x + (f.dx || 0.3), y: q.y - 0.05, z: 0 })), w2 = w.map((q) => ({ x: q.x, y: q.y, z: 0 })); w2[4] = thumb(f.pinch2);
  return f.swap ? { landmarks: [lm2, lm], worldLandmarks: [w2, w], handednesses: [[{ categoryName: 'Left' }], [{ categoryName: 'Right' }]] }
    : { landmarks: [lm, lm2], worldLandmarks: [w, w2], handednesses: [[{ categoryName: 'Right' }], [{ categoryName: 'Left' }]] };
}

export const HandLandmarker = {
  createFromOptions: async (fs, opts) => {
    const delegate = opts && opts.baseOptions && opts.baseOptions.delegate;
    (window.__made = window.__made || []).push(delegate);
    if (delegate === 'GPU' && window.__gpuFails) throw new Error('stand-in: graphics chip refused');
    const M = (window.__mp = window.__mp || { made: 0, calls: 0, throws: 0, repeats: 0, closed: 0 });
    M.made++;
    let last = -Infinity, broken = false;
    return {
      close() { M.closed++; },
      detectForVideo(src, now) {
        const f = window.__fake || { on: false };
        M.calls++;
        if (f.fail) { broken = true; f.fail = false; }
        if (now != null) { if (now <= last) { M.repeats++; broken = true; } else last = now; }
        if (broken) { M.throws++; throw new Error('stand-in: Packet timestamp mismatch'); }
        (window.__looks = window.__looks || []).push(now);
        if (window.__looks.length > 20000) window.__looks.splice(0, 10000);
        if (window.__replay) return replayed(window.__replay, f, src);
        if (!f.on) return NONE();
        if (f.real) return placedHands(f, src);
        if (f.u != null) return fingertipHand(f, src);
        return plainHands(f);
      },
    };
  },
};

// The gesture recogniser's stand-in: the same hand finder, and with each hand a name for its shape, from
// window.__fake.gesture (and .gscore, how sure: 0.9 unless given). A second hand always shows None.
export const GestureRecognizer = {
  createFromOptions: async (fs, opt) => {
    if (window.__fake && window.__fake.noGestures) throw new Error('stand-in: no gesture recogniser');
    const h = await HandLandmarker.createFromOptions(fs, opt);
    (window.__gestMade = window.__gestMade || []).push(opt && opt.baseOptions && opt.baseOptions.delegate);
    return { close() { h.close(); }, recognizeForVideo(src, now) { const res = h.detectForVideo(src, now), f = window.__fake || {}; res.gestures = res.landmarks.map((_, i) => [{ categoryName: i === (f.swap ? 1 : 0) ? f.gesture || 'None' : 'None', score: f.gscore == null ? 0.9 : f.gscore }]); return res; } };
  },
};

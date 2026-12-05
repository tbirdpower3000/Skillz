// Skeet VR's one piece of play that a settings file cannot describe: the practice step (--practice, hand mode).
// Three discs hang still in front of the player; the stand-in finger is pointed at each, the thumb held up, then
// dropped. Taken unchanged from the old run-skeet-game driver. Saves 02a-practice.png; the practice's own figures
// (discs, drops, thumb levels) appear in the summary as "practice".
module.exports = {
  // called right after Start is pressed; answers true when it has carried the game on into the round by itself
  async afterStart(run) {
    const { page, shot } = run;
    if (!(run.mode === 'hand' && run.opt.practice && (await page.$('#practice')))) return false;
    await run.until("K.S.phase === 'practice'", 'the practice discs to begin');
    let pshot = false;
    for (let i = 0; i < 400; i++) {
      const st = await page.evaluate(() => {
        const K = window.__skeet, P = K.PR; if (K.S.phase !== 'practice') return 'done';
        if (P.disc) { // where the disc falls in the camera picture, as the head sees it now
          const d = P.disc.m.position.clone().normalize().applyQuaternion(K.camera.quaternion.clone().invert()), k = -30 / d.z;
          window.__fake.u = 0.5 + (d.x * k) / K.pic.lx; window.__fake.v = 0.5 - (d.y * k) / K.pic.ly;
        }
        window.__fake.thumb = P.disc && P.step === 2 ? 0.2 : 0.7; // thumb up (a wide gap), dropped onto the finger on the second step
        return 'step ' + P.step + ' disc ' + P.n;
      });
      if (st === 'done') break;
      if (!pshot && st.startsWith('step 2')) { await shot('02a-practice'); pshot = true; }
      await page.waitForTimeout(100);
    }
    const practised = await page.evaluate(() => !!window.__skeet.S.practice);
    run.ok('the practice step is gone through with the stand-in hand: three discs, each broken by dropping the thumb', practised, 'S.practice is empty');
    return practised;
  },
};

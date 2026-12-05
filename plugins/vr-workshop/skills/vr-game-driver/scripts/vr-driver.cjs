#!/usr/bin/env node
// The one test player for tbirdpower3000's browser VR games. It serves a game's repository, opens the game in headless
// Chromium with a stand-in camera and a stand-in hand (stand-in-hand.mjs, beside this file), plays it, takes pictures,
// collects page errors and prints a plain pass/fail summary. What is particular to a game lives in its settings file,
// ../references/games/<game>.json (and, for a game with rule checks of its own, a <game>.rules.cjs beside it).
//
//   node vr-driver.cjs [--repo DIR] [--game NAME] [--mode gaze|hand|both|inside|all] [--portal DIR] [--out DIR]
//                      [--lens on|off] [--size 852x393] [--eval 'JS'] [--practice] [--record FILE] [--replay FILE]
//                      [--json] [--list]
//
// --repo    the game's checkout (default: the folder this is run from)
// --game    which settings file to use (default: found from the repo folder's name or the page's title)
// --mode    gaze, hand, both (default), inside (played from the VR Portal home's tile) or all (gaze, hand and inside)
// --portal  the VR-Portal checkout whose engine and home are used (default: ../vr-portal or ../VR-Portal beside the repo)
// Exit code: 0 everything passed, 1 something failed, 2 it could not be run at all (wrong folder, no settings file).
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), { execSync } = require('child_process');

function loadPlaywright() { // pre-installed in Claude's cloud container, but not always where node looks first
  const tried = [];
  for (const dir of ['', process.env.NODE_PATH, '/opt/node-tools/node_modules', (() => { try { return execSync('npm root -g', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (e) { return null; } })()]) {
    if (dir == null) continue;
    for (const d of dir.split(path.delimiter)) { try { return require(d ? path.join(d, 'playwright') : 'playwright'); } catch (e) { tried.push(d || '(node default)'); } }
  }
  console.error('Playwright was not found (looked in: ' + tried.join(', ') + '). Install it with: npm install -g playwright'); process.exit(2);
}

const argv = process.argv.slice(2);
const arg = (name, dflt) => { const i = argv.indexOf('--' + name); return i >= 0 && argv[i + 1] != null && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt; };
const flag = (name) => argv.includes('--' + name);
const SKILL = path.join(__dirname, '..'), GAMES = path.join(SKILL, 'references', 'games'), HAND = path.join(__dirname, 'stand-in-hand.mjs');
const REPO = path.resolve(arg('repo', process.cwd()));
const OPT = { practice: flag('practice'), record: arg('record', ''), replay: arg('replay', ''), lens: arg('lens', 'on'), eval: arg('eval', null) };
const [W, H] = arg('size', '852x393').split('x').map(Number);

const allSettings = () => fs.readdirSync(GAMES).filter((f) => f.endsWith('.json')).map((f) => Object.assign(JSON.parse(fs.readFileSync(path.join(GAMES, f), 'utf8')), { id: f.replace(/\.json$/, '') }));
if (flag('list')) { for (const g of allSettings()) console.log(g.id.padEnd(16) + g.name + '  (repo folder: ' + (g.repoNames || []).join(', ') + '; modes: ' + (g.modes || []).join(', ') + (g.inside ? ', inside' : '') + ')'); process.exit(0); }

function pickGame() {
  const all = allSettings(), want = arg('game', null);
  if (want) { const g = all.find((x) => x.id === want); if (!g) { console.error('No settings file ' + path.join(GAMES, want + '.json') + '. There are: ' + all.map((x) => x.id).join(', ')); process.exit(2); } return g; }
  const folder = path.basename(REPO).toLowerCase();
  let g = all.find((x) => (x.repoNames || []).some((n) => n.toLowerCase() === folder));
  if (!g) { const html = fs.existsSync(path.join(REPO, 'index.html')) ? fs.readFileSync(path.join(REPO, 'index.html'), 'utf8') : '', title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || ''; g = all.find((x) => x.titleMatch && new RegExp(x.titleMatch, 'i').test(title)); }
  if (!g) { console.error('No settings file matches ' + REPO + '. Name one with --game (' + all.map((x) => x.id).join(', ') + '), or add references/games/<game>.json (see references/settings-file.md).'); process.exit(2); }
  return g;
}
const G = pickGame();
if (!fs.existsSync(path.join(REPO, G.page || 'index.html'))) { console.error((G.page || 'index.html') + ' not found in ' + REPO + '. Run this from the game\'s folder, or give it with --repo.'); process.exit(2); }
const RULES = G.rules ? require(path.join(GAMES, G.rules)) : {};
const PORTAL = (() => { const given = arg('portal', null); if (given) return path.resolve(given); for (const n of ['vr-portal', 'VR-Portal']) { const p = path.join(REPO, '..', n); if (fs.existsSync(path.join(p, 'v1', 'vr-engine.js'))) return p; } return null; })();
const ENGINE = PORTAL && fs.existsSync(path.join(PORTAL, 'v1', 'vr-engine.js')) ? path.join(PORTAL, 'v1', 'vr-engine.js') : null;
// the games load the shared engine from the live site, which a sandbox cannot reach: with no checkout to serve it from,
// every run would only time out, so stop here and say so
if (!ENGINE && /vr-engine\.js/.test(fs.readFileSync(path.join(REPO, G.page || 'index.html'), 'utf8'))) {
  console.error('No VR-Portal checkout to take the engine from' + (arg('portal', null) ? ': ' + path.resolve(arg('portal')) + ' has no v1/vr-engine.js.' : ' (looked for ' + path.join(REPO, '..', 'vr-portal') + ' and ../VR-Portal).') +
    '\n' + G.name + ' loads the shared engine (vr-engine.js) from the live site, which this machine cannot reach. Put an up-to-date VR-Portal checkout beside the game as ../vr-portal, or name it with --portal DIR.');
  process.exit(2);
}
const OUT = path.resolve(arg('out', path.join(os.tmpdir(), 'vr-game-driver', G.id)));
const MODES = (() => { const m = arg('mode', flag('inside') ? 'inside' : 'both'), own = G.modes || ['gaze', 'hand'];
  const list = m === 'both' ? own.slice() : m === 'all' ? own.concat(G.inside ? ['inside'] : []) : [m];
  for (const x of list) if (x !== 'inside' && !own.includes(x)) { console.error(G.name + ' has no "' + x + '" mode in its settings file (it has: ' + own.join(', ') + ').'); process.exit(2); }
  if (list.includes('inside') && !G.inside) { console.error(G.name + '\'s settings file has no "inside" part: it is not set up to be played from the VR Portal home.'); process.exit(2); }
  return list; })();

// three.js r128 comes from cdnjs, which a sandbox may block; a copy is taken from npm once and served in its place
function threeJs() {
  const dir = path.join(os.tmpdir(), 'vr-run-three'), file = path.join(dir, 'package/build/three.min.js');
  if (!fs.existsSync(file)) { fs.mkdirSync(dir, { recursive: true }); execSync('npm pack three@0.128.0 --silent && tar xzf three-0.128.0.tgz', { cwd: dir, stdio: 'ignore' }); }
  return file;
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.md': 'text/plain', '.woff2': 'font/woff2', '.stl': 'model/stl' };
// one server: /game/ (and /<the game's folder name on the site>/, which is where the home looks for it) is the game's
// repository; /portal/ is the VR-Portal checkout
const SITE = G.siteFolder || path.basename(REPO);
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const m = p.match(/^\/([^/]+)(\/.*)$/), base = m && m[1] === 'portal' ? PORTAL : m && (m[1] === 'game' || m[1] === SITE) ? REPO : null;
  const f = base ? path.join(base, m[2]) : null;
  if (!f || !f.startsWith(base) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res);
});

// ---------- what one run (one mode, one fresh browser page) is given ----------
async function newRun(browser, at, mode) {
  const out = path.join(OUT, mode); fs.mkdirSync(out, { recursive: true });
  const ctxB = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, permissions: ['camera'] }), page = await ctxB.newPage();
  const run = { mode, checks: [], shots: [], errors: [], facts: {}, out, blank: [] };
  page.on('pageerror', (e) => run.errors.push(e.message));
  await page.route('**/three.min.js', (r) => r.fulfill({ path: threeJs(), contentType: 'text/javascript' }));
  if (ENGINE) await page.route('**/VR-Portal/v1/vr-engine.js*', (r) => r.fulfill({ path: ENGINE, contentType: 'text/javascript' }));
  await page.route('**/vision_bundle.mjs*', (r) => r.fulfill({ path: HAND, contentType: 'text/javascript' }));
  const hand = Object.assign({ on: false, pinch: false }, mode === 'inside' ? {} : (G.hand && G.hand.start) || {});
  await page.addInitScript(([hook, hand, crop, lensKey, lens]) => {
    try { delete DeviceOrientationEvent.requestPermission; } catch (e) {}
    if (lensKey) { try { localStorage.setItem(lensKey, JSON.stringify({ on: lens === 'on', size: 100 })); } catch (e) {} }
    const f = (window.__fake = hand);
    if (crop === 'roi') f.cropOf = (src) => { const K = window[hook], r = K && K.roi; return src && src.tagName === 'CANVAS' && r ? { l: r.lUsed, t: r.tUsed, s: r.sUsed } : { l: 0, t: 0, s: 1 }; };
    f.headQ = (q) => { const K = window[hook]; if (K && K.headQ) K.headQ(q); };
  }, [G.hook, hand, mode === 'inside' ? '' : (G.hand && G.hand.crop) || '', mode === 'inside' ? '' : G.lensKey || '', OPT.lens]);
  if (OPT.replay) await page.addInitScript((rec) => { window.__replay = rec; }, JSON.parse(fs.readFileSync(OPT.replay, 'utf8')));
  const ok = (name, pass, got) => { run.checks.push({ name, pass: !!pass }); console.log((pass ? '  ok   ' : '  FAIL ') + name + (pass || got == null || got === '' ? '' : '  (got ' + String(got).slice(0, 1500) + ')')); };
  // every picture is also measured: one that is (nearly) all one colour fails the run - the game drew no frames. Measure:
  // the share of the picture more than 12 (of 255) brighter or darker than its commonest shade. A black screen with
  // only the Exit button and the eye divider on it measured 0.8%; the plainest real picture seen (a start page) 7%.
  let measurer = null;
  const shot = async (name) => { const f = path.join(out, name + '.png'), buf = await page.screenshot({ path: f }); run.shots.push(f);
    if (name !== '99-stuck') { try { if (!measurer) measurer = await ctxB.newPage();
      const share = await measurer.evaluate(async (b64) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        const bm = await createImageBitmap(new Blob([u], { type: 'image/png' })), c = new OffscreenCanvas(213, 98), g = c.getContext('2d'); g.drawImage(bm, 0, 0, 213, 98);
        const d = g.getImageData(0, 0, 213, 98).data, L = [], hist = new Map();
        for (let i = 0; i < d.length; i += 4) { const l = Math.round(0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]); L.push(l); hist.set(l >> 3, (hist.get(l >> 3) || 0) + 1); }
        let mk = 0, mc = -1; for (const [k, v] of hist) if (v > mc) { mc = v; mk = k; }
        return L.filter((l) => Math.abs(l - (mk * 8 + 4)) > 12).length / L.length; }, buf.toString('base64'));
      if (share < 0.02) run.blank.push(name + ' (only ' + (share * 100).toFixed(1) + '% of it differs from one flat colour)'); } catch (e) { run.blank.push(name + ' (could not be measured: ' + e.message.split('\n')[0] + ')'); } }
    return f; };
  // K('an expression', a): worked out in the game's page, where K is the game's test hook and a whatever was handed over
  const evalIn = (target) => (src, a) => target.evaluate(([hook, src, a]) => new Function('K', 'a', 'return (' + src + ')')(window[hook], a), [G.hook, src, a]);
  return Object.assign(run, { page, ctxB, ok, shot, at, K: evalIn(page), evalIn, Z: (fn, a) => page.evaluate(fn, a), wait: (ms) => page.waitForTimeout(ms),
    gameUrl: at + '/game/' + (G.page && G.page !== 'index.html' ? G.page : '') + (G.query ? '?' + G.query : ''), settings: G, opt: OPT, portal: PORTAL, size: [W, H],
    // until('an expression', 'what is being waited for'): waits up to 15 s for it to come true in the game's page
    until: (src, what, ms) => page.waitForFunction(([hook, src]) => { const K = window[hook]; return K && new Function('K', 'return (' + src + ')')(K); }, [G.hook, src], { timeout: ms || 15000 })
      .catch(() => { throw new Error('waited ' + (ms || 15000) / 1000 + ' s for ' + what + ' and it never came (' + src + ')'); }) });
}

async function doActions(run, list) { // the ticks and clicks a settings file asks for on the start page
  for (const a of list || []) {
    if (a.if && !OPT[a.if]) continue; if (a.unless && OPT[a.unless]) continue;
    const sel = a.check || a.uncheck || a.click; if (sel && !(await run.page.$(sel))) { if (a.optional) continue; throw new Error('the start page has no ' + sel + ' (asked for by the settings file)'); }
    if (a.check) await run.page.check(a.check); else if (a.uncheck) await run.page.uncheck(a.uncheck); else if (a.click) await run.page.click(a.click);
    else if (a.wait) await run.wait(a.wait); else if (a.eval) await run.K(a.eval);
  }
}
async function facts(run, K) { for (const [k, src] of Object.entries(G.facts || {})) { try { run.facts[k] = await K(src, { mode: run.mode }); } catch (e) { run.facts[k] = 'n/a'; } } }
async function settingsChecks(run, K) {
  for (const c of G.checks || []) { if (c.modes && !c.modes.includes(run.mode)) continue;
    let got; try { got = await K(c.expr, { mode: run.mode }); } catch (e) { got = 'ERROR ' + e.message.split('\n')[0]; }
    run.ok(c.name, got === true, c.show ? await K(c.show, { mode: run.mode }).then((v) => JSON.stringify(v)).catch(() => String(got)) : JSON.stringify(got)); }
}

// ---------- a round on the game's own page (gaze or hand) ----------
async function playOwnPage(run) {
  const { page, K, ok, shot } = run, mode = run.mode, P = G.play || {};
  await page.goto(run.gameUrl, { waitUntil: 'load' });
  const hooked = await page.waitForFunction((h) => window[h], G.hook, { timeout: 15000 }).then(() => true, () => false);
  ok('the game\'s page loads and its script runs (its test hook, window.' + G.hook + ', is there)', hooked, 'no hook after 15 s: the page\'s script stopped early' + (run.errors.length ? ': ' + run.errors[0] : ENGINE ? '' : ' (no VR-Portal checkout was found, so the engine had to come from the live site, which a sandbox cannot reach: put the checkout beside the game as ..\/vr-portal, or name it with --portal)'));
  if (!hooked) { await shot('01-setup'); return; }
  await shot('01-setup');
  if (G.title) run.facts.title = await K(G.title).catch(() => 'n/a');
  if (RULES.run) { await RULES.run(run); await facts(run, K); return; } // a game with rule checks of its own plays itself
  await doActions(run, (G.setup || {})[mode]);
  await page.click(G.start || '#go');
  const jumped = RULES.afterStart ? await RULES.afterStart(run) : false; // (Skeet's practice step goes straight on into the round)
  if (!jumped && G.ready) {
    await run.until(G.ready, 'the game to be ready after Start'); await run.wait(mode === 'hand' ? 1500 : 400); await shot('02-ready');
    if (G.tapToBegin) await page.mouse.click(W / 4, H / 2); // the viewer's button is a tap on the screen
  }
  await run.until(G.playing, 'play to begin');
  // play: look at whatever the settings file calls a target (gaze), or work the stand-in hand (hand)
  let took = false; const hp = (P.hand || {}), gz = (P.gaze || {});
  for (let i = 0; i < (P.maxTicks || 900); i++) {
    const st = await K(`(() => { if (${G.finished}) return 'end'; if (!(${G.playing})) return 'other';
      const t = ${P.target || 'null'}; if (!t) return 'play';
      if (a.mode === 'gaze') { const q = t.m ? t.m.position : t.position || t, side = a.sweep ? (a.i % 2 ? a.sweep : -a.sweep) : 0;
        const yaw = Math.atan2(-q.x, -q.z) * 57.2958 + side, pitch = Math.atan2(q.y, Math.hypot(q.x, q.z)) * 57.2958, right = -yaw; ${gz.look || 'K.look(yaw, pitch)'}; }
      return 'target'; })()`, { mode, i, sweep: gz.sweepDeg || 0 });
    if (st === 'end') break;
    if (st === 'target' && !took && i > 5) { await shot('03-play'); took = true; }
    if (mode === 'hand' && hp.every) await page.evaluate(([set]) => Object.assign(window.__fake, set), [i % hp.every < (hp.for || 1) ? hp.during : hp.rest]);
    await run.wait(P.tickMs || 80);
  }
  await shot('04-end');
  const done = await K(G.finished).catch(() => false);
  ok(G.finishedName || 'the round plays through to its end', done === true, 'still at: ' + (G.phase ? await K(G.phase).catch(() => '?') : 'not finished'));
  await facts(run, K);
  await settingsChecks(run, K);
  if (OPT.record && G.recording) { const j = await K(G.recording); if (j) { fs.writeFileSync(OPT.record, j); run.facts.recording = { file: OPT.record, looks: JSON.parse(j).f.length, kb: Math.round(j.length / 1024) }; } }
  if (OPT.replay) run.facts.replay = await page.evaluate(() => ({ looks: window.__replay.f.length, handedBack: window.__replay.seen || 0, reachedEnd: !!window.__replay.done }));
  if (OPT.eval) run.facts.eval = await K(OPT.eval).catch((e) => 'ERROR ' + e.message.split('\n')[0]);
}

// ---------- the game played from the VR Portal home's own tile ----------
async function playInside(run) {
  const { page, Z, ok, shot, wait } = run, I = G.inside, tileRe = I.tile;
  if (!PORTAL || !fs.existsSync(path.join(PORTAL, 'home.html'))) { ok('the VR-Portal checkout is beside the game (as ../vr-portal), or given with --portal: playing inside the home needs its home.html', false, PORTAL || 'none found'); return; }
  const openHome = async () => { await page.waitForFunction(() => document.getElementById('go') && window.VRE && window.__home && window.__home.home, null, { timeout: 20000 }); await page.click('#go'); await page.waitForFunction(() => window.__home.sh.S.on && !window.__home.sh.S.counting, null, { timeout: 20000 }); await wait(500); };
  const gameFrame = async () => { for (let k = 0; k < 60; k++) { const f = page.frames().find((x) => x !== page.mainFrame() && x.url().includes('/' + SITE + '/')); if (f && await run.evalIn(f)(I.started || 'K && K.S.on').catch(() => false)) return f; await wait(250); } return null; };
  const selectTile = () => Z((re) => { const K = window.__home, ic = K.home.icons.find((i) => new RegExp(re).test(i.app.name)); if (!ic) return 'no tile'; ic.target.on.select(); return ic.app.inside === true ? 'inside' : 'not marked inside'; }, tileRe);
  const pressOpen = () => Z(() => { const w = window.__home.wins.get('card'); if (!w) return 'no card'; const sp = w.spec.spots.find((x) => /^Open/.test(typeof x.label === 'function' ? x.label() : x.label || '')); if (!sp) return 'no Open'; sp.select(); return 'opened'; });
  const leave = async (frame) => { await frame.evaluate((sel) => document.querySelector(sel).click(), I.exit || '#leave').catch(() => {}); await wait(1500); };
  Object.assign(run, { openHome, gameFrame, selectTile, pressOpen, leave, site: SITE });
  await page.goto(run.at + '/portal/home.html?stereo=1', { waitUntil: 'load' });
  await openHome(); await shot('01-home');
  if (I.store) await Z((kv) => { for (const k in kv) VRE.store.set(k, kv[k]); }, I.store); // choices as the game's own start page would have left them
  const tile = await selectTile(); await wait(500);
  ok('the home has a tile for ' + G.name + ', marked as a game that runs inside it', tile === 'inside', tile);
  const card = await pressOpen();
  ok('its card has an Open button', card === 'opened', card);
  const frame = await gameFrame();
  ok('opened from the home, the game starts by itself inside it, with no start page and nothing asked', !!frame, 'the game did not start within 15 s' + (run.errors.length ? ': ' + run.errors[0] : ''));
  if (frame) {
    const KF = run.evalIn(frame);
    const st = await KF(`({ playing: !!(${I.playing || G.playing}), host: !!VRE.host, setup: document.getElementById('setup') ? document.getElementById('setup').hidden : true })`);
    const hm = await Z(() => ({ game: !!window.__home.sh.S.game, tiles: window.__home.home.shown }));
    ok('it is being played on the home\'s own picture: the home has stepped back and knows a game is on', st.playing && st.host && st.setup && hm.game === true, JSON.stringify([st, hm]));
    if (RULES.inside && RULES.inside.playing) await RULES.inside.playing(run, frame);
    await wait(600); await shot('inside-home');
    await facts(run, KF);
    await leave(frame);
    const back = await Z(() => ({ game: !!window.__home.sh.S.game, tiles: window.__home.home.shown, frames: document.querySelectorAll('iframe').length, on: window.__home.sh.S.on }));
    ok('Exit goes back to the home: the game is taken away and the tiles are there again', back.game === false && back.tiles === true && back.frames === 0 && back.on === true, JSON.stringify(back));
    await shot('back-home');
  }
  if (RULES.inside && RULES.inside.after) await RULES.inside.after(run);
}

// ---------- the whole job ----------
(async () => {
  const chromiumOf = loadPlaywright().chromium;
  fs.mkdirSync(OUT, { recursive: true });
  console.log(G.name + '  |  repo: ' + REPO + '  |  engine: ' + (ENGINE ? ENGINE : 'the live site (no VR-Portal checkout beside the repo)') + '  |  pictures: ' + OUT);
  // before any browser: the page's own script must read as whole statements, or everything after is a timeout
  const pre = { mode: 'files', checks: [], shots: [], errors: [], facts: {} };
  { const html = fs.readFileSync(path.join(REPO, G.page || 'index.html'), 'utf8'); let bad = '';
    for (const x of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) { try { new Function(x[1]); } catch (e) { bad = e.message; } }
    pre.checks.push({ name: 'the page\'s script reads as whole statements (no slip of the keyboard in it)', pass: !bad });
    console.log('\n--- files ---\n' + (bad ? '  FAIL ' : '  ok   ') + pre.checks[0].name + (bad ? '  (got ' + bad + ')' : '')); }
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const at = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromiumOf.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const runs = [pre];
  for (const mode of MODES) {
    console.log('\n--- ' + mode + (mode === 'inside' ? ' the VR Portal home' : ' mode') + ' ---');
    const run = await newRun(browser, at, mode); runs.push(run);
    try { await (mode === 'inside' ? playInside(run) : playOwnPage(run)); }
    catch (e) { run.ok('the driver got through the ' + mode + ' run without getting stuck', false, String(e.message || e).split('\n')[0]); await run.shot('99-stuck').catch(() => {}); }
    if (run.shots.some((f) => !/99-stuck/.test(f))) run.ok('every picture shows something (none is nearly all one colour, as when the game draws no frames)', run.blank.length === 0, 'blank: ' + run.blank.join(', '));
    run.ok('no error on the page', run.errors.length === 0, run.errors.slice(0, 5).join(' | ') + (run.errors.length > 5 ? ' | and ' + (run.errors.length - 5) + ' more' : ''));
    await run.ctxB.close();
  }
  await browser.close(); server.close();

  const summary = { game: G.name, repo: REPO, engine: ENGINE || 'live site', pass: runs.every((r) => r.checks.every((c) => c.pass)),
    runs: runs.map((r) => ({ mode: r.mode, pass: r.checks.every((c) => c.pass), passed: r.checks.filter((c) => c.pass).length, checks: r.checks.length, failed: r.checks.filter((c) => !c.pass).map((c) => c.name), facts: r.facts, errors: r.errors, screenshots: r.shots })) };
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 1));
  console.log('\n===== ' + G.name + ': ' + (summary.pass ? 'PASS' : 'FAIL') + ' =====');
  for (const r of summary.runs) {
    console.log((r.pass ? '  PASS  ' : '  FAIL  ') + r.mode.padEnd(7) + r.passed + ' of ' + r.checks + ' checks' + (r.screenshots.length ? ', ' + r.screenshots.length + ' pictures in ' + path.dirname(r.screenshots[0]) : ''));
    for (const n of r.failed) console.log('          failed: ' + (n.length > 150 ? n.slice(0, 150) + '...' : n));
    if (Object.keys(r.facts).length) console.log('          ' + JSON.stringify(r.facts));
  }
  console.log('Look at the pictures before calling it good: a run can be green while the picture is wrong.' + (flag('json') ? '\n' + JSON.stringify(summary, null, 1) : '  (Full summary: ' + path.join(OUT, 'summary.json') + ')'));
  process.exit(summary.pass ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });

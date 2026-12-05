#!/usr/bin/env node
// Screenshots one model in the VR Portal 3D viewer, the way the repo's quick checks open it (desktop browser,
// stand-in camera and hand, one eye). Three pictures: whole, pulled apart, and one part picked.
//   NODE_PATH=$(npm root -g) node shot.cjs <VR-Portal folder> "<model title>" <out folder> [part number to pick, default 1]
// Needs Playwright (pre-installed in Claude's cloud containers: if require fails, set NODE_PATH as above or to
// /opt/node-tools/node_modules). Fetches three.js 0.128 once with npm into the temp folder, as the quick checks do.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), { execSync } = require('child_process');
const [root, title, out, pickArg] = process.argv.slice(2);
if (!root || !title || !out) { console.error('usage: node shot.cjs <VR-Portal folder> "<model title>" <out folder> [part]'); process.exit(1); }
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { for (const p of ['/opt/node-tools/node_modules', execSync('npm root -g').toString().trim()]) { try { ({ chromium } = require(path.join(p, 'playwright'))); break; } catch (_) {} } }
if (!chromium) { console.error('Playwright not found: set NODE_PATH to the folder that holds it.'); process.exit(1); }
const ROOT = path.resolve(root), dir = path.join(os.tmpdir(), 'vr-run-three'), three = path.join(dir, 'package/build/three.min.js');
if (!fs.existsSync(three)) { fs.mkdirSync(dir, { recursive: true }); execSync('npm pack three@0.128.0 --silent && tar xzf three-0.128.0.tgz', { cwd: dir, stdio: 'ignore' }); }
fs.mkdirSync(out, { recursive: true });
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const pg = await (await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, permissions: ['camera'] })).newPage();
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.route('**/three.min.js', (r) => r.fulfill({ path: three, contentType: 'text/javascript' }));
  await pg.route('**/vision_bundle.mjs*', (r) => r.fulfill({ path: path.join(ROOT, 'tests/fake-hands-v2.mjs'), contentType: 'text/javascript' }));
  await pg.addInitScript(() => { try { delete DeviceOrientationEvent.requestPermission; } catch (e) {} window.__fake = { on: false, pinch: false }; });
  await pg.goto('http://127.0.0.1:' + srv.address().port + '/home.html?stereo=0', { waitUntil: 'load' });
  await pg.waitForFunction(() => document.getElementById('go') && window.VRE && window.__home && window.__home.home, null, { timeout: 30000 });
  await pg.click('#go'); await pg.waitForFunction(() => window.__home.sh.S.on && !window.__home.sh.S.counting, null, { timeout: 30000 }); await pg.waitForTimeout(400);
  const info = await pg.evaluate(async (t) => { const K = __home; K.sh.head.test.look(0, 0); K.home.icons.find((i) => i.app.app === 'models').target.on.select(); await K.MODELS.ready;
    const i = K.MODELS.list.findIndex((m) => m.title === t || m.id === t); if (i < 0) return { err: 'not listed: ' + K.MODELS.list.map((m) => m.title).join(', ') };
    await K.MODELS.show(i); K.MODELS.v.pull(0); return { i, err: K.MODELS.err || null, parts: Object.keys(K.MODELS.v.groups).length }; }, title);
  if (info.err) { console.error(info.err); await b.close(); srv.close(); process.exit(1); }
  const shot = async (name, fn) => { await pg.evaluate(fn, Number(pickArg || 1)); await pg.waitForTimeout(2500); const f = path.join(out, name); await pg.screenshot({ path: f }); return f; };
  const files = [await shot('whole.png', () => {}), await shot('pulled-apart.png', () => __home.MODELS.v.pull(1)), await shot('part-picked.png', (n) => { const v = __home.MODELS.v; v.pull(0); v.pick(n); })];
  console.log(JSON.stringify({ model: title, list_position: info.i + 1, parts: info.parts, page_errors: errs, files }, null, 1));
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });

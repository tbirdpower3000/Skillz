#!/usr/bin/env node
// Adds a tile to a VR-Portal checkout. Window tile: apps.json entry, v2/src/parts/NN-<key>.js, home.html APPS entry,
// engine rebuilt, tile-count lines in tests/engine-v2.test.cjs. Page tile: apps.json entry and the test lines.
// Usage: node add-tile.cjs --repo <path> --kind window|page --name "X" --app <key> | --url <path>
//        --icon <emoji> --color #rrggbb --about "<=35 letters" [--badge <drawing>] [--group games|tools|home] [--inside] [--dry-run]
const fs = require('fs'), path = require('path'), cp = require('child_process');

const die = (m) => { console.error('add-tile: ' + m); process.exit(1); };
const argv = process.argv.slice(2), A = {};
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) die('unexpected "' + argv[i] + '"');
  const k = argv[i].slice(2);
  if (k === 'inside' || k === 'dry-run') A[k] = true;
  else if (['repo', 'kind', 'name', 'app', 'url', 'icon', 'color', 'about', 'group', 'badge'].includes(k)) { if (argv[i + 1] === undefined) die('--' + k + ' needs a value'); A[k] = argv[++i]; }
  else die('unknown option --' + k);
}
for (const k of ['repo', 'kind', 'name', 'icon', 'color', 'about']) if (!A[k]) die('--' + k + ' is required');
const root = path.resolve(A.repo), file = (f) => path.join(root, f), rd = (f) => fs.readFileSync(file(f), 'utf8');
for (const f of ['apps.json', 'home.html', 'scripts/build-v2.cjs', 'v2/src/parts', 'tests/engine-v2.test.cjs']) if (!fs.existsSync(file(f))) die(f + ' not found: is --repo a VR-Portal checkout?');
if (!['window', 'page'].includes(A.kind)) die('--kind must be window or page');
if (A.kind === 'window' && (!A.app || A.url)) die('a window tile needs --app <key> and no --url');
if (A.kind === 'page' && (!A.url || A.app)) die('a page tile needs --url <path> and no --app');
if (A.kind === 'window' && !/^[a-z][a-z0-9]*$/.test(A.app)) die('--app must be lowercase letters and digits, starting with a letter (it becomes VRE.<key>)');
if (A.kind === 'page' && !/^(\.\.?\/[\w./-]*|apps\/[\w./-]*|https:\/\/\S+)$/.test(A.url)) die('--url should be a path such as ../My-Game/ or apps/x/, or an https address');
if (A.inside && A.kind !== 'page') die('--inside is for page tiles only');
if (!/^#[0-9a-fA-F]{6}$/.test(A.color)) die('--color must be #rrggbb');
if ([...A.about].length > 35) die('--about is ' + [...A.about].length + ' letters; 35 at most');
if (/["'\\\n<>]/.test(A.name + A.about)) die('--name and --about may not hold quotes, backslashes, < or >');
if ([...new Intl.Segmenter().segment(A.icon)].length > 2) die('--icon: one emoji, or one or two letters');
if (A.group && !['games', 'tools', 'home'].includes(A.group)) die('--group must be games, tools or home');
const group = A.group || (A.kind === 'page' ? 'games' : 'tools');

// ---- refuse duplicates (and read what is there)
const appsText = rd('apps.json'), data = JSON.parse(appsText), list = data.apps;
const norm = (s) => String(s).trim().toLowerCase().replace(/\/+$/, '');
for (const a of list) {
  if (norm(a.name) === norm(A.name)) die('a tile named "' + a.name + '" already exists');
  if (A.app && a.app && norm(a.app) === norm(A.app)) die('app key "' + A.app + '" is already used by "' + a.name + '"');
  if (A.url && a.url && norm(a.url) === norm(A.url)) die('url "' + A.url + '" is already used by "' + a.name + '"');
}
const home = rd('home.html');
const homeLines = home.split('\n'), appsLine = homeLines.map((l) => l.trim()).indexOf('const APPS = {');
const appsAt = appsLine < 0 ? -1 : homeLines.slice(0, appsLine).reduce((n, l) => n + l.length + 1, 0);
if (A.kind === 'window') {
  if (homeLines.filter((l) => l.trim() === 'const APPS = {').length !== 1) die('home.html must have exactly one line that is just `const APPS = {`; not touching it');
  if (new RegExp('\\n    ' + A.app + ': \\(\\) =>').test(home)) die('home.html already has an APPS entry "' + A.app + '"');
}
const partsDir = file('v2/src/parts'), parts = fs.readdirSync(partsDir).filter((f) => /^\d\d-[a-z0-9-]+\.js$/.test(f)).sort();
if (A.kind === 'window' && parts.some((f) => f.replace(/^\d\d-|\.js$/g, '') === A.app)) die('a part for "' + A.app + '" already exists');
const next = String(Math.max(0, ...parts.map((f) => +f.slice(0, 2))) + 1).padStart(2, '0');
if (+next > 99) die('no part number left');

const changed = [], plan = [], manualEarly = [];
const put = (rel, text) => { plan.push([rel, text]); };

// ---- the badge: a tile's sign in the home's looks is one of the home's own drawings, chosen by app key or by name
// (v2/src/parts/14-icons.js). No drawing is invented here: name an existing one with --badge, or draw a new one by hand.
const iconsRel = 'v2/src/parts/14-icons.js', haveIcons = fs.existsSync(file(iconsRel));
let iconsText = haveIcons ? rd(iconsRel) : '', byApp = null, byName = null, drawings = [];
if (haveIcons) {
  byApp = /const BY_APP = \{[^}]*\};/.exec(iconsText); byName = /const BY_NAME = \[/.exec(iconsText);
  const dm = /const DRAW = \{\n([\s\S]*?)\n    \};/.exec(iconsText);
  drawings = dm ? [...dm[1].matchAll(/^      (\w+)\(x\)/gm)].map((m) => m[1]) : [];
}
let badgePlan = null;
if (byApp && byName && drawings.length) {
  const appRules = (() => { try { return new Function('return ' + /\{[^}]*\}/.exec(byApp[0])[0])(); } catch (e) { return {}; } })();
  const nameRules = (() => { try { return new Function('return ' + /const BY_NAME = (\[.*\]);/.exec(iconsText)[1])(); } catch (e) { return []; } })();
  const has = A.kind === 'window' ? !!appRules[A.app] || nameRules.some((r) => r[0].test(A.name)) : nameRules.some((r) => r[0].test(A.name));
  if (A.badge && !drawings.includes(A.badge)) die('--badge "' + A.badge + '" is not one of the home\'s drawings: ' + drawings.join(', ') + '.\nA new drawing has to be drawn by hand in ' + iconsRel + ' (DRAW), then use its name; this script does not invent art.');
  if (!A.badge && !has) die('the home has no drawing for this tile (quick.test fails without one). Add --badge <drawing> with one of: ' + drawings.join(', ') + '.\nFor a new drawing, add it by hand to DRAW in ' + iconsRel + ' first.');
  if (A.badge) badgePlan = A.badge;
} else if (A.badge) die('--badge given but this repo has no v2/src/parts/14-icons.js with DRAW, BY_APP and BY_NAME');

// ---- apps.json: before Settings (windows) or at the end (pages); text insert keeps the file's own layout
const entry = { name: A.name, icon: A.icon, kind: A.kind };
if (A.kind === 'window') entry.app = A.app; else entry.url = A.url;
entry.color = A.color.toLowerCase(); entry.about = A.about;
if (A.inside) entry.inside = true;
entry.group = group;
const line = '    ' + JSON.stringify(entry).replace(/^\{/, '{ ').replace(/\}$/, ' }').replace(/","/g, '", "').replace(/":/g, '": ').replace(/,"/g, ', "').replace(/: "/g, ': "') + ',\n';
let pos = -1;
if (A.kind === 'window') { const s = appsText.search(/"app":\s*"settings"/); if (s > 0) { const o = appsText.lastIndexOf('\n    {', s); if (o > 0) pos = o + 1; } }
if (pos < 0) { const e = appsText.lastIndexOf('\n  ]'); if (e < 0) die('apps.json has no end of the "apps" list I can find'); pos = e + 1; }
let ins = line;
if (pos === appsText.lastIndexOf('\n  ]') + 1) { // at the end: the previous entry needs its comma
  const before = appsText.slice(0, pos).replace(/\s+$/, '');
  put('apps.json', before + ',\n' + line.replace(/,\n$/, '\n') + appsText.slice(pos));
} else put('apps.json', appsText.slice(0, pos) + ins + appsText.slice(pos));
let after; try { after = JSON.parse(plan[0][1]); } catch (e) { die('internal: apps.json would not parse: ' + e.message); }
if (after.apps.length !== list.length + 1) die('internal: apps.json count');

// ---- the part and the home.html entry
const sq = (s) => "'" + s + "'";
if (A.kind === 'window') {
  const partName = next + '-' + A.app + '.js';
  put('v2/src/parts/' + partName, [
    '  // ---------- ' + A.app + ': ' + A.name + ' ----------',
    '  // ' + A.about,
    '  // VRE.' + A.app + '() gives the words the ' + A.name + ' window shows; the home\'s APPS entry draws them.',
    '  // The real work for this window goes here, in this part, not in home.html.',
    '  VRE.' + A.app + ' = function (o) {',
    '    o = o || {};',
    '    return { title: ' + sq(A.name) + ', lines: [' + sq(A.about) + '] };',
    '  };',
    ''].join('\n'));
  const entryJs = '    ' + A.app + ': () => wins.open({ id: ' + sq(A.app) + ', title: ' + sq(A.name) + ', w: 0.9, h: 0.62, draw(x, W) { wins.text(x, W, VRE.' + A.app + '().lines, { px: 44, y: 8 }); }, spots: [] }),\n';
  const lineEnd = home.indexOf('\n', appsAt) + 1;
  put('home.html', home.slice(0, lineEnd) + entryJs + home.slice(lineEnd));
}

// ---- the badge row in 14-icons.js
if (badgePlan) {
  const esc = A.name.toLowerCase().replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
  if (A.kind === 'window') put(iconsRel, iconsText.replace(/(const BY_APP = \{[^}]*?) \};/, (m, a) => a + ', ' + A.app + ": '" + badgePlan + "' };"));
  else put(iconsRel, iconsText.replace('const BY_NAME = [', "const BY_NAME = [[/" + esc + "/i, '" + badgePlan + "'], "));
}
// ---- groups: sizes before and after, the home's groupRow, and the wheel's counts in quick.test
const grpOf = (a) => a.group || (a.kind === 'page' ? 'games' : 'tools');
const GI = { games: 0, tools: 1, home: 2 }, sizeBefore = list.filter((a) => grpOf(a) === group).length, sizeAfter = sizeBefore + 1;
{
  const hp = plan.find((p) => p[0] === 'home.html'), ht = hp ? hp[1] : home, gm = ht.match(/groupRow: (\d+)/g) || [];
  if (gm.length !== 1) manualEarly.push('home.html: raise `groupRow` to at least ' + sizeAfter + ' (found ' + gm.length + ' places, so I left it)');
  else if (+/\d+/.exec(gm[0])[0] < sizeAfter) { const nt = ht.replace(/groupRow: \d+/, 'groupRow: ' + sizeAfter); if (hp) hp[1] = nt; else put('home.html', nt); }
  if (fs.existsSync(file('tests/quick.test.cjs'))) {
    let q = rd('tests/quick.test.cjs'), n = 0;
    q = q.replace(/(\.(?:pick|shown) === ')(\d+),(\d+),(\d+)(')/g, (m, a, x, y, z, e) => { const v = [+x, +y, +z]; if (v[GI[group]] !== sizeBefore || v.some((n2, i) => i !== GI[group] && n2 !== 0)) return m; v[GI[group]] = sizeAfter; n++; return a + v.join() + e; });
    if (n) put('tests/quick.test.cjs', q); else manualEarly.push('tests/quick.test.cjs: the wheel check holds the ' + group + ' count (' + sizeBefore + ' -> ' + sizeAfter + ') as a string like ' + [0, 1, 2].map((i) => (i === GI[group] ? sizeBefore : 0)).join() + '; none matched, so look for it');
  }
}
// ---- tile-count lines in tests/engine-v2.test.cjs
let t = rd('tests/engine-v2.test.cjs'); const manual = manualEarly.slice();
const bump = (re, label) => { const all = t.match(new RegExp(re.source, 'g')) || []; if (all.length !== 1) { manual.push('raise ' + label + ' by one (' + all.length + ' matches, so I left it)'); return; } t = t.replace(re, (s, a, n) => a + (+n + 1)); };
bump(/(pure\.real\[0\] === )(\d+)/, '`pure.real[0] === N`');
bump(/(h0\.icons === )(\d+)/, '`h0.icons === N`');
const rowRe = /row\('(games|tools|home)'\)\[1\] === '([^']*)'/g, names = after.apps.filter((a) => (a.group || (a.kind === 'page' ? 'games' : 'tools')) === group).map((a) => a.name);
const angles = names.map((_, i) => String(Math.round((i - (names.length - 1) / 2) * 16.2 * 10) / 10 + 0)).join();
const wordOf = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const oldN = names.length - 1;
let hit = false;
t = t.replace(rowRe, (s, g, v) => { if (g !== group) return s; hit = true; return "row('" + g + "')[1] === '" + names.join(',') + "'"; });
const angRe = new RegExp("row\\('" + group + "'\\)\\[3\\]\\.join\\(\\) === '[^']*'");
if (hit && angRe.test(t)) t = t.replace(angRe, "row('" + group + "')[3].join() === '" + angles + "'"); else hit = false;
if (hit) { // the spoken count in that check's title, e.g. "the six tools"
  const noun = { games: 'games', tools: 'tools', home: 'that are the home' }[group];
  const re = new RegExp('the (' + wordOf.slice(1).join('|') + ') ' + noun);
  if (re.test(t)) t = t.replace(re, 'the ' + (wordOf[names.length] || names.length) + ' ' + noun);
  else manual.push('change the number word for the ' + group + ' row in the title of the check "the tiles are set out in three groups"');
} else manual.push("update row('" + group + "') names and angles in the 'tiles are set out in three groups' check: names '" + names.join(',') + "', angles '" + angles + "'");
put('tests/engine-v2.test.cjs', t);

// ---- write; if the build fails, put every file back
const before = new Map();
const restore = () => { for (const [rel, old] of before) { if (old === null) fs.rmSync(file(rel), { force: true }); else fs.writeFileSync(file(rel), old); } };
const track = ['v2/vr-engine.js', ...plan.map((p) => p[0])];
if (A['dry-run']) { for (const [rel] of plan) console.log('would change ' + rel); process.exit(0); }
for (const rel of track) before.set(rel, fs.existsSync(file(rel)) ? fs.readFileSync(file(rel), 'utf8') : null);
for (const [rel, text] of plan) { fs.mkdirSync(path.dirname(file(rel)), { recursive: true }); fs.writeFileSync(file(rel), text); changed.push(rel); }
let built = '';
if (A.kind === 'window' || badgePlan) {
  const r = cp.spawnSync('node', ['scripts/build-v2.cjs'], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) { restore(); die('engine build failed, so nothing was changed:\n' + r.stderr + r.stdout); }
  built = r.stdout.trim();
}
for (const rel of changed) console.log('changed  ' + rel);
if (built) console.log('changed  v2/vr-engine.js  (' + built + ')');
console.log('\nTile "' + A.name + '" added (' + A.kind + ', group ' + group + '). Still by hand:');
let n = 1;
if (manual.length) for (const m of manual) console.log(' ' + n++ + '. tests/engine-v2.test.cjs: ' + m);
console.log(' ' + n++ + '. Add a check in tests/engine-v2.test.cjs that the new tile opens and closes (it must fail without the new code), then run that file once before pushing (seven minutes; CLAUDE.md says when).');
console.log(' ' + n++ + '. CHANGELOG.md: an entry for the new tile.');
console.log(' ' + n++ + '. README.md: one line in "Recent versions" (keep the newest five).');
console.log(' ' + n++ + '. Version bump as CLAUDE.md says (line 1 of v2/src/spatial.js, then node scripts/build-v2.cjs). This script does not bump it.');
console.log(' ' + n++ + '. Run: NODE_PATH=/opt/node-tools/node_modules node tests/quick.test.cjs');

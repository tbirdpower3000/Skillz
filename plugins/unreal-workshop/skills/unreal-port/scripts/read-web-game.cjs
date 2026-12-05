#!/usr/bin/env node
// read-web-game.cjs - pull what a port plan needs out of one of the owner's web VR games.
// Plain Node, nothing to install. Reads only; writes nothing unless --out is given.
//
//   node read-web-game.cjs <game repo folder> [--out facts.json]
//
// Prints JSON: name, version, the test hook (window.__<game>) and what it exposes, the tunable constants
// (UPPER_CASE names set to numbers, with the comment beside them), URL switches, sounds, saved-data keys,
// the shared-engine (VRE) parts used, the three.js version, and the README's controls and rules.
'use strict';
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const outIx = args.indexOf('--out');
const out = outIx >= 0 ? args.splice(outIx, 2)[1] : null;
const repo = args[0];
if (!repo || !fs.existsSync(repo) || !fs.statSync(repo).isDirectory()) {
  console.error('Usage: node read-web-game.cjs <game repo folder> [--out facts.json]');
  process.exit(1);
}

// ---------- the game's own code: top-level .html/.js and src/, not vendor, tests or tools ----------
const SKIP = new Set(['vendor', 'node_modules', '.git', '.github', '.claude', 'tests', 'test', 'ios', 'android', 'older', 'scripts', 'docs']);
function codeFiles(dir, depth = 0) {
  let list = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (depth < 2 && !SKIP.has(e.name) && !e.name.startsWith('.')) list = list.concat(codeFiles(p, depth + 1)); }
    else if (/\.(html?|m?js)$/i.test(e.name) && !/\.min\.js$/i.test(e.name)) list.push(p);
  }
  return list;
}
const files = codeFiles(repo);
const src = files.map((f) => ({ f: path.relative(repo, f), text: fs.readFileSync(f, 'utf8') }));
const all = src.map((s) => s.text).join('\n');
const readme = ['README.md', 'readme.md', 'Readme.md'].map((n) => path.join(repo, n)).find((p) => fs.existsSync(p));
const md = readme ? fs.readFileSync(readme, 'utf8') : '';

// ---------- name and version ----------
const title = (all.match(/<title>([^<]+)<\/title>/i) || [])[1];
const h1 = (md.match(/^#\s+(.+)$/m) || [])[1];
const name = (h1 || title || path.basename(path.resolve(repo))).trim();
let version = null, versionFrom = null;
const vm = all.match(/\bVERSION\s*=\s*['"`]([^'"`]+)['"`]/);
if (vm) { version = vm[1]; versionFrom = 'VERSION constant'; }
else {
  const rv = md.match(/^##\s*Versions?[\s\S]*?^\s*[-*]\s*\*\*(v?[\d.]+)\*\*/m);
  if (rv) { version = rv[1]; versionFrom = 'README version list'; }
}
const newest = (() => {
  const m = md.match(/^##\s*Versions?\b[\s\S]*?^\s*[-*]\s+(.+)$/m);
  return m ? clean(m[1]).slice(0, 300) : null;
})();

// ---------- the test hook ----------
let testHook = null;
const hm = all.match(/window\.(__[A-Za-z0-9_]+)\s*=\s*(\{[\s\S]{0,1200})/);
if (hm) {
  // the names inside the object literal at its top level
  const body = hm[2]; let depth = 0, cur = '', keys = [];
  for (const ch of body) {
    if ('{[('.includes(ch)) { depth++; if (depth === 1) continue; }
    if ('}])'.includes(ch)) { depth--; if (depth === 0) { keys.push(cur); break; } }
    if (depth === 1 && ch === ',') { keys.push(cur); cur = ''; continue; }
    if (depth === 1) cur += ch;
  }
  keys = keys.map((k) => (k.trim().match(/^(?:get\s+|async\s+)?([A-Za-z_$][\w$]*)/) || [])[1]).filter(Boolean);
  const said = md.split('\n').find((l) => l.includes('window.' + hm[1]));
  testHook = { name: 'window.' + hm[1], exposes: [...new Set(keys)], readme: said ? clean(said) : null };
} else {
  const bare = all.match(/window\.(__[A-Za-z0-9_]+)/);
  if (bare) testHook = { name: 'window.' + bare[1], exposes: [], readme: null };
}

// ---------- tunable constants: UPPER_CASE = number, with the comment on its line ----------
const constants = [];
const seen = new Set();
for (const s of src) {
  const lines = s.text.split('\n');
  lines.forEach((line, i) => {
    if (!/^\s*(?:const|let|var)\s/.test(line)) return; // declarations only
    const re = /(?:^|[\s,;(])(?:const|let|var)?\s*([A-Z][A-Z0-9_]*)\s*=\s*([^,;\n]+?)\s*(?=[,;]|\/\/|$)/g;
    let m;
    const code = line.replace(/\/\/.*$/, '');
    let comment = (line.match(/\/\/\s*(.+)$/) || [])[1];
    // a comment that runs on over the next lines (lines holding only a comment)
    for (let k = i + 1; comment && k < Math.min(lines.length, i + 3) && /^\s*\/\/\s*\S/.test(lines[k]); k++) comment += ' ' + lines[k].replace(/^\s*\/\/\s*/, '');
    while ((m = re.exec(code))) {
      const [, nm, rawVal] = m;
      if (nm === 'VERSION' || seen.has(nm)) continue;
      let val = rawVal.trim(), value = null, urlSwitch = null, unit = null;
      const q = val.match(/^\+?Q\.get\(\s*['"](\w+)['"]\s*\)\s*\|\|\s*(-?[\d.]+)$/);
      if (q) { urlSwitch = q[1]; value = +q[2]; }
      else if (/^-?\d[\d.]*(e-?\d+)?$/.test(val)) value = +val;
      else if (/^-?[\d.]+\s*\*\s*D$/.test(val)) { value = +val.split('*')[0]; unit = 'degrees'; }
      else if (/^\[\s*-?[\d.]+(\s*,\s*-?[\d.]+)*\s*\]$/.test(val)) value = JSON.parse(val);
      else if (/^\[\s*-?[\d.]/.test(val)) { const arr = line.slice(line.indexOf('[', m.index)).match(/^\[[-\d.,\s]+\]/); if (arr) value = JSON.parse(arr[0]); else continue; }
      else continue;
      seen.add(nm);
      constants.push(Object.assign({ name: nm, value }, unit ? { unit } : {}, urlSwitch ? { urlSwitch } : {}, comment ? { note: clean(comment).slice(0, 160) } : {}, { at: `${s.f}:${i + 1}` }));
    }
  });
}

// ---------- URL switches, sounds, saved data, engine parts ----------
const urlSwitches = uniq([...all.matchAll(/\bQ\.(?:get|has)\(\s*['"](\w+)['"]/g)].map((m) => m[1]));
const soundNames = uniq([
  ...[...all.matchAll(/\bsfx\(\s*['"]([\w-]+)['"]/g)].map((m) => m[1]),
  ...[...all.matchAll(/\bname\s*===\s*['"]([\w-]+)['"]\s*\)?\s*[{\w]/g)].filter((m) => /sfx|tone|hiss/.test(all.slice(m.index, m.index + 200))).map((m) => m[1]),
]);
const soundFiles = uniq([...all.matchAll(/['"]([^'"\s]+\.(?:mp3|wav|ogg|m4a|aac))['"]/gi)].map((m) => m[1]));
const madeInPage = /createOscillator|\btone\(|\bhiss\(|VRE\.sound\(/.test(all);
const toneCalls = (all.match(/\btone\(/g) || []).length;
const savedKeys = uniq([...all.matchAll(/\b(?:store|localStorage|VRE\.store)\.(?:get|set|getItem|setItem)\(\s*['"]([\w.-]+)['"]/g)].map((m) => m[1]));
const engineParts = (() => {
  const c = {};
  for (const m of all.matchAll(/\bVRE\.([A-Za-z_]\w*)/g)) c[m[1]] = (c[m[1]] || 0) + 1;
  return Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} (${n})`);
})();
const engineUrl = (all.match(/https?:\/\/[^'"\s]+vr-engine\.js/) || [])[0] || null;
const three = (all.match(/three\.js\/(r\d+)/) || all.match(/three@([\d.]+)/) || all.match(/three(?:\.min)?\.js[^'"]*?(r\d+)/) || [])[1] || null;
const threeParts = uniq([...all.matchAll(/new THREE\.([A-Z]\w+)/g)].map((m) => m[1])).sort();

// ---------- README: controls and rules ----------
function section(re) {
  const lines = md.split('\n');
  const at = lines.findIndex((l) => re.test(l));
  if (at < 0) return [];
  const outL = [];
  for (let i = at + 1; i < lines.length && !/^##\s/.test(lines[i]); i++) outL.push(lines[i]);
  // bullets, with their wrapped lines joined
  const items = [];
  for (const l of outL) {
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) items.push(l.replace(/^\s*([-*]|\d+\.)\s+/, ''));
    else if (items.length && /^\s{2,}\S/.test(l)) items[items.length - 1] += ' ' + l.trim();
  }
  return items.map((t) => clean(t).slice(0, 400)).slice(0, 16);
}
const controls = section(/^##\s*(Play|How to play|Controls)\b/i);
const testSwitchesReadme = section(/^##\s*(Test switches|For developers)\b/i);
const about = (() => { const p = md.split(/\n\s*\n/).find((b, i) => i > 0 && !/^\s*[#*[!]/.test(b.trim()) && b.trim().length > 40); return p ? clean(p).slice(0, 500) : null; })();

function clean(s) { return s.replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ').trim(); }
function uniq(a) { return [...new Set(a)]; }

const facts = {
  repo: path.basename(path.resolve(repo)),
  name, version, versionFrom, newestVersionNote: newest,
  about,
  files: src.map((s) => `${s.f} (${s.text.split('\n').length} lines)`),
  testHook,
  constants,
  urlSwitches,
  sounds: { named: soundNames, files: soundFiles, madeInPage, toneCalls },
  savedKeys,
  engine: { url: engineUrl, partsUsed: engineParts.slice(0, 30) },
  three: { version: three, objects: threeParts },
  readme: { controls, testSwitches: testSwitchesReadme },
};
const json = JSON.stringify(facts, null, 2);
if (out) { fs.writeFileSync(out, json + '\n'); console.error(`Wrote ${out}`); }
console.log(json);

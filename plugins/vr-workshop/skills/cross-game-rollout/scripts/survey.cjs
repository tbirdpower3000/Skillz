#!/usr/bin/env node
// Read-only survey of the VR game checkouts. fs reads only: no git, no network.
// Usage: node survey.cjs --root <folder holding the checkouts> [--json]
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const json = args.includes('--json');
const ri = args.indexOf('--root');
if (ri < 0 || !args[ri + 1]) {
  console.error('usage: node survey.cjs --root <folder holding the checkouts> [--json]');
  process.exit(2);
}
const root = path.resolve(args[ri + 1]);
const ENGINE_REPO = 'VR-Portal';

const read = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return null; } };
const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };
const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };

// Engine checkout
const portal = path.join(root, ENGINE_REPO);
const v1src = read(path.join(portal, 'v1', 'vr-engine.js'));
const v2src = read(path.join(portal, 'v2', 'src', 'spatial.js'));
const v1m = v1src && v1src.match(/const VRE\s*=\s*\{\s*version:\s*'([\d.]+)'/);
const v2m = v2src && v2src.split('\n')[0].match(/(\d+\.\d+\.\d+)/);
const engine = { v1: v1m ? v1m[1] : null, v2: v2m ? v2m[1] : null,
  ci: ciList(portal).length > 0,
  claude: exists(path.join(portal, 'CLAUDE.md')) };

function ciList(dir) {
  try { return fs.readdirSync(path.join(dir, '.github', 'workflows')).filter(f => /\.ya?ml$/.test(f)).sort(); }
  catch { return []; }
}

const warnings = [];
const games = [];
let names = [];
try { names = fs.readdirSync(root).sort(); } catch (e) { console.error('cannot read --root: ' + e.message); process.exit(2); }
for (const name of names) {
  try {
    const dir = path.join(root, name);
    if (name === ENGINE_REPO || !fs.statSync(dir).isDirectory()) continue;
    const html = read(path.join(dir, 'index.html'));
    // A game is any folder whose index.html loads the shared engine script.
    if (html === null || !/<script[^>]+src=["'][^"']*vr-engine\.js/i.test(html)) continue;
    let version = null;
    let m = html.match(/const VERSION\s*=\s*'([^']+)'/);
    if (m) version = m[1];
    else { m = html.match(/>(v[0-9A-Za-z]+\.[0-9]+)<\/span>/); if (m) version = m[1]; }
    let source = 'none', tagVer = null;
    m = html.match(/<script[^>]+src=["'][^"']*\/VR-Portal\/(v\d+)\/vr-engine\.js(\?v=(\d+\.\d+\.\d+))?/i);
    if (m) { source = m[1]; tagVer = m[3] || null; }
    // Requirements the games really state: a ?v=N.N.N on the engine script tag, a
    // VRE.version guard against a N.N.N string, or "engine N.N.N" inside a code comment
    // (// or /* ... */), which is how the games note the engine release a feature needs.
    const mentions = [];
    if (tagVer) mentions.push(tagVer);
    html.split('\n').forEach((line) => {
      for (const g of line.matchAll(/VRE\.version[^;\n]{0,40}?['"](\d+\.\d+\.\d+)['"]/g)) mentions.push(g[1]);
      const c = line.search(/\/\/|\/\*/);
      if (c < 0) return;
      for (const g of line.matchAll(/engine\s+(\d+\.\d+\.\d+)/gi)) if (g.index > c) mentions.push(g[1]);
    });
    const major = source.startsWith('v') ? source.slice(1) : null;
    const same = major ? mentions.filter(v => v.split('.')[0] === major) : [];
    const needed = same.length ? [...same].sort(cmp).pop() : null;
    const others = [...new Set(mentions.filter(v => major && v.split('.')[0] !== major))];
    games.push({ name, version: version || '?', needed, others, source,
      ci: ciList(dir), claude: exists(path.join(dir, 'CLAUDE.md')) });
  } catch (e) { warnings.push(`${name}: skipped, could not be read (${e.code || e.message}).`); }
}
if (!games.length) warnings.push('No game folders found under --root (looked for index.html loading vr-engine.js).');
if (!v1m) warnings.push(`${ENGINE_REPO} v1 engine version not found under ${portal}: ${v1src === null ? 'v1/vr-engine.js is missing' : 'unparsable'}. Clone or pull ${ENGINE_REPO} into --root; engine checks are skipped.`);
if (!v2m) warnings.push(`${ENGINE_REPO} v2 version not found: ${v2src === null ? 'v2/src/spatial.js is missing' : 'unparsable'}.`);
for (const g of games) {
  const have = g.source === 'v1' ? engine.v1 : g.source === 'v2' ? engine.v2 : null;
  if (g.needed && have && cmp(g.needed, have) > 0)
    warnings.push(`${g.name} needs engine ${g.needed} but the ${ENGINE_REPO} checkout has ${g.source} ${have}: the checkout is probably behind GitHub; pull it before trusting this.`);
}

const withCi = games.filter(g => g.ci.length), noCi = games.filter(g => !g.ci.length);
const order = [{ name: ENGINE_REPO, note: `engine: change v1, run node scripts/build-v2.cjs, run checks, push, wait for the site` },
  ...withCi.map(g => ({ name: g.name, note: 'bump VERSION and README version list' })),
  ...noCi.map(g => ({ name: g.name, note: 'bump VERSION and README version list; flagged: no checks' + (g.claude ? '' : ', no CLAUDE.md') }))];

if (json) {
  console.log(JSON.stringify({ root, engine, games, order, warnings }, null, 2));
  process.exit(0);
}

const rows = [['repo', 'version', 'engine needed', 'engine src', 'CI', 'CLAUDE.md']];
rows.push([ENGINE_REPO, `v1 ${engine.v1 || 'MISSING'}, v2 ${engine.v2 || 'MISSING'}`, '-', '-',
  engine.ci ? 'CI ' + ciList(portal).join(', ') : 'no CI', engine.claude ? 'yes' : 'no']);
for (const g of games) {
  let need = g.needed || 'none stated';
  if (g.others.length) need += ` (also names ${g.others.join(', ')})`;
  rows.push([g.name, g.version, need, g.source, g.ci.length ? 'CI ' + g.ci.join(', ') : 'no CI', g.claude ? 'yes' : 'no CLAUDE.md']);
}
const w = rows[0].map((_, i) => Math.max(...rows.map(r => r[i].length)));
rows.forEach((r, k) => {
  console.log(r.map((c, i) => c.padEnd(w[i])).join(' | ').trimEnd());
  if (k === 0) console.log(w.map(n => '-'.repeat(n)).join('-+-'));
});
console.log('\nRollout order (engine first):');
order.forEach((o, i) => console.log(`  ${i + 1}. ${o.name}  - ${o.note}`));
if (warnings.length) { console.log('\nWarnings:'); warnings.forEach(x => console.log('  ! ' + x)); }
process.exit(0);

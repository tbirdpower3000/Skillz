#!/usr/bin/env node
// Lists every SKILL.md under the given folders: name, one-line description, source path, files.
// Flags duplicate names. Usage: node collect.cjs [--json] [--depth N] <folder-or-skill>...
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2);
const json = args.includes('--json');
let maxDepth = 4;
const di = args.indexOf('--depth'); if (di >= 0) { maxDepth = +args[di + 1]; args.splice(di, 2); }
const roots = args.filter(a => !a.startsWith('--'));
if (!roots.length) { console.error('usage: node collect.cjs [--json] [--depth N] <folder>...'); process.exit(2); }
const SKIP = new Set(['.git', 'node_modules']);

function frontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const out = {}; const lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const k = lines[i].match(/^([A-Za-z_-]+):\s*(.*)$/); if (!k) continue;
    let v = k[2];
    if (/^[>|][+-]?$/.test(v)) { v = ''; while (i + 1 < lines.length && /^\s+/.test(lines[i + 1])) v += ' ' + lines[++i].trim(); }
    else if (/^".*"$/.test(v)) { try { v = JSON.parse(v); } catch { v = v.slice(1, -1); } }
    else if (/^'.*'$/.test(v)) v = v.slice(1, -1).replace(/''/g, "'");
    out[k[1]] = String(v).trim();
  }
  return out;
}
function listFiles(dir, base = dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(p, base, acc); else acc.push(path.relative(base, p));
  }
  return acc.sort();
}
function find(dir, depth, acc) {
  if (fs.existsSync(path.join(dir, 'SKILL.md'))) { acc.push(dir); return; }
  if (depth <= 0) return;
  let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) if (e.isDirectory() && !SKIP.has(e.name)) find(path.join(dir, e.name), depth - 1, acc);
}
const dirs = []; for (const r of roots) find(path.resolve(r.replace(/^~(?=\/|$)/, process.env.HOME || '~')), maxDepth, dirs);
const skills = dirs.map(d => {
  const fm = frontmatter(fs.readFileSync(path.join(d, 'SKILL.md'), 'utf8')) || {};
  const desc = (fm.description || '').replace(/\s+/g, ' ');
  const first = (desc.match(/^.*?[.!?](?=\s|$)/) || [desc])[0];
  return { name: fm.name || path.basename(d), folder: path.basename(d), description: first.length > 160 ? first.slice(0, 157) + '...' : first,
    source: d, files: listFiles(d), frontmatterOk: !!(fm.name && fm.description) };
});
const count = {}; skills.forEach(s => count[s.name] = (count[s.name] || 0) + 1);
skills.forEach(s => s.duplicate = count[s.name] > 1);
if (json) { console.log(JSON.stringify(skills, null, 2)); process.exit(0); }
for (const s of skills) {
  console.log(`${s.name}${s.duplicate ? '  [DUPLICATE NAME]' : ''}${s.frontmatterOk ? '' : '  [BAD FRONTMATTER]'}`);
  console.log(`  what:   ${s.description}`);
  console.log(`  source: ${s.source}`);
  console.log(`  files:  ${s.files.length} (${s.files.slice(0, 8).join(', ')}${s.files.length > 8 ? ', ...' : ''})`);
}
const dups = Object.keys(count).filter(n => count[n] > 1);
console.log(`\n${skills.length} skills found.` + (dups.length ? ` Duplicate names: ${dups.join(', ')} (pick one source for each).` : ' No duplicates.'));

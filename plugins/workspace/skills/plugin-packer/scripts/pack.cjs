#!/usr/bin/env node
// Builds a Claude Code marketplace folder from a groups file. Never pushes anything.
// Usage: node pack.cjs --groups groups.json --out <marketplace-folder> [--drop-evals] [--no-validate]
const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const A = process.argv.slice(2); const opt = {};
for (let i = 0; i < A.length; i++) { if (A[i] === '--groups') opt.groups = A[++i]; else if (A[i] === '--out') opt.out = A[++i]; else if (A[i] === '--drop-evals') opt.dropEvals = 1; else if (A[i] === '--no-validate') opt.noValidate = 1; }
if (!opt.groups || !opt.out) { console.error('usage: node pack.cjs --groups groups.json --out <folder> [--drop-evals] [--no-validate]'); process.exit(2); }
const home = p => p.replace(/^~(?=\/|$)/, process.env.HOME || require('os').homedir());
const OUT = path.resolve(home(opt.out)), here = __dirname;
const G = JSON.parse(fs.readFileSync(path.resolve(home(opt.groups)), 'utf8'));
const SKIPNAMES = new Set(['NOTES-FOR-OWNER.md', '.git', 'node_modules', '.DS_Store']);
const die = m => { console.error('pack: ' + m); process.exit(1); };
if (!G.name || !G.owner || !G.owner.name || !Array.isArray(G.plugins)) die('groups file needs name, owner {name}, plugins[]');
if (G.owner.email) die('owner.email is not allowed in a public marketplace');
const owner = G.owner.name, license = G.license || 'MIT';
const repo = G.repo || `${owner}/${path.basename(OUT)}`;

// Machine paths in .md copies become portable text. Other files are left alone, so the scan reports them.
const REWRITES = [[/\s*\(https?:\/\/claude\.ai\/[^)\s]*\)/g, ''], [/https?:\/\/claude\.ai\/(?:artifact|code|chat|share)\/[\w-]+/g, '(private link removed)'], [/(?<![A-Za-z0-9_.~$\/-])\/tmp\//g, '$TMPDIR/'], [/(?<![A-Za-z0-9_.~$\/-])\/(?:root|home\/[A-Za-z0-9_-]+|Users\/[A-Za-z0-9_-]+)\//g, '~/']]; // privacy-scan: pattern-line
const fixed = [];
function frontmatterKeys(text) { const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/); if (!m) return null; const o = {}; let last; for (const l of m[1].split(/\r?\n/)) { const k = l.match(/^([A-Za-z_-]+):\s*(.*)$/); if (k) { o[k[1]] = k[2]; } } return o; }
function oneLine(desc) { const d = desc.replace(/^"|"$/g, '').replace(/\s+/g, ' '); const f = (d.match(/^.*?[.!?](?=\s|$)/) || [d])[0]; return f.length > 200 ? f.slice(0, 197) + '...' : f; }
function copyTree(src, dst, rel, ctx) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (SKIPNAMES.has(e.name) || (opt.dropEvals && e.isDirectory() && e.name === 'evals')) continue;
    const s = path.join(src, e.name), d = path.join(dst, e.name), r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) copyTree(s, d, r, ctx);
    else if (e.isFile()) {
      if (/\.md$/i.test(e.name)) {
        const buf = fs.readFileSync(s); let text = buf.toString('utf8'); if (buf.includes(0)) { fs.copyFileSync(s, d); continue; }
        const lines = text.split('\n');
        lines.forEach((ln, i) => { let n = ln; for (const [re, to] of REWRITES) n = n.replace(re, to); if (n !== ln) { fixed.push(`${ctx}/${r}:${i + 1}`); lines[i] = n; } });
        fs.writeFileSync(d, lines.join('\n')); fs.chmodSync(d, fs.statSync(s).mode);
      } else fs.copyFileSync(s, d);
    }
  }
}
function listAll(dir, base = dir, acc = []) { for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) { const p = path.join(dir, e.name); if (e.isDirectory()) listAll(p, base, acc); else acc.push(path.relative(base, p)); } return acc; }
function hashDir(dir, extra) { const h = crypto.createHash('sha256'); h.update(extra); for (const f of listAll(dir)) { h.update('\0' + f + '\0'); h.update(fs.readFileSync(path.join(dir, f))); } return h.digest('hex'); }
const write = (p, t) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); };
const bumpMinor = v => { const [a, b] = v.split('.').map(Number); return `${a}.${b + 1}.0`; };

const statePath = path.join(OUT, '.pack-state.json');
const state = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : { plugins: {} };
const newState = { plugins: {} }; const results = []; const problems = [];
fs.mkdirSync(path.join(OUT, 'plugins'), { recursive: true });

for (const g of G.plugins) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(g.name || '')) die(`bad plugin name: ${g.name}`);
  const deps = Array.isArray(g.dependencies) ? g.dependencies : [];
  if (!Array.isArray(g.skills)) g.skills = [];
  if (!g.description || (!g.skills.length && !deps.length)) die(`plugin ${g.name} needs a description and skills[] or dependencies[]`);
  for (const d of deps) if (!G.plugins.some(x => x.name === d && x !== g)) die(`plugin ${g.name} depends on ${d}, which is not in the groups file`);
  const pdir = path.join(OUT, 'plugins', g.name);
  fs.rmSync(path.join(pdir, 'skills'), { recursive: true, force: true });
  const skills = [];
  for (const sp of g.skills) {
    const src = path.resolve(home(sp));
    if (!fs.existsSync(path.join(src, 'SKILL.md'))) die(`no SKILL.md in skill source ${sp}`);
    const folder = path.basename(src), dst = path.join(pdir, 'skills', folder);
    if (fs.existsSync(dst)) die(`two skills named ${folder} in plugin ${g.name}`);
    copyTree(src, dst, '', `${g.name}/${folder}`);
    const text = fs.readFileSync(path.join(dst, 'SKILL.md'), 'utf8'), fm = frontmatterKeys(text);
    if (!fm) problems.push(`${g.name}/${folder}: SKILL.md has no frontmatter`);
    else {
      const nm = (fm.name || '').replace(/^["']|["']$/g, '');
      if (!nm) problems.push(`${g.name}/${folder}: frontmatter has no name`); else if (nm !== folder) problems.push(`${g.name}/${folder}: frontmatter name "${nm}" differs from folder`);
      if (!fm.description) problems.push(`${g.name}/${folder}: frontmatter has no description`);
      const extraKeys = Object.keys(fm).filter(k => k !== 'name' && k !== 'description'); if (extraKeys.length) problems.push(`${g.name}/${folder}: extra frontmatter keys: ${extraKeys.join(', ')}`);
    }
    skills.push({ name: folder, description: oneLine(fm && fm.description || ''), files: listAll(dst).length });
  }
  const keywords = g.keywords || [g.name, 'claude-code', 'skills'];
  const meta = JSON.stringify([g.description, keywords, license, owner, deps]);
  const hash = g.skills.length ? hashDir(path.join(pdir, 'skills'), meta) : require('crypto').createHash('sha256').update(meta).digest('hex');
  const prev = state.plugins[g.name];
  const version = !prev ? '1.0.0' : prev.hash === hash ? prev.version : bumpMinor(prev.version);
  const status = !prev ? 'new' : prev.hash === hash ? 'unchanged' : 'changed';
  newState.plugins[g.name] = { version, hash };
  write(path.join(pdir, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: g.name, version, description: g.description, author: { name: owner }, homepage: `https://github.com/${repo}`, repository: `https://github.com/${repo}`, license, keywords, ...(deps.length ? { dependencies: deps } : {}) }, null, 2) + '\n');
  if (!g.skills.length) write(path.join(pdir, 'README.md'), `# ${g.name}\n\n${g.description}\n\nPart of the \`${G.name}\` marketplace. This plugin holds no skills of its own: installing it installs every plugin it depends on, in one step.\n\n## Installs\n\n${deps.map(d => `- \`${d}\`: ${(G.plugins.find(x => x.name === d) || {}).description || ''}`).join('\n')}\n\n## Install\n\n\`\`\`\n/plugin marketplace add ${repo}\n/plugin install ${g.name}@${G.name}\n\`\`\`\n\nEach plugin can still be installed or removed on its own.\n`);
  else write(path.join(pdir, 'README.md'), `# ${g.name}\n\n${g.description}\n\nPart of the \`${G.name}\` marketplace.\n\n## Skills\n\n${skills.map(s => `- \`${s.name}\`: ${s.description}`).join('\n')}\n\n## Install\n\n\`\`\`\n/plugin marketplace add ${repo}\n/plugin install ${g.name}@${G.name}\n\`\`\`\n\nInstalled as a plugin, skills are namespaced, for example \`/${g.name}:${skills[0].name}\`.\n`);
  results.push({ g, skills, version, status, prev: prev && prev.version });
}
const known = new Set(G.plugins.map(g => g.name));
for (const d of fs.readdirSync(path.join(OUT, 'plugins'))) if (!known.has(d)) problems.push(`plugins/${d} is not in the groups file (left in place; delete it by hand if unwanted)`);

write(path.join(OUT, '.claude-plugin', 'marketplace.json'), JSON.stringify({
  $schema: 'https://anthropic.com/claude-code/marketplace.schema.json', name: G.name, description: G.description || `Claude Code plugins by ${owner}`, owner: { name: owner },
  plugins: G.plugins.map(g => ({ name: g.name, description: g.description, source: `./plugins/${g.name}`, category: g.category || 'development', homepage: `https://github.com/${repo}` })) }, null, 2) + '\n');
write(path.join(OUT, 'README.md'), `# ${G.name}\n\n${G.description || `Claude Code plugins by ${owner}.`}\n\n## Install\n\n\`\`\`\n/plugin marketplace add ${repo}\n/plugin install <plugin>@${G.name}\n\`\`\`\n\n## Plugins\n\n${results.map(r => `### ${r.g.name} (${r.version})\n\n${r.g.description}\n\n${r.skills.map(s => `- \`${s.name}\`: ${s.description}`).join('\n')}\n\nInstall: \`/plugin install ${r.g.name}@${G.name}\`\n`).join('\n')}\n## License\n\n${license}\n`);
if (license === 'MIT') write(path.join(OUT, 'LICENSE'), `MIT License\n\nCopyright (c) ${new Date().getFullYear()} ${owner}\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the "Software"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n`);
if (!fs.existsSync(path.join(OUT, '.git'))) cp.spawnSync('git', ['init', '-q'], { cwd: OUT });

// checks
let ok = problems.filter(p => !/not in the groups file|extra frontmatter/.test(p)).length === 0;
const scan = cp.spawnSync('node', [path.join(here, 'privacy-scan.cjs'), ...(G.privacyAllow || []).flatMap((r) => ['--allow', r]), OUT], { encoding: 'utf8' });
const scanText = (scan.stdout || '') + (scan.stderr || ''); if (scan.status !== 0) ok = false;
const valLines = [];
if (!opt.noValidate) {
  const bin = process.env.CLAUDE_BIN || (fs.existsSync('/opt/node22/bin/claude') ? '/opt/node22/bin/claude' : 'claude');
  for (const t of [OUT, ...G.plugins.map(g => path.join(OUT, 'plugins', g.name))]) {
    const r = cp.spawnSync(bin, ['plugin', 'validate', t], { encoding: 'utf8' });
    const out = ((r.stdout || '') + (r.stderr || '')).split('\n').map(s => s.trim()).filter(Boolean);
    const verdict = out.filter(l => /^(√|✔|✘|✗|×)/.test(l) || /Validation (passed|failed)/i.test(l)).pop() || out.pop() || '(no output)';
    valLines.push(`${r.status === 0 ? 'PASS' : 'FAIL'}  ${path.relative(OUT, t) || '(marketplace)'}: ${verdict}`);
    if (r.status !== 0) { ok = false; out.filter(l => /error|✘|✗/i.test(l)).slice(0, 5).forEach(l => valLines.push('      ' + l)); }
  }
}
console.log(`Marketplace ${G.name} at ${OUT}\n`);
for (const r of results) console.log(`  ${r.g.name.padEnd(16)} v${r.version}  ${String(r.skills.length).padStart(2)} skills  [${r.status}${r.status === 'changed' ? ' from ' + r.prev : ''}]`);
console.log(`\nPrivacy: ${scanText.trim()}`);
if (fixed.length) console.log(`Machine paths rewritten in packed copies (sources untouched):\n  ${fixed.join('\n  ')}`);
if (valLines.length) console.log(`\nValidate:\n  ${valLines.join('\n  ')}`);
if (problems.length) console.log(`\nNotes:\n  ${problems.join('\n  ')}`);
if (ok) { fs.writeFileSync(statePath, JSON.stringify(newState, null, 2) + '\n'); console.log('\nResult: OK. Nothing was pushed. Ship it with the safe-push skill / your repo rules.'); }
else { console.log('\nResult: FAILED. Versions not saved. Fix the lines above and run again. Nothing was pushed.'); process.exit(1); }

#!/usr/bin/env node
// Scans a folder for things that must not be published. Exit 1 and list file:line on any finding.
// Usage: node privacy-scan.cjs [--allow REGEX]... <folder>...   (.git is skipped)
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), extra = [], roots = [];
for (let i = 0; i < args.length; i++) { if (args[i] === '--allow') extra.push(new RegExp(args[++i], 'g')); else roots.push(args[i]); }
if (!roots.length) { console.error('usage: node privacy-scan.cjs [--allow REGEX] <folder>...'); process.exit(2); }
// Allowed: the owner's own public repo and pages URLs (also lets git@github.com:tbirdpower3000/... through).
const ALLOW = [/https?:\/\/(?:www\.)?github\.com\/tbirdpower3000(?:\/[\w.\-]*)*/gi, /git@github\.com:tbirdpower3000\/[\w.\-]+/gi,
  /https?:\/\/tbirdpower3000\.github\.io(?:\/[\w.\-~%]*)*/gi, /tbirdpower3000\.github\.io/gi, ...extra];
const RULES = [
  ['email address', /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/],
  ['token/key-like string', /\b(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[abprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}|eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,})/],
  ['token/key-like string', /\bBearer\s+[A-Za-z0-9._~+\/-]{24,}/],
  ['token/key-like string', /(?:api[_-]?key|secret|token|passw(?:or)?d)["']?\s*[:=]\s*["'][A-Za-z0-9_\-+\/=]{16,}["']/i],
  ['private key block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['absolute machine path', /(?<![A-Za-z0-9_.~$\/-])\/(?:root|tmp|home|Users)(?=\/|\b(?![.\-]))/],
  ['absolute machine path', /\b[A-Za-z]:\\(?:Users|Documents and Settings)\\/],
  ['session URL', /claude\.ai\/(?:code|chat|share|artifact)\/[\w-]+/],
  ['session id', /\bsession_[0-9A-Za-z]{12,}/],
];
const findings = []; let files = 0;
function walk(p) {
  const st = fs.statSync(p);
  if (st.isDirectory()) { for (const e of fs.readdirSync(p)) if (e !== '.git' && e !== 'node_modules') walk(path.join(p, e)); return; }
  const buf = fs.readFileSync(p); if (buf.includes(0)) return; files++;
  buf.toString('utf8').split(/\r?\n/).forEach((line, i) => {
    if (/privacy-scan:\s*pattern-line/.test(line)) return; // a line that defines or documents the scan's own patterns
    let l = line; for (const a of ALLOW) l = l.replace(a, ' '); for (const a of extra) l = l.replace(a, ' ');
    for (const [what, re] of RULES) { const m = l.match(re); if (m) findings.push(`${p}:${i + 1}: ${what}: ${m[0].length > 50 ? m[0].slice(0, 47) + '...' : m[0]}`); }
  });
}
for (const r of roots) walk(path.resolve(r));
if (findings.length) { console.log(findings.join('\n')); console.log(`privacy-scan: ${findings.length} finding(s) in ${files} files`); process.exit(1); }
console.log(`privacy-scan: clean (${files} files)`);

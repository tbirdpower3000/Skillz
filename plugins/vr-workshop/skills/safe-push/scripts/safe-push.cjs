#!/usr/bin/env node
// safe-push: the whole "finish and publish a change" routine for tbirdpower3000's repos, one step at a time.
// It stops at the first step that fails, and the push is a command of its own that only runs when every
// step before it passed. It never commits, never forces a push, and never changes a file except by running
// the repo's own build.
//
//   node safe-push.cjs                 run every step, push, wait for GitHub's result
//   node safe-push.cjs --dry-run       every step except the push and the wait (uncommitted work is allowed)
//   node safe-push.cjs --wait-only     only read GitHub's result for the commit that is checked out
//   node safe-push.cjs --repo DIR      work in DIR instead of the current folder
//   node safe-push.cjs --full          VR-Portal: also run the seven-minute full set here
//   node safe-push.cjs --check "CMD"   one more check to run (repeatable): for anything the repo's CLAUDE.md asks
//                                      for that this script does not know about
//
// Exit codes: 0 all good (or a clean dry run) · 1 stopped before the push, nothing was sent ·
//             2 pushed, and GitHub's checks are red · 3 pushed, but GitHub's result could not be read
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm');
const { spawnSync } = require('child_process');

// ---------- arguments ----------
const argv = process.argv.slice(2), opt = { repo: process.cwd(), dry: false, waitOnly: false, full: false, extra: [] };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--dry-run') opt.dry = true;
  else if (a === '--wait-only') opt.waitOnly = true;
  else if (a === '--full') opt.full = true;
  else if (a === '--repo') opt.repo = path.resolve(argv[++i] || '.');
  else if (a === '--check') opt.extra.push(argv[++i] || '');
  else if (a === '--help' || a === '-h') { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 17).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); process.exit(0); }
  else { console.error('Unknown option: ' + a + ' (see --help)'); process.exit(1); }
}

// ---------- small tools ----------
class Stop extends Error {}
const steps = [], todo = [];
const say = (s) => console.log(s);
function sh(cmd, args, o = {}) {
  const r = spawnSync(cmd, args, Object.assign({ cwd: opt.repo, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }, o));
  return { code: r.status == null ? (r.error && r.error.code === 'ETIMEDOUT' ? 124 : 1) : r.status, out: (r.stdout || '') + (r.stderr || ''), stdout: r.stdout || '', missing: !!(r.error && r.error.code === 'ENOENT'), timedOut: !!(r.error && r.error.code === 'ETIMEDOUT') };
}
const git = (...args) => sh('git', args);
const gitOk = (...args) => { const r = git(...args); if (r.code !== 0) throw new Stop('git ' + args.join(' ') + ' failed:\n' + r.out.trim()); return r.stdout.trim(); };
const exists = (f) => fs.existsSync(path.join(opt.repo, f));
const read = (f) => fs.readFileSync(path.join(opt.repo, f), 'utf8');
const lines = (s) => s.split('\n').map((l) => l.trim()).filter(Boolean);
const tail = (s, n) => s.trimEnd().split('\n').slice(-n).map((l) => (l.length > 400 ? l.slice(0, 400) + ' …' : l)).join('\n');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const bare = (v) => String(v).replace(/^v(?=\d)/, '');
const GATE = '.claude/skills/ship-gate/prepush.cjs';
const SKIP = /(^|\/)(older|vendor|node_modules|test-output|bot-output|_games)\//;

async function step(name, fn) {
  say('\n== ' + name);
  try {
    const note = await fn();
    steps.push({ name, state: note && note.skip ? 'skipped' : 'ok', note: note ? note.skip || note.note || '' : '' });
    say((note && note.skip ? '   skipped: ' + note.skip : '   ok' + (note && note.note ? ': ' + note.note : '')));
  } catch (e) {
    if (!(e instanceof Stop)) e = new Stop('The script itself tripped (' + (e && e.stack || e) + ')');
    steps.push({ name, state: 'FAILED', note: e.message });
    say('   STOPPED: ' + e.message.split('\n').join('\n   '));
    throw e;
  }
}

// ---------- what kind of repo this is ----------
const S = {}; // facts found along the way
function facts() {
  if (!fs.existsSync(path.join(opt.repo, '.git'))) throw new Stop(opt.repo + ' is not the top folder of a git repo.');
  S.branch = gitOk('rev-parse', '--abbrev-ref', 'HEAD');
  if (S.branch === 'HEAD') throw new Stop('No branch is checked out (a rebase may be half done). Finish or abort it first.');
  S.main = defaultBranch();
  S.url = gitOk('remote', 'get-url', '--push', 'origin');
  S.github = /github\.com[:/]/.test(S.url);
  S.portal = exists('scripts/build-v2.cjs') && exists('v2/src/spatial.js');
  // the repo's own pre-push gate (VR-Portal from 2.87): when it is there, it is a required step, and this script
  // leaves to it what it checks (the build, the quick set, the version in the home, cell.json, the README's status
  // line and the changelog, the grade in the notes, private details, uncommitted work, main having moved)
  S.gate = exists(GATE);
  S.pages = files().filter((f) => /\.html?$/.test(f));
  S.house = S.portal || exists('.claude/skills/grader/SKILL.md') || S.pages.some((p) => /tbirdpower3000\.github\.io\/VR-Portal/.test(read(p)))
    || (exists('CLAUDE.md') && /grader|85%/.test(read('CLAUDE.md')));
  S.base = baseRef();
}
// the branch that goes live: what origin/HEAD says, else what the remote itself says; null when neither can tell
function defaultBranch() {
  const head = git('symbolic-ref', '--short', 'refs/remotes/origin/HEAD');
  if (head.code === 0 && head.stdout.trim()) return head.stdout.trim().replace(/^origin\//, '');
  const show = sh('git', ['remote', 'show', 'origin'], { timeout: 60000 }), m = /HEAD branch: (\S+)/.exec(show.stdout);
  return show.code === 0 && m && m[1] !== '(unknown)' ? m[1] : null;
}
// the workflow files GitHub may run on a push (or a pull request): the checks that stand between a push and the
// phone. Read loosely on purpose: a file is counted unless it never mentions a push or a pull request at all
// (a schedule-only job), so an unusual way of writing "on: push" cannot make the checks look absent.
function pushFlows() {
  const dir = path.join(opt.repo, '.github/workflows');
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f) && /\b(push|pull_request)\b/.test(fs.readFileSync(path.join(dir, f), 'utf8'))) : [];
}
// every file git knows about or would add (tracked, and new ones not ignored), less the folders that are copies
function files() { return lines(gitOk('ls-files', '-co', '--exclude-standard')).filter((f) => !SKIP.test(f) && exists(f)); }
// the commit on the remote this work started from; null when the remote has nothing to compare with
function baseRef() {
  for (const ref of ['origin/' + S.branch].concat(S.main ? ['origin/' + S.main] : [])) {
    if (git('rev-parse', '--verify', '--quiet', ref).code === 0) { const mb = git('merge-base', 'HEAD', ref); return mb.code === 0 ? mb.stdout.trim() : gitOk('rev-parse', ref); }
  }
  return null;
}
// every file this change touches: commits not yet on the remote, plus work not yet committed, plus new files
function changed() {
  const set = new Set(lines(git('ls-files', '-o', '--exclude-standard').stdout));
  for (const f of lines(S.base ? git('diff', '--name-only', S.base).stdout : git('ls-files').stdout)) set.add(f);
  return [...set];
}
const was = (f) => { if (!S.base) return null; const r = git('show', S.base + ':' + f); return r.code === 0 ? r.stdout : null; };

// ---------- step: the work is all in commits ----------
function committed() {
  const dirty = lines(git('status', '--porcelain').stdout);
  if (!dirty.length) return { note: 'on ' + S.branch + ', nothing left uncommitted' };
  if (opt.dry) return { note: 'dry run, so ' + dirty.length + ' uncommitted file(s) are allowed; they must be committed before the real push' };
  throw new Stop('These are not in a commit yet, so they would not be pushed (and GitHub would check something different from what was checked here):\n'
    + dirty.slice(0, 15).join('\n') + (dirty.length > 15 ? '\n… and ' + (dirty.length - 15) + ' more' : '')
    + '\nCommit them (new files too), or delete or ignore what does not belong, then run again.');
}

// ---------- step: every page and script reads as whole statements ----------
function parseAll() {
  const bad = []; let pages = 0, blocks = 0, scripts = 0, fragments = 0;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'safe-push-'));
  const nodeCheck = (file) => { const r = sh(process.execPath, ['--check', file]); return r.code === 0 ? null : (lines(r.out).find((l) => /Error/.test(l)) || 'does not parse'); };
  for (const f of files()) {
    if (/\.html?$/.test(f)) {
      pages++;
      const html = read(f);
      for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
        const attrs = m[1], code = m[2], at = html.slice(0, m.index).split('\n').length;
        const type = (/\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs) || [])[1] || '';
        const src = (/\bsrc\s*=\s*["']([^"']+)["']/i.exec(attrs) || [])[1];
        if (src) { // a script file of this repo that the page asks for must be there
          if (!/^(?:[a-z]+:)?\/\//i.test(src) && !src.startsWith('/') && !src.startsWith('data:')) {
            const want = path.normalize(path.join(path.dirname(f), src.split(/[?#]/)[0]));
            if (!want.startsWith('..') && !exists(want)) bad.push(f + ' line ' + at + ': asks for ' + src + ', which is not in the repo');
          }
          continue;
        }
        if (!code.trim()) continue;
        blocks++;
        try {
          if (/json|importmap/i.test(type)) JSON.parse(code);
          else if (/module/i.test(type)) { const t = path.join(tmp, 'block' + blocks + '.mjs'); fs.writeFileSync(t, code); const e = nodeCheck(t); if (e) throw new Error(e); }
          else if (!type || /javascript|ecmascript/i.test(type)) new vm.Script(code, { filename: 'page' });
        } catch (e) {
          const ln = /page:(\d+)/.exec(String(e.stack || '')); // the line inside the block, turned into the line of the page
          bad.push(f + (ln ? ' line ' + (at + (+ln[1]) - 1) : ' (the <script> that starts on line ' + at + ')') + ': ' + e.message);
        }
      }
    } else if (/\.(js|cjs|mjs)$/.test(f) && !/\.min\.js$/.test(f)) {
      scripts++;
      const text = read(f);
      try { new vm.Script(text, { filename: f }); continue; } catch (e) { /* may be a module, or a part of a larger file */ }
      const e = nodeCheck(path.join(opt.repo, f));
      if (!e) continue;
      // a file that is one stretch of a larger function (v2/src/parts/, Atomic-Modeling's src/js/) is not a whole
      // program, but it must still read as whole statements: the same test the build uses
      try { new Function(text); fragments++; } catch (e2) { bad.push(f + ': ' + e2.message + ' (node --check: ' + e + ')'); }
    } else if (/\.json$/.test(f) && fs.statSync(path.join(opt.repo, f)).size < 20e6) {
      try { JSON.parse(read(f)); } catch (e) { bad.push(f + ': not valid JSON: ' + e.message); }
    }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  if (bad.length) throw new Stop('A page or script does not read as whole statements, so it would not start on the phone:\n' + bad.slice(0, 10).join('\n'));
  return { note: pages + ' page(s) with ' + blocks + ' script block(s), ' + scripts + ' script file(s)' + (fragments ? ' (' + fragments + ' of them parts of a built file)' : '') + ', and the JSON files' };
}

// ---------- step: build ----------
function build() {
  if (S.portal && S.gate) return { skip: 'the repo\'s ship-gate checks that v2/vr-engine.js is what its sources make (a step further on)' };
  if (S.portal) {
    const before = git('status', '--porcelain').stdout;
    const b = sh(process.execPath, ['scripts/build-v2.cjs']);
    if (b.code !== 0) throw new Stop('The build failed (node scripts/build-v2.cjs):\n' + tail(b.out, 12));
    const after = git('status', '--porcelain').stdout;
    if (after !== before) {
      if (!opt.dry) throw new Stop('v2/vr-engine.js (or home.html) was not what its sources make. The build has now rewritten it:\n' + lines(after).filter((l) => !lines(before).includes(l)).join('\n') + '\nCommit the result with the sources, then run again.');
      todo.push('The build rewrote a built file; commit it with the sources.');
    }
    const c = sh(process.execPath, ['scripts/build-v2.cjs', '--check']);
    if (c.code !== 0) throw new Stop('The built engine is not what its sources make (node scripts/build-v2.cjs --check):\n' + tail(c.out, 8));
    return { note: tail(c.out, 1) };
  }
  if (exists('tools/build.py') && exists('package.json') && /build\.py --check/.test(read('package.json'))) {
    const c = sh('python3', ['tools/build.py', '--check']);
    if (c.code !== 0) throw new Stop('index.html is not what src/ makes (python3 tools/build.py --check). Run python3 tools/build.py, commit, and run again:\n' + tail(c.out, 8));
    return { note: tail(c.out, 1) };
  }
  if (exists('scripts/split_packs.py')) {
    const c = sh('python3', ['scripts/split_packs.py', '--check']);
    if (c.code !== 0) throw new Stop('The world folders do not match the pack files (python3 scripts/split_packs.py --check):\n' + tail(c.out, 8));
    return { note: tail(c.out, 1) };
  }
  return { skip: 'this repo has no build; the page is the source' };
}

// ---------- step: the repo's quick checks ----------
function checkList() {
  const list = [], ch = changed(), out = path.join(os.tmpdir(), 'safe-push-out-' + process.pid);
  const node = (args, why) => list.push({ cmd: 'node', args, why });
  if (S.portal) {
    if (!S.gate) node(['tests/quick.test.cjs'], 'the quick set (CLAUDE.md step 2)');
    if (ch.some((f) => f.startsWith('v1/'))) {
      node(['tests/engine.test.cjs'], 'v1/ changed');
      todo.push('v1/ changed: each game\'s driver must also pass in gaze and hand modes against this engine (CLAUDE.md step 2). This script cannot reach the game repos; run them, or pass them with --check.');
    }
    if (opt.full || ch.some((f) => /^tests\/engine-v2\.test\.cjs$|^v2\/src\/parts\/\d\d-(pointer|shell|windows)\.js$/.test(f))) node(['tests/engine-v2.test.cjs'], opt.full ? 'asked for with --full' : 'the full set\'s own checks, or the pointer, the shell or the windows changed');
    if (ch.some((f) => /^xr\.html$|^tests\/xr\.test\.cjs$/.test(f))) node(['tests/xr.test.cjs'], 'the XR probe changed');
    for (const app of new Set(ch.map((f) => (/^apps\/([^/]+)\//.exec(f) || [])[1]).filter(Boolean))) if (exists('apps/' + app + '/test/run-tests.cjs')) node(['apps/' + app + '/test/run-tests.cjs'], 'apps/' + app + ' changed');
  }
  // a game: the same plays GitHub runs, read from the repo's own workflow so the two cannot drift apart
  const wfDir = path.join(opt.repo, '.github/workflows'), seen = new Set();
  const wf = fs.existsSync(wfDir) ? fs.readdirSync(wfDir).filter((f) => /\.ya?ml$/.test(f)).map((f) => fs.readFileSync(path.join(wfDir, f), 'utf8')).join('\n') : '';
  if (!S.portal) {
    for (const m of wf.matchAll(/node\s+(\.claude\/skills\/[\w.-]+\/driver\.cjs)([^\n]*)/g)) {
      const args = m[2].replace(/--out\s+\S+/, '').trim().split(/\s+/).filter(Boolean), key = m[1] + ' ' + args.join(' ');
      if (!exists(m[1])) throw new Stop('GitHub\'s checks for this repo play the game with ' + m[1] + ', but that file is not here. The check cannot be run, and a check that was not run counts as red. Put the driver back (or mend the workflow) and run again.');
      if (seen.has(key)) continue; seen.add(key);
      node([m[1], ...args, '--out', path.join(out, String(seen.size))], 'the play GitHub runs');
    }
    if (!seen.size) {
      const drivers = exists('.claude/skills') ? fs.readdirSync(path.join(opt.repo, '.claude/skills')).filter((d) => exists('.claude/skills/' + d + '/driver.cjs')) : [];
      // fail closed: when the game has checks on GitHub, the plays run here must be the ones read from them. A
      // workflow that is there but names no play this script can read (reworded, or the driver called another
      // way) is a stop, not a quiet fall-back to some other play, and not a pass.
      if (pushFlows().length && (drivers.length || /driver\.c?js/.test(wf)) && !opt.extra.some((c) => c.trim())) throw new Stop('This game has checks on GitHub (.github/workflows/' + pushFlows().join(', ') + '), but no line in them reads "node .claude/skills/<name>/driver.cjs …", so this script cannot tell which plays GitHub runs, and cannot run the same ones here. A check that was not run counts as red.\nRead the workflow and give each play it runs to this script with --check "<command>" (repeatable), or put the workflow back in that form, then run again.');
      if (!pushFlows().length) for (const d of drivers) node(['.claude/skills/' + d + '/driver.cjs', '--out', path.join(out, d)], 'the game\'s driver');
    }
    if (list.length && !fs.existsSync(path.join(opt.repo, '..', 'vr-portal', 'v1', 'vr-engine.js'))) say('   note: no engine checkout beside this repo (../vr-portal), so the driver uses the engine that is on the site.');
  }
  if (exists('tests/atlas_bot.py')) { // the atlas
    for (const t of ['tests/hand_smooth.test.cjs', 'tests/vr_hands.test.cjs']) if (exists(t)) node([t], 'the atlas\'s VR hands');
    list.push({ cmd: 'python3', args: ['tests/atlas_bot.py'], why: 'the atlas\'s test bot (the grader\'s hard stop 1)' });
  }
  if (exists('package.json') && !list.length) {
    const test = (JSON.parse(read('package.json')).scripts || {}).test || '';
    for (const part of test.split('&&').map((s) => s.trim()).filter(Boolean)) {
      if (/build\.py --check/.test(part)) continue; // the build step did it
      const w = part.split(/\s+/); list.push({ cmd: w[0], args: w.slice(1), why: 'from package.json\'s test' });
    }
  }
  if (S.portal && !S.gate && !exists('tests/quick.test.cjs')) throw new Stop('tests/quick.test.cjs is not here. It is the check VR-Portal\'s CLAUDE.md asks for before every push; without it nothing is pushed.');
  // fail closed: a repo that GitHub checks must be checked here too. If its workflow names nothing this script
  // knows how to run, that is a stop, not a pass, unless the checks were handed over with --check.
  const flows = pushFlows();
  if (!list.length && flows.length && !(S.portal && S.gate) && !opt.extra.some((c) => c.trim())) throw new Stop('This repo has checks on GitHub (.github/workflows/' + flows.join(', ') + ') but none of them is one this script knows how to run here, so nothing would stand between this change and the phone.\nRead the workflow, and give the commands it runs to this script with --check "<command>" (repeatable).');
  for (const c of opt.extra) if (c.trim()) list.push({ cmd: 'bash', args: ['-c', c], why: 'asked for with --check', label: c });
  return list;
}
function runChecks() {
  const list = checkList();
  if (!list.length) return { skip: S.portal && S.gate ? 'nothing beyond the quick set is called for by this change, and the repo\'s ship-gate runs the quick set (a step further on)' : 'this repo has no checks of its own to run (only the parse above stands between it and the phone)' };
  const done = [];
  for (const c of list) {
    const label = c.label || [c.cmd, ...c.args].join(' ').replace(/ --out \S+/, '');
    say('   running: ' + label + '   (' + c.why + ')');
    const t0 = Date.now(), r = sh(c.cmd === 'node' ? process.execPath : c.cmd, c.args, { timeout: 25 * 60 * 1000 });
    if (r.missing) throw new Stop('Could not run "' + label + '": ' + c.cmd + ' is not installed here. A check that was not run counts as red.');
    if (r.timedOut) throw new Stop('"' + label + '" was still running after 25 minutes and was stopped.');
    if (r.code !== 0) throw new Stop('"' + label + '" failed (exit code ' + r.code + '). Its last lines:\n' + tail(r.out, 25)
      + (/Cannot find (module|package)|ModuleNotFoundError|No module named/.test(r.out) ? '\n(It looks as if something it needs is not installed here. A check that could not run counts as not run: install what it names, then run again.)' : ''));
    say('      passed in ' + Math.round((Date.now() - t0) / 1000) + ' s' + (tail(r.out, 1).length < 200 ? ': ' + tail(r.out, 1).trim() : ''));
    done.push(label);
  }
  return { note: done.length + ' check command(s) passed' };
}

// ---------- step: the version and its records agree ----------
function listUnder(md, headingRe) { // the "- **x**" items under a heading, in order
  const ls = md.split('\n'), i = ls.findIndex((l) => headingRe.test(l)); if (i < 0) return null;
  const items = [];
  for (let j = i + 1; j < ls.length && !/^#{1,6} /.test(ls[j]); j++) { const m = /^\s*[-*] \*\*([^*]+)\*\*/.exec(ls[j]); if (m) items.push(m[1].trim()); }
  return items;
}
function bookkeeping() {
  const bad = [], good = [], ch = changed();
  const need = (ok, yes, no) => (ok ? good.push(yes) : bad.push(no));
  const readme = exists('README.md') ? read('README.md') : '', log = exists('CHANGELOG.md') ? read('CHANGELOG.md') : null, notes = exists('docs/notes.md') ? read('docs/notes.md') : null;
  const inLog = (v) => new RegExp('^(?:\\*\\*|#{2,4} |[-*] \\*\\*)[^\\n]{0,80}?(?<![\\d.])v?' + esc(bare(v)) + '(?![\\d.])', 'm').test(log);
  const inNotes = (v) => new RegExp('^#{2,4} [^\\n]*(?<![\\d.])v?' + esc(bare(v)) + '(?![\\d.])', 'm').test(notes);

  if (S.portal) {
    const v2 = (/^\/\/ VRE v2 version: (\d+\.\d+\.\d+)/.exec(read('v2/src/spatial.js')) || [])[1];
    const v1 = (/const VRE = \{ version: '(\d+\.\d+\.\d+)'/.exec(read('v1/vr-engine.js')) || [])[1];
    if (!v2 || !v1) throw new Stop('Could not read the versions: v2/src/spatial.js must begin "// VRE v2 version: x.y.z" and v1/vr-engine.js must hold const VRE = { version: \'x.y.z\' }.');
    const old2 = (/^\/\/ VRE v2 version: (\d+\.\d+\.\d+)/.exec(was('v2/src/spatial.js') || '') || [])[1], old1 = (/const VRE = \{ version: '(\d+\.\d+\.\d+)'/.exec(was('v1/vr-engine.js') || '') || [])[1];
    const code = ch.filter((f) => /^(home\.html|v1\/vr-engine\.js|v2\/src\/)/.test(f));
    if (code.length && old2) need(old2 !== v2, 'v2\'s version went from ' + old2 + ' to ' + v2, 'The home or the engine changed (' + code.slice(0, 4).join(', ') + ') but v2\'s version is still ' + v2 + ', the one already on GitHub. Raise it in the first line of v2/src/spatial.js and run the build.');
    if (ch.includes('v1/vr-engine.js') && old1 && old1 === v1) todo.push('v1/vr-engine.js changed but v1\'s version is still ' + v1 + '. If what v1 offers the games changed, raise it.');
    if (!S.gate) need(read('home.html').includes('v2/vr-engine.js?v=' + v2 + '"'), 'home.html asks for engine ' + v2, 'home.html does not ask for the engine as version ' + v2 + '. Run node scripts/build-v2.cjs.');
    if (!S.gate) need(read('v2/vr-engine.js').includes("version: '" + v2 + "'"), 'the built engine says ' + v2, 'v2/vr-engine.js does not carry version ' + v2 + '. Run node scripts/build-v2.cjs.');
    {
      if (!S.gate) need(log && inLog(v2), 'CHANGELOG.md has an entry for ' + v2, 'The version is ' + v2 + ' but CHANGELOG.md has no entry that begins with it ("**' + v2 + ' (date): …**"). The full entry goes there.');
      need(notes && inNotes(v2), 'docs/notes.md has a heading for ' + v2, 'The version is ' + v2 + ' but docs/notes.md has no heading for it ("## ' + v2 + ' (date): …"), with what was added, how it was checked and the grade.');
      const recent = listUnder(readme, /^## Recent versions/);
      need(recent && bare(recent[0] || '') === v2, 'the README\'s Recent versions begins with ' + v2, 'The version is ' + v2 + ' but the first line of "Recent versions" in README.md is ' + (recent && recent[0] ? recent[0] : 'missing') + '. Add one plain line for ' + v2 + ' at the top.');
      if (recent) need(recent.length <= 5, 'Recent versions holds ' + recent.length + ' (five at most)', '"Recent versions" in README.md holds ' + recent.length + ' lines; the rule is the newest five. Drop the oldest.');
    }
    const st2 = (/v2 engine (\d+\.\d+\.\d+)/.exec(readme) || [])[1], st1 = (/v1 engine (\d+\.\d+\.\d+)/.exec(readme) || [])[1];
    if (st2 && !S.gate) need(st2 === v2, 'the README\'s status line says v2 ' + v2, 'README.md\'s status line says "v2 engine ' + st2 + '" but the version is ' + v2 + '.');
    if (st1) need(st1 === v1, 'and v1 ' + v1, 'README.md\'s status line says "v1 engine ' + st1 + '" but v1 is ' + v1 + '.');
    need(log && inLog(v1), 'CHANGELOG.md has an entry for v1 ' + v1, 'v1 is ' + v1 + ' but CHANGELOG.md has no entry that begins with it.');
  } else {
    // a game or the atlas: the version is in index.html, and the README keeps the list
    const page = exists('index.html') ? read('index.html') : '', oldPage = was('index.html') || '';
    const find = (t) => (/\bconst VERSION = ['"]([^'"]+)['"]/.exec(t) || /<span class="ver"[^>]*>([^<]+)<\/span>/.exec(t) || [])[1];
    const v = find(page), old = find(oldPage);
    if (!v && (S.house || old)) throw new Stop('Could not find this repo\'s version. Every game, and the atlas, keeps one in index.html: const VERSION = \'…\' (or the label <span class="ver">…</span> in the atlas). It was not found in that form, so the version and its records cannot be compared. Put it back in that form and run again.');
    if (!v) return { skip: 'this repo is not one of the VR projects and keeps no version in its page, so there is nothing to compare' };
    const title = (/<span class="ver"[^>]*title="Version ([^\s,"]+)/.exec(page) || [])[1];
    if (title) need(bare(title) === bare(v), 'the version\'s own note says ' + v, 'index.html shows ' + v + ' but the note on it (title="Version …") says ' + title + '.');
    if (ch.includes('index.html') && old) need(old !== v, 'the version went from ' + old + ' to ' + v, 'index.html changed but its version is still ' + v + ', the one already on GitHub. Every change to the game raises it.');
    {
      const list = listUnder(readme, /^#{2,3} (Recent )?versions\b/i);
      need(list && list.some((x) => bare(x) === bare(v)), 'the README\'s version list has ' + v, 'The page says ' + v + ' but ' + (list ? 'the README\'s version list has no line for it (its newest is ' + (list[0] || 'none') + (list.length > 1 ? ' or ' + list[list.length - 1] : '') + ')' : 'README.md has no "Versions" list') + '. Add "- **' + v + '** …" there.');
      if (log !== null) need(inLog(v), 'CHANGELOG.md has an entry for ' + v, 'The page says ' + v + ' but CHANGELOG.md has no entry headed with it.');
      if (notes !== null) need(inNotes(v), 'docs/notes.md has a heading for ' + v, 'The page says ' + v + ' but docs/notes.md has no heading for it.');
    }
  }
  if (bad.length) throw new Stop('The version and its records do not agree:\n- ' + bad.join('\n- '));
  return { note: good.join('; ') };
}

// ---------- step: the grade is on the commit ----------
function grade() {
  const ahead = S.base ? +gitOk('rev-list', '--count', S.base + '..HEAD') : 1;
  // the grader skill: the grade is the last non-empty line of the commit message. The only lines passed over
  // are the attribution trailers the session itself appends after the text (Co-Authored-By:, Claude-Session:,
  // Signed-off-by:). Anything else after the grade (a note, another "Key: value" line) means the grade is not
  // last, and the push is refused.
  const text = gitOk('log', '-1', '--format=%B').split('\n').map((l) => l.trim()).filter(Boolean);
  while (text.length && /^(Co-Authored-By|Claude-Session|Signed-off-by):\s+\S/i.test(text[text.length - 1])) text.pop();
  const last = text[text.length - 1] || '', g = /^Grade:\s*(\d+(?:\.\d+)?)\s*%/.exec(last), elsewhere = !g && text.some((l) => /^Grade:/.test(l));
  if (!S.house) return { skip: 'this repo is not under the 85% rule' + (g ? ' (the commit says ' + g[1] + '%)' : '') };
  if (!S.main) throw new Stop('Could not tell which branch is the one that goes live: the remote does not say (no origin/HEAD here, and git remote show origin names none). Without that the 85% rule cannot be applied, so nothing is pushed. Run git remote set-head origin --auto, or if that fails git remote set-head origin <branch>, then run again.');
  if (S.branch !== S.main) return { note: 'on branch ' + S.branch + ', not ' + S.main + ', so nothing goes live' + (g ? '; the commit says ' + g[1] + '%' : '; no grade needed for a branch') };
  if (!ahead && opt.dry) return { skip: 'no new commit yet; grade it with the grader skill and put "Grade: NN% (…)" as the last line of the commit message' };
  if (!ahead) return { skip: 'no new commit to grade' };
  if (!g) { if (opt.dry && lines(git('status', '--porcelain').stdout).length) return { skip: 'the work is not committed yet; the commit message must end with the grade' }; throw new Stop((elsewhere ? 'The newest commit has a grade, but not as its last line of text (the last line is "' + last.slice(0, 80) + '").' : 'The newest commit has no grade.') + ' Before a push to ' + S.main + ', grade the change with the repo\'s grader skill and put\n"Grade: NN% (asked …, safe …, …)" as the last line of text in the commit message (git commit --amend), and in docs/notes.md where the repo has one.'); }
  if (+g[1] < 85) throw new Stop('The commit is graded ' + g[1] + '%, under the 85 the owner set. It does not go to ' + S.main + ': move it to a branch (git switch -c <name>, and put ' + S.main + ' back) and tell the owner the score and what is missing.');
  return { note: 'the newest commit says ' + g[1] + '%' };
}

// ---------- step: fetch, and rebase onto what another session pushed ----------
function fetchRebase() {
  const there = git('ls-remote', '--heads', 'origin', S.branch);
  if (there.code !== 0) throw new Stop('Could not reach the remote (' + S.url + '):\n' + tail(there.out, 5));
  if (!there.stdout.trim()) { S.newBranch = true; S.remoteMoved = false; return { note: 'branch ' + S.branch + ' is not on the remote yet; the push will create it' }; }
  const f = git('fetch', 'origin', '+refs/heads/' + S.branch + ':refs/remotes/origin/' + S.branch);
  if (f.code !== 0) throw new Stop('git fetch failed:\n' + tail(f.out, 5));
  const up = 'origin/' + S.branch, behind = +gitOk('rev-list', '--count', 'HEAD..' + up);
  S.remoteMoved = behind > 0;
  if (!behind) return { note: 'nothing new on the remote' };
  const theirs = lines(gitOk('log', '--format=%h %s', 'HEAD..' + up)).slice(0, 5);
  if (lines(git('status', '--porcelain').stdout).length) { // only possible in a dry run
    todo.push('The remote has ' + behind + ' newer commit(s); the real run will rebase onto them and run the checks again.');
    S.remoteMoved = false; return { note: 'the remote has ' + behind + ' newer commit(s) (' + theirs[0] + '); not rebased, because the work is not committed yet' };
  }
  const r = git('rebase', up);
  if (r.code !== 0) {
    const undo = git('rebase', '--abort');
    if (undo.code !== 0) throw new Stop('Another session pushed ' + behind + ' commit(s) that clash with this change, and the attempt to put this change on top of them could not be undone (git rebase --abort said: ' + tail(undo.out, 3).replace(/\n/g, ' ') + ').\nTHE REPO IS NOW HALF WAY THROUGH A REBASE. Nothing was pushed and no work is lost, but do nothing else here until it is put right:\n  git status                      shows where it stands\n  git rebase --abort              try the undo again\n  git reflog                      lists the commit this work was on before (the line "rebase (start)" follows it)\n  git reset --hard ORIG_HEAD      goes back to it, if the undo still fails and git status shows no work of yours uncommitted');
    throw new Stop('Another session pushed ' + behind + ' commit(s) that touch the same lines as this change, so it could not be put on top of them by itself:\n' + theirs.join('\n') + '\nNothing was changed (the rebase was undone). Run git rebase ' + up + ', settle each file by hand'
      + (S.portal ? ' (never settle v2/vr-engine.js by hand: settle the sources, then node scripts/build-v2.cjs)' : '') + ', and run this again.');
  }
  S.base = baseRef();
  return { note: 'another session had pushed ' + behind + ' commit(s) (' + theirs[0] + (behind > 1 ? ', …' : '') + '); this change now sits on top of them' };
}

// ---------- step: the repo's own pre-push gate ----------
// It runs on what would be pushed: after the rebase, so it sees the combined result. PASS is required; REFUSED, an
// answer it cannot read, or a gate that was on the remote and is now missing, all stop the push.
function shipGate() {
  if (!S.gate) {
    if (was(GATE) !== null) throw new Stop(GATE + ' is on the remote but not here. It is the repo\'s own gate before every push; without it nothing is pushed. Put it back and run again.');
    return { skip: 'this repo has no ship-gate of its own; the steps above stand in for it' };
  }
  say('   running: node ' + GATE + '   (the repo\'s own gate; PASS is required)');
  const t0 = Date.now(), r = sh(process.execPath, [GATE], { timeout: 20 * 60 * 1000 });
  if (r.timedOut) throw new Stop('The ship-gate was still running after 20 minutes and was stopped. A gate that did not answer counts as REFUSED.');
  const outLines = r.out.trimEnd().split('\n'), last = (outLines.filter((l) => l.trim()).pop() || '').trim();
  // each "  REFUSED  <what>" line, with the indented line under it that says why
  const refused = [];
  outLines.forEach((l, i) => { if (/^\s*REFUSED\s{2}/.test(l)) refused.push(l.trim().replace(/^REFUSED\s+/, '') + (/^\s{6,}\S/.test(outLines[i + 1] || '') && !/^\s*(ok|REFUSED)\s{2}/.test(outLines[i + 1]) ? ': ' + outLines[i + 1].trim() : '')); });
  if (r.code === 0 && /^PASS\b/.test(last) && !refused.length) return { note: 'PASS (' + Math.round((Date.now() - t0) / 1000) + ' s)' };
  // a dry run with uncommitted work: only the refusals that the uncommitted work itself causes are let through
  const dirty = lines(git('status', '--porcelain').stdout).length;
  const allowed = (x) => /^nothing is left uncommitted/.test(x) || /^main on GitHub has not moved/.test(x);
  if (opt.dry && dirty && refused.length && refused.every(allowed)) {
    todo.push('The ship-gate refused only because the work is not committed yet' + (refused.some((x) => /^main on/.test(x)) ? ' and the remote has newer commits' : '') + '; the real run needs its PASS.');
    return { note: 'dry run: the ship-gate passed everything except what uncommitted work causes (' + refused.map((x) => x.split(':')[0]).join('; ') + ')' };
  }
  throw new Stop('The repo\'s ship-gate did not pass (node ' + GATE + ', exit code ' + r.code + '):\n' + (refused.length ? refused.map((x) => '  ' + x).join('\n') : tail(r.out, 15)) + '\n' + last
    + '\nPut each of these right and run again. Do not push round it.');
}

// ---------- step: the push, a command of its own ----------
function push() {
  const ahead = S.newBranch ? 1 : +gitOk('rev-list', '--count', 'origin/' + S.branch + '..HEAD');
  S.sha = gitOk('rev-parse', 'HEAD');
  if (!ahead) { S.pushed = false; return { skip: 'the remote already has this commit; there is nothing to push' }; }
  if (opt.dry) { S.pushed = false; return { skip: 'dry run: ' + ahead + ' commit(s) would go to ' + S.branch + ' (' + gitOk('log', '-1', '--format=%h %s') + ')' }; }
  const r = git('push', 'origin', 'HEAD:refs/heads/' + S.branch);
  if (r.code !== 0) throw new Stop('The push was refused' + (/non-fast-forward|fetch first|rejected/.test(r.out) ? ': another session pushed while the checks were running. Nothing was sent. Run this again; it will rebase and re-check.' : ':') + '\n' + tail(r.out, 8));
  S.pushed = true;
  return { note: ahead + ' commit(s) sent to ' + S.branch + ' (' + S.sha.slice(0, 7) + ')' };
}

// ---------- step: GitHub's own result for that commit ----------
function sleep(ms) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }
function waitGitHub() {
  S.sha = S.sha || gitOk('rev-parse', 'HEAD');
  if (!S.github) { S.gh = 'none'; return { skip: 'the remote (' + S.url + ') is not GitHub, so there is no check run to wait for' }; }
  const actions = S.url.replace(/^git@github\.com:/, 'https://github.com/').replace(/\.git$/, '') + '/actions';
  const unknown = (why) => { S.gh = 'unknown'; todo.push('GitHub\'s result was not read (' + why + '). Read it at ' + actions + ' before saying this is done: red means fix or revert at once.'); return { skip: why }; };
  if (!pushFlows().length) {
    S.gh = 'none'; return { skip: 'this repo has no checks on GitHub that run on a push' };
  }
  const list = () => { const r = sh('gh', ['run', 'list', '--commit', S.sha, '--limit', '30', '--json', 'databaseId,status,conclusion,workflowName,event,url']); if (r.missing) return { err: 'the gh tool is not installed here' }; if (r.code !== 0) return { err: 'gh could not ask GitHub: ' + tail(r.out, 2).replace(/\n/g, ' ') }; try { return { runs: JSON.parse(r.stdout) }; } catch (e) { return { err: 'gh gave an answer that could not be read' }; } };
  let got = list(); const t0 = Date.now();
  while (!got.err && !got.runs.length && Date.now() - t0 < 120000) { say('   waiting for GitHub to start its checks…'); sleep(10000); got = list(); }
  if (got.err) return unknown(got.err);
  if (!got.runs.length) return unknown('no check run started for ' + S.sha.slice(0, 7) + ' within two minutes (some repos only check ' + S.main + ')');
  for (const run of got.runs.filter((r) => r.status !== 'completed')) {
    say('   watching: ' + run.workflowName + '  ' + run.url);
    sh('gh', ['run', 'watch', String(run.databaseId), '--exit-status', '--interval', '15'], { timeout: 40 * 60 * 1000, stdio: 'ignore' });
  }
  got = list(); if (got.err) return unknown(got.err);
  const still = got.runs.filter((r) => r.status !== 'completed'), red = got.runs.filter((r) => r.status === 'completed' && !['success', 'skipped', 'neutral'].includes(r.conclusion));
  S.runs = got.runs.map((r) => '   ' + (r.status !== 'completed' ? 'STILL RUNNING' : ['success', 'skipped', 'neutral'].includes(r.conclusion) ? 'green' : 'RED (' + r.conclusion + ')') + '  ' + r.workflowName + '  ' + r.url);
  S.runs.forEach(say);
  if (red.length) { S.gh = 'red'; throw new Stop('GitHub\'s checks are RED for ' + S.sha.slice(0, 7) + ': ' + red.map((r) => r.workflowName).join(', ') + '.\nThe site deploys whether or not the checks pass, so this is live now. Fix it or revert it at once (git revert ' + S.sha.slice(0, 7) + ', then this script again), and tell the owner.\nSee why: gh run view ' + red[0].databaseId + ' --log-failed'); }
  if (still.length) return unknown(still.length + ' run(s) had not finished after 40 minutes');
  S.gh = 'green';
  return { note: 'green: ' + got.runs.map((r) => r.workflowName).join(', ') };
}

// ---------- the routine ----------
(async () => {
  let code = 0;
  try {
    say('safe-push in ' + opt.repo + (opt.dry ? '   (dry run: nothing will be pushed)' : opt.waitOnly ? '   (only reading GitHub\'s result)' : ''));
    await step('Where things stand', () => { facts(); for (const f of ['CLAUDE.md', 'AGENTS.md']) if (exists(f)) say('   this repo has ' + f + ': its rules win over this script'); return { note: 'branch ' + S.branch + ', remote ' + S.url }; });
    if (opt.waitOnly) await step('GitHub\'s result for this commit', waitGitHub);
    else {
      const checks = async (again) => {
        const t = again ? ' (again, after the rebase)' : '';
        await step('Pages and scripts parse' + t, parseAll);
        await step('Build' + t, build);
        await step('The repo\'s checks' + t, runChecks);
        await step('The version and its records agree' + t, bookkeeping);
      };
      await step('Everything is committed', committed);
      await checks(false);
      await step('The grade is recorded', grade);
      await step('Fetch, and rebase onto the remote', fetchRebase);
      if (S.remoteMoved) await checks(true);
      await step('The repo\'s ship-gate', shipGate);
      await step('Push (a command of its own)', push);
      if (S.pushed) await step('GitHub\'s result for this commit', waitGitHub);
    }
  } catch (e) {
    code = S.pushed || S.gh === 'red' ? 2 : 1;
    if (!(e instanceof Stop)) say(String(e && e.stack || e));
  }
  if (!code && S.gh === 'unknown') code = 3;

  say('\n================ In plain words ================');
  for (const s of steps) say((s.state === 'ok' ? '  ok       ' : s.state === 'skipped' ? '  skipped  ' : '  STOPPED  ') + s.name + (s.state !== 'FAILED' && s.note ? ': ' + s.note.split('\n')[0] : ''));
  const failed = steps.find((s) => s.state === 'FAILED');
  say('');
  if (failed && S.gh === 'red' && !S.pushed) say('RESULT: RED. ' + failed.note);
  else if (failed && !S.pushed) say('RESULT: NOT PUSHED. It stopped at "' + failed.name + '". Nothing reached GitHub or the phone.\n' + failed.note);
  else if (failed) say('RESULT: PUSHED, AND RED. ' + failed.note);
  else if (opt.waitOnly) say('RESULT: ' + (S.gh === 'green' ? 'GitHub\'s checks are green for this commit.' : S.gh === 'none' ? 'There is no GitHub check run to read for this repo.' : 'GitHub\'s result is NOT KNOWN.'));
  else if (opt.dry) say('RESULT: DRY RUN PASSED. Every step before the push is good; nothing was pushed.');
  else if (!S.pushed) say('RESULT: NOTHING TO PUSH. The remote already has this commit.');
  else if (S.gh === 'green') say('RESULT: PUSHED, AND GREEN. ' + S.sha.slice(0, 7) + ' is on ' + S.branch + ' and GitHub\'s checks passed' + (S.branch === S.main ? '. The site picks it up in about ten minutes.' : '.'));
  else if (S.gh === 'none') say('RESULT: PUSHED. ' + S.sha.slice(0, 7) + ' is on ' + S.branch + '. GitHub\'s check run was skipped (see above for why), so no green or red can be reported.');
  else say('RESULT: PUSHED, RESULT NOT KNOWN. ' + S.sha.slice(0, 7) + ' is on ' + S.branch + ' but GitHub\'s checks were not read. Do not call this done yet.');
  if (todo.length) { say('\nStill for you to do:'); for (const t of [...new Set(todo)]) say('  - ' + t); }
  process.exit(code);
})();

#!/usr/bin/env node
// Makes a new starter VR game folder on the shared VR-Portal engine (v1): a small playable original scene, the
// repo's public pages, a GitHub check, and the vr-game-driver (copied into tests/ with this game's settings file),
// so the new repository can be checked here and on GitHub with no other files.
//
//   node new-game.cjs --name "My Game VR" --repo My-Game-VR --out <parent folder> --about "<=35 letters"
//                     [--icon 🎲] [--color #3b4f8a] [--driver <vr-game-driver skill folder>] [--dry-run]
//
// Refuses a folder that already exists. Never runs git. Prints what it made and what to do next.
const fs = require('fs'), path = require('path'), os = require('os');

const die = (m) => { console.error('new-game: ' + m); process.exit(1); };
const argv = process.argv.slice(2), A = {};
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) die('unexpected "' + argv[i] + '"');
  const k = argv[i].slice(2);
  if (k === 'dry-run') A[k] = true;
  else if (['name', 'repo', 'out', 'about', 'icon', 'color', 'driver'].includes(k)) { if (argv[i + 1] === undefined) die('--' + k + ' needs a value'); A[k] = argv[++i]; }
  else die('unknown option --' + k);
}
for (const k of ['name', 'repo', 'out', 'about']) if (!A[k]) die('--' + k + ' is required');
const icon = A.icon || '✨', color = (A.color || '#3b4f8a').toLowerCase();
if (/["'\\\n<>{}`$]/.test(A.name + A.about)) die('--name and --about may not hold quotes, backslashes, braces, `, $, < or >');
if (!/^[A-Za-z][A-Za-z0-9-]{1,60}$/.test(A.repo)) die('--repo must be letters, digits and dashes, starting with a letter (it becomes the GitHub repo and the site folder)');
if (!/^#[0-9a-f]{6}$/.test(color)) die('--color must be #rrggbb');
if ([...new Intl.Segmenter().segment(icon)].length > 2) die('--icon: one emoji, or one or two letters');
if (!/[.!?]$/.test(A.about.trim())) A.about = A.about.trim() + '.';
if ([...A.about].length > 35) die('--about is ' + [...A.about].length + ' letters; 35 at most (it is also the home tile\'s line)');

// names made from the repo: a settings-file id (my-game-vr) and a key for storage and the test hook (myGameVR)
const ID = A.repo.toLowerCase();
const KEY = A.repo.split('-').filter(Boolean).map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w[0].toLowerCase() + w.slice(1))).join('');
const titleRe = A.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const now = new Date(), DATE = now.getDate() + ' ' + now.toLocaleString('en-GB', { month: 'short' }) + ' ' + now.getFullYear();
const vars = { NAME: A.name, REPO: A.repo, ABOUT: A.about, KEY, ID, COLOR: color, ICON: icon, YEAR: String(now.getFullYear()), DATE, TITLE_RE: titleRe.replace(/\\/g, '\\\\') };
const fill = (text) => text.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => (k in vars ? vars[k] : die('template has an unknown {{' + k + '}}')));

const parent = path.resolve(A.out), dest = path.join(parent, A.repo);
if (!fs.existsSync(parent) || !fs.statSync(parent).isDirectory()) die('--out ' + parent + ' is not a folder');
if (fs.existsSync(dest)) die(dest + ' already exists; not touching it. Choose another --repo or --out.');

// the vr-game-driver skill, whose scripts are copied into the new repo's tests/ (one driver, never a second)
const TPL = path.join(__dirname, '..', 'references', 'template');
const driverDir = (() => {
  const tries = [A.driver, path.join(__dirname, '..', '..', 'vr-game-driver'), path.join(process.cwd(), '.claude', 'skills', 'vr-game-driver'), path.join(os.homedir(), '.claude', 'skills', 'vr-game-driver')].filter(Boolean).map((p) => path.resolve(p));
  for (const d of tries) if (fs.existsSync(path.join(d, 'scripts', 'vr-driver.cjs')) && fs.existsSync(path.join(d, 'scripts', 'stand-in-hand.mjs'))) return d;
  die('the vr-game-driver skill was not found (looked in: ' + tries.join(', ') + '). Name its folder with --driver.');
})();

// what goes where: [path in the new repo, text]
const plan = [];
const tpl = (f) => fs.readFileSync(path.join(TPL, f), 'utf8');
for (const f of ['index.html', 'CLAUDE.md', 'README.md', 'PRIVACY.md', 'DISCLAIMER.md', 'LICENSE']) plan.push([f, fill(tpl(f))]);
plan.push(['.nojekyll', '']);
plan.push(['.gitignore', 'test-output/\nnode_modules/\n']);
plan.push(['.github/workflows/test.yml', fill(tpl('github/workflows/test.yml'))]);
const settings = fill(tpl('driver-settings.json'));
try { JSON.parse(settings); } catch (e) { die('internal: the settings file would not parse: ' + e.message); }
plan.push(['tests/vr-game-driver/references/games/' + ID + '.json', settings]);
for (const f of ['vr-driver.cjs', 'stand-in-hand.mjs']) plan.push(['tests/vr-game-driver/scripts/' + f, fs.readFileSync(path.join(driverDir, 'scripts', f), 'utf8')]);

// the page's own script must read as whole statements before anything is written
{ const html = plan[0][1]; for (const x of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) { try { new Function(x[1]); } catch (e) { die('internal: the page\'s script does not parse: ' + e.message); } } }

if (A['dry-run']) { console.log('Would make ' + dest + ':'); for (const [f] of plan) console.log('  ' + f); process.exit(0); }
for (const [f, text] of plan) { const p = path.join(dest, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); }

const rel = (p) => path.relative(process.cwd(), p) || '.';
console.log('Made ' + dest + ' (' + plan.length + ' files; driver copied from ' + driverDir + '):');
for (const [f] of plan) console.log('  ' + f);
console.log('\nTest hook: window.__' + KEY + '   storage: ' + KEY + 'Rounds   settings id: ' + ID);
console.log('\nNext:');
console.log('  1. Prove it (VR-Portal checkout beside it as ../vr-portal, or name it with --portal):');
console.log('     NODE_PATH=/opt/node-tools/node_modules node ' + rel(path.join(dest, 'tests/vr-game-driver/scripts/vr-driver.cjs')) + ' --repo ' + rel(dest) + ' --mode both --out <pictures folder>');
console.log('     then look at the pictures.');
console.log('  2. Give the shared skill the same settings file: copy tests/vr-game-driver/references/games/' + ID + '.json');
console.log('     to ' + path.join(driverDir, 'references', 'games') + '/ (the owner\'s copy of the skill).');
console.log('  3. Tile: node <portal-tile>/scripts/add-tile.cjs --repo <VR-Portal checkout> --kind page --name "' + A.name + '" --url ../' + A.repo + '/ --icon ' + icon + ' --color ' + color + ' --about "' + A.about + '" --group games');

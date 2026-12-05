#!/usr/bin/env node
// unreal-setup.cjs - connect Claude Code to a running Unreal Editor through Epic's ModelContextProtocol plugin.
// Plain Node (18+), nothing to install. Works with Windows, macOS and Linux paths.
//
//   node unreal-setup.cjs [path\to\Game.uproject | project folder] [--engine <engine folder>] [--dry-run]
//   node unreal-setup.cjs [project] --check            (after the editor is open: is the MCP server answering?)
//
// Options:
//   --engine <dir>        the engine folder (the one holding Engine\, or Engine\ itself). Otherwise it is looked for.
//   --launcher-dat <file> read this LauncherInstalled.dat instead of %ProgramData%\Epic\UnrealEngineLauncher\...
//   --platform <name>     Windows | Mac | Linux: picks Saved\Config\<name>Editor (default: this computer's)
//   --port <n>            MCP port (default 8000); --url <url> sets the whole address
//   --dry-run             print every change, write nothing
//   --check               send an MCP "initialize" to the address and say what answered
// Exit codes: 0 done, 1 error, 2 this engine has no MCP plugin, 3 --check found no working server.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const cp = require('child_process');

// ---------- arguments ----------
const argv = process.argv.slice(2);
const opt = { dryRun: false, check: false, engine: null, launcherDat: null, platform: null, port: 8000, url: null, target: null };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--dry-run') opt.dryRun = true;
  else if (a === '--check') opt.check = true;
  else if (a === '--engine') opt.engine = argv[++i];
  else if (a === '--launcher-dat') opt.launcherDat = argv[++i];
  else if (a === '--platform') opt.platform = argv[++i];
  else if (a === '--port') opt.port = +argv[++i];
  else if (a === '--url') opt.url = argv[++i];
  else if (a === '-h' || a === '--help') { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 17).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); process.exit(0); }
  else if (a.startsWith('--')) fail(`Unknown option ${a}. Run with --help to see the options.`);
  else opt.target = a;
}
const URL_DEFAULT = opt.url || `http://127.0.0.1:${opt.port}/mcp`;

function fail(msg, code = 1) { console.error('STOPPED: ' + msg); process.exit(code); }
const say = (s = '') => console.log(s);
const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

// ---------- 1. the .uproject ----------
function findUproject(target) {
  const start = path.resolve(target || process.cwd());
  if (/\.uproject$/i.test(start)) { if (!exists(start)) fail(`No file at ${start}.`); return start; }
  if (!isDir(start)) fail(`${start} is not a folder or a .uproject file.`);
  const here = fs.readdirSync(start).filter((f) => /\.uproject$/i.test(f));
  if (here.length === 1) return path.join(start, here[0]);
  if (here.length > 1) fail(`More than one .uproject in ${start} (${here.join(', ')}). Name the one to use.`);
  // one level down (a workspace folder holding the project folder)
  const below = [];
  for (const d of fs.readdirSync(start)) {
    const sub = path.join(start, d);
    if (!isDir(sub) || d === 'Engine' || d.startsWith('.')) continue;
    for (const f of fs.readdirSync(sub)) if (/\.uproject$/i.test(f)) below.push(path.join(sub, f));
  }
  if (below.length === 1) return below[0];
  if (below.length > 1) fail(`Several projects under ${start}: ${below.map((b) => path.relative(start, b)).join(', ')}. Name the one to use.`);
  fail(`No .uproject found in ${start}. Run this from the project folder or give the .uproject's path.`);
}

// read JSON that may start with a byte-order mark (Unreal writes one) and remember how it was laid out
function readJsonKeepStyle(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const bom = raw.charCodeAt(0) === 0xfeff;
  const text = bom ? raw.slice(1) : raw;
  let data;
  try { data = JSON.parse(text); } catch (e) { fail(`${file} is not valid JSON (${e.message}). Nothing was changed.`); }
  const indentMatch = text.match(/\n([ \t]+)"/);
  const indent = indentMatch ? (indentMatch[1].startsWith('\t') ? '\t' : indentMatch[1]) : '\t';
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const finalEol = /\r?\n$/.test(text);
  return { data, bom, indent, eol, finalEol, raw };
}
function writeJsonKeepStyle(style, data) {
  let out = JSON.stringify(data, null, style.indent);
  if (style.eol === '\r\n') out = out.replace(/\n/g, '\r\n');
  if (style.finalEol) out += style.eol;
  return (style.bom ? '\ufeff' : '') + out;
}

// ---------- 2. the engine ----------
function engineRootOf(dir) {
  // accept the folder that holds Engine\, or Engine\ itself
  if (!dir) return null;
  const d = path.resolve(dir);
  if (isDir(path.join(d, 'Engine', 'Plugins')) || isDir(path.join(d, 'Engine', 'Build'))) return d;
  if (path.basename(d).toLowerCase() === 'engine' && (isDir(path.join(d, 'Plugins')) || isDir(path.join(d, 'Build')))) return path.dirname(d);
  return null;
}
function readEngineVersion(root) {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(root, 'Engine', 'Build', 'Build.version'), 'utf8').replace(/^\ufeff/, ''));
    return `${v.MajorVersion}.${v.MinorVersion}${v.PatchVersion != null ? '.' + v.PatchVersion : ''}`;
  } catch { return null; }
}
function regQuery(key, value) {
  if (process.platform !== 'win32') return null;
  try {
    const out = cp.execFileSync('reg', ['query', key, ...(value ? ['/v', value] : [])], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return out;
  } catch { return null; }
}
function findEngine(uprojectPath, assoc) {
  const tried = [];
  const take = (dir, how) => { tried.push(dir); const r = engineRootOf(dir); return r ? { root: r, how } : null; };

  if (opt.engine) {
    const r = take(opt.engine, 'given with --engine');
    if (!r) fail(`--engine ${opt.engine} does not look like an Unreal Engine folder (no Engine\\Plugins or Engine\\Build in it).`);
    return r;
  }
  // a project inside a source tree (EngineAssociation empty, or Engine\ beside a parent folder)
  for (let d = path.dirname(uprojectPath), i = 0; i < 4; i++, d = path.dirname(d)) {
    if (isDir(path.join(d, 'Engine', 'Build')) && isDir(path.join(d, 'Engine', 'Plugins'))) return { root: d, how: 'the source tree this project sits in' };
    if (path.dirname(d) === d) break;
  }
  // the Epic Games Launcher's list of installed engines
  const programData = process.env.ProgramData || process.env.PROGRAMDATA || 'C:\\ProgramData';
  const dat = opt.launcherDat || path.join(programData, 'Epic', 'UnrealEngineLauncher', 'LauncherInstalled.dat');
  if (exists(dat)) {
    try {
      const list = JSON.parse(fs.readFileSync(dat, 'utf8').replace(/^\ufeff/, '')).InstallationList || [];
      const want = 'UE_' + assoc;
      for (const it of list) if (it.AppName === want || it.ArtifactId === want) { const r = take(it.InstallLocation, `the Epic Games Launcher's list (${path.basename(dat)})`); if (r) return r; }
    } catch { /* unreadable list: carry on looking */ }
  }
  // the registry (Windows): launcher installs by version, source builds by their GUID
  if (/^\d+\.\d+$/.test(assoc)) {
    const out = regQuery(`HKLM\\SOFTWARE\\EpicGames\\Unreal Engine\\${assoc}`, 'InstalledDirectory');
    const m = out && out.match(/InstalledDirectory\s+REG_SZ\s+(.+)/);
    if (m) { const r = take(m[1].trim(), 'the Windows registry'); if (r) return r; }
  } else if (assoc) {
    const out = regQuery('HKCU\\Software\\Epic Games\\Unreal Engine\\Builds');
    const esc = assoc.replace(/[{}]/g, (c) => '\\' + c);
    const m = out && out.match(new RegExp(esc + '\\s+REG_SZ\\s+(.+)', 'i'));
    if (m) { const r = take(m[1].trim(), 'the Windows registry (source build)'); if (r) return r; }
  }
  // the usual places
  if (/^\d+\.\d+$/.test(assoc)) {
    const v = assoc, names = [`UE_${v}`, `UE${v}`, `UnrealEngine-${v}`, `UnrealEngine`];
    const bases = process.platform === 'win32'
      ? ['C:\\Program Files\\Epic Games', 'D:\\Program Files\\Epic Games', 'E:\\Program Files\\Epic Games', 'C:\\Epic Games', 'D:\\Epic Games', 'E:\\Epic Games', 'C:\\', 'D:\\', 'E:\\', 'F:\\']
      : process.platform === 'darwin' ? ['/Users/Shared/Epic Games'] : [path.join(os.homedir(), 'UnrealEngine'), path.join(os.homedir()), '/opt'];
    for (const b of bases) for (const n of names) { const r = take(path.join(b, n), 'a usual install folder'); if (r) return r; }
  }
  return { root: null, tried };
}

// look for <name>.uplugin under a Plugins folder, at any depth, without walking into plugins' own insides
function findPlugin(pluginsDir, name) {
  if (!isDir(pluginsDir)) return null;
  const want = name.toLowerCase() + '.uplugin';
  const skip = new Set(['source', 'content', 'binaries', 'intermediate', 'resources', 'shaders', 'config', 'docs', 'extras', 'thirdparty']);
  const stack = [[pluginsDir, 0]];
  while (stack.length) {
    const [dir, depth] = stack.pop();
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    let isPlugin = false;
    for (const e of entries) if (e.isFile() && e.name.toLowerCase().endsWith('.uplugin')) { isPlugin = true; if (e.name.toLowerCase() === want) return path.join(dir, e.name); }
    if (isPlugin || depth > 8) continue; // a plugin folder: its own sub-folders are not more plugins
    for (const e of entries) if (e.isDirectory() && !skip.has(e.name.toLowerCase()) && !e.name.startsWith('.')) stack.push([path.join(dir, e.name), depth + 1]);
  }
  return null;
}

// ---------- 3. the edits ----------
function planUproject(file) {
  const style = readJsonKeepStyle(file);
  const data = style.data;
  const before = JSON.stringify(data);
  if (!Array.isArray(data.Plugins)) data.Plugins = [];
  const notes = [];
  for (const name of ['ModelContextProtocol', 'AllToolsets']) {
    const e = data.Plugins.find((p) => p && p.Name === name);
    if (!e) { data.Plugins.push({ Name: name, Enabled: true }); notes.push(`add plugin ${name} (enabled)`); }
    else if (e.Enabled !== true) { e.Enabled = true; notes.push(`switch plugin ${name} on`); }
  }
  const changed = JSON.stringify(data) !== before;
  return { file, changed, notes, text: changed ? writeJsonKeepStyle(style, data) : style.raw };
}

function planIni(file, want) {
  // want: { key: value } to hold in the MCP settings section; every other line and section is kept as it is
  const SECTION = '[/Script/ModelContextProtocolEngine.ModelContextProtocolSettings]';
  const had = exists(file);
  const raw = had ? fs.readFileSync(file, 'utf8') : '';
  const eol = raw.includes('\r\n') ? '\r\n' : (raw ? '\n' : (process.platform === 'win32' ? '\r\n' : '\n'));
  const lines = raw.length ? raw.split(/\r?\n/) : [];
  const notes = [];
  let start = lines.findIndex((l) => l.trim().toLowerCase() === SECTION.toLowerCase());
  if (start < 0) {
    while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
    if (lines.length) lines.push('');
    lines.push(SECTION, '');
    start = lines.length - 2;
    notes.push(had ? `add section ${SECTION} (other sections kept)` : `create the file with section ${SECTION}`);
  }
  for (const [key, value] of Object.entries(want)) {
    let end = lines.length;
    for (let i = start + 1; i < lines.length; i++) if (/^\s*\[.*\]\s*$/.test(lines[i])) { end = i; break; }
    const at = lines.slice(start + 1, end).findIndex((l) => l.trim().split('=')[0].trim() === key);
    if (at < 0) { lines.splice(start + 1, 0, `${key}=${value}`); notes.push(`${key}=${value}`); }
    else if (lines[start + 1 + at].trim() !== `${key}=${value}`) { const was = lines[start + 1 + at].trim(); lines[start + 1 + at] = `${key}=${value}`; notes.push(`${key}=${value} (was "${was}")`); }
  }
  const text = lines.join(eol);
  return { file, changed: text !== raw, notes, text, had };
}

function planMcpJson(file, url) {
  const had = exists(file);
  let style = { data: {}, bom: false, indent: '  ', eol: '\n', finalEol: true, raw: '' };
  if (had) style = readJsonKeepStyle(file);
  const data = style.data && typeof style.data === 'object' ? style.data : {};
  const before = JSON.stringify(data);
  data.mcpServers = data.mcpServers || {};
  const notes = [];
  if (data.mcpServers['unreal-mcp-proxy']) {
    notes.push('an unreal-mcp-proxy entry is already there: left as it is (Epic: use one Unreal connection, not two)');
  } else {
    const cur = data.mcpServers['unreal-mcp'];
    if (!cur || cur.type !== 'http' || cur.url !== url) {
      data.mcpServers['unreal-mcp'] = Object.assign({}, cur || {}, { type: 'http', url });
      notes.push(cur ? `point unreal-mcp at ${url}` : `add unreal-mcp -> ${url}${had ? ' (other servers kept)' : ''}`);
    }
  }
  const changed = JSON.stringify(data) !== before || !had;
  return { file, changed: changed && notes.length > 0, notes, text: writeJsonKeepStyle(style, data), had };
}

function stamp() { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; }
function apply(plan, label) {
  if (!plan.changed) { say(`  - ${label}: already right, not touched (${plan.file})`); return false; }
  say(`  - ${label}: ${plan.file}`);
  for (const n of plan.notes) say(`      ${n}`);
  if (opt.dryRun) return true;
  if (exists(plan.file)) {
    const bak = `${plan.file}.bak-${stamp()}`;
    fs.copyFileSync(plan.file, bak);
    say(`      backup: ${bak}`);
  }
  fs.mkdirSync(path.dirname(plan.file), { recursive: true });
  fs.writeFileSync(plan.file, plan.text, 'utf8');
  return true;
}

// ---------- 4. the check ----------
async function check(url) {
  say(`Asking ${url} whether it is Unreal's MCP server...`);
  const body = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'unreal-setup-check', version: '1.0.0' } } };
  let res, text;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify(body), signal: AbortSignal.timeout(5000) });
    text = await res.text();
  } catch (e) {
    const code = (e.cause && e.cause.code) || e.code || e.name;
    if (code === 'ECONNREFUSED') {
      say('RESULT: not running. Nothing is listening at that address.');
      say('  Is the Unreal Editor open with this project? If it is, the MCP server has not started: in the editor\'s');
      say('  console (the ` key, or Window > Output Log) type  ModelContextProtocol.StartServer  and run --check again.');
      say('  If the editor uses another port, run with --port <n> (see ServerPortNumber in Editor Preferences).');
    } else if (code === 'TimeoutError' || code === 'AbortError' || code === 'UND_ERR_CONNECT_TIMEOUT') {
      say('RESULT: not answering. Something took the connection but said nothing for 5 seconds.');
      say('  The editor may be busy (compiling shaders or C++, or loading). Wait until it is idle and try again.');
    } else say(`RESULT: could not connect (${code}). Check the address: ${url}`);
    return 3;
  }
  // the reply may be plain JSON or a server-sent-events stream with the JSON on a "data:" line
  let msg = null;
  try { msg = JSON.parse(text); } catch {
    for (const line of text.split(/\r?\n/)) if (line.startsWith('data:')) { try { msg = JSON.parse(line.slice(5).trim()); break; } catch {} }
  }
  if (res.ok && msg && msg.result && (msg.result.serverInfo || msg.result.protocolVersion)) {
    const si = msg.result.serverInfo || {};
    say(`RESULT: connected. ${si.name || 'An MCP server'}${si.version ? ' ' + si.version : ''} answered (protocol ${msg.result.protocolVersion || '?'}).`);
    say('  Next: restart Claude Code in the folder that holds .mcp.json if you have not since it was written, then type /mcp');
    say('  to see unreal-mcp listed, and hand over to the unreal-mcp skill (list_toolsets, describe_toolset, call_tool).');
    return 0;
  }
  if (res.status === 404) {
    say(`RESULT: wrong address. Something answers on that port but not at ${new URL(url).pathname} (HTTP 404).`);
    say('  Check ServerUrlPath in the editor\'s MCP settings, or another program owns this port: try --port <n>.');
    return 3;
  }
  say(`RESULT: wrong port. Something is listening there, but it is not an MCP server (HTTP ${res.status}).`);
  say('  Another program is using this port. Set ServerPortNumber in the editor\'s MCP settings to a free port and');
  say('  re-run this script with --port <that number> so .mcp.json matches.');
  return 3;
}

// ---------- main ----------
(async function main() {
  const uproject = findUproject(opt.target);
  const projectDir = path.dirname(uproject);
  const name = path.basename(uproject, path.extname(uproject));
  const proj = readJsonKeepStyle(uproject).data;
  const assoc = String(proj.EngineAssociation || '');

  if (opt.check) {
    // use the address in .mcp.json when there is one and no --url/--port was given
    let url = URL_DEFAULT;
    if (!opt.url && !argv.includes('--port')) {
      for (let d = projectDir, i = 0; i < 4; i++, d = path.dirname(d)) {
        const f = path.join(d, '.mcp.json');
        if (exists(f)) { try { const u = JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\ufeff/, '')).mcpServers['unreal-mcp'].url; if (u) { url = u; break; } } catch {} }
        if (path.dirname(d) === d) break;
      }
    }
    process.exit(await check(url));
  }

  say(`Project: ${name}  (${uproject})`);
  say(`Engine it asks for: ${assoc || '(none named: a project inside a source build)'}`);
  const eng = findEngine(uproject, assoc);
  if (!eng.root) {
    fail(`Could not find Unreal Engine ${assoc} on this computer. Looked in:\n  ${(eng.tried || []).slice(0, 12).join('\n  ')}\n` +
      `Run again with --engine "<folder>", e.g. --engine "E:\\UE_5.2" (the folder that holds Engine\\). Nothing was changed.`);
  }
  const ver = readEngineVersion(eng.root);
  say(`Engine found: ${eng.root}  (${eng.how}${ver ? ', version ' + ver : ''})`);
  if (ver && /^\d+\.\d+$/.test(assoc) && !ver.startsWith(assoc + '.') && ver !== assoc) say(`  Note: the project asks for ${assoc} but this engine is ${ver}.`);
  const installed = exists(path.join(eng.root, 'Engine', 'Build', 'InstalledBuild.txt'));
  say(`Build kind: ${installed ? 'installed (launcher) build' : 'source build'}`);

  const mcpPlugin = findPlugin(path.join(eng.root, 'Engine', 'Plugins'), 'ModelContextProtocol') || findPlugin(path.join(projectDir, 'Plugins'), 'ModelContextProtocol');
  if (!mcpPlugin) {
    say('');
    say(`STOPPED: this engine${ver ? ' (' + ver + ')' : ''} has no MCP plugin, so the editor cannot talk to Claude.`);
    say('  (Looked for ModelContextProtocol.uplugin anywhere under Engine\\Plugins and the project\'s Plugins folder.)');
    say('');
    say('  Your choices:');
    say('  1. Install a newer Unreal Engine that includes it: one whose Engine\\Plugins folder has a ModelContextProtocol');
    say('     plugin (usually under Plugins\\Experimental). Check Epic\'s release notes for which version first has it.');
    say('     Then open a COPY of this project in that engine (it converts the project), and run this script on the copy.');
    say('  2. Keep working the current way: Claude edits the C++ and builds with Build.bat; you run the game to try it.');
    say('');
    say('Nothing was changed.');
    process.exit(2);
  }
  say(`MCP plugin: ${mcpPlugin}`);
  const allTools = findPlugin(path.join(eng.root, 'Engine', 'Plugins'), 'AllToolsets');
  if (!allTools) say('  Warning: no AllToolsets plugin found in this engine. The server would start but offer no tools; the .uproject is still set to ask for it.');
  const proxy = path.join(path.dirname(mcpPlugin), 'Extras', 'Proxy');
  if (isDir(proxy)) say(`  (This engine also has the optional proxy, at ${proxy}. See the unreal-mcp skill's references/setup.md step 4.)`);

  const platform = opt.platform || (process.platform === 'win32' ? 'Windows' : process.platform === 'darwin' ? 'Mac' : 'Linux');
  const iniFile = path.join(projectDir, 'Saved', 'Config', `${platform}Editor`, 'EditorPerProjectUserSettings.ini');
  const mcpDir = installed ? projectDir : eng.root;
  const mcpFile = path.join(mcpDir, '.mcp.json');

  say('');
  say(opt.dryRun ? 'Changes (dry run: nothing is written):' : 'Changes:');
  let n = 0;
  n += apply(planUproject(uproject), 'project file') ? 1 : 0;
  const iniWant = { bAutoStartServer: 'True' };
  if (argv.includes('--port')) iniWant.ServerPortNumber = String(opt.port);
  n += apply(planIni(iniFile, iniWant), 'auto-start the MCP server') ? 1 : 0;
  n += apply(planMcpJson(mcpFile, URL_DEFAULT), 'Claude Code connection (.mcp.json)') ? 1 : 0;
  say('');
  if (opt.dryRun) { say(`Dry run: ${n} file(s) would change. Run again without --dry-run to make the changes.`); return; }
  say(n ? `Done: ${n} file(s) changed. Each changed file that already existed has a .bak copy beside it.` : 'Nothing to change: already set up.');
  say('');
  say('Next:');
  say(`  1. Open (or close and re-open) the project in the Unreal Editor. If it asks to rebuild modules, say Yes.`);
  say(`  2. Run this script again with --check to see the server answer.`);
  say(`  3. Restart Claude Code in ${mcpDir} so it reads .mcp.json, then type /mcp: unreal-mcp should be listed.`);
})().catch((e) => fail(e.stack || String(e)));

---
name: unreal-setup
description: Connects Claude Code to tbirdpower3000's running Unreal Editor, end to end - finds the .uproject and the engine (E:\UE_5.2, the Epic launcher's list, the registry), checks the engine really has Epic's ModelContextProtocol plugin, then switches the plugins on, sets the MCP server to start with the editor, writes .mcp.json, and checks the connection answers. Use whenever the owner says "connect Claude to Unreal", "set up Unreal MCP", "make Claude control the editor", "unreal-mcp is not connected", "/mcp shows no unreal", or before any unreal-mcp tool work in a project that has never been connected. Hands over to the unreal-mcp skill once connected.
---

# unreal-setup

Epic's plugin "unreal-engine-skills-for-claude-code" already says *what* must be true for Claude to drive the editor
(its **unreal-mcp** skill, `references/setup.md`: two plugins on, auto-start on, `.mcp.json`). This skill does those
steps for the owner, on their own PC, safely, and stops with a plain answer when their engine cannot do it. Do not
repeat Epic's text to the owner; read it when you need the detail, and use the script here for the edits.

The owner is not a programmer. Do the work; ask at most one question (which project, if there are several).

## The one hard limit: same PC as the editor

The MCP server listens on `http://127.0.0.1:8000/mcp`: the owner's own computer, reachable only from that computer.
A cloud session (claude.ai/code, a remote container) **cannot** reach it, whatever is configured. So:

- If you are running in a cloud container (Linux, no `E:\`, no editor), say so in one line and stop: the owner
  must run Claude Code on the Windows PC where the editor runs (the Claude desktop app's Code tab, or `claude` in a
  terminal opened in the project folder). You may still prepare the project's files in a branch, but the connection
  can only be made there.
- If the session has the owner's computer attached (Remote Control / an attached machine), run every command below
  on that machine.

## Steps

1. **Find the project and engine, and see what would change** (writes nothing):
   ```
   node "<this skill's scripts/unreal-setup.cjs>" "<project folder or .uproject>" --dry-run
   ```
   It reads `EngineAssociation` from the `.uproject` (HandGame says `5.2`) and finds that engine: a source tree the
   project sits in, the launcher's `%ProgramData%\Epic\UnrealEngineLauncher\LauncherInstalled.dat`, the registry,
   then the usual folders (`C:\Program Files\Epic Games\UE_5.x`, `E:\UE_5.x`, ...). If it cannot, pass
   `--engine "E:\UE_5.2"` (the folder that holds `Engine\`).

2. **If it says STOPPED: this engine has no MCP plugin** (exit code 2), that is the answer, not a fault to work
   round. It looked for `ModelContextProtocol.uplugin` at any depth under `Engine\Plugins`. UE 5.2, which HandGame
   uses, is expected to stop here. Tell the owner the two choices the script prints, in plain words:
   - install a newer Unreal Engine whose `Engine\Plugins` has a ModelContextProtocol plugin (check Epic's release
     notes for which version first has it; do not guess a number), open a **copy** of the project in it (Unreal
     converts it, and C++ may need small fixes), and run this skill on the copy; or
   - keep working as now: Claude edits the C++, builds with
     `"E:\UE_5.2\Engine\Build\BatchFiles\Build.bat" HandGameEditor Win64 Development -Project="<path>\HandGame.uproject" -WaitMutex`,
     and the owner runs the game to try it.
   Never copy a plugin from another engine version into this one, and never edit engine files.

3. **If the plugin is there**, ask the owner to close the editor (it rewrites these files on exit), then run the
   same command without `--dry-run`. It:
   - backs up the `.uproject` (`.bak-<time>` beside it) and adds `ModelContextProtocol` and `AllToolsets` to its
     `Plugins` list, enabled, keeping every existing entry (HandGame's `OSC` and `ModelingToolsEditorMode`), its
     byte-order mark, tabs and order;
   - merges `bAutoStartServer=True` into `[/Script/ModelContextProtocolEngine.ModelContextProtocolSettings]` in
     `Saved\Config\WindowsEditor\EditorPerProjectUserSettings.ini` (creates it if missing; other sections kept);
   - writes or merges `.mcp.json` with `unreal-mcp` → `http://127.0.0.1:8000/mcp`, keeping other servers. Where:
     **launcher build** (has `Engine\Build\InstalledBuild.txt`) → next to the `.uproject`; **source build** → the
     workspace root beside `Engine\` (Epic's rule). If an `unreal-mcp-proxy` entry exists it is left alone (one
     Unreal connection, not two).
   Port 8000 taken by something else? Add `--port 8123`: it is written to both the ini and `.mcp.json`.
   Running it again changes nothing (safe to repeat).

4. **Owner opens the project in the editor.** If it asks to rebuild modules, Yes. Wait until it is idle
   (shaders compiled).

5. **Check the connection:**
   ```
   node "<this skill's scripts/unreal-setup.cjs>" "<project>" --check
   ```
   It sends an MCP `initialize` to the address in `.mcp.json` and answers in plain words:
   - **connected**: go on.
   - **not running**: the editor is closed, or the server did not start. In the editor console (the ` key):
     `ModelContextProtocol.StartServer`, then check again.
   - **wrong port / wrong address**: another program owns the port; re-run step 3 with `--port <free port>`.
   - **not answering**: the editor is busy compiling; wait and check again.

6. **Restart Claude Code** in the folder that holds `.mcp.json` (Claude Code reads it only at start), then `/mcp`
   should list `unreal-mcp`. Approve it if asked.

7. **Hand over to Epic's unreal-mcp skill** for all editor work: `list_toolsets` → `describe_toolset` →
   `call_tool`, and prove it with one read-only call (e.g. list the actors in the level). Its
   `references/operations.md` covers recovery when tools go missing.

## Rules while connected

- **Save before any bulk change, and after.** Ask the owner to save all (Ctrl+Shift+S) or call the save tools
  before anything that touches several assets or actors; MCP edits are not always undoable. Same rule as Epic's.
- C++ stays C++: HandGame is code-only with no Blueprint assets. Edit source files, then rebuild (Live Coding
  through the MCP tools when the editor is open, Build.bat when it is closed). Do not make Blueprints unless the
  owner asks.
- Read every tool result; anything not an explicit success is a stop.
- Never claim something was tried in a headset or on the phone.
- Never commit the `.bak-*` files. HandGame's `.gitignore` covers `Saved\` but not `HandGame.uproject.bak-*`:
  delete that once the editor has opened the project cleanly. `.mcp.json` is per-PC; commit it only if asked.

## Files

- `scripts/unreal-setup.cjs`: the finder, checker and editor of the three files. `--help` lists its options.
  Exit codes: 0 done, 1 error, 2 no MCP plugin in this engine, 3 `--check` found no working server.

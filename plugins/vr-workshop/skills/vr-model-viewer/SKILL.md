---
name: vr-model-viewer
description: Puts any 3D model into the VR Portal 3D viewer (tbirdpower3000/VR-Portal), so it can be seen in the phone viewer, turned, pulled apart, stepped through part by part and measured. Takes a print file (STL, or a plate of loose kit pieces), a Blender file or scene (.blend), an OBJ/FBX/GLB/PLY/3MF, a project folder or GitHub repo of parts, or just a description ("a headphone hanger that screws under my desk"), and builds it with Blender or the viewer's own shapes, splits and simplifies it, names and labels every part, lists it, screenshots it and ships it the VR-Portal way. Use whenever the owner says "add this to the 3D viewer", "put my model in VR", "make a 3D model of…", "model this in Blender", "show this STL in the portal", "turn this kit into an assembly guide", uploads a 3D file, or mentions Blender, the 3D viewer, a kit, exploded parts or labelled pieces, even without naming VR Portal.
---

# VR model viewer

The 3D viewer in VR Portal shows a model in the room: turned with the head, pulled apart, one part at a time with its
name, what it is for, what to print it in and its measurements, life size or square-on. Adding a model needs **no
code**: a folder in `models/` with a `model.json` (and any print files), plus one line in `models/index.json`.

The owner is not a programmer and wants working results with few questions. Do the whole job; ask only what only
they know (what a part is called or is for, when you can't tell), all in one message.

Bundled tools, in this skill's `scripts/` folder (below, `SK` means that folder):
- `stl-check.cjs`: what an STL holds (triangles, size, pieces, unit guess); turns a text STL into binary.
- `blender-prep.py`: opens anything Blender can (or runs a Blender script that builds a model), and writes one STL per
  part, y-up in millimetres, simplified to a phone-friendly size, plus a first `model.json`. Can render a picture.
- `shot.cjs`: screenshots the model in the real viewer (whole, pulled apart, one part picked).

## 0. Get ready

- Work in a checkout of `tbirdpower3000/VR-Portal`; clone it if there isn't one. Read its `CLAUDE.md` and follow it.
  Read `models/README.md`: it is the source of truth for the `model.json` format and wins over anything here.
- **Blender.** Use the `blender` command if there is one (`blender -b -P SK/blender-prep.py -- …`). If not, install
  Blender as a Python module, which needs no screen: `python3 -m venv $TMPDIR/bl && $TMPDIR/bl/bin/pip install bpy`
  (pick the newest `bpy` that matches the Python version), then run `$TMPDIR/bl/bin/python SK/blender-prep.py …`. If
  neither works, carry on without Blender: routes B to D below need only Node.

## 1. Pick the route

| What the owner gave | Route |
|---|---|
| A Blender file, or an OBJ, FBX, GLB/GLTF, PLY, 3MF or DAE | **A. Blender** |
| A description of something with curves, bevels, organic or detailed shapes, or "make it in Blender" | **A. Blender**, from a script you write |
| One STL of one object | **B.** one part, `{ "stl": "file.stl" }` |
| One STL with many loose pieces on a plate (a kit) | **C.** the repo's split tool, kit mode |
| One STL of a thing already put together, several bodies | **C.** with `--keep` |
| Several STLs (a project folder or repo) | **B.** one part per file |
| A simple description (boxes, plates, rods, rings) | **D.** the viewer's own shapes |
| STEP / STP (CAD) | Convert to STL with the `cad` skill if available, else ask the owner to export STL |

Check every STL first: `node SK/stl-check.cjs file.stl` (add `--to-binary out.stl` for a text STL).
- **pieces** above 1 on a single file means a plate (C) or an assembled thing (C `--keep`). Sizes tell which.
- **triangles**: a phone draws every triangle twice. Under 20 000 a part is ideal (edges are drawn too); a whole
  model past about 150 000, or any file over 15 MB, is too heavy. Simplify it with Blender (`--max-tris`).
- **unit_guess**: millimetres unless the measures say otherwise; set `"unit"` in `model.json` if not mm.

Folder name: short, lowercase, hyphens (`models/desk-lamp/`). The id in `index.json` is the same.

## 2. Build it

**A. Blender.**

**Use the repo's own converter first.** If the checkout has `scripts/blender_to_model.py`, use it instead of the
bundled one: it is the owner's, and it does more (a colour per material, parts made of parented objects, see-through
shapes, `about`/`spec`/`move` read from object properties, air paths). Read its header for the options, e.g.
`blender --background --factory-startup --python scripts/blender_to_model.py -- in.blend models/my-thing "My thing"`
(or run it with the `bpy` Python module the same way as below). The bundled `blender-prep.py` is the fallback for a
checkout that does not have it, and still provides `--render` for a picture.

```bash
blender -b -P SK/blender-prep.py -- input.blend models/my-thing "My thing" --render $TMPDIR/my-thing.png
#   or: $TMPDIR/bl/bin/python SK/blender-prep.py input.glb models/my-thing "My thing"
```

Options: `--split objects` (default: one part per Blender object, named after it), `--split loose` (also break
objects into their separate pieces, for a plate of kit pieces; marks the model as a kit), `--split none` (one part),
`--max-tris N` (simplify any part over N triangles, default 20 000), `--unit` (what the file is in; default m for
Blender/GLB/FBX/scripts, mm for STL/OBJ/3MF/PLY), `--render file.png` (a picture of the whole model, rendered on the
processor, which works with no graphics card). It prints each part's triangle count and whether it was simplified.

**Modelling from a description in Blender:** write a short Blender Python script that builds the model in the
empty scene and pass the `.py` file as the input. Rules that make it come out right in the viewer:
- **One object per part** that comes away, named the way a maker would say it (`Mounting plate`, `M3 screw 1`).
- **Real size in metres** (Blender's default unit; 0.09 = 90 mm), **z up**, the model standing on z = 0, parts in
  their assembled places. The tool turns z-up into the viewer's y-up and metres into millimetres.
- A material with `diffuse_color` set on each object gives the part its colour.
- Use modifiers freely (bevel, boolean, array, solidify, screw): they are applied on export. Keep curved parts
  modest (a 64-segment cylinder is plenty); `--max-tris` catches the rest.
- Save the script beside the model as `models/<folder>/build.py`, so it can be changed and rebuilt later.

Example:
```python
import bpy
def mat(name, rgb):
    m = bpy.data.materials.new(name); m.diffuse_color = (*rgb, 1); return m
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.003)); p = bpy.context.object
p.name = 'Mounting plate'; p.scale = (0.05, 0.09, 0.006); p.data.materials.append(mat('grey', (0.55, 0.6, 0.68)))
b = p.modifiers.new('round', 'BEVEL'); b.width = 0.002; b.segments = 3
```

Always look at the `--render` picture before going on: it shows quickly whether the model is the right shape.

**B. Print files as they are.** Copy each STL into the folder; one part per file:
`{ "id": "lamp", "name": "Lamp", "shapes": [ { "stl": "lamp.stl", "turn": [-90, 0, 0] } ] }`. Most STLs are z-up, so
`"turn": [-90, 0, 0]` stands them up (leave it out if the file is y-up). If several files are already positioned to
fit together, give each a `move` (how far it slides out when pulled apart, in the model's units) pointing away from
the middle; if each sits at its own origin, place them with `at`.

**C. A plate of pieces, or an assembled thing.**

```bash
node scripts/split-stl.cjs plate.stl models/my-kit "My kit"            # loose pieces -> a tidy tray, a kit
node scripts/split-stl.cjs whole.stl models/my-thing "My thing" --keep  # assembled -> parts stay in place
```

Add `--up y` if the file's up is y, `--unit cm` (and so on) if not millimetres.

**D. The viewer's own shapes.** `box`, `cylinder`, `sphere`, `plate` (with `holes`), `ring`, each with `at`,
`turn`, `colour`, `opacity`. **Y is up**; a `cylinder` stands upright; a `plate` stands upright too, so
`"turn": [90, 0, 0]` lays it flat. `models/stand/model.json` is a worked example: copy its style. Real sizes, one part
per thing that comes away, at most 40 parts.

## 3. Make every part worth looking at

This is what turns grey shapes into an assembly guide. For every part in `model.json`:
- **name**: what a maker calls it, never "Piece 4" or "Cube.001". Use the project's README, file names, a BOM,
  Blender object names, or the shape and size.
- **about**: one or two short lines on what it does and how it fits. Words are shown large, so keep it short.
- **spec**: material and print settings, or the hardware size ("PETG, 4 walls, 25% fill", "M3 x 12").
- **colour**: like parts share one; hardware in metal greys.
- **move**: for an assembled model, the direction each part slides out when pulled apart (left out, it goes
  straight out from the middle, which is fine for most).
- **size** (whole model): 0.1 to 0.6 metres shown across; 0.4 suits most things, 0.55 a big kit.
- Put the parts in build order when there is one: the viewer steps through them in that order.

Sizes and settings you chose yourself are guesses: list them for the owner to confirm, never present them as the
project's own.

## 4. List it and check it

1. Add `{ "id": "<folder>", "title": "<Title>", "url": "<folder>/model.json" }` to `models/index.json`.
2. Run the quick set: `node tests/quick.test.cjs`. It opens the viewer and shows every listed model; it must be green.
3. Update the full set's model list: `tests/engine-v2.test.cjs` checks the number of models **and** their titles in
   order (search it for `gm.list.n`). Raise the number and add the title.
4. **Look at it:** `node SK/shot.cjs . "<Title>" $TMPDIR/shots/<folder> [part number to pick]` writes `whole.png`,
   `pulled-apart.png` and `part-picked.png` from the real viewer, and lists any page errors. Open and look at them:
   upright, centred, sensible size, parts where they belong, pulling apart separates them. A model that loads but
   lies on its side or floats off-centre is not done. (The Pull apart slider's figure in the window does not follow
   a scripted pull; judge by the model.)

## 5. Ship it the VR-Portal way

Follow the repo's `CLAUDE.md`, which wins over this list:
- **Version:** a model added is a minor change to the home (for example 2.51.0 to 2.52.0). Change it in
  `v2/src/spatial.js` (line 1) and wherever else the old home version is written outside the built files
  (`grep -rn "2.51.0" --include=*.json --include=*.js .`), then run `node scripts/build-v2.cjs`, which remakes
  `v2/vr-engine.js` and the `?v=` in `home.html`. Never edit those two by hand.
- **Words:** the full entry in `CHANGELOG.md`; one line in the README's "Recent versions" (it keeps the newest five,
  so drop the oldest) and its status line; a note in `docs/notes.md`. Public text is plain and professional and
  never claims a phone test that did not happen.
- **Grade** with the repo's grader (`.claude/skills/grader/SKILL.md`). 85% or more and no hard stop: push to main.
  Under: leave it on a branch and tell the owner what is missing. Run the checks and the push as separate commands,
  then read the GitHub check result.

## 6. Tell the owner

A few plain lines: the model is in the viewer (its place in the *Model ◀ ▶* list), how many parts, the screenshots
(and the Blender render, if there is one), which names, sizes or specs were guessed and need confirming, and that it
has not been tried on the phone yet.

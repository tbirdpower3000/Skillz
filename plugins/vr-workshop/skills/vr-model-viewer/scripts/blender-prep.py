"""Turn any 3D file Blender can open, or a Blender scene, into parts for the VR Portal 3D viewer.

Run it either way (the arguments after -- are the same):
    blender -b -P blender-prep.py -- <input> <models/folder> "<Title>" [options]
    python  blender-prep.py         <input> <models/folder> "<Title>" [options]   (with the bpy module installed)

<input>   .blend, .obj, .fbx, .glb/.gltf, .stl, .ply, .3mf (if Blender has the add-on), .dae, or .py: a Blender
          Python script that builds the model (each part one named object) in the empty scene.
Options:
    --split objects   one part per object (default; names come from the objects)
    --split loose     also break each object into its separate pieces (a plate of loose kit pieces)
    --split none      everything as one part
    --max-tris N      simplify (decimate) any part over N triangles down to about N (default 20000; 0 = never)
    --unit mm|cm|m|in the unit the file is in (default: m for .blend/.glb/.fbx/.py, mm for .stl/.obj/.3mf/.ply)
    --render file.png also render a picture of the whole model (Workbench, quick)

Writes one binary STL per part (y up, in millimetres) and a model.json the viewer reads, with each part's
name from Blender, a colour from its material where there is one, and empty about/spec for the next step to fill.
Prints a short JSON summary. Reads only the input; writes only into the folder (and the render file).
"""
import json, os, sys
import bpy, bmesh

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
def opt(name, default):
    return argv[argv.index(name) + 1] if name in argv else default
if len(argv) < 3:
    sys.exit(__doc__)
src, out, title = os.path.abspath(argv[0]), argv[1], argv[2]
split, max_tris, render = opt('--split', 'objects'), int(opt('--max-tris', '20000')), opt('--render', None)
ext = os.path.splitext(src)[1].lower()
unit = opt('--unit', 'm' if ext in ('.blend', '.glb', '.gltf', '.fbx', '.py') else 'mm')
TO_MM = {'mm': 1, 'cm': 10, 'm': 1000, 'in': 25.4}[unit]

# 1. load
if ext == '.blend':
    bpy.ops.wm.open_mainfile(filepath=src)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    imp = {'.obj': lambda: bpy.ops.wm.obj_import(filepath=src), '.stl': lambda: bpy.ops.wm.stl_import(filepath=src),
           '.ply': lambda: bpy.ops.wm.ply_import(filepath=src), '.fbx': lambda: bpy.ops.import_scene.fbx(filepath=src),
           '.glb': lambda: bpy.ops.import_scene.gltf(filepath=src), '.gltf': lambda: bpy.ops.import_scene.gltf(filepath=src),
           '.dae': lambda: bpy.ops.wm.collada_import(filepath=src),
           '.3mf': lambda: bpy.ops.import_mesh.threemf(filepath=src),
           '.py': lambda: exec(compile(open(src).read(), src, 'exec'), {'bpy': bpy, 'bmesh': bmesh, '__name__': '__main__'})}
    if ext not in imp:
        sys.exit('Blender cannot open %s files here; export STL, OBJ or GLB instead.' % ext)
    try:
        imp[ext]()
    except AttributeError:
        sys.exit('This Blender has no importer for %s (an add-on may be needed); export STL or OBJ instead.' % ext)

# 2. make every mesh real: modifiers, curves and text become meshes, transforms are applied
for o in list(bpy.context.scene.objects):
    if o.type in ('CURVE', 'FONT', 'SURFACE', 'META'):
        bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.convert(target='MESH'); o.select_set(False)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.visible_get()]
if not meshes:
    sys.exit('No meshes found in %s.' % src)
dg = bpy.context.evaluated_depsgraph_get()

def colour(o):
    for s in o.material_slots:
        m = s.material
        if not m: continue
        c = tuple(m.diffuse_color)
        if all(abs(x - 0.8) < 1e-3 for x in c[:3]) and m.node_tree:  # viewport colour left at default: use the shader's
            for n in m.node_tree.nodes:
                if n.type == 'BSDF_PRINCIPLED' and not n.inputs['Base Color'].is_linked:
                    c = tuple(n.inputs['Base Color'].default_value); break
        return '#%02x%02x%02x' % tuple(int(max(0, min(1, x)) ** (1 / 2.2) * 255) for x in c[:3])
    return None

# 3. one bmesh per part, in world space, z-up -> y-up, in millimetres
groups = []
for o in meshes:
    bm = bmesh.new(); bm.from_object(o, dg); bm.transform(o.matrix_world)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    if split == 'loose':
        seen, pieces = set(), []
        for f in bm.faces:
            if f.index in seen: continue
            stack, comp = [f], []
            while stack:
                g = stack.pop()
                if g.index in seen: continue
                seen.add(g.index); comp.append(g)
                for e in g.edges:
                    stack.extend(x for x in e.link_faces if x.index not in seen)
            pieces.append(comp)
        bm.faces.ensure_lookup_table()
        for i, comp in enumerate(pieces):
            nb = bmesh.new(); vmap = {}
            for f in comp:
                vs = [vmap.setdefault(v.index, nb.verts.new(v.co)) for v in f.verts]
                try: nb.faces.new(vs)
                except ValueError: pass
            groups.append([o.name + (' %d' % (i + 1) if len(pieces) > 1 else ''), nb, colour(o)])
        bm.free()
    else:
        groups.append([o.name, bm, colour(o)])
if split == 'none':
    whole = bmesh.new()
    for _, b, _ in groups:
        tmp = bpy.data.meshes.new('t'); b.to_mesh(tmp); whole.from_mesh(tmp); bpy.data.meshes.remove(tmp)
    groups = [[title, whole, groups[0][2]]]

def simplify(b, target):
    n = len(b.faces)
    if not target or n <= target: return b, n, n
    me = bpy.data.meshes.new('d'); b.to_mesh(me); ob = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(ob)
    md = ob.modifiers.new('dec', 'DECIMATE'); md.ratio = target / n
    nb = bmesh.new(); nb.from_object(ob, bpy.context.evaluated_depsgraph_get()); bmesh.ops.triangulate(nb, faces=nb.faces[:])
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); b.free()
    return nb, n, len(nb.faces)

def write_stl(path, b):
    import struct
    tris = []
    for f in b.faces:
        tris.append([(v.co.x * TO_MM, v.co.z * TO_MM, -v.co.y * TO_MM) for v in f.verts[:3]])  # z-up -> y-up
    with open(path, 'wb') as fh:
        fh.write(b'blender-prep for VR Portal'.ljust(80, b' ')); fh.write(struct.pack('<I', len(tris)))
        for t in tris:
            fh.write(struct.pack('<12fH', 0, 0, 0, *t[0], *t[1], *t[2], 0))
    return len(tris)

os.makedirs(out, exist_ok=True)
for f in os.listdir(out):
    if f.startswith('part-') and f.endswith('.stl'): os.remove(os.path.join(out, f))
parts, report, used = [], [], set()
for i, (name, b, col) in enumerate(groups):
    b, before, after = simplify(b, max_tris)
    file = 'part-%02d.stl' % (i + 1); n = write_stl(os.path.join(out, file), b); b.free()
    pid = ''.join(c if c.isalnum() else '-' for c in name.lower()).strip('-') or 'p%d' % (i + 1)
    while pid in used: pid += '-%d' % (i + 1)
    used.add(pid)
    part = {'id': pid, 'name': name.replace('_', ' ').replace('.', ' '), 'about': '', 'spec': '', 'shapes': [{'stl': file}]}
    if col: part['colour'] = col
    parts.append(part); report.append({'part': part['name'], 'file': file, 'triangles': n, 'simplified_from': before if before != n else None})
model = {'title': title, 'unit': 'mm', 'size': 0.42, 'parts': parts}
if split == 'loose' and len(parts) > 1: model['kit'] = True
with open(os.path.join(out, 'model.json'), 'w') as fh:
    json.dump(model, fh, indent=1); fh.write('\n')

if render:
    scn = bpy.context.scene
    for o in list(scn.objects):
        o.hide_render = o.type != 'MESH'
    import mathutils
    pts = [o.matrix_world @ mathutils.Vector(c) for o in scn.objects if o.type == 'MESH' for c in o.bound_box]
    lo = mathutils.Vector([min(p[k] for p in pts) for k in range(3)]); hi = mathutils.Vector([max(p[k] for p in pts) for k in range(3)])
    mid, r = (lo + hi) / 2, max((hi - lo).length / 2, 1e-6)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scn.collection.objects.link(cam); scn.camera = cam
    cam.location = mid + mathutils.Vector((1.6, -2.2, 1.4)).normalized() * r * 4.2
    cam.rotation_euler = (mid - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (0.7, 0.2, 0.6); scn.collection.objects.link(sun)
    if not scn.world: scn.world = bpy.data.worlds.new('w')
    scn.world.color = (0.35, 0.37, 0.4)
    for o in scn.objects:  # show each part in its own colour even where the material has no shader colour set
        for sl in getattr(o, 'material_slots', []):
            m = sl.material
            if m and m.node_tree:
                for n in m.node_tree.nodes:
                    if n.type == 'BSDF_PRINCIPLED' and not n.inputs['Base Color'].is_linked: n.inputs['Base Color'].default_value = m.diffuse_color
    # Cycles on the processor: works with no graphics card (Workbench and Eevee need one)
    scn.render.engine = 'CYCLES'; scn.cycles.device = 'CPU'; scn.cycles.samples = 24
    scn.render.resolution_x, scn.render.resolution_y = 1000, 750; scn.render.filepath = os.path.abspath(render)
    try:
        bpy.ops.render.render(write_still=True)
    except Exception as e:
        print('render skipped: %s' % e); render = None

print(json.dumps({'folder': out, 'unit_read_as': unit, 'parts': len(parts), 'kit': model.get('kit', False), 'detail': report,
                  'render': os.path.abspath(render) if render and os.path.exists(os.path.abspath(render)) else None}, indent=1))

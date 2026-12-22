"""Export the approved David + hard hat + hi-vis jacket as web GLBs for the hero.

Run headless (the .blend is opened read-only in memory and never saved):
  /Applications/Blender.app/Contents/MacOS/Blender -b hard_hat_on_david.blend \
      -P hero/tools/export_hero.py -- <desktop|mobile>

What it does
- Keeps DAVID_statue_hatfit, the HardHat rig and the HiVis_Jacket layers.
- Cuts the statue below the jacket collar (everything lower is hidden by the jacket).
- Decimates the statue head, the hat shell and the jacket to a per-target budget.
- Moves the pivot to the chin area so the web scene starts near the origin.
- Shrinks jacket textures and exports a Draco-compressed GLB to hero/assets/.
- Arm rig for chapter 2 ("inside the sleeve"): writes vertex colour ArmRig on every jacket
  layer (R = lift weight around the right shoulder, G = right-sleeve mask) and an empty
  ArmRig_R whose glTF extras hold pivot / restDir / armLen / tapeBands. hero/layers.js uses
  them to lift the arm and peel the layers in the shader.
"""
import os
import sys

import bmesh
import bpy
import mathutils
import mathutils.kdtree

TARGET = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "desktop"
BUDGET = {
    # triangles per object after decimation, texture edge in px
    "desktop": dict(statue=180_000, hat=24_000, jacket=60_000, tex=1024),
    "mobile": dict(statue=70_000, hat=10_000, jacket=24_000, tex=512),
}[TARGET]

ROOT = os.path.dirname(bpy.data.filepath)
OUT = os.path.join(ROOT, "hero", "assets", f"sel-hero-{TARGET}.glb")

STATUE = "DAVID_statue_hatfit"
CUT_Z = 4.30          # world Z; the collar stands up to ~4.65, so the cut is always hidden
PIVOT = (0.0, 0.0, 4.60)  # roughly the chin; becomes the glTF origin

JACKET = [o.name for o in bpy.data.collections["HiVis_Jacket"].objects]
HAT_ROOT = "HardHat"
HAT = [o.name for o in bpy.data.collections["HardHat"].objects if not o.hide_render]


def tri_count(obj):
    dg = bpy.context.evaluated_depsgraph_get()
    m = obj.evaluated_get(dg).to_mesh()
    m.calc_loop_triangles()
    n = len(m.loop_triangles)
    obj.evaluated_get(dg).to_mesh_clear()
    return n


def decimate_to(obj, budget):
    n = tri_count(obj)
    if n <= budget:
        return n
    mod = obj.modifiers.new("WebDecimate", "DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = budget / n
    mod.use_collapse_triangulate = True
    return tri_count(obj)


# 1. Cut the statue below the collar.
statue = bpy.data.objects[STATUE]
bm = bmesh.new()
bm.from_mesh(statue.data)
mw = statue.matrix_world
doomed = [v for v in bm.verts if (mw @ v.co).z < CUT_Z]
bmesh.ops.delete(bm, geom=doomed, context="VERTS")
bm.to_mesh(statue.data)
bm.free()

# 1b. Arm rig for the "what's inside" chapter (David's right arm, Blender -X).
#     No armature: every jacket layer gets a vertex colour "ArmRig"
#       R = lift weight (0 torso .. 1 sleeve), G = 1 on sleeve parts (cut mask).
#     The page rotates each vertex by weight x angle around the shoulder pivot in
#     its vertex shader, and peels layers by discarding sleeve fragments past a
#     cut distance measured along the rest-pose arm axis.
ARM_IN, ARM_OUT = 0.20, 0.24  # shoulder blend band: torso side / sleeve side of the armhole seam (statue-scale metres)
ARM_PART = 2         # 'part' face attribute: 0 body, 1 left sleeve, 2 right sleeve


def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def sleeve_flags(obj):
    """Per-vertex 1/0: vertex belongs to a right-sleeve face."""
    me = obj.data
    flag = [0] * len(me.vertices)
    part = me.attributes.get("part")
    if part is None:
        return None
    for p in me.polygons:
        if part.data[p.index].value == ARM_PART:
            for vi in p.vertices:
                flag[vi] = 1
    return flag


shell = bpy.data.objects["Jacket_Shell"]
shell_flag = sleeve_flags(shell)
sm = shell.data
# Armhole seam = sleeve-face edges whose other side is not sleeve (or open), above the elbow.
edge_faces = {}
part = sm.attributes["part"]
for p in sm.polygons:
    for ek in p.edge_keys:
        edge_faces.setdefault(ek, []).append(part.data[p.index].value == ARM_PART)
seam_pts = []
for ek, sides in edge_faces.items():
    if any(sides) and not all(sides) or (len(sides) == 1 and sides[0]):
        a, b = (shell.matrix_world @ sm.vertices[i].co for i in ek)
        if min(a.z, b.z) > 3.2:
            for k in range(5):
                seam_pts.append(a.lerp(b, k / 4))
seam_kd = mathutils.kdtree.KDTree(len(seam_pts))
for i, p in enumerate(seam_pts):
    seam_kd.insert(p, i)
seam_kd.balance()
seam_c = sum(seam_pts, mathutils.Vector()) / len(seam_pts)

sleeve_vs = [shell.matrix_world @ sm.vertices[i].co for i, f in enumerate(shell_flag) if f]
cuff_vs = [v for v in sleeve_vs if v.z < min(w.z for w in sleeve_vs) + 0.06]
cuff_c = sum(cuff_vs, mathutils.Vector()) / len(cuff_vs)
# Pivot: the shoulder joint sits about 0.15 (5 cm at human scale) below the top of the armhole,
# above the armhole centre; a pivot at the centre makes the lifted arm come out of the armpit.
seam_top = max(p.z for p in seam_pts)
ARM_PIVOT = mathutils.Vector((seam_c.x, seam_c.y, seam_top - 0.15))
ARM_DIR = (cuff_c - ARM_PIVOT).normalized()
ARM_LEN = (cuff_c - ARM_PIVOT).dot(ARM_DIR)


def arm_weight(co, is_sleeve):
    _, _, d = seam_kd.find(co)
    return smoothstep(-ARM_IN, ARM_OUT, d if is_sleeve else -d)


def write_rig(obj, flags=None, ref=None):
    """flags: own per-vertex sleeve flags; ref: (kd, weights, flags) to copy from nearest shell vertex."""
    me = obj.data
    if "ArmRig" in me.color_attributes:
        me.color_attributes.remove(me.color_attributes["ArmRig"])
    col = me.color_attributes.new("ArmRig", "FLOAT_COLOR", "POINT")
    for i, v in enumerate(me.vertices):
        co = obj.matrix_world @ v.co
        if flags is not None:
            s = flags[i]
            w = arm_weight(co, s)
        else:
            # sleeve-or-not from the nearest shell vertex, weight from the same smooth field
            # as the shell, so layers sewn on top move exactly with it
            _, j, _ = ref[0].find(co)
            s = ref[2][j]
            w = arm_weight(co, s)
        col.data[i].color = (w, float(s), 0.0, 1.0)
    me.color_attributes.active_color = col


shell_w = [arm_weight(shell.matrix_world @ v.co, shell_flag[i]) for i, v in enumerate(sm.vertices)]
shell_kd = mathutils.kdtree.KDTree(len(sm.vertices))
for i, v in enumerate(sm.vertices):
    shell_kd.insert(shell.matrix_world @ v.co, i)
shell_kd.balance()
REF = (shell_kd, shell_w, shell_flag)

write_rig(shell, flags=shell_flag)
for name in ("Jacket_Membrane", "Jacket_Lining"):
    o = bpy.data.objects[name]
    write_rig(o, flags=sleeve_flags(o))
for name in ("Jacket_ReflectiveTape", "Jacket_Pockets", "Jacket_LogoPatch", "Jacket_Zip"):
    write_rig(bpy.data.objects[name], ref=REF)

# Marble forearm inside the sleeve: the lining's right sleeve shrunk inward, cuff capped flat
# like a museum fragment. Only seen where the layers are peeled back.
lining = bpy.data.objects["Jacket_Lining"]
bm = bmesh.new()
bm.from_mesh(lining.data)
bm.transform(lining.matrix_world)
lpart = bm.faces.layers.int.get("part")
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[lpart] != ARM_PART], context="FACES")
bm.normal_update()
for v in bm.verts:
    v.co -= v.normal * 0.045
cuff_edges = [e for e in bm.edges if e.is_boundary and min(v.co.z for v in e.verts) < cuff_c.z + 0.12]
if cuff_edges:
    bmesh.ops.holes_fill(bm, edges=cuff_edges, sides=0)
arm_me = bpy.data.meshes.new("Marble_ArmR")
bm.to_mesh(arm_me)
bm.free()
for p in arm_me.polygons:
    p.use_smooth = True
arm = bpy.data.objects.new("Marble_ArmR", arm_me)
bpy.data.collections["HiVis_Jacket"].objects.link(arm)
arm_me.materials.clear()
arm_me.materials.append(bpy.data.materials["Marble_Simple"])
sub = arm.modifiers.new("Smooth", "SUBSURF")
sub.levels = sub.render_levels = 1
write_rig(arm, flags=[1] * len(arm_me.vertices))

# Rig data for the page, in glTF space (after the pivot shift, Y up: (x, y, z) -> (x, z, -y)).
def to_gltf(v, point=True):
    if point:
        v = v - mathutils.Vector(PIVOT)
    return [round(v.x, 5), round(v.z, 5), round(-v.y, 5)]


rig = bpy.data.objects.new("ArmRig_R", None)
bpy.data.collections["HiVis_Jacket"].objects.link(rig)
rig.location = PIVOT  # becomes the origin after the shift below
rig["pivot"] = to_gltf(ARM_PIVOT)
rig["restDir"] = to_gltf(ARM_DIR, point=False)
rig["armLen"] = round(ARM_LEN, 5)
tape = bpy.data.objects["Jacket_ReflectiveTape"]
tape_t = sorted(
    round((tape.matrix_world @ v.co - ARM_PIVOT).dot(ARM_DIR), 3)
    for i, v in enumerate(tape.data.vertices)
    if tape.data.color_attributes["ArmRig"].data[i].color[1] > 0.5
)
rig["tapeT"] = [tape_t[0], tape_t[-1]] if tape_t else []
print("ARMRIG", dict(pivot=rig["pivot"], restDir=rig["restDir"], armLen=rig["armLen"],
                     seam_c=[round(x, 3) for x in seam_c], cuff_c=[round(x, 3) for x in cuff_c]))
if tape_t:
    # Gaps in the sleeve tape t values show where the bands sit.
    bands, start = [], tape_t[0]
    for a, b in zip(tape_t, tape_t[1:]):
        if b - a > 0.05:
            bands.append((start, a))
            start = b
    bands.append((start, tape_t[-1]))
    rig["tapeBands"] = [x for band in bands for x in band]
    print("TAPE BANDS (t along arm)", bands)

# 2. Decimate to budget.
report = {STATUE: decimate_to(statue, BUDGET["statue"])}
report["HardHat_Shell"] = decimate_to(bpy.data.objects["HardHat_Shell"], BUDGET["hat"])
for name in ("Jacket_Shell", "Jacket_ReflectiveTape"):
    report[name] = decimate_to(bpy.data.objects[name], BUDGET["jacket"])

# 3. Move the pivot: shift root objects only (hat parts follow their empty).
JACKET = [o.name for o in bpy.data.collections["HiVis_Jacket"].objects]  # now includes the arm + rig
roots = [STATUE, HAT_ROOT] + JACKET
for name in roots:
    o = bpy.data.objects[name]
    o.location = (o.location.x - PIVOT[0], o.location.y - PIVOT[1], o.location.z - PIVOT[2])

# 4. Shrink textures (in memory only).
for im in bpy.data.images:
    if im.size[0] > BUDGET["tex"]:
        im.scale(BUDGET["tex"], BUDGET["tex"] * im.size[1] // im.size[0])

# 5. Select and export.
bpy.ops.object.select_all(action="DESELECT")
for name in roots + HAT:
    o = bpy.data.objects[name]
    o.hide_set(False)
    o.hide_viewport = False
    o.select_set(True)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_yup=True,
    export_texcoords=True,
    export_normals=True,
    export_materials="EXPORT",
    export_image_format="JPEG",
    export_jpeg_quality=82,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_draco_position_quantization=14,
    export_draco_normal_quantization=10,
    export_draco_texcoord_quantization=12,
    export_cameras=False,
    export_lights=False,
    export_animations=False,
    export_extras=True,
    export_vertex_color="NAME",
    export_vertex_color_name="ArmRig",
    export_all_vertex_colors=False,
)
print("EXPORTED", OUT, os.path.getsize(OUT) // 1024, "KB", report)

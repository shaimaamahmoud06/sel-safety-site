"""Export Sel Safety's safety trainer (safety_shoe.blend) as a web GLB for the hero's screen 3.

Run headless (the .blend is opened in memory and never saved):
  /Applications/Blender.app/Contents/MacOS/Blender -b safety_shoe.blend \
      -P hero/tools/export_shoe.py -- <desktop|mobile>

- Converts the curve parts to meshes and decimates the heaviest parts to a per-target budget
  (bevels and subdivision are applied on export).
- The materials in the .blend are procedural (Cycles nodes), which glTF cannot carry. The GLB keeps
  their names and plain base values; hero/shoe.js rebuilds the looks by name (the dot lattice on the
  mesh fabric is drawn from the upper's UVs, in metres, like the Blender node tree).
- The tongue label and ESD badge are photo textures: their image goes straight to Base Color so the
  exporter keeps it.
"""
import os
import sys

import bpy

TARGET = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "desktop"
K = {"desktop": 1.0, "mobile": 0.45}[TARGET]
# triangles per object after decimation (only parts above their budget are touched)
BUDGET = {
    "Shoe_Upper": 36_000, "Shoe_Laces": 9_000, "Shoe_CollarEyestay": 12_000, "Shoe_Tongue": 8_000,
    "Shoe_Logo_Border_Blue": 3_500, "Shoe_Logo_J_Blue": 3_500, "Shoe_Logo_Border_Red": 3_000,
    "Shoe_Logo_J_Red": 3_000, "Shoe_ToeCap": 6_000, "Shoe_CollarPad": 5_000, "Shoe_OutsoleLugs": 4_000,
}

ROOT = os.path.dirname(bpy.data.filepath)
OUT = os.path.join(ROOT, "hero", "assets", f"sel-shoe-{TARGET}.glb")
dg = bpy.context.evaluated_depsgraph_get


def tri_count(obj):
    ev = obj.evaluated_get(dg())
    m = ev.to_mesh()
    m.calc_loop_triangles()
    n = len(m.loop_triangles)
    ev.to_mesh_clear()
    return n


objs = [o for o in bpy.data.collections["SafetyShoe"].all_objects if not o.hide_render and o.type in ("MESH", "CURVE")]

# curves → meshes (the padded collar is a curve)
for o in objs:
    if o.type == "CURVE":
        bpy.ops.object.select_all(action="DESELECT")
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.convert(target="MESH")
objs = [bpy.data.objects[o.name] for o in objs]

report = []
for o in objs:
    n = tri_count(o)
    b = BUDGET.get(o.name)
    if b and n > b * K:
        mod = o.modifiers.new("WebDecimate", "DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = b * K / n
        mod.use_collapse_triangulate = True
    report.append((o.name, n, tri_count(o)))

# photo decals: image straight into Base Color (the Gamma node in between is not exportable)
for mat in bpy.data.materials:
    if not mat.use_nodes:
        continue
    nt = mat.node_tree
    tex = next((n for n in nt.nodes if n.type == "TEX_IMAGE"), None)
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if tex and bsdf:
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

bpy.ops.object.select_all(action="DESELECT")
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]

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
    export_jpeg_quality=88,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_draco_position_quantization=14,
    export_draco_normal_quantization=10,
    export_draco_texcoord_quantization=14,
    export_cameras=False,
    export_lights=False,
    export_animations=False,
)
total = sum(r[2] for r in report)
for name, before, after in report:
    print(f"SHOE {name}: {before} -> {after}")
print(f"SHOE TOTAL {total} tris -> {OUT} ({os.path.getsize(OUT) // 1024} KB)")

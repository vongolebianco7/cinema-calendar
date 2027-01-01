"""映画の舞台マップの映画館アイコンをBlenderで描く（pip install bpy）。出力: assets/map/theater/*.webp。
使い方: python3 scripts/render_theater_icons.py [名前 ...]"""
import math, subprocess, sys
from pathlib import Path
import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parent.parent / "assets/map/theater"
# スクリーンの光の色。上映方式ガイドの札に合わせる。
SCREENS = {"plain": ("#ffe7b0", "#ffc860"), "imax": ("#58b6ff", "#0b5fd0"), "dolby": ("#8f8bff", "#16123c"), "screenx": ("#ffd36b", "#e08a1e"), "4d": ("#8fe3ff", "#1f8fd6")}

def rgb(h, a=1):
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (*[f(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)], a)
def mat(name, colour, rough=0.45, glow=0, metal=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = rgb(colour); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if "Coat Weight" in b.inputs: b.inputs["Coat Weight"].default_value = 0.25
    if glow: b.inputs["Emission Color"].default_value = rgb(colour); b.inputs["Emission Strength"].default_value = glow
    return m
def finish(o, m, bevel):
    o.data.materials.clear(); o.data.materials.append(m)
    if bevel:
        mod = o.modifiers.new("b", "BEVEL"); mod.width = bevel; mod.segments = 6; mod.limit_method = "ANGLE"
    for p in o.data.polygons: p.use_smooth = True
    return o
def box(at, size, m, bevel=0.06):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at); o = bpy.context.object; o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return finish(o, m, bevel)
def ball(at, r, m):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=at, segments=24, ring_count=12); return finish(bpy.context.object, m, 0)
def arch(width, height, depth, at, m, bevel=0.05):
    """A front with a round top: straight sides, a half ellipse above."""
    n, side = 32, height * 0.62
    line = [(-width / 2, 0), (width / 2, 0)] + [(math.cos(math.pi * i / n) * width / 2, side + math.sin(math.pi * i / n) * (height - side)) for i in range(n + 1)]
    mesh = bpy.data.meshes.new("arch"); k = len(line)
    mesh.from_pydata([(x, y, z) for y in (-depth / 2, depth / 2) for x, z in line], [], [list(range(k)), list(range(2 * k - 1, k - 1, -1))] + [[i, i + k, (i + 1) % k + k, (i + 1) % k] for i in range(k)])
    o = bpy.data.objects.new("arch", mesh); bpy.context.collection.objects.link(o); o.location = at
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode="OBJECT"); o.select_set(False)
    return finish(o, m, bevel)

def screen_mat(top, bottom, strength):
    m = bpy.data.materials.new("screen"); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out, em, ramp, sep, tex = (t.nodes.new(x) for x in ("ShaderNodeOutputMaterial", "ShaderNodeEmission", "ShaderNodeValToRGB", "ShaderNodeSeparateXYZ", "ShaderNodeTexCoord"))
    ramp.color_ramp.elements[0].color = rgb(bottom); ramp.color_ramp.elements[1].color = rgb(top); em.inputs["Strength"].default_value = strength
    t.links.new(tex.outputs["Generated"], sep.inputs[0]); t.links.new(sep.outputs["Z"], ramp.inputs[0]); t.links.new(ramp.outputs[0], em.inputs[0]); t.links.new(em.outputs[0], out.inputs[0]); return m

def build(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    plain = name == "plain"; top, bottom = SCREENS[name]
    wall, trim, red, dark = mat("wall", "#f4ead8", 0.55), mat("trim", "#e3b45c", 0.28, metal=0.55), mat("red", "#d3262f", 0.38), mat("dark", "#22252e", 0.4)
    bulb, door, step = mat("bulb", "#ffe3a0", 0.3, 2.6), mat("door", "#ffb347", 0.3, 0.95), mat("step", "#b9aa92", 0.6)
    box((0, 0.1, 0.06), (3.0, 2.5, 0.16), step, 0.07)
    box((0, 0.35, 0.95), (2.5, 1.8, 1.7), wall, 0.14)                      # the hall
    box((0, 0.35, 1.84), (2.62, 1.92, 0.14), red, 0.06)                    # its roof
    arch(2.5, 2.75, 0.34, (0, -0.62, 0.1), wall, 0.07)                     # the front
    arch(2.66, 2.87, 0.2, (0, -0.5, 0.1), red, 0.06)                       # and its red edge
    box((0, -0.82, 1.86), (1.92, 0.1, 1.06), dark, 0.07)                   # the big picture on the front
    box((0, -0.885, 1.86), (1.74, 0.04, 0.88), screen_mat(top, bottom, 0.95 if plain else 1.1), 0.03)
    box((0, -1.12, 1.1), (2.56, 0.86, 0.24), red, 0.09)                    # canopy with its lamps
    box((0, -1.13, 0.965), (2.5, 0.8, 0.06), trim, 0.02)
    for i in range(8): ball((-1.1 + i * 2.2 / 7, -1.555, 1.1), 0.062, bulb)
    for x in (-0.42, 0.42): box((x, -0.8, 0.5), (0.66, 0.08, 0.74), door, 0.05)
    for x in (-1.02, 1.02): box((x, -0.82, 0.52), (0.3, 0.14, 0.78), red, 0.05)
    def disc(x, y, z, rad, depth, m, bevel=0.03):
        bpy.ops.mesh.primitive_cylinder_add(radius=rad, depth=depth, location=(x, y, z), vertices=64, rotation=(0, math.pi / 2, 0)); return finish(bpy.context.object, m, bevel)
    disc(1.34, 0.5, 0.98, 0.7, 0.2, dark, 0.05); disc(1.45, 0.5, 0.98, 0.62, 0.05, trim, 0.02)   # a reel on the side wall
    for i in range(5): disc(1.475, 0.5 + math.sin(i * math.tau / 5) * 0.36, 0.98 + math.cos(i * math.tau / 5) * 0.36, 0.165, 0.05, dark, 0.01)
    disc(1.48, 0.5, 0.98, 0.1, 0.06, dark, 0.01)
    scene = bpy.context.scene
    def light(kind, at, energy, size, colour="#ffffff"):
        d = bpy.data.lights.new(kind, "AREA"); d.energy = energy; d.size = size; d.color = rgb(colour)[:3]; o = bpy.data.objects.new(kind, d); o.location = at
        o.rotation_euler = (Vector((0, 0, 1)) - Vector(at)).to_track_quat("-Z", "Y").to_euler(); scene.collection.objects.link(o)
    light("key", (-4, -5, 7), 620, 3, "#fff3df"); light("fill", (6, -5, 3), 170, 5, "#dbe8ff"); light("rim", (3, 6, 6), 420, 3, "#cfe2ff")
    scene.world = bpy.data.worlds.new("w"); scene.world.use_nodes = True
    bg = next((n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND"), None)
    if bg: bg.inputs[0].default_value = rgb("#cfdcec"); bg.inputs[1].default_value = 0.45
    cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; cam.ortho_scale = 4.05; o = bpy.data.objects.new("c", cam); o.location = (4.2, -8.2, 5.4)
    o.rotation_euler = (Vector((0, -0.1, 1.38)) - o.location).to_track_quat("-Z", "Y").to_euler(); scene.collection.objects.link(o); scene.camera = o
    r = scene.render; r.engine = "CYCLES"; scene.cycles.samples = 96; scene.cycles.use_denoising = True; scene.cycles.device = "CPU"
    r.resolution_x = r.resolution_y = 512; r.film_transparent = True; r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    OUT.mkdir(parents=True, exist_ok=True); png = OUT / f"{name}.png"; r.filepath = str(png); bpy.ops.render.render(write_still=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(png), "-vf", "scale=208:208:flags=lanczos", "-c:v", "libwebp", "-quality", "88", str(OUT / f"{name}.webp")], check=True)
    if "--keep" not in sys.argv: png.unlink()

if __name__ == "__main__":
    for name in [a for a in sys.argv[1:] if a in SCREENS] or SCREENS: build(name)

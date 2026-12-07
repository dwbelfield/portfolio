"""The Ring of Gyges, reversed: a schematic film in the site's line style.

A ring hovers over a plinth in isometric view, turning on its stone. It turns to face you, the stone sinks to the
centre, and the ring opens into an eye: iris rings and spokes in steel, the lids drawn in white, the pupil's light
the one amber mark. Thin steel lines on dark faces, as in components/schematics/kit.tsx.

Run with Blender as a Python module (pip install bpy), from the repo root:
    python3 scripts/blender/ring-of-gyges.py all <out_dir> [start] [step]
    python3 scripts/blender/ring-of-gyges.py 1,40,72 <out_dir>      (test frames)
Renders frames 1..72. The film plays them forward, holds on the eye, plays them back and holds on the ring.
"""
import math
import sys

import bpy
from mathutils import Quaternion, Vector

FRAME = sys.argv[1] if len(sys.argv) > 1 else "72"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp/ring/out2"
END = 72

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 1, END
scene.render.fps = 24
scene.render.resolution_x, scene.render.resolution_y = 1280, 720
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 6
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 0
scene.view_settings.view_transform = "Standard"
scene.render.filter_size = 1.2


def lin(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


# The kit's palette.
PANEL = lin("#171b1f")
FAINT, STEEL, LIGHT, WHITE = lin("#3A444D"), lin("#5B6772"), lin("#8E9AA4"), lin("#F5F6F7")
AMBER = lin("#F5A524")
TOP, LEFT, RIGHT = lin("#1B2126"), lin("#161B20"), lin("#12161A")

world = bpy.data.worlds.new("w")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = PANEL + [1]


def flat(name, line, faces=None, glow=None):
    """A flat face colour that ignores light (or a glow), and the colour Freestyle draws its edges in."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    L = nt.links.new
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs[1].default_value = 1.0
    if glow:
        e.inputs[0].default_value = glow + [1]
    elif faces == "solid":
        # Three tones by which way a face points, as the kit's boxes do.
        geo = nt.nodes.new("ShaderNodeNewGeometry")
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        L(geo.outputs["Normal"], sep.inputs[0])
        up = nt.nodes.new("ShaderNodeMath")
        up.operation = "GREATER_THAN"
        up.inputs[1].default_value = 0.5
        L(sep.outputs[2], up.inputs[0])
        side = nt.nodes.new("ShaderNodeMath")
        side.operation = "GREATER_THAN"
        side.inputs[1].default_value = 0.0
        L(sep.outputs[0], side.inputs[0])
        m1 = nt.nodes.new("ShaderNodeMix")
        m1.data_type = "RGBA"
        m1.inputs["A"].default_value = LEFT + [1]
        m1.inputs["B"].default_value = RIGHT + [1]
        L(side.outputs[0], m1.inputs["Factor"])
        m2 = nt.nodes.new("ShaderNodeMix")
        m2.data_type = "RGBA"
        L(m1.outputs["Result"], m2.inputs["A"])
        m2.inputs["B"].default_value = TOP + [1]
        L(up.outputs[0], m2.inputs["Factor"])
        L(m2.outputs["Result"], e.inputs[0])
    else:
        e.inputs[0].default_value = (faces or LEFT) + [1]
    L(e.outputs[0], out.inputs[0])
    m.line_color = line + [1]
    return m


M_PLINTH = flat("plinth", STEEL, "solid")
M_BAND = flat("band", STEEL, TOP)
M_RAIL = flat("rail", FAINT, LEFT)
M_BEZEL = flat("bezel", STEEL, "solid")
M_STONE = flat("stone", AMBER, glow=AMBER)
M_IRIS = flat("iris", LIGHT, RIGHT)
M_IRIS_F = flat("irisFaint", STEEL, RIGHT)
M_PUPIL = flat("pupil", LIGHT, lin("#0e1114"))
M_LID = flat("lid", WHITE, glow=WHITE)
M_CREASE = flat("crease", FAINT, glow=FAINT)
M_GUIDE = flat("guide", FAINT, glow=FAINT)

# ---------------------------------------------------------------- Freestyle: the lines
scene.render.use_freestyle = True
scene.render.line_thickness_mode = "ABSOLUTE"
vl = scene.view_layers[0]
fs = vl.freestyle_settings
fs.crease_angle = math.radians(140)
ls = fs.linesets.active if fs.linesets else fs.linesets.new("lines")
ls.select_by_visibility = True
ls.visibility = "VISIBLE"
ls.select_silhouette = True
ls.select_border = True
ls.select_crease = True
ls.select_edge_mark = True
ls.select_contour = False
ls.select_external_contour = False
style = ls.linestyle or bpy.data.linestyles.new("schem")
ls.linestyle = style
style.thickness = 1.9
style.caps = "ROUND"
style.chaining = "PLAIN"
mod = style.color_modifiers.new("byMaterial", "MATERIAL")
mod.material_attribute = "LINE"
mod.blend = "MIX"
mod.influence = 1.0


def obj(o, mat):
    o.data.materials.clear()
    o.data.materials.append(mat)
    return o


def torus(R, r, mat, maj=96, mino=12):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=maj, minor_segments=mino)
    o = bpy.context.object
    bpy.ops.object.shade_smooth()
    return obj(o, mat)


def empty(name, loc=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    scene.collection.objects.link(o)
    o.location = loc
    return o


def ribbon(points, mat, width=0.02):
    """A flat strip through points in local XY, drawn as a filled line (no Freestyle edges)."""
    cu = bpy.data.curves.new("strip", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = width
    cu.bevel_resolution = 2
    sp = cu.splines.new("POLY")
    sp.points.add(len(points) - 1)
    for p, (x, y) in zip(sp.points, points):
        p.co = (x, y, 0, 1)
    o = bpy.data.objects.new("strip", cu)
    scene.collection.objects.link(o)
    o.data.materials.append(mat)
    return o, cu


# ---------------------------------------------------------------- the camera: true isometric, orthographic
cam_data = bpy.data.cameras.new("cam")
cam_data.type = "ORTHO"
cam_data.ortho_scale = 10.4
cam = bpy.data.objects.new("cam", cam_data)
scene.collection.objects.link(cam)
VIEW = Vector((1, -1, 1)).normalized()
cam.location = VIEW * 30 + Vector((0, 0, 0.75))
cam.rotation_euler = (math.radians(54.7356), 0, math.radians(45))
scene.camera = cam

# ---------------------------------------------------------------- the plinth
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, -1.15))
plinth = obj(bpy.context.object, M_PLINTH)
plinth.scale = (2.4, 2.4, 0.36)

# ---------------------------------------------------------------- the ring, on a pivot that faces the camera when it rests
# `face` turns the ring's own Z toward the camera with its own Y up the screen; `ring` is turned away from that and
# comes back to it.
face = empty("face", (0, 0, 1.5))
up = Vector((0, 0, 1))
z = VIEW
x = up.cross(z).normalized()
y = z.cross(x).normalized()
from mathutils import Matrix
face.rotation_mode = "QUATERNION"
face.rotation_quaternion = Matrix((x, y, z)).transposed().to_quaternion()
ring = empty("ring")
ring.parent = face

band = torus(1.0, 0.14, M_BAND)
band.parent = ring
# Two fine rails on the band's face: the cut lines of a circuit.
for zz in (-0.08, 0.08):
    r = torus(1.0, 0.004, M_RAIL, 128, 4)
    r.location.z = zz * 1.65
    r.parent = ring
# Tick marks around the band, like the teeth of a dial.
ticks = empty("ticks")
ticks.parent = ring
for k in range(24):
    a = 2 * math.pi * k / 24
    o, cu = ribbon([(math.cos(a) * 1.15, math.sin(a) * 1.15), (math.cos(a) * 1.22, math.sin(a) * 1.22)], M_CREASE, 0.008)
    o.location.z = 0.0
    o.parent = ticks

# The setting: a hexagonal bezel on top of the band, and the stone in it.
signet = empty("signet", (0, 1.16, 0))
signet.parent = ring
bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.22, depth=0.2)
bezel = obj(bpy.context.object, M_BEZEL)
bezel.rotation_euler = (math.radians(90), 0, 0)
bezel.parent = signet
stoneP = empty("stoneP", (0, 1.3, 0))
stoneP.parent = ring
bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=0.1)
stone = obj(bpy.context.object, M_STONE)
bpy.ops.object.shade_smooth()
stone.parent = stoneP

# ---- the eye, in the ring's own plane
eye = empty("eye")
eye.parent = ring
irisRings = []
for R, mat in [(0.82, M_IRIS), (0.66, M_IRIS_F), (0.5, M_IRIS)]:
    t = torus(R, 0.006, mat, 128, 4)
    t.parent = eye
    irisRings.append(t)
spokes = empty("spokes")
spokes.parent = eye
for k in range(30):
    a = 2 * math.pi * k / 30
    outer = 0.8 if k % 3 == 0 else 0.64
    o, cu = ribbon([(math.cos(a) * 0.36, math.sin(a) * 0.36), (math.cos(a) * outer, math.sin(a) * outer)], M_IRIS if k % 3 == 0 else M_IRIS_F, 0.0035)
    o.parent = spokes
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.34, depth=0.03)
pupil = obj(bpy.context.object, M_PUPIL)
pupil.parent = eye


def almond(sign, span, lift, steps=40):
    pts = []
    for i in range(steps + 1):
        t = i / steps
        xx = -span + 2 * span * t
        pts.append((xx, sign * lift * math.sin(math.pi * t) ** 0.9))
    return pts


lids = []
for sign in (1, -1):
    o, cu = ribbon(almond(sign, 2.2, 1.3), M_LID, 0.009)
    o.parent = ring
    o.location.z = 0.02
    lids.append(cu)
crease_o, crease_cu = ribbon(almond(1, 1.85, 1.5), M_CREASE, 0.005)
crease_o.parent = ring
lids.append(crease_cu)
lid_objs = [c for c in ring.children if c.type == "CURVE" and c.data in lids]

# A dashed guide from the plinth up to the ring, as the drawings mark a thing held in the air.
guide = empty("guide")
for k in range(9):
    z0 = -0.97 + k * 0.17
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.008, depth=0.08, location=(0, 0, z0))
    obj(bpy.context.object, M_GUIDE).parent = guide


# ---------------------------------------------------------------- motion
def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def phase(f, a, b):
    return smooth((f - a) / (b - a))


def pose(f):
    turn = phase(f, 10, 40)
    grow = phase(f, 28, 48)
    sink = phase(f, 26, 38)
    travel = phase(f, 30, 50)
    iris = [phase(f, 38 + 5 * i, 54 + 5 * i) for i in range(3)]
    spoke = phase(f, 44, 62)
    pupilIn = phase(f, 40, 56)
    lid = phase(f, 46, 68)
    # The ring turns on its upright axis (its own Y) from nearly edge-on to facing.
    ring.rotation_mode = "XYZ"
    ring.rotation_euler = (0, math.radians(68 * (1 - turn) + 6 * math.sin(f / 8) * (1 - turn)), 0)
    s = 1 + 0.18 * grow
    ring.scale = (s, s, s)
    signet.scale = [max(1e-4, 1 - sink)] * 3
    signet.hide_render = sink > 0.99
    for c in signet.children:
        c.hide_render = sink > 0.99
    stoneP.location = (0, 1.3 * (1 - travel), 0.03 * travel)
    st = 1 + 0.25 * travel
    stone.scale = (st, st, st)
    ticks.rotation_euler = (0, 0, math.radians(30 * f / END))
    for t, k in zip(irisRings, iris):
        t.scale = [max(1e-4, k)] * 3
        t.hide_render = k < 0.01
    spokes.scale = [max(1e-4, spoke)] * 3
    spokes.rotation_euler = (0, 0, math.radians(-30 * (1 - spoke)))
    for c in spokes.children:
        c.hide_render = spoke < 0.01
    pupil.scale = (max(1e-4, pupilIn), max(1e-4, pupilIn), 1)
    pupil.hide_render = pupilIn < 0.01
    for cu in lids:
        cu.bevel_factor_start = 0.5 - 0.5 * lid
        cu.bevel_factor_end = 0.5 + 0.5 * lid
    for o in lid_objs:
        o.hide_render = lid < 0.01


def render(f, path):
    scene.frame_set(f)
    pose(f)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


if FRAME == "all":
    start = int(sys.argv[3]) if len(sys.argv) > 3 else 1
    step = int(sys.argv[4]) if len(sys.argv) > 4 else 1
    for f in range(start, END + 1, step):
        render(f, f"{OUT}/f{f:03d}.png")
else:
    for f in FRAME.split(","):
        render(int(f), f"{OUT}/test_{int(f):03d}.png")

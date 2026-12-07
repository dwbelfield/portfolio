"""Cyber ring that turns to face the camera and opens into an eye.

Run with Blender as a Python module (pip install bpy), from the repo root:
    python3 scripts/blender/ring-of-gyges.py all <out_dir>
Renders frames 1..72; the video plays them forward, holds, then plays them back.
"""
import math
import sys

import bpy
from mathutils import Vector

FRAME = sys.argv[1] if len(sys.argv) > 1 else "60"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp/ring/out"
END = 72

# ---------------------------------------------------------------- reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 1, END
scene.render.fps = 24
scene.render.resolution_x, scene.render.resolution_y = 1280, 720
scene.render.resolution_percentage = 100
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 4
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "None"
scene.render.film_transparent = False

def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1.0]

BG = srgb("#171b1f")
AMBER = srgb("#f5a524")
STEEL = srgb("#8e9aa4")
WHITE = srgb("#e6e9ec")

world = bpy.data.worlds.new("w")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = BG
world.node_tree.nodes["Background"].inputs[1].default_value = 1.0

# ---------------------------------------------------------------- materials
def emission(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs[0].default_value = color
    e.inputs[1].default_value = strength
    nt.links.new(e.outputs[0], out.inputs[0])
    return m

def metal(name, base, rough=0.28, traces=None):
    """Dark metal; with `traces`, glowing circuit lines cut into it along its UVs."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    p.inputs["Base Color"].default_value = base
    p.inputs["Metallic"].default_value = 1.0
    p.inputs["Roughness"].default_value = rough
    if traces:
        uv = nt.nodes.new("ShaderNodeTexCoord")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (traces["u"], traces["v"], 1)
        br = nt.nodes.new("ShaderNodeTexBrick")
        br.inputs["Mortar Size"].default_value = traces["mortar"]
        br.inputs["Color1"].default_value = (0, 0, 0, 1)
        br.inputs["Color2"].default_value = (0, 0, 0, 1)
        br.inputs["Mortar"].default_value = (1, 1, 1, 1)
        br.offset = 0.5
        br.squash = 1.0
        nt.links.new(uv.outputs["UV"], mp.inputs[0])
        nt.links.new(mp.outputs[0], br.inputs[0])
        # Only some of the mortar lines glow: a noise mask breaks them into circuit runs.
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = traces["noise"]
        nt.links.new(uv.outputs["UV"], noise.inputs[0])
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position = 0.55
        ramp.color_ramp.elements[1].position = 0.57
        nt.links.new(noise.outputs[0], ramp.inputs[0])
        mul = nt.nodes.new("ShaderNodeMath")
        mul.operation = "MULTIPLY"
        nt.links.new(br.outputs["Fac"], mul.inputs[0])
        nt.links.new(ramp.outputs[0], mul.inputs[1])
        s = nt.nodes.new("ShaderNodeMath")
        s.operation = "MULTIPLY"
        s.inputs[1].default_value = traces["strength"]
        nt.links.new(mul.outputs[0], s.inputs[0])
        p.inputs["Emission Color"].default_value = traces["color"]
        nt.links.new(s.outputs[0], p.inputs["Emission Strength"])
    nt.links.new(p.outputs[0], out.inputs[0])
    return m

def trace_mat(name, n, seed, strength=1.3):
    """Dark metal with glowing dashes along U: a circuit trace of runs and gaps."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    L = nt.links.new
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    p.inputs["Base Color"].default_value = srgb("#20262b")
    p.inputs["Metallic"].default_value = 1.0
    p.inputs["Roughness"].default_value = 0.35
    uv = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    L(uv.outputs["UV"], sep.inputs[0])
    def math(op, a, b=None):
        node = nt.nodes.new("ShaderNodeMath")
        node.operation = op
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                node.inputs[i].default_value = v
            else:
                L(v, node.inputs[i])
        return node.outputs[0]
    u = math("ADD", math("MULTIPLY", sep.outputs[0], n), seed)
    dash = math("LESS_THAN", math("FRACT", u), 0.72)
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    L(math("MULTIPLY", u, 0.17), comb.inputs[0])
    comb.inputs[1].default_value = seed
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 1.0
    L(comb.outputs[0], noise.inputs[0])
    on = math("GREATER_THAN", noise.outputs[0], 0.5)
    glow = math("MULTIPLY", math("MULTIPLY", dash, on), strength)
    p.inputs["Emission Color"].default_value = AMBER
    L(glow, p.inputs["Emission Strength"])
    L(p.outputs[0], out.inputs[0])
    return m

M_BAND = metal("band", srgb("#3a434c"), 0.3)
M_DARK = metal("dark", srgb("#2a3138"), 0.35)
M_AMBER = emission("amber", AMBER, 1.7)
M_AMBER_SOFT = emission("amberSoft", AMBER, 5)
M_STEEL = emission("steel", STEEL, 2.2)
M_FAINT = emission("faint", STEEL, 0.8)
M_GRID = emission("grid", STEEL, 0.22)
M_LID = emission("lid", WHITE, 4.5)
M_PUPIL = metal("pupil", srgb("#0b0d0f"), 0.5)

# ---------------------------------------------------------------- objects
def torus(name, R, r, mat, maj=160, mino=32):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=maj, minor_segments=mino, generate_uvs=True)
    o = bpy.context.object
    o.name = name
    o.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    return o

def empty(name, loc=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    scene.collection.objects.link(o)
    o.location = loc
    return o

def parent(child, to):
    child.parent = to

# Pivot for the ring: it starts tilted back, turning, and ends facing the camera.
ring = empty("ringPivot")
band = torus("band", 1.0, 0.13, M_BAND)
parent(band, ring)
# Circuit traces: thin rails around the tube, each broken into glowing runs and dark gaps.
for k, (deg, n) in enumerate([(-62, 40), (-30, 64), (0, 52), (30, 72), (62, 44), (150, 36), (210, 36)]):
    th = math.radians(deg)
    rail = torus(f"rail{k}", 1.0 + 0.131 * math.cos(th), 0.0075, trace_mat(f"trace{k}", n, k * 1.37), 240, 8)
    rail.location.z = 0.131 * math.sin(th)
    parent(rail, ring)

# The signet: a hexagonal bezel on top of the band, holding the amber stone.
bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.2, depth=0.16, location=(0, 1.14, 0))
bezel = bpy.context.object
bezel.rotation_euler = (math.radians(90), 0, 0)
bezel.data.materials.append(M_DARK)
signet = empty("signet", (0, 1.14, 0))
parent(signet, ring)
parent(bezel, signet)
bezel.location = (0, 0, 0)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=0.11, location=(0, 1.24, 0))
stone = bpy.context.object
stone.data.materials.append(M_AMBER)
bpy.ops.object.shade_smooth()
# The stone has its own pivot so it can travel to the centre and become the pupil's light.
stonePivot = empty("stonePivot")
parent(stonePivot, ring)
parent(stone, stonePivot)

# ---- the eye, all of it inside the ring's plane (ring local XY), facing the camera once the ring has turned.
eye = empty("eye")
parent(eye, ring)
# Iris: concentric rings and radial spokes, like a digital aperture.
irisRings = []
for i, (R, mat) in enumerate([(0.84, M_STEEL), (0.66, M_FAINT), (0.5, M_STEEL), (0.38, M_FAINT)]):
    t = torus(f"iris{i}", R, 0.008, mat, 160, 8)
    parent(t, eye)
    irisRings.append(t)
spokes = empty("spokes")
parent(spokes, eye)
N = 36
for k in range(N):
    a = 2 * math.pi * k / N
    inner, outer = 0.32, (0.8 if k % 3 == 0 else 0.6)
    mid = (inner + outer) / 2
    bpy.ops.mesh.primitive_cube_add(size=1, location=(math.cos(a) * mid, math.sin(a) * mid, 0))
    s = bpy.context.object
    s.scale = ((outer - inner), 0.006 if k % 3 else 0.011, 0.006)
    s.rotation_euler = (0, 0, a)
    s.data.materials.append(M_STEEL if k % 3 == 0 else M_FAINT)
    parent(s, spokes)
# Pupil: a dark disc with an amber ring of light.
bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=0.3, depth=0.02, location=(0, 0, 0))
pupil = bpy.context.object
pupil.data.materials.append(M_PUPIL)
parent(pupil, eye)
pupilRing = torus("pupilRing", 0.3, 0.012, M_AMBER, 160, 12)
parent(pupilRing, eye)

# The lids: an almond drawn in light around the ring, as two curves that draw themselves in.
def lid(name, sign):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 0.011
    cu.bevel_resolution = 4
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(1)
    a, b = sp.bezier_points
    a.co = (-2.35, 0, 0)
    b.co = (2.35, 0, 0)
    a.handle_left = (-2.6, -0.1 * sign, 0)
    a.handle_right = (-0.9, 1.75 * sign, 0)
    b.handle_left = (0.9, 1.75 * sign, 0)
    b.handle_right = (2.6, -0.1 * sign, 0)
    o = bpy.data.objects.new(name, cu)
    scene.collection.objects.link(o)
    o.data.materials.append(M_LID)
    return o, cu

lidTop, cuTop = lid("lidTop", 1)
lidBot, cuBot = lid("lidBot", -1)
# Lids live in camera-facing space (the XZ plane) since they appear once the ring faces the camera.
for o in (lidTop, lidBot):
    o.rotation_euler = (math.radians(90), 0, 0)
    o.location = (0, 0.05, 0)
# A faint second line inside each lid, and the lash marks of a crease.
def crease(name, sign, scale, mat):
    o, cu = lid(name, sign)
    cu.bevel_depth = 0.006
    o.data.materials[0] = mat
    o.rotation_euler = (math.radians(90), 0, 0)
    o.scale = (scale, 1, scale * 1.08)
    o.location = (0, 0.06, 0.18 * sign)
    return o, cu

creaseTop, cuCrease = crease("creaseTop", 1, 0.92, M_FAINT)

# Scan grid behind: faint horizontal lines that read as a screen.
grid = empty("grid")
for k in range(-9, 10):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 2.5, k * 0.36))
    g = bpy.context.object
    g.scale = (14, 0.004, 0.004)
    g.data.materials.append(M_GRID)
    parent(g, grid)
grid.scale = (1, 1, 1)

# ---------------------------------------------------------------- camera and light
cam_data = bpy.data.cameras.new("cam")
cam_data.lens = 50
cam = bpy.data.objects.new("cam", cam_data)
scene.collection.objects.link(cam)
cam.location = (0, -11.5, 0.25)
cam.rotation_euler = (math.radians(90) - math.atan2(0.25, 11.5) * 0, 0, 0)
cam.rotation_euler = (math.radians(89), 0, 0)
scene.camera = cam
for loc, power, size in [((-4, -5, 5), 260, 4), ((5, -3, -2), 120, 3), ((0, 4, 3), 300, 4)]:
    ld = bpy.data.lights.new("l", "AREA")
    ld.energy = power
    ld.size = size
    ld.color = (0.85, 0.9, 1.0)
    lo = bpy.data.objects.new("l", ld)
    scene.collection.objects.link(lo)
    lo.location = loc
    lo.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()

# ---------------------------------------------------------------- animation
def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)

def phase(f, a, b):
    return smooth((f - a) / (b - a))

def pose(f):
    turn = phase(f, 16, 44)       # ring turns to face the camera
    grow = phase(f, 30, 50)       # ring widens into the eye's rim
    bezelOut = phase(f, 28, 40)   # the setting sinks away
    travel = phase(f, 32, 52)     # the stone travels to the centre
    iris = [phase(f, 38 + 4 * i, 54 + 4 * i) for i in range(4)]
    spoke = phase(f, 44, 62)
    lids = phase(f, 46, 68)
    pupilIn = phase(f, 40, 56)
    # Tilted back and turning to begin with; facing the camera, signet up, at the end.
    ring.rotation_euler = (math.radians(90 - 14 * (1 - turn)), 0, math.radians(72 * (1 - turn) + 10 * math.sin(f / 7) * (1 - turn)))
    s = 1 + 0.22 * grow
    ring.scale = (s, s, s)
    signet.scale = [max(1e-4, 1 - bezelOut)] * 3
    stonePivot.location = (0, -1.24 * travel, 0.0)
    st = 1 - 0.3 * travel
    stone.scale = (st, st, st)
    for t, k in zip(irisRings, iris):
        v = max(1e-4, k)
        t.scale = (v, v, v)
    spokes.scale = [max(1e-4, spoke)] * 3
    spokes.rotation_euler = (0, 0, math.radians(-40 * (1 - spoke)))
    pupil.scale = [max(1e-4, pupilIn)] * 2 + [1]
    pupilRing.scale = [max(1e-4, pupilIn)] * 3
    for cu in (cuTop, cuBot, cuCrease):
        cu.bevel_factor_start = 0.5 - 0.5 * lids
        cu.bevel_factor_end = 0.5 + 0.5 * lids
    for o in (lidTop, lidBot, creaseTop):
        o.hide_render = lids < 0.01
    for o, v in [(pupil, pupilIn), (pupilRing, pupilIn)] + list(zip(irisRings, iris)):
        o.hide_render = v < 0.01
    for c in spokes.children:
        c.hide_render = spoke < 0.01
    grid.location.z = -0.18 * (f / END)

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

"""Author the nursery in Blender. Dimensions use the cabin's Y-up metres."""

from math import cos, sin, pi, exp
from pathlib import Path
from random import Random
from subprocess import run
from tempfile import TemporaryDirectory

import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
rng = Random(23)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete()


class Batch:
    def __init__(self, name, metal, roughness):
        self.name = name
        self.metal = metal
        self.roughness = roughness
        self.vertices, self.colors, self.faces, self.uv = [], [], [], []
        self.smoothing = []

    def add(self, vertices, faces, color, smooth=False, uv=None, colors=None):
        offset = len(self.vertices)
        self.vertices.extend((x, -z, y) for x, y, z in vertices)
        self.colors.extend(colors if colors is not None else [color] * len(vertices))
        self.faces.extend(tuple(offset + i for i in face) for face in faces)
        self.smoothing.extend([smooth] * len(faces))
        self.uv.extend(uv or [(0, 0)] * len(vertices))

    def finish(self, texture=None, normal=None):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        tint = mesh.color_attributes.new(name="Tint", type="BYTE_COLOR", domain="POINT")
        for value, color in zip(tint.data, self.colors):
            value.color_srgb = (*(channel / 255 for channel in color), 1)
        mat = bpy.data.materials.new(self.name)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Metallic"].default_value = self.metal
        bsdf.inputs["Roughness"].default_value = self.roughness
        if texture:
            uv = mesh.uv_layers.new(name="Blade")
            for loop in mesh.loops:
                uv.data[loop.index].uv = self.uv[loop.vertex_index]
            node = mat.node_tree.nodes.new("ShaderNodeTexImage")
            node.image = texture
            mat.node_tree.links.new(node.outputs["Color"], bsdf.inputs["Base Color"])
        if normal:
            node = mat.node_tree.nodes.new("ShaderNodeTexImage")
            node.image = normal
            node.image.colorspace_settings.name = "Non-Color"
            bump = mat.node_tree.nodes.new("ShaderNodeNormalMap")
            bump.inputs["Strength"].default_value = 0.62
            mat.node_tree.links.new(node.outputs["Color"], bump.inputs["Color"])
            mat.node_tree.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        # Metre-scale box projection for the shared worn paint and sheet finish.
        if self in (paint, metal):
            uv = mesh.uv_layers.new(name="Sheet grain")
            for face in mesh.polygons:
                axes = sorted(sorted(range(3), key=lambda i: abs(face.normal[i]))[:2])
                for k in face.loop_indices:
                    v = mesh.vertices[mesh.loops[k].vertex_index].co
                    uv.data[k].uv = (v[axes[0]] / 0.52, 1 - v[axes[1]] / 0.52)
        mesh.materials.append(mat)
        for poly, smooth in zip(mesh.polygons, self.smoothing):
            poly.use_smooth = smooth


paint = Batch("Enamel and rubber", 0.19, 0.56)
metal = Batch("Galvanized sheet and ferrules", 0.73, 0.4)
lamp = Batch("Tube glass", 0, 0.31)
earth = Batch("Damp growing medium", 0, 0.97)
sage, iron, zinc, copper = (132, 148, 126), (64, 74, 70), (176, 179, 165), (171, 120, 79)
umber, bone = (87, 76, 59), (217, 208, 179)


def loft(batch, rings, color, smooth=False, caps=False):
    count = len(rings[0])
    faces = [
        (j * count + i, j * count + (i + 1) % count, (j + 1) * count + (i + 1) % count, (j + 1) * count + i)
        for j in range(len(rings) - 1)
        for i in range(count)
    ]
    if caps:
        faces.extend(
            [tuple(reversed(range(count))), tuple(range((len(rings) - 1) * count, len(rings) * count))]
        )
    batch.add([p for ring in rings for p in ring], faces, color, smooth)


def rect(x, y, z, w, d, r):
    points = []
    for sx, sz, start in [(1, 1, 0), (-1, 1, pi / 2), (-1, -1, pi), (1, -1, 3 * pi / 2)]:
        for j in range(5):
            a = start + j * pi / 8
            points.append((x + sx * (w / 2 - r) + r * cos(a), y, z + sz * (d / 2 - r) + r * sin(a)))
    return points[::-1]


def pressed(batch, x, z, sections, color):
    loft(batch, [rect(x, y, z, w, d, r) for y, w, d, r in sections], color, caps=True)


def tube(batch, points, radius, color, sides=10):
    path = [Vector(p) for p in points]
    tangent = (path[1] - path[0]).normalized()
    axes = (Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))
    axis = min(axes, key=lambda a: abs(a.dot(tangent)))
    rings = []
    for i, p in enumerate(path):
        tangent = (path[min(i + 1, len(path) - 1)] - path[max(0, i - 1)]).normalized()
        axis = (axis - tangent * axis.dot(tangent)).normalized()
        rings.append(
            [
                p + radius * (axis * cos(2 * pi * j / sides) + tangent.cross(axis) * sin(2 * pi * j / sides))
                for j in range(sides)
            ]
        )
    loft(batch, rings, color, True, True)


def rail(batch, path, section, color):
    # Sheet profile in the Y/Z plane, extruded between the end stations.
    loft(batch, [[(x, y + dy, z + dz) for dy, dz in section] for x, y, z in path], color, caps=True)


def nursery():
    for x in (0.21, 1.92):
        for z in (2.87, 3.38):
            sx = 1 if x < 1 else -1
            sz = 1 if z < 3 else -1
            angle = [(0, 0), (0.045, 0), (0.045, 0.004), (0.004, 0.004), (0.004, 0.042), (0, 0.042)]
            loft(
                paint,
                [[(x + sx * a, y, z + sz * b) for a, b in angle] for y in (0.025, 1.94)],
                sage,
                caps=True,
            )
            pressed(
                metal,
                x,
                z,
                [(0.002, 0.105, 0.10, 0.014), (0.014, 0.105, 0.10, 0.014), (0.02, 0.09, 0.085, 0.012)],
                iron,
            )
    for y in (0.57, 1.22):
        pressed(
            paint,
            1.065,
            3.12,
            [
                (y - 0.052, 1.74, 0.54, 0.018),
                (y - 0.025, 1.78, 0.584, 0.021),
                (y + 0.012, 1.78, 0.584, 0.021),
                (y + 0.017, 1.77, 0.574, 0.018),
            ],
            iron,
        )
        for index, x in enumerate((0.52, 1.06, 1.60)):
            tint = (139, 111, 83) if index == 1 else ((133, 148, 130) if index == 0 else (116, 132, 118))
            # Drawn sheet turns outward at the rim and then back into the tray.
            pressed(
                paint,
                x,
                3.13,
                [
                    (y + 0.018, 0.446, 0.381, 0.027),
                    (y + 0.028, 0.458, 0.393, 0.029),
                    (y + 0.135, 0.503, 0.444, 0.033),
                    (y + 0.137, 0.52, 0.46, 0.037),
                    (y + 0.149, 0.52, 0.46, 0.037),
                    (y + 0.153, 0.507, 0.447, 0.032),
                    (y + 0.139, 0.49, 0.428, 0.031),
                    (y + 0.112, 0.48, 0.418, 0.031),
                ],
                tint,
            )
            # Clumps and pale grit break up the surface even in the harvested patch.
            verts, faces, colors = [], [], []
            for j in range(8):
                for i in range(12):
                    xx = x + (i / 11 - 0.5) * 0.474
                    zz = 3.13 + (j / 7 - 0.5) * 0.412
                    verts.append((xx, y + 0.131 + rng.uniform(-0.006, 0.006), zz))
                    g = rng.randint(-9, 11)
                    colors.append((206 + g, 194 + g, 179 + g))
                    if i and j:
                        p = j * 12 + i
                        faces.append((p, p - 12, p - 13, p - 1))
            soil_uv = [(vx / 1.3, vz / 1.3 + y) for vx, _, vz in verts]
            earth.add(verts, faces, umber, True, soil_uv, colors)
        for x in (0.232, 1.899):
            for h in (y - 0.023, y + 0.062):
                tube(metal, [(x, h, 2.868), (x, h, 2.856)], 0.009, zinc, 8)
        # Suspended lamp trough with porcelain end sockets and a folded lip.
        top = y + 0.586
        rail(
            metal,
            [(0.25, top, 3.13), (1.88, top, 3.13)],
            [
                (-0.043, -0.122),
                (-0.043, -0.132),
                (0.016, -0.094),
                (0.031, -0.068),
                (0.031, 0.068),
                (0.016, 0.094),
                (-0.043, 0.132),
                (-0.043, 0.122),
                (0.024, 0.063),
                (0.024, -0.063),
            ],
            (190, 186, 161),
        )
        for z in (3.079, 3.181):
            tube(lamp, [(0.285, top - 0.024, z), (1.844, top - 0.024, z)], 0.013, (241, 231, 197), 12)
            for x in (0.27, 1.84):
                tube(paint, [(x, top - 0.024, z), (x + 0.022, top - 0.024, z)], 0.019, bone)
        for x in (0.29, 1.84):
            tube(
                metal, [(x, top + 0.024, 3.13), (x, top + 0.065, 3.13), (x, top + 0.066, 3.374)], 0.007, zinc
            )
    for x in (1.45, 1.60):
        for side in (-1, 0, 1):
            tube(
                paint,
                [(x, 1.352, 3.04), (x + side * 0.014, 1.382 + side * 0.004, 3.036)],
                0.004,
                (165, 146, 102),
                7,
            )
    # The seed notice clips to a cross rail between both uprights.
    rail(
        paint,
        [(0.21, 1.914, 2.895), (1.92, 1.914, 2.895)],
        [
            (-0.022, -0.015),
            (0.019, -0.015),
            (0.019, 0.015),
            (0.013, 0.015),
            (0.013, -0.009),
            (-0.022, -0.009),
        ],
        sage,
    )
    for x in (0.77, 1.37):
        tube(metal, [(x, 1.916, 2.873), (x, 1.916, 2.855)], 0.009, zinc, 6)
    # Spring clips hold the two watch markers above the lip of the top trays.
    for x in (0.382, 1.613):
        tube(metal, [(x, 1.352, 2.965), (x, 1.481, 2.965)], 0.0035, zinc, 8)
        rail(
            paint,
            [(x - 0.067, 1.474, 2.964), (x + 0.067, 1.474, 2.964)],
            [(-0.027, -0.004), (0.029, -0.004), (0.029, 0.002), (-0.027, 0.002)],
            bone,
        )
    for index, (left, right) in enumerate(((0.228, 1.066), (1.071, 1.906))):
        rows, cols = 9, 7
        verts, faces = [], []
        for j in range(rows):
            for i in range(cols):
                u = i / (cols - 1)
                v = j / (rows - 1)
                bow = 0.032 * sin(pi * u) * sin(pi * v) + 0.012 * sin(10 * u + 9 * v + index) * sin(pi * v)
                verts.append((left + (right - left) * u, 0.59 + 1.23 * v, 3.425 - bow))
                if i and j:
                    n = j * cols + i
                    faces.append((n, n - cols, n - cols - 1, n - 1))
        metal.add(verts, faces, (171, 173, 159), True)
        for xx in (left + 0.027, right - 0.027):
            for yy in (0.637, 1.769):
                tube(metal, [(xx, yy, 3.425), (xx, yy, 3.417)], 0.016, iron)
                tube(metal, [(xx, yy, 3.418), (xx, yy, 3.414)], 0.007, zinc, 6)
    for x in (0.485, 1.655):
        # Two cradle bands wrap the front of the salvaged reservoir and reach the shelf above.
        rail(
            metal,
            [(x - 0.014, 0.257, 3.123), (x + 0.014, 0.257, 3.123)],
            [
                (-0.168, -0.224),
                (0.137, -0.224),
                (0.175, -0.203),
                (0.175, 0.20),
                (0.168, 0.20),
                (0.168, -0.195),
                (0.132, -0.217),
                (-0.168, -0.217),
            ],
            (136, 134, 110),
        )
    pressed(
        paint,
        1.085,
        3.124,
        [
            (0.076, 1.40, 0.36, 0.04),
            (0.089, 1.478, 0.415, 0.045),
            (0.115, 1.50, 0.438, 0.054),
            (0.389, 1.50, 0.438, 0.054),
            (0.418, 1.476, 0.41, 0.046),
            (0.426, 1.425, 0.38, 0.04),
        ],
        (77, 103, 106),
    )
    for yy in (0.138, 0.353):
        tube(metal, [(0.725, yy, 2.907), (0.725, yy, 2.884)], 0.016, copper, 8)
    tube(paint, [(0.725, 0.138, 2.882), (0.725, 0.352, 2.882)], 0.009, (171, 163, 110))
    tube(paint, [(0.725, 0.138, 2.882), (0.725, 0.229, 2.882)], 0.0095, (96, 119, 111))
    for yy in (0.16, 0.20, 0.24, 0.28, 0.32):
        tube(metal, [(0.746, yy, 2.902), (0.769, yy, 2.902)], 0.0027, bone, 6)
    # Serviceable unions, one short rubber splice and a return pipe clamped to the upright.
    path = [
        (1.74, 0.425, 3.14),
        (1.74, 0.471, 3.14),
        (1.77, 0.491, 3.14),
        (1.934, 0.491, 3.14),
        (1.96, 0.52, 3.14),
        (1.96, 1.44, 3.14),
        (1.93, 1.467, 3.14),
        (1.837, 1.467, 3.14),
    ]
    tube(metal, path, 0.0135, copper)
    tube(paint, [(1.96, 0.762, 3.14), (1.96, 0.872, 3.14)], 0.021, (69, 67, 60))
    for yy in (0.775, 0.859):
        tube(metal, [(1.96, yy, 3.14), (1.96, yy + 0.009, 3.14)], 0.022, zinc)
    for yy in (0.516, 1.20):
        tube(metal, [(1.96, yy, 3.14), (1.96, yy + 0.025, 3.14)], 0.024, (165, 142, 93), 6)
    for y in (0.57, 1.22):
        pressed(
            paint,
            0.215,
            2.901,
            [
                (y + 0.281, 0.083, 0.067, 0.009),
                (y + 0.286, 0.088, 0.07, 0.008),
                (y + 0.394, 0.088, 0.07, 0.008),
                (y + 0.400, 0.08, 0.062, 0.009),
            ],
            iron,
        )
        tube(metal, [(0.215, y + 0.342, 2.868), (0.215, y + 0.342, 2.858)], 0.019, (167, 145, 96), 10)
        tube(paint, [(0.215, y + 0.342, 2.858), (0.215, y + 0.352, 2.846)], 0.009, (166, 108, 75))
        tube(
            paint,
            [
                (0.25, y + 0.55, 3.13),
                (0.206, y + 0.53, 3.12),
                (0.193, y + 0.455, 3.10),
                (0.196, y + 0.37, 3.05),
                (0.217, y + 0.348, 2.898),
            ],
            0.007,
            (75, 72, 65),
        )


def leaf_texture():
    # Heights across the blade. Side veins fork toward the margin and fade near the tip.
    v, u = np.mgrid[0:256, 0:128]
    u = (u + 0.5) / 64 - 1
    v = (v + 0.5) / 256
    a = np.abs(u)
    rng_np = np.random.default_rng(58)
    phase = 8.4 * (v - 0.145 * a**0.82 - 0.018 * np.sin(8 * v + u))
    rib = np.exp(-((np.sin(pi * phase) / (0.098 + 0.037 * (1 - a))) ** 2)) * (1 - a**2)
    secondary = np.exp(-((np.sin(pi * (2.1 * phase - 0.41 * a)) / 0.17) ** 2)) * a * (1 - a)
    mid = np.exp(-((u / (0.016 + 0.038 * (1 - v))) ** 2))
    mottling = 0.05 * np.sin(32 * v + 14 * u) * np.cos(27 * u - 11 * v) + 0.022 * rng_np.normal(size=v.shape)
    field = np.stack(
        [0.63 + (0.21 * mid + 0.10 * rib), 0.76 + 0.17 * mid + 0.071 * rib, 0.53 + 0.31 * mid + 0.09 * rib],
        axis=2,
    )
    field += (mottling + secondary * 0.13)[:, :, None]
    image = bpy.data.images.new("Leaf tissue", width=128, height=256, alpha=False)
    # Blender image pixels expect linear RGB.
    color = np.clip(field, 0, 1) ** 2.2
    pixels = np.concatenate((color, np.ones((*v.shape, 1))), axis=2).astype(np.float32)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    return image


def blade(batch, origin, angle, height, reach, width, pigment, phase, outline=None):
    chard = outline is not None
    rows = 10 if chard else 5
    across = (-1, -0.31, 0, 0.31, 1) if chard else (-1, 0, 1)
    verts, faces, uv, colors = [], [], [], []
    for j in range(rows + 1):
        t = j / rows
        envelope = sin(pi * t) ** (0.68 if chard else 0.58)
        shape = (0.53 + 0.68 * t) if chard else (0.39 + 1.1 * t)
        if chard:
            lo, hi, v = outline[j]
        for i, s in enumerate(across):
            frill = sin(phase + 24 * t + 1.1 * s)
            edge = abs(s)
            w = s * width * (0.018 + envelope * shape * (1 + edge * (0.15 if chard else 0.055) * frill))
            if chard:
                u = lo + (s + 1) * 0.5 * (hi - lo)
                w = (u - 0.493) * 2 * width
            forward = reach * (0.46 * t + 0.54 * t * t) + edge**2 * width * 0.25 * envelope
            y = (
                height * t
                + (height * 0.14 if chard else height * 0.10) * sin(pi * t)
                + width * envelope**1.6 * (0.19 * edge**1.7 + 0.13 * edge * frill)
            )
            y += width * 0.09 * exp(-((s / 0.07) ** 2)) * envelope
            w += width * 0.19 * t * t * sin(phase)
            verts.append(
                (
                    origin[0] + w * cos(angle) + forward * sin(angle),
                    origin[1] + y,
                    origin[2] - w * sin(angle) + forward * cos(angle),
                )
            )
            uv.append((u, v) if chard else ((s + 1) / 2, t))
            # Thick, pale petiole continues into a narrow contrasting midrib.
            weight = (1 - t) ** 0.72 * exp(-((s / 0.14) ** 2))
            colors.append(
                tuple(round(c * (1 - weight) + p * weight) for c, p in zip(pigment, (200, 171, 123)))
            )
            if i and j:
                n = len(verts) - 1
                faces.append((n, n - 1, n - len(across) - 1, n - len(across)))
    batch.add(verts, faces, pigment, True, uv, colors)


def crops():
    tissue = leaf_texture()
    specimen = bpy.data.images.load(str(ROOT / "art/nursery/chard.webp"))
    # Sample the opaque scan across the blade. Its wavering real outline is
    # the mesh boundary, so the GPU has no overlapping alpha cards to sort.
    w, h = specimen.size
    pixels = np.empty(w * h * 4, dtype=np.float32)
    specimen.pixels.foreach_get(pixels)
    mask = pixels.reshape(h, w, 4)[:, :, 3] > 0.85
    ys = np.flatnonzero(mask.any(axis=1))
    outline = []
    for y in np.linspace(ys[0] + 1, ys[-1] - 1, 11).astype(int):
        xs = np.flatnonzero(mask[y])
        outline.append(((xs[0] + 1.5) / w, (xs[-1] - 0.5) / w, (y + 0.5) / h))
    chard = Batch("Chard", 0, 0.55)
    for n in range(6):
        a = n * 2.399 + 0.3
        h = 0.045 + 0.116 * (n / 5)
        reach = 0.136 - 0.083 * (n / 5)
        root = (0.023 * sin(a), 0.032 + 0.025 * (n / 5), 0.023 * cos(a))
        stem_start = len(chard.uv)
        tube(chard, [(0, 0, 0), root], 0.004, (245, 231, 197), 6)
        petiole_u = (outline[0][0] + outline[0][1]) / 2
        chard.uv[stem_start:] = [(petiole_u, outline[0][2] + .03)] * (len(chard.uv) - stem_start)
        blade(
            chard,
            root,
            a,
            h,
            reach,
            0.047 + 0.018 * (1 - n / 5),
            [(240, 245, 213), (253, 249, 225), (227, 240, 219)][n % 3],
            n * 0.97,
            outline,
        )
    chard.finish(specimen)
    cress = Batch("Cress", 0, 0.64)
    for n in range(4):
        a = n * 2.399
        h = 0.064 + 0.032 * (n % 3) / 2
        end = (0.049 * sin(a), h, 0.049 * cos(a))
        tube(cress, [(0, 0, 0), end], 0.0019, (164, 175, 108), 6)
        for pair, t in enumerate((0.43, 0.70, 0.91)):
            start = tuple(v * t for v in end)
            for side in (-1, 1):
                blade(
                    cress,
                    start,
                    a + side * (1.18 - 0.18 * pair),
                    0.015,
                    0.027 - 0.003 * pair,
                    0.014,
                    (155, 183, 107),
                    a,
                    None,
                )
        blade(cress, end, a, 0.013, 0.021, 0.013, (169, 186, 111), a)
    cress.finish(tissue)


nursery()
for batch in (paint, metal, lamp):
    batch.finish()
soil_color = bpy.data.images.load(str(ROOT / "art/nursery/soil-color.webp"))
soil_normal = bpy.data.images.load(str(ROOT / "art/nursery/soil-normal.webp"))
earth.finish(soil_color, soil_normal)
crops()
# Templates share the cabin origin; the renderer instances them at each planting.
with TemporaryDirectory() as temp:
    raw = Path(temp) / "nursery.glb"
    packed = Path(temp) / "tissue.glb"
    bpy.ops.export_scene.gltf(filepath=str(raw), export_vertex_color="ACTIVE", export_animations=False)
    cli = str(ROOT / "node_modules/@gltf-transform/cli/bin/cli.js")
    run(["node", cli, "webp", str(raw), str(packed), "--quality", "84"], check=True)
    run(
        ["node", cli, "meshopt", str(packed), str(ROOT / "public/models/nursery.glb"), "--level", "high"],
        check=True,
    )

"""Build the No. 23 wheelhouse and galley fittings with Blender in background mode.

Dimensions and placements use the cabin's X,Y(up),Z grid in metres. Each bay
exports material batches with metre-scaled UVs and lightweight vertex tint.
"""

from math import cos, pi, sin
from pathlib import Path
from subprocess import run
import sys
from tempfile import TemporaryDirectory

import bpy
from mathutils import Vector

STEEL = "#71807a"
IRON = "#434943"
BRASS = "#b6a277"
CREAM = "#dbceab"
DARK = "#333a39"
ENAMEL = "#728e89"
PAPER = "#dacba2"
WEB = "#c09765"


# Distinct real-world finishes on the parts that dominate the station cameras.
PAINT = {
    "Pressed removable lid",
    "Hob body",
    "Wipe-clean lining",
    "Stamped lining panel",
    "Hob splashback",
    "Cast burner",
    "Domed lid",
    "Kettle body",
    "Drawn spout",
    "Pressed frying pan",
    "Seat back pressing",
    "Folding radio shelf",
}
LEATHER = {"Mess cushion", "Mess bolster", "Mess welt", "Seat cushion", "Back pad", "Hide rain flap", "Seat welt"}


def part(name, rings, color, smooth=False, tile=(0, 1), cap=True, ring_colors=None):
    """Loft matching closed rings. End caps can be omitted on hollow sheet profiles."""
    count = len(rings[0])
    verts = [Vector((x, -z, y)) for ring in rings for x, y, z in ring]
    faces = [
        (j * count + i, j * count + (i + 1) % count, (j + 1) * count + (i + 1) % count, (j + 1) * count + i)
        for j in range(len(rings) - 1)
        for i in range(count)
    ]
    if cap:
        faces += [tuple(reversed(range(count))), tuple(range(len(verts) - count, len(verts)))]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    finish = "enamel" if name in PAINT else "upholstery" if name in LEATHER else "hardware"
    if name in {"Spun stainless wash bowl", "Waste ferrule", "Swaged drainer rib", "Bent water spout",
                "Spoon bowl", "Spoon shank", "Hanging eye"}:
        finish = "stainless"
    obj["finish"] = finish
    paint = mesh.color_attributes.new(name="COLOR_0", type="BYTE_COLOR", domain="POINT")
    rgb = tuple(int(color[i : i + 2], 16) / 255 for i in (1, 3, 5))
    for i, p in enumerate(paint.data):
        if ring_colors:
            tint = ring_colors[i // count]
            rgb = tuple(int(tint[k:k + 2], 16) / 255 for k in (1, 3, 5))
        p.color_srgb = (*rgb, 1)
    uv = mesh.uv_layers.new(name="Cabin finishes")
    mins = [min(v[d] for v in verts) for d in range(3)]
    span = max(0.38, *(max(v[d] for v in verts) - mins[d] for d in range(3)))
    for face in mesh.polygons:
        face.use_smooth = smooth and len(face.vertices) == 4
        axis = sorted(range(3), key=lambda i: abs(face.normal[i]))[:2]
        axis.sort()
        for k in face.loop_indices:
            v = verts[mesh.loops[k].vertex_index]
            u, t = [0.5 * tile[j] + (8 + 496 * (v[d] - mins[d]) / span) / 1024 for j, d in enumerate(axis)]
            # The glTF exporter inverts V. The shared Three canvas atlas uses flipY.
            if finish == "hardware":
                uv.data[k].uv = (u, 1 - t)
            else:
                # World-size box projection keeps scratches and leather grain at the
                # same scale on the face, lip and bevel. Blender inverts V on export.
                repeat = 0.40 if finish == "upholstery" else 0.46
                uv.data[k].uv = (v[axis[0]] / repeat, 1 - v[axis[1]] / repeat)


def rounded(x, z, w, d, r):
    points = []
    for cx, cz, phase in [(1, 1, 0), (-1, 1, pi / 2), (-1, -1, pi), (1, -1, 3 * pi / 2)]:
        for i in range(4):
            a = phase + i * pi / 6
            points.append((x + cx * (w / 2 - r) + r * cos(a), z + cz * (d / 2 - r) + r * sin(a)))
    return points[::-1]


def press(name, x, z, profile, color):
    rings = [[(px, y, pz) for px, pz in rounded(x, z, w, d, r)] for y, w, d, r in profile]
    part(name, rings, color)


def turned(name, x, z, profile, color, n=28):
    rings = [
        [(x + r * cos(-i * 2 * pi / n), y, z + r * sin(-i * 2 * pi / n)) for i in range(n)]
        for y, r in profile
    ]
    part(name, rings, color, True)


def tube(name, path, radii, color, n=10, cap=True):
    path = [Vector(p) for p in path]
    if isinstance(radii, (int, float)):
        radii = [radii] * len(path)
    forward = (path[1] - path[0]).normalized()
    axis = min([Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))], key=lambda v: abs(v.dot(forward)))
    rings = []
    for i, (p, r) in enumerate(zip(path, radii)):
        tangent = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        axis = (axis - tangent * axis.dot(tangent)).normalized()
        b = tangent.cross(axis)
        rings.append([p + r * (axis * cos(2 * pi * j / n) + b * sin(2 * pi * j / n)) for j in range(n)])
    part(name, rings, color, True, cap=cap)


def wheelhouse():
    for z in [1.45, 2.48]:
        # Tapered stamped shell and a separate pad over its rolled edge. The
        # back narrows at the shoulders and follows the driver's lumbar curve.
        back = [
            (0.55, 0.34, -2.855),
            (0.59, 0.445, -2.84),
            (0.72, 0.475, -2.813),
            (0.96, 0.478, -2.792),
            (1.10, 0.456, -2.78),
            (1.163, 0.405, -2.779),
            (1.18, 0.33, -2.78),
        ]

        def seat_loft(label, sections, depth, colour, center=z):
            rings = []
            for y, width, cx in sections:
                rings.append(
                    [(px, y, pz) for px, pz in rounded(cx, center, depth, width, min(0.041, depth * 0.39))]
                )
            part(label, rings, colour, True)

        seat_loft("Seat back pressing", [(y, w + 0.017, cx + 0.024) for y, w, cx in back], 0.087, "#7b9088")
        seat_loft("Back pad", [(y + 0.008, w, cx - 0.026) for y, w, cx in back], 0.132, "#f0ddc5")
        back_edge = [(cx - 0.005, y, z - w / 2) for y, w, cx in back]
        back_edge += [(-2.785, 1.184, z), *[(cx - 0.005, y, z + w / 2) for y, w, cx in reversed(back)]]
        tube("Seat welt", back_edge, 0.006, "#c6ae97", 8)
        # A concave upper perimeter and low front lip rather than a cuboid seat.
        press(
            "Seat cushion",
            -3.078,
            z,
            [
                (0.492, 0.43, 0.41, 0.065),
                (0.50, 0.505, 0.483, 0.069),
                (0.525, 0.551, 0.511, 0.073),
                (0.565, 0.565, 0.515, 0.074),
                (0.601, 0.54, 0.501, 0.07),
                (0.616, 0.489, 0.462, 0.066),
                (0.611, 0.373, 0.356, 0.062),
            ],
            "#e4cbb8",
        )
        ring = rounded(-3.078, z, 0.559, 0.511, 0.074)
        tube("Seat welt", [(px, 0.565, pz) for px, pz in ring + [ring[0]]], 0.0045, "#c6ae97", 6)
        for side in [-1, 1]:
            tube(
                "Pan shoulder rivet",
                [(-2.725, 0.996, z + side * 0.164), (-2.72, 0.996, z + side * 0.164)],
                0.009,
                BRASS,
                12,
            )
        # A rolled top flange and three stiffening ribs on the exposed seat shell.
        for off in [-0.125, 0, 0.125]:
            tube(
                "Swaged seat rib",
                [
                    (-2.737, 0.638, z + off),
                    (-2.73, 0.69, z + off),
                    (-2.715, 0.96, z + off),
                    (-2.714, 1.061, z + off),
                    (-2.72, 1.082, z + off),
                ],
                0.0055,
                ENAMEL,
                8,
            )
    # Stamped access covers: a rolled outer flange, sloping draw and a recessed centre.
    for i, z in enumerate([1.13, 1.76, 2.4]):
        press("Gasket", -3.925, z, [(1.06, 0.47, 0.59, 0.036), (1.075, 0.47, 0.59, 0.036)], DARK)
        press(
            "Pressed removable lid",
            -3.925,
            z,
            [
                (1.075, 0.465, 0.585, 0.037),
                (1.083, 0.465, 0.585, 0.037),
                (1.087, 0.421, 0.544, 0.046),
                (1.104, 0.388, 0.507, 0.055),
                (1.104, 0.344, 0.462, 0.052),
                (1.093, 0.323, 0.442, 0.05),
            ],
            ["#9baba8", "#aabaaf", "#9ca9a3"][i],
        )
        x = -3.88
        tube(
            "Lift handle",
            [
                (x, 1.094, z - 0.065),
                (x, 1.121, z - 0.065),
                (x, 1.136, z - 0.052),
                (x, 1.136, z + 0.052),
                (x, 1.121, z + 0.065),
                (x, 1.094, z + 0.065),
            ],
            0.007,
            IRON,
        )
    # Piano hinge and releasable side stays carry the radio from the windshield
    # sill. The lid handle has 94mm of free space and the shelf folds up for service.
    press(
        "Folding radio shelf",
        -3.985,
        1.78,
        [(1.23, 0.388, 0.476, 0.017), (1.246, 0.388, 0.476, 0.017)],
        ENAMEL,
    )
    for z in [1.56, 1.99]:
        tube("Rear jamb mounting pad", [(-4.178, 1.129, z), (-4.156, 1.129, z)], 0.027, IRON, 12)
        tube(
            "Folding shelf stay", [(-4.159, 1.129, z), (-3.974, 1.188, z), (-3.818, 1.23, z)], 0.012, STEEL, 8
        )
        tube(
            "Removable clevis pin", [(-3.974, 1.188, z - 0.017), (-3.974, 1.188, z + 0.017)], 0.015, BRASS, 10
        )
    tube("Continuous shelf hinge", [(-4.169, 1.244, 1.533), (-4.169, 1.244, 2.025)], 0.012, IRON, 12)
    # Sill-mounted chart easel. A thumbwheel and captive pin release its left cheek.
    for z in [2.22, 2.91]:
        part(
            "Folding easel cheek",
            [[(-4.19, 1.088, d), (-4.16, 1.088, d), (-4.145, 1.454, d)] for d in [z - 0.01, z + 0.01]],
            ENAMEL,
        )
        tube("Easel pivot", [(-4.165, 1.125, z - 0.017), (-4.165, 1.125, z + 0.017)], 0.019, BRASS)

    def board(u, v, n=0):
        return (-4.072 - 0.342 * v + 0.940 * n, 1.31 + 0.940 * v + 0.342 * n, 2.565 - u)

    part(
        "Phenolic map board",
        [
            [board(u, v, n) for u, v in [(-0.35, -0.201), (0.35, -0.201), (0.35, 0.201), (-0.35, 0.201)]]
            for n in [-0.016, 0]
        ],
        "#916d4c",
    )
    for v in [-0.18, 0.18]:
        tube("Chart spindle", [board(-0.342, v, 0.017), board(0.342, v, 0.017)], 0.015, PAPER, 16)
        tube("Knurled spool knob", [board(0.344, v, 0.017), board(0.368, v, 0.017)], 0.021, IRON, 12)
    # Bellows-sided courier satchel. Its flap bulges over two folded survey sheets.
    z = 2.48

    def bag(name, outline, sections, color, tile):
        part(
            name,
            [
                [(x, base + (y - 0.95) * scale, z + u * width) for u, y in outline]
                for x, base, scale, width in sections
            ],
            color,
            tile=tile,
        )

    body = [
        (-0.193, 1.08),
        (0.187, 1.075),
        (0.209, 0.982),
        (0.2, 0.827),
        (0.182, 0.802),
        (-0.175, 0.807),
        (-0.203, 0.833),
        (-0.209, 0.994),
    ]
    bag(
        "Canvas gusset",
        body,
        [(-2.757, 0.951, 1, 0.96), (-2.702, 0.957, 1.05, 1), (-2.647, 0.95, 1, 0.98)],
        "#99a18b",
        (1, 1),
    )
    flap = [
        (-0.198, 1.088),
        (0.182, 1.082),
        (0.201, 1.044),
        (0.193, 0.968),
        (0.16, 0.942),
        (0.047, 0.934),
        (-0.135, 0.951),
        (-0.193, 0.969),
    ]
    bag(
        "Hide rain flap",
        flap,
        [(-2.727, 0.961, 0.96, 0.99), (-2.655, 0.959, 1, 1), (-2.636, 0.947, 1, 0.985)],
        "#aa815e",
        (1, 0),
    )
    for u in [-0.122, 0.116]:
        # Straps follow the fold; a narrow loose tongue emerges below the brass keeper.
        for h, x, length in [(1.014, -2.63, 0.072), (0.95, -2.626, 0.061), (0.891, -2.635, 0.068)]:
            strap = [
                (u - 0.0125, h + length / 2),
                (u + 0.0125, h + length / 2),
                (u + 0.0125, h - length / 2),
                (u - 0.0125, h - length / 2),
            ]
            bag("25mm webbing", strap, [(x, 0.95, 1, 1), (x + 0.005, 0.95, 1, 1)], WEB, (1, 1))
        tube(
            "Brass buckle",
            [
                (-2.618, 0.953, z + u - 0.018),
                (-2.618, 0.953, z + u + 0.018),
                (-2.618, 0.929, z + u + 0.018),
                (-2.618, 0.929, z + u - 0.018),
                (-2.618, 0.953, z + u - 0.018),
            ],
            0.0032,
            BRASS,
            6,
        )
    # A blue linen-backed chart is folded into the seat pocket with its corners exposed.
    for offset, tint in [(0, "#86a4a0"), (0.005, PAPER)]:
        pts = [(-0.164, 1.073), (0.003, 1.066), (-0.012, 1.157), (-0.17, 1.134)]
        bag("Folded chart", pts, [(-2.731 + offset, 0.95, 1, 1), (-2.728 + offset, 0.95, 1, 1)], tint, (1, 1))


def hanging_spoons():
    # The screw enters the shelf at 1.602 m. Its hook passes through the
    # stamped eye, with the spoon resting on the wire at the top of the hole.
    z = 3.321
    for x, cy, width, height in [(-.624, 1.421, .022, .034), (-.536, 1.413, .021, .037),
                                  (-.453, 1.438, .016, .025)]:
        tube("Shelf hook", [(x, 1.605, z+.017), (x, 1.571, z+.017),
                            (x, 1.558, z+.011), (x, 1.557, z-.005),
                            (x, 1.565, z-.013)], .0027, BRASS, 8)
        eye_y = 1.551
        eye = [(x+.010*cos(2*pi*j/20), eye_y+.011*sin(2*pi*j/20), z) for j in range(21)]
        tube("Hanging eye", eye, .0025, "#b9c3bd", 8, False)
        # The neck laps the back of the rim. There is no rod inside the bowl.
        part("Spoon shank", [[(x+dx, y, depth+dz) for dx,dz in
                              [(-w,-.0011),(-w,.0011),(w,.0011),(w,-.0011)]]
                             for y,w,depth in [(cy+height-.002,.004,z+.0015),
                                               (cy+height+.012,.0038,z+.003),
                                               (1.516,.0058,z),(eye_y-.009,.005,z)]], "#bac5bf")
        rings = []
        for radius, inset in [(.045,.010),(.48,.008),(.83,.004),(1,0),
                              (1,.0012),(.83,.0052),(.48,.0092),(.045,.0112)]:
            ring = []
            for j in range(24):
                a = 2*pi*j/24
                ring.append((x + width*radius*cos(a)*(1-.16*sin(a)),
                             cy + height*radius*sin(a), z+inset))
            rings.append(ring)
        part("Spoon bowl", rings, "#c0c8c3", smooth=True)


def kettle(k,z):
    # Raised shoulder and dark rolled bead catch the light separately from the lid.
    turned(
        "Kettle body",
        k,
        z,
        [
            (1.201, 0.083),
            (1.207, 0.106),
            (1.223, 0.118),
            (1.245, 0.126),
            (1.325, 0.125),
            (1.356, 0.118),
            (1.383, 0.094),
            (1.393, 0.076),
            (1.398, 0.076),
        ],
        "#be8150",
        32,
    )
    turned(
        "Rolled black enamel lip", k, z, [(1.393, 0.073), (1.395, 0.079), (1.401, 0.08), (1.404, 0.075)], IRON
    )
    turned("Domed lid", k, z, [(1.402, 0.076), (1.411, 0.066), (1.418, 0.047), (1.421, 0.019)], "#c69965")
    turned("Bakelite lid pull", k, z, [(1.421, 0.01), (1.43, 0.01), (1.434, 0.021), (1.445, 0.019)], DARK, 16)
    # The spout sweeps outward, then flares to an open mouth.
    path = [
        (k - 0.096, 1.262, z),
        (k - 0.139, 1.28, z),
        (k - 0.163, 1.31, z),
        (k - 0.178, 1.35, z),
        (k - 0.191, 1.374, z),
        (k - 0.201, 1.381, z),
    ]
    tube("Drawn spout", path, [0.039, 0.036, 0.028, 0.020, 0.019, 0.024], "#be8150", 18, False)
    tube("Spout throat", [path[-2], path[-1]], [0.015, 0.019], DARK, 18, False)
    for s in [-1, 1]:
        px = k + s * 0.113
        tube("Riveted bail lug", [(px, 1.327, z), (px + s * 0.008, 1.327, z)], 0.018, IRON, 14)
    arc = [
        (k + 0.122 * cos(i * pi / 16), 1.327 + 0.205 * sin(i * pi / 16), z + 0.023 * sin(i * pi / 16))
        for i in range(17)
    ]
    tube("Wire bail", arc, 0.006, STEEL)
    tube("Turned wooden handgrip", arc[6:11], [0.011, 0.016, 0.017, 0.016, 0.011], "#76523a", 12)
    turned("Kettle lining", k, z, [(1.253, 0.1263), (1.257, 0.1263)], "#c7aa78", 32)


def galley():
    hanging_spoons()
    x, z = -0.39, 3.16
    # A compact spirit/gas range with a formed pan, black trivet and guard rail.
    press(
        "Hob body",
        x,
        z,
        [
            (1.042, 0.625, 0.46, 0.036),
            (1.062, 0.652, 0.478, 0.04),
            (1.139, 0.652, 0.478, 0.04),
            (1.16, 0.673, 0.49, 0.04),
            (1.168, 0.673, 0.49, 0.04),
            (1.17, 0.624, 0.444, 0.035),
        ],
        CREAM,
    )
    # A folded and hemmed splash guard sits within the open hob lid. Its side
    # returns taper to the rear deck; it can fold flush over the burners in transit.
    silhouette = [
        (-0.312, 0),
        (0.312, 0),
        (0.312, 0.169),
        (0.304, 0.192),
        (0.281, 0.202),
        (-0.281, 0.202),
        (-0.304, 0.192),
        (-0.312, 0.169),
    ]
    part(
        "Hob splashback",
        [[(x + u, 1.166 + h, 3.398 + (h * 0.07) + dz) for u, h in silhouette] for dz in [0, 0.009]],
        "#89a09c",
    )
    for dx in [-0.297, 0.297]:
        part(
            "Splash guard return",
            [
                [
                    (x + dx + off, 1.166, 3.281),
                    (x + dx + off, 1.166, 3.4),
                    (x + dx + off, 1.339, 3.412),
                    (x + dx + off, 1.333, 3.39),
                ]
                for off in [0, 0.005]
            ],
            STEEL,
        )
    for offset in [-0.26, -0.202, 0.202, 0.26]:
        tube(
            "Guard hinge barrel",
            [(x + offset - 0.024, 1.173, 3.395), (x + offset + 0.024, 1.173, 3.395)],
            0.01,
            IRON,
            12,
        )
    for h in [0.052, 0.142]:
        tube(
            "Guard pressing",
            [
                (x - 0.254, 1.166 + h, 3.398),
                (x - 0.23, 1.166 + h + 0.009, 3.397),
                (x + 0.23, 1.166 + h + 0.009, 3.397),
                (x + 0.254, 1.166 + h, 3.398),
            ],
            0.0035,
            STEEL,
            8,
        )
    # Porcelain scale inserts on the front and a pressed drip tray below both burners.
    press(
        "Spill tray",
        x,
        z,
        [(1.171, 0.569, 0.318, 0.05), (1.176, 0.574, 0.323, 0.049), (1.177, 0.557, 0.306, 0.05)],
        "#687774",
    )
    for bx in [x - 0.144, x + 0.143]:
        turned("Cast burner", bx, z, [(1.171, 0.087), (1.179, 0.087), (1.184, 0.071), (1.192, 0.069)], DARK)
        for i in range(4):
            a = i * pi / 2
            tube(
                "Pot support",
                [
                    (bx + cos(a) * r, y, z + sin(a) * r)
                    for r, y in [(0.092, 1.171), (0.092, 1.199), (0.049, 1.199)]
                ],
                0.006,
                IRON,
                6,
            )
        tube("Control", [(bx, 1.103, 2.92), (bx, 1.103, 2.897)], 0.029, IRON, 14)
        tube("Ivory indicator", [(bx, 1.114, 2.894), (bx + 0.004, 1.124, 2.894)], 0.003, CREAM, 6)
    for px in [x - 0.29, x + 0.29]:
        for pz in [2.957, 3.364]:
            turned("Fiddle socket", px, pz, [(1.172, 0.016), (1.184, 0.015), (1.188, 0.009)], BRASS, 12)
    for pz in [2.957, 3.364]:
        tube(
            "Retaining fiddle",
            [
                (x - 0.29, 1.183, pz),
                (x - 0.29, 1.224, pz),
                (x - 0.278, 1.235, pz),
                (x + 0.278, 1.235, pz),
                (x + 0.29, 1.224, pz),
                (x + 0.29, 1.183, pz),
            ],
            0.0065,
            STEEL,
        )
    kettle(x + 0.11,z)
    # A shallow frying pan hangs by its folding wire handle on the wall alongside the stove.
    px = -1.815
    ys = [
        (3.382, 0.066),
        (3.37, 0.076),
        (3.35, 0.099),
        (3.344, 0.107),
        (3.338, 0.107),
        (3.34, 0.10),
        (3.357, 0.077),
        (3.363, 0.06),
    ]
    rings = [
        [(px + r * cos(i * 2 * pi / 28), 1.407 + r * sin(i * 2 * pi / 28), d) for i in range(28)]
        for d, r in ys
    ]
    part("Pressed frying pan", rings, "#617b7e", True)
    tube(
        "Folding wire handle",
        [
            (px - 0.026, 1.495, 3.349),
            (px - 0.019, 1.551, 3.353),
            (px - 0.016, 1.578, 3.36),
            (px, 1.586, 3.36),
            (px + 0.016, 1.578, 3.36),
            (px + 0.019, 1.551, 3.353),
            (px + 0.026, 1.495, 3.349),
        ],
        0.004,
        STEEL,
    )
    tube("Pan peg", [(px, 1.566, 3.446), (px, 1.566, 3.35), (px, 1.586, 3.344)], 0.006, BRASS)

    # The loaf rests on the cutting board. Its saved heel lies cut-face up.
    crumb = [
        (-0.071, 0),
        (0.064, 0),
        (0.074, 0.019),
        (0.071, 0.046),
        (0.06, 0.068),
        (0.036, 0.084),
        (-0.009, 0.089),
        (-0.047, 0.08),
        (-0.066, 0.062),
        (-0.076, 0.036),
    ]

    board_top = 1.0615

    def loaf_ring(cx, scale):
        return [(cx, board_top + h * scale, 3.235 + dz * scale) for dz, h in crumb]

    def heel_ring(y, scale):
        return [(-1.176 + h * scale, y, 3.235 + dz * scale) for dz, h in crumb]

    part(
        "Rye loaf brown crust",
        [
            loaf_ring(cx, k)
            for cx, k in [(-1.063, 1), (-1.048, 1.02), (-0.967, 1.04), (-0.929, 0.92), (-0.916, 0.71)]
        ],
        "#ac7142",
        True,
        tile=(1, 0),
    )
    part("Fresh rye crumb", [loaf_ring(-1.064, 0.94), loaf_ring(-1.065, 0.94)], "#e0b789", tile=(1, 1))
    heel_top = board_top + .016
    part("Saved heel", [heel_ring(board_top, .81), heel_ring(heel_top, .92)], "#ad774e", tile=(1, 0))
    part("Heel crumb", [heel_ring(heel_top + .0003, .84), heel_ring(heel_top + .001, .84)],
         "#d7b182", tile=(1, 1))
    for dz, h, r in [
            (-0.025, 0.038, 0.003),
            (0.044, 0.026, 0.002),
            (0.013, 0.054, 0.004),
            (-0.033, 0.057, 0.002),
            (0.01, 0.023, 0.002),
            (-0.045, 0.026, 0.003),
    ]:
        tube("Crumb pore", [(-1.065, board_top + h, 3.235 + dz),
                            (-1.0658, board_top + h, 3.235 + dz)], r, "#956c4c", 6)
        turned("Heel pore", -1.176 + h*.84, 3.235 + dz*.84,
               [(heel_top+.001, r), (heel_top+.0015, r)], "#956c4c", 6)
    # Hemmed enamel lining behind the wet counter. Each shallow pressing
    # stiffens the thin sheet and gives the inventory cards a flat mounting pad.
    section = [(1.038,3.402),(1.040,3.392),(1.047,3.392),(1.047,3.413),
               (1.052,3.422),(1.060,3.426),(1.516,3.426),(1.526,3.428),
               (1.530,3.435),(1.530,3.444),(1.038,3.444)]
    part("Wipe-clean lining", [[(x,h,z) for h,z in section] for x in (-1.92,-.646)], "#9fb5a2")
    for x, width in [(-1.577,.639),(-.959,.563)]:
        rings = []
        for z, inset in [(3.427,0),(3.424,0),(3.419,.005),(3.417,.012),(3.417,.018),(3.421,.025)]:
            rings.append([(px,py,z) for px,py in rounded(x,1.282,width-inset*2,.424-inset*2,.033)])
        part("Stamped lining panel", rings, "#aebfaa", True)
    # Tin splice at the vertical split, sealed with two folded edges. One
    # fastener has been replaced with a wider brass cup washer.
    part("Folded splice", [[(-1.254+dx,h,z) for dx,z in
         [(-.010,3.427),(-.010,3.422),(-.007,3.419),(.006,3.419),(.010,3.424),(.010,3.427)]]
         for h in [1.057,1.519]], "#849489")
    for x in [-1.904,-1.254,-.661]:
        for y in [1.063,1.501]:
            repair = x == -1.254 and y < 1.1
            tube("Cup washer", [(x,y,3.419),(x,y,3.415)], .012 if repair else .007,
                 BRASS if repair else STEEL, 12)
            tube("Raised screw", [(x,y,3.416),(x,y,3.412)], .005, "#abae9e", 10)
            tube("Screw slot", [(x-.003,y-.001,3.4115),(x+.003,y+.001,3.4115)], .0008, DARK, 4)

    # Spun deck flange, cast hot-water cock, gland nut and a four-lobed wheel.
    # The union below the swan neck can be undone without removing the sink.
    tx, tz = -1.66, 3.347
    turned("Deck flange", tx, tz, [(1.047, 0.037), (1.056, 0.038), (1.061, 0.034), (1.067, 0.021)], BRASS, 20)
    turned(
        "Tap barrel",
        tx,
        tz,
        [
            (1.063, 0.018),
            (1.076, 0.024),
            (1.107, 0.025),
            (1.121, 0.021),
            (1.165, 0.018),
            (1.18, 0.024),
            (1.188, 0.021),
        ],
        "#899588",
        18,
    )
    turned("Hex union", tx, tz, [(1.153, 0.025), (1.169, 0.025)], BRASS, 6)
    tube(
        "Bent water spout",
        [
            (tx, 1.18, tz),
            (tx, 1.234, tz),
            (tx + 0.007, 1.254, tz - 0.007),
            (tx + 0.023, 1.271, tz - 0.029),
            (tx + 0.048, 1.277, tz - 0.059),
            (tx + 0.093, 1.273, tz - 0.115),
            (tx + 0.113, 1.262, tz - 0.14),
            (tx + 0.122, 1.244, tz - 0.152),
            (tx + 0.125, 1.218, tz - 0.156),
        ],
        0.012,
        "#acb7aa",
        14,
    )
    turned(
        "Spout collar", tx + 0.125, tz - 0.156, [(1.208, 0.015), (1.221, 0.015), (1.225, 0.012)], BRASS, 14
    )
    tube("Valve spindle", [(tx, 1.106, tz - 0.012), (tx, 1.106, tz - 0.052)], 0.012, BRASS, 12)
    wheel = []
    for i in range(33):
        a = 2 * pi * i / 32
        r = 0.027 + 0.007 * cos(4 * a)
        wheel.append((tx + r * cos(a), 1.106 + r * sin(a), tz - 0.061))
    tube("Enamel crosshead", wheel, 0.0055, "#985341", 8)
    for a in [0, pi / 2]:
        tube(
            "Wheel spoke",
            [
                (tx - 0.028 * cos(a), 1.106 - 0.028 * sin(a), tz - 0.06),
                (tx + 0.028 * cos(a), 1.106 + 0.028 * sin(a), tz - 0.06),
            ],
            0.0045,
            "#985341",
            6,
        )
    tube("Spindle screw", [(tx, 1.106, tz - 0.055), (tx, 1.106, tz - 0.067)], 0.007, BRASS, 10)
    # A folded linen towel over the welded rail. Its stripe follows the drape
    # through the turn; the far tip hangs higher than the weighted front hem.
    for j, (u0, u1, colour) in enumerate(
        [
            (0, 0.064, "#c7bda3"),
            (0.064, 0.087, "#747b82"),
            (0.087, 0.106, "#e4d1aa"),
            (0.106, 0.143, "#947467"),
            (0.143, 0.81, "#d7c4a4"),
            (0.81, 0.84, "#947467"),
            (0.84, 0.865, "#e4d1aa"),
            (0.865, 0.896, "#747b82"),
            (0.896, 1, "#c7bda3"),
        ]
    ):
        rings = []
        for k in range(max(2, round((u1 - u0) * 30)) + 1):
            u = u0 + (u1 - u0) * k / max(2, round((u1 - u0) * 30))
            f = sin(u * 7 * pi + 0.5) + 0.32 * sin(u * 13 * pi)
            end = 0.516 + 0.031 * sin(1.6 * pi * u + 0.09) + 0.013 * f
            pts = [
                (0.626 + 0.022 * sin(3 * u), 2.818 + 0.009 * f),
                (0.787, 2.819 + 0.002 * f),
                (0.824, 2.814),
                (0.834, 2.806),
                (0.834, 2.795),
                (0.826, 2.787),
                (0.788, 2.783 + 0.002 * f),
                (0.718, 2.778 + 0.009 * f),
                (0.625, 2.773 + 0.015 * f),
                (end + 0.012, 2.768 + 0.019 * f),
                (end, 2.766 + 0.020 * f),
            ]
            # A millimetre of thickness closes the rounded hem without a coplanar fold.
            ring = [(-1.003 + u * 0.306 + (0.833 - y) * 0.019, y, pz) for y, pz in pts]
            rings.append(ring + [(px, y, pz + 0.0015) for px, y, pz in reversed(ring)])
        part("Folded linen stripe", rings, colour, True, tile=(1, 1), cap=False)
    # One deep-drawn stainless sheet. Matched radial samples join the nearly
    # rectangular wing to the circular bowl without pinching its rolled rim.
    rings, colours = [], []
    for cx, y, rx, rz, exponent, tone in [
        (-1.56, 1.038, .351, .235, .16, "#737b76"),
        (-1.56, 1.050, .354, .238, .16, "#d9d9c9"),
        (-1.56, 1.054, .348, .231, .16, "#aab2a8"),
        (-1.625, 1.053, .197, .194, 1, "#b7bdb0"),
        (-1.625, 1.058, .189, .186, 1, "#f1efe0"),
        (-1.625, 1.052, .181, .178, 1, "#aab4ad"),
        (-1.625, 1.038, .176, .173, 1, "#707e79"),
        (-1.625, .948, .164, .161, 1, "#576860"),
        (-1.625, .920, .150, .147, 1, "#75827a"),
        (-1.625, .902, .123, .121, 1, "#a4aba0"),
        (-1.640, .892, .039, .039, 1, "#909e95"),
        (-1.640, .890, .032, .032, 1, "#53645e"),
    ]:
        ring = []
        for i in range(48):
            a = -2 * pi * (i + .5) / 48
            u, v = cos(a), sin(a)
            ring.append((cx + rx * (1 if u > 0 else -1) * abs(u)**exponent, y,
                         3.14 + rz * (1 if v > 0 else -1) * abs(v)**exponent))
        rings.append(ring)
        colours.append(tone)
    part("Spun stainless wash bowl", rings, STEEL, True, cap=False, ring_colors=colours)
    turned("Waste ferrule", -1.64, 3.14, [(.888, .033), (.893, .035), (.895, .029)], "#c3c5b7", 24)
    for i in range(7):
        a = i * 2 * pi / 7
        turned("Strainer opening", -1.64 + .019*cos(a), 3.14 + .019*sin(a),
               [(.895, .004), (.896, .004)], DARK, 8)
    # A replacement cork plug lies on the narrow wing with its brass tether.
    turned("Cork stopper", -1.30, 3.30, [(1.056,.018),(1.08,.023),(1.084,.022)], "#9a7050", 16)
    turned("Chain anchor", -1.445, 3.347, [(1.046,.008),(1.057,.008),(1.060,.004)], BRASS, 12)
    for i in range(13):
        t = i / 12
        cx, cz = -1.30 - .145*t, 3.30 + .047*t - .022*sin(pi*t)
        eye = [(cx+.007*cos(j*pi/5), 1.058+.027*(1-t)**5+.003*sin(j*pi/5)*(i%2),
                cz+.0035*sin(j*pi/5)) for j in range(11)]
        tube("Stopper chain", eye, .0013, BRASS, 4)
    for i in range(6):
        pz = 2.99 + i * 0.055
        tube(
            "Swaged drainer rib",
            [
                (-1.397, 1.051, pz),
                (-1.382, 1.056, pz),
                (-1.255, 1.056, pz + 0.012),
                (-1.239, 1.051, pz + 0.012),
            ],
            0.004,
            STEEL,
            6,
        )


def mess():
    """Fixed L-banquette recovered from the expedition mess; coordinates in cabin metres."""
    # Shallow crown on each seat, rolled corners and a separate cord at the sewn seam.
    # The corner return has its own footwell; no loose dining stool occupies the passage.
    def cushion(x, z, w, d, level, dye):
        profile = [(0, -.025), (.014, 0), (.075, .012), (.102, -.005), (.111, -.055)]
        press("Mess cushion", x, z, [(level+h,w+edge,d+edge,.055) for h,edge in profile], dye)
        outline = rounded(x, z, w+.011, d+.011, .054)
        tube("Mess welt", [(a,level+.078,b) for a,b in outline+[outline[0]]], .0043, "#a18e75", 6)

    for x, z, w, d in [(2.78,3.58,1.53,.47), (3.33,2.95,.43,.78)]:
        press("Locker plinth", x,z,[(.012,w-.045,d-.035,.013),(.064,w,d,.019),
                                    (.330,w,d,.019),(.343,w+.018,d+.01,.02)],"#717865")
    for x, w, dye in [(2.39,.745,"#aa8d75"),(3.16,.745,"#ad957b")]:
        cushion(x,3.57,w,.49,.346,dye)
        # Back bolster leans into the liner, with eased shoulder and lower return.
        rings = [rounded(x,3.75+shift,w+edge,thick,r) for shift,edge,thick,r in
                 [(-.035,-.02,.095,.034),(-.03,.008,.113,.043),(.02,0,.079,.03),(.023,-.04,.05,.02)]]
        part("Mess bolster", [[(a,y,b) for a,b in rr] for rr,y in zip(rings,[.437,.52,.805,.834])], dye, True)
        tube("Locker pull",[(x-.062,.257,3.337),(x-.062,.247,3.317),(x+.062,.247,3.317),
                           (x+.062,.257,3.337)],.008,BRASS)
    cushion(3.33,2.947,.455,.776,.346,"#9d8775")
    press("Mess bolster",3.505,2.945,[(.439,.078,.76,.027),(.54,.081,.78,.03),
                                       (.80,.065,.75,.025),(.82,.055,.72,.02)],"#a28c77")
    # Heavy floor flange and a telescoping leg; the tabletop drops onto the bolted spider.
    for x in [2.43,2.87]:
        turned("Table pedestal",x,3.026,[(.012,.088),(.025,.088),(.038,.04),(.065,.031),
                                     (.66,.029),(.711,.043),(.714,.084),(.724,.084)],STEEL)
        for dx in [-.055,.055]:
            turned("Anchor head",x+dx,3.026,[(.025,.008),(.031,.008)],BRASS,8)
    # Two enamel bowls with rolled lips and unbroken inner profiles; the second watch has a cover.
    for x,z in [(2.42,3.045),(2.89,3.11)]:
        turned("Mess bowl",x,z,[(.773,.035),(.778,.046),(.802,.065),(.827,.079),(.834,.083),
               (.838,.083),(.839,.077),(.83,.075),(.799,.054),(.782,.032),(.782,.001)],"#c9c2a6")
    turned("Flask",2.83,2.89,[(.773,.044),(.782,.052),(.979,.051),(1.001,.033),
                              (1.011,.031),(1.014,.037),(1.047,.037)],"#8a9187",24)
    for x,z in [(2.12,3.75),(3.45,2.62)]:
        turned("Bench anchor",x,z,[(.001,.048),(.012,.048),(.012,.022),(.023,.018)],STEEL,12)



def export_fittings():
    for name, build in [("wheelhouse", wheelhouse), ("galley", galley), ("mess", mess)]:
        if "--" in sys.argv and name not in sys.argv[sys.argv.index("--") + 1:]:
            continue
        bpy.ops.object.select_all(action="SELECT")
        bpy.ops.object.delete()
        build()
        objects = list(bpy.context.scene.objects)
        for finish in ["hardware", "enamel", "upholstery", "stainless"]:
            parts = [obj for obj in objects if obj and obj.get("finish") == finish]
            if not parts:
                continue
            # Keep Blender object references out of the loop after join removes mesh nodes.
            objects = [obj for obj in objects if obj not in parts]
            bpy.ops.object.select_all(action="DESELECT")
            for obj in parts:
                obj.select_set(True)
            bpy.context.view_layer.objects.active = parts[0]
            bpy.ops.object.join()
            bpy.context.object.name = finish
        bpy.ops.object.select_all(action="SELECT")
        with TemporaryDirectory() as work:
            raw = Path(work) / (name + ".glb")
            bpy.ops.export_scene.gltf(
                filepath=str(raw),
                use_selection=True,
                export_materials="NONE",
                export_vertex_color="ACTIVE",
                export_all_vertex_colors=True,
                export_normals=True,
                export_texcoords=True,
                export_animations=False,
            )
            output = Path.cwd() / "public/models" / (name + "-metalwork.glb")
            cli = Path.cwd() / "node_modules/@gltf-transform/cli/bin/cli.js"
            run(["node", str(cli), "meshopt", str(raw), str(output), "--level", "high"], check=True)


if __name__ == "__main__":
    export_fittings()

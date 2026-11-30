"""Fit the cargo containers and empty garments to their deck-relative supports."""
import re
from math import cos, radians, sin
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector


def yaw(degrees):
    return Matrix.Rotation(radians(degrees), 3, 'Y')


# Size before the final hand-loaded yaw. Heights start on the actual supporting surface.
FITS = {
    'milk-crate': (yaw(0), (.345, .295, .345), (1.111, .002, .554)),
    'toolbox': (yaw(90), (.365, .132, .319), (1.117, .241, 1.053)),
    'hard-case': (yaw(46.2), (.354, .099, .237), (3.924, .010, -1.765)),
    'cardboard': (yaw(0), (.243, .170, .352), (-1.868, 1.707, .475)),
    'jacket': (yaw(0), (1.368, .680, .237), (3.837, 1.040, .866)),
    'tossed-layer': (yaw(0), (.487, .122, .349), (1.878, .756, 1.606)),
}
ANGLES = {'milk-crate': -6, 'toolbox': 4.5, 'hard-case': -3.5, 'cardboard': 4,
          'tossed-layer': -4}


def retain(key, obj):
    if key != 'hard-case':
        return True
    # This source exhibits three shut cases plus an open electronics case.
    # Parts 22–42 together form the single closed, horizontal case.
    match = re.fullmatch(r'close_case_1_background_Sep_(\d+)_(?:up|down)_side_0', obj.name)
    return bool(match and 22 <= int(match[1]) <= 42)


def reproject_surface(obj, tile, name, repeat, tint, strength):
    textures = Path(__file__).resolve().parents[1]/'public/textures'
    mesh = obj.data
    uv = mesh.uv_layers.active or mesh.uv_layers.new(name='Material metres')
    center = sum((v.co for v in mesh.vertices), Vector()) / len(mesh.vertices)
    for face in mesh.polygons:
        axis = max(range(3), key=lambda i: abs(face.normal[i]))
        u, v = ((1, 2), (0, 2), (0, 1))[axis]
        for loop in face.loop_indices:
            point = mesh.vertices[mesh.loops[loop].vertex_index].co
            if tile == 'rubber':
                # An oblique seamless projection keeps the moulded lattice welded.
                d = point-center
                uv.data[loop].uv = (.5+(d.x+.56*d.y)/repeat, .5+(d.z-.43*d.y)/repeat)
            else:
                uv.data[loop].uv = (point[u]/repeat, point[v]/repeat)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mesh.materials.clear()
    mesh.materials.append(mat)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = .90
    for suffix in ('color', 'normal'):
        image = bpy.data.images.load(str(textures/f'field-{tile}-{suffix}.webp'))
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = image
        if suffix == 'color':
            pixels = np.empty(len(image.pixels), dtype=np.float32)
            image.pixels.foreach_get(pixels)
            pixels.reshape(-1, 4)[:, :3] *= tint
            image.pixels.foreach_set(pixels)
            links.new(tex.outputs['Color'], shader.inputs['Base Color'])
        else:
            image.colorspace_settings.name = 'Non-Color'
            normal = nodes.new('ShaderNodeNormalMap')
            normal.inputs['Strength'].default_value = strength
            links.new(tex.outputs['Color'], normal.inputs['Color'])
            links.new(normal.outputs['Normal'], shader.inputs['Normal'])
        image.pack()


def hang_jacket(obj):
    # Reproject the project's CC0 scanned weave before relaxing the sleeves,
    # so the tile follows the physical garment into the folds.
    reproject_surface(obj, 'canvas', 'Waxed ochre field jacket', .24, (.53,.256,.125), .55)
    mesh = obj.data
    for vert in mesh.vertices:
        x, by, h = vert.co
        dx = x - 3.837
        z = -by - .866
        side = 1 if dx >= 0 else -1
        # Bend the cut sleeves at the dropped shoulders. The extra forward travel
        # on the left lets the empty cuffs hang at different depths past the hem.
        t = min(1, max(0, (abs(dx)-.157)/.215))
        blend = t*t*(3-2*t)
        angle = radians(57 if side > 0 else 62) * blend
        arm = abs(dx)-.18
        rise = h-1.566
        width = .18 + arm*cos(angle) + rise*sin(angle)
        height = 1.566 + rise*cos(angle) - arm*sin(angle)
        throat = min(1, max(0, (height-1.52)/.18))
        height -= .028*abs(dx)/.68 + .021*blend
        # Reduce the empty torso's volume. The back stays off the jamb and the
        # pinched collar bears on the sewn loop; lower folds fall away from it.
        width *= .85-.29*throat
        depth = (.052 + .48*z + blend*(.027 if side>0 else .056)
                 + (.013*sin(34*dx+5*height) + .008*cos(64*dx-6*height))*(1-throat))
        vert.co = (3.837 + side*width, -(.801+depth), height)
    mesh.update()


def post_fit(key, parts):
    if key == 'jacket':
        hang_jacket(parts[0])
        return
    if key == 'milk-crate':
        # The source has dense rounded edges on each injection-moulded strut.
        # Reduce them before assigning the new surface so UV seams cannot lock them.
        crate = parts[0]
        bpy.context.view_layer.objects.active = crate
        modifier = crate.modifiers.new('Moulded ribs', 'DECIMATE')
        modifier.ratio = .55
        bpy.ops.object.modifier_apply(modifier=modifier.name)
        reproject_surface(parts[0], 'rubber', 'Scuffed blue-green plastic', .57, (.12,.32,.25), .31)
    x, h, z = FITS[key][2]
    center = Vector((x, -z, h))
    turn = (Matrix.Translation(center) @ Matrix.Rotation(radians(ANGLES[key]), 4, 'Z')
            @ Matrix.Translation(-center))
    for part in parts:
        part.data.transform(turn)
        if key == 'tossed-layer':
            # The front portion falls off the old seat bag. Fold it around the
            # padded edge so the projecting sleeve hangs rather than levitates.
            for vert in part.data.vertices:
                x, by, h = vert.co
                over = max(0, 1.756-x)
                back = max(0, x-2.062)
                vert.co = (x+.68*over-.85*back, by+.08*over, h-1.14*over+.93*back)

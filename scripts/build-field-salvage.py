"""Fit downloaded Sketchfab GLBs to the existing mounts in deck metres.
Place the credited downloads in art/sources/field/<key>.glb, then run
blender -b --python-exit-code 1 -P scripts/build-field-salvage.py
"""
import math
import runpy
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[1]
# Right-handed glTF coordinates: bow-to-stern, up, starboard-to-port.
TO_DECK = Matrix(((1,0,0),(0,0,1),(0,-1,0)))
IDENTITY = Matrix.Identity(3)
TURN = Matrix.Rotation(math.pi/2, 3, 'Y')
# The source radio is turned on its shelf. Undo that yaw using the row of knobs.
RADIO = Matrix.Rotation(math.atan2(-.345, .518), 3, 'Y')
# Each anchor is the centre of the fitted footprint at its lowest point.
# The vise's tommy bar hangs below the timber. Its cast foot is 113 mm above
# the source mesh minimum, so a 0.64 scale puts the foot on the 883.5 mm top.
FITS = {
    'hatchet': (Matrix.Rotation(-math.pi/2,3,'Z'), (.027,.390,.141), (4.105,.618,1.714)),
    'vise': (TURN.inverted(), (.329,.227,.119), (-.145,.811,.46)),
    'radio': (RADIO, (.035,.089,.258), (-.084,.894,.74)),
    'skillet': (Matrix(((0,-1,0),(0,0,1),(-1,0,0))), (.345,.052,.238), (1.133,.910,-1.62)),
    'service-tin': (Matrix.Rotation(math.radians(-18),3,'Y'), (.108,.174,.116), (-.106,.282,.413)),
    'bedroll': (TURN, (.451,.201,.206), (-1.865,1.319,1.065)),
    'ruck': (TURN.inverted(), (.231,.535,.329), (2.548,.758,1.056)),
    'crowbar': (TURN, (.032,.728,.112), (2.477,.697,1.299)),
    'tin': (IDENTITY, (.183,.169,.312), (2.538,.552,1.62)),
    'ration': (IDENTITY, (.107,.035,.107), (2.247,1.534,-1.126)),
    'cutters': (TURN, (.033,.537,.144), (2.487,.859,1.448)),
    'crate': (IDENTITY, (.297,.271,.536), (2.577,.012,1.075)),
    'trowel': (TURN.inverted(), (.028,.271,.062), (.193,1.063,.804)),
}

# Additional passes supply fitted envelopes, palette mappings and optional
# Blender callbacks (mesh selection, then placement of repeated/tilted pieces).
profiles = {}
for bundle in ('field-gear', 'stowage-donors'):
    script = ROOT/'scripts'/f'{bundle}.py'
    if script.exists():
        profile = runpy.run_path(str(script))
        for key, fit in profile['FITS'].items():
            FITS[key] = fit
            profiles[key] = (bundle, profile)

def retain(key, obj):
    if key in profiles and 'retain' in profiles[key][1]:
        return profiles[key][1]['retain'](key, obj)
    if key == 'vise':
        return obj.data.materials[0].name == 'vice'
    if key == 'radio':
        # Face casting, tuners, knobs, markings. Omit the glass overlay,
        # outer shell, four feet, hand microphone and wall shelf.
        return obj.name in {f'defaultMaterial.{i:03}' for i in [5,6,7,8,9,10,11,14,15,16,17]}
    return True

def prepare(key, dest):
    rotation, size, anchor = FITS[key]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/'art/sources/field'/f'{key}.glb'))
    parts = [o for o in bpy.context.scene.objects if o.type == 'MESH' and retain(key,o)]
    if not parts:
        raise ValueError(f'Missing source meshes for {key}')
    matrices = {o: (rotation @ TO_DECK).to_4x4() @ o.matrix_world for o in parts}
    points = [matrices[o] @ v.co for o in parts for v in o.data.vertices]
    low = Vector(min(p[i] for p in points) for i in range(3))
    high = Vector(max(p[i] for p in points) for i in range(3))
    origin = Vector(((low.x+high.x)/2,low.y,(low.z+high.z)/2))
    scale = Matrix.Diagonal(Vector(size[i]/(high[i]-low[i]) for i in range(3))).to_4x4()
    transform = TO_DECK.inverted().to_4x4() @ Matrix.Translation(Vector(anchor)) @ scale @ Matrix.Translation(-origin)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts:
        obj.data = obj.data.copy()
        obj.data.transform(transform @ matrices[obj])
        obj.parent = None
        obj.matrix_world = Matrix.Identity(4)
        obj.select_set(True)
        if key == 'ration':
            # Four squat tins behind the pantry cord. Share the source maps and
            # turn each pull tab slightly as it would sit in a hand-packed stack.
            axis = Vector((anchor[0], -anchor[2], 0))
            for i, angle in enumerate((21, -34, 13), 1):
                can = obj.copy()
                bpy.context.collection.objects.link(can)
                can.matrix_world = (Matrix.Translation(axis+Vector((0,0,i*.035))) @
                                    Matrix.Rotation(math.radians(angle),4,'Z') @ Matrix.Translation(-axis))
                can.select_set(True)
    if key in profiles and 'post_fit' in profiles[key][1]:
        profiles[key][1]['post_fit'](key, parts)
    bpy.ops.export_scene.gltf(filepath=str(dest),use_selection=True,export_animations=False,export_cameras=False)

if __name__ == '__main__':
    with TemporaryDirectory() as folder:
        tmp = Path(folder)
        for key in (sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else FITS):
            raw, styled = tmp/f'{key}-raw.glb', tmp/f'{key}.glb'
            prepare(key,raw)
            config = ROOT/'art'/((profiles[key][0] if key in profiles else 'field-salvage')+'.json')
            subprocess.run([bpy.app.binary_path,'-b','--python-exit-code','1','-P',str(ROOT/'scripts/restyle.py'),
                            '--',str(raw),str(styled),str(config),'--prop',key],check=True)
            subprocess.run(['node',str(ROOT/'scripts/pack-field-salvage.mjs'),key,str(styled),str(config)],cwd=ROOT,check=True)

"""Preserve donor glTF PBR channels with the six-month mounts and UVs.
blender -b --python-exit-code 1 -P scripts/build-realism-fittings.py
See public/models/realism/CREDITS.md for the source downloads.
"""
import runpy
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

root=Path(__file__).resolve().parents[1]
fittings=runpy.run_path(str(root/'scripts/build-field-salvage.py'))
keys=['vise','radio','skillet','ruck','tin','diesel','boots','cardboard','toolbox','hard-case','tossed-layer','bedroll']
with TemporaryDirectory() as working:
    for key in (sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else keys):
        raw=Path(working)/(key+'.glb')
        fittings['prepare'](key,raw)
        bundle=fittings['profiles'][key][0] if key in fittings['profiles'] else 'field-salvage'
        subprocess.run(['node',str(root/'scripts/pack-field-salvage.mjs'),key,str(raw),
                        str(root/'art'/(bundle+'.json')),'realism'],cwd=root,check=True)

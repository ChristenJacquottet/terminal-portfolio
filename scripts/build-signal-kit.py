"""Weathered signal set above the airlock tool rail, in finished-deck metres."""
from math import cos, sin, tau
from pathlib import Path
from random import Random
import subprocess
from tempfile import TemporaryDirectory

import bpy

ROOT = Path(__file__).resolve().parents[1]
scripts = ROOT / 'scripts'
ns = {'__file__': str(scripts / 'build-period.py')}
exec((scripts / 'build-period.py').read_text().split('bpy.ops.wm.read_factory_settings')[0], ns)
bpy.ops.wm.read_factory_settings(use_empty=True)
b = ns['Fittings']()
for finish, tint, metal in [('slate', '#526565', .6), ('rim', '#aabaaf', .7),
                           ('rescue', '#c45b2d', 0), ('heel', '#833f2c', 0),
                           ('rope', '#b3a17e', 0), ('thread', '#ccb472', 0)]:
    b.material(finish, tint, metal)
b.category('signal')
# The folded carrier is supported at the back, with an interrupted lip at the bottom.
b.box('Slate back', (2.429, 1.704, 1.395), (.012, .201, .302), 'slate', .005)
for z in (1.263, 1.528):
    b.box('Spacer', (2.411, 1.704, z), (.024, .174, .022), 'rubber', .003)
    for y in (1.625, 1.784):
        b.rod('Fastener', (2.434, y, z), (2.439, y, z), .006, 'rim', 12)
for z in (1.250, 1.54):
    b.box('Bent side bead', (2.435, 1.703, z), (.016, .193, .009), 'rim', .003)
for z in (1.332, 1.471):
    b.box('Lower stamped tab', (2.453, 1.607, z), (.054, .005, .068), 'slate', .002)
    b.box('Turned lip', (2.477, 1.617, z), (.007, .022, .067), 'slate', .003)

# The orange housing is a single solid display piece. The barrel jacket is
# rounded in section and the darker grip scales stand proud of the casting.
profile=[(1.626,1.477),(1.626,1.452),(1.633,1.443),(1.700,1.416),
         (1.704,1.354),(1.708,1.304),(1.716,1.290),(1.749,1.289),
         (1.757,1.303),(1.757,1.450),(1.747,1.469),(1.724,1.473),
         (1.706,1.458),(1.649,1.487),(1.634,1.485)]
def shell(name, profile, depth, finish):
    cy=sum(y for y,z in profile)/len(profile)
    cz=sum(z for y,z in profile)/len(profile)
    n=len(profile)
    rows=[(2.444,.95),(2.448,1),(depth-.004,1),(depth,.965)]
    vs=[(x,cy+(y-cy)*scale,cz+(z-cz)*scale) for x,scale in rows for y,z in profile]
    fs=[tuple(reversed(range(n))),tuple(range(3*n,4*n))]
    fs.extend((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(3) for i in range(n))
    b.mesh(name,vs,fs,finish)
shell('Stowed signal pistol body',profile,2.470,'heel')
def jacket(sections,finish):
    n=32
    vs=[(2.461+rx*cos(tau*i/n),cy+ry*sin(tau*i/n),z)
        for z,cy,rx,ry in sections for i in range(n)]
    fs=[(r*n+i,r*n+(i+1)%n,(r+1)*n+(i+1)%n,(r+1)*n+i)
        for r in range(len(sections)-1) for i in range(n)]
    fs += [tuple(reversed(range(n))),tuple(range(len(vs)-n,len(vs)))]
    b.mesh('Molded jacket',vs,fs,finish,True)
jacket([(1.287,1.733,.019,.021),(1.291,1.733,.022,.024),(1.308,1.733,.022,.024),
        (1.312,1.733,.019,.021),(1.397,1.733,.020,.022),(1.410,1.733,.023,.025),
        (1.435,1.733,.023,.024),(1.447,1.731,.019,.021)],'rescue')
jacket([(1.288,1.733,.020,.022),(1.290,1.733,.0221,.0242),
        (1.2935,1.733,.0221,.0242)],'rim')
grip=[(1.634,1.478),(1.630,1.459),(1.639,1.452),(1.697,1.426),
      (1.709,1.432),(1.702,1.454),(1.648,1.478)]
shell('Rubbed grip panels',grip,2.476,'rubber')
for i in range(8):
    y=1.644+.0068*i
    z=1.465-.46*(y-1.644)
    b.rod('Molded grip rib',(2.476,y,z-.006),(2.477,y+.003,z+.007),.0011,'heel',10)
for y,z in ((1.639,1.466),(1.695,1.441)):
    b.rod('Grip inset button',(2.475,y,z),(2.4772,y,z),.0028,'rim',18)
# Small raised edges catch a glancing highlight on the otherwise worn finish.
b.rod('Casting cheek',(2.472,1.716,1.366),(2.472,1.716,1.442),.003,'rescue',18)
b.rod('Identification coin',(2.470,1.71,1.449),(2.475,1.71,1.449),.008,'brass',24)
# Soft keeper fixed to the carrier, passing outside the body.
strap=[(2.435,1.710),(2.445,1.702),(2.482,1.703),(2.485,1.709),
       (2.485,1.751),(2.480,1.759),(2.446,1.76),(2.435,1.765)]
b.mesh('Waxed strap',[(x,y,z) for x,y in strap for z in (1.359,1.380)],
       [(i,i+1,i+3,i+2) for i in range(0,len(strap)*2-2,2)],'wool')
b.rod('Snap', (2.483,1.738,1.37),(2.488,1.738,1.37),.005,'brass',16)
for i in range(6):
    y=1.711+i*.006
    b.rod('Saddle stitch',(2.4854,y,1.362),(2.4854,y+.003,1.362),.00065,'thread',6)
# The short salvage cord sags from the carrier. Its braid is visible along the outside turn.
curve=[(2.455,1.642,1.476),(2.459,1.630,1.501),(2.447,1.630,1.521),
       (2.445,1.650,1.529),(2.451,1.700,1.521),(2.449,1.752,1.524)]
for a,c in zip(curve,curve[1:]):
    b.rod('Lanyard',a,c,.0023,'rope',10)
b.box('Freight tape',(2.437,1.781,1.388),(.002,.023,.132),'paper',.002)
b.text('Grease pencil','SIGNAL   /   DFW',(2.439,1.776,1.388),.013,'black',marker=True)
rng=Random(238)
for _ in range(23):
    z=rng.uniform(1.27,1.52)
    y=rng.choice([1.611,1.795])+rng.uniform(-.001,.002)
    length=rng.uniform(.002,.010)
    b.mesh('Edge scuff',[(2.4354,y,z),(2.4354,y+.0015,z+.001),(2.4354,y+.0007,z+length)],[(0,1,2)],'rim')
b.finish()
with TemporaryDirectory() as tmp:
    raw=Path(tmp)/'signal-kit.glb'
    bpy.ops.export_scene.gltf(filepath=str(raw),export_animations=False,export_vertex_color='MATERIAL')
    subprocess.run(['node',str(scripts/'period-occlusion.mjs'),str(raw)],check=True)
    subprocess.run(['node',str(ROOT/'node_modules/@gltf-transform/cli/bin/cli.js'),'meshopt',str(raw),
                    str(ROOT/'public/models/realism/signal-kit.glb'),'--level','high'],check=True)

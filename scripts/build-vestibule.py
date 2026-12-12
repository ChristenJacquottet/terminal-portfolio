"""Build Relay 23's aft hatch, boarding steps and wet-vestibule equipment.
Run blender -b --python scripts/build-vestibule.py from the repository root.
Coordinates are metres in the viewer's X / up / Z convention.
"""
from math import atan2, cos, sin, pi
from pathlib import Path
from tempfile import TemporaryDirectory
from subprocess import run
import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parents[1] / "public" / "models"
steel = (.23,.27,.27)
rubber = (.07,.075,.071)
olive = (.34,.38,.31)
worn = (.51,.53,.50)
khaki = (.43,.38,.29)
brass = (.62,.53,.34)
red = (.54,.25,.17)
verts, faces, colors = [], [], []


def ring_mesh(rings, color):
    start, n = len(verts), len(rings[0])
    for ring in rings:
        verts.extend((x,-z,y) for x,y,z in ring)
    panels = [tuple(reversed(range(n)))]
    panels += [(row*n+k,row*n+(k+1)%n,(row+1)*n+(k+1)%n,(row+1)*n+k)
               for row in range(len(rings)-1) for k in range(n)]
    panels.append(tuple(range((len(rings)-1)*n,len(rings)*n)))
    faces.extend(tuple(i+start for i in panel) for panel in panels)
    colors.extend([color]*(len(rings)*n))


def panel(center, size, color, corner=.012):
    # Rounded perimeter on the Y/Z face. Two rings describe the pressed edge.
    x,y,z = center
    dx,dy,dz = (v/2 for v in size)
    r = min(corner,dy*.9,dz*.9)
    outline = []
    for k,(h,w) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
        for j in range(4):
            angle = pi/2*(k+j/3)
            outline.append((y+h*(dy-r)+r*cos(angle),z+w*(dz-r)+r*sin(angle)))
    ring_mesh([[(x+s*dx,v,w) for v,w in outline] for s in (-1,1)],color)


def rod(a,b,r,color,n=10):
    start,end = Vector(a),Vector(b)
    axis = (end-start).normalized()
    u = axis.cross(Vector((1,0,0)) if abs(axis.x)<.75 else Vector((0,1,0))).normalized()
    v = axis.cross(u)
    ring_mesh([[p+r*(u*cos(i*2*pi/n)+v*sin(i*2*pi/n)) for i in range(n)]
               for p in (start,end)],color)


def boot(x,z):
    rings = []
    for y,rz,rx,forward in ((.22,.115,.052,-.045),(.24,.115,.054,-.045),(.28,.098,.049,-.032),
                               (.31,.061,.044,-.006),(.44,.058,.053,.003),(.465,.065,.057,.004)):
        rings.append([(x+rx*cos(i*pi/8),y,z+forward-rz*sin(i*pi/8)) for i in range(16)])
    ring_mesh(rings[:2],rubber)
    ring_mesh(rings[1:],khaki)
    ring_mesh([rings[-1],[(x+(a-x)*.83,.457,z+(c-z)*.83) for a,b,c in rings[-1]]],rubber)


def flush(name, boarding=False):
    if boarding:
        verts[:] = [(3.395+by, -(2.012+bx-4.20), h) for bx,by,h in verts]
    bpy.ops.object.select_all(action='DESELECT')
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    attr = mesh.color_attributes.new(name='COLOR_0',type='BYTE_COLOR',domain='POINT')
    for datum,color in zip(attr.data,colors):
        datum.color_srgb = (*color,1)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=.76
    shader.inputs['Metallic'].default_value=.17
    tint=mat.node_tree.nodes.new('ShaderNodeVertexColor')
    tint.layer_name='COLOR_0'
    mat.node_tree.links.new(tint.outputs[0],shader.inputs['Base Color'])
    mesh.materials.append(mat)
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    verts.clear()
    faces.clear()
    colors.clear()


def save(name):
    with TemporaryDirectory() as temp:
        intermediate = Path(temp) / (name+'.glb')
        bpy.ops.export_scene.gltf(filepath=str(intermediate),export_format='GLB',export_yup=True,
                                  export_vertex_color='ACTIVE', export_animations=False)
        cli = OUT.parents[1] / 'node_modules/@gltf-transform/cli/bin/cli.js'
        run(['node',str(cli),'meshopt',str(intermediate),str(OUT / (name+'.glb')),
             '--level','high','--quantize-normal','8'],check=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


bpy.ops.wm.read_factory_settings(use_empty=True)
# A tall narrow locked cabinet on the port bulkhead, with an empty drying shelf underneath.
panel((4.84,1.16,3.55),(.54,1.29,.37),olive)
panel((4.84,1.16,3.354),(.506,1.235,.018),steel)
panel((4.84,1.16,3.342),(.489,1.21,.008),olive)
for x in (4.72,4.79,4.86,4.93):
    panel((x,1.64,3.335),(.038,.009,.006),rubber)
for y in (.74,1.53):
    rod((4.605,y,3.329),(4.605,y+.077,3.329),.012,worn)
panel((5.01,1.135,3.319),(.045,.11,.025),steel)
rod((4.99,1.15,3.294),(5.03,1.15,3.294),.009,brass)
for end in (4.994,5.026):
    rod((end,1.15,3.294),(end,1.109,3.294),.006,brass)
panel((5.01,1.098,3.294),(.052,.038,.022),brass)
for x in (4.65,5.04):
    rod((x,.18,3.12),(x,.18,3.75),.012,steel)
for z in (3.17,3.24,3.31,3.38,3.45,3.52,3.59,3.66):
    rod((4.64,.20,z),(5.05,.20,z),.012,worn)
for x in (4.75,4.89):
    boot(x,3.34)

# Stow the cabinet against the solid end wall, clear of the side boarding leaf.
verts[:] = [(4.99 + (-by-3.55)*.70, -(3.40-(bx-4.84)), h) for bx,by,h in verts]

# A salt-stiffened anorak hangs above the return cargo, its sleeves folded inward.
panel((5.115,1.81,2.87),(.043,.08,.56),khaki)
rod((5.10,1.81,2.88),(5.01,1.84,2.88),.017,brass)
rings = []
for y,width,depth,x in ((.96,.155,.043,5.05),(1.00,.164,.048,5.05),(1.28,.14,.053,5.04),
                        (1.56,.165,.067,5.04),(1.64,.12,.058,5.045),(1.70,.06,.046,5.05)):
    rings.append([(x+depth*cos(i*pi/8)*(1+.12*cos(i*pi/2)),y+.008*cos(i*pi/2),
                   2.88-width*sin(i*pi/8)) for i in range(16)])
ring_mesh(rings,(.42,.40,.32))
for side in (-1,1):
    sleeve=[]
    for y,spread,x,r in ((1.61,.12,5.04,.057),(1.51,.177,5.032,.060),
                         (1.32,.178,5.008,.046),(1.16,.139,4.992,.042)):
        sleeve.append([(x+r*cos(i*pi/6),y,2.88+side*spread-r*sin(i*pi/6)) for i in range(12)])
    ring_mesh(sleeve,khaki)
rod((4.983,1.49,2.88),(4.988,1.63,2.88),.007,rubber)

wash_start = len(verts)
# Hand shower, mixer and coiled hose on the wash closet's hull liner.
for y in (.91,1.67):
    rod((3.90,y,3.81),(3.90,y,3.72),.019,steel)
rod((3.90,.88,3.72),(3.90,1.74,3.72),.012,worn)
hose=[(4.03,.91,3.75),(4.04,.62,3.70),(3.99,.55,3.66),(3.94,.54,3.66),
      (3.90,.60,3.65),(3.88,.96,3.66),(3.89,1.35,3.67),(3.91,1.57,3.67)]
for a,b in zip(hose,hose[1:]):
    rod(a,b,.012,rubber)
rod(hose[-1],(3.88,1.69,3.64),.021,worn)
rod((3.88,1.69,3.64),(3.875,1.70,3.622),.046,steel,16)
for x,color in ((4.00,red),(4.08,steel)):
    rod((x,.94,3.80),(x,.94,3.73),.026,color)
for i in range(6):
    panel((3.91,.147,2.93+.014*i),(.105,.004,.006),rubber)
# Turn the wash assembly onto the starboard liner with its tap handles toward the passage.
verts[wash_start:] = [(8.75-bx, -(3.84+by), h) for bx,by,h in verts[wash_start:]]
flush('vestibule')
save('vestibule')

# A landing at the cabin sill, a fixed ladder, and a dogged two-skin hatch.
# In this frame x points outboard and z runs along the door width.
# Four deep reveal faces bridge the cabin liner and the painted exterior skin.
for z in (-.454,.454):
    panel((4.163,2.989,z),(.111,1.826,.021),rubber)
for y in (2.08,3.899):
    panel((4.163,y,0),(.111,.018,.924),steel)
for y in (2.46,3.60):
    rod((4.295,y-.062,-.433),(4.295,y+.062,-.433),.020,worn)
for z in (-.31,.31):
    rod((4.74,.34,z),(4.52,2.07,z),.021,steel)
    rod((4.52,2.04,z),(4.21,2.04,z),.021,worn)
    rod((4.21,1.58,z),(4.58,1.58,z),.02,steel)
for i in range(7):
    y=.37+i*.27
    x=4.74-(y-.34)*.22/1.73
    rod((x,y,-.32),(x,y,.32),.023,worn,12)
for x in (4.32,4.39,4.46,4.53):
    rod((x,2.05,-.32),(x,2.05,.32),.019,worn)
for z in (-.56,.56):
    hand=[(4.20,2.21,z),(4.36,2.21,z),(4.39,2.27,z),(4.39,2.86,z),(4.36,2.91,z),(4.20,2.91,z)]
    for a,b in zip(hand,hand[1:]):
        rod(a,b,.017,brass)
flush('Boarding frame and steps', True)

# The pressed leaf is hollow through the port. Connect its circular reveal
# to the rectangular perimeter, including all four corners in the angular sweep.
cy,r=3.51,.237
top,bottom,half=3.89,2.089,.445
angles=sorted(set([2*pi*i/48 for i in range(48)]+
                  [atan2(z,y-cy)%(2*pi) for z in (-half,half) for y in (top,bottom)]))
# One manifold shell; the outer face carries the faded hull enamel.
for depth,outer,color in ((4.110,False,olive),(4.110,True,olive),
                          (4.207,True,(.62,.22,.16)),(4.207,False,(.62,.22,.16))):
    for a in angles:
        dy,dz=cos(a),sin(a)
        edge=min((top-cy if dy>0 else bottom-cy)/dy if abs(dy)>1e-8 else 10,
                 half/max(1e-8,abs(dz))) if outer else r
        verts.append((depth,-dz*edge,cy+dy*edge))
        colors.append(color)
n=len(angles)
for layer in range(4):
    for i in range(n):
        j=(i+1)%n
        faces.append((layer*n+i,layer*n+j,(layer+1)%4*n+j,(layer+1)%4*n+i))
for x,radius,color in ((4.107,.242,rubber),(4.213,.242,worn)):
    # A rolled bead is one continuous tube, with no discs between segments.
    start=len(verts)
    for i in range(40):
        angle=i*2*pi/40
        for j in range(8):
            section=j*2*pi/8
            rr=radius+.012*cos(section)
            verts.append((x+.012*sin(section),-rr*sin(angle),cy+rr*cos(angle)))
            colors.append(color)
            k=start+i*8
            nxt=start+(i+1)%40*8
            faces.append((k+j,k+(j+1)%8,nxt+(j+1)%8,nxt+j))
panel((4.212,3.09,0),(.009,.078,.889),(.15,.33,.44),.003)
for z in (-.406,.406):
    for y in (2.19,2.53,2.92,3.31,3.73):
        rod((4.103,y,z),(4.11,y,z),.009,worn,8)
for x in (4.101,4.216):
    panel((x,2.39,0),(.012,.26,.72),worn)
for y in (2.46,3.60):
    panel((4.251,y,-.390),(.081,.071,.145),steel)
    rod((4.295,y-.035,-.433),(4.295,y+.035,-.433),.025,steel)
for x in (4.106,4.219):
    rod((x-.040,3.10,0),(x+.041,3.10,0),.040,steel)
flush('Boarding leaf', True)

for x,color,name in ((4.041,brass,'Inside wheel'),(4.275,red,'Outside wheel')):
    rim=[(x,3.10+.115*cos(i*pi/18),.115*sin(i*pi/18)) for i in range(36)]
    for i,a in enumerate(rim):
        rod(a,rim[(i+1)%36],.012,color,8)
        if i%6==0:
            rod((x,3.10,0),a,.009,color,8)
    rod((x-.015,3.10,0),(x+.015,3.10,0),.027,steel,12)
    flush(name,True)
for y,name in ((2.64,'Lower dog'),(3.48,'Upper dog')):
    panel((4.092,y,.380),(.018,.033,.132),steel)
    rod((4.074,y,.332),(4.105,y,.332),.024,brass,10)
    flush(name,True)
save('aft-hatch')

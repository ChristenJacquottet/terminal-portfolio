"""Build the fitted galley in finished-deck metres. Run in Blender's Python."""
import json
from math import cos, pi, sin
from pathlib import Path
from random import Random
import runpy
from subprocess import run
from tempfile import TemporaryDirectory

import bpy

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT/'scripts'
OUT = ROOT/'public/models/realism'
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
kit_source = (SCRIPTS/'build-period.py').read_text().split('bpy.ops.wm.read_factory_settings')[0]
kit_ns = {'__file__': str(SCRIPTS/'build-period.py')}
exec(kit_source, kit_ns)
b = kit_ns['Fittings']()
spun = runpy.run_path(str(SCRIPTS/'solo-fittings.py'))['spun']
for name, color, metal in [
    ('oxide','#86492e',0),('end grain','#a88562',0),('spice','#826440',0),
    ('brown','#564c3d',0),('amber','#62602e',.20),('scars','#68735e',0),
    ('ink','#3a372e',0),('patina','#696762',.7),('shine','#b6b6a7',.7),
    ('binding','#62593e',0),('cloth stripe','#547578',0)]:
    b.material(name,color,metal)
box,rod=b.box,b.rod
def wire(name, points, radius, mat):
    for a,c in zip(points,points[1:]):
        rod(name,a,c,radius,mat,10)

def fastener(x,y,z,material='steel'):
    rod('Peened fastener',(x,y,z),(x,y,z+.003),.0055,material,10)

# The original 660 x 440 mm drop leaf is sawn lengthwise. A 252 mm deep
# serving surface and a 130 mm strip fit within its original width and grain.
b.category('serving')
box('Planed oak serving leaf',(1.33,.892,-.326),(.66,.034,.252),'wood',.006)
box('Exposed cut edge',(1.33,.888,-.200),(.649,.015,.002),'end grain',.001)
for x in (1.06,1.60):
    box('Wall angle',(x,.805,-.448),(.028,.152,.015),'patina',.002)
    box('Shelf angle',(x,.868,-.333),(.028,.013,.235),'patina',.003)
    rod('Triangular brace',(x,.737,-.439),(x,.862,-.235),.009,'steel',8)
    fastener(x,.750,-.440)
for x in (1.045,1.615):
    rod('Retaining lip foot',(x,.908,-.226),(x,.932,-.226),.0055,'brass')
rod('Retaining lip',(1.045,.932,-.226),(1.615,.932,-.226),.006,'brass')
# Filled turn-button holes, a sun-faded patch under the removed seat, and
# a reused hinge plate below the new utensil board on the mess face.
box('Protected paint behind removed seat',(1.08,.72,-.456),(.309,.292,.0025),'scars',.004)
for x in (.950,1.21,1.46,2.04):
    fastener(x,.568 if x<1.4 else .505,-.452,'patina')
fastener(1.08,.868,-.453,'patina')
box('Offcut utensil strip',(1.313,.667,-.444),(.608,.120,.021),'wood',.004)
for x in (1.033,1.59):
    fastener(x,.664,-.433)
for x,length,kind in [(1.13,.115,'ladle'),(1.30,.091,'turner'),(1.48,.129,'spoon')]:
    wire('Bent hook',[(x,.689,-.434),(x,.677,-.410),(x,.686,-.399)],.004,'brass')
    # Loop joins handle to the actual hook.
    wire('Wire hanging eye',[(x,.657,-.404),(x-.007,.674,-.403),
         (x,.684,-.402),(x+.007,.675,-.403),(x,.657,-.404)],.0024,'steel')
    rod('Handle',(x,.659,-.404),(x,.659-length,-.395),.0048,'wood' if kind=='spoon' else 'steel')
    cy=.652-length
    if kind=='turner':
        box('Turner neck',(x,cy,-.394),(.026,.018,.004),'steel',.003)
        for dx in (-.013,0,.013):
            box('Slotted fish slice',(x+dx,cy-.018,-.393),(.009,.042,.004),'steel',.002)
        box('Turner edge',(x,cy-.039,-.393),(.036,.006,.004),'steel',.002)
    else:
        b.ellipsoid('Utensil bowl',(x,cy-.017,-.389),(.043,.054,.021 if kind=='ladle' else .011),'steel' if kind=='ladle' else 'wood')

b.category('prep')
# Board bears on fluted pressings at .8565. Leave the drainboard's inboard
# edge exposed. A short paring knife lies flat, point turned towards the hull.
box('End grain prep board',(1.402,.868,-1.661),(.218,.023,.253),'wood',.012)
rng=Random(725)
for i in range(28):
    x=1.312+rng.random()*.14
    z=-1.73+rng.random()*.14
    b.mesh('Knife score',[(x,.880,z),(x+.0008,.880,z+.0007),
            (x+.016*rng.random(),.880,z+.011+rng.random()*.032)],[(0,2,1)],'end grain')
box('Paring handle',(1.461,.886,-1.620),(.021,.012,.080),'brown',.005)
for z in (-1.644,-1.596):
    rod('Handle rivet',(1.461,.891,z),(1.461,.893,z),.0022,'brass')
# Closed blade, spine and grind, 77 mm long.
outline=[(1.450,-1.659),(1.470,-1.659),(1.470,-1.698),(1.464,-1.735),(1.452,-1.704)]
vs=[(x,y,z) for y in (.880,.883) for x,z in outline]
b.mesh('Paring blade',vs,[(0,1,2,3,4),(9,8,7,6,5)]+
       [(i,i+5,(i+1)%5+5,(i+1)%5) for i in range(5)],'shine')
# Dishtowel folded away from the burner. Its loose hem follows the front lip.
for i in range(18):
    x=1.302+i*.009
    path=[(-1.525,.858),(-1.479,.860),(-1.422,.858),(-1.380,.852),
          (-1.365,.844),(-1.362,.808),(-1.366,.783+.006*sin(i*.53))]
    v=[(x+dx,y+.0025*cos(i*.85),z) for z,y in path for dx in (0,.009)]
    b.mesh('Woven towel',v,[(j,j+1,j+3,j+2) for j in range(0,len(v)-2,2)],
           'cloth stripe' if i in (2,3,13) else 'linen',True)


# The right-hand 164 mm of drainboard is reserved for washing up. Three
# separate stations follow the back-to-front slope. Each bridges two ribs.
b.material('soap bottle','#78968d',0,.44)
b.material('pump plastic','#d9ceb1',0,.40)
b.material('sponge foam','#bc934e',0,.96)
b.material('green scourer','#51654a',0,.97)
pressing=runpy.run_path(str(SCRIPTS/'period-cab.py'))['pressing']
sx,sz,y=1.621,-1.785,.8565
pressing(b,'Refillable dish soap',[(sx,y,sz,.062,.050,.009),(sx,y+.012,sz,.070,.056,.012),
    (sx,y+.091,sz,.068,.055,.013),(sx,y+.107,sz,.058,.046,.014),
    (sx,y+.124,sz,.026,.027,.006)],'soap bottle')
rod('Pump neck',(sx,y+.123,sz),(sx,y+.138,sz),.016,'pump plastic',20)
rod('Pump stem',(sx,y+.137,sz),(sx,y+.155,sz),.006,'patina')
box('Plunger',(sx-.008,y+.157,sz),(.039,.009,.018),'pump plastic',.003)
wire('Soap spout',[(sx-.020,y+.157,sz),(sx-.043,y+.153,sz),(sx-.043,y+.147,sz)],.004,'pump plastic')
box('Soap tape',(sx,y+.059,sz+.0268),(.050,.029,.002),'paper',.002)
b.text('Soap marker','DISH',(sx,y+.057,sz+.028),.013,'ink',(0,0,1),marker=True)
b.text('Soap marker','SOAP',(sx,y+.045,sz+.028),.010,'ink',(0,0,1),marker=True)

x,z=1.606,-1.490
# Round a compressed corner and lift the far end where the scouring pad
# separates from the foam. Dark pores follow the top instead of a decal.
pressing(b,'Used dish sponge',[(x,y,z,.078,.051,.009),(x,y+.006,z,.089,.056,.008),
    (x-.001,y+.018,z,.087,.053,.010)],'sponge foam')
pressing(b,'Worn scouring face',[(x-.001,y+.017,z,.087,.054,.009),
    (x-.002,y+.022,z+.001,.086,.053,.010)],'green scourer')
for j in range(33):
    xx=x+rng.uniform(-.034,.034)
    zz=z+rng.uniform(-.018,.018)
    b.mesh('Abrasive fibre',[(xx,y+.0224,zz),(xx+.002,y+.0225,zz+.001),
           (xx+.006,y+.0224,zz-.003)],[(0,1,2)],'scars')
for j in range(11):
    xx=x+rng.uniform(-.033,.033)
    hh=y+rng.uniform(.007,.015)
    rod('Sponge cell',(xx,hh,z+.026),(xx,hh,z+.027),.0012,'end grain',6)

def pantry_donor(key,name,centre,size,finish,invert=False):
    """Fit the published mesh in deck axes and tint with the local finish."""
    before=set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/f'art/sources/field/kenney-{key}.glb'))
    imported=set(bpy.context.scene.objects)-before
    for obj in imported:
        if obj.type!='MESH':
            continue
        raw=[obj.matrix_world@v.co for v in obj.data.vertices]
        coords=[(v.x,-v.z if invert else v.z,v.y if invert else -v.y) for v in raw]
        lo=[min(p[i] for p in coords) for i in range(3)]
        hi=[max(p[i] for p in coords) for i in range(3)]
        points=[tuple(centre[i]+(p[i]-lo[i])/(hi[i]-lo[i])*size[i]
                      -(size[i]/2 if i!=1 else 0) for i in range(3)) for p in coords]
        b.mesh(name,points,[tuple(f.vertices) for f in obj.data.polygons],finish)
    for obj in imported:
        bpy.data.objects.remove(obj,do_unlink=True)

pantry_donor('mug','Upside-down drying cup',(1.600,y,-1.643),(.113,.082,.085),'enamel',True)
# The body axis sits left of the loop handle. An enamel foot and two chips
# are visible on the upturned base.
rod('Blue enamel foot',(1.586,y+.081,-1.643),(1.586,y+.083,-1.643),.027,'trim',20)
b.category('seasonings')
box('Seasoning rack',( .770,1.123,-1.843),(.44,.016,.118),'wood',.003)
for x in (.561,.979):
    box('Rack cheek',(x,1.157,-1.843),(.013,.081,.117),'trim',.005)
    box('Rack foot against wall',(x,1.124,-1.903),(.026,.139,.014),'steel',.002)
    fastener(x,1.075,-1.896)
wire('Raised wire lip',[(.559,1.17,-1.852),(.559,1.17,-1.784),(.980,1.17,-1.784),
                        (.980,1.17,-1.852)],.004,'brass')
for item in json.loads((ROOT/'art/realism-galley.json').read_text())['oilAndSpices']:
    x,r,h,n=item['x'],item['radius'],item['height'],item['neck']
    y,z=1.131,-1.845
    spun(b,'Pantry bottle',x,z,[(y,.001),(y,r*.9),(y+.004,r),(y+h*.72,r),
         (y+h*.86,r*.94),(y+h*.92,r*n),(y+h,r*n),(y+h,.001)],item['finish'])
    rod('Screw cap',(x,y+h,z),(x,y+h+.011,z),r*n*1.06,item['lid'],24)
    for j in range(12):
        a=j*pi/6
        xx,zz=x+(r*n*1.05)*cos(a),z+(r*n*1.05)*sin(a)
        rod('Cap knurl',(xx,y+h+.001,zz),(xx,y+h+.010,zz),.0009,item['lid'],6)
    box('Paper tape',(x,y+h*.48,z+r-.001),(.051,.026,.003),'paper',.002)
    b.text('Pencilled spice name',item['label'],(x,y+h*.48-.004,z+r+.001),.009,'ink',(0,0,1),marker=True)
# The original rack has two tins on its waist shelf and room for one at
# the aft end. Shorter provisions fill part of the lower shelf.
for x,y,z,r,h,finish,words in [
    (2.247,1.1935,-1.371,.054,.159,'oxide','BEANS'),
    (2.241,.4435,-1.354,.064,.083,'trim','FISH'),
    (2.241,.4435,-1.199,.061,.139,'cream','CORN'),
    (2.247,.4435,-1.053,.060,.115,'red','PASTE')]:
    spun(b,'Rolled provision tin',x,z,[(y,.001),(y,r),(y+.003,r+.002),(y+.008,r),
         (y+h-.009,r),(y+h-.005,r+.002),(y+h,r+.002),(y+h,r-.004),
         (y+h-.003,r-.006),(y+h-.003,.001)],'patina')
    spun(b,'Printed can wrapper',x,z,[(y+.010,r+.0009),(y+h-.012,r+.0009)],finish)
    box('Stock tape',(x-r,y+.53*h,z),(.002,.031,.076),'paper',.002)
    b.text('Stock notation',words,(x-r-.0015,y+.53*h-.005,z),.012,'ink',(-1,0,0),marker=True)

# Use the available spaces between provisions, below the retaining rails.
pantry_donor('bag','Pinched paper coffee bag',(2.247,.4435,-.920),(.097,.195,.108),'spice')
box('Coffee tape',(2.198,.544,-.92),(.002,.035,.079),'paper',.002)
b.text('Pencil marking','COFFEE',(2.196,.541,-.92),.012,'ink',(-1,0,0),marker=True)
pantry_donor('carton-small','Milk carton',(2.25,1.1935,-.908),(.081,.163,.079),'cream')
box('Blue carton panel',(2.208,1.266,-.908),(.002,.066,.064),'cloth stripe',.003)
b.text('Carton print','MILK',(2.206,1.264,-.908),.014,'cream',(-1,0,0))
# Two shallow fish tins nest with a paper belly band on the wide bottom tin.
for yy in (.5265,.5485):
    pressing(b,'Oval sardine tin',[(2.242,yy,-1.354,.10,.065,.017),
          (2.242,yy+.003,-1.354,.110,.072,.019),(2.242,yy+.020,-1.354,.110,.072,.019),
          (2.242,yy+.022,-1.354,.106,.070,.019)],'patina')
box('Sardine paper band',(2.242,.572,-1.354),(.039,.002,.068),'paper',.002)
# Render authored geometry in shared finish batches. Retain the local
# occlusion UV channel; reseat the oak UVs against the photographed boards.
b.finish()
for obj in bpy.context.scene.objects:
    if '__timber' not in obj.name:
        continue
    uv=obj.data.uv_layers[0]
    for polygon in obj.data.polygons:
        axis=max(range(3),key=lambda i:abs(polygon.normal[i]))
        u,v=((1,2),(0,2),(0,1))[axis]
        for idx in polygon.loop_indices:
            co=obj.data.vertices[obj.data.loops[idx].vertex_index].co
            uv.data[idx].uv=(co[u]/1.18,co[v]/1.18+.102)

# Import pot and seated lid together in world coordinates. Select renderable
# meshes by the published names, preserving native normals, UVs and PBR maps.
from mathutils import Matrix, Vector
source=ROOT/'art/sources/field/real-pots.glb'
before=set(bpy.context.scene.objects)
bpy.ops.import_scene.gltf(filepath=str(source))
imported=set(bpy.context.scene.objects)-before
pots=[o for o in imported if o.type=='MESH' and o.name.startswith('pot_2')]
if len(pots)!=2:
    raise ValueError(f'Expected pot and seated lid, found {[o.name for o in pots]}')
bounds=[o.matrix_world@Vector(c) for o in pots for c in o.bound_box]
minimum=Vector(tuple(min(p[i] for p in bounds) for i in range(3)))
maximum=Vector(tuple(max(p[i] for p in bounds) for i in range(3)))
anchor=Vector(((minimum.x+maximum.x)/2,(minimum.y+maximum.y)/2,minimum.z))
adjust=Matrix.Translation(Vector((.503,1.63,.909))) @ Matrix.Scale(.51,4) @ Matrix.Translation(-anchor)
for obj in pots:
    world=obj.matrix_world.copy()
    obj.parent=None
    obj.matrix_world=adjust@world
for obj in imported-set(pots):
    bpy.data.objects.remove(obj,do_unlink=True)

with TemporaryDirectory() as tmp:
    raw=Path(tmp)/'galley.glb'
    # Use core JPEGs, decoded in every current glTF loader.
    wood=bpy.data.images.load(str(ROOT/'public/textures/oak_diff.webp'))
    timber=bpy.data.materials['timber']
    sample=timber.node_tree.nodes.new('ShaderNodeTexImage')
    sample.image=wood
    timber.node_tree.links.new(sample.outputs['Color'],timber.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    bpy.ops.export_scene.gltf(filepath=str(raw),export_animations=False,export_yup=True,
        export_vertex_color='MATERIAL',export_tangents=True,export_image_format='AUTO')
    run(['node',str(SCRIPTS/'pack-realism-galley.mjs'),str(raw),str(OUT)],check=True)

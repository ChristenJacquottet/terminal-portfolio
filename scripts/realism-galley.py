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
box=b.box
def rod(name,start,end,radius,material,sides=12):
    # Small wires occupy a fraction of a pixel at the fixed stations.
    limit=4 if radius<.001 else 6 if radius<.004 else 8 if radius<.010 else sides
    b.rod(name,start,end,radius,material,min(sides,limit))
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
# Rounded shoulders narrow into a short hand grip at the back. Trace the
# top annulus explicitly to cut a genuine hanging hole through the timber.
outline=[(-.091,.125),(.089,.125),(.104,.117),(.109,.101),(.109,-.056),
    (.103,-.075),(.090,-.083),(.043,-.095),(.038,-.104),(.038,-.127),
    (.030,-.135),(-.030,-.135),(-.038,-.127),(-.038,-.104),(-.049,-.093),
    (-.092,-.084),(-.104,-.075),(-.109,-.061),(-.109,.106),(-.105,.117)]
hole=(0,-.113)
verts=[]
for yy, inset in [(.8565,.989),(.859,1),(.8775,1),(.8795,.993)]:
    for dx,dz in outline:
        verts.append((1.402+dx*inset,yy,-1.661+dz*inset))
n=len(outline)
faces=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(3) for i in range(n)]
# Split top and bottom around the hole with Blender tessellation. A simple
# polygon outline with a hole requires both loops in opposite directions.
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
for yy,row in [(.8565,0),(.8795,3)]:
    first=len(verts)
    rim=[(1.402+.010*cos(2*pi*i/24),yy,-1.661+hole[1]+.010*sin(2*pi*i/24)) for i in range(24)]
    verts.extend(rim)
    loops=[[Vector((verts[row*n+i][0],verts[row*n+i][2],0)) for i in range(n)],
           [Vector((x,z,0)) for x,_,z in rim]]
    ids=list(range(row*n,(row+1)*n))+list(range(first,first+24))
    for a0,b0,c0 in tessellate_polygon(loops):
        faces.append(tuple(ids[i] for i in ((a0,b0,c0) if row==3 else (c0,b0,a0))))
for i in range(24):
    j=(i+1)%24
    faces.append((4*n+i,4*n+j,4*n+24+j,4*n+24+i))
b.mesh('Shouldered maple cutting board',verts,faces,'wood')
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
for j in range(94):
    xx=x+rng.uniform(-.037,.037)
    zz=z+rng.uniform(-.018,.018)
    b.mesh('Abrasive fibre',[(xx,y+.0224,zz),(xx+.002,y+.0225,zz+.001),
           (xx+.006,y+.0224,zz-.003)],[(0,1,2)],'scars')
for j in range(11):
    xx=x+rng.uniform(-.033,.033)
    hh=y+rng.uniform(.007,.015)
    rod('Sponge cell',(xx,hh,z+.026),(xx,hh,z+.027),.0012,'end grain',6)

# Open cells on the torn face have an inset dark core, angled wet highlight
# and a raised ochre rim. Scatter several scales across the full thickness.
for j in range(54):
    xx=x+rng.uniform(-.038,.038)
    hh=y+rng.uniform(.004,.015)
    rad=rng.uniform(.0007,.0021)
    lip=[(xx+rad*cos(t*pi/4),hh+.66*rad*sin(t*pi/4),z+.0274) for t in range(8)]
    centre=(xx+.0002,hh-.00035,z+.02745)
    b.mesh('Pitted sponge face',lip+[centre],[(i,(i+1)%8,8) for i in range(8)],'brown')
    b.mesh('Light cell edge',[lip[5],lip[6],(xx+.0004,hh-rad*.98,z+.0275)],[(0,2,1)],'cream')
# Curled scouring fibres give the green top a rough, uneven silhouette.
for j in range(30):
    xx=x+rng.uniform(-.039,.034)
    zz=z+rng.uniform(-.021,.022)
    dx,dz=rng.uniform(.002,.008),rng.uniform(-.005,.005)
    wire('Abrasive tangle',[(xx,y+.022,zz),(xx+dx*.45,y+.0245,zz+dz*.85),
         (xx+dx,y+.0223,zz+dz)],.00047,'green scourer')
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

# Spun steel camp cup with a folded strap handle. The wide rolled mouth is
# inverted directly onto the drainer to expose the foot ring and maker mark.
cx,cz=1.584,-1.643
spun(b,'Inverted enamel body',cx,cz,[(y+.001,.039),(y+.002,.042),(y+.004,.043),
    (y+.006,.041),(y+.011,.040),(y+.064,.036),(y+.076,.034),(y+.079,.031),
    (y+.081,.027),(y+.081,.001)],'cream')
handle=[(.037,.019),(.043,.016),(.058,.018),(.067,.024),(.070,.034),
        (.070,.053),(.066,.063),(.057,.068),(.041,.069),(.036,.065)]
verts=[]
for dx,dy in handle:
    for dz,t in ((-.006,-.001),(.006,-.001),(.006,.001),(-.006,.001)):
        verts.append((cx+dx+t,y+dy,cz+dz))
b.mesh('Folded enamel handle',verts,[(i*4+j,(i+1)*4+j,(i+1)*4+(j+1)%4,i*4+(j+1)%4)
    for i in range(len(handle)-1) for j in range(4)],'cream',True)
# The body axis sits left of the loop handle. An enamel foot and two chips
# are visible on the upturned base.
rod('Blue enamel foot',(1.586,y+.081,-1.643),(1.586,y+.083,-1.643),.027,'trim',20)
# Irregular enamel chips show the iron substrate at the rim. The cobalt
# pinstripe and raised underside maker ring distinguish the enamelware.
b.material('indigo enamel','#344b68',.25,.32)
for yy,rr in [(y+.001,.041),(y+.007,.040),(y+.081,.027)]:
    spun(b,'Rolled enamel stripe',1.584,-1.643,
         [(yy,rr),(yy+.001,rr+.0008),(yy+.002,rr)],'indigo enamel')
for angle in (.59,1.43,2.18,4.75):
    cx,cz=1.584+.04*cos(angle),-1.643+.04*sin(angle)
    b.ellipsoid('Edge chip',(cx,y+.006,cz),(.004,.003,.004),'patina')
b.text('Enamel foot stamp','No 8',(1.585,y+.084,-1.642),.013,'ink',(0,1,0))
b.category('seasonings')
# A bent pouring neck fits the kettle's forward quarter. The outer cone,
# return lip and dark recessed throat are modeled as separate rings.
b.material('drawn copper','#ab744d',.72,.49)
b.material('old solder','#a0957a',.62,.61)
b.material('heat grip','#493326',0,.70)
from mathutils import Vector
spout=[((.755,.971,-1.554),.030),((.746,.977,-1.535),.0315),
       ((.727,.986,-1.505),.026),((.702,1.007,-1.477),.021),
       ((.687,1.034,-1.459),.016),((.676,1.049,-1.447),.0175),
       ((.674,1.052,-1.444),.020),((.674,1.052,-1.444),.0165),
       ((.683,1.039,-1.454),.013),((.694,1.024,-1.468),.010)]
rings=[]
for i,(p,rad) in enumerate(spout):
    # Keep the return rings perpendicular to the outlet axis.
    if i>=5: axis=Vector((-.011,.015,.012)).normalized()
    else: axis=(Vector(spout[i+1][0])-Vector(spout[max(0,i-1)][0])).normalized()
    u=axis.cross(Vector((0,1,0))).normalized()
    v=axis.cross(u)
    rings.append([tuple(Vector(p)+rad*(u*cos(j*pi/12)+v*sin(j*pi/12))) for j in range(24)])
for i in range(len(rings)-1):
    b.mesh('Drawn pouring neck',rings[i]+rings[i+1],[(j,(j+1)%24,24+(j+1)%24,24+j) for j in range(24)],
        'black' if i>6 else 'old solder' if i==6 else 'drawn copper',True)
b.mesh('Dark kettle throat',rings[-1],[tuple(range(24))],'black')
# The bail runs bow to stern. A turned wooden heat sleeve sits on the top arc.
wire('Wood bail grip',[(.742,1.147,-1.620),(.759,1.155,-1.620),(.778,1.159,-1.620),
    (.806,1.159,-1.620),(.828,1.156,-1.620),(.847,1.149,-1.620)],.009,'heat grip')
for xx in (.773,.781,.810,.818):
    rod('Incised grip ring',(xx-.001,1.158,-1.620),(xx+.001,1.158,-1.620),.0093,'brown')
# Printed paper sleeves are curved, closed meshes with cylindrical UVs.
# The rear seam is hidden against the wall or at the back of the spice rack.
labels=[]
def sleeve(x,z,y,r,h,design,front=pi/2):
    labels.append((x,z,y,r,h,design,front))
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
    band=.081 if item['label']=='OIL' else h*.60
    spun(b,'Jar foot',x,z,[(y,.001),(y,r*.9),(y+.004,r),(y+.013,r)],item['finish'])
    spun(b,'Jar shoulder',x,z,[(y+.013+band,r),(y+h*.86,r*.94),(y+h*.92,r*n),
         (y+h,r*n),(y+h,.001)],item['finish'])
    rod('Screw cap',(x,y+h,z),(x,y+h+.011,z),r*n*1.06,item['lid'],24)
    for j in range(12):
        a=j*pi/6
        xx,zz=x+(r*n*1.05)*cos(a),z+(r*n*1.05)*sin(a)
        rod('Cap knurl',(xx,y+h+.001,zz),(xx,y+h+.010,zz),.0009,item['lid'],6)
    sleeve(x,z,y+.013,r+.0008,.081 if item['label']=='OIL' else h*.60,
           ['OIL','CUMIN','CHILE','PEPPER'].index(item['label']))
    # Beaded foot and molded shoulder catch light independent of the wrapper.
    spun(b,'Thick glass foot',x,z,[(y+.002,r*.98),(y+.005,r*1.025),
        (y+.008,r*1.025),(y+.010,r)],'amber' if item['label']=='OIL' else 'patina')
    if item['label']=='OIL':
        for yy in (.086,.096,.103):
            spun(b,'Bottle grip',x,z,[(y+yy,r),(y+yy+.002,r+.0015),(y+yy+.004,r)],'amber')

# Mixed flour, tomatoes and tea fill the original upper shelf. Replace the
# unlabeled identical cylinders and retain the original timber and bracketry.
for x,rad,h,mat,design in [(.625,.054,.115,'oxide',4),(.773,.060,.151,'cream',5),(.952,.050,.105,'trim',6)]:
    yy,z=1.631,-1.809
    spun(b,'Shelf tin foot',x,z,[(yy,.001),(yy,rad*.92),(yy+.004,rad),(yy+.009,rad)],mat)
    spun(b,'Shelf tin shoulder',x,z,[(yy+h-.011,rad),(yy+h-.004,rad),
        (yy+h,rad+.0015),(yy+h,rad*.95),(yy+h-.002,.001)],mat)
    sleeve(x,z,yy+.009,rad+.001,h-.020,design)
    for h0 in (.003,h-.006):
        spun(b,'Rolled seam',x,z,[(yy+h0,rad),(yy+h0+.002,rad+.002),(yy+h0+.004,rad)],'shine')
    if design==6:
        rod('Tin knob',(x,yy+h,z),(x,yy+h+.011,z),.010,'brass',16)

b.category('real-pantry')
for zz,design in ((-1.20,7),(-1.03,4)):
    # The printed cylinder supplies the full sidewall. A closed sage cylinder
    # beneath it breaks through the simplified phone silhouette on every facet.
    # Keep the rolled feet and shoulders outside the printed band in height.
    spun(b,'Can foot and bottom seam',2.25,zz,[(1.1935,.001),(1.1935,.0565),
         (1.196,.0611),(1.1995,.0611),(1.2015,.0595),(1.2061,.0597)],'patina')
    sleeve(2.25,zz+.175,1.206,.0607,.149,design,pi)
    spun(b,'Can shoulder',2.25,zz,[(1.3549,.0597),(1.358,.0600),
         (1.361,.0604)],'patina')
    spun(b,'Rolled pantry lid',2.25,zz,[(1.359,.0605),(1.362,.062),(1.369,.062),
         (1.370,.059),(1.368,.055),(1.368,.001)],'shine')
    for rr in (.043,.049):
        spun(b,'Embossed lid ring',2.25,zz,[(1.368,rr),(1.370,rr-.0015),
             (1.368,rr-.003)],'patina')
    if design==4:
        loop=[(2.247+.009*cos(k*pi/8),1.371,zz+.012+.015*sin(k*pi/8)) for k in range(17)]
        wire('Pull ring',loop,.0016,'shine')
        rod('Tab rivet',(2.247,1.369,zz-.002),(2.247,1.372,zz-.002),.004,'patina',10)
# The original rack has two tins on its waist shelf and room for one at
# the aft end. Shorter provisions fill part of the lower shelf.
for x,y,z,r,h,finish,words in [
    (2.247,1.1935,-1.371,.054,.159,'oxide','BEANS'),
    (2.241,.4435,-1.354,.064,.083,'trim','FISH'),
    (2.241,.4435,-1.199,.061,.139,'cream','CORN'),
    (2.247,.4435,-1.053,.060,.115,'red','PASTE')]:
    spun(b,'Rolled provision foot',x,z,[(y,.001),(y,r),(y+.003,r+.002),(y+.010,r)],'patina')
    spun(b,'Rolled provision lid',x,z,[(y+h-.012,r),(y+h-.009,r),(y+h-.005,r+.002),(y+h,r+.002),(y+h,r-.004),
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
# Bolt the shelving to the aft transverse wall (forward skin x=2.3575).
# Three original decks and a supplemental half-height shelf share two
# drilled uprights. The feet under the outer rail reach the deck.
box('Infill pantry shelf',(2.246,.782,-1.16),(.190,.021,.605),'wood',.004)
for zz in (-1.44,-.88):
    box('Slotted rail against bulkhead',(2.349,.994,zz),(.017,1.385,.030),'trim',.002)
    for h in (.393,.702,1.127,1.550):
        rod('Wall coach screw',(2.332,h,zz),(2.344,h,zz),.009,'patina',6)
    for h in (.43,.782,1.18,1.52):
        box('Shelf bearer',(2.247,h-.026,zz),(.198,.024,.022),'trim',.003)
        wire('Gusset',( (2.338,h-.137,zz),(2.16,h-.038,zz),(2.338,h-.038,zz) ),.006,'steel')
    box('Anchored foot',(2.146,.008,zz),(.055,.016,.059),'patina',.003)
    rod('Rail foot',(2.146,.016,zz),(2.146,.415,zz),.009,'steel')
rod('Retaining rod',(2.149,.846,-1.447),(2.149,.846,-.88),.005,'steel')
for ix,(zz,rr,hh,design) in enumerate([(-1.374,.050,.114,4),(-1.256,.053,.148,5),
        (-1.127,.058,.096,7),(-.989,.053,.134,6)]):
    y0=.7925
    spun(b,'Infill tin foot',2.244,zz,[(y0,.001),(y0,rr),(y0+.003,rr+.0015),(y0+.008,rr)],'patina')
    spun(b,'Infill tin lid',2.244,zz,[(y0+hh-.010,rr),(y0+hh-.006,rr),(y0+hh-.004,rr+.0015),(y0+hh,rr+.0015),
         (y0+hh,rr-.002),(y0+hh-.002,.001)],'patina')
    sleeve(2.244,zz+.175,y0+.008,rr+.0008,hh-.018,design,pi)
# The source rack, its repairs and the streamed ration move in the runtime.
# Offset the matching authored overlay here before its static draw batches bake.
for (room,_),(points,_,_,_) in b.batches.items():
    if room=='real-pantry':
        points[:]=[(xx,yy-.175,hh) for xx,yy,hh in points]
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

# One printed-paper draw batch contains all label cylinders. UVs point
# directly into a 2-column x 4-row atlas generated by the packer.
paper=bpy.data.materials.new('printed pantry sleeves')
paper.use_nodes=True
paper.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.78
vertices,faces,uvs=[],[],[]
for x,z,y,r,h,design,front in labels:
    offset=len(vertices)
    col,row=design%2,design//2
    for step in range(33):
        u=step/32
        angle=front+(u-.5)*2*pi
        for v in (0,1):
            vertices.append((x+r*cos(angle),-(z+r*sin(angle)),y+h*v))
            uvs.append(((col+.012+.976*(1-u))/2,1-(row+.012+.976*(1-v))/4))
    for j in range(32):
        a=offset+2*j
        faces.append((a,a+1,a+3,a+2))
mesh=bpy.data.meshes.new('Curved printed wrappers')
mesh.from_pydata(vertices,[],faces)
mesh.update()
uv=mesh.uv_layers.new(name='Labels')
for poly in mesh.polygons:
    poly.use_smooth=True
    for k in poly.loop_indices:
        uv.data[k].uv=uvs[mesh.loops[k].vertex_index]
obj=bpy.data.objects.new(mesh.name,mesh)
bpy.context.collection.objects.link(obj)
mesh.materials.append(paper)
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
# The source shows its kettle lid leaning beside the pot. Rotate the lid
# around the published disk normal, rest it in the opening, then resize both
# around the base centre to preserve its handle, lugs and pouring lip.
kettle=next(o for o in imported if o.type=='MESH' and o.name.startswith('kettle_camping'))
lid=next(o for o in imported if o.type=='MESH' and o.name.startswith('kettle_lid'))
scale=.65
mount=Matrix.Translation(Vector((.795,1.620,.909)))@Matrix.Scale(scale,4)
base=Vector((.31288,.37939,0))
upright=Vector((.09063,-.94418,-.31672)).rotation_difference(Vector((0,0,1))).to_matrix().to_4x4()
lid_world=upright@lid.matrix_world
coords=[lid_world@v.co for v in lid.data.vertices]
centre=Vector(tuple((max(p[i] for p in coords)+min(p[i] for p in coords))/2 for i in range(3)))
centre.z=min(p.z for p in coords)
k_world=kettle.matrix_world.copy()
kettle.parent=None
kettle.matrix_world=mount@Matrix.Translation(-base)@k_world
lid.parent=None
lid.matrix_world=mount@Matrix.Translation(Vector((0,0,.191)))@Matrix.Translation(-centre)@lid_world
pots.extend((kettle,lid))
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
    white=bpy.data.images.new('paper UV placeholder',width=2,height=2)
    white.filepath_raw=str(Path(tmp)/'paper.png')
    white.file_format='PNG'
    white.save()
    image=paper.node_tree.nodes.new('ShaderNodeTexImage')
    image.image=white
    paper.node_tree.links.new(image.outputs['Color'],paper.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    bpy.ops.export_scene.gltf(filepath=str(raw),export_animations=False,export_yup=True,
        export_vertex_color='MATERIAL',export_tangents=True,export_image_format='AUTO')
    run(['node',str(SCRIPTS/'pack-realism-galley.mjs'),str(raw),str(OUT)],check=True)

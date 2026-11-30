"""The solo washroom, mess and cab. Positions are metres above the finished deck."""
from math import cos, pi, sin, tau
from pathlib import Path
import runpy
from subprocess import run
from tempfile import TemporaryDirectory

import bpy


def pipe(b,name,points,r,mat):
    for a,c in zip(points,points[1:]):
        b.rod(name,a,c,r,mat,10)


def washroom(b):
    b.category('wash-kit')
    box,rod=b.box,b.rod
    for x in (2.57,2.87):
        pipe(b,'Rebent basin stay',[(x,.60,-1.88),(x,.738,-1.665),(x,.738,-1.88)],.012,'steel')
    pipe(b,'Offset cistern pipe',[(4.071,1.197,-1.41),(4.071,.410,-1.41),
         (4.048,.372,-1.41),(3.981,.351,-1.41)],.026,'steel')
    # Sleeve the actual risers, stopping short of mixer, chain and elbow.
    for x,z,r,sections in [(3.17,-1.86,.034,[(.16,.88),(1.014,1.39),(1.40,1.75)]),
                            (4.071,-1.41,.045,[(.475,.82),(.83,1.17)])]:
        for low,high in sections:
            rod('Split foam sleeve',(x,low,z),(x,high,z),r,'rubber',16)
            for y in (low+.028,high-.043):
                rod('Foil tape band',(x,y,z),(x,y+.025,z),r+.002,'foil',16)
            pipe(b,'Slit in pipe foam',[(x-.005,low+.058,z+r),(x-.004,high-.046,z+r)],.0018,'black')
    box('Cabinet folded flange',(2.717,1.42,-1.898),(.47,.402,.035),'steel',.009)
    box('Aid tin body',(2.717,1.42,-1.835),(.392,.355,.112),'oxide',.014)
    box('Pressed lid',(2.717,1.42,-1.772),(.396,.354,.019),'enamel',.013)
    for x in (2.507,2.927):
        for y in (1.25,1.59):
            rod('Mounting screw',(x,y,-1.882),(x,y,-1.873),.009,'steel',8)
    for y in (1.32,1.52):
        rod('Piano hinge',(2.521,y-.026,-1.772),(2.521,y+.026,-1.772),.008,'steel')
    box('Case latch',(2.909,1.43,-1.763),(.025,.067,.025),'brass',.004)
    box('Bandage cross',(2.717,1.455,-1.761),(.094,.032,.002),'red')
    box('Bandage cross',(2.717,1.455,-1.760),(.031,.095,.002),'red')
    b.text('Stencilled legend','FIRST AID',(2.717,1.344,-1.760),.028,'label ink',(0,0,1))
    # Pleats converge at the hanging loop. The lower hem carries its own weight.
    box('Hook rail',(3.835,1.48,-1.889),(.45,.056,.038),'wood',.006)
    for x in (3.685,3.822,3.989):
        pipe(b,'Bent hook',[(x,1.48,-1.872),(x,1.444,-1.825),(x,1.459,-1.804)],.007,'brass')
    verts=[]
    for j in range(8):
        v=j/7
        for i in range(13):
            u=i/12
            verts.append((3.822+(u-.5)*(.018+.24*sin(v*pi/2))+.008*v,
                          1.43-.406*v+.014*v*cos(u*tau),
                          -1.822+v*(.013*sin(u*3*tau+.8*v)+.005)))
    b.mesh('Hanging waffle towel',verts,[(j*13+i,j*13+i+1,(j+1)*13+i+1,(j+1)*13+i)
                                          for j in range(7) for i in range(12)],'flax',True)
    pipe(b,'Towel hanging loop',[(3.815,1.428,-1.822),(3.823,1.464,-1.809),(3.83,1.428,-1.823)],.004,'linen')
    # A narrow foot against the liner puts the heavy bladder outside the shower stance.
    x,z=3.55,-1.766
    box('Crate foot',(x,.020,z),(.322,.026,.211),'rubber',.005)
    box('Crate bottom',(x,.041,z),(.339,.021,.240),'surplus',.004)
    for side in (-1,1):
        box('End wall',(x+side*.164,.118,z),(.014,.151,.234),'surplus',.005)
        box('Crate face',(x,.110,z+side*.113),(.325,.144,.012),'surplus',.004)
        box('Stiffened edge',(x,.184,z+side*.113),(.34,.013,.020),'trim',.002)
    pressing=runpy.run_path(str(Path(__file__).with_name('period-cab.py')))['pressing']
    pressing(b,'Seamed water bag',[(x,.064,z,.29,.19,.03),(x,.18,z,.304,.204,.035),
             (x,.226,z,.313,.209,.046),(x+.005,.276,z,.289,.17,.048),
             (x+.008,.296,z,.197,.125,.040)],'water skin')
    rod('Bladder neck',(x+.087,.286,z),(x+.087,.316,z),.024,'trim')
    rod('Filler cap',(x+.087,.314,z),(x+.087,.328,z),.029,'enamel',16)
    for dx in (-.073,.040):
        # Flat webbing over the bag, fixed to the hull cleats at the back.
        points=[(.120,.056),(.125,.184),(.107,.231),(.087,.277),(.061,.2975),
                (.035,.2985),(-.052,.2985),(-.068,.295),(-.090,.276),(-.138,.224)]
        vs=[(x+dx+w,h,z+off) for off,h in points for w in (-.010,.010)]
        b.mesh('Bladder lashing',vs,[(i,i+1,i+3,i+2) for i in range(0,len(vs)-2,2)],'webbing')
        box('Bladder cleat',(x+dx,.227,-1.906),(.046,.038,.028),'steel',.004)
        box('Cam buckle',(x+dx,.123,z+.125),(.029,.030,.010),'brass',.002)


def spun(b,name,x,z,profile,material):
    n=32
    vs=[(x+r*cos(i*tau/n),h,z+r*sin(i*tau/n)) for h,r in profile for i in range(n)]
    b.mesh(name,vs,[(j*n+i,(j+1)*n+i,(j+1)*n+(i+1)%n,j*n+(i+1)%n)
                     for j in range(len(profile)-1) for i in range(n)],material,True)


def mess(b):
    b.category('mess-kit')
    box,rod=b.box,b.rod
    x,z=1.248,1.49
    spun(b,'Chipped camp cup',x,z,[(.780,.032),(.786,.043),(.871,.050),(.876,.051),
            (.878,.047),(.870,.046),(.797,.039),(.796,.001)],'cream')
    spun(b,'Dark rolled lip',x,z,[(.872,.050),(.876,.052),(.879,.049),(.876,.046)],'cobalt case')
    rod('Cold coffee',(x,.837,z),(x,.838,z),.043,'coffee',24)
    pipe(b,'Enamel loop',[(x+.046,.860,z),(x+.068,.858,z),(x+.076,.847,z),
                           (x+.075,.820,z),(x+.067,.809,z),(x+.044,.811,z)],.0045,'cobalt case')
    box('Field notebook cover',(1.15,.782,.641),(.202,.011,.144),'cobalt case',.004)
    box('Paper block',(1.15,.792,.641),(.197,.012,.138),'linen',.003)
    box('Field notebook lid',(1.15,.800,.641),(.202,.005,.144),'surplus',.002)
    box('Gaffer label',(1.125,.804,.645),(.065,.001,.113),'paper')
    b.text('Notebook ink','FIELD LOG',(1.125,.805,.645),.018,'label ink',(0,1,0),marker=True)
    box('Elastic',(1.219,.804,.641),(.009,.003,.144),'rubber')
    rod('Grease pencil',(1.03,.782,.542),(1.03,.782,.692),.0047,'red',8)
    # A threaded clamp bears against the underside of the existing table edging.
    box('Top jaw',(.778,.787,1.50),(.080,.018,.043),'trim',.003)
    box('Clamp spine',(.731,.752,1.50),(.016,.086,.043),'trim',.003)
    box('Lower jaw',(.756,.706,1.50),(.062,.014,.040),'trim',.003)
    rod('Clamp screw',(.775,.690,1.50),(.775,.719,1.50),.005,'steel',8)
    rod('Clamp pad',(.775,.716,1.50),(.775,.720,1.50),.014,'rubber')
    rod('Thumb bar',(.775,.690,1.478),(.775,.690,1.523),.004,'steel')
    pipe(b,'Bent reading arm',[(.775,.791,1.50),(.775,1.082,1.50),
                               (.801,1.174,1.498),(.903,1.248,1.49),(.966,1.244,1.48),(.97,1.229,1.48)],.009,'trim')
    spun(b,'Amber lamp shade',.97,1.48,[(1.231,.015),(1.221,.030),(1.181,.061),
          (1.176,.063),(1.173,.059),(1.214,.028)],'ochre')
    b.category('reading-bulb')
    b.ellipsoid('Warm diffuser',(.97,1.190,1.48),(.058,.037,.058),'cream')
    b.category('mess-kit')
    pipe(b,'Reading light flex',[(.77,1.189,1.50),(.763,1.07,1.50),(.764,.806,1.52),
         (.734,.781,1.534),(.741,.709,1.535),(.80,.694,1.63),(1.081,.696,1.629),(1.081,.684,1.602)],.0035,'black')
    # The window seat takes the stores. The other two cushions remain accessible.
    box('Seat kit bag',(1.914,.579,1.61),(.327,.171,.389),'surplus',.022)
    for i in range(3):
        box('Folded wool layer',(1.91+i*.003,.68+.029*i,1.601-i*.004),
            (.292-.007*i,.035,.340-i*.013),'wool',.012)
    for dx in (-.085,-.070,.097):
        box('Woven blanket stripe',(1.915+dx,.756,1.591),(.007,.002,.297),'flax',.001)
    for z in (1.499,1.713):
        box('Seat strap',(1.917,.756,z),(.312,.008,.025),'webbing',.002)
        for xx in (1.751,2.082):
            box('Webbing over bag',(xx,.62,z),(.011,.269,.025),'webbing',.003)
        pipe(b,'Seat frame tie',[(1.751,.492,z),(1.765,.437,z),(1.805,.391,z)],.008,'webbing')
        box('Cam buckle',(1.744,.629,z),(.018,.034,.037),'brass',.003)


def cab(b):
    b.category('cab-kit')
    box,rod=b.box,b.rod
    # Mount a receive-only set on the outboard end of the navigator's shelf.
    x,z=-3.532,-1.731
    box('Receiver tray',(x,.806,z),(.221,.023,.185),'steel',.004)
    box('HF receiver',(x,.870,z),(.179,.11,.167),'surplus',.009)
    box('Receiver fascia',(x+.091,.871,z),(.005,.105,.160),'rubber',.003)
    box('Scale glass',(x+.095,.891,z-.023),(.003,.025,.086),'glass',.002)
    for i in range(9):
        box('Scale tick',(x+.098,.892,z-.059+.009*i),(.001,.007 if i%3 else .014,.001),'cream')
    box('Tuning needle',(x+.099,.892,z-.040),(.002,.023,.002),'red')
    rod('Headphone socket',(x+.090,.869,z+.049),(x+.094,.869,z+.049),.009,'steel',12)
    rod('Socket bore',(x+.094,.869,z+.049),(x+.095,.869,z+.049),.005,'black',12)
    for dz in (-.045,.037):
        rod('Knurled dial',(x+.090,.846,z+dz),(x+.104,.846,z+dz),.014,'black',14)
    for xx in (x-.067,x+.05):
        box('Webbing over scanner',(xx,.930,z),(.015,.009,.18),'webbing',.002)
        for side in (-1,1):
            box('Webbing return',(xx,.867,z+side*.089),(.015,.118,.008),'webbing')
    box('Receiver tag',(x+.004,.928,z+.005),(.056,.002,.147),'paper',.001)
    b.text('Receiver tag ink','HF / VOICE',(x-.008,.930,z+.005),.018,'label ink',(0,1,0),marker=True)
    b.text('Receiver tag ink','PASSIVE ONLY',(x+.012,.930,z+.005),.016,'label ink',(0,1,0),marker=True)
    for dz in (-.064,.061):
        rod('Tray mounting bolt',(x+.101,.814,z+dz),(x+.101,.822,z+dz),.006,'oxide',6)
    rod('Grease pencil',(-3.585,.800,-1.10),(-3.435,.800,-1.108),.005,'red',8)
    pipe(b,'Aerial lead',[(x-.088,.862,z-.064),(x-.119,.854,z-.079),
         (x-.125,.824,-1.870),(x-.125,.843,-1.896)],.005,'rubber')
    # Quilts roll up individually so a failed strap cannot obscure the other panes.
    for i,cz in enumerate((-1.5,-.5,.5,1.5)):
        xx=-3.444
        rod('Rolled windscreen quilt',(xx,1.996,cz-.405),(xx,1.996,cz+.405),.052,
            'flax' if i%2 else 'linen',24)
        box('Folded free edge',(xx+.027,1.952,cz),(.026,.010,.80),'linen',.003)
        for end in (-1,1):
            z=cz+end*.297
            rod('Roll tie',(xx,1.996,z-.012),(xx,1.996,z+.012),.055,'webbing',20)
            box('Roll keeper',(xx+.049,1.997,z),(.013,.029,.030),'brass',.002)
            box('Hanging strap',(xx,2.051,z),(.021,.066,.026),'webbing',.002)
            box('Overhead foot',(xx,2.083,z),(.064,.010,.045),'steel',.003)
        # A narrow spiral lies flush on the end grain of the rolled blanket.
        hem=[]
        for j in range(43):
            a=tau*j/18
            r=.006+.041*j/42
            hem.extend((xx+(r+dr)*cos(a),1.996+(r+dr)*sin(a),cz+.406)
                       for dr in (-.0016,.0016))
        b.mesh('Rolled hem',hem,[(j,j+1,j+3,j+2) for j in range(0,len(hem)-2,2)],'cab stripe')
    # Window-side emergency tools sit outboard of the steering lever's travel.
    box('Recovery board',(-3.03,.831,1.897),(.40,.257,.024),'wood',.006)
    for xx in (-3.19,-2.87):
        for y in (.735,.925):
            rod('Backboard screw',(xx,y,1.885),(xx,y,1.879),.008,'steel',8)
    z=1.846
    rod('Torch body',(-3.17,.873,z),(-2.992,.873,z),.021,'rubber',16)
    rod('Torch bezel',(-3.202,.873,z),(-3.158,.873,z),.029,'ochre',18)
    rod('Torch lens',(-3.204,.873,z),(-3.202,.873,z),.023,'glass',18)
    for xx in (-3.136,-3.03):
        box('Torch cradle',(xx,.873,1.870),(.020,.044,.033),'trim',.004)
        rod('Torch keeper',(xx-.009,.873,z),(xx+.009,.873,z),.023,'webbing',14)
    rod('Rescue hammer handle',(-2.951,.731,z),(-2.951,.910,z),.014,'ochre',12)
    box('Covered hammer head',(-2.951,.914,z),(.095,.036,.041),'rubber',.005)
    box('Belt clip',(-2.951,.812,1.864),(.033,.040,.044),'trim',.004)


def charts():
    # Bake one original print into the GLB. Both pieces use the same ink and UVs.
    root=Path(__file__).resolve().parents[1]
    with TemporaryDirectory() as temp:
        raster=str(Path(temp)/'DFW.png')
        run(['node','--input-type=module','-e',
             "import sharp from 'sharp'; await sharp(process.argv[1]).png({palette:true,colours:96,dither:0}).toFile(process.argv[2])",
             str(root/'art/dfw-field-map.svg'),raster],cwd=root,check=True)
        image=bpy.data.images.load(raster)
        image.pack()
    mat=bpy.data.materials.new('Highway paper')
    mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=.92
    tex=mat.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image=image
    mat.node_tree.links.new(tex.outputs['Color'],shader.inputs['Base Color'])
    # The folded section on the cab board omits the western margin of the table copy.
    for name,x,y,z,w,d,left,right in [('mess',1.10,.778,1.19,.73,.47,0,1),
                                      ('cab',-3.51,.795,-1.383,.465,.319,.22,.905)]:
        verts=[];uv=[];faces=[]
        for j in range(3):
            for i in range(7):
                u=i/6;v=j/2
                rise=(.006 if i%2 else .0004)+(.0018 if j==1 else 0)
                if name=='mess' and i<=1 and j>=1: rise=.002
                verts.append((x+(v-.5)*d,-z+(u-.5)*w,y+rise))
                uv.append((left+(right-left)*u,1-v))
                if i<6 and j<2:
                    k=j*7+i;faces.append((k,k+7,k+8,k+1))
        mesh=bpy.data.meshes.new(name+' folds')
        mesh.from_pydata(verts,[],faces);mesh.update()
        layer=mesh.uv_layers.new(name='Printed sheet')
        for loop in mesh.loops:
            layer.data[loop.index].uv=uv[loop.vertex_index]
        ao=mesh.uv_layers.new(name='Local occlusion')
        for corner in ao.data: corner.uv=(1,.5)
        obj=bpy.data.objects.new('route-sheet__'+name,mesh)
        bpy.context.collection.objects.link(obj);mesh.materials.append(mat)


def build(b):
    b.material('ochre','#c78b43',.32)
    b.material('coffee','#4c3426',.04)
    b.material('flax','#899786',rough=.93)
    b.material('water skin','#5b7678',rough=.87)
    washroom(b)
    mess(b)
    cab(b)
    charts()

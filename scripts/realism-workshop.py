"""Rebuildable shop fittings for the existing deck-relative robotics kit."""
import json
import struct
from math import pi
from random import Random
from subprocess import run

import bpy
from mathutils import Matrix, Vector

def build(ctx, directory):
    box,tube,path,ring,mesh = (ctx[k] for k in ('box','tube','path','ring','mesh'))
    palette,root=ctx['palette'],ctx['ROOT']
    palette.update({
        'enamel':('toolbox','824d3e'),'reveal':('toolbox','4e3933'),
        'flake':('metal','a08a70'),'hardboard':('paint','696951'),
        'lamp':('paint','c4c1a5'),'spring':('metal','829396'),
        'glass':('glass','c4dfd9'),'diffuser':('diffuser','fff1c5'),
    })
    def bore(p,normal,outer,inner,h,mat,n=32):
        axis=Vector(normal).normalized()
        u=axis.orthogonal().normalized()
        v=axis.cross(u)
        pts=[Vector(p)+axis*hh+rr*(u*ctx['cos'](i*ctx['tau']/n)+v*ctx['sin'](i*ctx['tau']/n))
             for rr,hh in ((outer,0),(outer,h),(inner,h),(inner,0)) for i in range(n)]
        mesh(pts,[(k*n+i,k*n+(i+1)%n,((k+1)%4)*n+(i+1)%n,((k+1)%4)*n+i)
                  for k in range(4) for i in range(n)],mat)
    def station_dial(y,z):
        tube((.074,y,z),(.061,y,z),.013,'dark',16)
        box((.060,y+.006,z+.003),(.002,.006,.002),'ivory',.0005,.1)
    # Front-accessible, thermostatic low-voltage station; the pencil's silicon lead
    # drops behind the bench nosing and comes up via a clipped cable run.
    for xx in (.080,.155):
        for zz in (.228,.270):
            tube((xx,.8836,zz),(xx,.888,zz),.007,'dark')
    box((.126,.912,.253),(.107,.050,.077),'blue',.005)
    box((.071,.914,.253),(.004,.039,.068),'gunmetal',.0015)
    station_dial(.915,.252)
    box((.068,.924,.273),(.002,.006,.009),'amber',.001)
    tube((.072,.902,.231),(.064,.902,.231),.005,'iron')
    for j in range(6):
        box((.145,.9374,.229+j*.009),(.032,.0008,.0025),'dark',.0004)
    path([(.065,.902,.231),(.049,.898,.225),(.044,.887,.202),(.044,.887,.194),(.044,.882,.190),(.044,.867,.190),
          (.035,.838,.193),(-.235,.837,.193),(-.250,.838,.224),(-.249,.835,.420),
          (-.250,.838,.561),(-.278,.838,.599),(-.281,.853,.603),(-.281,.873,.606),
          (-.275,.886,.611),(-.257,.889,.614),(-.242,.894,.627)],.0023,'dark')
    for zz in (.31,.52):
        path([(-.258,.846,zz),(-.257,.837,zz),(-.253,.833,zz),
              (-.246,.833,zz),(-.242,.837,zz),(-.241,.846,zz)],.0014,'iron',6)
    # A solder reel with radial ports and visible turns shares the rear corner.
    sx,sz=.193,.268
    tube((sx,.884,sz),(sx,.894,sz),.015,'dark')
    for yy in (.894,.925):
        ring(sx,yy,sz,.026,.007,.0028,'blue',22)
        for j in range(4):
            a=j*pi/2+.4
            tube((sx+.018*ctx['cos'](a),yy+.0028,sz+.018*ctx['sin'](a)),
                 (sx+.018*ctx['cos'](a),yy+.0031,sz+.018*ctx['sin'](a)),.003,'dark',8)
    tube((sx,.896,sz),(sx,.925,sz),.020,'solder',24)
    for k in range(7):
        ring(sx,.898+k*.0038,sz,.0207,.018,.0015,'edge',24)
    path([(.193,.904,.289),(.185,.895,.293),(.179,.885,.297),
          (.161,.885,.298),(.152,.886,.294)],.0008,'solder')
    # Adjustable inspection magnifier: formed counterweight base, corrugated
    # flexible stem, two hinge ears and a biconvex lens in a separate open bezel.
    box((.172,.893,.567),(.087,.019,.064),'gunmetal',.005)
    box((.172,.908,.567),(.068,.014,.052),'lamp',.004)
    tube((.176,.914,.567),(.176,.943,.567),.012,'iron',18)
    p0=Vector((.176,.939,.567));p1=Vector((.181,1.151,.610))
    p2=Vector((.137,1.215,.597));p3=Vector((.051,1.173,.566))
    curve=[]
    for j in range(49):
        t=j/48
        curve.append((1-t)**3*p0+3*(1-t)**2*t*p1+3*(1-t)*t*t*p2+t**3*p3)
    for j,(a,b) in enumerate(zip(curve,curve[1:])):
        tube(a,b,.0063,'gunmetal',10)
        tube(a,a.lerp(b,.39),.0068,'spring',10)
    axis=Vector((-.34,.94,.035)).normalized()
    middle=Vector((-.010,1.148,.568))
    tube(curve[-1],middle+Vector((.046,.017,-.002)),.008,'lamp')
    tube((.045,1.169,.555),(.045,1.169,.582),.009,'iron',14)
    bore(middle,axis,.065,.051,.012,'lamp',44)
    bore(middle-axis*.003,axis,.061,.053,.003,'diffuser',44)
    bore(middle+axis*.011,axis,.054,.050,.003,'iron',44)
    u=axis.orthogonal().normalized()
    v=axis.cross(u)
    pts=[]
    for rr,hh in [(.0001,.004),(.025,.0055),(.050,.008),(.050,.009),(.025,.012),(.0001,.013)]:
        pts.extend(middle+hh*axis+rr*(u*ctx['cos'](i*ctx['tau']/40)+v*ctx['sin'](i*ctx['tau']/40)) for i in range(40))
    mesh(pts,[(k*40+i,k*40+(i+1)%40,(k+1)*40+(i+1)%40,(k+1)*40+i)
              for k in range(5) for i in range(40)],'glass')
    # The open cantilever box fits inside the lower catch shelf. Sliding trays
    # leave the well exposed. Pairs of working links join both end panels.
    def tray(cx,cy,cz,width,length,height):
        box((cx,cy+.002,cz),(width,.004,length),'reveal',.0015)
        for sign in (-1,1):
            x=cx+sign*width/2
            box((x,cy+height/2,cz),(.0035,height,length),'enamel',.001)
            tube((x,cy+height,cz-length/2),(x,cy+height,cz+length/2),.003,'flake',8)
            zz=cz+sign*length/2
            box((cx,cy+height/2,zz),(width,height,.0035),'enamel',.001)
    for xx in (-.138,.115):
        for zz in (.614,.948):
            box((xx,.286,zz),(.034,.009,.035),'dark',.002)
    tray(-.008,.290,.779,.296,.405,.069)
    tray(-.133,.363,.779,.137,.397,.036)
    tray(.097,.414,.779,.124,.394,.041)
    # An upright hinged lid with a pressed bead and a waxed paper size chart.
    box((.161,.510,.779),(.006,.165,.392),'enamel',.002)
    for zz in (.612,.945):
        box((.157,.517,zz),(.005,.115,.009),'reveal',.002)
    box((.156,.568,.779),(.006,.008,.319),'flake',.001)
    box((.156,.521,.869),(.002,.057,.089),'ivory',.001)
    for zz in (.593,.965):
        for offset in (0,.030):
            path([(-.071+offset,.335,zz),(-.124+offset,.386,zz)],.005,'iron',8)
            path([(.044+offset,.339,zz),(.091+offset,.432,zz)],.005,'iron',8)
            for x,y in ((-.071+offset,.335),(-.124+offset,.386),(.044+offset,.339),(.091+offset,.432)):
                tube((x,y,zz-.003),(x,y,zz+.003),.006,'brass',10)
    # Socket rail with individually machined hex bores, flanges and drive ends.
    box((-.134,.369,.737),(.047,.008,.265),'dark',.002)
    for j,rr in enumerate((.008,.009,.010,.011,.012,.013,.014,.015)):
        z=.630+j*.030
        h=.035+.002*j
        ring(-.136,.372,z,rr,rr*.66,h,'edge',18)
        ring(-.136,.372+h,z,rr,rr*.65,.002,'iron',6)
        ring(-.136,.373,z,rr+.001,rr-.001,.005,'gunmetal',16)
    for z in (.601,.881):
        box((-.134,.378,z),(.120,.024,.003),'reveal',.001)
    # Knurled extension, loose universal, and a ratchet with a reversing lever.
    tube((-.175,.375,.625),(-.175,.375,.791),.005,'edge',14)
    tube((-.175,.375,.784),(-.175,.375,.810),.008,'iron',14)
    for j in range(5):
        tube((-.175,.375,.788+j*.0035),(-.175,.375,.789+j*.0035),.0084,'edge',12)
    box((.099,.427,.779),(.101,.021,.373),'dark',.005)
    tube((.092,.446,.615),(.098,.446,.787),.007,'edge',14)
    tube((.095,.448,.623),(.095,.448,.685),.012,'dark',14)
    tube((.10,.437,.802),(.10,.455,.802),.022,'iron',22)
    tube((.10,.455,.802),(.10,.459,.802),.013,'edge',20)
    box((.100,.461,.807),(.009,.003,.016),'dark',.001,.38)
    for j in range(4):
        y=.440+j*.0025
        path([(.071+j*.005,y,.934),(.072+j*.005,y,.867+j*.005),
              (.087+j*.005,y,.867+j*.005)],.0024,'gunmetal',6)
    # Exposed inner well contains a chunky driver and a loosely dropped socket.
    tube((-.032,.310,.656),(.009,.310,.809),.005,'edge',12)
    tube((-.040,.314,.615),(-.015,.314,.707),.013,'amber',14)
    ring(-.032,.294,.889,.021,.013,.034,'edge',12)
    # A long combination spanner rests between the inner well and front-tray rim.
    box((-.018,.311,.811),(.092,.030,.131),'amber',.008,-.16)
    for j in range(2):
        tube((-.035+j*.020,.329,.749),(-.021+j*.020,.329,.862),.006,'edge')
    tube((-.046,.352,.797),(.013,.321,.626),.007,'edge',10)
    bore((-.048,.351,.797),(-.12,.97,.2),.018,.010,.006,'iron',16)
    for side in (-1,1):
        path([(.013,.321,.626),(.013+side*.010,.320,.617),
              (.014+side*.011,.321,.607)],.004,'edge',8)
    # Visible scuffs concentrate on corners and on the toolbox front.
    r=Random(593)
    for k in range(41):
        x,y,z=-.203,.370+r.uniform(.002,.023),r.uniform(.59,.968)
        box((x,y,z),(.0005,r.uniform(.0007,.002),r.uniform(.002,.011)),'flake',0)
    # Face the preserved plywood backing with a drilled, scuffed hardboard liner.
    # Scale is physical; hole pitch 25.4 mm with offset highlights inside each bore.
    panel_img=directory/'workshop-board.png'
    chars=['<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512" viewBox="0 0 840 420">',
       '<rect width="840" height="328" fill="#777458"/>']
    for j in range(4000):
        xx=r.uniform(0,840); yy=r.uniform(0,328)
        chars.append(f'<path d="M{xx:.1f},{yy:.1f}l{r.uniform(.5,8):.1f},.4" stroke="{r.choice(("#343b2e","#cab682","#9b9370"))}" opacity="{r.uniform(.08,.32):.2f}" stroke-width="{r.uniform(.4,1.1):.1f}"/>')
    for j in range(12):
        for i in range(32):
            xx=24+i*25.4;yy=22+j*25.4
            chars.append(f'<circle cx="{xx:.1f}" cy="{yy+1:.1f}" r="3.1" fill="#a99f76"/><circle cx="{xx:.1f}" cy="{yy:.1f}" r="2.9" fill="#393c2f"/><circle cx="{xx-.2:.1f}" cy="{yy-.3:.1f}" r="1.7" fill="#292e26"/>')
    # An empty outline and screw marks record the previous owner's tool layout.
    chars.append('<path d="M213 70q-15 2-12 17l8 14-5 90q-1 8 6 9t7-9l3-89 11-13q7-12-4-19l-3 12-8 3-5-5z" fill="none" stroke="#c0b68c" stroke-width="2.3" opacity=".70"/>')
    for xx,yy,s in ((56,23,'DRIVERS'),(295,23,'METRIC'),(478,303,'RETURN BITS')):
        chars.append(f'<g transform="translate({xx} {yy}) rotate(-2)"><rect x="-4" y="-10" width="{len(s)*6.6+6}" height="15" fill="#b8ac88"/><text y="1" font-family="sans-serif" font-weight="700" font-size="10" fill="#3c4033">{s}</text></g>')
    chars.append('<g transform="translate(4 333)"><rect width="136" height="80" rx="2" fill="#c8b996"/><rect x="4" y="4" width="128" height="14" fill="#444b45"/><text x="8" y="14" font-size="9" font-family="sans-serif" font-weight="bold" fill="#eee4ca">METRIC  /  1/4 DRIVE</text>')
    for i,(mm,frac) in enumerate(((6,'1/4'),(8,'5/16'),(10,'3/8'),(11,'7/16'),(13,'1/2'))):
        y=27+i*10
        chars.append(f'<text x="10" y="{y}" font-size="8" font-family="monospace" fill="#35413a">{mm:02d} MM</text><text x="67" y="{y}" font-size="8" font-family="monospace" fill="#35413a">{frac} IN</text><path d="M6 {y+2}h120" stroke="#877f69" stroke-width=".7"/>')
    chars.append('<ellipse cx="24" cy="44" rx="17" ry="5.8" stroke="#8e4a38" fill="none"/><text x="8" y="77" font-size="6" font-family="sans-serif" fill="#4b483c">NEAREST SIZE    /    SHOP COPY</text></g>')
    chars.append('<g transform="translate(150 334)"><rect width="182" height="32" rx="2" fill="#444944"/><rect x="2" y="2" width="178" height="28" fill="none" stroke="#b5ad92"/><text x="9" y="23" font-size="20" font-weight="bold" font-family="sans-serif" fill="#cfc6aa">SOCKET SET</text><text x="143" y="23" font-size="16" font-family="sans-serif" fill="#cfc6aa">1/4</text></g>')
    chars.append('<g transform="translate(343 334)"><rect width="153" height="45" fill="#35413d"/><text x="4" y="17" font-size="15" font-family="sans-serif" font-weight="bold" fill="#d5c5a4">TEMP / SET</text><text x="5" y="36" font-size="11" font-family="sans-serif" fill="#d5c5a4">24 V   /   60 W</text></g>')
    chars.append('</svg>')
    panel_svg=directory/'workshop-board.svg'
    panel_svg.write_text(''.join(chars),encoding='utf8')
    run(['node','--input-type=module','-e',"import sharp from 'sharp';await sharp(process.argv[1]).png().toFile(process.argv[2]);",str(panel_svg),str(panel_img)],cwd=root,check=True)
    def front_panel():
        surfaces=[
            (.219,.300,1.139,1.046,1.374,(0,0,840,328)),
            (.1548,.825,.913,.494,.548,(4,333,140,413)),
            (-.2040,.692,.811,.373,.394,(150,334,332,366)),
            (.0687,.239,.268,.929,.936,(343,334,496,379)),
        ]
        points=[];uvs=[];faces=[]
        for x,z0,z1,y0,y1,(left,top,right,bottom) in surfaces:
            start=len(points)
            points.extend((x,-zz,yy) for zz,yy in ((z0,y0),(z0,y1),(z1,y1),(z1,y0)))
            uvs.extend((u/840,1-v/420) for u,v in ((left,bottom),(left,top),(right,top),(right,bottom)))
            faces.append((start,start+3,start+2,start+1))
        data=bpy.data.meshes.new('Tool board and shop labels')
        data.from_pydata(points,[],faces)
        data.update()
        layer=data.uv_layers.new(name='Board face')
        # Smaller deck z is at the viewer's left from the bench aisle.
        for loop in data.loops:
            layer.data[loop.index].uv=uvs[loop.vertex_index]
        obj=bpy.data.objects.new('Perforated fiberboard facing',data)
        bpy.context.collection.objects.link(obj)
        mat=bpy.data.materials.new('Drilled and oil-marked fiberboard')
        mat.use_nodes=True
        s=mat.node_tree.nodes.get('Principled BSDF')
        s.inputs['Roughness'].default_value=.86
        tex=mat.node_tree.nodes.new('ShaderNodeTexImage')
        tex.image=bpy.data.images.load(str(panel_img))
        mat.node_tree.links.new(tex.outputs['Color'],s.inputs['Base Color'])
        data.materials.append(mat)
    front_panel()
    for zz in (.318,1.12):
        for yy in (1.063,1.352):
            tube((.220,yy,zz),(.216,yy,zz),.005,'iron',12)
            box((.2158,yy,zz),(.0008,.0012,.006),'dark',0)
    # Real desk-tool geometry and scanned finishes from the existing fittings pack.
    source=(root/'public/models/fittings.glb').read_bytes()
    js=struct.unpack_from('<I',source,12)[0]
    doc=json.loads(source[20:20+js])
    scenes={s['name']:s for s in doc['scenes']}
    for key,cy,cz,height,tilt in [('pliers',1.218,.451,.181,-.07),('screwdrivers',1.216,.357,.214,.025)]:
        node=doc['nodes'][scenes[key]['nodes'][0]]
        gltf={**doc,'nodes':[node],'scenes':[{'name':key,'nodes':[0]}],'scene':0}
        data=json.dumps(gltf,separators=(',',':')).encode()
        data+=b' '*(-len(data)%4)
        packed=struct.pack('<4sII',b'glTF',2,20+len(data)+len(source)-20-js)+struct.pack('<I4s',len(data),b'JSON')+data+source[20+js:]
        asset=directory/f'{key}.glb'
        asset.write_bytes(packed)
        existing=set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(asset))
        sources=[o for o in set(bpy.data.objects)-existing if o.type=='MESH']
        for o in sources:
            pts=[o.matrix_world@v.co for v in o.data.vertices]
            lo=Vector(min(p[i] for p in pts) for i in range(3))
            hi=Vector(max(p[i] for p in pts) for i in range(3))
            order=sorted(range(3),key=lambda i:hi[i]-lo[i])
            vec=[Vector((int(i==j) for i in range(3))) for j in range(3)]
            from_source=Matrix((vec[order[0]],vec[order[1]],vec[order[2]]))
            if from_source.determinant()<0:from_source[0]*=-1
            scale=height/(hi[order[-1]]-lo[order[-1]])
            mat=Matrix.Translation(Vector((.196,-cz,cy)))@Matrix.Rotation(tilt,4,'X')@Matrix.Diagonal((scale,scale,scale,1))@from_source.to_4x4()@Matrix.Translation(-(lo+hi)/2)
            o.data.transform(mat@o.matrix_world)
            o.parent=None
            o.matrix_world=Matrix.Identity(4)
            o.name='Desk '+key
        # Bent spring-steel keeper traps the waist with its ends on adjacent holes.
        for s in (-1,1):
            z=cz+s*(.016 if key=='pliers' else .032)
            path([(.220,1.223,z),(.205,1.223,z),(.188,1.227,z),(.185,1.233,z)],.0022,'iron')
    # Metric spanners on individual turned hooks. Offset, tapered handle and real
    # ring end complement the scanned red-gripped combination pliers to the left.
    def spanner(cz,length,rr):
        yy=1.302
        bore((.194,yy,cz),(-1,0,0),rr,rr*.58,.005,'edge',18)
        w=rr*.40
        end=yy-length+.017
        outline=[(-w,yy-.004),(-w*.61,yy-.025),(-w*.54,end+.028),
                 (-rr*.88,end+.013),(-rr*1.05,end+.002),(-rr*.70,end-.015),
                 (-rr*.30,end-.017),(-rr*.42,end-.003),(rr*.17,end+.003),
                 (rr*.57,end-.002),(rr*.69,end-.014),(rr*1.0,end-.006),
                 (rr*1.05,end+.008),(rr*.70,end+.019),(w*.65,end+.027),
                 (w*.60,yy-.024),(w,yy-.004)]
        n=len(outline)
        points=[(x,h,cz+dz+.007*(yy-h)/length) for x in (.189,.195) for dz,h in outline]
        mesh(points,[tuple(range(n)),tuple(reversed(range(n,2*n)))]+
            [(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)],'edge')
        box((.1887,yy-length*.46,cz+.003),(.0005,length*.36,.002),'iron',.0002)
        path([(.219,yy+.004,cz),(.193,yy+.004,cz),(.187,yy+.009,cz)],.0024,'brass')
    for zz,length,rr in ((.582,.128,.010),(.632,.153,.012),(.684,.184,.014),(.738,.211,.016)):
        spanner(zz,length,rr)
    # Longer slim handles and the trowel have separate hooks on the surviving panel.
    box((.209,1.109,.977),(.019,.024,.109),'iron',.002)
    for j in range(5):
        zz=.937+j*.019
        tube((.197,1.10,zz),(.197,1.138+j*.003,zz),.003,'edge',6)
        tube((.197,1.10,zz),(.197,1.113,zz),.0045,'gunmetal',6)

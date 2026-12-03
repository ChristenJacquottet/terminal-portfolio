"""Solo conversion of the original aft drying locker. Deck-relative metres."""
from math import cos, sin, tau
from pathlib import Path
import runpy

from mathutils import Vector


def line(b,name,points,r,mat):
    """One continuous skinned hose, including the shoulders of its bends."""
    path=[Vector(p) for p in points]
    verts=[]
    # Carry the section axes around each bend without twisting the tube.
    u=(path[1]-path[0]).orthogonal().normalized()
    for i,p in enumerate(path):
        axis=(path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized()
        u=(u-axis*u.dot(axis)).normalized()
        v=axis.cross(u)
        verts.extend(p+r*(u*cos(j*tau/10)+v*sin(j*tau/10)) for j in range(10))
    b.mesh(name,verts,[(10*i+j,10*i+(j+1)%10,10*i+10+(j+1)%10,10*i+10+j)
                       for i in range(len(path)-1) for j in range(10)],mat,True)


def tape(b,x,y,z,width,words,size):
    # Torn ends and a slightly crooked bottom edge on the equipment face.
    left,right=z-width/2,z+width/2
    b.mesh('Masking tape',[(x,y-.020,left),(x,y-.020,right-.004),(x,y-.006,right),
             (x,y+.003,right-.004),(x,y+.023,right),(x,y+.020,left+.002),
             (x,y+.005,left-.003)],[(6,5,4,3,2,1,0)],'paper')
    b.text('Marker ink',words,(x-.0015,y-size*.27,z),size,'label ink',(-1,0,0),marker=True)


def build(b):
    b.material('clear vinyl','#c5dfd7')
    b.material('water tint','#85aba2',.23)
    b.material('cobalt case','#485f70',.24)
    b.material('stainless','#a4aaa3',.73)
    runpy.run_path(str(Path(__file__).with_name('period-service.py')))['drying_locker'](b,converted=True)
    # The wall in the annotated view is the long side of the galley, not the utility jamb.
    b.category('galley-sill')
    b.box('Folded cap over cut panel',(1.635,.917,-.48),(1.432,.017,.061),'steel',.003)
    for x in (.949,1.716,2.319):
        b.rod('Sill screw',(x,.925,-.48),(x,.929,-.48),.006,'oxide',8)
    for x in (.92,2.35):
        for y in (1.07,1.81):
            b.box('Stripped paint at former joint',(x,y,-.473),(.009,.049,.032),'steel',.002)
    power(b)
    water(b)
    dry_slot(b)


def power(b):
    box,rod=b.box,b.rod
    b.category('core-power')
    for z,w,y,h in [(-.46,.42,.65,.69),(-.065,.351,.62,.59),(.333,.385,.69,.72)]:
        # Thin foil-faced offcuts, creased on a diagonal and taped at mismatched seams.
        left,right=z-w/2,z+w/2
        b.mesh('Creased foil board',[(4.128,y-h/2,left),(4.126,y-h/2,right),
               (4.128,y+h/2,right),(4.126,y+h/2,left),(4.115,y+.026,z-.073)],
               [(0,1,4),(1,2,4),(2,3,4),(3,0,4)],'foil')
        for sign in (-1,1):
            box('Foil tape',(4.117,y+sign*(h/2-.022),z),(.009,.029,w*.72),'foil',.002,(.037*sign,0,0))
    for z in (-.666,.526):
        box('Bolted shelf cleat',(3.915,.327,z),(.395,.040,.055),'trim',.003)
        for x in (3.752,4.06):
            flange=z+(-.018 if z<0 else .018)
            box('Angle fixing flange',(x,.35,flange),(.043,.086,.014),'steel',.003)
            rod('Cleat bolt',(x-.013,.343,flange-.009),(x-.013,.343,flange+.013),.008,'oxide',6)
    box('Ply battery deck',(3.911,.362,-.066),(.397,.030,1.232),'wood',.005)
    box('Front angle iron',(3.708,.369,-.066),(.010,.046,1.234),'steel',.002)
    b.category('core-proxy-batteries')
    cells=[(-.494,.286,'cobalt case','B-01'),(-.17,.303,'surplus',''),(.153,.278,'trim','SPARE')]
    for i,(z,w,finish,label) in enumerate(cells):
        x=3.905
        h=(.272,.294,.265)[i]
        top=.377+h
        box('Scavenged battery',(x,.377+h/2,z),(.285,h,w),finish,.012)
        box('Moulded lid',(x,top-.012,z),(.293,.033,w+.007),'rubber',.007)
        for side,colour in [(-1,'charge red'),(1,'black')]:
            rod('Terminal boot',(x+.065,top+.002,z+side*w*.319),
                (x+.065,top+.027,z+side*w*.319),.017,colour,12)
            line(b,'Short pigtail',[(x+.065,top+.026,z+side*w*.319),
                 (x+.093,top+.042,z+side*w*.319),(4.060,top+.038,z+side*w*.319),
                 (4.074,top+.017,z+side*w*.319),(4.074,.610,z+side*w*.319)],.0055,colour)
        for side in (-1,1):
            box('Tray lashing',(x+side*.146,.377+h/2,z),(.008,h,.027),'webbing')
        box('Lashing over lid',(x,top+.008,z),(.300,.009,.027),'webbing')
        box('Cam buckle',(x-.152,.492,z),(.015,.044,.036),'brass',.002)
        if label:
            tape(b,x-.144,.556,z+.069,.084,label,.019)
        else:
            box('Field patch on cracked casing',(x-.144,.581,z-.087),(.004,.031,.070),'foil',.002,(.21,0,0))
    b.category('core-power')
    box('Insulated cable trunk',(4.079,.605,-.055),(.026,.045,1.165),'trim',.004)
    box('Inverter mounting cleat',(4.054,.784,.415),(.137,.067,.237),'steel',.003)
    box('Blue inverter case',(3.944,.790,.412),(.206,.411,.238),'cobalt case',.011)
    for i in range(7):
        box('Heat sink fin',(3.838,.661+i*.022,.411),(.037,.008,.167),'steel',.001)
    rod('Switch bezel',(3.838,.888,.416),(3.820,.888,.416),.057,'black',24)
    rod('Rotary cutoff',(3.819,.888,.416),(3.801,.888,.416),.043,'charge red',20)
    box('Selector grip',(3.793,.888,.416),(.021,.078,.021),'charge red',.004,(.52,0,0))
    tape(b,3.839,.963,.411,.182,'MAIN / DC',.023)
    box('Warning plate',(3.699,.365,-.060),(.011,.065,.467),'trim',.004)
    b.field_note('core-charge-note',(3.692,.365,-.06),.450,.055,side=True)
    # Continue to the controller already mounted under the porcelain fuse carrier.
    for i,mat in enumerate(('charge red','rubber')):
        x=4.032+i*.023;y=.762+i*.028
        line(b,'Inverter input',[(4.079,.606,.350+i*.065),(4.059,.613,.350+i*.065),
               (4.041,.636,.350+i*.065)],.0075,mat)
        line(b,'House DC pair',[(3.881,.882+i*.030,.526),(3.881,.882+i*.030,.550),
               (3.902,.861+i*.030,.578),(4.0,.805+i*.028,.586),(x,y,.597),
               (x,y,.692),(x,y,.741),(x,y,.935),(4.008,y,1.039),
               (3.981,y+.018,1.087)],.009,mat)
        for z in (.609,.677,.751,.896):
            rod('Loom tie',(x,y,z-.004),(x,y,z+.004),.011,'webbing',10)
        for z in (.546,.704,.735):
            rod('Partition grommet',(x,y,z-.006),(x,y,z+.006),.017,'rubber',12)


def water(b):
    box,rod=b.box,b.rod
    b.category('core-water')
    # The folded service tray has a continuous turned edge between water and power.
    for z in (-.656,.123):
        box('Galvanized bracket',(3.939,.827,z),(.368,.028,.031),'steel',.003)
        line(b,'Shelf brace',[(4.107,.751,z),(3.778,.814,z)],.008,'steel')
    box('Drip tray',(3.918,.849,-.267),(.386,.015,.844),'stainless',.004)
    for z in (-.682,.148):
        box('Tray end',(3.918,.872,z),(.386,.036,.012),'stainless',.002)
    for x in (3.732,4.103):
        box('Tray upstand',(x,.872,-.267),(.011,.036,.840),'stainless',.002)
    for z,mat,title in [(-.489,'stoneware','RAW MELT'),(-.201,'enamel','FILTERED')]:
        h=.262
        box('Salvaged water jug',(3.899,.857+h/2,z),(.234,h,.232),mat,.018)
        box('Moulded shoulder',(3.899,1.119,z),(.210,.043,.216),mat,.015)
        for dz in (-.049,.038):
            box('Handle upright',(3.951,1.153,z+dz),(.024,.059,.017),mat,.005)
        box('Jug handle',(3.951,1.183,z-.005),(.024,.016,.104),mat,.005)
        rod('Jug neck',(3.842,1.137,z),(3.842,1.156,z),.029,mat,16)
        rod('Pierced cap',(3.842,1.155,z),(3.842,1.169,z),.031,'rubber',16)
        box('Jug strap',(3.777,.924,z),(.011,.023,.241),'webbing',.002)
        for side in (-1,1):
            box('Side strap',(3.905,.924,z+side*.119),(.254,.023,.011),'webbing',.002)
            box('Tie lug',(4.031,.893,z+side*.119),(.016,.074,.022),'trim',.002)
        tape(b,3.780,1.027,z,.206,title,.031)
    # Lidded, rolled-rim stainless hopper on its own two wall supports.
    z=-.483;x=3.929
    rings=[(1.412,.071),(1.454,.121),(1.692,.148),(1.707,.151),
           (1.712,.159),(1.724,.157),(1.727,.147),(1.737,.113),(1.740,.002)]
    n=32
    verts=[(x+r*cos(j*tau/n),h,z+r*sin(j*tau/n)) for h,r in rings for j in range(n)]
    b.mesh('Spun hopper and fitted lid',verts,[(k*n+j,(k+1)*n+j,(k+1)*n+(j+1)%n,k*n+(j+1)%n)
           for k in range(len(rings)-1) for j in range(n)],'stainless',True)
    line(b,'Lid handle',[(x,1.737,z-.042),(x,1.770,z-.033),(x,1.772,z+.034),(x,1.736,z+.041)],.008,'trim')
    for dz in (-.067,.067):
        box('Hopper cantilever',(4.003,1.405,z+dz),(.243,.018,.026),'steel',.002)
    rod('Bottom drain',(x,1.387,z),(x,1.415,z),.022,'brass',12)
    for j,fz in enumerate((-.181,.009)):
        box('Filter clamp block',(4.061,1.434,fz),(.136,.039,.055),'trim',.003)
        rod('Filter housing',(3.978,1.249,fz),(3.978,1.481,fz),.059,
            'water tint' if j==0 else 'cream',24)
        rod('Clamp band',(3.978,1.416,fz),(3.978,1.439,fz),.062,'steel',24)
        rod('Filter sump',(3.978,1.230,fz),(3.978,1.249,fz),.051,'trim',16)
        rod('Filter head',(3.978,1.48,fz),(3.978,1.536,fz),.068,'cobalt case',20)
        box('Index tag',(3.915,1.432,fz),(.009,.046,.071),'paper',.003)
        b.text('Stage number',str(j+1),(3.908,1.423,fz),.033,'label ink',(-1,0,0))
    # Pump beside the jugs. Delivery crosses the starboard cheek and the washroom partition.
    box('Pump mount',(4.059,1.015,.068),(.127,.058,.109),'trim',.004)
    rod('12V motor',(3.974,.932,.069),(3.974,1.039,.069),.047,'black',16)
    rod('Pump head',(3.974,1.039,.069),(3.974,1.095,.069),.052,'cobalt case',16)
    tape(b,3.925,1.016,.069,.104,'PUMP 12V',.019)
    def hose(points,r=.008):
        b.category('core-hose')
        line(b,'Clear vinyl line',points,r,'clear vinyl')
        b.category('core-water')
        for p,q in ((points[0],points[1]),(points[-1],points[-2])):
            end=Vector(p)+(Vector(q)-Vector(p)).normalized()*.016
            rod('Crimp ferrule',p,end,r*1.5,'brass',12)
    hose([(3.929,1.390,z),(3.926,1.353,z),(3.890,1.314,z),(3.842,1.295,z),(3.842,1.166,-.489)])
    rod('Lid gland',(3.875,1.732,-.387),(3.875,1.746,-.387),.013,'brass',12)
    hose([(3.875,1.745,-.387),(3.860,1.760,-.359),(3.838,1.747,-.330),
          (3.834,1.573,-.328),(3.858,1.530,-.304),(3.940,1.508,-.270),(3.978,1.508,-.243)])
    hose([(3.978,1.507,-.119),(3.978,1.507,-.053)])
    hose([(3.978,1.506,.070),(3.951,1.506,.101),(3.889,1.480,.108),
          (3.846,1.255,.089),(3.842,1.217,-.157),(3.842,1.167,-.200)])
    hose([(3.858,1.168,-.201),(3.864,1.206,-.174),(3.890,1.207,-.032),
          (3.929,1.072,-.009),(3.974,1.065,.023)])
    line(b,'Washroom delivery',[(3.974,1.061,.115),(4.025,1.073,.131),
         (4.076,1.165,.128),(4.085,1.190,.099),(4.085,1.190,-.845)],.011,'trim')
    for fz in (-.276,-.662,-.714,-.807):
        rod('Through-wall collar',(4.085,1.190,fz-.008),(4.085,1.190,fz+.008),.021,'steel',12)


def dry_slot(b):
    box,rod=b.box,b.rod
    b.category('core-dry')
    rod('Rail socket',(3.89,1.68,.187),(3.89,1.68,.217),.024,'steel',14)
    rod('New drop strap',(3.89,1.69,.202),(3.89,1.844,.202),.008,'steel')
    # One pair of lined mitts dries cuff-up on salvaged spring clips.
    for i,z in enumerate((.328,.441)):
        b.category('core-dry')
        x=3.872-i*.023
        line(b,'Glove loop',[(3.89,1.699,z),(3.87,1.67,z),(x,1.607,z+.007)],.005,'webbing')
        box('Spring clip',(x,1.600,z+.006),(.020,.036,.013),'brass',.003)
        b.category('core-proxy-gloves')
        b.ellipsoid('Work mitten',(x,1.476,z),(.057,.176,.092),'wool')
        b.ellipsoid('Mitten thumb',(x-.012,1.495,z-.043),(.042,.075,.040),'wool')
        rod('Canvas cuff',(x,1.54,z),(x,1.592,z),.035,'webbing',12)

"""Solo winter fit, six months in. Dimensions are deck-relative metres."""
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random
import runpy


def ring(b,name,x,y,z,outer,inner,h,mat,n=24):
    rings=[(outer,y),(outer,y+h),(inner,y+h),(inner,y)]
    verts=[(x+r*cos(t*tau/n),yy,z+r*sin(t*tau/n)) for r,yy in rings for t in range(n)]
    b.mesh(name,verts,[(j*n+t,((j+1)%4)*n+t,((j+1)%4)*n+(t+1)%n,j*n+(t+1)%n)
                       for j in range(4) for t in range(n)],mat)


def patch(b,name,x,y,z,rx,rz,mat,rng):
    vs=[]
    for j in range(24):
        a=j*tau/24
        r=rng.uniform(.84,1.06)
        vs.append((x+rx*r*cos(a),y,z+rz*r*sin(a)))
    b.mesh(name,vs,[tuple(reversed(range(24)))],mat)


def bench(b,line):
    b.category('repair-bench')
    box,rod=b.box,b.rod
    rng=Random(1460)
    for ix,x in enumerate((-.221,.227)):
        for iz,z in enumerate((.27,1.147)):
            finish=('service blue','primer','oxide','service blue')[ix*2+iz]
            box('Anchor shoe',(x,.009,z),(.077,.018,.075),'oxide',.003)
            box('Angle iron web',(x,.423,z),(.038,.810,.006),finish)
            box('Angle iron return',(x-.016,.423,z+.014),(.006,.810,.031),finish)
            for k in range(9):
                y=rng.uniform(.09,.78)
                box('Paint lost on arris',(x-.0193,y,z+.006),(.001,.020+rng.random()*.056,.007),'oxide')
            for dz in (-.024,.024):
                rod('Hex shoe anchor',(x+.022,.018,z+dz),(x+.022,.025,z+dz),.007,'steel',6)
            box('Spliced leg plate',(x-.023,.756,z+.005),(.009,.116,.046),'primer',.002)
            for y in (.717,.786):
                rod('Carriage bolt',(x-.028,y,z+.006),(x-.034,y,z+.006),.009,'steel',6)
        box('Salvaged bearer',(x,.799,.708),(.037,.071,.932),'service blue' if ix==0 else 'oxide',.003)
    for z in (.27,1.147):
        box('Cross bearer',(.003,.818,z),(.474,.046,.04),'primer',.002)
        for x in (-.19,.18):
            box('Packer under plank',(x,.839,z),(.101,.015,.075),'endgrain',.002)
    line(b,'Diagonal repair strut',[(.237,.35,.283),(.237,.775,1.13)],.013,'primer')
    # Unequal boards from two benches, with a bite out of the working edge.
    edges=[-.275,-.096,.054,.276]
    for i,finish in enumerate(('work oak','work pine','work oak')):
        l,r=edges[i]+.001,edges[i+1]-.001
        profile=[(l,.202+i*.001),(r,.202),(r,1.214-i*.001),(l,1.212)]
        if i==0:profile.extend([(l,.774),(l+.009,.755),(l+.014,.717),(l+.004,.702),(l,.661)])
        n=len(profile);vs=[(x,h,z) for h in (.846,.8835) for x,z in profile]
        b.mesh('Salvaged timber plank',vs,[tuple(range(n)),tuple(reversed(range(n,2*n)))]+
               [(j,(j+1)%n,(j+1)%n+n,j+n) for j in range(n)],finish)
        for zz in (.287,1.132):
            x=(l+r)*.5
            rod('Countersunk lag washer',(x,.8835,zz),(x,.8848,zz),.010,'oxide',14)
            rod('Lag head',(x,.8848,zz),(x,.8865,zz),.006,'steel',6)
    b.category('repair-flat-oil')
    for x,z,rx,rz in [(-.137,.48,.082,.110),(.15,.70,.053,.167),(-.165,1.01,.064,.085)]:
        patch(b,'Deep rubbed stain',x,.884,z,rx,rz,'oil halo',rng)
        patch(b,'Oil soaked grain',x+.007,.8843,z+.014,rx*.72,rz*.85,'oil',rng)
    b.category('repair-bench')
    for k in range(64):
        x=rng.uniform(-.262,.24);z=rng.uniform(.24,1.14)
        a=rng.uniform(-.9,.9);length=rng.uniform(.017,.067)
        b.mesh('Knife and file score',[(x,.8847,z),(x+.0018,.8847,z),
                (x+length*sin(a),.8847,z+length*cos(a))],[(0,2,1)],
               'endgrain' if k%3 else 'oil')
    # Open receiver on its feet, facing the vise. The detached lid lies on its back.
    x,z=.03,.74
    for xx in (x-.082,x+.082):
        for zz in (z-.103,z+.103):
            box('Radio rubber foot',(xx,.8875,zz),(.025,.008,.027),'rubber',.002)
    box('Chassis bottom',(x,.895,z),(.214,.008,.261),'steel',.003)
    for zz in (z-.127,z+.127):box('Turned chassis end',(x,.925,zz),(.215,.065,.006),'steel',.002)
    box('Chassis back',(x+.104,.927,z),(.006,.068,.255),'oxide',.002)
    b.category('repair-proxy-radio')
    box('Dial fascia',(x-.104,.938,z),(.009,.089,.258),'cobalt case',.003)
    box('Dial scale',(x-.110,.953,z-.019),(.004,.019,.135),'paper',.002)
    for j in range(13):
        box('Dial graduation',(x-.113,.953,z-.076+j*.009),(.001,.011 if j%3==0 else .006,.0014),'label ink')
    for dz in (-.076,.085):
        rod('Bakelite knob',(x-.121,.922,z+dz),(x-.108,.922,z+dz),.016,'rubber',14)
    b.category('repair-bench')
    box('Board on standoffs',(x+.019,.910,z),(.148,.012,.218),'pcb',.004)
    for j in range(3):
        box('Tuning can',(x+.061,.944,z-.075+j*.046),(.039,.060,.034),'steel',.003)
        rod('Slug access',(x+.059,.974,z-.075+j*.046),(x+.059,.976,z-.075+j*.046),.006,'oxide',12)
    for j in range(5):
        cx=x-.035+.014*(j%2);cz=z-.063+j*.034
        rod('Electrolytic can',(cx,.916,cz),(cx,.942+.008*(j%2),cz),.009,'cobalt case',12)
        rod('Scored cap',(cx,.942+.008*(j%2),cz),(cx,.944+.008*(j%2),cz),.008,'steel',12)
    for j in range(2):
        line(b,'Loose speaker lead',[(x+.029,.917,z+.085),(x-.003,.957,z+.095),
               (x+.009,.972,z+.134),(x+.014+j*.016,.925,z+.151),
               (x+.005+j*.018,.890,z+.175)],.0024,'charge red' if j else 'black')
    box('Removed service lid',(.107,.889,.421),(.164,.008,.218),'cobalt case',.003)
    for j in range(7):
        box('Pressed vent',(.108,.894,.356+j*.014),(.085,.003,.004),'oxide',.001)
    # Wire, tape and creased oily cloth occupy the free outboard corner.
    for yy in (.885,.946):ring(b,'Spool cheek',-.176,yy,1.092,.039,.010,.005,'oxide')
    ring(b,'Copper windings',-.176,.890,1.092,.032,.010,.056,'copper')
    for yy in (.899,.907,.916,.925,.934):ring(b,'Winding ridge',-.176,yy,1.092,.033,.030,.002,'brass')
    line(b,'Loose winding',[(-.146,.931,1.093),(-.129,.90,1.086),(-.11,.886,1.091),
           (-.082,.886,1.108),(-.057,.886,1.102)],.0017,'copper')
    ring(b,'Frayed tape roll',-.135,.885,.959,.044,.026,.036,'foil')
    ring(b,'Cardboard core',-.135,.885,.959,.026,.022,.036,'endgrain')
    xv,zv=.127,.986
    verts=[]
    for j in range(8):
        for i in range(10):
            u,v=i/9,j/7
            verts.append((xv+(u-.5)*.177+.023*(v-.5),.886+.012*sin(pi*v)*abs(sin(3*pi*u+.7*v)),
                          zv+(v-.5)*.128+.007*sin(6*u)))
    for j in range(7):
        for i in range(9):
            k=j*10+i
            b.mesh('Shop rag fold',[verts[k],verts[k+10],verts[k+11],verts[k+1]],[(0,1,2,3)],
                   'greasy flax' if (i-3)**2+(j-4)**2<6 else 'flax',True)
    for x,z,w,d in [(.117,1.133,.158,.089),(-.166,.702,.082,.153)]:
        box('Parts tray',(x,.887,z),(w,.006,d),'oxide',.003)
        for sign in (-1,1):
            box('Tin lip',(x+sign*w/2,.899,z),(.003,.024,d),'steel',.001)
            box('Tin lip',(x,.899,z+sign*d/2),(w,.024,.003),'steel',.001)
        for j in range(5):
            xx=x+rng.uniform(-w*.32,w*.32);zz=z+rng.uniform(-d*.32,d*.32)
            ring(b,'Loose nut',xx,.890,zz,.006,.003,.005,'brass' if j%2 else 'steel',6)
    # One open-jawed spanner and one red-gripped pair of pliers, laid at different angles.
    line(b,'Spanner shank',[(-.243,.892,.862),(-.221,.892,.969)],.007,'steel')
    for sign in (-1,1):
        line(b,'Open jaw',[(-.243,.892,.864),(-.243+sign*.010,.892,.852),
             (-.246+sign*.011,.892,.841)],.0045,'steel')
    ring(b,'Ring end',-.220,.886,.973,.012,.006,.010,'steel',12)
    for sign in (-1,1):
        line(b,'Pliers jaw',[(.020+sign*.007,.893,.291),(.017+sign*.009,.893,.316),
                            (.017-sign*.006,.893,.331)],.0045,'steel')
        line(b,'Dipped grip',[(.017-sign*.006,.893,.331),(.021-sign*.013,.893,.354),
                              (.024-sign*.014,.893,.376)],.0055,'wrap')
    rod('Pivot',(.017,.889,.319),(.017,.901,.319),.007,'oxide',12)
    # Spring clip fixes the transplanting trowel to the shared shop board.
    box('Trowel clip plate',(.217,1.267,.804),(.009,.031,.035),'steel',.003)
    for side in (-1,1):
        line(b,'Trowel keeper',[(.216,1.267,.804+side*.015),(.197,1.267,.804+side*.015),
             (.189,1.267,.804+side*.010)],.0025,'steel')


def galley(b,line):
    b.category('repair-galley')
    box,rod=b.box,b.rod
    spun=runpy.run_path(str(Path(__file__).with_name('solo-fittings.py')))['spun']
    b.category('repair-proxy-skillet')
    x,z=1.075,-1.62
    spun(b,'Seasoned iron pan',x,z,[(.910,.001),(.910,.086),(.916,.095),(.949,.118),(.953,.119),
         (.955,.114),(.921,.087),(.920,.001)],'skillet')
    line(b,'Pan handle',[(1.168,.938,-1.62),(1.208,.947,-1.613),(1.325,.960,-1.60)],.012,'skillet')
    ring(b,'Handle eye',1.334,.954,-1.60,.016,.007,.012,'skillet',16)
    # Packed against the existing retaining rod on the upper shelf.
    for j,(z,r,h,mat) in enumerate([(-1.385,.048,.146,'tea glass'),(-1.263,.052,.115,'cream'),
                                    (-1.126,.056,.162,'red'),(-.991,.045,.14,'tea glass')]):
        b.category('repair-proxy-ration' if j==2 else 'repair-galley-rack')
        base=1.534
        spun(b,'Salvage pantry',2.247,z,[(base,.001),(base,r*.91),(base+.007,r),
             (base+h*.84,r),(base+h*.94,r*(.75 if j in (0,3) else 1)),
             (base+h,r*.76),(base+h,.001)],mat)
        rod('Jar lid',(2.247,base+h,z),(2.247,base+h+.009,z),r*(.79 if j in (0,3) else 1.02),'brass' if j==0 else 'steel',20)
        if j in (1,2):
            for yy in (.022,.043,.061):ring(b,'Tin rib',2.247,base+yy,z,r+.0015,r-.001,.002,'oxide')
        else:
            box('Paper jar label',(2.247-r,base+.074,z),(.004,.041,.055),'paper',.003)
            b.text('Hand label','OATS' if j==0 else 'SALT',(2.243-r,base+.066,z),.014,'label ink',(-1,0,0),marker=True)
    line(b,'Elastic retaining cord',[(2.148,1.656,-1.443),(2.178,1.644,-1.389),
           (2.188,1.625,-1.116),(2.173,1.65,-.992),(2.149,1.66,-.882)],.005,'wrap')
    for zz in (-1.443,-.882):rod('Bent eye',(2.148,1.605,zz),(2.148,1.661,zz),.006,'steel')
    b.category('repair-galley')
    # Wall rail offset from the basin and hand pump.
    box('Hook strip',(1.916,1.214,-1.892),(.337,.036,.034),'trim',.004)
    for xx in (1.812,2.016):
        line(b,'Wire hook',[(xx,1.215,-1.877),(xx,1.194,-1.847),(xx,1.205,-1.831)],.005,'steel')
    line(b,'Scrubber loop',[(2.016,1.201,-1.831),(2.024,1.165,-1.832),(2.018,1.152,-1.842)],.003,'webbing')
    rod('Brush handle',(2.019,1.15,-1.839),(2.001,1.065,-1.84),.011,'wood')
    b.ellipsoid('Brush back',(1.998,1.048,-1.84),(.062,.064,.022),'wood')
    for j in range(12):
        xx=1.983+.009*(j%4);yy=1.032+.010*(j//4)
        rod('Bristle tuft',(xx,yy,-1.834),(xx,yy,-1.817),.005,'endgrain',7)
    verts=[]
    for j in range(7):
        v=j/6
        for i in range(13):
            u=i/12
            verts.append((1.812+(u-.5)*(.012+.139*v**.6),1.199-.216*v+.009*v*cos(6*u),
                -1.840+.012*v*sin(4*pi*u+.6*v)))
    b.mesh('Striped dishcloth',verts,[(j*13+i,j*13+i+1,(j+1)*13+i+1,(j+1)*13+i)
                                      for j in range(6) for i in range(12)],'linen',True)
    box('Fuel note',(1.071,1.292,-1.909),(.225,.120,.003),'paper',.002)
    for xx in (.988,1.154):box('Tape end',(xx,1.350,-1.905),(.050,.018,.002),'webbing',.001,(0,0,.13))
    for yy,words in [(1.304,'LAST BOTTLE'),(1.264,'ONE POT TONIGHT')]:
        b.text('Fuel pencil',words,(1.071,yy,-1.905),.020,'label ink',(0,0,1),marker=True)


def sleeping(b,line):
    b.category('repair-proxy-sleeping-bag')
    box,rod=b.box,b.rod
    # A compressed foot and a bunched shoulder. The stitched lines shape the loft.
    def point(u,v):
        w=.218+.081*sin(pi*v*.81)
        z=.095+1.31*v+.033*u*sin(1.3+pi*v)+.022*sin(pi*u)*v**3
        ridge=abs(sin(8*pi*v+.72*u+.33*sin(4*v+2*u)))**.7
        height=(.060+.051*ridge+.031*v)*max(0,1-u*u)**.55
        height+=.021*sin(10*v+3*u)*sin(pi*v)*(1-u*u)
        return (-1.868+w*u+.019*sin(8*v),.512+height,z)
    nx,nz=18,64
    verts=[point(i*2/nx-1,j/nz) for j in range(nz+1) for i in range(nx+1)]
    faces=[(k,k+nx+1,k+nx+2,k+1) for j in range(nz) for i in range(nx) for k in [j*(nx+1)+i]]
    b.mesh('Baffled field bag',verts,faces,'pack nylon',True)
    foot=verts[:nx+1]
    b.mesh('Sewn foot panel',foot+[(x,.51,z) for x,y,z in foot],
           [(i,i+1,i+nx+2,i+nx+1) for i in range(nx)],'pack nylon',True)
    for side in (-1,1):
        line(b,'Bound seam',[point(side,j/24) for j in range(25)],.006,'webbing')
    lip=[point(i/12-1,1) for i in range(25)]
    vs=lip+[(x,.526+(y-.526)*.59,z+.050+.008*sin(i*.63)) for i,(x,y,z) in enumerate(lip)]
    b.mesh('Turned flannel opening',vs,[(i,i+25,i+26,i+1) for i in range(24)],'wool',True)
    line(b,'Welt at foot',[point(i/8-1,0) for i in range(17)],.006,'webbing')
    # One original surplus case remains; the outer berth carries a rolled groundsheet and a parts tote.
    b.category('repair-proxy-bedroll')
    x,z=-1.865,1.065
    rod('Rolled waterproof groundsheet',(x-.226,1.432,z),(x+.226,1.432,z),.113,'flax',28)
    for dx in (-.14,.14):
        rod('Webbing around groundsheet',(x+dx-.014,1.432,z),(x+dx+.014,1.432,z),.116,'webbing',24)
        box('Groundsheet buckle',(x+dx,1.432,z+.116),(.038,.046,.009),'brass',.003)
        b.category('repair-cot')
        box('Bunk tie',(x+dx,1.365,z-.108),(.023,.091,.010),'webbing')
        b.category('repair-proxy-bedroll')
    for j in range(2):
        r=.042+j*.040
        line(b,'Fold on rolled end',[(x-.227,1.432+r*cos(a*tau/20),z+r*sin(a*tau/20)) for a in range(21)],.002,'cab stripe')
    b.category('repair-cot')
    z=1.484
    box('Parts tote base',(x,1.331,z),(.442,.023,.409),'primer',.006)
    for s in (-1,1):
        box('Dented tote end',(x+s*.216,1.391,z),(.013,.120,.405),'service blue',.004)
        box('Tote side',(x,1.390,z+s*.198),(.429,.119,.011),'service blue',.004)
    for j in range(3):
        zz=z-.115+j*.097
        rod('Hose coupling',(x-.172,1.39,zz),(x-.039,1.39,zz),.043,'steel',12)
        rod('Coupling throat',(x-.173,1.39,zz),(x-.172,1.39,zz),.026,'rubber',12)
    box('Wrapped spare',(x+.096,1.403,z),(.184,.119,.266),'linen',.014)
    for dx in (-.113,.13):
        box('Tote strap',(x+dx,1.470,z),(.026,.008,.412),'webbing',.002)
        for side in (-1,1):box('Strap down to shelf',(x+dx,1.391,z+side*.206),(.026,.153,.009),'webbing')
    # Closed flap holster and a heavy torch on the backboard, close to the pillow.
    box('Night gear backboard',(-1.557,.929,1.40),(.026,.353,.40),'work oak',.007)
    for zz in (1.24,1.56):
        for yy in (.79,1.065):rod('Board bolt',(-1.575,yy,zz),(-1.539,yy,zz),.008,'steel',8)
    b.category('repair-proxy-holster')
    box('Holstered sidearm',(-1.605,.930,1.451),(.081,.208,.124),'leatherette',.022,(.15,0,0))
    box('Buckled leather flap',(-1.635,.995,1.446),(.037,.092,.134),'oxide',.014,(.15,0,0))
    box('Keeper strap',(-1.656,.966,1.456),(.009,.072,.028),'webbing',.003)
    rod('Flap snap',(-1.664,.942,1.455),(-1.660,.942,1.455),.008,'brass')
    b.category('repair-cot')
    rod('Heavy torch',(-1.626,.812,1.285),(-1.626,1.033,1.285),.023,'rubber',16)
    rod('Torch head',(-1.626,1.029,1.285),(-1.626,1.069,1.285),.037,'oxide',20)
    rod('Lens',(-1.626,1.068,1.285),(-1.626,1.071,1.285),.030,'glass',20)
    for yy in (.854,.993):
        box('Tool clip base',(-1.594,yy,1.285),(.054,.024,.033),'steel',.003)
        rod('Torch band',(-1.626,yy-.008,1.285),(-1.626,yy+.008,1.285),.026,'webbing')


def hull_repairs(b,line):
    box,rod=b.box,b.rod
    for side,sign,targets in [('port',1,[(-1.985,-1),(-.14,1),(1.585,-1)]),
                              ('starboard',-1,[(1.585,1),(3.395,-1)])]:
        b.category('repair-'+side)
        for x,end in targets:
            # Triangulated foil pieces follow the porthole gasket over a short arc.
            vs=[]
            for j in range(9):
                a=end*.85+j*.115
                for k in range(3):
                    r=.267+k*.036+.003*sin(3*j+k)
                    vs.append((x+r*sin(a),1.47+r*cos(a),sign*(1.911-.0014*sin(2.1*j+.8*k))))
            b.mesh('Pieced foil collar',vs,[(j*3+k,j*3+k+1,j*3+k+4,j*3+k+3)
                   for j in range(8) for k in range(2)],'foil',True)
            for j in (1,7):
                a=end*.85+j*.115
                box('Tape over seam',(x+.303*sin(a),1.47+.303*cos(a),sign*1.907),
                    (.027,.101,.005),'tape grey',.001,(0,0,-a))
        for x,y,w in ([(.76,1.81,.227),(-1.50,1.49,.144)] if sign==1 else [(2.48,1.70,.186)]):
            box('Cut foam slab',(x,y,sign*1.907),(w,.195,.021),'rubber',.004)
            for j in range(3):
                box('Foil facing',(x+(j-1)*w/3,y,sign*1.894),(w/3+.001,.19,.005),'foil',.002,(0,.038*(j-1),0))
            for dy in (-.085,.085):box('Taped edge',(x,y+dy,sign*1.887),(w+.034,.030,.004),'tape grey',.001,(0,0,.025))
    b.category('repair-wiring')
    # Clip loom to the roof channels and pass it through sleeved bulkhead holes.
    ribs=(4.05,3.22,2.38,1.33,.30,-.68)
    box('Radio feed-through',(4.041,1.14,.577),(.062,.064,.079),'oxide',.005)
    for n,mat in enumerate(('wrap','black')):
        z=-.217+n*.031;h=2.027-n*.014
        path=[(4.010,1.14,.577) if n else (4.023,.93,.532),(4.034,1.14,.548+n*.029),(4.034,1.855,.549+n*.029),
              (4.034,h,.528),(4.05,h,z)]
        for a,c in zip(ribs,ribs[1:]):
            path.extend([((a+c)/2,h-.021,z+.012),(c,h,z)])
        path.extend([(-.68,h,-1.792+n*.032),(-.67,1.971,-1.84+n*.032),
                     (-.23,1.927,-1.85+n*.032),(-.061,1.895,-1.843+n*.032),
                     (-.061,1.54-n*.025,-1.802),(-.061,1.54-n*.025,-1.789)])
        line(b,'Power and coax',path,.007 if n==0 else .0055,mat)
        for x in ribs:
            rod('Cable saddle',(x-.007,h,z),(x+.007,h,z),.009,'webbing',10)
            box('Saddle foot',(x,2.051,z),(.021,.048,.019),'trim',.002)
        for x in (2.38,.30):
            rod('Bulkhead collar',(x-.027,h,z),(x+.027,h,z),.012,'rubber',12)
    line(b,'Grow lamp branch',[(.30,2.027,-.217),(.30,2.026,.42),(.30,2.018,1.12),
         (.30,2.02,1.57),(.265,1.987,1.57),(.16,1.95,1.55),(.101,1.85,1.55),
         (.125,1.764,1.55),(.149,1.727,1.55)],.007,'oxide')
    for zz in (.39,1.12,1.52):
        box('Branch clip',(.30,2.041,zz),(.020,.035,.014),'steel',.002)
    b.category('repair-log')
    # The plotting frame stays exposed at the edges. Pin a crooked, folded page to it.
    def page(u,v,face=2.310):
        a=.052
        return (face,1.539+v*cos(a)-u*sin(a),1.18+u*cos(a)+v*sin(a))
    for xa,xb,d in [(-.242,-.037,2.312),(-.037,.242,2.310)]:
        vs=[page(xa,-.145,d),page(xb,-.145,d),page(xb,.145,d),page(xa,.145,d)]
        b.mesh('Field log sheet',vs,[(0,1,2,3)],'log paper')
    for u,v in [(-.194,.137),(.189,.131),(.213,-.132)]:
        box('Masking tape',page(u,v,2.308),(.003,.031,.084),'webbing',.002,(.14,0,0))
    for v,words,size in [(.084,'RX / DUSK WATCH',.031),(.031,'142-168 MHz   /   CARRIER',.022),
                         (-.018,'7.18 MHz  /  voice?',.024),(-.082,'again tomorrow',.027)]:
        # Set each character along the tilted baseline on the old frame.
        advance=size*.60
        for j,ch in enumerate(words):
            if ch!=' ':b.text('Grease pencil',ch,page((j-(len(words)-1)/2)*advance,v,2.305),size,'label ink',(-1,0,0),marker=True)
    pts=[page(-.087+.061*cos(i*tau/24),-.010+.020*sin(i*tau/24),2.304) for i in range(25)]
    line(b,'Circled frequency',pts,.0015,'red')


def build(b):
    for name,tint,metal in [('service blue','#475d71',.50),('primer','#945d45',.44),
                ('work oak','#8e6547',0),('work pine','#b09062',0),('oil halo','#795439',0),
                ('log paper','#e6e2cb',0),('oil','#684a36',0),('pcb','#547468',0),('copper','#a9734d',.58),
                ('leatherette','#735442',0),('greasy flax','#747563',0),('skillet','#4e4840',.66),('tea glass','#756843',.26),
                ('tape grey','#909489',.34)]:
        b.material(name,tint,metal)
    line=runpy.run_path(str(Path(__file__).with_name('utility-core.py')))['line']
    bench(b,line)
    galley(b,line)
    sleeping(b,line)
    hull_repairs(b,line)

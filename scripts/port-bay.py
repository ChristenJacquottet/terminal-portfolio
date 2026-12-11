"""Port work bay and forward cargo cot, in the expedition model's deck metres."""
from math import cos, pi, sin
from pathlib import Path
from random import Random
import runpy


def build(b):
    box,rod=b.box,b.rod
    for name,color,metal in [('witness','#a2977b',0),('scuff','#756950',0),
            ('webbing','#766546',0),('surplus','#687056',.22),('vise enamel','#3c6365',.31),
            ('oxide','#544c3f',.44),('endgrain','#876649',0),('wrap','#a86b43',0)]:
        b.material(name,color,metal)
    b.material('cab stripe','#8c7356')
    runpy.run_path(str(Path(__file__).with_name('period-cab.py')))['berths'](b,storage=True)
    # Two closed loads sit directly on the upper bunk's plywood insert.
    for z,length,h,mat in [(.475,.70,.27,'surplus'),(1.315,.88,.17,'trim')]:
        b.category('solo-stack' if z<1 else 'before-upper')
        y=1.319
        box('Transit case',(-1.867,y+h/2,z),(.47,h,length),mat,.017)
        box('Lid seam',(-1.867,y+h-.034,z),(.477,.010,length+.006),'rubber',.003)
        for end in (-1,1):
            t=z+end*length*.32
            box('Keeper latch',(-2.105,y+h-.043,t),(.012,.068,.035),'steel',.003)
            box('Lashing over lid',(-1.867,y+h+.003,t),(.484,.008,.034),'webbing')
            for x,foot in [(-2.109,-2.16),(-1.625,-1.575)]:
                box('Lashing down case',(x,y+h/2,t),(.008,h,.034),'webbing')
                rod('Lashing ring',(foot,1.278,t),(x,y,t),.009,'webbing')
            box('Cam buckle',(-2.116,y+.074,t),(.016,.04,.043),'brass',.003)

    b.category('berth-scars')
    rng=Random(2032)
    for x in (-1.455,.33):
        for z in (.084,1.857):
            box('Original bunk foot plate',(x,.018,z),(.085,.036,.082),'steel',.006)
            for dx in (-.028,.028):
                for dz in (-.026,.026):
                    rod('Hex floor bolt',(x+dx,.036,z+dz),(x+dx,.042,z+dz),.006,'oxide',6)
            # The forward inboard standard was unbolted. Its aft mate was sawn short.
            h=.108 if z>1 or x>0 else .046
            pts=[]
            for r,y in [(.016,.036),(.016,h),(.011,h),(.011,.036)]:
                for i in range(12):
                    a=i*pi/6
                    pts.append((x+r*cos(a),y+(.003*cos(a) if y==h else 0),z+r*sin(a)))
            b.mesh('Open tube and raw saw face',pts,
                   [(k+i,k+(i+1)%12,k+12+(i+1)%12,k+12+i)
                    for k in (0,12,24) for i in range(12)],'steel')
            for i in range(6):
                u=x+rng.uniform(-.04,.035);v=z+rng.uniform(-.05,.025)
                b.mesh('Dragged foot scratch',[(u,.0035,v),(u+.006,.0035,v+.005),
                       (u+rng.uniform(.025,.075),.0035,v+.024)],[(0,2,1)],'witness')
    for y in (.375,1.365):
        box('Empty cot fixing plate',(-1.491,y,.57),(.015,.099,.128),'trim',.003)
        box('Bare pressed lip',(-1.468,y-.038,.57),(.047,.013,.126),'steel',.002)
        for z in (.535,.605):
            rod('Empty fixing hole',(-1.484,y+.021,z),(-1.482,y+.021,z),.008,'rubber',12)
    for z in (.11,.65,1.29):
        for i in range(6):
            x=rng.uniform(-1.32,-.2);length=rng.uniform(.045,.25);w=rng.uniform(.002,.010)
            b.mesh('Broken line of rubbed paint',[(x,.0037,z),(x+length,.0037,z+.003),
                   (x+length*.83,.0037,z+w),(x+.008,.0037,z+w)],[(0,3,2,1)],'scuff')

    b.category('before-frame')
    # Salvaged boards on a bolted angle frame. Front edge faces the open bay.
    for x in (-.221,.227):
        for z in (.27,1.147):
            box('Anchored foot',(x,.008,z),(.077,.016,.075),'steel',.003)
            box('Angle leg web',(x,.432,z),(.032,.833,.004),'trim')
            box('Angle leg flange',(x-.014,.432,z+.013),(.004,.833,.029),'trim')
            for dz in (-.024,.024):
                rod('Anchor head',(x+.022,.017,z+dz),(x+.022,.024,z+dz),.007,'oxide',6)
        box('Under-top apron',(x,.818,.708),(.034,.075,.928),'trim',.003)
    for z in (.27,1.147):
        box('Cross bearer',(.003,.825,z),(.47,.052,.035),'steel',.002)
    for i in range(3):
        box('Oiled worktop plank',(-.184+i*.185,.862,.708),(.183,.043,1.014),'wood',.004)
    box('Front steel nosing',(-.278,.857,.708),(.006,.047,1.01),'steel',.002)
    b.category('workbench')
    box('Catch tray',(.002,.271,.705),(.458,.021,.86),'trim',.004)
    for x in (-.222,.227):
        box('Folded tray edge',(x,.294,.705),(.009,.049,.86),'paint',.002)
    b.category('proxy-robotics')
    # A half-empty open tote under the bench holds bushings and spare hose.
    box('Tote bottom',(.015,.293,.751),(.301,.023,.418),'surplus',.004)
    for x in (-.132,.162):
        box('Tote long side',(x,.354,.751),(.009,.131,.418),'surplus',.003)
    for z in (.546,.956):
        box('Tote end',(.015,.354,z),(.30,.131,.01),'surplus',.003)
        rod('Rolled tote edge',(-.135,.419,z),(.165,.419,z),.006,'trim',8)
    for j in range(4):
        z=.583+j*.074
        rod('Salvaged sleeve',(-.087,.331,z),(.055+.015*(j%2),.331,z),.028,'steel',16)
        rod('Hollow bore',(-.089,.331,z),(-.087,.331,z),.019,'oxide',16)
    # A working swivel vise with bolt ears, parallel cheeks, slide and tommy bar.
    b.category('proxy-vise')
    cx,cz=-.13,.46
    rod('Swivel bed',(cx,.884,cz),(cx,.918,cz),.096,'vise enamel',32)
    rod('Graduated collar',(cx,.918,cz),(cx,.930,cz),.080,'steel',24)
    for dx,dz in ((.062,.056),(.062,-.056),(-.06,-.057)):
        rod('Swivel anchor',(cx+dx,.915,cz+dz),(cx+dx,.926,cz+dz),.010,'oxide',6)
    box('Fixed casting',(cx,.966,cz),(.14,.079,.116),'vise enamel',.016)
    box('Exposed rectangular slide',(-.228,.964,cz),(.15,.036,.055),'steel',.004)
    for x,side in ((-.269,1),(-.135,-1)):
        box('Forged jaw',(x,1.014,cz),(.044,.092,.141),'vise enamel',.008)
        box('Replaceable jaw face',(x+side*.023,1.043,cz),(.009,.032,.142),'steel',.002)
        for dz in (-.045,.045):
            rod('Countersunk cheek screw',(x+side*.0275,1.042,cz+dz),
                (x+side*.0285,1.042,cz+dz),.003,'oxide',8)
    rod('Lead screw boss',(-.317,.965,cz),(-.274,.965,cz),.021,'steel',16)
    rod('Sliding bar',(-.316,.879,cz-.014),(-.316,1.069,cz+.018),.005,'steel')
    for y,z in ((.879,cz-.014),(1.069,cz+.018)):
        b.ellipsoid('Peened bar end',(-.316,y,z),(.017,.017,.017),'brass')
    # A spare pump impeller and its O-ring are laid on a rag beside the vise.
    b.category('before-tools')
    box('Folded cotton rag',(-.09,.888,.834),(.248,.009,.235),'linen',.005,(0,.13,0))
    rod('Impeller hub',(-.132,.893,.83),(-.132,.929,.83),.018,'brass',16)
    for i in range(7):
        a=i*2*pi/7
        rod('Impeller vane',(-.132+.014*cos(a),.9,.83+.014*sin(a)),
            (-.132+.044*cos(a+.4),.906,.83+.044*sin(a+.4)),.006,'brass',6)
    for i in range(20):
        a=i*pi/10;c=(i+1)*pi/10
        rod('Pump gasket',(-.035+.029*cos(a),.896,.85+.029*sin(a)),
            (-.035+.029*cos(c),.896,.85+.029*sin(c)),.003,'rubber',6)
    box('Small parts tin',(.143,.919,1.06),(.156,.068,.185),'paint',.007)
    box('Dark tin well',(.143,.954,1.06),(.142,.004,.171),'oxide',.003)
    for i in range(9):
        x=.09+rng.random()*.096;z=1.0+rng.random()*.115
        rod('Spare coupling nut',(x,.955,z),(x,.967,z),.009,'brass',6)
    # Narrow tool board and junction box, exposed on the operator's side.
    b.category('workbench')
    for z in (.327,1.119):
        box('Board upright',(.239,1.11,z),(.028,.52,.029),'trim',.002)
    box('Tool board',(.232,1.21,.72),(.023,.34,.85),'endgrain',.005)
    b.category('proxy-robotics')
    for j in range(3):
        z=.43+j*.12; tip=1.13+j*.012
        rod('Screwdriver shank',(.197,tip-.095,z),(.197,tip+.045,z),.004,'steel',8)
        rod('Salvaged driver handle',(.197,tip+.045,z),(.197,tip+.122,z),.014,
            ('wrap','trim','rubber')[j],10)
        box('Tool retaining clip',(.206,tip+.039,z),(.036,.012,.039),'steel',.002)
    b.category('workbench')
    box('Cabin bus junction',(.188,1.234,.981),(.057,.123,.184),'paint',.007)
    for z in (.94,1.022):
        rod('Socket shroud',(.162,1.235,z),(.15,1.235,z),.029,'rubber',18)
        for dz in (-.008,.008):
            rod('Recessed contact',(.149,1.235,z+dz),(.148,1.235,z+dz),.0035,'black',8)
    # Feed drops from the existing roof bow at x=.30, then follows the upright.
    path=[(.30,2.061,1.119),(.24,2.017,1.119),(.239,1.995,1.119),
          (.239,1.39,1.119),(.209,1.32,1.11),(.19,1.283,1.055)]
    box('Electrical conduit',(.24,1.68,1.119),(.018,.67,.018),'trim',.003)
    for a,c in zip(path,path[1:]):
        rod('Jacketed power feed',a,c,.008,'rubber',8)
    for y in (1.39,1.98):
        box('Conduit saddle',(.241,y,1.119),(.027,.014,.026),'steel',.002)
    runpy.run_path(str(Path(__file__).with_name('port-stores.py')))['build'](b)
    runpy.run_path(str(Path(__file__).with_name('aft-airlock.py')))['build'](b)
    runpy.run_path(str(Path(__file__).with_name('utility-core.py')))['build'](b)
    runpy.run_path(str(Path(__file__).with_name('solo-fittings.py')))['build'](b)
    runpy.run_path(str(Path(__file__).with_name('field-repairs.py')))['build'](b)

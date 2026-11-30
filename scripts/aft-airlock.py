"""2032 aft port boarding vestibule. All coordinates are metres above the period deck."""
from math import cos, sin, tau
from pathlib import Path
import runpy


def build(b):
    for mat, color in [('shell cloth','#947555'),('pack nylon','#536b60'),
                       ('visor','#769d9b'),('foil','#a9aca1'),('charge red','#a45040')]:
        b.material(mat,color,metal=.52 if mat=='foil' else 0)
    runpy.run_path(str(Path(__file__).with_name('period-service.py')))['vestibule'](b,split_boots=True)
    runpy.run_path(str(Path(__file__).with_name('field-gear.py')))['mounts'](b)
    trim_and_seat(b)
    loadout(b)
    salvage(b)
    electrics(b)


def stitched(b,name,sections,mat):
    """Elliptical stitched sections for soft articles, ordered from hem to collar."""
    n=12
    pts=[(x+rx*cos(i*tau/n),y,z+rz*sin(i*tau/n))
         for x,y,z,rx,rz in sections for i in range(n)]
    faces=[(j*n+i,(j+1)*n+i,(j+1)*n+(i+1)%n,j*n+(i+1)%n)
           for j in range(len(sections)-1) for i in range(n)]
    faces += [tuple(range(n)),tuple(reversed(range(len(pts)-n,len(pts))))]
    b.mesh(name,pts,faces,mat,True)


def trim_and_seat(b):
    box,rod=b.box,b.rod
    b.category('airlock-trim')
    for x in (2.77,3.53):
        box('Spliced jamb insulation',(x,.934,.746),(.050,1.82,.029),'shell cloth',.006)
        box('Compression bead',(x+(.021 if x<3 else -.021),.939,.753),(.014,1.81,.014),'rubber',.004)
        for i,y in enumerate((.21,.68,1.22,1.78)):
            box('Gaffer wrap',(x,y,.762),(.064,.052,.007),'foil',.002,(0,0,.09*(-1)**i))
    box('Header insulation',(3.15,1.864,.747),(.80,.060,.032),'shell cloth',.006)
    box('Header seal',(3.15,1.841,.758),(.721,.012,.013),'rubber',.003)
    for x in (2.80,3.11,3.49):
        box('Header foil repair',(x,1.866,.766),(.083,.064,.006),'foil',.002)
    # The period boots stand on the slats; the narrow bench bridges the drip tray.
    box('Boot drip pan',(3.913,.010,1.653),(.398,.012,.470),'black',.004)
    for i in range(10):
        box('Drain slat',(3.739+i*.038,.018,1.653),(.023,.007,.454),'steel',.002)
    for z in (1.409,1.873):
        for x in (3.724,4.073):
            box('Boot seat leg',(x,.226,z),(.023,.431,.023),'trim',.002)
            box('Foot plate',(x,.014,z),(.045,.012,.041),'steel',.002)
        box('Seat bearer',(3.899,.432,z),(.383,.030,.028),'trim',.002)
    for x in (3.751,3.848,3.945,4.042):
        box('Oiled bench slat',(x,.463,1.64),(.091,.031,.498),'wood',.004)
    # Coat hung by its neck loop from the inner face of the jamb return.
    rod('Coat hook',(3.837,1.80,.732),(3.837,1.80,.827),.012,'steel')
    rod('Hook tip',(3.837,1.80,.827),(3.837,1.835,.828),.01,'steel')
    b.category('six-proxy-parka')
    stitched(b,'Parka shell',[(3.837,.78,.858,.166,.085),(3.837,.811,.858,.181,.09),
        (3.832,1.10,.864,.144,.094),(3.837,1.40,.858,.164,.105),
        (3.837,1.53,.855,.159,.085),(3.837,1.59,.841,.07,.062)],'shell cloth')
    for side in (-1,1):
        stitched(b,'Quilted sleeve',[(3.837+side*.18,.95,.919,.050,.042),
            (3.837+side*.196,1.07,.914,.059,.055),(3.837+side*.190,1.24,.891,.065,.058),
            (3.837+side*.144,1.48,.866,.067,.068)],'shell cloth')
        box('Pocket flap',(3.837+side*.091,1.066,.936),(.076,.045,.014),'webbing',.007,(0,0,.10*side))
    stitched(b,'Lined hood',[(3.837,1.54,.849,.073,.055),(3.837,1.62,.862,.103,.072),
        (3.837,1.75,.847,.109,.081),(3.837,1.819,.832,.050,.031)],'shell cloth')
    b.ellipsoid('Dark hood lining',(3.837,1.687,.913),(.149,.152,.034),'webbing')
    rod('Storm flap',(3.837,.835,.944),(3.837,1.51,.949),.008,'webbing',6)


def loadout(b):
    b.category('airlock-gear')
    box,rod=b.box,b.rod
    for y in (.87,1.55):
        box('Salvaged mounting rail',(2.418,y,1.354),(.027,.076,1.051),'wood',.004)
        for z in (.87,1.33,1.83):
            rod('Rail coach bolt',(2.430,y,z),(2.438,y,z),.012,'steel',6)
    # Solid exterior silhouette of a stowed sporting long gun, fixed scenery.
    b.category('six-proxy-rifle')
    z=1.684
    profile=[(.75,-.058),(.76,.067),(.94,.058),(1.09,.012),(1.14,.034),
             (1.33,.028),(1.33,-.018),(1.13,-.026),(.96,-.012)]
    p=[(x,y,z+d) for x in (2.453,2.497) for y,d in profile]
    n=len(profile)
    b.mesh('Worn wood sporting stock',p,[tuple(range(n)),tuple(reversed(range(n,n*2)))]+
           [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],'wood')
    box('Blued exterior',(2.475,1.36,z),(.039,.197,.051),'oxide',.004)
    rod('Solid barrel silhouette',(2.475,1.43,z+.009),(2.475,1.79,z+.009),.015,'black',10)
    box('Wood fore-end',(2.475,1.466,z-.013),(.049,.19,.042),'wood',.009)
    b.category('airlock-gear')
    for y in (.873,1.556):
        box('Rack cradle',(2.468,y-.022,z),(.105,.021,.118),'steel',.004)
        box('Leather keeper',(2.512,y+.005,z),(.012,.036,.112),'webbing',.003)
        box('Keeper tab',(2.516,y+.005,z+.049),(.014,.030,.022),'brass',.003)
    # Two pieces of cold-weather face protection above the pack.
    rod('Mask hook',(2.425,1.815,1.089),(2.49,1.81,1.089),.009,'steel')
    rod('Goggle bridge',(2.52,1.657,1.033),(2.52,1.657,1.145),.012,'rubber',8)
    for s in (-1,1):
        rod('Suspension web',(2.49,1.807,1.089),(2.505,1.66,1.089+s*.069),.006,'rubber',8)
        b.ellipsoid('Rubber eyecup',(2.510,1.652,1.089+s*.048),(.053,.076,.103),'rubber')
        b.ellipsoid('Goggle lens',(2.525,1.652,1.089+s*.048),(.043,.058,.094),'visor')
    b.category('six-proxy-mask')
    b.ellipsoid('Half mask',(2.513,1.55,1.089),(.11,.135,.142),'rubber')
    for s in (-1,1):
        rod('Mask filter',(2.516,1.545,1.089+s*.045),(2.554,1.529,1.089+s*.079),.033,'trim',12)
    b.category('proxy-ruck')
    stitched(b,'Patched canvas ruck',[(2.540,.757,1.056,.079,.135),(2.541,.793,1.056,.104,.168),
          (2.541,1.103,1.056,.105,.162),(2.532,1.236,1.056,.079,.128)],'pack nylon')
    box('Pack flap',(2.606,1.145,1.056),(.096,.132,.291),'pack nylon',.023)
    box('Map pocket',(2.647,.919,1.056),(.057,.146,.226),'webbing',.018)
    for z in (.960,1.152):
        box('Pack lash',(2.657,1.06,z),(.012,.235,.023),'webbing',.002)
        box('Slide buckle',(2.664,1.062,z),(.012,.033,.030),'steel',.002)
    b.category('airlock-gear')
    for z in (.960,1.152):
        rod('Pack hanging loop',(2.52,1.223,z),(2.465,1.312,1.056),.008,'webbing',8)
    rod('Ruck peg',(2.404,1.312,1.056),(2.480,1.312,1.056),.011,'steel')
    # Two long-handled salvage tools on clips, shown closed for transit.
    b.category('proxy-crowbar')
    rod('Wrecking bar',(2.477,.696,1.30),(2.477,1.395,1.30),.014,'oxide',8)
    rod('Bent claw',(2.477,1.395,1.30),(2.505,1.431,1.33),.014,'oxide',8)
    b.category('proxy-cutters')
    for s in (-1,1):
        rod('Cutter grip',(2.487,.861,1.448+s*.051),(2.487,.988,1.448+s*.042),.016,'chilli',8)
        rod('Cutter arm',(2.487,.987,1.448+s*.042),(2.487,1.34,1.448+s*.015),.010,'steel',8)
        box('Closed jaw',(2.487,1.367,1.448+s*.011),(.031,.053,.021),'oxide',.005)
    box('Cutter head',(2.488,1.332,1.448),(.033,.044,.063),'oxide',.005)
    for z in (1.430,1.466):
        rod('Pivot cap',(2.504,1.33,z),(2.512,1.33,z),.009,'steel',6)
    b.category('airlock-gear')
    for z in (1.30,1.448):
        box('Implement clip',(2.450,1.07,z),(.092,.027,.061),'trim',.003)
    box('Canvas care pouch',(2.467,1.19,1.843),(.106,.189,.112),'webbing',.017)


def salvage(b):
    b.category('airlock-stores')
    box,rod=b.box,b.rod
    # Low load against the front bulkhead; the diesel pair sits against the outer liner.
    for z,w,h,base,mat in [(1.075,.536,.271,.012,'trim'),(1.07,.455,.211,.293,'surplus'),
                           (1.478,.197,.289,.012,'blue bin')]:
        x=2.577
        b.category('proxy-crate' if w==.536 else 'airlock-stores')
        box('Salvaged field case',(x,base+h/2,z),(.297,h,w),mat,.016)
        box('Lid seam',(x,base+h-.042,z),(.301,.012,w+.004),'rubber',.002)
        b.category('airlock-stores')
        for s in (-1,1):
            cz=z+s*w*.32
            box('Case restraint',(x,base+h+.003,cz),(.306,.007,.022),'webbing')
            box('Down strap',(x+.149,base+h*.5,cz),(.009,h,.023),'webbing')
            box('Ratchet',(x+.157,base+.063,cz),(.018,.043,.033),'brass',.004)
        if base>.2:
            box('Quarantine tape',(x+.151,base+.127,z),(.003,.095,.326),'paper')
            for dy,line in ((.135,'UNSORTED'),(.103,'DO NOT POWER')):
                b.text('Salvage warning',line,(x+.154,base+dy,z),.026,'label ink')
    box('Ammo can shelf',(2.54,.537,1.62),(.268,.029,.427),'trim',.003)
    for z in (1.46,1.79):
        rod('Shelf stay',(2.408,.439,z),(2.649,.522,z),.009,'steel',8)
    b.category('proxy-tin')
    box('Surplus ammunition can',(2.538,.628,1.62),(.182,.15,.311),'surplus',.009)
    box('Pressed lid',(2.538,.712,1.62),(.189,.017,.317),'trim',.004)
    b.category('airlock-stores')
    box('Canvas tie',(2.538,.723,1.62),(.196,.007,.031),'webbing')
    box('Can strap',(2.633,.635,1.62),(.009,.173,.032),'webbing')
    b.category('six-proxy-diesel')
    for x in (2.52,2.752):
        z=1.775
        box('Diesel reserve',(x,.194,z),(.199,.368,.218),'surplus',.021)
        for s in (-1,1):
            rod('Pressed rib',(x+s*.068,.11,z-.110),(x-s*.068,.299,z-.110),.005,'trim',8)
        for cx in (x-.052,x+.058):
            box('Raised handle end',(cx,.398,z+.048),(.018,.062,.025),'surplus',.004)
        box('Bridge grip',(x+.003,.425,z+.048),(.127,.015,.025),'surplus',.004)
        rod('Filler cap',(x-.048,.378,z-.053),(x-.048,.393,z-.053),.025,'brass',12)
    b.category('airlock-stores')
    box('Fuel tray',(2.639,.008,1.774),(.495,.012,.253),'steel',.003)
    box('Diesel belt',(2.636,.224,1.662),(.459,.042,.008),'webbing')
    for x in (2.407,2.866):
        box('Belt return',(x,.224,1.779),(.009,.041,.237),'webbing')
        box('Liner anchor',(x,.224,1.906),(.046,.074,.025),'trim',.003)
    box('Fuel ratchet',(2.648,.224,1.654),(.054,.039,.018),'brass',.003)
    box('Fuel tally tape',(2.752,.301,1.664),(.151,.041,.004),'paper',.001)
    b.text('Fuel tally','DIESEL  2/2',(2.752,.295,1.661),.018,'label ink',(0,0,-1))


def electrics(b):
    b.category('airlock-power')
    box,rod=b.box,b.rod
    # Standoffs carry the retrofit in front of the original vertical conduits.
    for z in (1.102,1.376):
        box('Controller stand-off',(4.018,.815,z),(.232,.039,.034),'trim',.003)
    box('Salvaged controller',(3.908,.822,1.242),(.138,.272,.365),'blue bin',.013)
    box('Dark readout',(3.835,.858,1.216),(.008,.064,.127),'rubber',.004)
    b.text('Charge indication','24 V',(3.829,.847,1.216),.027,'stoneware',(-1,0,0))
    for i in range(5):
        box('Cooling rib',(3.829,.755+i*.029,1.368),(.023,.010,.073),'trim',.002)
    for i,mat in enumerate(('charge red','rubber')):
        z=1.14+i*.055
        side=1.011+i*.025
        path=[(3.876,.688,z),(3.876,.631,z),(3.893,.605,z-.025),
              (3.943,.605,side+.019),(3.966,.635,side),(3.966,.947,side),
              (3.975,.978,side+.015),(3.979,1.009,z),(3.979,1.056,z)]
        for a,c in zip(path,path[1:]):
            rod('Sleeved lead',a,c,.009,mat,8)
        for y in (.696,.919):
            rod('Cable tie',(3.966,y,side),(3.966,y+.009,side),.012,'webbing',8)
        rod('Cable gland',(3.979,1.041,z),(3.979,1.055,z),.014,'rubber',10)
    for y in (.700,.923):
        box('Loom saddle',(4.049,y,1.024),(.166,.017,.061),'trim',.003)
    box('Checklist card',(4.128,1.24,1.678),(.005,.221,.319),'paper',.002)
    for y,line in ((1.30,'COLD START'),(1.253,'CHECK GAUGE'),(1.203,'BLACKOUT'),(1.156,'LAMPS OFF')):
        b.text('Checklist note',line,(4.124,y,1.678),.026,'label ink',(-1,0,0))
    for z in (1.542,1.807):
        box('Tape on card',(4.124,1.338,z),(.006,.043,.06),'foil',.002)

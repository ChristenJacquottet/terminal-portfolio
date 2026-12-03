"""Fittings for the first-generation Kharkovchanka living body."""
from math import atan2, cos, sin, pi
from pathlib import Path
import runpy


def drying_locker(b, converted=False):
    def pipe(name, path, radius=.013, material="steel"):
        for start, end in zip(path, path[1:]):
            rod(name, start, end, radius, material)

    box,rod=b.box,b.rod
    b.category("core-locker" if converted else "utility")
    for z in (-.70,.56):
        box("Drying locker cheek",(3.91,.93,z),(.42,1.84,.027),"paint",.006)
    box("Drying locker crown",(3.91,1.86,-.07),(.42,.035,1.29),"paint",.006)
    rod("Coat rail",(3.89,1.68,.20 if converted else -.69),(3.89,1.68,.55),.016,"steel")
    coats=() if converted else ((-.47,"wool"),(-.14,"blue"),(.19,"linen"))
    for z,cloth in coats:
        pipe("Coat hanger",[(3.89,1.695,z),(3.89,1.61,z),(3.89,1.52,z-.13),
                            (3.89,1.52,z+.13),(3.89,1.61,z)],.007,"steel")
        b.ellipsoid("Expedition jacket",(3.89,1.16,z),(.161,.78,.255),cloth)
        for s in (-1,1):
            rod("Jacket sleeve",(3.89,1.47,z+s*.086),(3.81,.94,z+s*.12),.051,cloth)
        pipe("Button placket",[(3.817,1.43,z),(3.807,1.19,z),(3.827,.91,z)],.006,"trim")
    for i in range(8):
        z=-.62+i*.151
        rod("Drying grid",(3.72,.26,z),(4.10,.26,z),.009,"steel")
    for x in (3.74,4.07):
        rod("Rack bearer",(x,.25,-.66),(x,.25,.53),.015,"steel")
    pipe("Heater coil",[(3.78,.09,-.64),(3.78,.09,.46),(3.92,.09,.46),
                        (3.92,.09,-.63),(4.04,.09,-.63),(4.04,.09,.45)],.028,"black")


def service_shapes(b):
    rod=b.rod
    def pipe(name, path, radius=.013, material="steel"):
        for start, end in zip(path, path[1:]):
            rod(name, start, end, radius, material)

    def shell(name, x, z, profile, material, segments=32):
        # Profiles run from the outer foot up the side and back down the interior.
        verts = [(x + rx*cos(i*2*pi/segments), y, z + rz*sin(i*2*pi/segments))
                 for y, rx, rz in profile for i in range(segments)]
        quads = [(j*segments+i, (j+1)*segments+i,
                  (j+1)*segments+(i+1)%segments, j*segments+(i+1)%segments)
                 for j in range(len(profile)-1) for i in range(segments)]
        b.mesh(name, verts, quads, material, smooth=True)

    return pipe,shell


def build(b, radio_fit=False):
    box, rod = b.box, b.rod

    pipe,shell = service_shapes(b)

    def knob(name, x, y, z):
        rod(name, (x,y,z), (x,y,z+.032), .024, "black")

    b.category("galley")
    if radio_fit:
        b.category("fit-cooker")
    box("Cooker casing", (.79,.44,-1.62), (.87,.78,.49), "enamel", .025)
    box("Cast hob", (.79,.845,-1.62), (.90,.034,.52), "black", .01)
    for x in (.53,.80,1.07):
        shell("Gas crown", x,-1.62,[(.861,.084,.084),(.879,.084,.084),
                                      (.879,.045,.045),(.861,.045,.045)],"steel")
        for a in range(4):
            dx,dz=cos(a*pi/2),sin(a*pi/2)
            pipe("Cast pan rest",[(x+.111*dx,.86,-1.62+.111*dz),
                                  (x+.097*dx,.90,-1.62+.097*dz),
                                  (x+.045*dx,.90,-1.62+.045*dz)],.009,"black")
        knob("Gas control",x,.745,-1.37)
    box("Oven door surround",(.79,.405,-1.365),(.72,.48,.025),"trim",.02)
    box("Oven door enamel",(.79,.405,-1.345),(.66,.42,.018),"enamel",.015)
    pipe("Oven latch bar",[(.56,.56,-1.335),(.56,.56,-1.29),(1.02,.56,-1.29),
                           (1.02,.56,-1.335)],.014)
    # Use the actual pressings, bail, hooks and cupped spoons from the fitted galley.
    metalwork=runpy.run_path(str(Path(__file__).with_name('build-cabin-metalwork.py')))
    if not radio_fit:
        b.category('galley-kettle')
    b.reuse(lambda:metalwork['kettle'](.80,-1.62),lambda x,y,z:(x,y-.301,z))
    b.category("fit-shelf" if radio_fit else "galley")
    b.reuse(metalwork['hanging_spoons'],lambda x,y,z:(.24-x,y,1.62-z))
    box("Spoon shelf",(.81,1.616,-1.80),(.67,.03,.223),"wood",.005)
    for x in (.535,1.085):
        pipe("Shelf bracket",[(x,1.43,-1.897),(x,1.598,-1.704),(x,1.598,-1.897)],.010)
    if not radio_fit:
        b.category('galley-canisters')
    for x in (.64,.78,.92):
        shell("Tin",x,-1.81,[(1.633,.059,.059),(1.64,.061,.061),(1.77,.061,.061),
              (1.776,.063,.063),(1.780,.001,.001)],"enamel")

    b.category("fit-drainer" if radio_fit else "galley")
    box("Drainboard cupboard",(1.47,.41,-1.63),(.43,.77,.47),"paint",.01)
    box("Fluted drainboard",(1.47,.825,-1.63),(.43,.045,.51),"steel",.01)
    for i in range(8):
        box("Raised pressing",(1.29+i*.051,.852,-1.63),(.012,.009,.36),"steel",.004)
    if radio_fit:
        b.category("fit-sink")
    shell("Galley sink",1.94,-1.64,[(.68,.15,.12),(.815,.22,.20),(.845,.23,.21),
          (.847,.202,.18),(.715,.143,.104),(.697,.019,.019)],"steel")
    rod("Sink plug",(1.94,.691,-1.64),(1.94,.698,-1.64),.018,"black")
    # One continuous rolled sheet supports the sink at its rim and carries the pump.
    rim=[]
    angles=sorted(set([2*pi*i/48 for i in range(48)] +
                      [atan2(z/.20,x/.22)%(2*pi) for x in (-.252,.34) for z in (-.25,.26)]))
    for angle in angles:
        x,z=.22*cos(angle),.20*sin(angle)
        scale=min((.34 if x>0 else -.252)/x if abs(x)>1e-8 else 1e6,
                  (.26 if z>0 else -.25)/z if abs(z)>1e-8 else 1e6)
        rim.extend([(1.94+x,.834,-1.64+z),(1.94+x*scale,.834,-1.64+z*scale)])
    b.mesh("Pierced worktop",rim,[(2*i,2*i+1,2*((i+1)%len(angles))+1,2*((i+1)%len(angles)))
                                 for i in range(len(angles))],"steel")
    for x in (1.706,2.26):
        box("Sink cupboard side",(x,.43,-1.64),(.028,.8,.49),"paint",.003)
    for x in (1.84,2.125):
        box("Hinged cupboard door",(x,.422,-1.39),(.27,.72,.025),"paint",.007)
        rod("Cupboard pull",(x,.69,-1.374),(x,.69,-1.346),.018,"black")
    box("Rolled front edge",(1.983,.824,-1.382),(.59,.024,.016),"steel",.004)
    pipe("Waste trap",[(1.94,.696,-1.64),(1.94,.47,-1.64),(1.94,.42,-1.72),
                        (1.94,.45,-1.83),(1.94,.085,-1.83)],.025)
    pipe("Pump discharge",[(2.16,.77,-1.79),(2.16,1.02,-1.79),(2.14,1.06,-1.77),
                           (2.07,1.06,-1.70),(2.05,1.024,-1.685)],.014,"brass")
    rod("Hand pump barrel",(2.16,.71,-1.79),(2.16,.973,-1.79),.034,"brass")
    pipe("Pump lever",[(2.16,.95,-1.79),(2.204,1.008,-1.79),(2.27,.974,-1.79)],.012)
    b.category("fit-stores" if radio_fit else "galley-rack")
    for y in (.43,1.18,1.52):
        box("Aft galley rack",(2.245,y,-1.16),(.195,.027,.61),"wood",.007)
        rod("Rack retaining rail",(2.146,y+.077,-1.45),(2.146,y+.077,-.87),.009,"steel")
    for z in (-1.44,-.88):
        rod("Rack upright",(2.146,.39,z),(2.146,1.61,z),.011,"steel")
    for z in (-1.20,-1.03):
        shell("Provision tin",2.25,z,[(1.195,.06,.06),(1.365,.06,.06),(1.367,.001,.001)],"enamel")
    b.category("fit-bottle" if radio_fit else "galley")
    shell("Gas bottle",.50,-1.08,[(.02,.087,.087),(.052,.103,.103),(.465,.102,.102),
          (.51,.078,.078),(.534,.028,.028)],"red")
    rod("Bottle valve",(.50,.534,-1.08),(.50,.58,-1.08),.024,"brass")
    for y in (.14,.40):
        pipe("Bottle retaining strap",[(.34,y,-1.18),(.47,y,-1.19),(.56,y,-1.17),
             (.61,y,-1.10),(.60,y,-1.03),(.54,y,-.979),(.45,y,-.985),(.34,y,-1.0)],.011)
        box("Strap cleat",(.337,y,-1.09),(.023,.07,.22),"trim",.003)
    pipe("Regulator line",[(.50,.56,-1.08),(.39,.56,-1.08),(.39,.54,-1.42)],.01,"brass")
    b.category("wash")
    shell("Pedestal closet",3.78,-1.41,[(.024,.145,.12),(.055,.15,.125),
          (.19,.105,.095),(.28,.165,.142),(.405,.248,.17),(.422,.25,.17),
          (.421,.213,.143),(.339,.162,.114),(.244,.073,.052),(.238,.043,.035)],"enamel")
    shell("Closet seat",3.78,-1.41,[(.422,.246,.173),(.445,.252,.178),
          (.454,.236,.167),(.454,.185,.127),(.440,.178,.120),(.422,.183,.124)],"wood")
    b.ellipsoid("Trap well",(3.78,.233,-1.41),(.087,.012,.072),"black")
    box("High cistern",(4.009,1.35,-1.41),(.17,.325,.41),"enamel",.028)
    b.category("wash-pipes")
    pipe("Flush pipe",[(3.99,1.20,-1.41),(3.99,.44,-1.41),(3.92,.36,-1.41)],.028)
    b.category("wash")
    rod("Pull chain",(3.95,1.36,-1.17),(3.95,.875,-1.17),.004,"brass")
    b.ellipsoid("Chain pull",(3.95,.85,-1.17),(.028,.065,.028),"wood")
    shell("Washbasin",2.72,-1.60,[(.67,.10,.09),(.77,.203,.18),(.827,.233,.205),
          (.833,.241,.214),(.842,.215,.187),(.784,.179,.156),(.708,.022,.022)],"enamel")
    pipe("Basin waste",[(2.72,.71,-1.60),(2.72,.50,-1.60),(2.51,.50,-1.60)],.02)
    for x in (2.57,2.87):
        box("Basin wall lug",(x,.69,-1.891),(.038,.19,.023),"trim",.004)
        b.category("wash-pipes")
        pipe("Basin wall bracket",[(x,.60,-1.88),(x,.792,-1.51),(x,.792,-1.88)],.012)
        b.category("wash")
    pipe("Basin tap",[(2.72,.82,-1.82),(2.72,.95,-1.82),(2.72,.95,-1.72),
                       (2.72,.926,-1.72)],.012,"brass")
    pipe("Shower riser",[(3.17,.12,-1.86),(3.17,1.77,-1.86),(3.17,1.84,-1.80),
                          (3.17,1.84,-1.69),(3.17,1.80,-1.66)],.015)
    b.ellipsoid("Shower rose",(3.17,1.785,-1.653),(.11,.036,.099),"steel")
    for x in (3.07,3.27):
        rod("Mixer cock",(x,.95,-1.864),(x,.95,-1.80),.021,"brass")
        rod("Cross handle",(x-.039,.95,-1.795),(x+.039,.95,-1.795),.009,"enamel")
    rod("Mixer manifold",(3.07,.95,-1.86),(3.27,.95,-1.86),.021,"brass")
    rod("Shower drain",(3.15,.008,-1.43),(3.15,.018,-1.43),.052,"steel")
    for offset in (-.024,0,.024):
        box("Drain slot",(3.15+offset,.019,-1.43),(.007,.002,.057),"black")

    drying_locker(b)
    vestibule(b)


def vestibule(b, split_boots=False):
    box,rod=b.box,b.rod
    pipe,shell=service_shapes(b)
    room="airlock-period" if split_boots else "vestibule"
    b.category(room)
    box("Electrical distribution case",(4.03,1.35,1.26),(.14,.59,.38),"paint",.012)
    for i in range(6):
        z=1.16+(i%2)*.18
        y=1.17+(i//2)*.156
        rod("Porcelain fuse holder",(3.955,y,z),(3.926,y,z),.027,"enamel")
        rod("Bakelite fuse cap",(3.927,y,z),(3.903,y,z),.020,"black")
    for i in range(4):
        z=1.13+i*.072
        pipe("Armoured conduit",[(4.02,1.06,z),(4.02,.86,z),(4.066,.78,z),(4.066,.12,z)],.011)
    if split_boots:
        b.category("six-proxy-boots")
    for x,z in ((3.88,1.59),(3.91,1.76)):
        b.ellipsoid("Felt boot toe",(x-.059,.089,z),(.283,.151,.117),"wool")
        shell("Open felt boot upper",x,z,[(.07,.070,.054),(.16,.069,.055),(.225,.058,.050),
              (.38,.074,.064),(.38,.063,.053),(.249,.051,.044)],"wool")
        b.ellipsoid("Leather sole",(x-.056,.037,z),(.285,.035,.12),"rubber")
    b.category(room)
    for z in (.96,1.12):
        pipe("Wet gear hook",[(2.458,1.57,z),(2.523,1.55,z),(2.538,1.58,z)],.011,"brass")

"""Kharkovchanka living compartment fittings. Coordinates are metres above deck."""
from math import cos, pi, sin


def radio_shelf(b, x_offset=0, lift=0):
    b.box("Radio bookshelf",(-.879+x_offset,1.358+lift,-1.80),(1.03,.025,.218),"wood",.004)
    for x in (-1.321,-.44):
        b.rod("Shelf stay",(x+x_offset,1.193+lift,-1.90),(x+x_offset,1.35+lift,-1.702),.008,"steel")


def quilt(b, y, z, phase):
    # The border rolls down over the ticking and the upper surface has shallow puckers.
    def point(u, v, lift=0):
        edge = max(abs(2*u-1)**12, abs(2*v-1)**10)
        wrinkle = .005*sin(17*u + phase + 3*v)*cos(13*v+4*u)
        return (-.985 + 1.336*u, y+.133-.010*edge+wrinkle+lift, z+.588*(v-.5))

    nx, nz = 24, 12
    verts = [point(i/nx, j/nz) for i in range(nx+1) for j in range(nz+1)]
    faces = []
    for i in range(nx):
        for j in range(nz):
            a = i*(nz+1)+j
            faces.append((a, a+1, a+nz+2, a+nz+1))
    b.mesh("Russet coverlet", verts, faces, "coverlet", smooth=True)
    for side in [0,1]:
        hem=[]
        for i in range(nx+1):
            u=i/nx
            x,top,w=point(u,side)
            hem.extend([(x,top,w),(x,y+.060+.008*sin(12*u+phase),w+(.004 if side else -.004))])
        b.mesh("Bound hanging edge",hem,[(2*i,2*i+1,2*i+3,2*i+2) for i in range(nx)],"coverlet",True)

    # Open diamonds woven in two narrow bands at the head and foot.
    verts, faces = [], []
    for band in (.12, .18, .84, .90):
        for j in range(12):
            a, c = j/12, (j+1)/12
            left = band + (.018 if j%2 else 0)
            right = band + (.018 if (j+1)%2 else 0)
            k = len(verts)
            verts.extend((point(left,a,.0018),point(right,c,.0018),
                          point(right+.005,c,.0018),point(left+.005,a,.0018)))
            faces.append((k,k+1,k+2,k+3))
    b.mesh("Woven chevron bands", verts, faces, "flax")


def build(b):
    box, rod = b.box, b.rod
    for name, color in (("coverlet","#95583f"),("flax","#e7c69a"),
                        ("leatherette","#776153"),("receiver","#4d574d"),
                        ("dial","#e4c88e"),("ticking","#c2ac85")):
        b.material(name,color)
    b.category("berths")
    for x in (-1.455,.33):
        for z in (.084,1.857):
            box("Bunk foot plate",(x,.018,z),(.085,.036,.082),"steel",.006)
            rod("Tubular end standard",(x,.026,z),(x,1.48,z),.016,"trim")
        for y in (.37,1.37):
            rod("Bedstead cross member",(x,y,.08),(x,y,1.86),.021,"trim")
    for tier,y in enumerate((.39,1.39)):
        for n,z in enumerate((.368,.973,1.578)):
            for side in (-.283,.283):
                rod("Longitudinal cot rail",(-1.455,y-.018,z+side),
                    (.33,y-.018,z+side),.014,"steel")
            box("Canvas bed bottom",(-.56,y,z),(1.795,.033,.566),"ticking",.009)
            box("Ticking mattress",(-.558,y+.054,z),(1.80,.101,.575),"linen",.036)
            quilt(b,y,z,n+tier)
            b.ellipsoid("Linen head pillow",(-1.211,y+.143,z),(.442,.113,.498),"cream")
            box("Turned sheet",(-.987,y+.115,z),(.126,.018,.555),"linen",.008)
    b.category("mess")
    box("Mess table dark edging",(1.10,.744,1.04),(.742,.049,1.64),"trim",.014)
    box("Varnished table top",(1.10,.768,1.04),(.738,.017,1.632),"wood",.008)
    for x in (.811,1.383):
        rod("Table leg",(x,.022,.30),(x,.733,.30),.018,"steel")
        box("Table foot",(x,.012,.30),(.08,.024,.071),"steel",.004)
    box("Table locker",(1.10,.358,1.72),(.681,.711,.247),"wood",.011)
    box("Locker door",(1.10,.367,1.589),(.627,.615,.017),"wood",.008)
    rod("Locker pull",(1.30,.55,1.575),(1.30,.61,1.575),.008,"brass")
    for z in (.52,1.065,1.61):
        for s in (-.192,.192):
            for a,c in [((1.77,.044),(1.82,.416)),((2.20,.044),(2.105,.415)),
                        ((1.77,.044),(2.20,.044)),((2.105,.415),(2.255,1.11))]:
                rod("Seat tubular frame",(a[0],a[1],z+s),(c[0],c[1],z+s),.013,"trim")
        box("Seat pad",(1.944,.44,z),(.50,.109,.503),"leatherette",.048)
        # Upholstered back with a forward lumbar curve.
        profile=[(2.072,.457),(2.074,.666),(2.115,.82),(2.158,.943),
                 (2.175,1.10),(2.201,1.145),(2.263,1.143),(2.27,1.09),
                 (2.25,.925),(2.206,.79),(2.175,.648),(2.172,.457)]
        verts=[(x,h,z+w) for w in (-.244,.244) for x,h in profile]
        n=len(profile)
        faces=[tuple(range(n)),tuple(reversed(range(n,2*n)))]
        faces.extend((j,n+j,n+(j+1)%n,(j+1)%n) for j in range(n))
        b.mesh("Shaped upholstery",verts,faces,"leatherette")
    b.category("mess-tea")
    for x,z in ((1.02,1.23),(1.24,1.04)):
        rod("Enamel beaker",(x,.778,z),(x,.861,z),.038,"enamel",20)
        rod("Beaker rim",(x,.861,z),(x,.865,z),.039,"trim",20)
        rod("Black tea",(x,.865,z),(x,.866,z),.034,"dial",20)
        for start,end in [((0,.847),(.051,.847)),((.051,.847),(.051,.799)),
                          ((.051,.799),(0,.799))]:
            rod("Beaker handle",(x+start[0],start[1],z),(x+end[0],end[1],z),.004,"enamel")
    b.category("mess")
    # Wall clock and expedition plotting sheet above the bench, visible across the mess.
    rod("Clock casing",(2.32,1.73,.42),(2.35,1.73,.42),.113,"trim",40)
    rod("Clock face",(2.314,1.73,.42),(2.322,1.73,.42),.100,"paper",40)
    for tick in range(12):
        a=tick*pi/6
        rod("Clock division",(2.310,1.73+.084*cos(a),.42+.084*sin(a)),
            (2.310,1.73+.094*cos(a),.42+.094*sin(a)),.0022,"black",6)
    for dy,dz in [(.049,-.043),(-.063,-.032)]:
        rod("Clock hand",(2.305,1.73,.42),(2.305,1.73+dy,.42+dz),.0032,"black",6)
    box("Chart frame",(2.341,1.54,1.18),(.026,.428,.663),"wood",.009)
    box("Chart paper",(2.324,1.54,1.18),(.004,.382,.612),"paper",.002)
    for i in range(5):
        z=.915+i*.132
        rod("Chart graticule",(2.320,1.365,z),(2.320,1.711,z),.0013,"cab ink",5)
    for i in range(4):
        y=1.394+i*.098
        rod("Chart graticule",(2.320,y,.89),(2.320,y,1.466),.0013,"cab ink",5)
    for i in range(15):
        def route(j):
            return (2.317,1.414+.012*j+.024*sin(j*1.15),.925+.035*j)
        rod("Pencilled traverse",route(i),route(i+1),.0033,"red",6)
    b.category("radio")
    box("Operator desk",(-.756,.745,-1.622),(1.416,.049,.548),"wood",.012)
    box("Desk drawer pedestal",(-1.261,.372,-1.629),(.359,.71,.495),"wood",.012)
    for y in (.217,.450,.643):
        box("Drawer front",(-1.261,y,-1.374),(.333,.157,.025),"wood",.004)
        rod("Bail pull",(-1.304,y+.026,-1.346),(-1.218,y+.026,-1.346),.009,"brass")
    for z in (-1.837,-1.406):
        rod("Desk leg",(-.10,.015,z),(-.10,.723,z),.019,"trim")
    box("Shortwave receiver case",(-.986,.987,-1.708),(.726,.421,.323),"receiver",.018)
    box("Receiver faceplate",(-.986,.987,-1.538),(.701,.399,.023),"receiver",.008)
    box("Tuning scale bezel",(-1.016,1.066,-1.522),(.361,.108,.014),"black",.011)
    box("Backlit scale",(-1.016,1.066,-1.513),(.327,.082,.007),"dial",.005)
    for j in range(21):
        x=-1.166+j*.015
        box("Scale graduation",(x,1.064,-1.508),(.0018,.030 if j%5==0 else .014,.002),"black")
    for x,y,r in ((-1.226,.918,.047),(-1.082,.916,.033),(-.945,.916,.033),
                  (-.755,.98,.072),(-1.282,1.075,.025)):
        rod("Knurled tuning wheel",(x,y,-1.53),(x,y,-1.478),r,"black",20)
        box("Index mark",(x,y+r*.65,-1.476),(.003,r*.38,.003),"cream")
    box("Speaker enclosure",(-.411,.905,-1.734),(.314,.261,.233),"receiver",.011)
    for j in range(8):
        box("Speaker grille slot",(-.411,.837+j*.018,-1.615),(.211,.006,.005),"black")
    box("Telegraph key base",(-.433,.785,-1.442),(.184,.023,.111),"trim",.006)
    rod("Telegraph lever",(-.493,.812,-1.456),(-.379,.831,-1.426),.009,"brass")
    rod("Key button",(-.379,.83,-1.426),(-.379,.843,-1.426),.021,"black")
    for x in (-.95,-.48):
        for a,c in [((.86,-1.87),(.84,-1.892)),((.84,-1.892),(1.33,-1.892)),
                    ((1.33,-1.892),(1.33,-1.86))]:
            rod("Clothbound wire",(x,*a),(x,*c),.005,"rubber")
    radio_shelf(b)
    for j in range(6):
        box("Logbook spine",(-1.25+j*.034,1.478,-1.807),(.03,.207,.149),
            ("coverlet","blue","receiver")[j%3],.003)
    box("Open station log",(-.852,.774,-1.427),(.278,.008,.134),"paper",.002)
    for j in range(5):
        box("Log ruling",(-.852,.779,-1.47+j*.018),(.243,.001,.001),"blue")
    for x in (-.827,-.565):
        for z in (-1.284,-.981):
            rod("Chair leg",(x,.017,z),(x,.422,z),.014,"trim")
    box("Operator chair",(-.696,.435,-1.133),(.354,.067,.373),"leatherette",.027)
    for x in (-.827,-.565):
        rod("Back upright",(x,.441,-.981),(x,.801,-.951),.012,"trim")
    box("Chair back",(-.696,.767,-.948),(.356,.168,.055),"leatherette",.023)
    # Pinned plotting sheet on the forward bulkhead beside the operator.
    box("Plotting board",(-1.485,1.236,-1.175),(.032,.402,.476),"wood",.008)
    box("Polar plotting sheet",(-1.465,1.236,-1.175),(.006,.361,.436),"paper")
    for radius in (.041,.082,.124):
        for j in range(30):
            a, c=2*pi*j/30,2*pi*(j+1)/30
            rod("Printed parallel",(-1.461,1.236+radius*sin(a),-1.175+radius*cos(a)),
                (-1.461,1.236+radius*sin(c),-1.175+radius*cos(c)),.00085,"blue",4)
    for j in range(8):
        a=2*pi*j/8
        rod("Printed meridian",(-1.461,1.236,-1.175),
            (-1.461,1.236+.142*sin(a),-1.175+.142*cos(a)),.00075,"blue",4)
    for y in (1.07,1.401):
        for z in (-1.378,-.972):
            rod("Chart tack",(-1.46,y,z),(-1.457,y,z),.006,"brass")

"""Loose expedition stores in the two recesses of the 2032 port-bay trial."""
from math import cos, pi, sin


def build(b):
    for name, tint in [('crate teal','#386562'),('stoneware','#d4b981'),
                       ('wax paper','#b38b58'),('label ink','#474638'),
                       ('ochre','#cd994c'),('chilli','#934737'),('blue bin','#617b85')]:
        b.material(name,tint)
    provisions(b)
    cab_spares(b)


def provisions(b):
    b.category('provisions')
    box,rod=b.box,b.rod
    x=.523
    # Two low runners guide separate lift-out bins towards the passage.
    for side in (-1,1):
        rail=x+side*.181
        box('Pantry runner',(rail-side*.015,.012,1.009),(.054,.026,1.52),'steel',.002)
        box('Runner lip',(rail+side*.012,.032,1.009),(.006,.044,1.52),'trim',.002)
        for z in (.281,1.737):
            rod('Runner fixing',(rail,.024,z),(rail,.030,z),.007,'oxide',6)
    rod('Removable transit pin',(x-.198,.059,.265),(x+.200,.059,.265),.007,'steel',10)
    rod('Bent pin keeper',(x+.193,.059,.265),(x+.193,.082,.253),.004,'brass',8)

    # A low slotted delivery crate keeps this week's cans visible from the aisle.
    z=.504
    box('Milk crate base',(x,.047,z),(.342,.044,.43),'crate teal',.006)
    for side in (-1,1):
        for end in (-1,1):
            box('Reinforced corner',(x+side*.16,.141,z+end*.203),(.025,.188,.025),'crate teal',.003)
        for h in (.084,.141,.221):
            box('Openwork side',(x+side*.166,h,z),(.011,.021,.428),'crate teal',.003)
            box('Openwork end',(x,h,z+side*.208),(.334,.021,.012),'crate teal',.003)
        for offset in (-.11,0,.11):
            box('Lattice upright',(x+side*.165,.151,z+offset),(.012,.154,.012),'crate teal',.002)
        for offset in (-.103,.103):
            box('Grip shoulder',(x+offset,.153,z+side*.207),(.016,.147,.014),'crate teal',.002)
    for i,(dx,dz,finish) in enumerate([(-.081,-.114,'chilli'),(.063,-.100,'stoneware'),
                          (-.082,.017,'stoneware'),(.058,.027,'chilli'),(-.081,.141,'chilli')]):
        cx,cz=x+dx,z+dz
        h=.140 if i%2 else .154
        y=.069
        rod('Food tin',(cx,y,cz),(cx,y+h,cz),.052,'steel',20)
        rod('Paper can band',(cx,y+.019,cz),(cx,y+h-.02,cz),.0528,finish,20)
        for dy in (.004,h-.003):
            rod('Rolled can seam',(cx,y+dy-.002,cz),(cx,y+dy+.002,cz),.055,'steel',20)
        rod('Stamped can lid',(cx,y+h,cz),(cx,y+h+.0015,cz),.043,'trim',20)
        box('Pull tab',(cx+.009,y+h+.003,cz),(.028,.003,.013),'steel',.001)
    box('Inventory tape',(x,.144,z-.215),(.201,.048,.002),'paper')
    b.text('Food date','BEANS  /  USE FIRST',(x,.136,z-.2165),.017,'label ink',(0,0,-1))

    # A gasketed chow box stores dry grain behind the open crate.
    z=1.003
    box('Dry bin body',(x,.172,z),(.326,.291,.443),'blue bin',.021)
    box('Lid gasket',(x,.317,z),(.341,.017,.453),'rubber',.006)
    box('Overhung lid',(x,.334,z),(.349,.031,.456),'blue bin',.01)
    for side in (-1,1):
        box('Stamped lid rib',(x+side*.135,.352,z),(.014,.008,.363),'blue bin',.003)
        box('Over-centre hasp',(x+side*.084,.302,z-.229),(.032,.057,.012),'steel',.003)
    box('Masking tape',(x,.350,z),(.109,.002,.259),'paper',.001)
    b.text('Rice bin','RICE  /  12 LB',(x,.352,z),.030,'label ink',(0,1,0))

    # A repaired slat box holds hardy roots and folded bags of dried staples.
    z=1.512
    box('Crate base',(x,.041,z),(.338,.031,.43),'wood',.003)
    for side in (-1,1):
        for end in (-1,1):
            box('Crate corner cleat',(x+side*.148,.152,z+end*.19),(.031,.22,.027),'endgrain',.002)
        for h in (.09,.169,.237):
            box('Side lath',(x+side*.163,h,z),(.012,.052,.431),'wood',.002)
            box('End lath',(x,h,z+side*.210),(.336,.052,.010),'wood',.002)
    for dx,dz,w,height in [(-.065,.083,.120,.229),(.071,.086,.112,.215)]:
        box('Waxed paper bag',(x+dx,.056+height/2,z+dz),(w,height,.143),'wax paper',.018)
        box('Folded paper seam',(x+dx,.055+height,z+dz),(w*.95,.019,.040),'paper',.005)
    for dx,dz,y,width in [(-.077,-.109,.108,.133),(.060,-.121,.107,.139),
                          (.025,-.017,.114,.119),(-.064,-.073,.184,.114)]:
        b.ellipsoid('Winter onion',(x+dx,y,z+dz),(width,.107,.115),'ochre')
        rod('Papery stem',(x+dx,y+.045,z+dz),(x+dx+.010,y+.069,z+dz+.005),.006,'wax paper',6)


def cab_spares(b):
    b.category('cab-spares')
    box,rod=b.box,b.rod
    # Shallow trays pull toward the bow between the original cot standards.
    for z,depth,paint in [(.355,.464,'red'),(.882,.492,'surplus'),(1.455,.511,'trim')]:
        x=-1.878
        for side in (-1,1):
            box('Skid',(x,.018,z+side*(depth/2-.038)),(.467,.024,.034),'rubber',.004)
        box('Tray pan',(x,.039,z),(.472,.018,depth),paint,.006)
        for side in (-1,1):
            box('Folded sidewall',(x,.098,z+side*(depth/2-.007)),(.472,.105,.014),paint,.005)
            box('Returned lip',(x,.151,z+side*(depth/2-.007)),(.469,.009,.018),paint,.003)
        box('Back wall',(x+.229,.092,z),(.014,.100,depth),paint,.005)
        box('Tray front',(x-.229,.084,z),(.014,.093,depth),paint,.004)
        for dz in (-.059,.059):
            rod('Handle eye',(x-.236,.098,z+dz),(x-.255,.098,z+dz),.010,'oxide',10)
            rod('Folding wire pull',(x-.254,.098,z+dz),(x-.262,.069,z+dz),.005,'steel',8)
        rod('Folding wire grip',(x-.262,.069,z-.059),(x-.262,.069,z+.059),.006,'steel',10)
        # A deck-mounted turn button swings down to let this tray slide out.
        stop=z+.135
        box('Keeper foot',(x-.247,.019,stop),(.038,.018,.055),'steel',.003)
        box('Keeper post',(x-.249,.047,stop),(.012,.059,.031),'trim',.003)
        box('Swing tongue',(x-.247,.077,stop),(.011,.065,.016),'ochre',.003)
        rod('Keeper pivot',(x-.263,.057,stop),(x-.241,.057,stop),.009,'steel',8)

    # A drained stamped service can lies on its broad side; the cap and bail face the operator.
    x,z=-1.861,.356
    box('Drained service can',(x,.123,z),(.352,.149,.286),'chilli',.026)
    box('Pressed perimeter seam',(x,.128,z),(.358,.009,.291),'oxide',.004)
    for sign in (-1,1):
        rod('Raised X pressing',(x-.101,.198,z+sign*.090),(x+.104,.198,z-sign*.090),.006,'chilli',8)
    rod('Filler neck',(x-.169,.136,z-.078),(x-.190,.146,z-.078),.023,'oxide',16)
    rod('Knurled cap',(x-.190,.146,z-.078),(x-.202,.151,z-.078),.029,'brass',12)
    for dz in (.014,.09):
        rod('Handle flange',(x-.165,.143,z+dz),(x-.207,.143,z+dz),.008,'chilli',8)
    rod('Carrying grip',(x-.207,.143,z+.014),(x-.207,.143,z+.09),.011,'chilli',10)
    box('Drain tag',(x+.117,.199,z),(.065,.002,.179),'paper')
    b.text('Empty can mark','DRAINED',(x+.121,.201,z),.024,'label ink',(0,1,0))

    # A folded divider cradles two upright spin-on filters beside the return hose.
    box('Filter divider',(-1.864,.081,.878),(.014,.066,.445),'trim',.003)
    for z in (.684,.876,1.073):
        box('Cradle end',(-1.948,.077,z),(.153,.058,.012),'trim',.002)
    for z,mat in [(.776,'cream'),(.976,'ochre')]:
        x=-1.944
        rod('Filter cup',(x,.048,z),(x,.205,z),.067,mat,24)
        rod('Rolled filter lip',(x,.202,z),(x,.212,z),.069,'steel',24)
        rod('Seal land',(x,.212,z),(x,.216,z),.055,'rubber',24)
        rod('Filter plate',(x,.216,z),(x,.218,z),.047,'steel',20)
        rod('Threaded centre',(x,.218,z),(x,.220,z),.014,'black',14)
        for i in range(6):
            a=i*pi/3;px=x+.031*cos(a);pz=z+.031*sin(a)
            rod('Filter inlet',(px,.218,pz),(px,.219,pz),.005,'oxide',8)
    x,z=-1.745,.873
    for i in range(34):
        a=i*2*pi/16;c=(i+1)*2*pi/16;y=.060+i*.00145
        rod('Coiled return hose',(x+.052*cos(a),y,z+.112*sin(a)),
            (x+.052*cos(c),y+.00145,z+.112*sin(c)),.009,'rubber',8)
    rod('Hose ferrule',(x+.037,.109,z+.079),(x+.021,.109,z+.106),.013,'brass',8)

    # Canvas tool roll with two straps and a few exposed ring ends.
    x,z=-1.86,1.455
    rod('Canvas roll',(x,.129,z-.150),(x,.129,z+.140),.081,'wool',20)
    for dz in (-.083,.076):
        rod('Webbing band',(x,.129,z+dz-.012),(x,.129,z+dz+.012),.084,'webbing',20)
        box('Strap buckle',(x-.069,.172,z+dz),(.027,.022,.033),'brass',.003)
    for i in range(3):
        px=x-.038+i*.037;pz=z+.161
        rod('Spanner neck',(px,.127,pz-.022),(px,.127,pz+.016),.006,'steel',8)
        for j in range(10):
            a=j*pi/5;c=(j+1)*pi/5
            rod('Ring end',(px+.012*cos(a),.127,pz+.026+.012*sin(a)),
                (px+.012*cos(c),.127,pz+.026+.012*sin(c)),.0035,'steel',6)

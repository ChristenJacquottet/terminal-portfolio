"""Built-in supports, cargo and bindings for the six-month fit, in deck metres."""
from math import cos, pi, radians, sin, tau


class Load:
    """Work in a container's local axes after the whole load has been turned."""
    def __init__(self, kit, x, h, z, degrees):
        self.kit = kit
        self.origin = (x, h, z)
        self.angle = radians(degrees)
        self.c = cos(self.angle)
        self.s = sin(self.angle)

    def point(self, p):
        x, h, z = p
        a, b, c = self.origin
        return a + self.c*x + self.s*z, b+h, c-self.s*x+self.c*z

    def box(self, name, p, dimensions, finish, bevel=0):
        self.kit.box(name, self.point(p), dimensions, finish, bevel, (0, self.angle, 0))

    def line(self, name, path, radius, finish):
        for a, b in zip(path, path[1:]):
            self.kit.rod(name, self.point(a), self.point(b), radius, finish, 8)

    def skin(self, name, vertices, faces, finish, smooth=False):
        self.kit.mesh(name, [self.point(v) for v in vertices], faces, finish, smooth)

    def ribbon(self, name, path, width, finish):
        verts = [(x, h, z+side*width/2) for x, h, z in path for side in (-1, 1)]
        self.skin(name, verts, [(k,k+1,k+3,k+2) for k in range(0,len(verts)-2,2)], finish)


def sewn_roll(load, x, h, z, radius, length, finish):
    """An end-on piece of rolled cloth, with a slightly buckled bound edge."""
    sides = 26
    rows = 11
    verts = []
    for j in range(rows):
        v = j/(rows-1)
        for i in range(sides):
            a = tau*i/sides
            r = radius*(1 + .055*sin(3*a+.7*v) + .035*sin(7*a+3*v))
            verts.append((x+(v-.5)*length+.002*sin(a*3), h+r*cos(a), z+r*sin(a)))
    faces = [(j*sides+i,j*sides+(i+1)%sides,(j+1)*sides+(i+1)%sides,(j+1)*sides+i)
             for j in range(rows-1) for i in range(sides)]
    faces += [tuple(reversed(range(sides))),tuple(range((rows-1)*sides,rows*sides))]
    load.skin('Cut strip of rolled blanket', verts, faces, finish, True)
    spiral = []
    for i in range(48):
        r = radius*(.09+.86*i/47)
        a = i*tau/21
        for offset in (-.0014,.0014):
            spiral.append((x+length/2+.0025, h+(r+offset)*cos(a), z+(r+offset)*sin(a)))
    load.skin('Visible winding at end', spiral,
              [(k,k+1,k+3,k+2) for k in range(0,len(spiral)-2,2)],'cab stripe')


def slatted_bin(load, w, d, h, closed):
    load.box('Plywood crate bottom', (0,.009,0), (w,.018,d), 'work pine', .002)
    for side in (-1, 1):
        for end in (-1, 1):
            load.box('Reinforced corner cleat', (side*(w/2-.018),h/2,end*(d/2-.018)),
                     (.027,h,.027), 'wood', .002)
        for row in range(3):
            y = .024+row*(h-.042)/2
            load.box('Resawn long slat', (side*(w/2-.005),y,0), (.010,.037,d),
                     'work oak' if row == 0 else 'work pine', .0015)
            load.box('Cross slat', (0,y,side*(d/2-.005)), (w-.020,.037,.010),
                     'wood' if row == 1 else 'work pine', .0015)
            for end in (-1, 1):
                load.line('Drive nail', [(side*w/2,y,end*(d/2-.021)),
                                         (side*(w/2+.0015),y,end*(d/2-.021))], .0024, 'oxide')
    if closed:
        for i in range(4):
            load.box('Rough lid board', (0,h+.007,(i-1.5)*d/4), (w,.014,d/4-.0025),
                     'work pine' if i == 2 else 'wood', .0018)


def airlock(b):
    b.category('six-stores-airlock')
    # The transverse cleats bear on the two existing webbing bands at 0.511 m.
    kit = Load(b, 2.577, .511, 1.070, 4)
    slatted_bin(kit, .267, .347, .112, False)
    for z, r, finish in ((-.09,.047,'linen'), (.004,.043,'flax'), (.091,.045,'pack nylon')):
        sewn_roll(kit, 0, .018+r, z, r, .235, finish)
    # One old shock cord with a wrapped metal end; a loose tail returns to the
    # attachment hole in the rim instead of projecting into the boarding route.
    kit.line('Shock cord over gasket rolls',
             [(-.134,.086,-.125),(-.119,.122,-.114),(-.075,.108,-.061),
              (.022,.119,.014),(.115,.117,.093),(.139,.091,.114)], .0041, 'black')
    kit.line('Bent cord hook',[(.139,.091,.114),(.140,.082,.116),(.133,.077,.118),(.127,.087,.117)],
             .0029,'steel')
    kit.box('Clipped stock card backing',(.135,.061,0),(.003,.051,.152),'paper',.001)
    for z in (-.067,.065):
        kit.box('Bent tag clip',(.137,.082,z),(.004,.014,.009),'oxide',.001)
    # Sewn hanger tape between the coat's nape and the original jamb hook.
    kit = Load(b, 3.837, 0, .827, 0)
    points = [(-.033,1.690,.004),(-.021,1.744,.003),(-.003,1.813,-.002),
              (.003,1.824,.001),(.012,1.800,.009),(.028,1.703,.004)]
    kit.ribbon('Sewn hanger at back neck',points,.012,'shell cloth')


def folded_sack(load, x, z, width, depth, height):
    # Stitched side gussets and folded paper mouth; the fill settles at the foot.
    rows = ((.015,.78,.8),(.033,1,1),(.11,1,.96),(.67*height,.93,.84),
            (.89*height,.88,.62),(height,.76,.17))
    vertices = []
    for j,(h,w,d) in enumerate(rows):
        for i,(u,v) in enumerate([(-.8,-1),(.8,-1),(1,-.70),(.90,0),(1,.78),
                                  (.78,1),(-.8,1),(-1,.76),(-.88,0),(-1,-.71)]):
            vertices.append((x+.5*width*u*w+.003*sin(i+2*j),
                             h+.004*sin(i*1.6+j),z+.5*depth*v*d+.004*cos(i*.7+j)))
    ring = 10
    faces = [(j*ring+i,(j+1)*ring+i,(j+1)*ring+(i+1)%ring,j*ring+(i+1)%ring)
             for j in range(len(rows)-1) for i in range(ring)]
    faces.append(tuple(reversed(range(50,60))))
    load.skin('Gusseted paper flour sack',vertices,faces,'kraft')
    load.box('Twice-folded paper mouth',(x,height+.004,z),(.80*width,.012,.023),'binder tape',.002)


def mess(b):
    b.category('six-stores-mess')
    # Beside one another under the table; clearance to the table locker's pull
    # and to the two original tubular front legs is retained.
    crate = Load(b, 1.111, .002, .554, -6)
    # A cut-to-fit liner bridges the open bottom lattice beneath the small cans.
    crate.box('Thin pantry crate liner',(0,.011,0),(.300,.016,.300),'work pine',.003)
    folded_sack(crate, .067, .048, .142, .155, .364)
    for x,z,r,h,finish in ((-.067,-.068,.064,.244,'cream'),(-.069,.082,.065,.285,'red'),
                            (.070,-.090,.049,.234,'flax')):
        for bottom,top,radius,mat in ((.019,h,r,'steel'),(.043,h-.022,r+.0008,finish),
                                      (.021,.025,r+.002,'steel'),(h-.003,h+.002,r+.002,'steel')):
            b.rod('Tinned pantry stock',crate.point((x,bottom,z)),crate.point((x,top,z)),radius,mat,22)
        crate.box('Folded lid tab',(x,h+.003,z+.008),(.029,.002,.010),'oxide',.001)
    crate.line('Frayed elastic over flour',[(-.170,.254,.105),(-.155,.296,.103),
               (.022,.363,.048),(.080,.372,.032),(.158,.308,-.026),(.170,.255,-.049)],.0044,'oxide')
    rack = Load(b, 1.117, .002, 1.053, -4)
    slatted_bin(rack, .410, .405, .225, True)
    rack.box('Shipper stock card',(0,.128,-.205),(.169,.052,.003),'paper',.001)
    case = Load(b, 1.117, .241, 1.053, 4.5)
    case.ribbon('Web belt around toolbox',[(-.204,-.088,.042),(-.204,-.025,.042),
                (-.187,.006,.043),(-.184,.117,.043),(-.171,.133,.045),
                (.166,.133,.047),(.186,.120,.047),(.189,.006,.047),
                (.206,-.042,.047),(.202,-.095,.047)],.024,'pack nylon')
    case.box('Toolbox buckle',(-.192,.040,.042),(.011,.040,.034),'steel',.003)
    case.ribbon('Loose web end',[(-.199,.052,.042),(-.204,.006,.038),
                (-.207,-.042,.034),(-.217,-.062,.018)],.019,'pack nylon')


def bunk(b):
    b.category('six-stores-bunk')
    # The carton's bottom sits directly on the closed case lid. Its opposite
    # corners carry two shock cords back to the existing steel bunk rails.
    load = Load(b, -1.868, 1.707, .475, 4)
    for z, sign in ((-.107,1),(.106,-1)):
        load.line('Shock cord at carton shoulder',
                  [(-.259,-.318,z-.039*sign),(-.245,-.135,z-.025*sign),
                   (-.148,-.014,z),(-.124,.151,z+.007*sign),(-.118,.173,z+.010*sign),
                   (.106,.173,z+.029*sign),(.122,.157,z+.029*sign),(.147,-.008,z+.048*sign),
                   (.250,-.167,z+.058*sign),(.280,-.407,z+.060*sign)],.0044,'dark braid')
        load.line('Bent foot hook',[(-.259,-.318,z-.039*sign),(-.266,-.403,z-.040*sign),
                  (-.278,-.422,z-.041*sign),(-.296,-.425,z-.042*sign),
                  (-.305,-.403,z-.042*sign)],.0038,'steel')


def wash(b):
    b.category('six-stores-wash')
    # Reused case behind the closet beside the bladder, under the towel. A small
    # wash kit sits between two thin wooden cleats bearing on the case lid.
    case = Load(b, 3.924, .109, -1.765, -3.5)
    for x in (-.093,.093):
        case.box('Packing cleat',(x,.004,0),(.022,.016,.154),'wood',.002)
    box = Load(b, 3.925, .121, -1.762, 5)
    w,d,h = .240,.144,.124
    box.box('Salvaged enamel soap tin',(0,h/2,0),(w,h,d),'cream',.012)
    box.box('Press-fit soap lid',(0,h,0),(w+.004,.015,d+.005),'steel',.005)
    box.box('Old stock label',(0,.064,d/2+.001),(.149,.048,.002),'paper',.0015)
    for x in (-.083,.085):
        box.line('Lid retaining cord',[(x,.055,d/2+.004),(x,.12,d/2+.006),
                 (x,.134,.061),(x,.134,-.063),(x,.119,-.078),(x,.027,-.079)],
                 .0036,'dark braid')


def build(b):
    for name,tint in [('work oak','#70543b'),('work pine','#a17d53'),
                      ('shell cloth','#856745'),('pack nylon','#4e5d4a'),('flax','#979a83'),
                      ('cab stripe','#71634d'),('kraft','#b08b5c'),('binder tape','#98805b'),
                      ('dark braid','#6c5942')]:
        b.material(name,tint)
    b.material('oxide','#645948',metal=.46)
    airlock(b)
    mess(b)
    bunk(b)
    wash(b)

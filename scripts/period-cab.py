"""1958 forward cab fittings in vehicle metres, with +Z to port."""
from math import cos, pi, sin


def rounded(x, z, w, d, radius):
    points = []
    for sx, sz, phase in [(1, 1, 0), (-1, 1, pi / 2), (-1, -1, pi), (1, -1, 3 * pi / 2)]:
        for i in range(4):
            a = phase + i * pi / 6
            points.append((x + sx * (w / 2 - radius) + radius * cos(a),
                           z + sz * (d / 2 - radius) + radius * sin(a)))
    return points[::-1]


def pressing(b, name, profile, mat):
    # Horizontal sections follow the wheelhouse metalwork's drawn-lid profiles.
    rings = [[(px, y, pz) for px, pz in rounded(x, z, w, d, r)]
             for x, y, z, w, d, r in profile]
    n = len(rings[0])
    faces = [tuple(reversed(range(n)))]
    for j in range(len(rings) - 1):
        for i in range(n):
            k = (i + 1) % n
            faces.append((j*n+i, j*n+k, (j+1)*n+k, (j+1)*n+i))
    faces.append(tuple(range(n*(len(rings)-1), n*len(rings))))
    b.mesh(name, [p for ring in rings for p in ring], faces, mat, True)


def tube(b, name, path, radius, mat):
    for a, end in zip(path, path[1:]):
        b.rod(name, a, end, radius, mat, 8)


def seat(b, z):
    x = -2.88
    for side in [-.19, .19]:
        t = z + side
        tube(b, 'Bent seat pedestal', [(x-.19,.46,t),(x-.23,.10,t),(x-.19,.065,t),
             (x+.22,.065,t),(x+.25,.10,t),(x+.16,.48,t)], .018, 'steel')
        b.box('Bolted runner', (x,.047,t), (.56,.033,.055), 'trim', .008)
    pressing(b, 'Seat squab', [(x,y,z,w,d,r) for y,w,d,r in [
        (.46,.43,.41,.065),(.49,.51,.48,.07),(.525,.55,.51,.073),
        (.566,.55,.51,.074),(.593,.51,.48,.068),(.6,.39,.36,.06)]], 'cab hide')
    back = [(.52,.33,.19),(.60,.445,.21),(.72,.475,.235),(.96,.478,.275),
            (1.10,.456,.29),(1.163,.405,.296),(1.18,.33,.297)]
    for label, offset, depth, finish in [('Pressed seat pan',.026,.082,'paint'),
                                          ('Upholstered seat back',-.026,.118,'cab hide')]:
        pressing(b,label,[(x+cx+offset,y,z,depth,w,min(.04,depth*.38))
                          for y,w,cx in back], finish)
    for offset in [-.125,0,.125]:
        tube(b,'Swaged seat rib',[(x+cx+.066,y,z+offset) for y,_,cx in back[1:-1]],.006,'trim')


def doghouse(b):
    x = -3.42
    pressing(b,'Engine acoustic casing',[(x-.04,.015,0,.85,1.94,.045),
             (x-.04,.075,0,.85,1.94,.045),(x,.80,0,.73,1.90,.04),
             (x,.856,0,.73,1.90,.04)],'paint')
    for z in [-.627,0,.627]:
        for name,mat,profile in [
            ('Access lid gasket','rubber',[(.854,.685,.609,.036),(.866,.685,.609,.036)]),
            ('Drawn engine access lid','cab lid',[(.866,.68,.602,.037),(.874,.68,.602,.037),
             (.879,.63,.553,.046),(.899,.585,.511,.055),(.899,.535,.463,.052),
             (.887,.505,.433,.05)])]:
            pressing(b,name,[(x,y,z,w,d,r) for y,w,d,r in profile],mat)
        tube(b,'Folding lift handle',[(x+.14,.889,z-.062),(x+.14,.928,z-.06),
             (x+.14,.936,z-.049),(x+.14,.936,z+.049),(x+.14,.928,z+.06),
             (x+.14,.889,z+.062)],.007,'steel')
        b.box('Access cover retaining clip',(-3.059,.79,z),(.025,.089,.048),'trim',.006)
    for z in [-.60,-.30,0,.30,.60]:
        b.box('Engine cover side rib',(-3.034,.41,z),(.030,.57,.031),'trim',.012)


def dial(b, y, z, radius, needle):
    x = -3.416
    for name,advance,r,mat in [('Instrument bezel',.017,radius,'steel'),
                                ('Instrument dial',.020,radius*.86,'black')]:
        b.rod(name,(x,y,z),(x+advance,y,z),r,mat,32)
    for i in range(9):
        a = -.72*pi+i*.18*pi
        def point(r):
            return (x+.022,y+r*cos(a),z+r*sin(a))
        b.rod('Scale graduation',point(radius*.61),point(radius*.76),.0017,'cream',5)
    b.rod('Instrument pointer',(x+.026,y,z),(x+.026,y+radius*.60*cos(needle),
          z+radius*.60*sin(needle)),.0025,'paper',6)


def driver(b):
    z = 1.42
    seat(b,z)
    b.box('Instrument case',(-3.54,.84,z),(.25,.36,.83),'paint',.035)
    b.box('Instrument case cover',(-3.415,.84,z),(.014,.326,.796),'trim',.014)
    # A larger tachometer and speedometer above the smaller engine instruments.
    for y,offset,r,angle in [(.892,-.162,.072,-.83),(.892,.016,.067,-.44),
                             (.90,.182,.045,.62),(.773,-.192,.038,.59),
                             (.773,-.087,.038,-.30),(.773,.021,.038,.78),(.773,.131,.038,-.36)]:
        dial(b,y,z+offset,r,angle)
    for offset in [-.28,.28]:
        t = z+offset
        b.box('Steering lever pedestal',(-3.22,.115,t),(.20,.20,.085),'trim',.018)
        tube(b,'Track steering lever',[(-3.24,.16,t),(-3.19,.43,t),(-3.11,.67,t)],.016,'steel')
        b.rod('Lever grip',(-3.12,.635,t),(-3.083,.748,t),.024,'rubber')
    for t in [1.33,1.51]:
        b.rod('Pedal arm',(-3.54,.08,t),(-3.48,.22,t),.013,'steel')
        b.box('Foot pedal',(-3.48,.222,t),(.096,.026,.087),'rubber',.009)


def navigator(b):
    z = -1.43
    seat(b,z)
    x = -3.51
    b.box('Chart table',(x,.773,z),(.53,.043,.84),'wood',.019)
    b.box('Chart table fiddle',(x-.245,.804,z),(.023,.046,.84),'wood',.006)
    for t in [z-.33,z+.33]:
        tube(b,'Chart table bracket',[(x-.17,.38,t),(x+.18,.748,t),(x-.17,.748,t),
                                      (x-.17,.38,t)],.014,'trim')
    b.category('survey-chart')
    b.box('Survey sheet',(x,.799,z+.06),(.39,.006,.54),'paper',.002)
    for i in range(-2,3):
        b.box('Meridian',(x,.803,z+.06+.084*i),(.36,.001,.0014),'cab ink')
    for i in range(-1,2):
        b.box('Parallel',(x+.081*i,.803,z+.06),(.0014,.001,.51),'cab ink')
    tube(b,'Pencilled traverse',[(x-.12,.804,z-.15),(x-.068,.804,z-.10),
         (x-.05,.804,z+.015),(x+.034,.804,z+.07),(x+.09,.804,z+.19)],.0021,'cab ink')
    b.rod('Chart pencil',(x-.075,.803,z-.28),(x+.07,.803,z-.29),.004,'wood',6)
    b.category('cab')


def berths(b, storage=False):
    if not storage:
        for z in [.08,1.78]:
            for y in [.38,1.28]:
                b.box('Bulkhead berth socket',(-1.554,y,z),(.053,.12,.09),'trim',.009)
    b.category('solo-stack' if storage else 'cab-berths')
    for z in [.065,1.785]:
        b.rod('Demountable bunk standard',(-2.16,.045,z),(-2.16,1.39,z),.018,'steel')
    for y in [.38,1.28]:
        for x in [-2.16,-1.575]:
            b.rod('Tubular bunk side', (x,y,.055),(x,y,1.802),.023,'steel')
        for z in [.065,1.785]:
            b.rod('Bunk end rail',(-2.16,y,z),(-1.56,y,z),.023,'steel')
        if storage and y>1:
            b.box('Salvaged ply cargo deck',(-1.867,y+.026,.93),(.56,.026,1.70),'wood',.006)
            continue
        b.box('Cot canvas',(-1.867,y,.93),(.57,.028,1.70),'linen',.009)
        pressing(b,'Cot mattress',[(-1.868,y+h,.93,w,d,r) for h,w,d,r in [
            (.015,.564,1.70,.052),(.044,.616,1.75,.056),(.110,.61,1.74,.064),
            (.129,.56,1.69,.078)]],'linen')
        if storage:
            b.category('before-quilt')
        pressing(b,'Wool bed blanket',[(-1.867,y+h,.76,w,d,r) for h,w,d,r in [
            (.075,.62,1.37,.038),(.12,.623,1.38,.04),(.139,.558,1.34,.05)]],'wool')
        for z in [.166,.183,.207]:
            b.box('Woven blanket stripe',(-1.867,y+.14,z),(.546,.002,.009),'cab stripe',.001)
        if storage:
            b.category('solo-stack')
        b.ellipsoid('Kapok pillow',(-1.867,y+.15,1.60),(.52,.146,.34),'linen')


def build(b):
    b.category('cab')
    b.material('cab hide','#627e92',rough=.79)
    b.material('cab lid','#8e9b95',metal=.50,rough=.47)
    b.material('cab ink','#757665',rough=.85)
    b.material('cab stripe','#8c7356',rough=.92)
    doghouse(b)
    driver(b)
    navigator(b)
    berths(b)

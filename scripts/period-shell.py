"""First-generation compartments. All heights are measured from the finished deck."""
from math import atan2, cos, hypot, pi, sin

H = 2.09
SIDE = 1.92
PORTS = [-1.985, -.14, 1.585, 3.395]


def build(b, radio_fit=False, compact=False, forward=False):
    shift_galley=radio_fit and not (compact or forward)
    b.material('liner','#bac3a4',rough=.69)
    b.material('wainscot','#a48a69',rough=.69)
    b.material('linoleum','#85755a',rough=.77)
    b.material('pattern','#625744',rough=.76)
    b.material('threshold','#626c67',metal=.37,rough=.63)
    b.material('green seal','#35483e',rough=.80)
    b.category('deck')
    b.box('Deck',(.075,-.034,0),(8.15,.066,3.84),'linoleum')
    # Ribbed washable flooring in the cab and wet rooms; patterned linoleum in the mess.
    for left,right in [(-3.99,-1.54),(2.39,4.14)]:
        b.box('Removable deck mat',((left+right)/2,.002,0),(right-left,.008,3.79),'threshold')
        for i in range(int((right-left)/.062)):
            b.box('Deck rib',(left+i*.062,.007,0),(.011,.006,3.79),'trim')
    diamonds=[]
    for i in range(29):
        for j in range(27):
            x=-1.48+i*.133
            z=-1.85+j*.14
            if z < -.8 or (.02 < z and x < .39):
                continue
            diamonds.extend([(x-.021,.002,z),(x,.002,z+.027),(x+.021,.002,z),(x,.002,z-.027)])
    b.mesh('Linoleum lozenges',diamonds,[tuple(range(i,i+4)) for i in range(0,len(diamonds),4)],'pattern')

    def side_liner(sign):
        z=sign*SIDE
        def face(name,pts,material):
            b.mesh(name,[(x,y,z) for x,y in pts],[tuple(range(len(pts)))],material)
        def sheet(a,c,bottom,top,mat='liner'):
            if c>a:
                face('Panel',[(a,bottom),(c,bottom),(c,top),(a,top)],mat)
        def port(a,c,x):
            # Connect the circular gasket to the edges of its rectangular pressed panel.
            # Include the four rectangle corners in the polar sweep to avoid pinholes.
            cy,r,lo,hi=1.47,.245,.91,H
            angles=sorted(set([2*pi*i/48 for i in range(48)]+
                              [atan2(yy-cy,xx-x)%(2*pi) for xx in (a,c) for yy in (lo,hi)]))
            inner=[]; outer=[]
            for ang in angles:
                dx,dy=cos(ang),sin(ang)
                tx=(c-x if dx>0 else a-x)/dx if abs(dx)>1e-9 else 1e8
                ty=(hi-cy if dy>0 else lo-cy)/dy if abs(dy)>1e-9 else 1e8
                outer.append((x+min(tx,ty)*dx,cy+min(tx,ty)*dy,z))
                inner.append((x+r*dx,cy+r*dy,z))
            n=len(inner)
            b.mesh('Apertured panel',inner+outer,[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],'liner')
            for radius,material,depth in [(.257,'steel',.016),(.242,'green seal',.024)]:
                ring=[(x+radius*cos(t*2*pi/40),cy+radius*sin(t*2*pi/40),z-sign*depth) for t in range(40)]
                for start,end in zip(ring,ring[1:]+ring[:1]):
                    b.rod('Glazing bead',start,end,.010,material,6)
        # The raked quarter-light, as measured on the selected outside mesh.
        face('Quarter panel under sill',[(-4.0,0),(-2.451,0),(-2.451,1.12),(-3.90,1.12),(-4.0,.79)],'liner')
        face('Quarter light forward return',[(-3.90,1.12),(-3.78,1.12),(-3.50,1.88),(-3.47,2.09)],'liner')
        face('Quarter light top return',[(-3.50,1.88),(-3.32,1.88),(-3.32,H),(-3.47,H)],'liner')
        sheet(-3.32,-2.451,1.12,H)
        q=[(-3.78,1.12),(-3.32,1.12),(-3.32,1.88),(-3.50,1.88)]
        for a,c in zip(q,q[1:]+q[:1]):
            b.rod('Quarter light rubber',(*a,z),(*c,z),.014,'rubber',8)
        for i,(a,c) in enumerate([(-2.451,-1.519),(-1.519,.756),(.756,2.47),(2.47,4.15)]):
            x=PORTS[i]
            port(a,c,x)
            sheet(a,c,0,.91,'liner' if i==0 or i==3 else 'wainscot')
            b.box('Waist trim',((a+c)/2,.91,z-sign*.012),(c-a,.021,.022),'trim')
            if i==0 or (i==3 and sign>0):
                for edge in (x-.452,x+.452):
                    b.box('Door gasket',(edge,.95,z-sign*.017),(.013,1.83,.014),'green seal')
                for y in (.042,1.856):
                    b.box('Door gasket',(x,y,z-sign*.017),(.914,.014,.014),'green seal')
                b.box('Door kick strip',(x,.21,z-sign*.019),(.72,.24,.018),'trim',.012)
                b.rod('Door handle',(x+.29,1.05,z-sign*.052),(x+.39,1.05,z-sign*.052),.012,'steel')
            for edge in [c-.014]:
                b.box('Liner flange',(edge,H/2,z-sign*.009),(.028,H,.016),'paint')
                for y in (.19,.88,1.63,1.97):
                    b.rod('Slotted fastener',(edge,y,z-sign*.018),(edge,y,z-sign*.023),.006,'steel',8)
    for name,sign in [('port',1),('starboard',-1)]:
        b.category('side-'+name)
        side_liner(sign)

    b.category('stern')
    b.box('Rear lining',(4.15,H/2,0),(.035,H,3.84),'liner')
    b.category('nose')
    def front(y,z):
        return (max(-4.01,.40008*(2.04+y)-5.1873+.050),y,z)
    def apron(y0,y1,z0,z1,mat):
        b.mesh('Pressed front panel',[front(y0,z0),front(y0,z1),front(y1,z1),front(y1,z0)],[(0,1,2,3)],mat)
    for y0,y1 in [(0,.79),(.79,1.04),(1.932,H)]:
        apron(y0,y1,-SIDE,SIDE,'liner')
    previous=-SIDE
    for z in [-1.50,-.50,.50,1.50]:
        lo,hi=z-.407,z+.407
        apron(1.04,1.932,previous,lo,'liner')
        previous=hi
        corners=[front(1.04,lo),front(1.04,hi),front(1.932,hi),front(1.932,lo)]
        for a,c in zip(corners,corners[1:]+corners[:1]):
            b.rod('Windshield seal',a,c,.016,'rubber',8)
    apron(1.04,1.932,previous,SIDE,'liner')

    b.category('roof')
    # Leave a real opening at the navigator's observation dome.
    cx,cz=-1.94,-1.19
    for a,c,n,f in [(-3.47,cx-.25,-SIDE,SIDE),(cx+.25,4.15,-SIDE,SIDE),
                     (cx-.25,cx+.25,-SIDE,cz-.25),(cx-.25,cx+.25,cz+.25,SIDE)]:
        b.box('Ceiling panel',((a+c)/2,H+.012,(n+f)/2),(c-a,.024,f-n),'cream')
    dome=[]
    for i in range(48):
        dx,dz=cos(i*pi/24),sin(i*pi/24)
        edge=.25/max(abs(dx),abs(dz))
        dome.extend([(cx+edge*dx,H,cz+edge*dz),(cx+.208*dx,H,cz+.208*dz),
                     (cx+.204*dx,H-.035,cz+.204*dz)])
    for j,mat in [(0,'cream'),(1,'steel')]:
        b.mesh('Astrocompass collar',dome,[(3*i+j,3*((i+1)%48)+j,3*((i+1)%48)+j+1,3*i+j+1)
                                           for i in range(48)],mat)
    for i in range(8):
        x,z=cx+.230*cos(i*pi/4),cz+.230*sin(i*pi/4)
        b.rod('Observation dome bolt',(x,H-.009,z),(x,H,z),.008,'steel',8)
    for x in [-3.30,-2.55,-1.52,-.68,.30,1.33,2.38,3.22,4.05]:
        b.box('Roof channel',(x,H-.018,0),(.041,.039,3.84),'trim',.002)
    for x,z in [(-2.74,-.34),(-.67,-1.30),(.32,.37),(1.16,-1.16),(1.47,.72),(3.00,-.02),(3.65,1.16)]:
        b.rod('Lamp bezel',(x,2.025,z),(x,2.06,z),.102,'steel',24)
        b.ellipsoid('Opal lamp lens',(x,2.027,z),(.163,.049,.163),'enamel')

    b.category('partitions')
    def panel(a,c,bottom,top,removable_upper=False):
        dx,dz=c[0]-a[0],c[1]-a[1]
        span=hypot(dx,dz)
        from math import atan2
        rotation=(0,-atan2(dz,dx),0)
        def strip(lo,hi,thickness,mat):
            if hi>lo:
                b.box('Bulkhead',(a[0]+dx/2,(lo+hi)/2,a[1]+dz/2),(span,hi-lo,thickness),mat,0,rotation)
        strip(bottom,min(top,.89),.045,'wainscot')
        if removable_upper:
            b.category('galley-infill')
        strip(max(bottom,.89),top,.045,'cream')
        if removable_upper:
            b.category('partitions')
        if bottom<.90<top:
            strip(.887,.91,.050,'trim')
        for x,z in (a,c):
            b.box('Pressed jamb',(x,(top+bottom)/2,z),(.055,top-bottom,.055),'trim',.004)
    def door(a,c):
        panel(a,c,1.86,H)
        dx,dz=c[0]-a[0],c[1]-a[1]
        b.box('Threshold',((a[0]+c[0])/2,.028,(a[1]+c[1])/2),
              (hypot(dx,dz),.056,.074),'steel',.007,(0,-atan2(dz,dx),0))
    # Cab step (14) is immediately outside the radio room, at the navigator's back.
    if forward:
        panel((-1.52,0),(-1.52,SIDE),0,H)
        b.box('Filed jamb cap',(-1.52,1.04,-.030),(.059,2.08,.006),'steel',.002)
        for z in (-1.84,-1.63,-.22,-.08):
            b.box('Flush threshold witness',(-1.52,.006,z),(.045,.002,.085),'trim')
            b.rod('Cut rivet',(-1.52,.007,z),(-1.52,.009,z),.006,'steel',8)
        for z in (-1.86,-.06):
            b.box('Cut top channel end',(-1.52,2.063,z),(.045,.032,.12),'trim',.002)
        b.box('Liner cut edge',(-1.52,1.043,-1.912),(.039,2.071,.016),'trim',.002)
    else:
        for z0,z1 in [(-SIDE,-.95),(-.17,SIDE)]:
            panel((-1.52,z0),(-1.52,z1),0,H)
        door((-1.52,-.95),(-1.52,-.17))
        b.box('Cab step',(-1.385,.036,-.56),(.21,.072,.71),'threshold',.009)
    # Original radio booth, canted galley, and separate rear compartments.
    if radio_fit:
        # Keep only the length of track outside the parked chair's footprint.
        strips=[(-1.485,.245)]
        fixings=(-1.40,-.92,-.45,.19)
        if forward:
            strips=[(-.86,.245)]
            fixings=(-.70,.19)
        elif compact:
            strips=[(-1.485,-1.02),(-.34,.245)]
            fixings=(-1.40,.19)
        for a,c in strips:
            b.box('Recessed runner',((a+c)/2,.006,-.81),(c-a,.012,.044),'threshold',.003)
        for x in fixings:
            b.rod('Runner fixing',(x,.011,-.81),(x,.015,-.81),.009,'steel',8)
        hangers=[(.26,.075)] if forward else [(-1.455,.10),(.26,.075)]
        for x,length in hangers:
            b.box('Retained track hanger',(x,2.077,-.81),(.050,.032,.056),'trim',.002)
            b.box('Sawed overhead runner',(x,2.039,-.81),(length,.061,.048),'trim',.003)
            b.box('Bare sawn end',(x+length/2,2.039,-.81),(.003,.057,.043),'steel')
        if not forward:
            b.box('Exposed liner flange',(-1.485,1.018,-.812),(.023,2.034,.058),'trim')
            for y in (.24,.88,1.64,1.94):
                b.rod('Empty bolt seat',(-1.471,y,-.812),(-1.468,y,-.812),.009,'rubber',8)
        if shift_galley:
            # Only the exposed end of the original floor seam shows past the pedestal.
            b.box('Bulkhead floor witness',(.30,.002,-.869),(.046,.004,.092),'threshold')
            b.box('Old bulkhead paint edge',(.30,1.40,-1.919),(.033,1.20,.003),'wainscot')
            for y in (.88,1.53,1.96):
                b.rod('Removed wall fixing',(.30,y,-1.916),(.30,y,-1.919),.007,'rubber',8)
            panel((1.20,-SIDE),(1.20,-1.41),0,1.02)
            panel((1.85,-.40),(2.38,-.40),0,H)
    else:
        panel((-1.52,-.81),(-.52,-.81),0,H)
        door((-.52,-.81),(.28,-.81))
    if not shift_galley:
        panel((.30,-SIDE),(.30,-.81),0,H)
        door((.30,-.81),(.89,-.48))
        panel((.89,-.48),(2.38,-.48),0,H,removable_upper=forward)
    for a,c in [(-SIDE,-.68),(.12,SIDE)]:
        panel((2.38,a),(2.38,c),0,H)
    door((2.38,-.68),(2.38,.12))
    for z,aperture in [(-.82,(2.86,3.58)),(.71,(2.77,3.53))]:
        left,right=aperture
        panel((2.38,z),(left,z),0,H)
        door((left,z),(right,z))
        panel((right,z),(4.15,z),0,H)
    def leaf(x,z,dx,dz):
        # Stamp the two skins around a through vision light. Hinges and the mortise
        # latch are attached in the leaf frame so the reveal is visible from either room.
        span=hypot(dx,dz); tx,tz=dx/span,dz/span
        def local(s,h,offset=0):
            return (x+s*tx-offset*tz,h,z+s*tz+offset*tx)
        def stamp(lo,hi,y0,y1,mat):
            points=[local(s,h,d) for d in (-.019,.019) for s,h in [(lo,y0),(hi,y0),(hi,y1),(lo,y1)]]
            b.mesh('Door presswork',points,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],mat)
        stamp(.014,span-.014,.066,1.20,'cream')
        stamp(.014,span-.014,1.67,1.82,'cream')
        # Oval vision port through both skins, with a rolled bead on each face.
        half_w,half_h=span/2-.014,.235
        angles=sorted(set([2*pi*i/32 for i in range(32)]+[atan2(v/.136,u/.167)%(2*pi)
                          for u in (-half_w,half_w) for v in (-half_h,half_h)]))
        for d in (-.021,.021):
            band=[]
            for angle in angles:
                u,v=.167*cos(angle),.136*sin(angle)
                depth=min(half_w/max(abs(u),1e-8),half_h/max(abs(v),1e-8))
                band.extend([local(span/2+u,1.435+v,d),local(span/2+u*depth,1.435+v*depth,d)])
            count=len(angles)
            b.mesh('Vision light surround',band,[(2*i,2*i+1,2*((i+1)%count)+1,2*((i+1)%count))
                                                  for i in range(count)],'cream')
            for i in range(count):
                b.rod('Vision light gasket',band[2*i],band[2*((i+1)%count)],.010,'green seal',6)
            for h in (.15,1.75):
                b.rod('Stamped flange',local(.08,h,d),local(span-.08,h,d),.008,'trim',8)
            b.rod('Latch spindle',local(span-.095,.97,d),local(span-.095,.97,d*3),.017,'steel')
            b.rod('Latch handle',local(span-.095,.97,d*3),local(span-.196,.97,d*3),.012,'brass')
        for h in (.32,1.52):
            b.rod('Hinge pin',local(.013,h,.03),local(.013,h+.084,.03),.013,'steel')
    if not forward:
        leaf(-1.49,-.165,.72,0)
    if forward:
        b.category('wash-door')
    leaf(3.59,-.80,0,.70)
    if forward:
        b.category('wet-door')
    leaf(2.78,.74,0,.70)
    if forward:
        b.category('partitions')
    # The retracted radio leaf rides beside its bulkhead, on the passage face.
    if not radio_fit:
        leaf(-1.40,-.753,.76,0)
        b.rod('Radio door rail',(-1.43,1.854,-.756),(.26,1.854,-.756),.013,'steel')
    # Period diagram items 8 and 9: a hinged seat and a drop-leaf work surface
    # on the living side of the canted galley. Both are clipped up for travel.
    for x,w,h,mat in [(1.08,.32,.31,'blue'),(1.75,.66,.44,'wood')]:
        if shift_galley:
            continue
        if forward:
            b.category('galley-folded')
        b.box('Folded fitting',(x,.72,-.426),(w,h,.052),mat,.012)
        b.rod('Hinge pin',(x-w*.44,.72-h/2,-.402),(x+w*.44,.72-h/2,-.402),.012,'steel')
        b.box('Spring turn button',(x,.72+h/2,-.390),(.029,.062,.016),'brass',.003)

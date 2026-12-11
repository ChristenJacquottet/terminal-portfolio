"""Compact workstation in the original starboard radio booth. Dimensions in metres."""
from pathlib import Path
import runpy


def build(b):
    b.category('compact-bench')
    # The clipped aisle corners and stepped aft corner leave space for the rack.
    outline=[(-1.45,-1.898),(.03,-1.898),(.03,-1.54),(-.155,-1.54),
             (-.185,-1.51),(-.185,-1.225),(-.212,-1.198),(-1.42,-1.198),(-1.45,-1.228)]
    n=len(outline)
    verts=[(x,h,z) for h in (.723,.755) for x,z in outline]
    faces=[tuple(range(n)),tuple(reversed(range(n,2*n)))]
    faces.extend((i,n+i,n+(i+1)%n,(i+1)%n) for i in range(n))
    b.mesh('Notched birch worktop',verts,faces,'wood')
    for i in range(1,n):
        j=(i+1)%n
        x,z=outline[i]
        u,v=outline[j]
        b.rod('Bound ply edge',(x,.748,z),(u,.748,v),.004,'brass',8)
    b.box('Back ledger',(-.71,.697,-1.882),(1.44,.052,.05),'trim',.003)
    for x in (-1.414,-.24):
        b.box('Angle cleat',(x,.699,-1.565),(.034,.044,.64),'trim',.003)
        b.box('Backing plate',(x,.516,-1.891),(.079,.405,.031),'paint',.004)
        b.box('Liner packing',(x,.516,-1.913),(.076,.40,.020),'wood',.002)
        b.rod('Diagonal knee',(x,.343,-1.87),(x,.696,-1.265),.014,'trim',10)
        for h in (.355,.671):
            b.rod('Mounting head',(x,h,-1.875),(x,h,-1.867),.010,'steel',6)
    # Open pigeonholes on the forward side, with clear knees under the keyboard.
    for x in (-1.433,-1.025):
        b.box('Tray cheek',(x,.488,-1.54),(.018,.47,.62),'paint',.003)
    for h in (.282,.447,.597):
        b.box('Tool tray',(-1.229,h-.009,-1.54),(.399,.018,.605),'wood',.003)
        b.box('Rebated tray rail',(-1.229,h+.008,-1.243),(.398,.017,.008),'trim',.002)
    b.category('radio-shelf')
    # Reuse the expedition shelf and its stays. Move it forward 45 mm and up 90 mm.
    runpy.run_path(str(Path(__file__).with_name('period-living.py')))['radio_shelf'](b,-.045,.09)
    for x in (-1.366,-.485):
        b.box('Shelf fixing pad',(x,1.365,-1.91),(.046,.205,.027),'paint',.002)

"""Pack the ImageGen decal sheet and stamp a metric three-channel deck wear mask.
Run with the original transparent 3x3 sheet or the archived art/winter-mark-source.webp.
"""
from pathlib import Path

import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

out=Path(__file__).resolve().parents[1]/'public/textures'
src=Image.open(sys.argv[1]).convert('RGBA')
# Trim cell padding from the wall marks, tape labels and worn freight stencils,
# leaving a two-pixel gutter around each patch for filtered close views.
atlas=Image.new('RGBA',(576,384))
for i,crop in enumerate([(42,195,155,374),(184,235,374,327),(392,196,535,370),
                         (0,420,190,511),(195,421,357,510),(357,422,558,513)]):
    patch=src.crop(tuple(round(v*src.width/560) for v in crop))
    patch=patch.resize((188,124),Image.Resampling.LANCZOS)
    atlas.paste(patch,((i%3)*192+2,(i//3)*128+2))
freight=Image.open(out.parents[1]/'art/freight-stencil-source.webp').convert('RGBA')
for i,(u,v) in enumerate(((0,.365),(.369,.71),(.716,1))):
    patch=freight.crop((round(u*freight.width),0,round(v*freight.width),freight.height))
    patch=patch.crop(patch.getchannel('A').getbbox()).resize((188,124),Image.Resampling.LANCZOS)
    atlas.paste(patch,(i*192+2,258))
for directory,size in ((out,(384,256)),(out/'half',(216,144))):
    atlas.resize(size,Image.Resampling.LANCZOS).save(directory/'winter-marks.webp',quality=79,alpha_quality=87,method=6)

# Red is dried salt/silt, green is oily residue, blue is polished rubber.
# Deck coordinates span x=-4..4.15, z=-1.92..1.92; the pixel rows advance to port.
W,H=1536,724
ppm=W/8.15
def point(x,z):
    return (round((x+4)*ppm),round((z+1.92)*ppm))
layers=[Image.new('L',(W,H)) for _ in range(3)]
def stamp(channel,cell,x,z,w,h,angle,strength,mirror=False):
    step=src.width/3
    box=(int(cell*step),0,int((cell+1)*step),int(step))
    tile=src.crop(box)
    alpha=tile.getchannel('A')
    # Preserve the disappearing edges and grit within each individual tread.
    alpha=ImageChops.multiply(alpha,ImageOps.grayscale(tile).point(lambda a:105+a*.58))
    alpha=alpha.crop(alpha.getbbox())
    alpha=alpha.resize((round(w*ppm),round(h*ppm)),Image.Resampling.LANCZOS)
    if mirror: alpha=ImageOps.mirror(alpha)
    alpha=alpha.rotate(angle,Image.Resampling.BICUBIC,expand=True).point(lambda a:round(a*strength))
    cx,cz=point(x,z)
    patch=Image.new('L',(W,H))
    patch.paste(alpha,(cx-alpha.width//2,cz-alpha.height//2))
    layers[channel]=ImageChops.lighter(layers[channel],patch)

# One arrival from the port hatch: full tread at the threshold, broken traces
# as the wearer pivots for the boot bench, melt residue through the utility.
for i,(x,z,a,k) in enumerate([(3.30,1.68,-21,.92),(3.49,1.46,-47,.81),(3.63,1.30,-71,.59),
                               (3.42,1.07,122,.45),(3.26,.84,153,.36),(3.17,.49,135,.22)]):
    stamp(0,0,x,z,.16,.296,a,k,i%2==1)
for x,z,w,h,ang,s in [(3.53,1.62,.66,.30,-17,.84),(3.32,.99,.53,.22,76,.62),
                        (3.20,.19,.41,.17,82,.40),(3.27,-1.36,.39,.26,21,.66),
                        (3.06,-1.03,.26,.14,43,.42),(3.71,-1.635,.39,.15,-9,.65)]:
    stamp(0,1,x,z,w,h,ang,s)
for x,z,w,h,ang,s in [(-.40,.49,.29,.14,-16,.93),(-.49,.80,.17,.08,36,.70),
                        (-.33,.28,.10,.06,63,.77),(1.02,-1.18,.23,.12,-5,.83),
                        (1.27,-1.20,.10,.055,19,.86),(1.51,-1.16,.19,.07,7,.54)]:
    stamp(1,2,x,z,w,h,ang,s)

rub=ImageDraw.Draw(layers[2])
for x,z,w,h,g in [(3.34,1.24,.56,.85,190),(3.16,.45,.38,.96,138),
                    (-.47,.56,.39,.79,183),(1.22,-.99,.78,.39,142),(1.84,-.18,.68,.39,93)]:
    cx,cz=point(x,z);rw,rh=w*ppm/2,h*ppm/2
    rub.ellipse((cx-rw,cz-rh,cx+rw,cz+rh),fill=g)
layers[2]=layers[2].filter(ImageFilter.GaussianBlur(ppm*.077))
mask=Image.merge('RGB',layers)
for directory,size in ((out,(1536,724)),(out/'half',(768,362))):
    mask.resize(size,Image.Resampling.LANCZOS).save(directory/'winter-deck.webp',quality=92,method=6)

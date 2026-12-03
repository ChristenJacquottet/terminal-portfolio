"""Bake the 2032 operator's wall notes. Requires Pillow. Only raster art ships."""
from pathlib import Path
from random import Random
from urllib.request import urlretrieve

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / 'art/sources/kalam'
CACHE.mkdir(parents=True, exist_ok=True)
FONT_URL = 'https://raw.githubusercontent.com/google/fonts/32a897a0689a38fc9377868423efe7a8ab355447/ofl/kalam/'
for file in ('Kalam-Regular.ttf', 'Kalam-Bold.ttf', 'OFL.txt'):
    if not (CACHE / file).exists():
        urlretrieve(FONT_URL + file, CACHE / file)

# The grain is sampled from the project's CC0 ambientCG cardboard scan.
grain = Image.open(ROOT / 'public/textures/realism/paper-color.webp').convert('L')
art = ROOT / 'art/field-notes'
art.mkdir(exist_ok=True)
textures = ROOT / 'public/textures/notes'
textures.mkdir(exist_ok=True)


def lettering(sheet, words, x, y, size, bold=False, angle=0, color='#242523'):
    font = ImageFont.truetype(str(CACHE / ('Kalam-Bold.ttf' if bold else 'Kalam-Regular.ttf')), size)
    line = Image.new('RGBA', (int(font.getlength(words)) + 16, size * 2))
    ImageDraw.Draw(line).text((5, 2), words, font=font, fill=color, anchor='lt')
    line = line.rotate(angle, Image.Resampling.BICUBIC, expand=True)
    sheet.alpha_composite(line, (x, y))


def adhesive(page, x, y, angle, rng):
    strip = Image.new('RGBA', (145, 48))
    d = ImageDraw.Draw(strip)
    left = [(rng.randint(1, 10), i) for i in range(3, 45, 4)]
    right = [(rng.randint(134, 142), i) for i in range(43, 2, -4)]
    d.polygon(left + right, fill=(192, 166, 112, 231))
    for i in range(160):
        a, b = rng.randrange(10, 132), rng.randrange(5, 42)
        d.line((a,b,a+rng.randrange(1,8),b), fill=rng.choice([(187,158,104,235),(201,179,130,232)]))
    d.line((93,4,88,20,90,41), fill=(165,145,101,224), width=2)
    d.line((95,4,90,20,92,41), fill=(215,190,145,240))
    page.alpha_composite(strip.rotate(angle, Image.Resampling.BICUBIC, expand=True), (x,y))


def note(key, h, base, lines, ruled=False):
    rng = Random(key)
    w = 768
    sheet = Image.new('RGBA', (w,h))
    stock = ImageOps.colorize(ImageOps.autocontrast(grain.resize((w,h))),
                              tuple(c-23 for c in base), tuple(min(255,c+14) for c in base)).convert('RGBA')
    mask = Image.new('L', sheet.size)
    edge = [(x,22+rng.randrange(-2,3)) for x in range(28,742,5)]
    edge += [(741+rng.randrange(-2,3),y) for y in range(22,h-20,5)]
    edge += [(x,h-20+rng.randrange(-3,4)) for x in range(741,26,-5)]
    edge += [(27+rng.randrange(-2,3),y) for y in range(h-19,21,-5)]
    ImageDraw.Draw(mask).polygon(edge,fill=255)
    sheet.paste(stock,mask=mask)
    d = ImageDraw.Draw(sheet)
    if ruled:
        for y in range(93,h-25,56):
            d.line((32,y,738,y+1),fill=(163,172,164),width=1)
        d.line((76,24,76,h-22),fill=(193,148,134),width=2)
    # A flattened fold and diagonal dog ear catch light even at the desk view.
    fold = 443
    d.line((fold,24,fold-2,h-22), fill=tuple(c-17 for c in base),width=2)
    d.line((fold+2,25,fold,h-22), fill=tuple(min(255,c+9) for c in base))
    d.polygon([(707,h-21),(739,h-49),(737,h-21)],fill=tuple(c-17 for c in base))
    for words,x,y,size,bold,angle in lines:
        lettering(sheet,words,x,y,size,bold,angle)
    adhesive(sheet,58,1,-8,rng)
    adhesive(sheet,551,0,9,rng)
    target = textures if key in ('dusk-radio','bench-slip') else art
    sheet.save(target / (key+'.webp'),quality=87,method=6)


note('airlock-checklist',512,(226,217,187),[
    ('When I get back',86,64,68,True,1),
    ('Wipe ice off the lower seal.',84,172,49,False,-1),
    ('Dry gloves in the blue bin.',84,258,49,False,1),
    ('Put the lamp on charge.',90,357,53,True,-2),
],True)
note('repair-galley-note',480,(220,198,160),[
    ('Pintos from Irving',65,72,59,True,-1),
    ('Soak a mugful tonight.',79,190,51,False,1),
    ('Save half for tomorrow.',66,285,53,False,-1),
])
note('repair-log',464,(221,218,196),[
    ('Denton, just after dark',93,61,50,True,1),
    ('7.18 MHz',90,151,66,True,-2),
    ('Heard the carrier. No voice.',89,266,45,False,1),
    ('Try again after supper.',100,345,46,False,-1),
],True)
note('dusk-radio',443,(222,210,176),[
    ('At dusk',92,58,61,True,1),
    ('142–168 MHz · all carrier',84,145,48,False,-1),
    ('Try 7.18 again tonight.',80,249,54,True,1),
],True)

strip = Image.new('RGBA',(848,102))
d = ImageDraw.Draw(strip)
d.polygon([(6,8),(839,4),(834,38),(843,67),(834,93),(7,97),(13,69),(4,42)],
          fill=(215,195,145))
lettering(strip,'DO NOT CHARGE below 2°C',31,21,56,True,.4)
strip.save(art/'core-charge-note.webp',quality=89,method=6)


note('bench-slip',496,(226,221,198),[
    ('Next Irving run',87,67,61,True,1),
    ('Bring the old belt.',91,193,57,False,-1),
    ('Match it at the yard.',80,309,52,False,1),
],True)

tags = Image.new('RGBA',(768,384))
for i,words in enumerate(('Chard - cut outer leaves','Cress - save seed','Lights out at ten','Top up to the line')):
    y = i*96
    ImageDraw.Draw(tags).polygon([(8,y+8),(755,y+5),(749,y+26),(759,y+48),
                                  (751,y+89),(10,y+92),(16,y+61),(5,y+37)],
                                 fill=(217-i*3,201-i*2,158))
    lettering(tags,words,28,y+17,50,True,[1,-1,.4,-.8][i])
tags.save(textures/'grow-tape.webp',quality=86,method=6)

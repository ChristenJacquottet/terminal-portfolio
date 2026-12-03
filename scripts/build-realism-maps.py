"""Fetch CC0 source tiles and pack cabin material maps. Dependencies: Pillow and numpy."""
import io
import json
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from PIL import Image, ImageOps

root = Path(__file__).resolve().parents[1]
cache = root/'art/sources/realism'
out = root/'public/textures/realism'
cache.mkdir(parents=True,exist_ok=True)

def fetch(url, path):
    if not path.exists():
        req = urllib.request.Request(url,headers={'User-Agent':'Terminal Portfolio art authoring / CC0 material study'})
        with urllib.request.urlopen(req,timeout=60) as reply:
            path.write_bytes(reply.read())
    return path

def save(im, name, gray=False):
    destination = cache if name.startswith('twill-') else out
    for size,folder in ((1024,destination),(256,destination/'half')):
        folder.mkdir(parents=True,exist_ok=True)
        if name.endswith(('-response','-normal')): size //= 2
        target=im.resize((size,size),Image.Resampling.LANCZOS)
        quality = (64 if name.endswith('color') else 69) if name.startswith('hide-') else 83 if gray else 81
        target.save(folder/(name+'.webp'),quality=quality,method=6)

def maps(entry):
    name,asset=entry
    if name=='twill':
        meta=json.loads(fetch('https://api.polyhaven.com/files/'+asset,cache/(asset+'.json')).read_bytes())
        images=[]
        for kind in ['Diffuse','nor_gl','Rough']:
            url=meta[kind]['1k']['jpg']['url']
            images.append(Image.open(fetch(url,cache/(asset+'-'+kind+'.jpg'))).convert('RGB'))
    else:
        stem=asset+'_1K-JPG'
        path=fetch('https://ambientcg.com/get?file='+stem+'.zip',cache/(stem+'.zip'))
        with ZipFile(path) as z:
            images=[Image.open(io.BytesIO(z.read(stem+'_'+k+'.jpg'))).convert('RGB') for k in ['Color','NormalGL','Roughness']]
    color,normal,rough=images
    if name in ['hide','paper']:
        # Vertex colors carry the cab blue, mess brown and carton printing.
        # Keep the leather grain and paper fibers in neutral luminance.
        l=np.array(ImageOps.grayscale(color)).astype(float)
        # A dyed PVC face has shallower colour grain than exposed natural hide.
        # Retain the measured variation in roughness and the full relief in the normal.
        exponent=.35 if name=='hide' else .84
        color=Image.fromarray(np.clip(211*(l/max(1,np.median(l)))**exponent,0,255).astype('uint8'),'L').convert('RGB')
    save(color,name+'-color');save(normal,name+'-normal')
    save(rough.getchannel('R'),name+'-response',True)

if __name__=='__main__':
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(maps,[('hide','Leather032'),('paper','Cardboard002'),('twill','denim_fabric_06')]))
    if len(sys.argv)>1:
        source=Image.open(sys.argv[1]).convert('RGBA')
        source.thumbnail((1024,1024),Image.Resampling.LANCZOS)
        source.save(root/'art/galley-wear-source.webp',quality=93,method=6)
    src=Image.open(root/'art/galley-wear-source.webp')
    for width,folder in [(512,out),(256,out/'half')]:
        folder.mkdir(parents=True,exist_ok=True)
        src.resize((width,round(width*src.height/src.width)),Image.Resampling.LANCZOS).save(folder/'field-details.webp',quality=85,method=6)

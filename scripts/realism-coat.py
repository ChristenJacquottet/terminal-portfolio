"""Refinish the existing empty field jacket on its vestibule hook using licensed denim."""
from pathlib import Path
from tempfile import TemporaryDirectory
from subprocess import run
from math import cos, sin, tau
import runpy

import bpy
from mathutils import Vector, geometry
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
TEXTURES = ROOT/'art/sources/realism'
CENTER = 3.837

def artwork():
    """Print a two-panel garment atlas in millimetres before bending the empty sleeves."""
    elements = []
    def shape(d, fill='none', stroke='none', width=1, extra=''):
        elements.append(f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width}" {extra}/>')
    def seam(d):
        shape(d,stroke='#252b29',width=3.8,extra='opacity=".63"')
        shape(d,stroke='#a89674',width=1.6,extra='stroke-dasharray="3 2.7"')
    def panel(d):
        shape(d,fill='#36403b',stroke='#42473e',width=3,extra='fill-opacity=".34"')
    output=[]
    for front in (True,False):
        elements=[]
        # Coordinates are millimetres from garment centre and down from the collar.
        if front:
            for side in (-1,1):
                elements.append(f'<g transform="scale({side} 1)">')
                p='M 35 215 L 137 208 L 134 304 Q 100 321 44 304 Z'
                panel(p)
                seam('M 39 220 L 134 214 L 130 301 Q 96 314 48 301 Z')
                panel('M 33 210 L 140 204 L 141 227 L 92 246 L 36 232 Z')
                seam('M 36 214 L 136 209 M 38 229 L 92 241 L 137 224')
                panel('M 66 467 L 140 410 L 146 423 L 75 482 Z')
                seam('M 68 470 L 140 415 M 76 478 L 145 423')
                seam('M 9 195 Q 82 177 163 195')
                elements.append('</g>')
            panel('M -14 102 Q -8 224 -13 318 L -12 651 L 14 651 L 12 320 Q 16 214 12 102 Z')
            seam('M -10 109 Q -4 217 -9 319 L -8 650 M 9 109 Q 12 223 8 320 L 10 650')
        else:
            seam('M -205 184 Q -14 222 1 216 Q 63 211 205 184')
            seam('M -9 218 Q -11 401 -14 637')
        for sign in (-1,1):
            elements.append(f'<g transform="scale({sign} 1)">')
            seam('M 150 96 Q 204 155 206 236 Q 210 289 245 328')
            seam('M 233 284 Q 410 331 603 538')
            seam('M 589 460 L 649 508 M 592 455 L 653 504')
            elements.append('</g>')
        seam('M -220 638 Q -100 647 -15 642 Q 105 636 209 644')
        seam('M -220 645 Q -100 654 -15 649 Q 105 643 209 651')
        # Each half holds a complete face from the unbent garment.
        row=0 if front else 512
        output.append(f'<g transform="translate(512 {row}) scale({1024/1400} {512/700})">'+''.join(elements)+'</g>')
    return '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">'+''.join(output)+'</svg>'

PACK = """
import fs from 'node:fs/promises';
import sharp from 'sharp';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS,EXTTextureWebP} from '@gltf-transform/extensions';
import {meshopt,weld,dedup,prune} from '@gltf-transform/functions';
import {MeshoptEncoder} from 'meshoptimizer';
const [folder,texdir,dest]=process.argv.slice(1);
const size=1024;
const weave=await sharp(texdir+'/twill-color.webp').resize(256,256).removeAlpha().raw().toBuffer();
const rgb=Buffer.alloc(size*size*3);
for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const dx=(x-512)*1400/1024,h=(y%512)*700/512;
  const t=((y%256)*256+(x%256))*3;
  const grain=(weave[t]*.22+weave[t+1]*.7+weave[t+2]*.08-34)*1.5;
  const patina=Math.sin(dx*.043+h*.026)*Math.cos(dx*.011-h*.039)*2.6;
  const fray=Math.exp(-Math.pow((h-655)/13,2));
  const cuff=Math.exp(-Math.pow((Math.abs(dx)-630+(h-515)*.72)/17,2));
  const worn=Math.max(fray,cuff)*(.45+.55*Math.sin(dx*.18+h*.14)**2);
  const fade=grain+patina+worn*22;
  const dirt=Math.max(0,Math.sin(dx*.028+h*.013)*Math.cos(dx*.017-h*.035))*(h/700)**2*11;
  for(let c=0;c<3;c++) rgb[(y*1024+x)*3+c]=Math.max(0,Math.min(255,[94,98,86][c]+fade-dirt));
}
const atlas=async path=>sharp(rgb,{raw:{width:1024,height:1024,channels:3}}).composite([{input:folder+'/'+path}]).png().toBuffer();
await MeshoptEncoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
for(const half of [false,true]){
  const doc=await io.read(folder+'/unpacked.glb');
  const coat=doc.getRoot().listMaterials().find(m=>m.getName()==='Faded field twill');
  doc.createExtension(EXTTextureWebP).setRequired(true);

  async function texture(name,input,width,quality){
    return doc.createTexture(name).setImage(await sharp(input).resize(width,width).webp({quality}).toBuffer()).setMimeType('image/webp');
  }
  coat.setBaseColorTexture(await texture('Tailored and abraded denim',await atlas(half?'mobile.svg':'panel.svg'),half?256:1024,half?94:80));
  coat.setNormalTexture(await texture('Denim weave',texdir+'/twill-normal.webp',half?128:256,78)).setNormalScale(.41);
  coat.setMetallicRoughnessTexture(await texture('Cloth roughness',texdir+'/twill-response.webp',half?64:128,70));
  for (const info of [coat.getNormalTextureInfo(),coat.getMetallicRoughnessTextureInfo()]){
    info.setTexCoord(1);
  }
  await doc.transform(weld(),dedup(),prune(),meshopt({encoder:MeshoptEncoder,level:'high'}));
  const out=dest+(half?'/half':'');
  await fs.mkdir(out,{recursive:true});
  await io.write(out+'/jacket.glb',doc);
}
"""

def build(work):
    # Capture the fitted geometry before applying the project's existing sleeve pose.
    prepare=runpy.run_path(str(ROOT/'scripts/build-field-salvage.py'))['prepare']
    profile=prepare.__globals__['profiles']['jacket'][1]
    flat=[]
    def capture(key, parts):
        flat.extend(v.co.copy() for v in parts[0].data.vertices)
        profile['hang_jacket'](parts[0])
    profile['post_fit']=capture
    prepare('jacket',work/'legacy.glb')
    coat=bpy.context.selected_objects[0]
    m=coat.data
    original=BVHTree.FromPolygons(flat,[tuple(f.vertices) for f in m.polygons])
    # UV0 carries the tailoring. UV1 retains the original metric weave projection.
    weave=[tuple(l.uv) for l in m.uv_layers.active.data]
    atlas=m.uv_layers.active
    atlas.name='Tailoring'
    for f in m.polygons:
        points=[flat[i] for i in f.vertices]
        normal=geometry.normal(points)
        mid=sum(points,Vector())/len(points)
        front=normal.y<0 if abs(normal.y)>.18 else mid.y<-.866
        for loop in f.loop_indices:
            p=flat[m.loops[loop].vertex_index]
            atlas.data[loop].uv=(.5+(p.x-CENTER)/1.4,1-(1.72-p.z)/1.4-(0 if front else .5))
    tiled=m.uv_layers.new(name='Weave')
    for loop,uv in zip(tiled.data,weave):
        loop.uv=uv
    atlas.active_render=True
    fabric=bpy.data.materials.new('Faded field twill')
    fabric.use_nodes=True
    shader=fabric.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=.94
    shader.inputs['Base Color'].default_value=(1,1,1,1)
    m.materials.clear()
    m.materials.append(fabric)
    # One temporary texture binding per UV set keeps the Blender exporter from pruning UV1.
    dummy=bpy.data.images.new('Export placeholder',2,2)
    for name,socket in [('Tailoring','Base Color'),('Weave','Roughness')]:
        uv=fabric.node_tree.nodes.new('ShaderNodeUVMap')
        uv.uv_map=name
        tex=fabric.node_tree.nodes.new('ShaderNodeTexImage')
        tex.image=dummy
        fabric.node_tree.links.new(uv.outputs['UV'],tex.inputs['Vector'])
        fabric.node_tree.links.new(tex.outputs['Color'],shader.inputs[socket])
    # Fit low-domed snap heads to the deformed triangle carrying each closure.
    verts,faces=[],[]
    for xx,h,r in [(0,v,.0055) for v in (1.116,1.208,1.30,1.392,1.484,1.576)]+[(-.092,1.49,.0048),(.092,1.49,.0048)]:
        hit,normal,idx,dist=original.ray_cast((CENTER+xx,-1.3,h),(0,1,0))
        if hit is None:continue
        ids=m.polygons[idx].vertices[:3]
        points=[m.vertices[i].co.copy() for i in ids]
        p=geometry.barycentric_transform(hit,*[flat[i] for i in ids],*points)
        n=geometry.normal(points)
        if n.y>0:n.negate()
        tangent=n.orthogonal().normalized()
        side=n.cross(tangent)
        start=len(verts)
        for height,rad in ((-.0002,r),(.0018,r),(.0026,r*.67),(.0021,r*.45)):
            verts.extend(p+n*height+rad*(tangent*cos(i*tau/12)+side*sin(i*tau/12)) for i in range(12))
        for j in range(3):
            for i in range(12):
                a=start+12*j
                faces.append((a+i,a+(i+1)%12,a+12+(i+1)%12,a+12+i))
        faces.append(tuple(start+36+i for i in range(12)))
    data=bpy.data.meshes.new('Oxidised snaps')
    data.from_pydata(verts,[],faces)
    snaps=bpy.data.objects.new('Oxidised snaps',data)
    bpy.context.collection.objects.link(snaps)
    mat=bpy.data.materials.new('Dull brass hardware')
    mat.use_nodes=True
    p=mat.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(.23,.145,.062,1)
    p.inputs['Metallic'].default_value=.72
    p.inputs['Roughness'].default_value=.51
    data.materials.append(mat)
    snaps.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(work/'unpacked.glb'),use_selection=True,export_animations=False,export_all_vertex_colors=False)
    panel=artwork()
    (work/'panel.svg').write_text(panel,encoding='utf8')
    # Broader topstitch and piping survive the phone atlas's fourfold downsample.
    mobile=panel.replace('width="1.6"','width="3.1"').replace('width="3.8"','width="6.4"').replace('3 2.7','6 3').replace('#a89674','#b9ac88')
    (work/'mobile.svg').write_text(mobile,encoding='utf8')
    run(['node','--input-type=module','-e',PACK,str(work),str(TEXTURES),str(ROOT/'public/models/realism')],cwd=ROOT,check=True)

with TemporaryDirectory() as tmp:
    build(Path(tmp))

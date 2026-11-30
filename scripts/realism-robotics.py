"""Build the deck-relative robotics repair kit. Run blender -b -P scripts/realism-robotics.py."""
from math import sin, cos, tau
from pathlib import Path
import runpy
from random import Random
from subprocess import run
from tempfile import TemporaryDirectory
from collections import defaultdict

import bpy
import bmesh
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'public/models/realism/robotics.glb'
rng = Random(2032)
bpy.ops.wm.read_factory_settings(use_empty=True)
# Color per vertex. All pieces share two finishes.
palette = {
    'iron': ('metal', '686d65'), 'edge': ('metal', 'bdc1ac'),
    'brass': ('metal', 'c69a52'), 'copper': ('metal', 'a66545'),
    'gunmetal': ('metal', '43494a'), 'dark': ('paint', '343835'),
    'amber': ('paint', 'c29450'), 'fern': ('paint', '527164'),
    'ivory': ('paint', 'd4cbb0'), 'wire': ('paint', 'a24a3d'),
    'blue': ('paint', '587581'), 'solder': ('metal', 'c8c7ad'),
}
batches = defaultdict(lambda: ([], [], []))

def mesh(points, faces, finish):
    family, shade = palette[finish]
    vs, fs, colors = batches[family]
    i = len(vs)
    vs.extend((x,-z,y) for x,y,z in points)
    fs.extend(tuple(i+j for j in f) for f in faces)
    colors.extend([shade] * (len(vs)-i))

def box(p, dims, finish, bevel=.001, angle=0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector(tuple(d*s for d,s in zip(dims,v.co)))
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel,min(dims)*.4), segments=1, affect='EDGES')
    bm.verts.index_update()
    rot = Matrix.Rotation(angle,3,'Y')
    mesh([rot@v.co+Vector(p) for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], finish)
    bm.free()

def tube(a,b,r,finish,n=12,r2=None):
    d=(Vector(b)-Vector(a)).normalized()
    u=d.orthogonal().normalized()
    v=d.cross(u)
    pts=[Vector(c)+rr*(u*cos(tau*i/n)+v*sin(tau*i/n)) for c,rr in ((a,r),(b,r if r2 is None else r2)) for i in range(n)]
    mesh(pts,[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],finish)

def path(points,r,finish,n=8):
    for a,b in zip(points,points[1:]):
        tube(a,b,r,finish,n)

def ring(x,y,z,outer,inner,h,finish,n=28):
    pts=[(x+r*cos(i*tau/n),yy,z+r*sin(i*tau/n)) for r,yy in ((outer,y),(outer,y+h),(inner,y+h),(inner,y)) for i in range(n)]
    mesh(pts,[(k*n+i,((k+1)%4)*n+i,((k+1)%4)*n+(i+1)%n,k*n+(i+1)%n) for k in range(4) for i in range(n)],finish)

def plate(points,y,h,finish):
    n=len(points)
    pts=[(x,yy,z) for yy in (y,y+h) for x,z in points]
    mesh(pts,[tuple(range(n)),tuple(reversed(range(n,2*n)))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)],finish)

# The exposed outrunner sits on a dog-leg from a compact inspection linkage.
assembly_start={family: len(batch[0]) for family,batch in batches.items()}
x,z=-.163,.287
plate([(-.218,.259),(-.191,.235),(-.145,.236),(-.109,.258),(-.061,.258),
       (-.041,.27),(-.041,.288),(-.061,.301),(-.113,.299),(-.139,.331),(-.192,.331),(-.215,.312)],.8836,.008,'gunmetal')
ring(x,.8916,z,.047,.025,.009,'edge')
ring(x,.9006,z,.039,.019,.021,'gunmetal')
for i in range(12):
    a=i*tau/12
    px,pz=x+.028*cos(a),z+.028*sin(a)
    box((px,.918,pz),(.016,.026,.010),'iron',.001,-a)
    for k in range(3):
        ring(px,.917+k*.0035,pz,.0085,.004,.0028,'copper',12)
ring(x,.921,z,.016,.005,.010,'brass')
tube((x,.892,z),(x,.948,z),.005,'edge',16)
tube((-.060,.892,.278),(-.060,.913,.278),.013,'iron',20)
ring(-.060,.913,.278,.012,.005,.003,'brass')
for dx,dz in ((-.035,-.031),(.03,-.035),(.033,.031),(-.032,.031)):
    tube((x+dx,.9,z+dz),(x+dx,.905,z+dz),.004,'brass',6)
# Pulled circular rotor bell, open side up with magnet segments on the inner wall.
x,z=-.074,.358
tube((x,.884,z),(x,.888,z),.032,'gunmetal',28)
ring(x,.888,z,.032,.028,.020,'edge')
for i in range(10):
    a=i*tau/10
    box((x+.027*cos(a),.897,z+.027*sin(a)),(.004,.016,.013),'dark',.0007,-a)
ring(x,.888,z,.009,.005,.008,'brass')
# A used encoder PCB and socket mounted beside the arm bearing.
box((-.098,.903,.277),(.033,.004,.023),'fern')
box((-.098,.907,.277),(.009,.004,.009),'dark')
for j in range(4):
    box((-.110,.906,.269+j*.004),(.004,.002,.002),'brass',.0003)
for i,finish in enumerate(('wire','amber','dark')):
    path([(-.133,.916,.264+i*.004),(-.128,.939,.243+i*.004),
          (-.103,.935,.236+i*.004),(-.09,.907,.268+i*.004)],.0015,finish)

# Three elastomer isolation feet clear the bench lag washer under the salvaged link.
for family,(vertices,faces,colors) in batches.items():
    for i in range(assembly_start.get(family,0),len(vertices)):
        xx,yy,zz=vertices[i]
        vertices[i]=(xx,yy,zz+.003)
for xx,zz in ((-.192,.249),(-.185,.313),(-.062,.277)):
    tube((xx,.8835,zz),(xx,.8866,zz),.007,'dark')
tube((-.074,.8835,.358),(-.074,.887,.358),.024,'dark')

# Bench hands hold a driver board by its short edges above a weighted base.
box((.065,.893,.569),(.092,.018,.055),'dark',.004)
tube((.081,.900,.567),(.081,1.006,.567),.005,'edge')
tube((.082,.980,.557),(.082,.980,.577),.013,'brass')
for sign in (-1,1):
    p=(.004,1.012,.567+sign*.035)
    path([(.081,.980,.567),(.051,.989,.567+sign*.054),(.026,1.002,.567+sign*.051),p],.0035,'edge')
    tube((.051,.984,.567+sign*.054),(.051,.994,.567+sign*.054),.007,'gunmetal',8)
    tube((.020,1.006,.567+sign*.046),p,.006,'gunmetal',8,.0028)
box((.004,1.012,.567),(.045,.003,.070),'fern')
box((.007,1.016,.565),(.019,.005,.017),'dark')
for i in range(7):
    for sign in (-1,1):
        box((.007+sign*.0104,1.014,.558+i*.0022),(.004,.0015,.001),'solder',.0002)
for i in range(6):
    box((-.012,1.015,.545+i*.008),(.007,.003,.003),'ivory',.0004)
for i in range(4):
    tube((.015,1.014,.590-i*.006),(.015,1.022,.590-i*.006),.0024,'brass',8)
for i,finish in enumerate(('blue','wire')):
    path([(.016,1.02,.59-i*.006),(.033,1.036,.61-i*.005),(.071,1.030,.600-i*.005),
          (.104,.951,.586-i*.005),(.127,.895,.57-i*.005),(.140,.886,.548-i*.005)],.0013,finish)
# Cordless soldering pencil rests on a folded strip stand at the front edge.
box((-.244,.887,.723),(.041,.007,.033),'gunmetal')
for xx in (-.258,-.230):
    path([(xx,.890,.732),(xx,.908,.725),(-.244,.899,.719)],.002,'edge')
tube((-.242,.894,.627),(-.244,.910,.713),.010,'blue',14)
tube((-.244,.909,.705),(-.244,.912,.728),.011,'dark',14)
tube((-.244,.912,.728),(-.245,.919,.765),.004,'edge')
tube((-.245,.919,.765),(-.245,.921,.784),.004,'copper',12,.0007)
# Vernier caliper along the far end of the plank, adjustable jaw partly open.
box((-.099,.886,1.187),(.161,.004,.011),'edge')
for xx in (-.167,-.119):
    plate([(xx-.004,1.182),(xx+.005,1.182),(xx+.005,1.153),(xx,1.155),(xx-.004,1.164)],.884,.004,'iron')
box((-.119,.890,1.187),(.027,.005,.018),'gunmetal')
for j in range(24):
    box((-.101+j*.0032,.8883,1.189),(.0006,.0005,.004 if j%5==0 else .002),'dark',0)
tube((-.122,.890,1.197),(-.122,.890,1.201),.004,'brass',12)
# Bearings and screws populate the existing two pressed parts tins.
for x,z in ((.182,1.150),(.055,1.159),(-.166,.764)):
    ring(x,.890,z,.009,.004,.006,'gunmetal',16)
    ring(x,.896,z,.008,.004,.0018,'edge',16)
for i in range(3):
    x=.059+i*.020
    tube((x,.894,1.099),(x+.012,.892,1.097),.002,'edge',8)
    tube((x,.894,1.099),(x-.003,.894,1.100),.004,'gunmetal',6)

with TemporaryDirectory() as workshop_folder:
    runpy.run_path(str(ROOT/'scripts/realism-workshop.py'))['build'](globals(),Path(workshop_folder))
    for image in bpy.data.images:
        if image.source=='FILE' and not image.packed_file:
            image.pack()

for family,(vs,fs,colors) in batches.items():
    data=bpy.data.meshes.new(f'Robotics {family}')
    data.from_pydata(vs,[],fs)
    data.update()
    attr=data.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='POINT')
    for cell,shade in zip(attr.data,colors):
        cell.color_srgb=(*(int(shade[i:i+2],16)/255 for i in (0,2,4)),1)
    obj=bpy.data.objects.new(data.name,data)
    bpy.context.collection.objects.link(obj)
    material=bpy.data.materials.new(data.name)
    material.use_nodes=True
    bs=material.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Metallic'].default_value=.58 if family=='metal' else .025
    bs.inputs['Roughness'].default_value=.43 if family=='metal' else .67
    if family=='glass':
        bs.inputs['Alpha'].default_value=.18
        bs.inputs['Roughness'].default_value=.085
        bs.inputs['Metallic'].default_value=.12
        bs.inputs['IOR'].default_value=1.50
        for poly in data.polygons:poly.use_smooth=True
    if family=='diffuser':
        bs.inputs['Emission Color'].default_value=(1,.85,.61,1)
        bs.inputs['Emission Strength'].default_value=1.35
    color=material.node_tree.nodes.new('ShaderNodeVertexColor')
    color.layer_name='Tint'
    material.node_tree.links.new(color.outputs['Color'],bs.inputs['Base Color'])
    if family=='toolbox':
        uv=data.uv_layers.new(name='Steel panel metres')
        for face in data.polygons:
            axis=max(range(3),key=lambda i:abs(face.normal[i]))
            u,v=((1,2),(0,2),(0,1))[axis]
            for loop in face.loop_indices:
                co=data.vertices[data.loops[loop].vertex_index].co
                uv.data[loop].uv=(co[u]/.38,co[v]/.38)
        nodes,links=material.node_tree.nodes,material.node_tree.links
        def enamel_map(channel):
            tex=nodes.new('ShaderNodeTexImage')
            tex.image=bpy.data.images.load(str(ROOT/f'public/textures/cabin-enamel-{channel}.webp'))
            if channel!='color':tex.image.colorspace_settings.name='Non-Color'
            return tex
        albedo=enamel_map('color')
        links.new(albedo.outputs['Color'],bs.inputs['Base Color'])
        normal=nodes.new('ShaderNodeNormalMap')
        normal.inputs['Strength'].default_value=.68
        links.new(enamel_map('normal').outputs['Color'],normal.inputs['Color'])
        links.new(normal.outputs['Normal'],bs.inputs['Normal'])
        response=nodes.new('ShaderNodeSeparateColor')
        links.new(enamel_map('response').outputs['Color'],response.inputs[0])
        links.new(response.outputs['Green'],bs.inputs['Roughness'])
        links.new(response.outputs['Blue'],bs.inputs['Metallic'])
    data.materials.append(material)

OUTPUT.parent.mkdir(exist_ok=True,parents=True)
with TemporaryDirectory() as work:
    source=Path(work)/'robotics.glb'
    bpy.ops.export_scene.gltf(filepath=str(source),export_animations=False,export_vertex_color='MATERIAL')
    # Transfer the actual desktop desk textures byte-for-byte. The half tier
    # keeps all material channels and uses smaller images for distant views.
    run(['node','--input-type=module','-e',"""
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {meshopt,simplify,textureCompress,weld} from '@gltf-transform/functions';
import {MeshoptEncoder,MeshoptSimplifier} from 'meshoptimizer';
const [src,original,out]=process.argv.slice(1);
const b=await fs.readFile(original), n=b.readUInt32LE(12), json=JSON.parse(b.subarray(20,20+n));
const originalImages=new Map(json.images.filter(im=>/^(pliers_|screwdrivers_02_)/.test(im.name)).map(im=>{
  const view=json.bufferViews[im.bufferView];
  return [im.name,b.subarray(28+n+view.byteOffset,28+n+view.byteOffset+view.byteLength)];
}));
await Promise.all([MeshoptEncoder.ready,MeshoptSimplifier.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
for(const half of [false,true]){
  const doc=await io.read(src);
  const paint=doc.getRoot().listMaterials().find(m=>m.getName()==='Robotics toolbox');
  const alb=paint.getBaseColorTexture(), orm=paint.getMetallicRoughnessTexture();
  const {data:pixels,info}=await sharp(alb.getImage()).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const finish=await sharp(orm.getImage()).resize(info.width,info.height).removeAlpha().raw().toBuffer();
  for(let i=0;i<pixels.length;i+=3){
    const grain=pixels[i]/242, exposed=Math.min(1,finish[i+2]/195);
    const oxide=[139,79,61], substrate=[169,154,130];
    for(let c=0;c<3;c++)pixels[i+c]=Math.min(255,grain*(oxide[c]*(1-exposed)+substrate[c]*exposed));
  }
  alb.setImage(await sharp(pixels,{raw:info}).png().toBuffer()).setMimeType('image/png');
  const compress=(slots,dim)=>textureCompress({encoder:sharp,targetFormat:'webp',slots,quality:76,...(dim?{resize:[dim,dim]}:{})});
  await doc.transform(compress(/baseColorTexture/,half?512:0),compress(/normalTexture|metallicRoughnessTexture/,half?128:0));
  for(const t of doc.getRoot().listTextures()){
    const bytes=originalImages.get(t.getName());
    if(bytes)t.setImage(half?await sharp(bytes).resize(t.getName().includes('baseColor')?256:128).webp({quality:76}).toBuffer():bytes);
  }
  if(half)await doc.transform(weld(),simplify({simplifier:MeshoptSimplifier,ratio:.64,error:.0018}));
  await doc.transform(meshopt({encoder:MeshoptEncoder,level:'high'}));
  const file=half?path.join(path.dirname(out),'half','robotics.glb'):out;
  await fs.mkdir(path.dirname(file),{recursive:true});
  await io.write(file,doc);
}
""",str(source),str(ROOT/'public/models/fittings.glb'),str(OUTPUT)],cwd=ROOT,check=True)

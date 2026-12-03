"""Rebuild four cabin overlays in metre-scale deck coordinates with Blender.
Source downloads and attribution are recorded in public/models/realism/UTILITY.md.
Run blender -b --python-exit-code 1 -P scripts/realism-utility.py
"""
import math
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'art/sources/field'


def deck(p):
    x,y,z=p
    return Vector((x,-z,y))


def source(key, keep=lambda obj: True):
    before=set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(SOURCE / f'{key}.glb'))
    parts=[]
    for obj in set(bpy.context.scene.objects)-before:
        if obj.type=='MESH' and keep(obj):
            obj.data=obj.data.copy()
            mat=obj.matrix_world.copy()
            obj.parent=None
            obj.matrix_world=Matrix.Identity(4)
            obj.data.transform(mat)
            parts.append(obj)
    # Imported hierarchies may have meshes parented to other imported nodes.
    for obj in list(set(bpy.context.scene.objects)-before-set(parts)):
        bpy.data.objects.remove(obj,do_unlink=True)
    return parts


def fit(parts, axes, size, anchor, warp=None):
    points=[axes@v.co for obj in parts for v in obj.data.vertices]
    low=Vector(min(p[i] for p in points) for i in range(3))
    high=Vector(max(p[i] for p in points) for i in range(3))
    basis=Vector(((low.x+high.x)/2,low.y,(low.z+high.z)/2))
    scale=Vector(size[i]/(high[i]-low[i]) for i in range(3))
    for obj in parts:
        for v in obj.data.vertices:
            q=(axes@v.co-basis)*scale
            if warp: q=warp(q)
            v.co=deck(Vector(anchor)+q)
        obj.data.update()
        if axes.determinant()<0:
            obj.data.flip_normals()


def material(name,color,metal=0,rough=.65):
    m=bpy.data.materials.get(name)
    if m:return m
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*color,1)
    m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*color,1)
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Roughness'].default_value=rough
    return m


def surface(name,points,faces,mat):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata([deck(p) for p in points],[],faces)
    mesh.materials.append(mat)
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def pipe(name,points,radius,mat):
    curve=bpy.data.curves.new(name,'CURVE')
    curve.dimensions='3D'
    curve.resolution_u=3
    curve.bevel_depth=radius
    curve.bevel_resolution=1
    curve.use_fill_caps=True
    spline=curve.splines.new('BEZIER')
    spline.bezier_points.add(len(points)-1)
    for knot,p in zip(spline.bezier_points,points):
        knot.co=deck(p)
        knot.handle_left_type=knot.handle_right_type='AUTO'
    obj=bpy.data.objects.new(name,curve)
    bpy.context.collection.objects.link(obj)
    curve.materials.append(mat)


def block(name,center,size,mat,angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=deck(center))
    obj=bpy.context.object
    obj.name=name
    obj.dimensions=(size[0],size[2],size[1])
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    obj.rotation_euler.x=angle
    bevel=obj.modifiers.new('Rounded edges','BEVEL')
    bevel.width=min(size)*.21
    bevel.segments=3
    obj.data.materials.append(mat)


def gloves():
    # Outer cloth, cuff, and leather skins. Inner duplicates add thousands of hidden faces.
    parts=source('real-glove',lambda o:len(o.data.polygons) in (26433,14786,41741) and o.name in ('Object_2','Object_5','Object_8'))
    if len(parts)!=3:raise ValueError('Glove outer skins changed')
    # All three panels sample different UV islands of the same photographic atlas.
    finish=parts[0].data.materials[0]
    copies=[]
    for obj in parts:
        obj.data.materials[0]=finish
        twin=obj.copy()
        twin.data=obj.data.copy()
        bpy.context.collection.objects.link(twin)
        copies.append(twin)
        for m in obj.data.materials:
            m.use_backface_culling=False
    for side,objects in enumerate((parts,copies)):
        angle=math.radians(-12 if side==0 else -21)
        c,s=math.cos(angle),math.sin(angle)
        sign=1 if side==0 else -1
        axes=Matrix(((-s,c,0),(0,0,-1),(c*sign,s*sign,0)))
        fit(objects,axes,(.049,.226,.116),(3.873-side*.024,1.373,.323+side*.128),
            lambda p:Vector((p.x-.011*math.sin(math.pi*p.y/.226),p.y,p.z+(-.05+side*.10)*(.226-p.y))))


def batteries():
    base=source('real-battery')
    axes=Matrix(((0,1,0),(0,0,1),(1,0,0)))
    sets=[base]
    for _ in range(2):
        twins=[]
        for o in base:
            twin=o.copy()
            twin.data=o.data.copy()
            bpy.context.collection.objects.link(twin)
            twins.append(twin)
        sets.append(twins)
    metal=material('Oxidized terminal clamps',(.35,.31,.21),.79,.49)
    dull=material('Hold down bracket',(.18,.17,.12),.66,.57)
    for i,(parts,z) in enumerate(zip(sets,(-.468,-.094,.280))):
        x=3.925
        h=.216 if i==1 else .205
        fit(parts,axes,(.207,h,.337),(x,.377,z))
        for side in (-1,1):
            zz=z+side*.127
            xx=x-.049
            y=.377+h-.009
            ring=[(xx+.019*math.cos(a/16*math.tau),y,zz+.019*math.sin(a/16*math.tau)) for a in range(17)]
            pipe('Cast lug surround',ring,.0042,metal)
            block('Lug pinch bolt',(xx-.019,y,zz),(.017,.010,.027),metal)
            jacket=material('Oxblood positive insulation' if side>0 else 'Graphite insulation',(.30,.046,.029) if side>0 else (.022,.026,.023),0,.68)
            pipe('Battery loom',[(xx+.011,y,zz),(xx+.026,y+.009,zz),(x+.059,y+.025,zz+.010*side),
                 (4.017,y+.024,zz+.018*side),(4.064,y+.007,zz+.019*side),(4.079,.607,zz+.014*side)],.0056,jacket)
        if i==0:
            web=material('Olive cargo webbing',(.078,.088,.055),0,.92)
            yy=.377+h-.021
            for xx in (x-.106,x+.106):
                block('Hold down webbing',(xx,(.377+yy)/2,z-.048),(.005,yy-.377,.018),web)
            block('Strap across battery lid',(x,yy,z-.048),(.216,.005,.018),web)
            block('Buckle tongue',(x-.111,.46,z-.048),(.009,.018,.024),dull)
        if i==2:
            tape=material('Aged paper tape',(.38,.31,.192),0,.92)
            surface('Torn service tag',[(x-.105,.456,z+.057),(x-.105,.456,z+.109),
                    (x-.105,.466,z+.107),(x-.105,.470,z+.113),(x-.105,.474,z+.056)],
                    [(0,1,2,3,4)],tape)
        block('Foot retainer',(x-.112,.394,z),(.024,.013,.110),dull)


def bedding():
    bag=source('real-sleep')
    axes=Matrix(((1,0,0),(0,0,1),(0,1,0)))
    fit(bag,axes,(.545,.132,1.36),(-1.866,.510,.753),
        lambda p:Vector((p.x+.012*math.sin(8*p.z),p.y+.016*(p.y/.132)*math.sin(23*p.z+7*p.x),p.z)))
    # Keep both fragments of the scanned blanket to preserve its folds.
    throw=source('real-wool')
    def drape(p):
        edge=abs(p.x/.284)
        lift=.071*(1-min(1,edge)**1.7)
        return Vector((p.x+.010*math.sin(p.z*8),p.y+lift+.009*math.sin(7*p.z),p.z+.031*p.x))
    fit(throw,axes,(.568,.128,.918),(-1.865,.542,.675),drape)


def holster():
    leather=material('Oil darkened saddle leather',(.116,.055,.031),0,.72)
    edging=material('Worn leather welt',(.208,.113,.06),0,.80)
    thread=material('Linen saddle stitch',(.36,.24,.135),0,.93)
    snap=material('Old nickel snap',(.29,.27,.19),.73,.43)
    grip=material('Dark inert insert',(.038,.032,.028),0,.84)
    # A metric leather-grain tile sits across the front and around folded edges.
    rng=np.random.default_rng(42)
    noise=rng.normal(0,.024,(256,256))
    dimples=np.maximum(0,noise-.017)
    grain=np.clip(.5+noise-3*dimples,0,1)
    rgb=np.stack([grain*.71,grain*.49,grain*.36,np.ones_like(grain)],axis=-1)
    image=bpy.data.images.new('Russet saddle grain',256,256)
    image.pixels.foreach_set(rgb.astype('float32').ravel())
    image.pack()
    tex=leather.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image=image
    leather.node_tree.links.new(tex.outputs['Color'],leather.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    # Solid decorative insert visible above the closed flap.
    block('Short inset grip silhouette',(-1.606,1.025,1.485),(.043,.070,.049),grip,.34)
    def pouch(name,profile,front,back,mat):
        n=len(profile)
        vertices=[(x,y,z) for x in (front,back) for y,z in profile]
        faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]
        faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
        o=surface(name,vertices,faces,mat)
        uv=o.data.uv_layers.new(name='Cut leather')
        for poly in o.data.polygons:
            for li in poly.loop_indices:
                v=o.data.vertices[o.data.loops[li].vertex_index].co
                uv.data[li].uv=(v.y/.13+v.x*2,v.z/.13)
        bevel=o.modifiers.new('Rolled leather edge','BEVEL')
        bevel.width=.008
        bevel.segments=3
    wall=[(.827,1.410),(.837,1.387),(.923,1.383),(.993,1.407),(1.019,1.431),
          (1.003,1.515),(.958,1.525),(.892,1.488),(.835,1.452)]
    pouch('Sewn closed leather envelope',wall,-1.635,-1.576,leather)
    pipe('Folded edge', [(-1.635,y,z) for y,z in wall[:5]],.003,edging)
    for a,b in zip(wall[:3],wall[1:4]):
        for i in range(7):
            t=i/7
            pipe('Running stitch',[(-1.638,a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k+.006) for k in (t,t+.068)],.00085,thread)
    flap=[(1.008,1.405),(1.022,1.440),(1.011,1.497),(.986,1.516),(.955,1.502),(.947,1.460),(.960,1.413)]
    pouch('Fastened flap',flap,-1.649,-1.626,leather)
    block('Retaining tab',(-1.652,.965,1.470),(.008,.044,.019),edging)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,location=deck((-1.657,.953,1.470)))
    obj=bpy.context.object
    obj.name='Closed press stud'
    obj.scale=(.003,.006,.006)
    obj.data.materials.append(snap)


def batch_small_fittings():
    """Bake small finish tints into vertex colors so all cables share one draw."""
    bpy.ops.object.select_all(action='SELECT')
    bpy.context.view_layer.objects.active=next(iter(bpy.context.selected_objects))
    bpy.ops.object.convert(target='MESH')
    shared={}
    for obj in bpy.context.scene.objects:
        if obj.type!='MESH' or len(obj.data.materials)!=1:continue
        m=obj.data.materials[0]
        bs=m.node_tree.nodes.get('Principled BSDF')
        if any(n.type=='TEX_IMAGE' for n in m.node_tree.nodes):continue
        metallic=bs.inputs['Metallic'].default_value>.45
        if metallic not in shared:
            batch=material('Oxidized hardware' if metallic else 'Field fittings',(.5,.5,.5),
                           .71 if metallic else 0,.5 if metallic else .78)
            color=batch.node_tree.nodes.new('ShaderNodeVertexColor')
            color.layer_name='Finish'
            batch.node_tree.links.new(color.outputs['Color'],batch.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
            shared[metallic]=batch
        tint=obj.data.color_attributes.new(name='Finish',type='BYTE_COLOR',domain='POINT')
        rgba=tuple(bs.inputs['Base Color'].default_value)
        for point in tint.data:point.color=rgba
        obj.data.materials[0]=shared[metallic]


BUILD={'utility-gloves':gloves,'utility-batteries':batteries,
       'cot-sleeping-bag':bedding,'cot-holster':holster}
if __name__=='__main__':
    with TemporaryDirectory() as scratch:
        for key in (sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else BUILD):
            bpy.ops.wm.read_factory_settings(use_empty=True)
            BUILD[key]()
            if key in ('utility-batteries','cot-holster'):
                batch_small_fittings()
            raw=Path(scratch)/f'{key}.glb'
            bpy.ops.export_scene.gltf(filepath=str(raw),export_animations=False,export_apply=True)
            subprocess.run(['node',str(ROOT/'scripts/pack-field-salvage.mjs'),key,str(raw),
                str(ROOT/'art/realism-utility.json'),'realism'],cwd=ROOT,check=True)

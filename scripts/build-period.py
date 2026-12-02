"""Build the reference interior in deck-relative metres. Run Blender -b --python scripts/build-period.py."""
from collections import defaultdict
from math import cos, pi, sin, sqrt
from pathlib import Path
import runpy
import sys
from subprocess import run
from tempfile import TemporaryDirectory

import bmesh
import bpy
from mathutils import Euler, Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]


def blender_point(p):
    return (p[0], -p[2], p[1])


class Fittings:
    """Keep editable part profiles in the source; bake one coloured mesh per room and finish."""
    def __init__(self,field_finishes=False):
        self.field_finishes=field_finishes
        self.room = 'shell'
        self.finishes = {}
        self.batches = defaultdict(lambda: ([], [], [], []))
        for name, tint, metal, rough in [
            ('paint','#9da992',.18,.58),('trim','#687567',.40,.49),
            ('steel','#909997',.69,.43),('brass','#b6955e',.67,.41),
            ('rubber','#343b36',0,.89),('wood','#b08760',0,.64),
            ('linen','#ded7be',0,.93),('wool','#aa805f',0,.96),
            ('blue','#7089a2',0,.64),('cream','#d3d0b5',.10,.65),
            ('black','#333b38',.1,.72),('paper','#ddd3a9',0,.89),
            ('red','#ab614a',.19,.57),('glass','#8faeab',.48,.28),
            ('enamel','#c5ccb7',.26,.44)]:
            self.material(name,tint,metal,rough)

    def material(self,name,color,metal=0,rough=.65):
        rgb=tuple(int(color.lstrip('#')[i:i+2],16)/255 for i in (0,2,4))
        self.finishes[name]=(rgb,metal,rough)
        return name

    def category(self,name):
        self.room=name

    def field_note(self, room, center, width, height, side=False, tilt=0):
        # Separate UVs and material for the paper, marker and torn adhesive.
        previous = self.room
        self.category(room)
        vertices, faces = [], []
        x, y, z = center
        for j in range(5):
            for i in range(9):
                u, v = i/8, j/4
                a, b = (u-.5)*width, (v-.5)*height
                across, up = a*cos(tilt)-b*sin(tilt), b*cos(tilt)+a*sin(tilt)
                curl = .0025*u**5*(1-v)**3 + .0007*sin(pi*u)*sin(pi*v)
                vertices.append((x-curl,y+up,z+across) if side else (x+across,y+up,z+curl))
                k = 9*j+i
                if i<8 and j<4: faces.append((k,k+1,k+10,k+9))
        self.mesh('Handwritten sheet',vertices,faces,'paper',True)
        self.category(previous)

    def reuse(self,make,place):
        """Fold original Blender-authored prop geometry into the room's static batches."""
        before=set(bpy.context.scene.objects)
        make()
        for obj in sorted(set(bpy.context.scene.objects)-before,key=lambda o:o.name):
            mesh=obj.data
            tint=mesh.color_attributes.active_color
            rgb=tint.data[0].color_srgb[:3]
            color='#'+''.join(f'{round(255*c):02x}' for c in rgb)
            metal=.62 if obj.get('finish')=='stainless' or 'bail' in obj.name.lower() else .24
            key=self.material(obj.name,color,metal=metal,rough=.47)
            self.mesh(obj.name,[place(v.co.x,v.co.z,-v.co.y) for v in mesh.vertices],
                      [tuple(p.vertices) for p in mesh.polygons],key,mesh.polygons[0].use_smooth)
            bpy.data.objects.remove(obj,do_unlink=True)
            bpy.data.meshes.remove(mesh)

    def mesh(self,name,vertices,faces,material,smooth=False):
        rgb,metal,rough=self.finishes[material]
        family = ('vinyl' if material=='clear vinyl' else 'coverlet' if material=='coverlet' else
                  'textile' if material in ('linen','wool','flax','greasy flax','ticking','cab stripe','shell cloth','pack nylon') else
                  'hide' if material in ('leatherette','cab hide','blue') else
                  'timber' if material in ('wood','wainscot','work oak','work pine') else 'alloy' if metal >= .4 else 'paint')
        # Keep the paint mask off paper labels, circuit boards and bare fasteners
        # while retaining one batch per finish in each authored compartment.
        if self.field_finishes and not self.room.startswith('before-'):
            if material in ('service blue','primer','vise enamel','cobalt case','surplus','crate teal') and self.room in (
                    'repair-bench','repair-cot','workbench','solo-stack','airlock-stores','core-power',
                    'proxy-vise','proxy-tin','proxy-crate','repair-proxy-radio'):
                family='field-coat'
            if name=='Tool board' and self.room=='workbench':
                family='timber'
        verts,polys,colors,shading=self.batches[(self.room,family)]
        offset=len(verts)
        verts.extend(blender_point(p) for p in vertices)
        for face in faces:
            polys.append(tuple(offset+i for i in face))
            shading.append(smooth)
        colors.extend([rgb]*len(vertices))

    def box(self,name,center,size,material,bevel=0,rotation=None):
        bm=bmesh.new()
        bmesh.ops.create_cube(bm,size=1)
        for v in bm.verts:
            for i in range(3):
                v.co[i]*=size[i]
        if bevel:
            bmesh.ops.bevel(bm,geom=list(bm.edges),offset=min(bevel,min(size)*.45),
                            segments=1,affect='EDGES',clamp_overlap=True)
        bm.verts.index_update()
        rot=Euler(rotation or (0,0,0)).to_matrix()
        points=[rot@v.co+Vector(center) for v in bm.verts]
        self.mesh(name,points,[[v.index for v in f.verts] for f in bm.faces],material)
        bm.free()

    def rod(self,name,start,end,radius,material,sides=12):
        axis=Vector(end)-Vector(start)
        if axis.length < 1e-7:
            return
        normal=axis.normalized()
        u=normal.orthogonal().normalized()
        v=normal.cross(u)
        points=[Vector(c)+radius*(u*cos(2*pi*i/sides)+v*sin(2*pi*i/sides))
                for c in (start,end) for i in range(sides)]
        faces=[tuple(reversed(range(sides))),tuple(range(sides,2*sides))]
        faces += [(i,(i+1)%sides,(i+1)%sides+sides,i+sides) for i in range(sides)]
        self.mesh(name,points,faces,material)

    def ellipsoid(self,name,center,size,material):
        bm=bmesh.new()
        bmesh.ops.create_uvsphere(bm,u_segments=16,v_segments=8,radius=.5)
        bm.verts.index_update()
        self.mesh(name,[[center[i]+v.co[i]*size[i] for i in range(3)] for v in bm.verts],
                  [[v.index for v in f.verts] for f in bm.faces],material,True)
        bm.free()

    def text(self,name,body,position,height,material,normal=(1,0,0),marker=False):
        curve=bpy.data.curves.new(name,'FONT')
        curve.body=body
        curve.size=height
        curve.resolution_u=2
        curve.align_x='CENTER'
        if marker:
            curve.shear=.16
        obj=bpy.data.objects.new(name,curve)
        bpy.context.collection.objects.link(obj)
        evaluated=obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
        mesh=evaluated.to_mesh()
        n=Vector(normal).normalized()
        up=Vector((0,1,0)) if abs(n.y)<.95 else Vector((-1,0,0))
        across=up.cross(n).normalized()
        up=n.cross(across)
        def ink_height(x,y):
            return y+.035*height*sin(1.6*x/height) if marker else y
        self.mesh(name,[Vector(position)+across*v.co.x+up*ink_height(v.co.x,v.co.y) for v in mesh.vertices],
                  [tuple(f.vertices) for f in mesh.polygons],material)
        evaluated.to_mesh_clear()
        bpy.data.objects.remove(obj,do_unlink=True)
        bpy.data.curves.remove(curve)

    def finish(self):
        # A local, directionless occlusion term for joined fittings and sewn edges.
        def occluders(hidden_prefix):
            points,polygons=[],[]
            for (category,_),(vertices,faces,_,_) in self.batches.items():
                if category=='cab-berths' or category.startswith(hidden_prefix):
                    continue
                start=len(points)
                points.extend(vertices)
                polygons.extend(tuple(start+i for i in f) for f in faces)
            return BVHTree.FromPolygons(points,polygons)
        current_tree=occluders('before-')
        prior_tree=occluders('repair-') if any(room.startswith('before-') for room,_ in self.batches) else current_tree
        rays=[]
        for i in range(12):
            r=sqrt((i+.5)/12)
            a=i*2.399963
            rays.append((r*cos(a),r*sin(a),sqrt(1-r*r)))
        surfaces={}
        for family,(metal,rough) in {'alloy':(.56,.41),'paint':(.13,.62),
                                     'textile':(0,.93),'coverlet':(0,.93),'hide':(.02,.66),'timber':(0,.71),
                                     'vinyl':(.04,.20),'field-coat':(.17,.54)}.items():
            mat=bpy.data.materials.new(family)
            mat.use_nodes=True
            bs=mat.node_tree.nodes.get('Principled BSDF')
            bs.inputs['Metallic'].default_value=metal
            bs.inputs['Roughness'].default_value=rough
            if family=='vinyl':
                bs.inputs['Alpha'].default_value=.42
            color=mat.node_tree.nodes.new('ShaderNodeVertexColor')
            color.layer_name='Tint'
            mat.node_tree.links.new(color.outputs['Color'],bs.inputs['Base Color'])
            surfaces[family]=mat
        for (room,family),(verts,faces,colors,smoothing) in self.batches.items():
            tree=prior_tree if room.startswith('before-') else current_tree
            name=room+'__'+family
            mesh=bpy.data.meshes.new(name)
            mesh.from_pydata(verts,[],faces)
            mesh.update()
            tint=mesh.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='POINT')
            for point,rgb in zip(tint.data,colors):
                point.color_srgb=(*rgb,1)
            uv=mesh.uv_layers.new(name='Metres')
            ao=mesh.uv_layers.new(name='Local occlusion')
            cache={}
            for f,smooth in zip(mesh.polygons,smoothing):
                f.use_smooth=smooth
                axis=max(range(3),key=lambda i:abs(f.normal[i]))
                u,v=((1,2),(0,2),(0,1))[axis]
                for index in f.loop_indices:
                    vi=mesh.loops[index].vertex_index
                    co=verts[vi]
                    # Keep metric projections in the normalized interval for meshopt.
                    # The viewer repeats its 42 cm surface tile across this ten-metre span.
                    uv.data[index].uv=((co[u]+5)/10,(co[v]+5)/10)
                    if room in ('airlock-checklist','repair-galley-note','repair-log','core-charge-note'):
                        uv.data[index].uv=((vi%9)/8,(vi//9)/4)
                    n=mesh.vertices[vi].normal if smooth else f.normal
                    key=(vi,tuple(round(k,2) for k in n))
                    if key not in cache:
                        tangent=n.orthogonal().normalized()
                        bitangent=n.cross(tangent)
                        origin=Vector(co)+n*.007
                        blocked=0
                        for x,y,z in rays:
                            hit=tree.ray_cast(origin,x*tangent+y*bitangent+z*n,.40)[3]
                            if hit is not None:
                                blocked+=1-hit/.40
                        cache[key]=max(.30,1-.88*blocked/len(rays))
                    ao.data[index].uv=(cache[key],.5)
            obj=bpy.data.objects.new(name,mesh)
            bpy.context.collection.objects.link(obj)
            obj.data.materials.append(surfaces[family])


bpy.ops.wm.read_factory_settings(use_empty=True)
stores = sys.argv[sys.argv.index('--six-stores')+1] if '--six-stores' in sys.argv else None
kit=Fittings(field_finishes='--port-bay' in sys.argv or bool(stores))
radio_fit='--radio-fit' in sys.argv
compact='--compact-radio' in sys.argv
forward='--forward-radio' in sys.argv
port_bay='--port-bay' in sys.argv
if stores:
    if stores not in ('airlock','mess','bunk','wash'):
        raise ValueError('Unknown stowage compartment')
    runpy.run_path(str(ROOT/'scripts/six-month-stores.py'))['build'](kit)
    if stores=='airlock':
        kit.category('six-stores-airlock')
        kit.box('Salvaged tool board',(4.128,.814,1.711),(.017,.433,.158),'wood',.003)
        for y,z in ((.696,1.672),(.959,1.714)):
            kit.box('Retaining web',(4.086,y,z),(.010,.022,.061),'linen',.003)
            for side in (-1,1):
                kit.box('Webbing return',(4.106,y,z+side*.028),(.039,.022,.007),'linen')
    kit.batches={key:value for key,value in kit.batches.items() if key[0]=='six-stores-'+stores}
elif port_bay:
    runpy.run_path(str(ROOT/'scripts/port-bay.py'))['build'](kit)
elif compact or forward:
    runpy.run_path(str(ROOT/'scripts/period-shell.py'))['build'](kit,radio_fit=True,compact=compact,forward=forward)
    for key in list(kit.batches):
        if key[0] not in ('partitions','wet-door','wash-door','galley-infill','galley-folded'):
            del kit.batches[key]
    if forward:
        kit.category('radio-shelf')
        runpy.run_path(str(ROOT/'scripts/period-living.py'))['radio_shelf'](kit)
        for x in (-1.321,-.44):
            kit.box('Shelf fixing pad',(x,1.275,-1.91),(.046,.205,.027),'paint',.002)
        # Splice plates bridge the two vertical door seals from inside. The
        # original leaf, handle, glazing and exterior skin stay in the hull.
        kit.category('sealed-door')
        for x in (-1.985-.452,-1.985+.452):
            for y in (.40,1.71):
                kit.box('Compression strap',(x,y,-1.891),(.144,.038,.011),'trim',.003)
                for dx in (-.051,.051):
                    kit.box('Packing shim',(x+dx,y,-1.907),(.036,.033,.022),'paint',.002)
                    kit.rod('Hex bolt',(x+dx,y,-1.887),(x+dx,y,-1.877),.011,'steel',6)
    else:
        runpy.run_path(str(ROOT/'scripts/compact-radio.py'))['build'](kit)
elif radio_fit:
    for module in ['shell','service']:
        runpy.run_path(str(ROOT/'scripts'/f'period-{module}.py'))['build'](kit,radio_fit=True)
    kit.batches={key:value for key,value in kit.batches.items()
                 if key[0]=='partitions' or key[0] in ('fit-cooker','fit-shelf','fit-sink','fit-drainer')}
    # Transform the retained fittings before baking. Blender's second axis
    # points towards starboard and its third axis measures height above deck.
    for (room,_),(points,_,_,_) in kit.batches.items():
        if room=='fit-cooker':
            points[:]=[(2.065+y-1.62,.91-x+.79,h) for x,y,h in points]
        elif room in ('fit-sink','fit-drainer'):
            shift=-.46 if room=='fit-sink' else .60
            points[:]=[(x+shift,y,h) for x,y,h in points]
else:
    for module in ['shell','cab','living','service']:
        runpy.run_path(str(ROOT/'scripts'/f'period-{module}.py'))['build'](kit)
kit.finish()
with TemporaryDirectory() as temp:
    raw=Path(temp)/'period.glb'
    bpy.ops.export_scene.gltf(filepath=str(raw),export_animations=False,export_yup=True,
                              export_vertex_color='MATERIAL',export_normals=True)
    run(['node',str(ROOT/'scripts/period-occlusion.mjs'),str(raw)],check=True)
    target=next((name for enabled,name in [(port_bay,'port-bay'),(forward,'forward-radio'),(compact,'compact-radio'),
                (radio_fit,'radio-fit')] if enabled),'expedition-period')
    out = ROOT/'public/models'/('salvage/stores-'+stores+'.glb' if stores else target+'.glb')
    run(['node',str(ROOT/'node_modules/@gltf-transform/cli/bin/cli.js'),'meshopt',str(raw),
         str(out),'--level','high'],check=True)

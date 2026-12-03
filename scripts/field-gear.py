"""Additional licensed scenery for the six-month cabin, in deck-relative metres."""
import json
import math
import struct
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np
from mathutils import Matrix, Vector


def turn(degrees, axis):
    return Matrix.Rotation(math.radians(degrees), 3, axis)


FITS = {
    'rifle':   (turn(90,'X'), (.064,1.046,.184), (2.478,.747,1.681)),
    'mask':    (turn(90,'Y'), (.101,.346,.215), (2.495,1.461,1.089)),
    'diesel':  (turn(90,'Y'), (.172,.411,.226), (2.520,.014,1.776)),
    'boots':   (Matrix.Identity(3), (.296,.294,.119), (3.854,.022,1.586)),
    'case':    (Matrix.Identity(3), (.303,.115,.820), (-1.867,1.593,.475)),
    'holster': (turn(-90,'Y'), (.067,.207,.175), (-1.604,.830,1.454)),
    # Hang the band in the plane of the cab liner with the lamp below the peg.
    'headlamp': (turn(24,'X') @ Matrix(((0,0,1),(-1,0,0),(0,-1,0))),
                 (.157,.226,.082), (-2.893,.971,1.857)),
    'thermos': (turn(-70,'Y'), (.130,.286,.110), (1.372,.777,.65)),
    'recorder': (Matrix.Identity(3), (.143,.057,.250), (-.542,1.219,-1.771)),
}


def mapped_material(title, pixels, normal_pixels=None):
    material = bpy.data.materials.new(title)
    material.use_nodes = True
    shader = material.node_tree.nodes.get('Principled BSDF')
    for channel, rgba in [('Base Color',pixels),('Normal',normal_pixels)]:
        if rgba is None:
            continue
        height,width,_=rgba.shape
        image=bpy.data.images.new(title+' '+channel,width,height,alpha=False)
        image.colorspace_settings.name='Non-Color' if channel=='Normal' else 'sRGB'
        image.pixels.foreach_set(np.ascontiguousarray(rgba,dtype=np.float32).ravel())
        image.pack()
        node=material.node_tree.nodes.new('ShaderNodeTexImage')
        node.image=image
        output=node.outputs['Color']
        if channel=='Normal':
            normal=material.node_tree.nodes.new('ShaderNodeNormalMap')
            material.node_tree.links.new(output,normal.inputs['Color'])
            output=normal.outputs['Normal']
        material.node_tree.links.new(output,shader.inputs[channel])
    return material


def case_atlas(parts):
    """Give the two shells a quadrant each and the molded fittings smaller tiles."""
    source=Path(__file__).resolve().parents[1]/'art/sources/field/case.glb'
    glb=source.read_bytes()
    length=struct.unpack_from('<I',glb,12)[0]
    doc=json.loads(glb[20:20+length])
    binary=memoryview(glb)[28+length:]
    materials={m['name']:m for m in doc['materials']}
    color=np.ones((512,512,4),np.float32)
    normal=np.ones_like(color)
    normal[:,:,:3]=(.5,.5,1)
    small=0
    with TemporaryDirectory() as temp:
        for obj in parts:
            slot=obj.data.materials[0].name
            mat=materials[slot]
            source_pbr=mat['extensions']['KHR_materials_pbrSpecularGlossiness']
            if slot in ('top__UVGrid','bottom__UVGrid'):
                x,y,w=(0 if slot.startswith('top') else 256),256,256
            else:
                x,y,w=(small%4)*128,(small//4)*128,128
                small+=1
            for atlas,tex in [(color,source_pbr['diffuseTexture']), (normal,mat.get('normalTexture'))]:
                if not tex:
                    continue
                img=doc['images'][doc['textures'][tex['index']]['source']]
                view=doc['bufferViews'][img['bufferView']]
                offset=view.get('byteOffset',0)
                path=Path(temp)/(str(tex['index'])+('.png' if img['mimeType']=='image/png' else '.jpg'))
                path.write_bytes(binary[offset:offset+view['byteLength']])
                image=bpy.data.images.load(str(path))
                if atlas is normal:
                    image.colorspace_settings.name='Non-Color'
                image.scale(w,w)
                data=np.empty(w*w*4,np.float32)
                image.pixels.foreach_get(data)
                tile=data.reshape((w,w,4))
                if atlas is color:
                    tile[:,:,:3]*=source_pbr.get('diffuseFactor',[1,1,1,1])[:3]
                atlas[y:y+w,x:x+w]=tile
                bpy.data.images.remove(image)
            for loop in obj.data.uv_layers.active.data:
                loop.uv=((x+w*loop.uv.x)/512,(y+w*loop.uv.y)/512)
    mat=mapped_material('Closed case atlas',color,normal)
    for obj in parts:
        obj.data.materials[0]=mat


def mask_palette(parts):
    # Five original material assignments share one narrow palette texture.
    swatches={'yelow_plastic':(.32,.29,.20), '03_-_black_plastic':(.10,.11,.09),
              '05_-_red_isol':(.37,.18,.10), '07_-_black_resina':(.16,.16,.14),
              'gray_resina':(.32,.31,.25)}
    atlas=np.ones((8,8*len(swatches),4),np.float32)
    for i,srgb in enumerate(swatches.values()):
        atlas[:,8*i:8*i+8,:3]=np.power((np.array(srgb)+.055)/1.055,2.4)
    mat=mapped_material('Respirator rubber and webbing',atlas)
    for obj in parts:
        idx=list(swatches).index(obj.data.materials[0].name)
        uv=obj.data.uv_layers.active or obj.data.uv_layers.new(name='Palette')
        for loop in uv.data:
            loop.uv=((idx+.5)/len(swatches),.5)
        obj.data.materials[0]=mat


def post_fit(key, parts):
    if key=='case':
        case_atlas(parts)
    if key=='mask':
        mask_palette(parts)
    # The rack models have split hard edges. Remove coplanar tessellation in
    # the individual imported pieces before meshopt encounters those seams.
    if key in ('mask','rifle'):
        for obj in parts:
            if len(obj.data.polygons)<32:
                continue
            bpy.context.view_layer.objects.active=obj
            modifier=obj.modifiers.new('Display silhouette','DECIMATE')
            modifier.ratio=.45 if key=='mask' else .50
            bpy.ops.object.modifier_apply(modifier=modifier.name)
    if key=='boots':
        # The leather upper crosses the tile boundary by three thousandths of
        # the image. Clamp that edge texel so meshopt can quantize its UVs.
        for obj in parts:
            for loop in obj.data.uv_layers.active.data:
                loop.uv.x=max(0,loop.uv.x)
    if key not in ('diesel','boots'):
        return
    # Translate the companion can. Mirror the other boot across the pair and
    # stagger its toe on the grate, keeping both soles at the same elevation.
    transform=(Matrix.Translation((.232,0,0)) if key=='diesel' else
               Matrix.Translation((.025,-(1.586+1.754),0)) @
               Matrix.Diagonal(Vector((1,-1,1,1))))
    for obj in parts:
        copy=obj.copy()
        copy.data=obj.data.copy()
        copy.data.transform(transform)
        if key=='boots':
            copy.data.flip_normals()
        bpy.context.collection.objects.link(copy)
        copy.select_set(True)


def mounts(b):
    b.category('six-mounts')
    # Recorder tray hangs beneath the original bookshelf. It clears the slate,
    # cameras and books above, the framed print and switch below.
    b.box('Folded recorder shelf',(-.542,1.212,-1.772),(.178,.013,.281),'trim',.004)
    for x in (-.617,-.467):
        b.box('Tray upstand',(x,1.284,-1.903),(.017,.153,.015),'steel',.003)
        b.rod('Tray brace',(x,1.338,-1.898),(x,1.213,-1.647),.004,'steel',8)
    # A bent peg takes the strap alongside the driver's existing tool board.
    b.box('Headlamp hook plate',(-2.893,1.191,1.906),(.049,.056,.015),'trim',.004)
    b.rod('Headlamp peg',(-2.893,1.187,1.899),(-2.893,1.187,1.849),.006,'steel',8)
    b.rod('Bent lip',(-2.893,1.187,1.849),(-2.893,1.199,1.846),.006,'steel',8)
    # The long upper case is lashed separately to the original transit crate.
    for z in (.21,.74):
        b.box('Webbing over long case',(-1.867,1.709,z),(.295,.006,.026),'webbing',.002)
        for sign in (-1,1):
            x=-1.867+sign*.149
            b.box('Case lashing',(x,1.652,z),(.006,.110,.026),'webbing',.002)
            b.rod('Tie to lower case',(x,1.598,z),(-1.867+sign*.230,1.589,z),.007,'webbing',8)
        b.box('Case strap buckle',(-2.019,1.644,z),(.009,.031,.034),'brass',.003)

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, flatten, join, meshopt, prune, simplifyPrimitive, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [input, output] = process.argv.slice(2);
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

function sleeveArtwork() {
  const inks = [
    ['OLIVE OIL','COLD PRESSED','#e1ca85','#44563e','#846532','250 ml'],
    ['CUMIN','GROUND SEED','#e4c79d','#895837','#8c4639','38 g'],
    ['CHILE','CRUSHED RED','#d7b192','#943e32','#572f29','42 g'],
    ['PEPPER','BLACK · WHOLE','#d5c9a6','#40504b','#50443a','31 g'],
    ['TOMATOES','DICED • IN JUICE','#d9ab7c','#a34b38','#5c6e4b','320 g'],
    ['FLOUR','ALL PURPOSE','#e3dabc','#476167','#a77a4f','400 g'],
    ['BLACK TEA','LOOSE LEAF','#c2c59b','#536557','#96774d','85 g'],
    ['SWEET CORN','WHOLE KERNEL','#d5b566','#5e7350','#95613a','250 g'],
  ];
  const rows=inks.map(([name,sub,paper,ink,accent,weight],i)=>{
    const x=(i%2)*512, y=Math.floor(i/2)*128;
    const beans=Array.from({length:5},(_,j)=>
      `<ellipse cx="${206+j*6}" cy="${40-Math.sin(j*.7)*3}" rx="3" ry="6" transform="rotate(${-43+j*12} ${206+j*6} 37)" fill="${accent}"/>`).join('');
    const tiny=Array.from({length:8},(_,j)=>
      `<path d="M 22 ${38+j*6} h ${43-(j%3)*7} M 447 ${38+j*6} h ${39-(j%4)*6}" stroke="${ink}" opacity=".60"/>`).join('');
    return `<g transform="translate(${x},${y})"><rect width="512" height="128" fill="${paper}"/>
      <path d="M0 9 H512 M0 118 H512" stroke="${ink}" stroke-width="6"/>
      <path d="M0 17 H512 M0 110 H512" stroke="${accent}" stroke-width="1.6"/>
      <rect x="132" y="18" width="248" height="91" rx="19" fill="${ink}"/>
      <rect x="138" y="23" width="236" height="81" rx="14" fill="${paper}" stroke="${accent}" stroke-width="2"/>
      ${beans}<text x="271" y="43" font-family="Georgia" font-size="12" text-anchor="middle" fill="${ink}">PANTRY</text>
      <text x="256" y="73" font-family="Georgia" font-size="${name.length>8?24:30}" font-weight="bold" text-anchor="middle" fill="${ink}">${name}</text>
      <text x="256" y="90" font-family="Arial" font-size="10" letter-spacing="1.6" text-anchor="middle" fill="${ink}">${sub}</text>
      <text x="96" y="79" fill="${ink}" font-family="Georgia" font-size="13" text-anchor="middle">${weight}</text>
      ${tiny}</g>`;
  });
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512">${rows.join('')}</svg>`);
}
for (const phone of [false, true]) {
  const doc = await io.read(input);
  const root = doc.getRoot();
  const pot = root.listMaterials().find(m => m.getName() === 'camping_pot_1');
  const kettle = root.listMaterials().find(m => m.getName() === 'camping_kettle_1');
  const labels = root.listMaterials().find(m => m.getName() === 'printed pantry sleeves');
  const wood = root.listMaterials().find(m => m.getName() === 'timber');
  const size = phone ? 256 : 1024;
  const strip = size / 4;
  const artwork=await sharp(sleeveArtwork()).resize(phone ? 640 : 1024).webp({quality:80}).toBuffer();
  labels.getBaseColorTexture().setImage(artwork).setMimeType('image/webp').setName('Printed provision wrappers');
  // An old copper wash differentiates the kettle from the grey aluminium
  // saucepan while retaining the source dents, soot and tarnish.
  kettle.setBaseColorFactor([1,.53,.26,1]);
  kettle.setMetallicFactor(.59);
  kettle.setRoughnessFactor(.84);
  const kettleColor=kettle.getBaseColorTexture();
  kettleColor.setImage(await sharp(kettleColor.getImage()).resize(phone ? 256 : 768)
    .webp({quality:phone?67:65,effort:6}).toBuffer()).setMimeType('image/webp');
  const color = pot.getBaseColorTexture();
  const potPixels = await sharp(color.getImage()).resize(size, size - strip, {fit:'fill'}).png().toBuffer();
  const grain = sharp(wood.getBaseColorTexture().getImage());
  const {width, height} = await grain.metadata();
  const woodPixels = await grain.extract({left:0,top:Math.floor(height*.36),width,height:Math.floor(height/4)})
    .resize(size,strip,{fit:'fill'}).png().toBuffer();
  const atlas = await sharp({create:{width:size,height:size,channels:3,background:'#886e53'}})
    .composite([{input:potPixels,left:0,top:0},{input:woodPixels,left:0,top:size-strip}])
    .webp({quality:phone ? 66 : 61, effort:6}).toBuffer();
  color.setImage(atlas).setMimeType('image/webp').setName('Cookpot and salvaged oak');
  wood.setBaseColorTexture(color);
  doc.createExtension(EXTTextureWebP).setRequired(true);

  for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
    const mat = prim.getMaterial();
    if (!mat.getNormalTexture()) prim.setAttribute('TANGENT',null);
    const ao = prim.getAttribute('TEXCOORD_1');
    // The second authored UV encodes a single accessibility sample per corner.
    // Bake this into the vertex tint before welding coplanar sketch geometry.
    const tint = prim.getAttribute('COLOR_0');
    if (ao && tint) {
      const value = [];
      for (let i=0; i<tint.getCount(); i++) {
        tint.getElement(i,value);
        const shade = .57 + .43 * Math.round(ao.getElement(i,[])[0]*12)/12;
        for (let ch=0; ch<3; ch++) value[ch] *= shade;
        tint.setElement(i,value);
      }
    }
    prim.setAttribute('TEXCOORD_1',null);
    const uv = prim.getAttribute('TEXCOORD_0');
    if (mat === pot) {
      const remapped = uv.clone();
      for (let i=0; i<uv.getCount(); i++) {
        const [u,v] = uv.getElement(i,[]);
        remapped.setElement(i,[u, Math.max(.0005,Math.min(.9995,v))*.75]);
      }
      prim.setAttribute('TEXCOORD_1',remapped);
      pot.getBaseColorTextureInfo().setTexCoord(1);
    } else if (mat === wood) {
      // Fit each connected plank into a single grain strip without wrapping
      // across the pot texture. Source coordinates and axis projection are metres.
      for (let i=0; i<uv.getCount(); i++) {
        const [u,v] = uv.getElement(i,[]);
        uv.setElement(i,[u,.76+.22*(.5+.5*Math.sin(v*3.2))]);
      }
    } else if (mat !== kettle && mat !== labels) {
      prim.setAttribute('TEXCOORD_0',null);
    }
  }
  for (const tex of new Set([pot.getNormalTexture(),pot.getMetallicRoughnessTexture(),pot.getOcclusionTexture(),kettle.getNormalTexture(),kettle.getMetallicRoughnessTexture(),kettle.getOcclusionTexture()])) {
    if (!tex) continue;
    tex.setImage(await sharp(tex.getImage()).resize(phone ? 128 : 320).webp({quality:73,effort:6}).toBuffer());
    tex.setMimeType('image/webp');
  }
  // A shared material can span the whole room. Reducing it after joining
  // used the room's scale for millimetre-wide lid seams and printed letters.
  await doc.transform(flatten(), weld());
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      if (mesh.getName().startsWith('real-pantry__') || prim.getMaterial() === labels) continue;
      simplifyPrimitive(prim, {simplifier: MeshoptSimplifier,
        ratio: phone ? .30 : .59, error: phone ? .006 : .002});
    }
  }
  await doc.transform(join(), dedup(), prune(), meshopt({encoder: MeshoptEncoder, level: 'high',
    quantizePosition: 16, quantizeNormal: 10, quantizeColor: 8, quantizeTexcoord: 13}));
  await io.write(output + (phone ? '/galley-phone.glb' : '/galley.glb'),doc);
}

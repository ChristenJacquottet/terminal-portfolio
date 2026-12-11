import * as T from 'three';
const originalMats = new WeakMap<T.Material, Map<string, T.MeshStandardMaterial>>();
export function cabinSwatches(image: HTMLImageElement, anisotropy: number) {
  const half = image.width / 2;
  const tiles: Record<string, T.Texture> = {};
  for (const [finish, col, row] of [
    ['paint', 0, 0],
    ['textile', 1, 0],
    ['coverlet', 1, 0],
    ['timber', 0, 1],
    ['hide', 1, 1],
  ] as const) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 256;
    const ctx = tile.getContext('2d')!;
    ctx.drawImage(image, col * half + 4, row * half + 4, half - 8, half - 8, 0, 0, 256, 256);
    if (finish === 'coverlet') {
      // Two-tone stepped woven motif; the yarn texture below carries across the folds.
      ctx.lineWidth = 2.3;
      ctx.strokeStyle = 'rgba(81,59,45,.77)';
      for (let y = -32; y <= 256; y += 32)
        for (let x = -32; x <= 256; x += 32) {
          const left = x + ((y / 32) % 2) * 16;
          ctx.beginPath();
          ctx.moveTo(left, y + 12);
          ctx.lineTo(left + 8, y + 12);
          ctx.lineTo(left + 8, y + 4);
          ctx.lineTo(left + 24, y + 4);
          ctx.lineTo(left + 24, y + 20);
          ctx.lineTo(left + 16, y + 20);
          ctx.lineTo(left + 16, y + 12);
          ctx.stroke();
        }
    }
    const map = new T.CanvasTexture(tile);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.setScalar(10 / 0.42);
    map.offset.setScalar(-5 / 0.42);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = Math.min(4, anisotropy);
    tiles[finish] = map;
  }
  return tiles;
}
export function applySurfaces(root: T.Group, tiles: Record<string, T.Texture>, anisotropy = 4) {
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const source = o.material as T.MeshStandardMaterial,
      room = o.name.split('__')[0];
    let rooms = originalMats.get(source);
    if (!rooms) {
      rooms = new Map();
      originalMats.set(source, rooms);
    }
    let mat = rooms.get(room);
    if (!mat) {
      mat = source.clone();
      mat.clipShadows = true;
      mat.side = T.DoubleSide;
      if (source.name === 'vinyl') {
        mat.side = T.FrontSide;
        mat.depthWrite = false;
      }
      if (room === 'reading-bulb') {
        mat.emissive.setHex(0xffc77d);
        mat.emissiveIntensity = 1.1;
      }
      if (source.name === 'Highway paper' && mat.map) {
        mat.color.setRGB(0.71, 0.66, 0.53);
        mat.map.anisotropy = Math.min(8, anisotropy);
      }
      const surface = tiles[source.name === 'field-coat' ? 'paint' : source.name];
      if (surface) {
        mat.map = surface;
        mat.bumpMap = surface;
        mat.bumpScale = source.name === 'textile' ? 0.0017 : 0.0008;
      }
      rooms.set(room, mat);
    }
    o.material = mat;
    // These shallow decals and cable clips sit directly on their backing surfaces.
    o.castShadow = !['repair-log', 'repair-wiring', 'repair-port', 'repair-starboard'].includes(room);
    o.receiveShadow = true;
  });
}

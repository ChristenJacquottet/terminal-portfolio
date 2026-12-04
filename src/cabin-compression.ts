import { TextureLoader, type WebGLRenderer } from "three";
import type { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import type { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const packed = new Map([
  ["/models/bench.glb", "/cabin-gpu/bench.glb"],
  ["/models/fittings.glb", "/cabin-gpu/fittings.glb"],
  ["/models/realism/galley.glb", "/cabin-gpu/galley.glb"],
]);
let basis: KTX2Loader | undefined;

let startup: Promise<KTX2Loader> | undefined;
const configured = new WeakSet<GLTFLoader>();

export function prefetchTranscoder() {
  return (startup ??= import("three/examples/jsm/loaders/KTX2Loader.js")
    .then(async ({ KTX2Loader }) => {
      const loader = new KTX2Loader()
        .setTranscoderPath("/cabin-gpu/")
        .setWorkerLimit(3);
      await loader.init();
      return loader;
    })
    .catch((error) => {
      startup = undefined;
      throw error;
    }));
}

export async function prepareCabinGPU(renderer: WebGLRenderer) {
  try {
    basis = (await prefetchTranscoder()).detectSupport(renderer);
  } catch (error) {
    console.warn("Using original cabin textures", error);
  }
}

const connection = (
  navigator as Navigator & {
    connection?: {
      saveData?: boolean;
      effectiveType?: string;
    };
  }
).connection;
const limited =
  connection &&
  (connection.saveData ||
    ["slow-2g", "2g", "3g"].includes(connection.effectiveType ?? ""));

export function packedModel(url: string) {
  const model = packed.get(url);
  // The existing phone galley is already compact. Its full pack only pays off on broadband.
  if (!model || (limited && url === "/models/realism/galley.glb")) return url;
  return limited ? model.replace("/cabin-gpu/", "/cabin-gpu/lite/") : model;
}

export function usePackedModels(loader: GLTFLoader) {
  if (!basis || configured.has(loader)) return;
  configured.add(loader);
  loader.setKTX2Loader(basis);
  const load = loader.loadAsync.bind(loader);
  loader.loadAsync = async (url, progress) => {
    const packedUrl = packedModel(url);
    if (packedUrl !== url) {
      try {
        const result = await load(packedUrl, progress);
        // GLTFLoader can resolve a scene with null maps when a texture decoder fails.
        for (const [object, ref] of result.parser.associations) {
          if (ref.materials === undefined) continue;
          const m = result.parser.json.materials[ref.materials];
          const actual = object as import("three").MeshStandardMaterial;
          if (
            (m.pbrMetallicRoughness?.baseColorTexture && !actual.map) ||
            (m.normalTexture && !actual.normalMap) ||
            (m.pbrMetallicRoughness?.metallicRoughnessTexture &&
              !actual.roughnessMap)
          ) {
            throw new Error("Missing decoded material map: " + m.name);
          }
        }
        return result;
      } catch (err) {
        console.warn("Using original cabin model", url, err);
      }
    }
    return load(url, progress);
  };
}

export async function loadFieldMap(loader: TextureLoader, url: string) {
  if (basis && /-(normal|color|response)\.webp$/.test(url)) {
    try {
      return await basis.loadAsync(
        url.replace("/textures/", "/cabin-gpu/").replace(".webp", ".ktx2"),
      );
    } catch (err) {
      console.warn("Using original surface map", url, err);
    }
  }
  return loader.loadAsync(url);
}

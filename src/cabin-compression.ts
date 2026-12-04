import { packedModel } from "./cabin-packs";
import { bootBytes, bootWork, readOpeningFile, releaseOpeningFile } from "./cabin-boot";
import { Cache, TextureLoader, type WebGLRenderer } from "three";
import type { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import type { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

let basis: KTX2Loader | undefined;

let startup: Promise<KTX2Loader> | undefined;
const configured = new WeakSet<GLTFLoader>();

export function prefetchTranscoder() {
  return (startup ??= import("three/examples/jsm/loaders/KTX2Loader.js")
    .then(async ({ KTX2Loader }) => {
      const loader = new KTX2Loader()
        .setTranscoderPath("/cabin-gpu/")
        .setWorkerLimit(3);
      // init() uses FileLoader. Give it the same byte stream the terminal
      // already started, with the response type each Basis file expects.
      Cache.enabled = true;
      await Promise.all((["js", "wasm"] as const).map(async ext => {
        const url = "/cabin-gpu/basis_transcoder." + ext;
        const data = await readOpeningFile(ext === "js" ? "wrapper" : "basis",url,true);
        Cache.add("file:"+url,ext === "js" ? new TextDecoder().decode(data) : data);
        releaseOpeningFile(url);
      }));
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

export function usePackedModels(loader: GLTFLoader) {
  if (!basis || configured.has(loader)) return;
  configured.add(loader);
  loader.setKTX2Loader(basis);
  loader.register(parser => ({
    name: "DeskTextureTelemetry",
    beforeRoot() {
      if (!parser.json.scenes?.some((s: {name?:string}) => s.name === "super8")) return null;
      const count = parser.json.textures?.length ?? 0;
      const decoded = new Set<number>();
      const dependency = parser.getDependency.bind(parser);
      parser.getDependency = (type, index) => {
        const pending = dependency(type, index);
        if (type === "texture" && count) void pending.then(() => {
          if (decoded.has(index)) return;
          decoded.add(index);
          bootWork("decode", decoded.size / count, `UNPACK  desk textures  ${decoded.size} / ${count}`);
        }, () => {});
        return pending;
      };
      return null;
    },
  }));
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

export async function loadSkyMap(fallback:string) {
  if (basis) {
    try {
      const url="/cabin-gpu/prairie-sky.ktx2";
      let bytes=0;
      const sky=await basis.loadAsync(url, e => { bytes=e.loaded; bootBytes("sky",url,bytes,e.total); });
      bootBytes("sky",url,bytes,bytes,true);
      sky.repeat.y=2048/1056; sky.offset.y=1-sky.repeat.y;
      return sky;
    }
    catch (error) { console.warn("Sky texture fallback",error); }
  }
  const sky = await new TextureLoader().loadAsync(fallback);
  bootWork("sky",1,"VIDEO  prairie sky ready");
  return sky;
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

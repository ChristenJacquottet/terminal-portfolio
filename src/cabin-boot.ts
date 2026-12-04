import { packedModel } from "./cabin-packs";

declare const __CABIN_FILE_BYTES__: Record<string, number>;

// The percentage combines measured work of different kinds. Raw byte and item
// counts stay visible alongside it; elapsed time never advances the display.
const shares = {
  apple: .08, bench: .30, surfaces: .06, reflection: .02,
  basis: .065, wrapper: .005, liner: .055, sky: .015,
  decode: .16, assembly: .08, shaders: .08, upload: .07, light: .01,
} as const;
type Stage = keyof typeof shares;
type ReadStage = Exclude<Stage, "decode" | "assembly" | "shaders" | "upload" | "light">;
const work = new Map<Stage, number>();
const lines = new Map<Stage, string>();
const surfaces = new Map<string, number>();
const kibFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
let listener: (() => void) | undefined;

export function bootWork(stage: Stage, fraction: number, detail: string) {
  work.set(stage, Math.max(work.get(stage) ?? 0, Math.min(1, fraction)));
  lines.delete(stage);
  lines.set(stage, detail);
  listener?.();
}

export function openingSurfaces(urls: readonly string[]) {
  for (const url of urls) if (!surfaces.has(url)) surfaces.set(url, 0);
}

export function bootBytes(stage: ReadStage, url: string, loaded: number, total: number, done = false) {
  total = __CABIN_FILE_BYTES__[url] || total;
  let fraction = total ? Math.min(.999, loaded / total) : 0;
  if (done) fraction = 1;
  if (stage === "surfaces") {
    surfaces.set(url, loaded);
    let bytes = 0, expected = 0;
    for (const [file, count] of surfaces) {
      bytes += count;
      expected += __CABIN_FILE_BYTES__[file] || count;
    }
    fraction = expected ? bytes / expected : 0;
  }
  const denominator = total ? " / " + kibFormat.format(total / 1024) : "";
  bootWork(stage, fraction, `READ   ${url.split("/").pop()}  ${kibFormat.format(loaded / 1024)}${denominator} KiB`);
}

/** Count response-body bytes before the image decoder or gzip reader consumes them. */
export function readBootResponse(response: Response, stage: ReadStage, url: string) {
  if (!response.body) return response;
  const total = Number(response.headers.get("content-length")) || 0;
  let loaded = 0;
  const counter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      loaded += chunk.byteLength;
      bootBytes(stage, url, loaded, total);
      controller.enqueue(chunk);
    },
    flush() { bootBytes(stage, url, loaded, loaded, true); },
  });
  return new Response(response.body.pipeThrough(counter), { headers: response.headers });
}

export function bootSnapshot() {
  let fraction = 0;
  for (const [stage, value] of work) fraction += shares[stage] * value;
  return { percent: Math.min(99, Math.floor(fraction * 100)), lines: [...lines.values()].slice(-3) };
}

export function watchBoot(fn?: () => void) { listener = fn; }
export function resetBoot() {
  // Downloads already in the shared cache remain valid for a failed exit's retry.
  for (const stage of ["decode", "assembly", "shaders", "upload", "light"] as const) work.delete(stage);
  lines.clear();
}

// A terminal-idle warmup and an exit in the middle of it join the same request.
const binaries = new Map<string, Promise<ArrayBuffer>>();
export function readOpeningFile(stage: ReadStage, url: string, lowPriority = false) {
  const pending = binaries.get(url);
  if (pending) return pending;
  const request = fetch(url, { priority: lowPriority ? "low" : "auto" } as RequestInit)
    .then(response => {
      if (!response.ok || response.headers.get("content-type")?.includes("text/html")) throw new Error("Missing " + url);
      return readBootResponse(response, stage, url).arrayBuffer();
    }).catch(err => {
      binaries.delete(url);
      throw err;
    });
  binaries.set(url, request);
  return request;
}

export function releaseOpeningFile(url: string) { binaries.delete(url); }

export function primeOpeningFiles() {
  const files = [
    ["apple", "/models/apple-ii.glb"],
    ["bench", packedModel("/models/bench.glb")],
    ["basis", "/cabin-gpu/basis_transcoder.wasm"],
    ["wrapper", "/cabin-gpu/basis_transcoder.js"],
  ] as const;
  for (const [stage, url] of files) void readOpeningFile(stage, url).catch(() => {});
}

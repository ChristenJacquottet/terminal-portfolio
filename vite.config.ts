import { statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const LAYOUT = fileURLToPath(new URL("./src/layout.json", import.meta.url));

/**
 * Dev only: the layout editor (`?edit`) saves the desk layout straight into src/layout.json.
 * Saving doesn't reload the page, so you can keep arranging.
 */
function layoutWriter(): Plugin {
  return {
    name: "desk-layout-writer",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__layout", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          return res.end();
        }
        let body = "";
        req.on("data", (chunk) => (body += chunk));
        req.on("end", () => {
          try {
            const layout = JSON.parse(body);
            if (typeof layout !== "object" || layout === null || Array.isArray(layout)) throw new Error("not a layout");
            writeFileSync(LAYOUT, `${JSON.stringify(layout, null, 2)}\n`);
            res.end("ok");
          } catch (err) {
            res.statusCode = 400;
            res.end(String(err));
          }
        });
      });
    },
    handleHotUpdate({ file }) {
      if (file === LAYOUT) return [];
    },
  };
}

// FileLoader counts decoded body bytes. Static hosts can omit Content-Length
// or report the compressed transfer length, so retain the actual payload sizes.
const openingFiles = [
  "models/apple-ii.glb", "models/playable/liner.glb",
  ...["bench.glb","lite/bench.glb","basis_transcoder.js","basis_transcoder.wasm","prairie-sky.ktx2"].map(f=>"cabin-gpu/"+f),
  ...["desk-dusk.bin","desk-studio.bin","world-map.webp","half/oak_nor_gl.webp","half/oak_rough.webp",
    "oak_diff.webp","half/oak_diff.webp","cabin-surfaces.webp","half/cabin-surfaces.webp"].map(f=>"textures/"+f),
];
const openingBytes = Object.fromEntries(openingFiles.map(file=>[
  "/"+file, statSync(new URL("./public/"+file,import.meta.url)).size,
]));

export default defineConfig({
  define: { __CABIN_FILE_BYTES__: JSON.stringify(openingBytes) },
  plugins: [layoutWriter()],
  // The desk chunk is mostly three.js. It never blocks the terminal: it's prefetched at low priority
  // after the page loads and only runs on `exit`, so its size is a budget, not a warning.
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: { terminal: fileURLToPath(new URL('./index.html', import.meta.url)),
      period: fileURLToPath(new URL('./period.html', import.meta.url)),
      expedition: fileURLToPath(new URL('./expedition.html', import.meta.url)) } },
  },
});

// Local, read-only mount. Nothing under review/ is copied into the Vite build.
import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { pipeline } from "node:stream";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = fileURLToPath(new URL("../", import.meta.url));
const { values } = parseArgs({ options: {
  host: { type: "string", default: "0.0.0.0" },
  port: { type: "string", default: "4173" },
} });
if (!existsSync(join(root, "dist/index.html"))) throw Error("Run npm run build first.");
const types = {
  html: "text/html; charset=utf-8", css: "text/css", js: "text/javascript",
  md: "text/plain; charset=utf-8", txt: "text/plain; charset=utf-8", json: "application/json",
  jpg: "image/jpeg", webp: "image/webp", mp4: "video/mp4", mp3: "audio/mpeg",
  wasm: "application/wasm", glb: "model/gltf-binary", ktx2: "image/ktx2", zip: "application/zip",
};

function read(path) {
  return JSON.parse(readFileSync(join(root, path), "utf8"));
}

function board() {
  const data = read("review/board.json");
  try {
    const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    data.pr.head = git("rev-parse", "HEAD");
    data.pr.branch = git("branch", "--show-current") || data.pr.branch;
  } catch { /* A copied build can still use the reviewed revision in the manifest. */ }
  return data;
}

// One byte range per stream, including open-ended and suffix requests.
// Ignore multi-range requests and serve the complete representation.
function file(req, res, path) {
  const stat = statSync(path);
  if (!stat.isFile()) return res.writeHead(404).end();
  const size = stat.size;
  res.setHeader("Content-Type", types[extname(path).slice(1)] || "application/octet-stream");
  res.setHeader("Accept-Ranges", "bytes");
  const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
  let start = 0, end = size - 1;
  if (match) {
    start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
    if (start > end) return res.writeHead(416, { "Content-Range": "bytes */" + size }).end();
    res.setHeader("Content-Range", "bytes " + start + "-" + end + "/" + size);
    res.statusCode = 206;
  }
  res.setHeader("Content-Length", end - start + 1);
  if (!size || req.method === "HEAD") return res.end();
  pipeline(createReadStream(path, { start, end }), res, () => {}); // close on cancelled seeks
}

const server = createServer((req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (!["GET", "HEAD"].includes(req.method)) return res.writeHead(405, { Allow: "GET, HEAD" }).end();
  try {
    let path = decodeURIComponent(req.url.split("?")[0]);
    // Also reject Windows separators, drive letters, alternate data streams and trailing dots.
    if (!path.startsWith("/") || /[\\:\0]/.test(path) || path.split("/").some(s => /^[.]|[. ]$/.test(s)))
      return res.writeHead(400).end();
    if (path === "/review.html" || path === "/review")
      return res.writeHead(302, { Location: "/review/" }).end();
    if (path.endsWith("/")) path += "index.html";
    if (path === "/review/board.json" || path === "/review/media/manifest.json") {
      let data;
      if (path === "/review/board.json") data = board();
      else {
        data = existsSync(join(root, path)) ? read(path) : { clips: [] };
        data.clips = data.clips.filter(({ id }) => /^[\w-]+$/.test(id) &&
          [".mp4", ".jpg"].every(ext => existsSync(join(root, "review/media", id + ext))));
      }
      return res.writeHead(200, { "Content-Type": types.json, "Cache-Control": "no-store" }).end(JSON.stringify(data));
    }
    if (path === "/review/proposal.md") return file(req, res, join(root, "docs/astra-6.3-proposal.md"));
    if (path.startsWith("/review/")) {
      if (!/^\/review\/(index\.html|review\.(css|js)|media\/[\w-]+\.(jpg|mp4))$/.test(path))
        return res.writeHead(404).end();
      return file(req, res, join(root, path));
    }
    file(req, res, join(root, "dist", path));
  } catch (error) {
    const missing = ["ENOENT", "ENOTDIR"].includes(error.code);
    if (!missing && !(error instanceof URIError)) console.error(error);
    res.writeHead(missing ? 404 : error instanceof URIError ? 400 : 500).end();
  }
});
server.on("error", error => {
  if (error.code !== "EADDRINUSE") throw error;
  console.error("Port " + values.port + " is in use. Choose a free port with npm run review -- --port 4174.");
  process.exitCode = 1;
});
server.listen(Number(values.port), values.host, () => {
  console.log("http://" + values.host + ":" + server.address().port + "/review/");
});

import { compactTouch } from "./device";

const packed = new Map([
  ["/models/boarding-hull.glb", "/cabin-gpu/boarding-hull.glb"],
  ["/models/bench.glb", "/cabin-gpu/bench.glb"],
  ["/models/fittings.glb", "/cabin-gpu/fittings.glb"],
  ["/models/realism/galley-phone.glb", "/cabin-gpu/lite/galley-phone.glb"],
  ["/models/realism/galley.glb", "/cabin-gpu/galley.glb"],
]);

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
  if (!model) return url;
  if (model.includes("/lite/")) return model;
  if ((limited || compactTouch()) && url.endsWith("/galley.glb")) return "/cabin-gpu/lite/galley-phone.glb";
  return limited || compactTouch() ? model.replace("/cabin-gpu/", "/cabin-gpu/lite/") : model;
}

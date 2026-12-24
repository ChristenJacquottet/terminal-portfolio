"""Check the playable desk against its physical supports, navigator seat and galley.

Start Vite, then run:
    python scripts/audit-radio-desk.py http://localhost:5173 --csv desk-bounds.csv

Requires Python Playwright with Chromium and Blender on PATH. --chromium and
--blender accept existing executables. All distances use the vehicle's local axes.
"""
import argparse
import base64
import csv
import json
from pathlib import Path
import subprocess
import sys
import tempfile


def capture(origin, chromium):
    from playwright.sync_api import sync_playwright

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=chromium)
        page = browser.new_page(reduced_motion="reduce")
        page.goto(origin.rstrip("/") + "/#exit")
        page.wait_for_function("window.__desk?.scene.getObjectByName('watch-recorder') && __desk.idle()", timeout=90000)
        return page.evaluate("""async () => {
          const {scene, api, three} = window.__desk;
          const deck = scene.getObjectByName('Solo winter cabin');
          scene.updateMatrixWorld(true);
          const meshes = {};
          const encode = array => {
            const bytes = new Uint8Array(array.buffer);
            let data = '';
            for (let i = 0; i < bytes.length; i += 8192)
              data += String.fromCharCode(...bytes.subarray(i, i + 8192));
            return btoa(data);
          };
          function collect(name, root) {
            const vertices = [], indices = [], point = new three.Vector3();
            root.traverseVisible(mesh => {
              if (!mesh.isMesh || mesh.userData.backdrop || mesh.material.colorWrite === false ||
                  mesh.material.opacity === 0 || (mesh.geometry.type === 'PlaneGeometry' && mesh.material.transparent)) return;
              const {attributes, index} = mesh.geometry;
              const offset = vertices.length / 3;
              for (let i = 0; i < attributes.position.count; i++) {
                point.fromBufferAttribute(attributes.position, i).applyMatrix4(mesh.matrixWorld).sub(deck.position);
                vertices.push(point.x, point.y, point.z);
              }
              for (let i = 0; i < (index?.count ?? attributes.position.count); i++)
                indices.push(offset + (index ? index.getX(i) : i));
            });
            if (vertices.length) meshes[name] = [encode(new Float32Array(vertices)), encode(new Uint32Array(indices))];
          }
          for (const [name, object] of api().props) collect(name, object);
          for (const name of ['Oak desk', 'Cutting mat', 'Cable board hooks', 'Radio switch and mountings'])
            collect(name, scene.getObjectByName(name));
          deck.traverseVisible(mesh => {
            if (mesh.isMesh && mesh.name.includes('__')) collect(mesh.name, mesh);
          });
          // The navigator and the cab furnishings normally stream only on approach.
          const {cabinLoader} = await import('/src/cabin.ts');
          const cab = (await cabinLoader.loadAsync('/models/playable/wheelhouse.glb')).scene;
          cab.position.copy(deck.position);
          cab.updateMatrixWorld(true);
          collect('Wheelhouse', cab);
          return {meshes, props: [...api().props].filter(([,o]) => o.visible).map(([n]) => n)};
        }""")


SUPPORTS = {
    "Oak desk|Cutting mat": "mug floppies notebook cube bitcoin crawler avocados voicestrip pantrymap lamp globe super8 duck cassette mix-1 mix-2 phone answering pens eraser camera plant clapper breadboard multimeter joystick headphones ball",
    "notebook": "spectacles pencil",
    "side-starboard__paint|side-starboard__alloy": "worldmap pennant corkboard clock frame",
    "corkboard": "converter",
    "partitions__paint|partitions__timber": "shelf pegboard",
    "radio-shelf__timber": "books shortwave-receiver diploma kiev ivy",
    "Cable board hooks": "tape cableloop rule",
    "shelf": "pixelart mortarboard",
    "suitcase": "rugby",
    "deck__alloy|deck__paint": "suitcase skateboard monstera chair rack",
    "rack": "crt switch nas c64 patchleads server drawers soldering ups drives powerstrip",
    "server": "macbook thinkpad",
    "nas": "picluster",
    "drawers": "spool",
    "Radio switch and mountings": "racquet",
    "six-mounts__alloy": "watch-recorder",
}


def verify(source, destination):
    import numpy as np
    from mathutils.bvhtree import BVHTree

    data = json.loads(Path(source).read_text())
    trees, vertices = {}, {}
    for name, (positions, indices) in data["meshes"].items():
        vertices[name] = np.frombuffer(base64.b64decode(positions), dtype=np.float32).reshape(-1, 3)
        faces = np.frombuffer(base64.b64decode(indices), dtype=np.uint32).reshape(-1, 3)
        trees[name] = BVHTree.FromPolygons(vertices[name], faces, all_triangles=True)
    supports = {name: targets.split("|") for targets, group in SUPPORTS.items() for name in group.split()}
    if set(data["props"]) != set(supports):
        raise ValueError(f"Visible prop roster changed: {set(data['props']) ^ set(supports)}")
    issues = []
    # The telephone's bounding box includes both leads. Test the actual
    # surfaces against the surrounding props, including the lit box.
    for name, neighbours in {
        "phone": "answering lamp headphones mug floppies ball pens breadboard multimeter",
        "answering": "headphones lamp floppies ball pens",
        "pixelart": "rule tape cableloop pegboard",
        "rule": "tape cableloop",
        "frame": "radio-shelf__timber",
        "pennant": "corkboard",
    }.items():
        for other in neighbours.split():
            if trees[name].overlap(trees[other]):
                issues.append(f"{name} with {other}")
    if vertices["rule"][:, 1].min() - vertices["pixelart"][:, 1].max() < .025:
        issues.append("ruler above pixel portrait")
    with open(destination, "w", newline="", encoding="utf-8") as output:
        writer = csv.writer(output)
        writer.writerow(["prop", "support", "support_gap_mm", "min_x_m", "min_y_m", "min_z_m",
                         "max_x_m", "max_y_m", "max_z_m", "partition_intersections", "wheelhouse_intersections"])
        for name in sorted(supports):
            points = vertices[name]
            gap, support = float("inf"), None
            for target in supports[name]:
                if trees[name].overlap(trees[target]):
                    gap, support = 0, target
                    break
                for vertex in points:
                    hit, _, _, distance = trees[target].find_nearest(vertex, min(1.0, gap))
                    if hit is not None and distance < gap:
                        gap, support = distance, target
            walls = sum(len(trees[name].overlap(tree)) for part, tree in trees.items() if part.startswith("partitions__"))
            cab = len(trees[name].overlap(trees["Wheelhouse"]))
            low, high = points.min(0), points.max(0)
            writer.writerow([name, support, round(gap * 1000, 2), *[round(float(n), 4) for n in (*low, *high)], walls, cab])
            if gap > .002 or high[0] > .2777 or walls or cab:
                issues.append(name)
    if issues:
        raise ValueError(f"Check support or clearance of {', '.join(issues)}")
    print(f"Checked {len(supports)} props. Report: {destination}")


if __name__ == "__main__":
    if "--" in sys.argv:
        verify(*sys.argv[sys.argv.index("--") + 1:])
    else:
        parser = argparse.ArgumentParser(description=__doc__)
        parser.add_argument("origin")
        parser.add_argument("--chromium")
        parser.add_argument("--blender", default="blender")
        parser.add_argument("--csv", required=True, type=Path)
        args = parser.parse_args()
        with tempfile.TemporaryDirectory() as directory:
            capture_path = Path(directory) / "meshes.json"
            capture_path.write_text(json.dumps(capture(args.origin, args.chromium)))
            subprocess.run([args.blender, "-b", "--python-exit-code", "1", "-P", str(Path(__file__).resolve()),
                            "--", str(capture_path), str(args.csv.resolve())], check=True)

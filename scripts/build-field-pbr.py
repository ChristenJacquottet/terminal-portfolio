"""Build the solo viewer's CC0 WebP maps from the 1K source JPGs and ZIPs.

uv run --no-project --with numpy --with pillow scripts/build-field-pbr.py SOURCE_DIR
See public/textures/field-pbr.LICENSE.md for download links and author credits.
"""

import argparse
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from PIL import Image


def source_maps(folder, asset):
    if asset in ("Metal038", "Rubber004"):
        stem = f"{asset}_1K-JPG"
        with ZipFile(folder / f"{stem}.zip") as archive:
            return [
                Image.open(archive.open(f"{stem}_{kind}.jpg")).copy()
                for kind in ("Color", "NormalGL", "Roughness")
            ]
    return [
        Image.open(folder / f"{asset}_{kind}_1k.jpg").copy()
        for kind in ("diff", "nor_gl", "rough")
    ]


def scalar(image):
    return np.asarray(image.convert("L"), dtype=np.float32)


def grey(values):
    return Image.fromarray(np.clip(np.rint(values), 0, 255).astype(np.uint8))


def centered(values):
    return values - np.median(values)


def deck_wear(rubber, steel):
    # Three heel sweeps over the source rubber aggregate. Local coordinates wrap
    # so scuffs crossing a tile edge continue on the next piece of deck.
    height, width = rubber.shape
    v, u = np.mgrid[:height, :width].astype(np.float32)
    u /= width
    v /= height
    wear = np.zeros_like(u)
    for cx, cy, angle, length, bend in [
        (0.06, 0.34, 0.41, 0.17, 0.56),
        (0.55, 0.65, -0.67, 0.13, -0.74),
        (0.87, 0.10, -0.21, 0.10, 0.31),
    ]:
        x = (u - cx + 0.5) % 1 - 0.5
        y = (v - cy + 0.5) % 1 - 0.5
        along = x * np.cos(angle) + y * np.sin(angle)
        across = -x * np.sin(angle) + y * np.cos(angle) - bend * along**2
        track = np.exp(-((along / length) ** 4) - (across / 0.014) ** 2)
        tread = 0.6 + 0.4 * np.cos(across * 410.0) ** 2
        wear = np.maximum(wear, track * tread)
    # The scratched steel supplies a broken abrasion pattern inside each sweep.
    return wear * np.clip(0.65 + centered(steel) / 24, 0.25, 1.0)


def normal_tile(original, size, gain):
    image = original.convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    normals = np.asarray(image, dtype=np.float32) / 127.5 - 1
    normals[:, :, :2] *= gain
    normals /= np.maximum(np.linalg.norm(normals, axis=2, keepdims=True), 1e-6)
    return Image.fromarray(np.rint((normals + 1) * 127.5).astype(np.uint8))


def build(folder, output):
    steel_color, steel_normal, steel_rough = source_maps(folder, "Metal038")
    rubber_color, rubber_normal, rubber_rough = source_maps(folder, "Rubber004")
    wood_color, wood_normal, wood_rough = source_maps(folder, "worn_planks")
    cloth_color, cloth_normal, cloth_rough = source_maps(folder, "hessian_230")

    steel = centered(scalar(steel_color))
    rubber = centered(scalar(rubber_color))
    timber = centered(scalar(wood_color))
    cloth = centered(scalar(cloth_color))
    scuff = deck_wear(rubber, steel)

    # Linear roughness bands leave darker, oil-soaked wood and rubbed rubber
    # smoother. Grey sRGB multiplies the vertex tint without colouring it.
    surfaces = [
        ("steel", grey(220 + 2.15 * steel), steel_normal, 2.4,
         grey(np.clip(99 + 2.15 * centered(scalar(steel_rough)), 59, 164))),
        ("rubber", grey(212 + 1.65 * rubber + 32 * scuff), rubber_normal, 1.0,
         grey(np.clip(199 + 1.15 * centered(scalar(rubber_rough)) - 72 * scuff, 102, 232))),
        ("timber", grey(218 + 0.94 * timber), wood_normal, 2.2,
         grey(np.clip(148 + 0.84 * centered(scalar(wood_rough)) + 0.30 * timber, 78, 208))),
        ("canvas", grey(220 + 0.78 * cloth), cloth_normal, 1.0,
         grey(np.clip(226 + 0.56 * centered(scalar(cloth_rough)), 191, 249))),
    ]
    for name, color, normal, gain, response in surfaces:
        for root, size in [(output, 512), (output / "half", 256)]:
            root.mkdir(exist_ok=True, parents=True)
            maps = [
                ("color", color.resize((size, size), Image.Resampling.LANCZOS), 83),
                ("normal", normal_tile(normal, size, gain), 87),
                ("response", response.resize((size // 2, size // 2), Image.Resampling.LANCZOS), 80),
            ]
            for suffix, tile, quality in maps:
                tile.save(root / f"field-{name}-{suffix}.webp", quality=quality, method=6)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source_dir", type=Path)
    args = parser.parse_args()
    build(args.source_dir, Path(__file__).resolve().parents[1] / "public/textures")

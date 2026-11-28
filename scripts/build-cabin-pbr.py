"""Prepare cabin PBR maps. Run with Pillow, passing the ambientCG ZIP and a folder
containing Poly Haven's brown_leather_diff/nor_gl/rough_1k.jpg originals.
"""

import argparse
from pathlib import Path
from zipfile import ZipFile

from PIL import Image

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("paint", type=Path)
parser.add_argument("leather", type=Path)
args = parser.parse_args()
output = Path(__file__).resolve().parents[1] / "public/textures"
with ZipFile(args.paint) as archive:
    paint = {
        kind: Image.open(archive.open(f"PaintedMetal002_1K-JPG_{kind}.jpg")).copy()
        for kind in ["Color", "NormalGL", "Roughness", "Metalness"]
    }
leather = {
    kind: Image.open(args.leather / f"brown_leather_{kind}_1k.jpg").copy()
    for kind in ["diff", "nor_gl", "rough"]
}
# The master was saturated blue. The blue channel isolates the undercoat from
# the exposed substrate while preserving the original spalls; local vertex
# paint supplies the expedition vehicle's sage and ochre enamel colours.
paint_value = paint["Color"].getchannel("B").point(lambda x: min(255, max(10, round(202 + (x - 180) * 0.77))))
paint_rough = paint["Roughness"].convert("L").point(lambda x: min(235, round(56 + 1.5 * x)))
paint_response = Image.merge(
    "RGB",
    (
        Image.new("L", paint_value.size, 255),
        paint_rough,
        paint["Metalness"].convert("L").point(lambda x: round((x / 255) ** 2 * 185)),
    ),
)
leather_response = leather["rough"].convert("L")
# Lift the scan gently so its broad dark creases still read in polar dusk.
leather_color = leather["diff"].convert("RGB").point(lambda x: min(255, round(x * 1.15 + 12)))
for root, size in [(output, 512), (output / "half", 256)]:
    root.mkdir(exist_ok=True, parents=True)
    for key, color, normal, response in [
        ("enamel", paint_value, paint["NormalGL"], paint_response),
        ("upholstery", leather_color, leather["nor_gl"], leather_response),
    ]:
        for suffix, image, quality in [
            ("color", color, 86),
            ("normal", normal, 90),
            ("response", response, 77),
        ]:
            side = size // 2 if suffix == "response" else size
            image.resize((side, side), Image.Resampling.LANCZOS).save(
                root / f"cabin-{key}-{suffix}.webp", quality=quality, method=6
            )

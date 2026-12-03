# Solo field viewer materials

The source materials are available under CC0 1.0 Universal. [Poly Haven asset license](https://polyhaven.com/license) · [ambientCG asset license](https://docs.ambientcg.com/license/) · [CC0 terms](https://creativecommons.org/publicdomain/zero/1.0/)

| Viewer finish | Source and artist | Repeat | Derivation |
| --- | --- | ---: | --- |
| Chipped enamel | [Painted Metal 002](https://ambientcg.com/a/PaintedMetal002), ambientCG | 0.46 m | Reuses the existing `cabin-enamel` maps. The blue coat was neutralized, retaining spalls, roughness and exposed substrate. The project chose the repeat for small vehicle fittings. |
| Oiled timber | [Worn Planks](https://polyhaven.com/a/worn_planks), Dimitrios Savva | 1.40 m | The original scan's knots, split grain and uneven paint remain visible in neutral luminance. Darkened grain has a smoother oil finish. Grain runs along V. |
| Rubber deck | [Rubber 004](https://ambientcg.com/a/Rubber004), ambientCG | 0.75 m | The rubber aggregate and relief follow the source. Three heel sweeps brighten and polish the surface locally. The Metal 038 albedo breaks up each sweep. |
| Canvas and bedding | [Hessian 230](https://polyhaven.com/a/hessian_230), photographed by colormass and processed by Rico Cilliers | 0.268 m | The coarse jute over-under weave supplies the textile relief. The viewer tints one neutral cloth tile across canvas and bedding. |
| Scratched steel | [Metal 038](https://ambientcg.com/a/Metal038), ambientCG | 0.42 m | The steel keeps its source scratches and abrasions. Roughness is centered at 0.39. The project selected the repeat because the source gives no dimensions. |

The `-color` maps use sRGB. The `-normal` maps use tangent-space OpenGL normals. The `-response` maps store linear roughness in green. The enamel response also stores metalness in blue. The steel source describes bare metal. The viewer reduces metalness for the mixed, oxidized hardware batches. The runtime defaults and projection scale are in `src/field-pbr.ts`.

Colour and normals are 512 px square on desktop and 256 px under `half/`. Roughness is 256 and 128 px respectively. The five finishes together use 463,102 bytes at desktop resolution and 89,626 bytes at phone resolution.

## Rebuild

Download the 1K JPGs under `Diffuse`, `nor_gl` and `Rough` from each Poly Haven manifest, and both ambientCG 1K JPG archives. Keep the original filenames with the ZIP files unopened in one source directory. [Worn Planks manifest](https://api.polyhaven.com/files/worn_planks) · [Hessian 230 manifest](https://api.polyhaven.com/files/hessian_230) · [Rubber 004 ZIP](https://ambientcg.com/get?file=Rubber004_1K-JPG.zip) · [Metal 038 ZIP](https://ambientcg.com/get?file=Metal038_1K-JPG.zip)

Run the build from the repository root.

```sh
uv run --no-project --with numpy --with pillow scripts/build-field-pbr.py path/to/source-directory
```

The existing enamel maps have their own rebuild instructions. [Cabin material sources](./cabin-pbr.LICENSE.md)


## Six-month wear and freight marks

Two original ImageGen sheets provide the tread, salt edges, oil drops, corrosion tails, foil patches, freight paint and handwritten tape. The working sources live in `art/winter-mark-source.webp` and `art/freight-stencil-source.webp`. Run `python scripts/build-winter-wear.py art/winter-mark-source.webp` with Pillow to rebuild the game maps.

The data mask covers 8.15 × 3.84 m of deck at 1536 × 724 or 768 × 362. Red tracks salt and silt, green marks oil and blue marks rubbed rubber. The shader applies these to the deck color and roughness while retaining its existing normals. The separate sRGB decal atlas measures 384 × 256 or 216 × 144. Cargo marks use the same rotated faces as the boards and stock cards carrying them.

## Generated marks

The transparent `field-marks.webp` atlas is original ImageGen artwork for this conversion. It contains a foil and duct-tape patch, chipped SPARES 04 lettering, a greasy wipe and an oil-ring impression. The viewer places these individually on the liner, surplus case and bench. The marked-up areas share one 640 px texture or a 320 px phone copy. Third-party source licenses above apply to the photographed surfaces.

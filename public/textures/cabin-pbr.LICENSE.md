# Wheelhouse and galley materials

The seats, satchel flap, cooker, kettle, wash basin and engine covers use two CC0 materials. Their Blender meshes carry metre-scaled texture coordinates and local colour tints. The remaining hardware shares the cabin atlas.

| Material | Creator and source | Licence | Application |
| --- | --- | --- | --- |
| Painted Metal 002 | [ambientCG](https://ambientcg.com/a/PaintedMetal002) | [CC0 1.0 Universal](https://docs.ambientcg.com/license/) | The source blue coat is neutralized so the vehicle paint colours show through. The original OpenGL normals, roughness and exposed-metal mask supply the surface response. The repeat is set to 46 cm for these small fittings. |
| Brown Leather | [Rob Tuytel for Poly Haven](https://polyhaven.com/a/brown_leather) | [CC0 1.0 Universal](https://polyhaven.com/license) | Diffuse, OpenGL normal and roughness maps follow the seat pads and leather map-case flap at the source’s measured 40 cm repeat. |

The 512 px WebP colour and normal maps have 256 px roughness maps. Coarse-pointer phones download 256 px colour and normals with 128 px roughness. The enamel response packs roughness into green and metalness into blue. The leather response is grayscale. Each set loads when a visible bay first needs it.

## Rebuild

Download the [1K JPG painted metal archive](https://ambientcg.com/get?file=PaintedMetal002_1K-JPG.zip) and the three 1K JPGs listed under Diffuse, nor_gl and Rough in [Poly Haven’s source manifest](https://api.polyhaven.com/files/brown_leather). Preserve the original filenames in one directory. With Python and Pillow installed, run the following commands from the repository root.

```sh
python scripts/build-cabin-pbr.py path/to/PaintedMetal002_1K-JPG.zip path/to/leather
blender -b --python-exit-code 1 --python scripts/build-cabin-metalwork.py
```

# Utility locker and lower cot

The locker carries three scavenged automotive batteries below the water system. Worn leather-and-cloth gloves hang fingers down from the two drying clips. A steel-blue throw covers part of the olive sleeping bag on the lower cot. The closed leather pouch hangs on the existing backboard alongside the torch.

## Model credits

The Sketchfab downloads listed below are licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Counts describe the original downloadable GLBs before fitting.

| Source | Original triangles | Original file | Adaptation |
| --- | ---: | ---: | --- |
| [Work Glove .obj](https://sketchfab.com/3d-models/work-glove-obj-437e50e2a7b441ba87d54392c39c0baf) by adamaf | 222,788 | 7,430,272 B | Used the exterior cloth, cuff and leather panels of the author's photo-textured CLO3D glove. Removed duplicate interior layers, mirrored a second glove and hung both by the wrists. The pair shares the original photographic atlas. |
| [Car Battery](https://sketchfab.com/3d-models/car-battery-728462a4f3f744008bd2c702604bb95c) by Ashley Mawson | 11,080 | 3,096,736 B | Repeated the case three times on the existing plywood deck and preserved the source casing label, terminal colors, normal and material-response maps. Added six modeled post collars with bolts and insulated leads, three foot restraints, one webbing tie and one torn service tag. |
| [Sleeping Bag](https://sketchfab.com/3d-models/sleeping-bag-7a03e4c9edaa4f038b6a18fcc1ceb8c1) by Woh | 35,712 | 2,160,448 B | Fitted the olive bag to the lower mattress, introducing a slight twist along its length. |
| [Photogrammetry - Blanket Surface - Rather](https://sketchfab.com/3d-models/photogrammetry-blanket-surface-rather-fa2b16b5dde74a10b67b55a1e9be56ee) by GreekmythTR | 145,196 | 8,383,280 B | The artist arranged a blanket and photographed it 278 times. Retained both parts of the scan and its blue fabric maps, compressed its width and draped its sides over the bag. |

The closed pouch, flap, stitches, snap, leather-grain tile and solid decorative insert are original scene artwork. Catalog research also found Poly Haven's CC0 [Garden Gloves 01](https://polyhaven.com/a/garden_gloves_01) and [Vintage Electric Kettle](https://polyhaven.com/a/vintage_electric_kettle). The shipped locker pair uses adamaf's work glove.

## Fitted geometry and transfer

| GLB | Triangles | Draws | Desktop bytes | Phone bytes |
| --- | ---: | ---: | ---: | ---: |
| utility-gloves | 3,647 | 1 | 194,680 | 44,824 |
| utility-batteries | 10,054 | 4 | 199,112 | 139,680 |
| cot-sleeping-bag | 6,373 | 2 | 212,256 | 101,152 |
| cot-holster | 1,872 | 3 | 33,432 | 33,432 |

Each GLB stores opaque metallic-roughness materials and Meshopt-compressed geometry. The photographic glove, battery and blanket base maps are 1024 px on desktop and 256 px in the phone files. Auxiliary battery and blanket maps use up to 512 px and 128 px respectively. The handmade pouch has a 256 px grain tile in both versions.

| Fitting | Deck-space location in metres (x, y up, z) | Fitted envelope |
| --- | --- | --- |
| Drying gloves | Near (3.86, 1.49, 0.39) | Each glove is 0.226 m from cuff to fingertip. |
| Battery bank | Near (3.925, 0.49, −0.094) | Each case is 0.207 m deep and 0.337 m wide, standing on the 0.377 m deck. Leads terminate at the existing wall trunk. |
| Sleeping bag and throw | Near (−1.865, 0.58, 0.75) | The bag occupies 0.545 × 1.36 m on the mattress. The bunched throw spans 0.568 × 0.918 m. |
| Closed pouch | Near (−1.62, 0.94, 1.45) | The leather body uses the bunk backboard as its support. |

For rebuilding, place the four source GLBs in `art/sources/field/` under `real-glove.glb`, `real-battery.glb`, `real-sleep.glb` and `real-wool.glb`. Run `blender -b --python-exit-code 1 -P scripts/realism-utility.py` from the project root. The packer reads the simplification tolerances and image quality in `art/realism-utility.json`.

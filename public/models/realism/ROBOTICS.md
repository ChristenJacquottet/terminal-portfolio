# Repair bench robotics and workshop

The extracted hub, loose rotor bell, encoder, linked driver board, helping hands, iron, spool, calipers and bearing assortment are original geometry for Christen’s workshop. The gooseneck magnifier has a separate biconvex lens, retaining ring, warm emissive diffuser and counterweight base. The drilled liner mounts to the plywood panel beneath the existing electrical box. A handwritten tool outline marks an empty hook between the drivers and four forged metric spanners.

The lower catch shelf carries an open cantilever box with eight sizes of socket on a rail, a reversing ratchet, extension, loose universal tools and hex keys. The rolled steel edges, folding links, brass pins, conversion card and stamped size plate were authored for this scene. Its enamel color, normal and roughness/metalness are adapted from [ambientCG Painted Metal 002](https://ambientcg.com/a/PaintedMetal002), licensed [CC0](https://docs.ambientcg.com/license/). The red finish exposes neutral substrate where the scan’s metalness map records missing paint.

The combination pliers and two screwdrivers reuse [Poly Haven Pliers](https://polyhaven.com/a/pliers) and [Poly Haven Screwdrivers 02](https://polyhaven.com/a/screwdrivers_02) from the desk’s fittings pack, licensed [CC0](https://polyhaven.com/license). The tools were stood upright and placed in bent keepers. The desktop pack retains all six source color, tangent-normal and metallic/roughness images byte for byte. The mobile pack downsamples the same images. The existing vise, open CB and trowel remain separate host-scene models with their existing credits.

## Runtime and rebuild

Run `blender -b --python-exit-code 1 -P scripts/realism-robotics.py` from the repository root. The builder calls `scripts/realism-workshop.py` and uses the repository’s glTF Transform and Sharp dependencies to emit both tiers. The two meshes named `proxy-robotics__*` in the port-bay source represent the original simple drivers and tote, grouped across finishes. Hide all objects matching that prefix when the robotics batch is active.

| Streamed GLB | Bytes | Triangles | Draw primitives |
| --- | ---: | ---: | ---: |
| Desktop | 537,832 | 30,514 | 8 |
| Half | 327,812 | 29,799 | 8 |

Both assets use identity under the deck-relative group. Measured Three.js bounds in metres are **(-0.2832784, 0.2815000, 0.1876652)** to **(0.2199981, 1.3740000, 1.2009995)**. Use a spot at **(-0.010, 1.148, 0.568)** aimed at **(0.004, 1.012, 0.567)** to light the board held in the clips.

A Three.js survey view at **(-1.35, 1.47, 0.36)** aimed at **(0, 0.89, 0.68)** shows the three levels. A lower view at **(-0.82, 0.71, 0.67)** aimed at **(0, 0.40, 0.78)** reveals the toolbox trays. Both resolution tiers were reimported into Blender with the existing port bay, vise and radio for the overall and lower-shelf close-ups. The desktop and half texture payloads and all six lossless source transfers were checked from the emitted GLBs.

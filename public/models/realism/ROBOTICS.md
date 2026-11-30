# Repair bench robotics

Original Blender geometry for Christen’s repair bench in the 2032 North Texas conversion. The machined linkage, open outrunner, loose rotor bell with inset magnets, encoder, driver board, soldering pencil, vernier caliper, repair stand and hardware were modeled for this scene. The mesh uses two vertex-colored finishes and contains no external models, textures or fonts. The existing vise and CB radio belong to the host scene and keep their existing source credits.

From the repository root, run `blender -b --python-exit-code 1 -P scripts/realism-robotics.py`. The export uses the repository’s glTF Transform CLI for meshopt compression. The result is 89,408 bytes, 10,312 triangles and two draw primitives with no textures. Desktop and mobile can share this streamed file.

Use an identity transform under the deck-relative fittings group. Three.js bounds in metres are approximately **(-0.2645, 0.8835, 0.2346)** to **(0.1910, 1.0373, 1.2010)**. The motor stands on three isolators beside the vise. The stand sits between the service lid and open receiver. The soldering pencil occupies the narrow strip beside the small parts tray. The adjustable caliper lies along the far edge of the tabletop.

A close inspection camera at **(-0.64, 1.39, 0.12)** aimed at **(-0.04, 0.94, 0.53)** shows the open joint, rotor, sensor, stand and existing radio together. Placement was checked in Blender against the exported port bench, vise and radio meshes, including a combined render and triangle intersection check. Contacts are confined to the timber work surface and its modeled wear.

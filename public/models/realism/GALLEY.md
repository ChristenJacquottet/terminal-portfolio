# Solo galley and serving hatch

The realism overlay fits the original expedition stove, sink and pass-through in finished-deck metres. Desktop uses a 1024-pixel cookpot/oak atlas, 768-pixel kettle colour, a 1024-pixel wrapper sheet and 320-pixel cookware surface maps. Phone uses 256-pixel cookware colour, a 640-pixel wrapper sheet and 128-pixel cookware surface maps. Both have seven material batches.

| Source | Credit and license | Edits |
| --- | --- | --- |
| [Camping Cooking Pots](https://sketchfab.com/3d-models/camping-cooking-pots-3cf2b0e0d285408f97e2a33d6f19ee1c) | Guy in a Poncho, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Extracted the second pot and its seated lid for the left burner at 51 percent scale. Extracted the separate kettle and lid at 65 percent scale for the centre burner, rotated the leaning display lid onto the opening and retained the bail, lugs, source UVs and PBR surfaces. Applied a warm copper wash, fitted an extended drawn-metal pouring spout with a dark open throat, and sleeved the bail in turned wood. Repacked colour, resized the surfaces and simplified the delivery meshes. |
| [Food Kit 2.0](https://kenney.nl/assets/food-kit) | Kenney, [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | Extracted the folded bag and small carton. Fitted both to the shelf clearances, changed their materials, and added coffee tape and a two-tone milk panel. |
| [Oak Wood Planks](https://polyhaven.com/a/oak_wood_planks) | Poly Haven, [CC0](https://polyhaven.com/license) | Cropped the project albedo to a grain strip. Fitted it to the serving leaf, utensil strip, board, spoon and seasoning shelf. |
| [002a1_ Kitchen Tools_ Cast Iron Skillet](https://sketchfab.com/3d-models/b32c696e13c142aba88cbcb72964787c) | Average3DmodelEnjoyer, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | The separately streamed skillet remains on the right burner. |
| [Lowpoly tin can](https://sketchfab.com/3d-models/82a27b5ebc9e4e72923c4b266b1f96ab) | radioape, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | The separately streamed stack moves with its upper pantry shelf, behind the original retaining cord. |

The remaining geometry and eight printed wrapper designs were authored for the conversion. The 660 × 440 mm wood leaf supplies a 252 mm deep ledge and a strip for three hanging utensils. The new brackets sit 420 mm forward of the old mounting holes and the aft end of the ledge stops at x = 1.660 m. The removed seat leaves its protected paint and fastener pattern.

The drainboard holds a shoulder-cut 218 mm board with a 20 mm hanging hole, a short paring knife, a striped towel, a soap dispenser, an inverted cream enamel cup and a used sponge. The cup has a folded handle, rolled rim and stamped foot. The sponge has pits in its foam and raised fibres on its scouring face. Printed stock wraps follow the spice jars, mixed upper shelf canisters and provision tins. The realism refit replaces the two original waist-shelf can bodies with corn and tomato wrappers, separate metal foot seams, embossed lids and a pull ring on the tomato tin. Each printed sleeve forms the exposed sidewall between its upper and lower seams.

## Pantry fit

The complete rack, retaining eyes, elastic, dry goods and separately streamed ration stack move 175 mm towards the passage. Two rear uprights bolt into the forward face of the aft bulkhead, eight triangular stays reinforce the four shelves, and both front posts reach bolted deck feet. A fourth shelf carries smaller tins between the waist-level reserve and lower stock.

The assembled rack and brackets clear the sink counter's rolled front edge by 79.5 mm in plan. The rack stays at least 501.9 mm from the centreline of the six-point approach from the mess to the aft junction, leaving 241.9 mm beyond the 260 mm walking radius. The tightest approach to any galley mesh along that section measures 318.2 mm.

## Rebuild

Place the authorized Sketchfab GLB in `art/sources/field/real-pots.glb`. Extract the Food Kit GLBs named `bag` and `carton-small` to the same field folder with the prefix `kenney-`. Preserve their external `Textures/colormap.png` beside them. From the repository root run `blender -b --python-exit-code 1 -P scripts/realism-galley.py`. The builder reads `art/realism-galley.json`, the existing oak source and the shared fitting builders. Its packer generates the wrapper art and both delivery tiers.

The base expedition build separates `galley-rack__`, `galley-kettle__` and `galley-canisters__`. The port-bay build separates `repair-galley-rack__` and retains its original `repair-proxy-ration__` group. The forward structure retains both old seat/leaf assemblies under `galley-folded__`. Earlier states keep the historical geometry and positions.

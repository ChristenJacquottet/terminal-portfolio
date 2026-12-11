# Vestibule field jacket

The hanging garment adapts Autumn Tullis’s [Corduroy Jacket](https://sketchfab.com/3d-models/corduroy-jacket-dfdeb2523f9548efa39981aec119233d), used under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). The existing cabin adaptation fits an empty body and bent, asymmetrical sleeves to the vestibule hook. The new finish uses [Denim Fabric 06 from Poly Haven](https://polyhaven.com/a/denim_fabric_06), released under [CC0](https://polyhaven.com/license). The donor’s third-party corduroy textures are excluded from both exports.

This pass adds faded grey-olive cloth, rubbed cuffs and hem, front flap and welt pocket detailing, topstitched yoke and sleeve lines, a reinforced placket, and eight original modeled brass snaps. The color atlas is mapped before the garment is bent. A second UV set anchors the scanned yarn normal and surface response to the hanging folds.

Run `blender -b --python-exit-code 1 -P scripts/realism-coat.py` from the repository root. It requires the credited donor in `art/sources/field/jacket.glb`, the project’s existing jacket fitting pipeline, and the processed twill maps from `scripts/build-realism-maps.py` in `art/sources/realism`.

Both exports use the existing deck-relative hook position with an identity transform and two draw primitives. The desktop GLB is 198,984 bytes with a 1024-pixel color atlas. The half GLB is 112,608 bytes with a 256-pixel atlas and wider stitch marks. Both were reimported for close-up Blender checks. The mobile finish preserves pocket outlines and hardware while reducing yarn detail.

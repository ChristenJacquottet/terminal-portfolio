# Salvage robotics refit

| Fitting | Artists and materials | Adaptation record |
| --- | --- | --- |
| Repair bench | Original Blender magnifier, open socket chest, hand tools and disassembled electronics. Pliers and screwdrivers by Poly Haven, chipped enamel by ambientCG (CC0). | [Robotics and workshop sources](ROBOTICS.md) · [Receiver and vise](../salvage/CREDITS.md) |
| Boarding signal kit | Original Blender display model, carrier, webbing and hand-marked tape. Uses the existing cabin finishes. | [Editable source](../../../scripts/build-signal-kit.py) |
| Galley and serving ledge | Camping cookware by Guy in a Poncho (CC BY 4.0), bag and carton by Kenney (CC0), oak by Poly Haven (CC0). Original enamel cup, pantry artwork and rack hardware. | [Sources, dimensions and fitted pieces](GALLEY.md) |
| Hanging jacket | Garment by Autumn Tullis (CC BY 4.0). Scanned denim yarn from Poly Haven (CC0). Original color, stitches and hardware. | [Source and garment changes](COAT.md) |
| Utility and cot | Work gloves by adamaf, battery by Ashley Mawson, sleeping bag by Woh and draped blanket by GreekmythTR (CC BY 4.0). Original closed leather pouch. | [Individual source links, credits and fitted budgets](UTILITY.md) |
| Refinished salvage | Vise, receiver, skillet, pack, steel can, jerry can, boots, carton, toolbox, hard case, dropped clothing and bedroll use their original model UVs. Existing surface response maps survive compression. | [Original fittings](../salvage/CREDITS.md) · [Equipment](../salvage/GEAR.md) · [Clothing and stowage](../salvage/STOWAGE.md) |

## Cabin surfaces

The mess and cab upholstery use ambientCG’s *Leather 032* grain over the vehicle’s brown and blue seat colors. The pantry uses *Cardboard 002*, scaled to the folded boxes. The color maps are sRGB. Roughness and OpenGL tangent normals use linear sampling. The exposed corrugation follows short tears near the box corners. Tape and glazed porcelain have separate finishes. [Leather 032](https://ambientcg.com/a/Leather032) · [Cardboard 002](https://ambientcg.com/a/Cardboard002) · [ambientCG CC0 license](https://docs.ambientcg.com/license/)

The jacket’s second UV set carries *Denim Fabric 06* by Greg Zaal and Rico Cilliers. [Poly Haven source](https://polyhaven.com/a/denim_fabric_06) · [CC0 license](https://polyhaven.com/license)

The original ImageGen mark sheet is stored in `art/galley-wear-source.webp`. The brief called for isolated burner soot with grease specks, narrow condensation trails from rusty fasteners, torn clear parcel tape, and localized cracks exposing the backing of old vinyl. Those four samples are masked and placed on the surfaces where they occur. The cropped sheet and CC0 tiles can be rebuilt with `uv run --no-project --with numpy --with pillow scripts/build-realism-maps.py`. Working downloads stay under `art/sources/`.

The refit uses a 1024-pixel desktop color budget for close hero models where source resolution permits. Phones, distant fittings and the wide cutaway select reduced maps. The workshop builder exports both tiers. Rebuild the other refreshed salvage fittings with `blender -b --python-exit-code 1 -P scripts/build-realism-fittings.py`. [CC BY 4.0 terms](https://creativecommons.org/licenses/by/4.0/)

The operator's notes use hand-drawn Kalam by Indian Type Foundry under the SIL Open Font License 1.1. The ink, torn tape and folds are baked onto paper grain derived from the credited Cardboard 002 scan. Rebuild with `python scripts/field-stationery.py` before building the port bay. [Kalam source and license](https://github.com/google/fonts/tree/32a897a0689a38fc9377868423efe7a8ab355447/ofl/kalam)

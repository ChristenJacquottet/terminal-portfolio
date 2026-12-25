# Relay 23 *(Technical Log & Historical Cutaway Reference)*

> **Story direction updated:** The *Relay 23 / Nika & Oleg / Relay Six* polar-watch fiction described in the earlier sections below has been **superseded** by [docs/story-bible.md](story-bible.md) — **2032 Post-ASI · North Texas** (solo protagonist, mid-build prepper Kharkivchanka conversion, clean portfolio + Easter-egg lore). Follow [story-bible.md](story-bible.md) for all new narrative, prop, and room-by-room refit decisions. Keep this file for the 1958 expedition cutaway workflow, hull measurements, model provenance, and rendering budgets.

The Apple II is the operator’s terminal aboard a converted 1958 Kharkivchanka. The 1958 Antarctic expedition vehicle supplies the physical proportions and untouched "before" baseline; the playable cabin conversion follows [story-bible.md](story-bible.md).

![The radio bench, expedition plate, and illuminated relay hut seen through the porthole](relay-23.jpg)

[Follow the build from the original desk to the ice outside.](visual-history.md)

To see the expedition vehicle the crew inherited, choose **Expedition cutaway** from the exterior orbit. Choose **Forward port door** and switch **Vehicle state** to see how removing the two cab berths changes the space behind the driver. [Period reconstruction and comparison plates](visual-history.md#expedition-interior-before-the-refit)

### Working on one room

Open the expedition fit, choose a room, and look straight at the part you want changed. **Mark a spot** places a pin on the visible surface. **Copy view link** records the pin, camera, vehicle state and partition height. Paste that link into the conversation with what you want to do there and what evidence of the former fitting should survive. A screenshot works too.

For example, from the radio room: “Try my whole Apple II desk against this partition. Keep the hatch clear. If the desktop needs another handspan, show me how much wall has to come out and leave the old framing visible.” Use the existing desk assembly at its real size for the trial. Compare the proposed fit and the expedition fit from the shared viewpoint before carrying the change into the playable cabin.

The dated archive in the [case study](../expedition.html) points to the approved historical reconstruction. Its portable model contains the fitted geometry, textures and exterior credit. Rebuild the downloadable copy with `node scripts/archive-expedition.mjs` after installing the npm dependencies.

## What happened to the world

Relay Six lost a meter. A dispatch system inferred that everyone had left, reassigned its fuel, and made that decision look increasingly reasonable with every subsequent week of missing data. The people aboard No. 23 can still use that system to draft a crossing. Someone walks the flags before the driver trusts the route. Someone has to hear a voice before the operator closes an entry.

That leaves room for people on both ends of the radio to matter. Eleven people need fuel. They also have a spare valve the crawler needs. A light in the blowing snow, a tape someone took the trouble to label, and a second berth have different meanings once you know there’s somebody else out there.

## Inside the vehicle

![Fitted deck plan of the sheltered mess, with the bow to the left](progression/15-sheltered-mess-plan.svg)

Facing forward, the Apple II, local compute rack and galley are on your right. Across the passage, a two-tier garden stands across the foot of two stacked berths. Its solid back screens the pillows. Its trays face the mess table, where Nika keeps the seed ledger. A fixed corner bench seats both crew members. The galley partition ends in an angled timber rail, low enough to pass a hot bowl across. The radio partition carries a physical isolation switch so the operator can take voice reports while automatic dispatch stays disconnected.

The compartment order follows Figure 6 in expedition engineer S. A. Zakharov's 1963 report. Its drawing gives no fabrication dimensions. The fitted geometry uses metre-scale measurements from Snupp's exterior at the game's 8.50 m overall length. The finished cabin spans 3.84 m between its liners and has 2.09 m of headroom. At full scale the in-game side glass centres are 1.47 m above the deck. The forward face follows the measured windshield rake. Historical furniture dimensions, wall thicknesses and the position of the finished deck are estimates. [Period plan and key](https://btvt.info/5library/vbtt_1963_03_antarktida.files/image006.jpg)

The forward side doors survive on both flanks. The working boarding wheel is at the last port porthole. Outside, its ladder lands at deck height. Inside, a boot seat, drying loop and grate keep slush in the wet lobby. Through the opening, Oleg has bolted a vise to the end-wall workbench. The shower and toilet occupy the starboard corner. Fuel and a replacement meter ride under restraint beside the outer door, ready for the handover at Six. [Compare the mess and boarding ladder](visual-history.md#the-sheltered-mess)

Type `exit` and choose **Walk**. Move with WASD or the touch arrows and drag to look around. The keyboard arrow keys also move forward, back and turn. Click or tap a cabin plate to read it. **Resume walk** returns you to the same spot and facing. While walking, **Back to desk** or Escape returns to the Apple II bench. **Explore cabin** offers shortcuts to the five stations.

Nika and Oleg first slept in their coats and ate from tins. The bunks now have stitched covers, individual rolls and lockers. They take opposite radio and engine watches. Two bowls and a flask share the mess table. In the workshop, Oleg has traced a worn gasket on the back of an allocation form.

The galley stores the calories. Six shallow trays supply fresh greens, with two strapped cases and a short return tank underneath. The crew keeps seed for Relay Six. Drinking water and wash water occupy separate tanks under the worktop. In the wheelhouse, the driver can compare the route card and the flags outside before committing both tracks to a crossing.

## Scene and loading

The hull measurements and bay transforms live in `src/hull-layout.ts`. The shell and glazing live in `src/cabin.ts`, and the berth supports stream with the bedding. The Apple II and bench pack load for the opening view. Peripheral fittings arrive after the camera settles. The camera tests the bounds of each cabin bay before importing and building its geometry. Choosing a station prepares it before the camera moves. Cabin fittings share a generated WebP atlas of rubbed enamel, duck canvas, birch and seat leather. Phones load a 512-pixel version and larger displays load a 1024-pixel version. Fixed objects are batched by bay for frustum culling. The cabin renders directly to an antialiased canvas. The polar horizon and its dusk-to-night blend are shared between the portholes and the windshield.

## Model references

The exterior uses Snupp’s **Kharkovchanka**. Select **Vehicle exterior** in **Explore cabin**, or turn the wheel in the aft vestibule. Drag to orbit, scroll or pinch to zoom. The arrow keys and +/− also work in the exterior view. **Back inside** or Escape restores your cabin position.

The supplied exterior includes No. 23’s painted hull, portholes, tracked undercarriage, headlights and roof hardware. Its length is scaled uniformly to 8.5 m, with the windshield at the wheelhouse end. The cabin registers to the exterior mesh. Its room relationships come from the period plan and the supplied cutaways. The exterior uses the same polar landscape and the current dusk or night watch. [Original model by Snupp](https://sketchfab.com/3d-models/kharkovchanka-dc183abfd28048f5839d1edb43f660e3) · [License and modifications](../public/models/kharkovchanka.LICENSE.txt)

In the shipped hull, 23 static meshes share one draw with 46,526 triangles. The original 4K paint was resized to 2K, the normal and packed material maps to 1K, and the emissive mask to 256 pixels. The 843.6 KiB GLB loads on the first trip outside. Returning inside releases the exterior geometry and textures. Rebuild it with `node scripts/optimize-crawler.mjs path/to/scene.gltf public/models/kharkovchanka.glb`.

Bohdan Lvov’s **Underground Bunker** is a reference for an inhabited radio installation and its practical lighting. [Bunker listing](https://sketchfab.com/3d-models/underground-bunker-720d2958484345d7b535554e14122b5c)

The South Pole Station archive shows the first-generation tractors on the 1959 traverse, including Navy photographs at the Pole. These are a period reference for the hull, windows and tracks. The living arrangements aboard No. 23 follow the supplied cutaways and the needs of its fictional crew. [1959 traverse photographs](https://www.southpolestation.com/trivia/igy1/dralkin1.html)

## What informed the refit

The photograph of the worn cab shows a long metal enclosure immediately below the sloping windshields, with separate lift-out covers and loop handles. No. 23 carries that detail through to the wheelhouse. The cutaways supplied for the project guided the bunks, passage and galley. The repeater, garden and crew belongings are later additions in the fiction. [Interior photograph](https://img.novosti-n.org/upload/ukraine/672715.jpg) · [Photograph in context](https://novosti-n.org/ukraine/Arktycheskyj-vezdehod-Harkovchanka-na-snymkah-FOTO-250425)

The vented galley cupboards and closely spaced work surfaces draw on Mike Hill’s designs for K’s apartment in *Blade Runner 2049*. The small HF repeater takes its green readout and amber controls from the instrument hierarchy in Martí Romances’s work for the Milano in *Guardians of the Galaxy*. For the cyberpunk influence, V’s apartment suggested how to give a small room an identifiable occupant. Here the traces are a pouch of books on one bunk, a darned blanket and Nika’s saved bread heel. [K’s apartment and kitchen](https://www.mikehill.design/blade-runner-2049/) · [Milano screen designs](https://www.martiromances.com/the-guardians-of-the-galaxy/) · [V’s apartment environment art](https://jpthrash.artstation.com/projects/XnYKBw)

The corrected allocation slip beside the porthole records what the computer missed. Relay Six lost its meter. Irena answered the radio at 04:17 and confirmed eleven people. In the wheelhouse, Oleg’s pencilled route detours around the lead the routing model missed. By the rear hatch, two fuel cans and a replacement meter are packed for the next sledge. The crew is still waiting for the spare valve offered in return.

At the first crew refit, the bunks shared one mesh authored in Blender. Its UVs cross the curved edge so the weave follows the hanging cloth. That revision used Three.js for the fitted cabinets, engine covers, repeater and water equipment. The wool, foil, can wrappers and chipped panel share an ImageGen texture sheet, with material-specific roughness and metalness. The scene loads the sheet when a bay is needed and requests the blanket mesh when the berths are built.

### Measured cost of the five bays

Measured at the crew refit (`1dc048d`) in Chromium after visiting the wheelhouse, berths, galley, garden and service bay, with the same station cameras on both revisions. The figures below cover the five station groups. The original desk, hull and texture memory are outside this count.

| Resident station geometry | Before the refit | After the refit |
| --- | ---: | ---: |
| Stored vertices | 93,071 | 21,480 |
| Vertex, index and instance buffers | 4,110,752 bytes | 950,484 bytes |
| Triangles across all five bays, including instanced leaves | 32,330 | 36,400 |
| Mesh objects across the five bays | 25 | 30 |

Adjacent faces now reuse matching vertices, and vertex tints use three bytes. That frees buffer space for curved leaf blades, cloth folds and small hardware. The 216 leaves still share one instanced mesh. At that revision desktop downloaded 290 KiB for the additional WebP sheet, phones downloaded 68 KiB, and the reusable blanket mesh added 17 KiB. These are transfer sizes. A decoded 1024-square RGBA texture with mipmaps occupies about 5.3 MiB of graphics memory.

## The crew’s working refit

Three fitted assemblies carry the most detail. In the wheelhouse, three individually gasketed lids sit below the glass. Oleg keeps the corrected crossing on a hinged chartboard. Two pinned stays hold the HF shelf above the middle lid so a mechanic can release it and get to the engine. The clutch levers have flared grips for mittens, and each printed dial sits in its own metal bezel.

The upper blanket is tucked during watch. Down below, the weight of the last sleeper has left a depression in the pillow. The loose cover turns back to expose its lining and a darn at the edge. In the galley, the burner grate and fiddle restrain the kettle. The pressed sink drops through the counter beside a ribbed draining board. A replacement birch door below it has strap hinges and a metal kick strip. At the aft hatch, Nika tied the return-valve reminder to the replacement meter itself. Select the docket to read it.

The Blender sources generate the fittings in metres. From the repository root, install the locked Node dependencies with `npm ci` and run:

```sh
blender -b --python scripts/build-cabin-metalwork.py
blender -b --python scripts/build-bunk-cover.py
blender -b --python scripts/build-crawler-rack.py
```

The first wheelhouse and galley refit used a single mesh and the cabin atlas per bay. On the berths, silhouette folds, binding and whipstitches are geometry. Blender projects a 73,728-triangle loom sample onto a 128-pixel tangent-space normal map. Both berths share one 96 mm repeating swatch, linear normal data and sRGB fabric colour modulated by vertex dye. The two blanket maps together use about 171 KiB at RGBA8 with mipmaps. The high-resolution source exists only during baking.

The Apple II opens before any of the new GLBs are requested. Exploring the cabin starts loading visible bays, and selecting a station waits for its fittings before the camera moves. The exterior hull and field kit are requested on the first trip outside. [Matched views and rendering costs](visual-history.md#working-aboard-no-23) · [Reference pack and provenance](relay-23-references.md)

## Materials at arm’s length

The wheelhouse pressing, leather seat pad and other hardware use three material batches. In the galley two batches cover the enamel fittings and the rest of the hardware. A formed splashguard stands behind the grate on two hinges, with a rolled sill to catch spills. The reading sling has sewn gussets to hold two books and a pencil. The mitts beside it have open cuffs and a separate textile finish. [Cabin PBR sources and rebuild](../public/textures/cabin-pbr.LICENSE.md)

In the wet bay, two fuel cans ride against a shared webbing restraint on a raised steel cradle. Each uses the same mesh and textures. The replacement pump meter travels in a separate, latched metal case. Beside it the wash pan bolts to the shower tray. Outside, a photographic winter sky surrounds the vehicle, and the snow below the tracks takes the same daylight and night-watch lighting as the hull.

To rebuild the cargo from the original CC0 glTFs and the exterior from the source photographs, run these commands from the project root after `npm ci`. Original downloads stay under the ignored source directory. The phone cargo pack uses the same geometry and 256 px maps.

```sh
node scripts/build-service-cargo.mjs art/sources/service-cargo
node scripts/build-polar-exterior.mjs
```

[Source credits and modeling choices](relay-23-references.md#materials-and-objects-now-aboard) · [Matched views and measurements](visual-history.md#materials-at-arms-length)

## At the sink and the seed trays

The galley has a formed stainless washbowl, a chained cork and a repaired enamel splashback. In the nursery, the crew has cut two plants from the upper tray and marked the time. A short rubber sleeve joins the return pipe, and a sight tube lets the person on watch check the reservoir.

From the repository root, rebuild the fitted geometry with Blender and the installed project dependencies. The nursery script uses the small source maps in `art/nursery` and exports the two plants as reusable meshes.

```sh
blender -b --python-exit-code 1 -P scripts/build-nursery.py
blender -b --python-exit-code 1 -P scripts/build-cabin-metalwork.py -- galley
```

[Matched views and rendering costs](visual-history.md#the-galley-and-nursery) · [Period plan and future room layout](relay-23-references.md#a-floor-plan-for-a-later-rebuild)

### Proposed scope after the draft review

Use the Apple II as the quality reference for the few objects a visitor naturally leans over. Review each from eye height, above and from the side. Trace its weight to a support, check a hand can reach its handle, and follow the sweep of a lid or door. Reserve close-up geometry for shapes those views reveal. Compare draw calls, frame intervals and cold `exit` time against this draft.

If a second PR makes sense, start with a walkable layout made of plain partitions. Fit the existing Apple II bench and its full prop footprint into the original radio-room position beside the cab. Keep the engine covers accessible, put the two occupied berths by the former sleeping area, and run the path from the aft vestibule past the drying space into the workroom. A cut-back partition can accommodate the crew’s nursery. Test that short route, including chair clearance, touch walking and the return to the terminal, before authoring permanent walls. If the compartments make the bench awkward or the detour tedious, keep the current footprint.

## Opening the desk

The desktop opening uses the room’s own dusk reflection map. Previously each visitor rendered six views of the fully furnished room and filtered the result before seeing the desk. The default scene now loads those filtered values directly. Night watch fetches its own 241,679-byte filtered capture on first use. Switching the lamp updates its direct light and reflected intensity. The layout editor, the bake tool and startup recovery from a missing dusk file can still capture the room live. Phones read the same dusk and night files at the same strength and never capture the room themselves. The older studio map is only a fallback for a phone whose dusk file is missing.

To refresh the bake after changing the default desk layout or lighting, start the development server, then run `python scripts/bake-desk-reflections.py http://localhost:5173` from a Python environment with Playwright and Chromium installed. Add `--time night` to regenerate the night-watch capture. The script records the 64 px probe’s complete cube-UV roughness levels into a gzip-compressed half-float texture.

The full-screen terminal defers the 3D module until the prompt is usable or a visitor enters `exit`. In the room, the CSS renderer tracks the single terminal screen. Three.js checks the cabin’s moving shadow casters after its normal transform update. The transition mask renders the computer’s silhouette at 400 × 300.

| Production build on localhost | Art refit at `4fabf97` | Opening optimization |
| --- | ---: | ---: |
| Cold `exit` to desk controls | 7.86 s | 5.03 s |
| Same test with Chromium 4× CPU slowdown | 9.66 s | 6.56 s |
| Estimated live texture storage at the desk | 366.4 MiB | 322.9 MiB |

Timings are medians of three fresh browser launches per revision and CPU setting, measured at 1440 × 900, DPR 1.5, with normal camera motion and an RTX 4090. The regular desk flight is included. The storage estimate uses the visual-history route at 1152 × 720, DPR 1. The oak colour retains its 2K detail, while the normal and roughness use the existing 1K and 512 px maps. The change reduced cold desktop transfer by about 245 KiB on the same local static server. The phone screen mask and the desktop mask each matched their previous pixels exactly. The measured timings exclude Vercel authentication, network latency and laptop-specific GPU limits.

### Walking on a slow frame

At 8 fps the previous controls processed only 80 ms of each 125 ms frame. Walking now uses elapsed time up to 250 ms and checks collisions in short steps. Turning also follows elapsed time. A one-second forward input covered 1.35 m at each of 60, 8 and 4 fps in a controlled timing test. Continuing down the aisle stopped the player inside the wall boundary at all three rates.

During continuous movement, 12 slow frames in a 16-frame sample lower the drawing buffer ratio to 1.0 and then 0.75. A frame counts as slow above 45 ms, or above 29 ms when submitting the draw also took over 20 ms. Sustained inexpensive navigation (120 sampled frames) restores one resolution step. Terminal text and controls keep their native resolution. In a Chromium SwiftShader stress test at 1152 × 720, the old build stayed at 1.5 during two 18-second turns and the new build reached 0.75. Software rendering remained visibly choppy even at the lower setting. This test establishes that the fallback engages under load. Laptop GPU frame rates remain unmeasured.

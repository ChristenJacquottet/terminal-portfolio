# From a desk to Relay 23

Development captures from November 27, 2026. The Apple II is a useful landmark across these images. At first it occupies most of the room you can see. Later captures follow the crew through the grow rack and out onto the ice.

## The desk before the vehicle

![Early desk view with the Apple II centered on a cutting mat and a paper map above it](progression/01-workbench.jpg)

Typing `exit` put the visitor at this desk. The computer, mug and map give us a baseline for comparing later changes to the setting and camera. [Early interactive desk](https://github.com/ChristenJacquottet/terminal-portfolio/commit/550adb1)

## The cassette player gives the desk an owner

![Desk close-up of the Walkman, cassette and orange foam headphones](progression/02-walkman.jpg)

The orange foam pads and thin headband place the headphones alongside the TPS-L2-style player. Selecting an Awesome Mix seats the tape in the player while the visitor keeps their view of the desk. [Walkman and headphones revision](https://github.com/ChristenJacquottet/terminal-portfolio/commit/f5c2aa9)

## The first glimpse of the ice

![Early cabin with bunks to the left and the lit relay hut visible through a round porthole](progression/03-portholes.jpg)

A turn to the left reveals the new setting. The portholes put the desk inside the crawler, and the light across the ice gives the shortwave operator someone to call. [First radio cabin](https://github.com/ChristenJacquottet/terminal-portfolio/commit/33d6465)

## Making room for two people

![Development cutaway and five station views from the two-crew cabin revision](progression/04-two-crew-layout.jpg)

The cutaway records where things fit. Two crew members can take opposite watches, climb into separate bunks, cook at the galley and reach the water and heater at the rear. The five eye-level views record what a visitor could see from each station before free walking was added. [Two-crew layout](https://github.com/ChristenJacquottet/terminal-portfolio/commit/9f82259)

## Details worth walking up to

![Galley with a birch worktop, two mugs, a striped towel and tins along an overhead shelf](progression/05-galley.jpg)

The two mugs sit within reach of one another. The birch worktop and painted cabinet doors show where the shared material atlas landed on the galley.

![Grow rack with labeled seedling trays, a water return underneath and the nursery plate overhead](progression/05-grow-rack.jpg)

The galley tins provide calories. The trays provide fresh greens. The nursery plate connects the garden to the radio story with a note from the crew. “Save seed for Relay 6.” [Walk and surface-material revision](https://github.com/ChristenJacquottet/terminal-portfolio/commit/6dfa4ad)

## One terminal, two views

![Full-screen terminal with an ASCII landscape, a command prompt and fine horizontal scanlines](progression/06-terminal.png)

The seated terminal keeps a one-pixel dark line every three CSS pixels. Opening the original-size PNG makes the effect easier to see. The `crt off` command gives the reader a plain screen.

![First-person view toward the grow rack from the aisle, with walking and inspection controls visible](progression/06-walking.jpg)

This capture includes the walking controls. On leaving the terminal, the scanline layer switches off before the screen shrinks into the Apple II. In the aisle, the rack, its printed plate and the controls all render clearly.

## Giving the cabins a working history

![Three matched camera pairs showing the wheelhouse, bunks and galley before and after the crew refit](progression/07-interior-refit.jpg)

From the driver’s seat, the biggest change sits just under the windshields. The line of handled engine covers follows an interior photograph. The little HF repeater strapped between them belongs to the later crew. At the bunks, the edge of a Blender-modeled blanket folds around the rail. At the galley, an open tin shelf, rubbed cabinet doors and the saved bread heel make Nika’s recipe part of the room. [Interior references and measured rendering cost](relay-23.md#what-informed-the-refit)

![The allocation slip pinned between two portholes, with the automatic headcount of zero crossed out and eleven confirmed by radio](progression/07-dispatch-correction.jpg)

Nika kept the erroneous slip and signed the correction. A visitor can read that somebody called back before learning the rest of the story in the terminal log.

## Through the aft hatch

![No. 23 on the ice at dusk, seen from its front corner with its four windshields, round side windows, ladder and tracks visible](progression/08-exterior.jpg)

Until this revision, visitors knew the crawler by what they could see from inside it. Turning the aft hatch wheel now lets them see how high the bunks and radio bench ride above the ice. Snupp’s original paint keeps the blue stripe, vehicle number and worn metal around the fittings legible as the camera comes closer. The exterior loads on the first trip outside. [Model, license and rendering budget](relay-23.md#model-references)

## Working aboard No. 23

The left image in each pair is draft PR head `58b850c`. The right image is the crew refit. These are in-game captures at polar dusk. The cutaway supplied for the project establishes the vehicle the two operators found. The pockets, textiles and hardware show how they live with it. [Selected references and credits](relay-23-references.md)

![Matched wheelhouse views. The paper chart now stands on a hinged board, and the repeater sits above the pressed engine lids.](progression/09-wheelhouse.jpg)

The original low console stays in place. Three raised lids can be reached from inside the cab. Oleg's bag rides on the seat back within reach of the chart. The small compass sits on the fixed dash.

![Matched berths. The upper bunk is made up in blue-grey wool. The lower terracotta cover has a turned-back end and a patch.](progression/09-berths.jpg)

One crew member is up while the other sleeps. The lower pillow and blanket carry the weight of the last sleeper. The upper bunk has a tight hem aligned with the steel rail.

![Matched views of the galley. A bail-handled kettle sits in the stove fiddle. The formed sink has an integral draining board.](progression/09-galley.jpg)

A pan hangs by its handle to keep the counter clear. The door below the sink was cut from birch and finished with a kick strip to protect its lower edge. The mugs and Nika's saved bread heel stay beside the hob.

![Matched exterior views showing the tool rack below the blue stripe, forward panes and snow meeting the tracks.](progression/09-exterior-wide.jpg)

The offset brackets and straps carry a service scoop without blocking the ladder. The two parked wipers stand off from the flat glass on pivot washers. Both tread trails align with the running gear. The inherited hull and paint are Sergey Gorbatenko (Snupp)'s CC BY 4.0 work. [Original model and modifications](../public/models/kharkovchanka.LICENSE.txt)

![Portrait comparison with four original station and orbit views across the top and their refits below.](progression/09-phone.jpg)

The phone pairs reuse the original camera positions and orientations. During ordinary play the wheelhouse and galley shortcuts now frame their fittings for portrait screens. At the bench, the portrait camera stays inside the hull. Visitors can read Nika's exchange docket on the outbound meter and resume walking where they stopped. [Read the docket in the game view](progression/09-exchange-docket.jpg)

### Cost on the same route

Chromium on Windows, 1152 × 720 desktop and 390 × 844 with touch emulation, both at DPR 1. Each cold browser entered `exit`, selected each station, walked, opened the exterior through the wheel, orbited and returned. The matched phone measurements use the original camera, apart from the repaired opening desk. Each cell reads **before → after**.

| View | Desktop draws / triangles | Phone draws / triangles |
| --- | ---: | ---: |
| Radio bench | 447 / 333,403 → 443 / 314,023 | 188 / 233,063 → 69 / 77,081 |
| Wheelhouse | 28 / 22,608 → 27 / 32,876 | 24 / 17,844 → 24 / 21,522 |
| Berths | 42 / 29,366 → 41 / 39,634 | 25 / 22,598 → 25 / 32,872 |
| Galley | 31 / 38,398 → 33 / 47,782 | 26 / 33,094 → 27 / 39,870 |
| Grow rack | 29 / 29,660 → 29 / 34,770 | 26 / 22,546 → 26 / 21,800 |
| Water and heat | 28 / 20,258 → 28 / 20,794 | 24 / 20,250 → 24 / 20,786 |
| Exterior | 6 / 48,592 → 9 / 57,764 | 6 / 48,592 → 9 / 57,764 |

| Cumulative cost | Desktop | Phone |
| --- | ---: | ---: |
| Opening desk, transfer in KiB | 6,397.0 → 6,097.2 | 5,248.5 → 5,170.7 |
| Opening desk, tracked texture storage in MiB | 371.7 → 366.4 | 162.0 → 113.2 |
| All five bays, transfer in KiB | 6,414.0 → 6,573.2 | 5,265.5 → 5,424.8 |
| All five bays, tracked texture storage in MiB | 397.6 → 397.8 | 188.5 → 147.0 |
| First exterior orbit, transfer in KiB | 7,265.8 → 7,484.5 | 6,117.4 → 6,336.1 |
| First exterior orbit, tracked texture storage in MiB | 434.6 → 434.8 | 225.5 → 184.0 |


Draws and triangles come from Three.js renderer counters for the settled frame. Transfer is the sum of browser Resource Timing transfer sizes for the production preview, including response headers. Texture storage is an estimate of live WebGL `texStorage2D` allocations for recognized formats including mip levels and cube faces. The estimate excludes driver overhead, renderbuffers and untracked formats. The figures include resident desk assets throughout the route.

In a separate run with ordinary camera motion, median time from entering `exit` to the desk controls over three alternating cold launches was 8.11 → 7.82 s on desktop and 5.14 → 4.98 s at phone size. These are local preview timings on the same Windows machine.

The three interior close-ups were also checked on night watch, with the power strip off, and after power was restored. Physical phone GPU performance and a comparison against the missing second vehicle archive remain unverified. [Blender rebuild instructions](relay-23.md#the-crews-working-refit)

## Materials at arm’s length

The left side shows draft head `0ed86dc`. Both sides use the same camera position, orientation and field of view in the production Three.js renderer. The interior detail cameras are positioned from the aisle.

![Matched close views of the driver's seat, engine covers and galley.](progression/10-workstations.jpg)

The green seat pressing carries the leather cushion. The pocket on its back has a separate flap. Across the aisle the cook can fold the splashguard down, turn the tap by its red handwheel and hang a towel on the door.

![Matched detail views of the reading sling and drying mitts, and the strapped stores by the hatch.](progression/10-watch.jpg)

The liner is small enough to fit inside the tan outer mitt. Two books and a pencil ride against the upper bunk rail. At the aft hatch the latched case keeps the replacement meter above the wet floor. Nika’s docket hangs from the clasp. The cans below it have opposite filler orientations and one shared restraint.

![Matched exterior orbit with the new photographic sky behind the original expedition body.](progression/10-traverse.jpg)

The photographer’s sky extends behind the crawler as the visitor orbits. The original fictional relay occupies one stretch of the horizon. Snow colour and tangent normals continue across the two compressed track beds. [Photography and license](../public/textures/polar-exterior.SOURCES.txt) · [Cargo model sources](../public/models/relay-cargo.LICENSE.txt) · [Cabin PBR sources](../public/textures/cabin-pbr.LICENSE.md)

![Phone-sized comparisons. The original camera views are above the same views after the refit.](progression/10-phone.jpg)

### Production route measurements

Each cold run entered `exit`, stopped and walked at all five stations, and opened the exterior through its hatch wheel. Viewports were 1152 × 720 and 390 × 844, both at DPR 1 on the same Windows Chromium installation. Numbers below read **0ed86dc → material refit**. The exterior comparison uses the old camera pose.

| View | Desktop draws / triangles | Phone draws / triangles |
| --- | ---: | ---: |
| Desk | 443 / 314,023 → 443 / 314,023 | 69 / 77,081 → 69 / 77,081 |
| Wheelhouse | 27 / 32,876 → 30 / 37,708 | 24 / 21,522 → 27 / 28,462 |
| Berths | 41 / 39,634 → 44 / 44,466 | 25 / 32,872 → 28 / 37,704 |
| Galley | 33 / 47,782 → 35 / 54,774 | 25 / 28,898 → 26 / 31,570 |
| Garden | 29 / 34,770 → 30 / 39,818 | 26 / 21,800 → 26 / 21,008 |
| Service | 28 / 20,794 → 30 / 35,075 | 24 / 20,786 → 26 / 35,067 |
| Exterior | 9 / 57,764 → 8 / 60,342 | 9 / 57,764 → 8 / 60,342 |

| Cumulative measurement | Desktop | Phone |
| --- | ---: | ---: |
| Desk transfer (KiB) | 6,097.2 → 6,097.8 | 5,170.7 → 5,171.3 |
| After all five bays transfer (KiB) | 6,573.2 → 7,148.0 | 5,424.8 → 5,738.0 |
| First orbit transfer (KiB) | 7,484.5 → 8,316.1 | 6,336.1 → 6,721.5 |
| Desk tracked texture storage (MiB) | 366.4 → 366.4 | 113.2 → 113.2 |
| After all five bays tracked texture storage (MiB) | 397.8 → 409.9 | 147.0 → 150.7 |
| First orbit tracked texture storage (MiB) | 434.8 → 465.3 | 184.0 → 189.0 |

The desk requests no new art. The service pack includes both cargo models and all six material maps. It transfers 277,524 asset bytes on desktop and 165,084 on a coarse-pointer phone. The wheelhouse and galley share enamel maps, and only the wheelhouse requests leather. Both finishes together add 187,002 bytes on desktop and 31,566 on phone. The exterior photograph, reflections and snow load on the first trip outside.

Transfer uses browser Resource Timing, including response headers. Draw calls and triangles come from the settled frame. Storage sums recognized live WebGL texture allocations, including mip levels and cube faces. It includes the resident cabin during the orbit and excludes driver overhead. Physical phone GPU memory and frame pacing remain unmeasured.

Desktop keyboard and emulated touch walking, station selection, visible docket picking, the hatch wheel, orbit and return to the prior cabin pose were exercised. A separate run seated and ejected a cassette, walked into the aft wall, switched the strip off and restored power. At night the guarded aisle lights now drop to battery power. A separate desktop and touch test cut power in the wheelhouse, walked toward the bench by those lights, and restored power by selecting the physical rocker. [Rebuild the assets](relay-23.md#materials-at-arms-length)

## The galley and nursery

The top row in each pair shows the station shortcut. The lower row moves to standing eye height in the aisle, close enough to see how the fixture meets the worktop or how a stalk meets the growing medium. Both sides use the same camera pose and dusk lighting.

![Galley before and after, with a second pair looking down into the bowl](progression/11-galley.jpg)

![Grow rack before and after, with a second pair showing cut stalks and the two crops](progression/11-garden.jpg)

![Galley and grow rack at the same phone viewport before and after](progression/11-phone.jpg)

| Settled frame | Previous draft `3560bfd` | Galley and nursery refit |
| --- | ---: | ---: |
| Opening desk, draws / triangles | 441 / 314,003 | 441 / 314,003 |
| Galley, draws / triangles | 35 / 54,774 | 41 / 76,402 |
| Grow rack, draws / triangles | 30 / 39,818 | 35 / 59,738 |
| Phone grow rack, draws / triangles | 26 / 21,008 | 31 / 39,396 |

The two models load when their bays come into view. Compared with the previous draft, the route through all five stations transferred about 250 KiB more and used about 1.7 MiB more tracked texture storage on each viewport. The opening desk requested neither model. The galley’s wide view also sees the nursery and pays for both. The crop uses one instanced draw per species. Numbers come from cold local production builds at 1152 × 720 and 390 × 844, DPR 1.

A separate 2.5-second continuous look-around in each bay used desktop Chromium at 1440 × 900, DPR 1.5, on an RTX 4090. Median frame intervals in the galley were 17.8 ms before and after. In the nursery they were 17.9 ms before and 17.8 ms after. These samples cover the desktop GPU. Physical laptop and phone frame rates remain unmeasured.

Desktop and emulated touch passed station selection, walking, picking, the hatch, exterior orbit and return to the prior cabin pose. The nursery lamps followed the power strip through an outage and restoration. [Authoring and references](relay-23-references.md#a-floor-plan-for-a-later-rebuild)

## Galley clearances

The red mug used to have a visible handle inside the coffee. Both mugs now have open handles with two exterior attachment points. Three pressed spoons hang by their eyes from hooks under the shelf, clear of the raised stove lid. The ration tins sit on the shelf, the towel rail has two brackets, the folding table bears on the deck, and the saved bread heel lies flat on the board.

![Matched galley close-ups of mug interiors and utensils beside the stove lid](progression/12-galley-clearances.jpg)

The desktop cup and spoon views each used 26 draw calls and 154 resident textures before and after. The portrait spoon view went from 22 to 23 calls with 77 resident textures. The spoon view went from 43,282 to 45,798 triangles. The galley GLB grew by 24,224 bytes and still loads with its bay. A Blender triangle-intersection check found zero crossings across 99 pairs of spoon and fixture meshes. The desktop and emulated-touch routes passed through all five stations and returned from the exterior to the saved cabin pose.


## Fitting the map to the radio bench

The map and its six postcards fit between the porthole and bookshelf. The sheet has 41 mm of clearance to each side. These crops use the same 1200 × 800 opening desk camera before and after.

![Before and after showing the exposed porthole flange and the gap between the map and the bookshelf](progression/13-desk-map.jpg)


## Expedition layout refit

From the wet entrance, you can see the old expedition layout under the changes the crew made. The Apple II and galley occupy the former radio side. Opposite them, a seed ledger sits on the workroom table beside the grow rack and two occupied bunks. The new rear hatch and steps align with the interior wheel. The original destination lettering continues across the door.

![Before and after looking forward from the aft passage and orbiting the rear of the crawler](progression/14-expedition-refit.jpg)

The interior photographs use the same 1.55 m eye height and facing relative to the hull. The exterior photographs use identical world-space cameras. The finished dimensions, original compartment order and crew modifications are marked on the [deck plan](progression/14-expedition-plan.svg).

### Rendering costs

Cold local production builds of the merged PR #4 and this refit ran the same route in Chromium at DPR 1. Desktop used 1152 × 720. Emulated touch used 390 × 844. Values below are **before → after**. Draws and triangles cover the displayed frame. Transfer is cumulative browser transfer. Texture storage counts observed WebGL allocations and excludes driver overhead. The rooms have moved, so their shortcut cameras frame the same activities from different positions.

| View | Desktop draws | Desktop triangles | Touch draws | Touch triangles |
| --- | ---: | ---: | ---: | ---: |
| Opening desk | 443 → 387 | 314,023 → 316,529 | 70 → 76 | 77,221 → 84,684 |
| Wheelhouse | 30 → 34 | 37,920 → 28,755 | 27 → 32 | 30,242 → 23,255 |
| Berths | 41 → 38 | 42,860 → 58,265 | 27 → 27 | 37,466 → 33,113 |
| Galley | 41 → 39 | 78,918 → 53,267 | 27 → 38 | 46,662 → 48,973 |
| Nursery and mess | 36 → 41 | 63,962 → 66,717 | 31 → 33 | 39,500 → 39,359 |
| Aft vestibule | 30 → 29 | 31,375 → 34,696 | 24 → 25 | 25,411 → 27,189 |
| Exterior | 8 → 10 | 60,342 → 62,640 | 8 → 10 | 60,342 → 62,640 |

| Cumulative cost | Desktop | Emulated touch |
| --- | ---: | ---: |
| Desk transfer | 5.716 → 5.717 MiB | 5.051 → 5.053 MiB |
| Transfer after the fifth station | 7.009 → 7.041 MiB | 5.872 → 5.904 MiB |
| Transfer after exterior orbit | 8.150 → 8.205 MiB | 6.833 → 6.887 MiB |
| Tracked texture storage at the desk | 356.1 → 320.2 MiB | 157.9 → 157.9 MiB |
| Tracked texture storage after exterior orbit | 454.7 → 419.4 MiB | 220.6 → 226.3 MiB |

The desk request contains the Apple II, bench and peripheral fittings. The vestibule mesh adds about 31 KiB when the aft bay loads. The exterior hatch adds about 24 KiB on the first trip outside. Its second draw reuses the hull texture for the door paint. The extra desk triangles include the opposite flank's portholes, side-door fittings and raked glazing. The berth and nursery can now appear together from the aisle. Which desk materials reach the GPU depends on the sightline.

Desktop and emulated touch passed station shortcuts, walking, the working hatch, exterior orbit and return to the saved pose. The desktop route also inspected the exchange docket, inserted and ejected a cassette and restored power from standby. Physical laptop and phone frame times remain unmeasured.

## The sheltered mess

The crew kept the wheelhouse, radio-side bench and galley on the expedition plan. They turned a two-tier grow rack across the foot of the bunks and mounted dry stores and a return tank under its lower tray. The old berth wall now separates a sleeper’s pillow from the grow lamps. From the bench, the cook can see across the service rail into the mess. At the stern, the wet entry and the repair bench have their own doorways. [Plan of the fitted geometry](progression/15-sheltered-mess-plan.svg)

![Walking-height views of the passage, corner bench, vise and galley](progression/15-sheltered-mess.jpg)

The first row below looks across the mess from the same 1.55 m eye height. The second uses the same exterior camera on each revision. The new ladder, wheel and kick plate register to the last port porthole. The two forward cab doors retain their outlines and hardware. The aft port door is the playable boarding point.

![Prior draft and sheltered mess from matching interior and exterior cameras](progression/15-mess-hatch-comparison.jpg)

[Portrait touch views of the bunks, grow rack and boarding wheel](progression/15-sheltered-touch.jpg)

The bench cushions, bolsters, stitched edges, table pedestals and enamel bowls share a 59,596-byte Blender-authored GLB. The nursery gains 10,448 bytes for the fitted cases, straps and plumbing changes. The room reuses the existing upholstery, painted-metal and timber surfaces. The workshop vise, tracing and mitred serving rail are built in the bay mesh code. The new props introduce no third-party licenses. The exterior retains Snupp’s original port-side paint around the ladder. [Exterior credit](../public/models/kharkovchanka.LICENSE.txt)

### What the layout costs

Cold local production builds at DPR 1. Each pair compares the preceding draft with the sheltered mess. Desktop used 1152 × 720 and touch emulation used 390 × 844. The station shortcuts now frame the activities in their new positions. Triangles include visible adjacent bays. Transfer is cumulative. Texture storage counts observed WebGL allocations and excludes driver overhead.

| Station | Desktop draws | Desktop triangles | Touch draws | Touch triangles |
| --- | ---: | ---: | ---: | ---: |
| Opening desk | 387 → 387 | 316,529 → 316,961 | 76 → 76 | 84,684 → 84,900 |
| Wheelhouse | 34 → 33 | 28,755 → 24,339 | 32 → 32 | 23,255 → 24,227 |
| Bunks | 38 → 50 | 58,265 → 84,098 | 27 → 40 | 33,113 → 71,741 |
| Galley | 39 → 44 | 53,267 → 63,409 | 38 → 40 | 48,973 → 50,557 |
| Grow rack and mess | 41 → 59 | 66,717 → 85,029 | 33 → 46 | 39,359 → 78,569 |
| Aft vestibule | 29 → 33 | 34,696 → 44,406 | 25 → 29 | 27,189 → 34,114 |
| Exterior | 10 → 9 | 62,640 → 62,678 | 10 → 9 | 62,640 → 62,678 |

| Cumulative cost | Desktop | Touch |
| --- | ---: | ---: |
| Desk transfer | 5.717 → 5.718 MiB | 5.053 → 5.053 MiB |
| Transfer through five stations | 7.041 → 7.108 MiB | 5.904 → 5.971 MiB |
| Transfer through exterior orbit | 8.205 → 8.272 MiB | 6.887 → 6.955 MiB |
| Texture storage at desk | 320.2 → 320.2 MiB | 157.9 → 157.9 MiB |
| Texture storage after orbit | 419.4 → 406.8 MiB | 226.3 → 222.5 MiB |

The bunks and garden carry the largest increases. Their views can include the dining furniture, both crop tiers and the adjacent work area. Each plant species shares one instanced mesh. Loaded bays now use their fitted bounds for culling, and small printed labels use smaller textures. The new mess mesh streams with the garden.

Desktop and emulated touch completed all five shortcuts, walking, picking the hatch, exterior orbit and return to the saved position and orientation. The exchange docket opened from the aisle. Cassette insertion and ejection, standby power, and night lighting also passed. A flood test of the 0.18 m player radius found connected walking routes to both sides of the galley rail, the shower, the workshop and the inner boarding threshold. Laptop and physical phone frame times remain unmeasured.

## Expedition interior before the refit

![Opposite views of the Blender reconstruction show the engine enclosure, transverse berths, mess, radio room and aft service partitions inside the painted hull.](progression/16-expedition-cutaways.jpg)

The driver and navigator sit on opposite sides of the diesel enclosure. The two cab berths run across the vehicle behind them. Through the partition door, six main berths share a compartment with the mess table. The radio operator has a separate work surface. Farther aft, the galley, washroom, drying space and entrance vestibule each have a threshold. Both forward side doors line up with the seats. The viewer offers two cutaways, a deck plan, a side section, the exterior and ten interior viewpoints.

![Same camera at the forward port door with two berths fitted and after removal. The seats, engine case and bulkhead stay in place.](progression/16-forward-cab.jpg)

Choose **Forward port door**, then switch between **Expedition fit** and **Cab berths removed**. Four mounting sockets mark the crew’s first alteration. Zakharov’s contemporary drawing establishes the room order. Engage Studios’ later reconstructions guide the furniture and section heights. The Engage side elevation shows five circular windows on the visible flank. The fitted interior follows the four openings on each side of Snupp’s exterior. Exact furniture dimensions, upholstery and paint are inferred. [Reference notes](relay-23-references.md#period-reconstruction)

The standalone viewer loads a 1,281,420-byte interior and the existing 863,852-byte exterior. The interior contains 75,950 triangles in 48 mesh batches. The sampled cutaway frame submitted 95 draw calls and 238,810 triangles including the exterior and shadow pass. In a cold production run, the terminal requested neither the period entry module nor its interior model. Desktop (1280 × 840) and emulated touch (390 × 844) covered all views, berth switching, camera input and partition height. The exterior link opens the study in a separate tab and the original cabin remains accessible. Physical-device frame times are unmeasured.

Rebuild the model with Blender and the repository’s npm dependencies installed: `blender -b --python-exit-code 1 --python scripts/build-period.py`. [Blender source](../scripts/build-period.py)

## Radio room and desk fit trial

![Matched expedition and converted booth views above a dimensioned deck plan and a seated view of the Apple II.](progression/17-radio-fit.jpg)

Open `period.html?view=fit&state=radio-fit` and change **Vehicle state** to compare from the same camera. **Radio-room measured plan** shows the galley cutback. **Seated at the Apple II** shows the view from the chair. The terminal and historical download still use their existing scenes.

The oak top measures 2.04 × 0.98 m. The desk and loaded rack in their original arrangement span 2.88 m along a wall, exceeding the 1.82 m booth by 1.06 m before allowing for wall clearance. This trial turns the loaded rack across the aft end of the desk with a 50 mm gap. Its controls face the galley. The cab door, step and forward bulkhead occupy their original positions. A recessed runner, cut rail hangers, empty fixings and a strip of exposed liner mark the removed booth.

The replacement sink return stands 0.90 m aft of the old bulkhead, measured between their centre lines. The stove turns a quarter turn, the complete sink unit shifts 0.46 m forward and the draining board moves 0.60 m aft. The new pocket has 0.68 m between the loaded rack and the closed oven handle. The chair in keyboard position leaves about 0.52 m to the bunk envelope. The bottle, provision rack and folded galley fittings are set aside. Appliance servicing, the open oven door and chair motion need a separate review if this layout is selected.

The trial loads the existing Apple II, oak desk, chair, personal desktop objects and populated home lab at their original scale. Its replacement structure loads on selection. Desktop and emulated touch covered the state switch, shared trial URL, cutaway, seated view and plan. A Blender triangle check found no intersections between the placed desk, chair, loaded rack, stove, sink or draining board, or between those assemblies and the partitions or main berths. To regenerate the replacement geometry, run `blender -b --python-exit-code 1 --python scripts/build-period.py -- --radio-fit`.

## Compact radio bench

![Matched cutaways of the oak desk and compact bench, followed by two seated views showing the Apple II and the front of the loaded rack.](progression/18-compact-radio.jpg)

The second fit uses a 1.48 × 0.70 m wall-mounted bench with a notch for the rack. The Apple II, personal objects, chair and rack retain their original size. The 1.03 m expedition shelf moves 45 mm toward the cab and 90 mm higher. It holds the globe, cameras and clapperboard beside the porthole. Shallow trays under the telephone hold the notebook and small test equipment.

| In the installed position | Full oak desk | Compact bench |
| --- | ---: | ---: |
| Worktop width × depth | 2.04 × 0.98 m | 1.48 × 0.70 m |
| Chair back to bunk envelope | 0.52 m | 0.77 m |
| Galley partition moved aft | 0.90 m | 0 m |
| Rack controls face | Galley | Seated operator |

Open `period.html?view=fit&state=compact-radio` and switch vehicle states for the matched cutaway. The **Seated at the Apple II** and **Rack from the chair** views share an eye position. The measured plan shows the bench width and the passage with the chair at the keyboard. The galley uses the expedition fittings. The surviving ends of the old door runner stop on either side of the chair. Clearances describe the model in this position. Pulling out the rack for service would require moving the chair.

The new Blender structure loads when this fit is selected. Both desk trials share the same equipment models. Rebuild the bench, shelf and partition geometry with `blender -b --python-exit-code 1 --python scripts/build-period.py -- --compact-radio`.

## Full oak desk behind the navigator

![The compact bench and forward oak desk from one cutaway, followed by the computer and rack seen from the same chair.](progression/19-forward-radio.jpg)

Open `period.html?view=forward&state=forward-radio`. **Navigator to galley** holds the camera in the same place when switching between the expedition, compact and forward fits. **Radio-room measured plan** shows the footprint. **Seated at the Apple II** and **Rack from the chair** share an eye position.

The oak top measures 2.04 × 0.98 m and runs from x = −2.52 to −0.48 m. It crosses the former starboard half of the cab bulkhead at −1.52 m. A capped jamb, short overhead channel ends and flush threshold marks trace the cut. Four pairs of bolts secure the starboard boarding door from inside. Its outline, handle and glazed porthole survive behind the workstation. The expedition shelf carries the cameras and clapperboard between the two portholes. The galley wall stands at its original +0.30 m.

| Loaded rack at the aft end of the desk | Along-hull footprint | Result at the installed offset |
| --- | ---: | --- |
| Straight | 0.70 m | Fits alongside the desk |
| 15° toward the chair | 0.72 m | Fits and turns the controls toward the operator |
| 20° toward the chair | 0.73 m | Clips the desk edge |

The navigator seat stays upright with about 6 cm between its back and the desk at their closest approach. A second test moving the desk 25 cm farther forward intersected the seat. To clear the driver's route, the two removable cab berths, former cab door leaf and raised step are lifted. A 0.60 m diameter body swept from behind the driver, across the old berth bay and behind the parked chair cleared the modelled furniture and partitions. This checks the route in the installed position. Rack servicing and chair travel are separate clearances.

The 158,852-byte model contains the cut framing, door fixings, shelf and partitions. Equipment instances are shared with the other trials. Rebuild its geometry with `blender -b --python-exit-code 1 --python scripts/build-period.py -- --forward-radio`. Desktop and phone-sized Chromium covered state switching, direct links, cutaway, measured plan and both chair views.

## Radio-room keepsakes and rack return

![The same seated rack view before and after the turn, with the fitted wall and measured deck plan below.](progression/20-radio-workstation.jpg)

Open `period.html?state=forward-radio&view=liner` for the wall or choose **Rack from the chair** to inspect the controls. The rack now sits square to the oak desk with its back toward the galley. Its along-hull span falls from 0.72 to 0.39 m and its aisle-side edge sits 0.15 m farther toward the starboard hull. The gap between the oak top and the rack is 0.34 m along the hull. The desk lamp projects into part of that gap. A swept 0.60 m diameter body still clears the driver’s route with the chair parked.

The original travel map and six postcards fit between the portholes. The Dallas skull hangs above the aft porthole, the Taylor racquet rests on sleeved pegs, and the Réunion print hangs below the radio shelf. The forward fit uses the existing desk and fittings packs for these pieces. The labelled isolator, frequency card and clipped cable to the rack power strip were made for the conversion. These fittings are visual props in the study.

The map requests the existing 156,804-byte WebP on first selecting this fit. No additional GLB is required. The study batches fixed prop geometry by material. In the **Starboard desk wall** view, a desktop Chromium render submitted 504 draw calls and 449,610 triangles. With the keepsakes hidden at the same camera it submitted 450 calls and 426,232 triangles. These are submitted geometry counts, not frame-time measurements. Desktop and emulated touch covered the wall, desk, rack, plan, state switching and a direct link back into the fit.

## Port grow bay and workshop

![Matched expedition and conversion cutaways above the view from the Apple II chair and the measured port bay plan.](progression/21-port-work-bay.jpg)

In `period.html?state=port-bay&view=bay`, switch to **Expedition fit** to see the original six berths at the same camera. **Port bay from the desk chair** looks across from the seated Apple II eye position. **Port bay measured plan** locates the old footplates and shows the tested path in green.

The four original fixing centres enclose 1.79 × 1.77 m. Cut tube ends, empty brackets and scratches mark the lift-out. The grow rack occupies 1.68 × 0.57 m along the port hull, with two lit tiers, a return tank and storage below. The 1.01 × 0.55 m worktop turns across the aft end. A spare pump impeller and its O-ring sit on a cloth by the bolted vise. The aft table and seats retain their expedition positions.

A 0.80 m diameter, 1.73 m tall sweep cleared the parked desk setup and fixed fittings along both legs of the marked path. The nearest workshop and mess surfaces have 0.46 m between them. At the bow, the original lower cot serves as the solo bed and the upper carries a strapped crate and closed equipment case. Returning both frames leaves 0.33 m fore-and-aft between the driver’s seat back and the nearest bunk frame. The former 0.60 m route behind that seat intersects the bunk. The green route measures midship circulation only.

The Blender source is `scripts/port-bay.py`. Rebuild with `blender -b --python-exit-code 1 --python scripts/build-period.py -- --port-bay`. The trial adds a 166,292-byte model and reuses the existing 231,096-byte grow asset. The two plant species share instanced geometry and the four handwritten labels use one texture. Both models load on first selecting this trial from the previous desk fit.

| Desktop production view | Forward desk trial | Port bay trial |
| --- | ---: | ---: |
| Matched cutaway | 792 calls / 778,539 triangles | 830 calls / 836,555 triangles |
| From the desk chair | 261 calls / 226,903 triangles | 283 calls / 256,075 triangles |

Counts are Three.js render submissions at 1240 × 800. Desktop Chromium and a 390 × 844 touch viewport covered the cutaway, plan, seated view, state switching and shared links. The playable terminal-to-desk transition and its original garden were also checked.

## Mess provisions and under-bunk spares

![The pantry strip and the space beneath the cab cot, each shown empty and stocked from the same camera.](progression/22-cabin-stores.jpg)

In the port bay trial, choose **Mess provisions** or **Under the cab bunk**. A slotted delivery crate keeps five food tins in sight. A gasketed rice bin and a repaired slat box of onions and bagged dry goods sit farther down the runners. A removable pin holds the bins for travel. Each bin can slide to the near end after the preceding ones are removed. A 12 cm lift there clears the old cot footplate on the way into the aisle.

Three trays beneath the lower cot carry the drained service can, two spin-on diesel filters and coiled return hose, and a strapped canvas tool roll. Each tray has a folding wire grip and a deck-mounted keeper. With the keepers released, the modeled envelopes clear the cab fittings through 25 cm of forward travel. These are static fittings in the viewer. The 80 cm midship walking route still clears the stowed hardware.

The stores were authored in Blender in `scripts/port-stores.py` and ship inside the existing port-bay model. The file grew by 225,380 bytes to 391,672 bytes. At the same desktop pantry camera, render submissions went from 273 calls and 251,563 triangles to 285 calls and 275,717 triangles. The cutaway was checked on desktop and at a 390 × 844 touch viewport.

## Aft airlock and winter reserves

![Matched vestibule views, forward equipment wall, measured hatch approach, ration shelves and under-cot organizers.](progression/23-aft-airlock.jpg)

Open `period.html?state=port-bay&view=entry` for the boot bench, parka and charge controller. Choose **Scavenging gear by the hatch** to turn to the pack, respirator, goggles, recovery tools and stowed sporting gun. A surplus ammunition can sits below the rack. Two diesel cans and three salvage cases ride low, with the quarantine case marked “UNSORTED / DO NOT POWER”. The six original porcelain fuse holders and their conduits remain visible.

The period inner door has been rehung to park on the passage side of the insulated frame. **Aft airlock plan** traces a 0.52 m diameter, 1.73 m high sweep from the mess passage through the open inner door to the inside face of the outer hatch. It includes the turn past the parked door. This is a geometric clearance check of the cutaway. The boarding hatch, controller and stored gear are static here.

The pantry takes eight bulk cartons on two shelves over the three floor bins. Its frame rises roughly 12 cm above the mess tabletop. Three lift-out trays carry eighteen wrapped bundles under the sleeping cot, above the existing can, filters and tools. The 0.80 m midship route and 25 cm forward drawer travel still clear the loaded furniture. The floor bins can slide forward and rise 2.7 cm beneath the first shelf to clear the old footplate.

The Blender sources are `scripts/aft-airlock.py` and `scripts/port-stores.py`. Rebuild with both `--port-bay` and `--forward-radio` as separate runs of `scripts/build-period.py`. The port trial model grows from 391,672 to 667,056 bytes. Separating the hinge geometry adds 6,448 bytes to the forward-desk structure. The new fittings share the existing material families and texture sources. From the matched desktop wet vestibule camera, render submissions dropped from 255 calls / 211,266 triangles to 117 / 139,988 by omitting the workstation hidden behind the bulkhead. The pantry view rises from 285 / 275,717 to 323 / 301,433. The renderer draws the study on demand.

Production Chromium checks covered the supplied vestibule pose, both equipment walls, the two clearance plans, the pantry and under-bunk close-ups, switching back to the period fits, and returning to the desk on desktop and a 390 × 844 touch viewport. The playable terminal exit and garden also passed their smoke check.

## Aft drying locker and galley opening

![The expedition drying locker beside the converted utility core, and the same mess-table view before and after opening the galley.](progression/24-utility-core.jpg)

Open **Life support locker** in the **Port workshop and utilities** state. From the same doorway, switch to **Forward oak desk** to see the three expedition coats and full-width rail. In the solo conversion, 35 cm of that rail dries the gloves. Three differently sized batteries sit on a restrained plywood shelf above the original heater coil and grid. The main cutoff is at arm height beside the water tray. The clear lines run from the covered hopper through two numbered filter housings, with a separate raw-melt jug. A small pump serves the washroom. The DC pair passes through the opposite partition toward the original fuse panel.

**Galley from the mess** shows the 1.43 m opening between the old jambs. A metal cap covers the cut edge above the original folding fittings. **Aft circulation plan** shows the shared route to the wet vestibule and the washroom. Parking the glazed washroom door inward exposes the water equipment and clears the basin and WC. A 0.52 m wide, 1.73 m high envelope swept the three doorways against the modeled fittings with the doors in the positions shown. The 0.80 m midship route still clears the furniture.

The new fittings are original Blender geometry in `scripts/utility-core.py`. The shared locker frame is in `scripts/period-service.py`. The two on-demand trial models together grew by 201,528 bytes. The port model gained 11,064 triangles. Both files retain their existing 256 × 1 occlusion ramps and share the cabin textures. At the matched 1240 × 800 utility doorway view (`view=utility`), renderer submissions rose from 288 draws / 233,493 triangles to 307 / 250,165. These counts include shadow passes. The production build and Chromium checks covered the cutaway, the deep-linked locker, switching fits, the galley sightline and the plan at 1240 × 800 and 390 × 844.

## The solo washroom, mess and forward cab

![Matched washroom, mess and navigator views before and after the solo refit.](progression/25-solo-winter-fit.jpg)

In **Solo winter fit**, the aid cabinet bolts to the liner over the basin. Foam sleeves stop short of the shower mixer and cistern joints. The water bladder is strapped down beside the shower, with the floor drain exposed. Two rebent stays support the basin from below. The offset flush pipe enters the back of the WC below its seat. Select **Shower corner** to inspect the fit.

At the mess, the window seat carries a folded blanket and supplies. One enamel cup holds down a corner of the map, with a clamp lamp and field book beside it. The folded copy in the cab uses the same print beside a strapped receive-only radio. The four windshield quilts fasten individually overhead. A flashlight and sheathed rescue hammer clip to the port liner beside the driver.

The road artwork in `art/dfw-field-map.svg` is an original schematic. The highway fork at Denton and the east–west connections between Fort Worth and Dallas follow the regional district map. The grease-pencil marks and margin note belong to the fictional trip. The two sheets share one embedded 960 × 620 print. The Blender sources are in `scripts/solo-fittings.py`. [TxDOT Dallas District map](https://www.txdot.gov/content/dam/docs/district/dal/dallas-district-map.pdf)

The converted model grew from 879,880 to 1,148,992 bytes. Separating the removable cups, chart and plumbing added 11,948 bytes to the historical viewer model, which still has 75,950 triangles. Desktop measurements below include shadows and use the previous and new models at identical camera positions.

| 1240 × 800 view | Draw calls, before → after | Triangles submitted, before → after |
| --- | ---: | ---: |
| Washroom fittings | 297 → 315 | 246,197 → 258,465 |
| Route planning at the mess | 333 → 357 | 304,003 → 319,902 |
| Navigator’s chart table | 269 → 287 | 215,412 → 228,761 |

The 0.52 m aft route and 0.80 m midship route cleared the loaded geometry. The washroom door swept 65° from its parked position to closed, checked at one-degree intervals against the new fittings. The production cutaway was checked on desktop and at a 390 × 844 touch viewport, including switching from the solo fit back to the expedition objects.

## A radio on the bench, supper on the stove

![The same five cameras before and after the field repairs, showing the radio bench, galley, sleeping stack, mess plotting frame and cable run.](progression/26-field-repairs.jpg)

In **Solo winter fit**, **Field repairs** switches the geometry at the current camera position. The six new eye-height and close inspection views include a separate look at the provision shelf from the stove. Copied view links retain the comparison setting and camera pose.

The repair bench retains the vise. A dismantled receiver and its vented lid sit on three salvaged boards, with loose hardware grouped in two shallow tins. The galley still uses the expedition range and sink. The last-bottle note hangs by the skillet, and an elastic loop keeps salt, oats and tins on the shelf. Across the cabin, the sleeping bag has a stitched foot and a turned-back lining. A rolled groundsheet and parts tote share the upper frame with one of the original strapped cases. A heavy flashlight and a closed holster hang beside the pillow. Overhead, the utility wiring follows the ribs and branches toward the lamps. At the mess, the old plotting frame still shows around the pencilled dusk listening log.

All additions are original geometry from `scripts/field-repairs.py`, using the existing cabin surfaces. The port fit GLB grew from 1,148,992 to 1,542,452 bytes (+393,460 bytes), including the removable before geometry. The six comparison views share that download. These are production Chromium renderer counts including shadow passes, measured at 1240 × 800 against the preceding build.

| View | Draw calls, before → after | Submitted triangles, before → after |
| --- | ---: | ---: |
| At the repair vise | 360 → 384 | 329,877 → 362,826 |
| Along the galley counter | 378 → 397 | 289,949 → 314,621 |
| Cab sleeping stack | 388 → 415 | 351,257 → 389,314 |
| Mess wall radio log | 330 → 348 | 264,999 → 286,777 |
| Wiring above the work bay | 362 → 387 | 324,977 → 362,654 |

Checked both settings at 1240 × 800 and a 390 × 844 touch viewport, including reopening a shared Before view and switching back to the historical fit. Geometry sweeps clear the 0.80 m midship route, the 0.52 m aft route and the 65° washroom door swing. The 25 cm under-cot tray travel and pantry extraction envelopes also clear the added fittings. The terminal, opening desk and playable garden passed a separate loading check.

## Weathered surfaces in the solo winter fit

![Matched views of the repair bench, sleeping stack, galley and vestibule with the base and weathered finishes.](progression/27-field-surfaces.jpg)

Open **At the repair vise** in **Solo winter fit** and alternate **Base surfaces** and **Weathered surfaces**. The radio, loose tools, vise and sleeping stack stay in place. The original before-repairs setting is also available. The historical fit keeps its original surface treatment.

The worktop now shows knots and polished, oil-darkened grain around the vise. Fine scratches break up the sink and hardware reflections. The liner's paint chips concentrate near mounting seams, glazing and the kick zone. The sleeping bag and pack use a shared woven surface. A transparent ImageGen sheet supplies the tape repair, the flaked SPARES stencil on the upper bunk case, and two hand-placed worktop stains. The sources, channel conventions and metric repeats are recorded with the textures. [Material sources and licenses](../public/textures/field-pbr.LICENSE.md)

| Measured at the repair vise | Desktop, 1240 by 800 | Touch viewport, 390 by 844 |
| --- | ---: | ---: |
| Weathering textures requested | 622,378 bytes | 139,416 bytes |
| Additional allocated RGBA8 texture storage, including mipmaps | 17.08 MiB | 4.27 MiB |

The maps load on the weathered solo setting. The port GLB grew by 16,896 bytes to separate chipped paint from paper and hardware. At the desktop vise view the previous build submitted 384 draws and 362,826 triangles, and the weathered build submitted 398 draws and 362,566 triangles including shadows. The new base and weathered settings both submitted 398 draws in that view. Production Chromium checks covered seven views, retained camera poses, both texture sizes, color and data map assignments, and returning to the expedition materials. The terminal exit and playable garden passed their separate loading check. GPU allocation measurements cover RGBA8 textures observed through WebGL in Chromium, including sRGB variants. They do not measure frame rate on a physical phone.

## Scavenged fittings in the solo winter cutaway

![Matched views of the repair bench, wet vestibule, stove and upper sleeping stack before and after fitting sourced objects.](progression/28-scavenged-fittings.jpg)

Open **At the repair vise** in **Solo winter fit**. Switch **Field repairs** between **Weathered surfaces** and **Scavenged fittings** to hold the camera and lighting still while comparing the models. At the bench, only the receiver face came from the donor radio. The loose lead, exposed board and removed cover belong to the repair already in progress. The vise is a separate casting from a larger garage bench. A gardening trowel hangs between the screwdrivers and the cabin bus, with motor oil down on the catch tray.

At the hatch the rucksack hangs from the old peg, the bolt cutters and prybar sit in the existing clips, and the timber crate supports the labeled electronics case. The stove carries a cast skillet, four squat tins stack behind the shelf cord, and a bound bedroll fits beside the upper-cot spares. Twelve CC BY 4.0 sources were adapted. The Blender fitting script takes the source GLBs listed in the credits and applies the project palette and per-prop mesh and texture budgets. [Artist credits and modifications](../public/models/salvage/CREDITS.md) · [Source fitting script](../scripts/build-field-salvage.py)

| Repair-bench measurements | Desktop, 1240 × 800 | Touch viewport, 390 × 844 |
| --- | ---: | ---: |
| Four visible-bay GLBs, encoded bytes | 273,272 | 162,780 |
| Additional allocated RGBA8 texture storage, including mipmaps | 10.37 MiB | 2.59 MiB |
| Color pass draw calls, previous → fitted | 109 → 120 | 98 → 108 |
| Color pass triangles, previous → fitted | 142,472 → 147,696 | 129,363 → 135,623 |
| Draw calls on a shadow refresh, previous → fitted | 398 → 425 | 387 → 413 |

Chromium used the same camera and the previous weathered GLB from `9e7ad1c` for the baseline. The shared port-bay geometry grew by 45,564 bytes to isolate the replaceable fittings. Loading all twelve donor GLBs transfers 710,160 bytes on desktop or 452,208 on the touch viewport. At the full port cutaway the desktop color pass rose from 761 to 787 calls and from 760,904 to 798,840 triangles. The viewer draws on demand. These counts describe rendered frames on the test machine.

Verified all four repair settings, the expedition fit, five camera positions at both sizes, the failed-download fallback and retry, and the separate terminal-to-desk and garden paths. The 0.80 m midship route, 0.52 m aft route, washroom door swing and cargo withdrawal envelopes clear the fitted geometry.

## Six months on the road

![Seven matched views of the boarding rack, field jacket, boot grate, mess stores, repair bench, berth and washroom. The earlier fit is on the left.](progression/29-six-month-loadout.jpg)

At the boots, a left and a right tread turn toward the seat. Farther into the cabin the impressions fade. The coat hangs from a short strip sewn into the collar. A milk crate holds a folded sack of flour and three tins under the table. The carton on the upper bunk has two cords looped back to the old berth rails. Beside the shower, a pair of wood cleats carries the filter tin on a closed hard case. The worn tape and freight paint identify where particular loads came from. [Artists, licenses and adaptations](../public/models/salvage/CREDITS.md) · [Generated marks and PBR sources](../public/textures/field-pbr.LICENSE.md)

In `period.html`, choose **Solo winter fit** and alternate **Scavenged fittings** and **Six months on the road**. The camera stays put. **The spare mess seat** shows the dropped layer up close. **Deck beside the repair bench** shows the grease on the route into the work bay. Both finishes share the same weathered base and lighting.

| Desktop camera | New gear and wear maps | Color-pass calls, previous → six months | Triangles, previous → six months | Additional RGBA8 storage |
| --- | ---: | ---: | ---: | ---: |
| Boarding vestibule | 297.4 KiB | 146 → 152 | 159,760 → 176,323 | 8.10 MiB |
| Under the mess table | 341.2 KiB | 86 → 100 | 112,336 → 126,453 | 8.51 MiB |
| Washroom corner | 181.9 KiB | 26 → 33 | 36,349 → 39,195 | 12.82 MiB |
| Full port cutaway | 967.2 KiB | 811 → 851 | 798,840 → 880,860 | 23.19 MiB |

Each measurement started in a fresh Chromium page at 1240 × 800 or a touch viewport at 390 × 844. The transfer column counts encoded GLB and wear-map response bodies requested when switching from the previous fit. Separately, the shared solo-fit GLB grew by 91,740 bytes to split replaceable objects and carry their mounts. The largest addition across ten tested interior views was 349,398 bytes on desktop and 283,482 bytes on the touch viewport. At the touch mess view, calls rose from 59 to 72 and triangles from 65,898 to 79,639. The complete touch cutaway added 811,134 bytes and 5.84 MiB of RGBA8 storage with mipmaps. These are on-demand render counts. Hardware frame rates on the owner's laptop and a physical handset remain unmeasured.

Production checks covered eleven matched camera pairs at each size, all previous finish settings, the period fit, and a deliberately failed boot download followed by a successful retry. Swept triangle tests cleared the 0.80 m midship and 0.52 m aft paths, the washroom branch, the 65-degree washroom door sweep, and the three cargo withdrawal envelopes. The terminal exit, opening desk and playable garden passed their separate loading check.

## Salvage robotics refit

![Eleven pairs from the same cameras. The six-month fit is on the left and the refit is on the right.](progression/30-salvage-robotics.jpg)

On the bench, the loose rotor bell is parked beside the open motor, with the board clamped for soldering and the optical head unplugged. In the galley, the old folding seat leaves four fastener scars. The reused wood leaf now holds a serving lip and three utensils. The wet utility gloves hang by their cuffs above the strapped battery bank. [Artists, licenses and editable sources](../public/models/realism/CREDITS.md)

In `period.html`, choose **Solo winter fit**, then a close-up. Alternate **Six months on the road** and **Salvage robotics refit** under **Field repairs** to compare the same pose and lighting. The gallery also includes the pantry cartons, both upholstery colors, the field coat, the lower cot and the washroom porcelain.

| Camera | Additional cold transfer | Color-pass draws, six months → refit | Triangles, six months → refit | Change in RGBA8 texture storage |
| --- | ---: | ---: | ---: | ---: |
| Desktop · Motor and vise | +370.1 KiB | 104 → 107 | 132,600 → 142,928 | +18.89 MiB |
| Desktop · Stove and drainboard | +364.8 KiB | 106 → 113 | 94,584 → 107,810 | +13.27 MiB |
| Desktop · Utility locker | +497.4 KiB | 52 → 54 | 62,356 → 75,386 | +12.81 MiB |
| Desktop · Mess upholstery | +583.1 KiB | 80 → 81 | 80,018 → 88,485 | +14.95 MiB |
| Desktop · Cab cot | +597.8 KiB | 150 → 155 | 162,466 → 163,465 | +21.39 MiB |
| Desktop · Full port cutaway | +609.2 KiB | 869 → 888 | 880,860 → 956,496 | -4.78 MiB |
| Phone · Motor and vise | +125.2 KiB | 81 → 84 | 101,374 → 111,702 | +0.97 MiB |
| Phone · Stove and drainboard | +181.6 KiB | 35 → 40 | 53,650 → 62,523 | +0.56 MiB |
| Phone · Utility locker | +115.0 KiB | 44 → 46 | 52,531 → 59,263 | +0.60 MiB |
| Phone · Full port cutaway | +816.3 KiB | 869 → 888 | 880,860 → 956,496 | +14.84 MiB |

These are production Chromium measurements at 1240 × 800 and 390 × 844 with touch emulation. Each finish started in its own fresh browser context. Transfer is the difference in the sum of encoded resource bodies after streaming settled. The GPU column counts 2D RGBA8 and sRGBA8 allocations with mipmaps. The cutaway renders on demand. Frame rates on a physical handset and the owner’s laptop remain unmeasured.

The shared port-bay and forward structural GLBs grew by 15,360 and 4,288 bytes respectively to split removable pieces. Near the workbench, full-size receiver and vise maps retain their original material response. The disassembled motor, boards, tools and bins use a shared 89,408-byte GLB and two draws. The desktop hero views exceed the earlier 350 KiB trial target. Phones, distant surfaces and the wide cutaway use reduced textures. The separate terminal, opening desk and playable garden requested no refit assets in the smoke test.

Twelve camera pairs passed at both viewport sizes. A blocked glove download kept the original gloves on the rail, and returning to the refit retried the asset. A sweep against the packed triangles cleared the 0.80 m midship path, the 0.52 m aft and washroom paths, the washroom door through 65°, and all three cargo withdrawal envelopes. The serving ledge moved 420 mm forward during that check, leaving 71 mm beyond the required route radius at its closest approach. All 37 GLB variants passed glTF validation with zero errors. The validator reports renderer-generated tangent space for 34 material primitives across the two tiers.

## Tools and provisions

![Five matched views of the bench, toolbox, galley counter, provision rack and boarding rail](progression/31-tools-and-rations.jpg)

The socket chest opens toward the aisle on the shelf below the vise. Its sockets, ratchet and conversion chart can be seen from a crouch. A lit gooseneck lens sits over the clipped circuit board. The tool board reuses the desk’s pliers and screwdrivers, with a row of metric spanners and a bit rail alongside them.

The galley rack moved 175 mm toward the entrance. Its nearest bracket clears the sink counter by 79.5 mm. Four restrained shelves carry tins and dry goods, with the printed wraps, seams and lids visible from the sink. The copper kettle, handled board, enamel cup and used sponge give the counter four different surface finishes. A secured orange signal pistol occupies the open space above the boarding tools. [Artists, licenses and Blender sources](../public/models/realism/CREDITS.md)

| Cold view | Change in encoded transfer | Color-pass draws | Triangles | Change in 2D texture storage |
| --- | ---: | ---: | ---: | ---: |
| Desktop · Tool board | +457.1 KiB | 137 → 146 | 159,453 → 176,351 | +21.67 MiB |
| Desktop · Socket chest | +457.1 KiB | 133 → 134 | 153,088 → 164,731 | +5.67 MiB |
| Desktop · Drainboard | +173.5 KiB | 107 → 109 | 100,505 → 101,383 | +5.54 MiB |
| Desktop · Provision rack | +74.7 KiB | 93 → 97 | 86,949 → 85,865 | +0.37 MiB |
| Desktop · Boarding rail | +65.9 KiB | 744 → 141 | 641,190 → 146,235 | -265.16 MiB |
| Desktop · Full cutaway | +354.3 KiB | 892 → 916 | 956,496 → 992,326 | +4.04 MiB |
| Phone · Tool board | +252.0 KiB | 118 → 126 | 143,650 → 161,505 | +3.17 MiB |
| Phone · Socket chest | +252.0 KiB | 109 → 110 | 125,014 → 140,570 | +2.17 MiB |
| Phone · Drainboard | +74.7 KiB | 42 → 44 | 62,523 → 59,092 | +0.87 MiB |
| Phone · Provision rack | +74.7 KiB | 65 → 67 | 74,543 → 72,624 | +0.37 MiB |
| Phone · Boarding rail | +65.9 KiB | 152 → 123 | 184,671 → 133,754 | -88.90 MiB |
| Phone · Full cutaway | +354.3 KiB | 892 → 916 | 956,496 → 992,326 | +4.04 MiB |

Measured on the tailnet production preview with fresh Chromium contexts at 1280 × 850 and 390 × 844 with touch emulation. Each pair uses the same camera position, orientation and viewport. Transfer includes page resources through settled streaming. Texture storage estimates RGBA8 allocations and mipmaps. The bench tier carries scanned surfaces on the hand tools and the toolbox. The shelf and lamp are local geometry and the light casts no shadow. The boarding rail camera also benefits from skipping the opaque desk assembly behind its partition. Hardware frame rates on the owner’s laptop and phone remain unmeasured.

Blocked-download tests retained the earlier tools and cookware, then restored the new ones on retry. Switching finishes returned the original rack to its measured location. Sweeps against the assembled meshes covered the 0.80 m midship and 0.52 m aft paths, the washroom doorway and its 65° swing, and all three cargo withdrawal envelopes. The terminal-to-desk and playable garden smoke tests requested no refit assets.

## The solo conversion becomes playable

Typing `exit` brings the original live Apple II, oak desk and rack into the forward radio room. Across the aisle, the old six-berth floor plates lead to the grow rack and electronics bench. The new station menu also reaches the route table, galley, cot, wheelhouse, utility locker, washroom and aft boarding wheel. The starboard porthole changes the watch. The gooseneck, mess clamp and grow strips light their own work surfaces.

![Desktop comparison of the playable opening desk, repair bench and galley](progression/32-playable-cabin.jpg)

![Portrait touch comparison of the opening desk, port workshop and aft wheel](progression/32-playable-touch.jpg)

![The electronics bench at dusk and night, with the utility locker and washroom below](progression/32-practical-light.jpg)

### Walking and interactions

Matched by station and viewport against commit `1540efe`. The earlier cabin had a different floor plan. The dusk and night bench captures use the same camera pose. Chromium ran the production builds at 1152 × 720 and 390 × 844 with touch emulation. The phone checks used touch events for walking, turning and picking.

- In the playable scene, the terminal accepted typed commands after a return to the Apple II. A project floppy opened its portfolio entry. The Walkman accepted a tape, the lamp and mug responded, the rack opened for inspection and the strip stayed off until power was restored.
- The DFW chart, RF note and dusk watch sheet responded to visible-object picking. Turning the boarding wheel opened the exterior, and returning restored the cabin pose within 0.000001 m.
- Sweeps against assembled geometry cleared 0.80 m through the midship bay and 0.52 m along the aft route. A connectivity check on the 2.5 cm collision grid reached all eight shortcut positions. Moving the racquet onto its wall hooks cleared its rim from the midship route.
- The historical case study opened the expedition cutaway, switched to the solo tool wall, and returned to expedition fit. This pass reuses the credited case-study models and materials.

### Cost of the playable refit

Each cell shows the earlier cabin and then the solo conversion. Transfer is cumulative encoded response-body size through that stop on one continuous walk. Draw calls and triangles are for a settled frame. Texture memory counts measured WebGL storage allocations, including mipmaps and cube faces. It excludes geometry, driver overhead and uninstrumented formats.

| View | Transfer (MiB) | Draw calls | Triangles | Texture memory (MiB) |
| --- | ---: | ---: | ---: | ---: |
| Desktop · Opening desk | 5.71 → 6.33 | 387 → 405 | 316,961 → 346,513 | 320.2 → 322.8 |
| Desktop · Port workshop | 6.94 → 9.36 | 59 → 111 | 85,029 → 139,975 | 336.5 → 397.9 |
| Desktop · Galley | 7.10 → 9.85 | 44 → 48 | 63,409 → 66,160 | 344.0 → 417.8 |
| Desktop · Boarding wheel | 7.10 → 10.35 | 33 → 49 | 44,406 → 52,295 | 351.4 → 374.7 |
| Desktop · Cot | 7.10 → 11.65 | 50 → 116 | 84,098 → 146,430 | 351.4 → 391.9 |
| Phone · Opening desk | 5.05 → 5.63 | 76 → 93 | 84,900 → 105,623 | 157.9 → 168.9 |
| Phone · Port workshop | 5.81 → 7.49 | 46 → 88 | 78,569 → 127,135 | 165.0 → 186.2 |
| Phone · Galley | 5.96 → 8.00 | 43 → 36 | 66,137 → 44,089 | 176.1 → 187.4 |
| Phone · Boarding wheel | 5.96 → 8.58 | 29 → 39 | 34,114 → 40,841 | 179.6 → 183.4 |
| Phone · Cot | 5.96 → 9.07 | 40 → 66 | 71,741 → 87,622 | 184.2 → 183.8 |

The terminal and desk retain their separate loading paths. The 0.57 MiB cabin shell supplies the desk backdrop. Eight room files and their detailed fittings stream during exploration. At the workshop, the added cost is the two-tier grow rack, open chassis, vise, optics, tools and their surface maps. After visiting all eight stations, cumulative transfer was 12.95 MiB on desktop and 9.38 MiB in portrait. Distant salvage fittings release private GPU textures while keeping decoded data for the return trip.

With the standard exit animation enabled, three fresh browser contexts per build and viewport timed Enter on `exit` to the Walk control on the same local host. The desktop median changed from 3.06 to 2.74 s and the portrait median from 2.58 to 2.52 s. The first desktop run took 5.10 and 4.63 s respectively. Runs shared a browser process and GPU shader cache. Network and frame rates on a physical phone or the owner's laptop remain unmeasured.

To regenerate the streamed rooms and walk grid from the approved models, run `node scripts/pack-playable-cabin.mjs` from the repository root, then `npm run build`. The Dallas skyline and field-log copy belong to the following passes.

## 33 · The radio desk after the playable port

The Super 8, still camera and clapper sit on the left oak surface at their saved horizontal positions and rotations. The shortwave receiver on the overhead shelf opens the watch log. Books, the Kiev camera, diploma and trailing ivy share that shelf. The cassette recorder sits on the folded steel tray immediately below it.

![Opening desk and radio wall at 1152 × 720, before and after](progression/33-desk-props.jpg)

![Opening desk and radio wall at 390 × 844 with emulated touch, before and after](progression/33-desk-touch.jpg)

The first row shows each build’s opening composition after `exit`. The second uses the same camera in both builds. The desktop view brings the world map, red lamp, Walkman and headphones into one frame. In portrait the camera looks down the oak from the navigator end. Turn left to inspect the film equipment at that end of the desk.

The pixel portrait and graduation cap share a bracketed shelf on the radio face of the galley partition. Measuring and cable supplies hang above them. The workshop carries the pliers, drivers and cutters. The suitcase sits between the oak pedestals with the rugby ball on its lid. The skateboard leans against the end pedestal, and a smaller potted monstera fits the gap beside the rack. The biplane retains its saved hidden setting.

The mesh audit checked 73 visible named props against their individual supports and the wheelhouse and partition geometry. The largest measured gap to a support was 0.49 mm. All props stayed on the radio side of the galley face at x = +0.2775 m, including the shelf and pegboard mounted directly on it. The partition and wheelhouse intersection counts were both zero. [Full prop bounds and contact results](progression/33-desk-bounds.csv)

To repeat the check, start Vite and run `python scripts/audit-radio-desk.py http://localhost:5173 --csv desk-bounds.csv` with Playwright Chromium and Blender installed. The check reads the fully fitted desk from the renderer and tests solid triangles. The camera comparison used Chromium on Windows with desktop pointer input and emulated portrait touch.

The recorder uses the existing 45.6 KiB desktop or 38.6 KiB mobile asset during the deferred fittings load. The receiver uses procedural geometry and a canvas dial. The dusk and night reflection maps were rebaked for the new lamp position.

## 34 · Reminders for one and a working cassette deck

Inside the boarding hatch, Christen has taped up the three things to do after a cold run. The galley scrap sets aside tomorrow’s pintos. The sheet on the old plotting frame records another unanswered watch near Denton. Each piece uses marker lettering, scanned paper grain and torn tape. The radio card and the terminal watch log share the same frequency.

![Hatch, galley, dusk log and battery shelf in the playable cabin](progression/34-field-notes.jpg)

The Walkman seats a cassette, latches the lid and spins up before music starts. Pressing the player again releases the spring and returns the cassette to its spot on the oak. The headphone lead moves with its plug. The pantry comparison shows the same shelf on portrait touch before and after preserving the small stamped metal parts through compression.

![Connected and loose headphone plugs and matched pantry detail](progression/34-walkman-and-pantry.jpg)

## 35 · Dallas beyond the glass

Look through the radio-room porthole and the snowed-in road runs toward Reunion Tower. From the cab, the same skyline slips toward the right edge of the windshield. At night the buildings lose their outlines before the thin light of the Spire disappears. The portholes, windshields and exterior orbit share one panorama. Its bearing stays fixed as you move through the crawler.

![Desktop, matched dusk and night views through the porthole, windshield and outside](progression/35-frozen-texas-desktop.jpg)

[Portrait touch comparison from the same three viewpoints](progression/35-frozen-texas-touch.jpg)

On the starboard flank, the gasket follows the forward door and the four pairs of through-bolts line up with the straps behind the desk. A salvaged solar panel sits clear of the roof hatch. Its cable and the antenna coax meet over the old drying locker. Snow catches on the upper faces of the track shoes. The additions share the existing Blender field-kit draw. [Roof and sealed door detail](progression/35-exterior-hardware.jpg)

On the local production preview, a fresh Chromium session went from entering `exit` to the ready desk in 3.97 s on desktop and 2.40 s on emulated touch. The same route on the previous build took 3.96 s and 2.35 s. These are single runs at 1250 × 760 and 450 × 840 with reduced motion. Opening the exterior directly from the desk transferred 1.13 MiB on desktop and 0.96 MiB on touch, down from 1.21 MiB and 0.98 MiB. The settled orbit used nine draws and 65,182 triangles, compared with nine and 62,678 previously. The night visit reuses the sky loaded at dusk.

## 36 · Rendering the solo cabin

The camera lens, desk textures and hidden rooms accounted for much of the opening render cost. The [Sprint 1 benchmark](cabin-rendering-performance.md) includes ten matched viewpoints on [desktop](progression/36-rendering-desktop.jpg) and [portrait touch](progression/36-rendering-touch.jpg), with cold-exit, frame and memory measurements.

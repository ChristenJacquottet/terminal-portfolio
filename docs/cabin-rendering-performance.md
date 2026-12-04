# Playable cabin rendering benchmark

Sprint 1 compares the frozen North Texas build at `9218600` with the optimized solo cabin. Both production builds ran on the same Windows machine in Chromium 158 using an NVIDIA RTX 4090 through ANGLE/D3D11. The driver exposed parallel shader compilation. Desktop used 1152 × 720 and emulated touch used 390 × 844, both at device pixel ratio 1 with reduced motion. The local server isolates rendering and upload costs from internet latency.

## Cold exit

Median of three fresh browser launches per build and input profile. The timer starts with the first desk module request on a direct `/#exit` navigation, before idle prefetch can run. It stops when the cabin selector, frame and world map are available. Deferred fittings can still be arriving.

| Profile | Before | After | Reduction |
|---|---:|---:|---:|
| Desktop | 3.87 s | 1.68 s | 56% |
| Touch | 1.91 s | 1.87 s | 2% |

## Settled tour

Every arrow compares the same camera before and after. Draw calls and triangles include additional passes in the settled frame. Texture memory estimates live immutable WebGL2 texture storage for the measured formats, including mip chains, cube faces and depth textures. Geometry, driver overhead and mutable texture storage are outside that estimate. The exterior row includes cabin allocations still resident after the full tour.

### Desktop

[Ten matched camera comparisons](progression/36-rendering-desktop.jpg)

| Position | Draw calls | Triangles | Texture memory (MiB) |
|---|---:|---:|---:|
| Opening desk | 674 → 337 | 454,517 → 234,181 | 364.5 → 226.5 |
| Grow rack and workshop | 109 → 103 | 141,438 → 138,871 | 434.0 → 168.9 |
| Galley | 47 → 44 | 72,049 → 76,197 | 465.0 → 144.3 |
| Aft boarding hatch | 49 → 49 | 54,742 → 54,742 | 423.8 → 133.9 |
| Wheelhouse | 29 → 29 | 47,157 → 47,157 | 415.7 → 134.0 |
| Solo cot | 117 → 101 | 150,622 → 119,934 | 442.7 → 162.9 |
| Mess table | 101 → 90 | 138,030 → 128,204 | 436.2 → 143.3 |
| Life support | 59 → 59 | 77,780 → 77,780 | 451.0 → 146.2 |
| Washroom | 44 → 35 | 69,216 → 54,948 | 438.8 → 133.5 |
| Exterior orbit | 9 → 9 | 65,182 → 65,182 | 477.5 → 170.4 |

### Emulated touch

[Ten matched camera comparisons](progression/36-rendering-touch.jpg)

| Position | Draw calls | Triangles | Texture memory (MiB) |
|---|---:|---:|---:|
| Opening desk | 340 → 307 | 204,454 → 204,454 | 292.4 → 184.0 |
| Grow rack and workshop | 85 → 85 | 128,744 → 128,744 | 314.1 → 90.4 |
| Galley | 35 → 35 | 54,502 → 54,502 | 316.5 → 89.4 |
| Aft boarding hatch | 36 → 36 | 42,071 → 42,071 | 312.5 → 88.0 |
| Wheelhouse | 20 → 20 | 34,455 → 34,455 | 310.6 → 87.5 |
| Solo cot | 64 → 56 | 90,592 → 62,080 | 312.3 → 89.1 |
| Mess table | 60 → 60 | 79,135 → 79,135 | 310.9 → 87.9 |
| Life support | 36 → 36 | 49,657 → 49,657 | 311.8 → 88.5 |
| Washroom | 29 → 27 | 38,846 → 31,394 | 311.7 → 88.0 |
| Exterior orbit | 9 → 9 | 65,182 → 65,182 | 345.8 → 122.4 |

## Frame pacing during input

Each sample uses the same repeated pointer or touch drag. The figures below are p95 intervals, in milliseconds. The renderer draws on demand, especially in orbit. The browser animation callback and actual draw intervals measure different things. These settled gestures do not measure the worst stall during a first visit.

| View | Desktop draw | Desktop animation callback | Touch draw | Touch animation callback |
|---|---:|---:|---:|---:|
| Opening desk | 18.9 → 18.9 | 18.9 → 18.4 | 19.0 → 18.9 | 19.0 → 18.7 |
| Grow rack and workshop | 18.5 → 18.8 | 18.5 → 19.0 | 18.5 → 18.7 | 18.6 → 18.5 |
| Galley | 18.9 → 18.9 | 18.7 → 18.8 | 18.5 → 18.6 | 18.8 → 18.7 |
| Aft boarding hatch | 18.5 → 18.5 | 18.5 → 18.5 | 18.6 → 18.9 | 18.6 → 18.9 |
| Exterior orbit | 37.5 → 38.8 | 18.4 → 18.7 | 54.9 → 55.4 | 18.8 → 18.9 |

## First visit to each room

A second fresh tour measured browser animation callback gaps from selecting a station until its requests settled. This table reports the longest gap in milliseconds for each transition. A long gap can include asset parsing, texture upload or driver work. One matched tour per profile is enough to identify a stall, but its exact duration varies between runs.

| First visit | Desktop maximum gap (ms) | Touch maximum gap (ms) |
|---|---:|---:|
| Grow rack and workshop | 589 → 19 | 589 → 19 |
| Galley | 591 → 19 | 268 → 20 |
| Aft boarding hatch | 271 → 20 | 19 → 19 |
| Wheelhouse | 19 → 19 | 162 → 20 |
| Solo cot | 321 → 20 | 126 → 19 |
| Mess table | 303 → 20 | 303 → 19 |
| Life support | 427 → 19 | 408 → 19 |
| Washroom | 19 → 19 | 20 → 19 |
| Exterior orbit | 338 → 20 | 322 → 19 |

## Where the gains came from

The desktop camera lens triggered a second scene render at its opening size. That frame submitted 373 main-pass and 301 offscreen draws. The lens now switches to full transmission at close inspection. Per-prop static batching cuts other draws while animated parts and interaction targets keep their individual transforms.

Hero and normal maps use UASTC, with ETC1S for eligible color and packed response textures. The decoder ships with the site. Conservative bulkhead and frustum checks control both mesh submission and texture residency. Shared maps stay resident while another visible owner needs them. Shadow maps update for caster or lighting changes. The room streamer precompiles shaders. Worn wall and deck finishes, seat vinyl, water fittings and winter decals enter the scene after their final shader is ready. Touch uses a baked copy of the studio reflection environment. The orbit now loads prefiltered prairie reflections and compiles the final hull and ground shaders together before showing the vehicle. This removes the intermediate shader variants and the first-use lighting bake. Both prairie textures come from the existing HDRs and use the same Three.js filter.

Full-quality textures cost more network bandwidth. Cumulative encoded resource bodies by the settled desk increased from 6.47 to 12.37 MiB on desktop and from 5.71 to 11.85 MiB on touch. The full tour reached 21.31 and 16.92 MiB respectively. Save-Data and reported slow connections get smaller desk packs. A blocked packed model or unavailable transcoder falls back to the original assets.

## Visual and interaction checks

The twenty matched before/after pairs cover the opening desk, eight station shortcuts and exterior orbit on both input profiles. The largest average absolute RGB channel difference was 0.902 on a 0–255 scale across the central image area (8% to 86% of the image height), excluding the interface overlays. The compared exterior image regions were pixel-identical on both profiles. These checks cover the sampled poses and the emulated touch profile. Physical handset thermals and sustained frame rates still need device measurements.

The checks exercised terminal focus, typing and exit, a project floppy, the shortwave log, desk lamp, mug slosh, rack inspection, handset contact action, cube turn and return to the static mesh, Walkman insert/eject, headphone plug and mute, the DFW map, dusk/night switching and the boarding wheel with return to the interior pose. Movement tests used keyboard and touch controls, including an obstacle stop. All eight station positions belong to the same 11,229-cell connected walkable region. Camera-only turns in the settled galley produced zero additional shadow draws. After visiting all rooms, a main-pass draw trace confirmed that the galley, wheelhouse and boarding-hatch views each skipped three distant rooms behind bulkheads. The adjoining utility room remained visible from the hatch.

## Reproduce

Build with `npm run build` and serve `dist` with `npm run preview`. Using Python with Playwright and Chromium installed, run the following against each production build. The tour writes screenshots and per-station JSON. Use two additional fresh cold-only runs to reproduce the median.

```sh
python scripts/benchmark-cabin.py http://localhost:4173 measurements/tour
python scripts/benchmark-cabin.py http://localhost:4173 measurements/cold-2 --cold-only
python scripts/benchmark-cabin.py http://localhost:4173 measurements/cold-3 --cold-only
```

Run `python scripts/bake-orbit-reflections.py` to regenerate the exterior lighting textures in Chromium. The packed textures are checked in. To rebuild them, set `BASISU` to the Basis Universal 1.16.3 executable and run `node scripts/pack-cabin-gpu.mjs` from the repository root.

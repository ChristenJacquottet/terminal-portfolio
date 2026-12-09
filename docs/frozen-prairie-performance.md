# Frozen prairie and cabin sightlines

The playable exit has a walkable 21 m radius around the crawler. Click the aft boarding wheel to step onto the snow. The station menu opens the exterior in orbit. Switching between walking and orbit preserves the outside position. Back inside restores the cabin camera.

[Desktop dusk and night views](progression/37-prairie-desktop.jpg) · [Emulated touch dusk and night views](progression/37-prairie-touch.jpg)

## What travels with the camera

The eight bays and individual fittings have texture-free previews built from their real deck-space meshes. The loader matches their vertex colours to the original surfaces. They stream after the opening desk becomes interactive. A whole room or fitting can disappear behind a solid bulkhead when the entire bounding envelope projects onto it. Approaching within about 2.5 m requests finer detail. A continuously visible fitting holds its best loaded mesh and textures until it goes off screen or behind a solid partition. The pantry can also stream its textured half-resolution pack at a distance. The eight room shortcuts still load their destination before the camera arrives.

The sky plate is 4096 × 2048. Its packed copy stores the upper 1056 rows at source resolution and clamps the constant haze below them. The prairie, foreground fence and scrub, Reunion Tower, downtown and the Spire sit in a common metre-scale world. The city is an art-directed silhouette about 3.6 km away. The cabin and exterior reuse the same geometry and sky texture. Flakes follow the viewer through the cabin windows and the exterior camera. Low spindrift stays outdoors. Reduced motion freezes the scene at a gust strength of 0.45. Interior weather stops requesting idle frames when the windows are out of view. Sky photograph by Sergej Majboroda, CC0. [Winter Lake 01](https://polyhaven.com/a/winter_lake_01)

The desktop bench pack fell from 6,724,492 to 3,995,368 bytes. The handset bench is 2,495,872 bytes. Eligible colour and response maps use ETC1S and normals use UASTC. Secondary normal maps top out at 384 px on desktop and 256 px in the handset pack. The established Apple II, oak top and Walkman assets keep their original sampling where they ship separately.

## Spatial audio measurements

Compared the production build to `b7de29d` in 60 Hz Chromium Headless Shell on the same RTX 4090, with sound unlocked. Desktop used 1440 × 900 at DPR 1.5. Touch used 390 × 844 at DPR 3 on the desktop GPU. The stress profile used DPR 3 and a 4× CPU throttle. The table reports frames submitted during real input. Cold exit is the median of three fresh local browser contexts per profile, timed to the opening controls.

| Profile | Cold exit, before → after | First desk drag, FPS | Repeat drag, FPS | Cabin walk, FPS | Prairie walk, FPS | Orbit drag, FPS | Highest active p95, before → after |
|---|---:|---:|---:|---:|---:|---:|---:|
| Desktop | 1.57 → 1.55 s | 59.4 → 59.9 | 60.1 → 60.0 | 60.1 → 60.0 | 60.1 → 60.1 | 60.0 → 60.0 | 22.0 → 21.7 ms |
| Emulated touch | 1.29 → 1.34 s | 59.0 → 59.4 | 60.0 → 60.1 | 59.9 → 59.8 | 60.0 → 60.0 | 60.1 → 60.1 | 17.9 → 17.8 ms |
| 4× CPU | — | 59.5 → 59.3 | 60.0 → 59.8 | 60.1 → 60.2 | 60.0 → 59.9 | 60.1 → 60.1 | 25.1 → 24.6 ms |

The ten new MP3s total 497,561 bytes. The terminal entry fell from 29,313 to 29,211 bytes. An untouched terminal and a direct cabin entry both made zero audio requests before a gesture. With audio unlocked during entry, all six cold runs recorded their first field request after the measured opening gate. The touch cold-exit median was 48 ms slower, with overlapping ranges across runs. Stationary desk frames retained their two-draw median.

The interaction checks measured digital silence at the master output after mute, a 450 ms hatch wind ramp, the terminal low-pass and duck, changing machine levels at the grow and utility stations, and power isolation at the breaker. Mouse and touch visitors used the same mute control outdoors. Rotation and orbit produced no footsteps. The test clicked the installed shortwave receiver and boarding wheel and auditioned all ten cues individually.

Run `python scripts/check-field-audio.py <preview-url>` for the audio graph and interaction checks. Use `scripts/benchmark-cabin.py` with `--cold-only --check-audio-gate` for the cold-start assertion, and `scripts/benchmark-prairie-pacing.py` for frame pacing. [Audio credits and generation prompts](../public/audio/CREDITS.md)

## Lightweight winter flurries

The indoor view uses 500 nearby flakes. Outside, desktop draws 1,500 flakes and 60 low wisps, and touch draws 600 and 25. Wind varies from 5 to 8 m/s and streaks stop at 14 drawing-buffer pixels. Ground-level visibility ranges from 650 m in a gust to 900 m in calm air. A separate contrast floor preserves the silhouette of downtown 3.6 km away and its narrow Spire light.

[Desktop dusk and night](progression/41-winter-flurries-desktop.jpg) · [Touch dusk and night](progression/41-winter-flurries-touch.jpg)

The two gallery columns use matched camera poses and a frozen weather sample. Window shots use fixed eye positions inside the model. Walking and orbit shots use the playable exterior camera. All pacing runs keep the snow animated.

### Playable camera measurements

Each cell compares `ad0ae56` with this tuning pass. Times are milliseconds between distinct displayed-frame submissions. FPS counts submitted frames across the full input window, including stalls. Playwright drove repeated mouse or touch drags, six forward/back walks and an orbit drag in production Chromium on the same RTX 4090. The route covered about 6.4 m in each walking sample. The stationary sample starts 5.5 seconds after the opening controls appear and includes the end of the coffee-steam animation. The first desk turn includes first-use stalls. The repeat turn measures settled movement.

Desktop used 1440 × 900 at DPR 1.5. Touch used 390 × 844 at DPR 3 with real touch input emulation. Stress used 1440 × 900 at DPR 3 with Chrome's 4× CPU throttle. The application caps its initial drawing ratio at 1.5 on desktop and 1.25 on touch.

| Profile | Camera or input | Sustained FPS | p50 interval | p95 interval |
|---|---|---:|---:|---:|
| Desktop | Opening desk, stationary | 55.9 → 22.8 | 17.8 → 53.1 | 18.5 → 63.2 |
| Desktop | First desk drag | 47.9 → 55.3 | 17.8 → 17.8 | 18.8 → 18.7 |
| Desktop | Repeat desk drag | 56.1 → 55.9 | 17.8 → 17.8 | 18.5 → 18.7 |
| Desktop | Interior walk | 55.6 → 55.8 | 17.9 → 17.8 | 18.8 → 18.8 |
| Desktop | Outside on foot | 55.7 → 55.5 | 17.9 → 17.9 | 18.8 → 18.8 |
| Desktop | Orbit drag | 55.7 → 55.8 | 18.0 → 17.8 | 21.2 → 21.1 |
| Touch | Opening desk, stationary | 55.7 → 20.6 | 17.9 → 54.1 | 18.7 → 63.0 |
| Touch | First desk drag | 55.9 → 55.3 | 17.9 → 17.8 | 18.7 → 18.6 |
| Touch | Repeat desk drag | 55.9 → 56.0 | 17.9 → 17.8 | 18.6 → 18.6 |
| Touch | Interior walk | 55.8 → 55.4 | 17.9 → 17.9 | 18.7 → 18.7 |
| Touch | Outside on foot | 55.5 → 55.5 | 18.0 → 18.0 | 18.8 → 18.8 |
| Touch | Orbit drag | 55.7 → 55.6 | 17.9 → 17.9 | 18.8 → 18.8 |
| 4× CPU / DPR 3 | Opening desk, stationary | 34.6 → 24.2 | 27.2 → 52.6 | 39.8 → 72.1 |
| 4× CPU / DPR 3 | First desk drag | 28.8 → 55.0 | 32.9 → 17.8 | 55.5 → 20.7 |
| 4× CPU / DPR 3 | Repeat desk drag | 41.0 → 55.2 | 18.3 → 17.8 | 40.0 → 23.1 |
| 4× CPU / DPR 3 | Interior walk | 56.2 → 56.1 | 17.8 → 17.8 | 18.7 → 19.0 |
| 4× CPU / DPR 3 | Outside on foot | 56.2 → 56.1 | 17.8 → 17.8 | 18.7 → 18.5 |
| 4× CPU / DPR 3 | Orbit drag | 56.1 → 56.1 | 17.9 → 17.7 | 28.7 → 27.7 |

After the opening animation settled, six-second samples recorded 19.3 weather updates per second on desktop and 19.2 on touch. The idle timer targets 20 Hz when a window is visible. Each ordinary idle frame restores the previous antialiased color and depth, then draws flakes. Moving props, newly arrived meshes, and the lab heartbeat occasionally need a full frame. Median stationary desktop submissions fell from 614 draws to 2. A same-pose, same-storm-time capture matched 99.9998% of RGBA channel values, including the live CRT opening. On a driver with an incompatible depth resolve, the timer uses the direct renderer at the same capped cadence.

The snapshot uses eight bytes per drawing-buffer pixel, about 22.2 MiB at the largest tested desktop buffer. It is allocated on the first stationary window update and released when a full frame finds no visible window, when the budget guard trips, or on entering the exterior. It adds no asset requests. A seated turn shows the loaded fittings and sightline previews while the head moves, then starts new bay uploads after the head settles. Close inspection enables optical refraction in the desk camera lens.

The 4× CPU run reduced drawing ratio from 1.5 through 1.25 and 1.0 to 0.75 during desk interaction. All active p95 intervals stayed below 33.3 ms. The largest individual gap during the two stress desk drags was 56.6 ms. A separate overload control added 25 ms of synchronous work per render, triggered the guard, and recorded zero idle draws for three seconds after release. The control is excluded from the performance table.

The primary Chromium configuration measured 55.1–55.3 animation callbacks per second on an empty page. A second matched run used Chromium Headless Shell on the same GPU, with a measured 60 Hz empty-page cadence and the same desktop viewport, pixel ratio and controls.

| 60 Hz desktop | Sustained FPS | p50 interval (ms) | p95 interval (ms) |
|---|---:|---:|---:|
| Opening desk, stationary | 60.1 → 20.2 | 16.7 → 50.0 | 17.6 → 55.5 |
| First desk drag | 51.6 → 59.6 | 16.7 → 16.7 | 17.9 → 17.8 |
| Repeat desk drag | 60.0 → 60.0 | 16.7 → 16.6 | 17.8 → 17.8 |
| Interior walk | 60.0 → 60.0 | 16.7 → 16.7 | 17.6 → 17.7 |
| Outside on foot | 59.9 → 60.1 | 16.7 → 16.8 | 17.7 → 17.6 |
| Orbit drag | 59.9 → 60.1 | 16.6 → 16.8 | 20.0 → 19.8 |

The longest first-turn frame on the 60 Hz run fell from 323.2 to 19.7 ms. Throttled and touch runs used the same desktop GPU. Physical laptop and handset frame pacing still need hardware measurements. At the original orbit benchmark size, reduced motion submitted zero idle frames, and desktop orbit used 124,196 triangles across 12 draws.

Run the benchmark against two separately served production builds. `--guard` adds the RGBA comparison and forced-overload control for the tuned build.

```sh
python scripts/benchmark-prairie-pacing.py http://localhost:4173 measurements/control
python scripts/benchmark-prairie-pacing.py http://localhost:4174 measurements/tuned --guard
```

## Earlier dense blizzard measurements

Measured from the default exterior orbit in production Chromium on an RTX 4090. Touch uses a 390 × 844 viewport on that GPU. The desktop viewport is 1152 × 720. Both use device pixel ratio 1. The two snow layers and the optical glow batch reuse the existing asset requests.

| Orbit measurement | Desktop | Emulated touch |
|---|---:|---:|
| Draw calls, previous → current | 11 → 12 | 11 → 12 |
| Triangles, previous → current | 138,230 → 136,836 | 138,230 → 127,396 |
| Streaks / spindrift ribbons | 7,500 / 380 | 3,000 / 160 |
| Spindrift submission GPU time, p95 | 0.0031 ms | 0.0011 ms |
| Whole orbit render with synchronous pixel readback, p95 | 0.9 ms | 1.2 ms |
| Presented frames per second | 55.4 | 55.6 |
| Blank-page animation callbacks per second | 55.6 | 55.6 |
| Idle exterior draws in 600 ms with reduced motion | 0 | 0 |

Both views reached the host presentation cadence. A 60 Hz display and physical handset remain to be measured. The readback benchmark drains a complete render and measures it independently of presentation. The spindrift timer uses non-disjoint WebGL GPU queries around that draw. Terrain rings pay for the extra snow triangles while retaining the 32 cm grid around the tracks. Track contact uses a local snow-shading term. HDR source halos for the Spire and vehicle lights share an additive draw, with atmospheric extinction at each source.

Run `python scripts/check-blizzard.py http://localhost:4173 measurements/blizzard` for the orbit measurements. Run `scripts/check-prairie.py` for the boarding wheel, walking, camera return and cabin sightlines. [Desktop dusk and night views](progression/40-blizzard-desktop.jpg) · [Emulated touch dusk and night views](progression/40-blizzard-touch.jpg)

## Exit wake-up and visible fittings

A cold exit starts the bench pack, Apple II and Basis files alongside the desk JavaScript. The wake-up panel reports received body bytes, decoded glTF textures, GPU uploads and shader links. Its percentage weights those operations and updates at most once per animation frame. Desktop idle prefetch and exit share the same downloads. The opening loads the cabin liner. Once the desk controls unlock, the sightline pack starts and individual rooms can stream on demand.

The comparison below uses fresh Chromium launches, the same production server implementation, reduced motion and three runs per cell. Timing starts at the first opening asset or desk module request and ends when the station menu becomes visible and enabled. Touch uses a 390 × 844 emulated handset on the desktop GPU. The throttled profile uses 10 Mbps down and 40 ms added latency.

| Cold exit to usable controls | Previous desktop | Current desktop | Previous touch | Current touch |
|---|---:|---:|---:|---:|
| Local | 1.74 s | 1.61 s | 1.68 s | 1.60 s |
| Throttled | 8.47 s | 8.03 s | 6.79 s | 6.31 s |

The local median of completed opening response bodies fell from 8.29 to 8.11 MiB on desktop and from 6.40 to 6.22 MiB on touch. The 191,324-byte sightline pack starts after the opening. This comparison uses `ce0225b` as the baseline. The earlier tour totals below include assets that settle after the controls unlock.

On the throttled telemetry check the display advanced monotonically through 76 distinct percentages on each profile. It rendered 351 telemetry updates on desktop and 277 on touch. The longest interval between updates was 168 ms and 144 ms respectively. The test counted one network request each for the bench, Apple II, Basis JS and Basis WASM, including a separate desktop exit during idle prefetch.

The thermos check backs the camera away through eleven positions to 3.71 m. It records submitted mesh and texture IDs, compares pixels with the thermos briefly hidden, then turns away and checks for texture disposal. The matched plates show the desk porthole, navigator windshield, highway viaduct and transmission line on foot, exterior orbit, and both ends of the thermos sightline. [Desktop dusk and night plates](progression/38-prairie-desktop.jpg) · [Emulated touch dusk and night plates](progression/38-prairie-touch.jpg) · [Cold wake-up panels](progression/38-cabin-wake.jpg)

Run `python scripts/check-cabin-wake.py http://localhost:4173 measurements/wake` to save timestamped screen updates and check that each opening pack downloads once and secondary requests begin with controls enabled.

The final eight-station tour and exterior orbit completed on both profiles. The worst station-transition p95 was 19.0 ms on each, with zero measured transition frames over 50 ms. The settled galley used an estimated 141.6 MiB of texture memory on desktop and 91.1 MiB on touch. The viaduct, pylons and wires share the field geometry batch. Orbit submitted 11 draws and 138,230 triangles.

## Matched production measurements

The baseline is Sprint 1 commit `6209c9a`. Both tours used the same local production server, Chromium, hardware GPU, device pixel ratio 1, reduced motion and station cameras. Desktop viewport was 1152 × 720. Touch was a 390 × 844 Chromium mobile emulation on the same GPU. Download totals are cumulative encoded response bodies. Texture memory estimates immutable WebGL allocations and mipmaps, excluding geometry and driver overhead. The cold exit timer starts at the first desk module request.

| Profile | Cold exit¹ | Opening transfer | Full tour transfer | Galley texture memory | Worst station-transition p95 |
|---|---:|---:|---:|---:|---:|
| Desktop | 1.68 → 2.02 s | 12.37 → 9.68 MiB | 21.31 → 18.56 MiB | 144.28 → 141.64 MiB | 18.9 ms |
| Touch | 1.87 → 2.07 s | 11.85 → 7.31 MiB | 16.92 → 12.43 MiB | 89.40 → 91.11 MiB | 19.1 ms |

¹ Median of three fresh launches. The smaller payload reduced transfer on both profiles. The final local cold medians were slower than Sprint 1. These timings do not predict first load on a cellular network.

### Desktop

| Station | Draws before → after | Triangles before → after | Texture MiB before → after | Largest transition frame (ms) |
|---|---:|---:|---:|---:|
| Desk | 337 → 348 | 234,181 → 306,367 | 226.5 → 214.7 | — |
| Garden | 103 → 108 | 138,871 → 205,987 | 168.9 → 173.9 | 36.2 |
| Galley | 44 → 49 | 76,197 → 142,861 | 144.3 → 141.6 | 18.8 |
| Service | 49 → 52 | 54,742 → 120,113 | 133.9 → 146.5 | 18.9 |
| Wheelhouse | 29 → 31 | 47,157 → 109,558 | 134.0 → 131.5 | 19.0 |
| Berths | 101 → 108 | 119,934 → 186,320 | 162.9 → 155.3 | 18.9 |
| Mess | 90 → 103 | 128,204 → 209,313 | 143.3 → 160.8 | 19.4 |
| Utility | 59 → 58 | 77,780 → 74,804 | 146.2 → 156.5 | 19.7 |
| Washroom | 35 → 42 | 54,948 → 121,880 | 133.5 → 131.0 | 19.5 |
| Exterior | 9 → 11 | 65,182 → 129,758 | 170.4 → 167.6 | 19.3 |

### Touch

| Station | Draws before → after | Triangles before → after | Texture MiB before → after | Largest transition frame (ms) |
|---|---:|---:|---:|---:|
| Desk | 307 → 316 | 204,454 → 274,531 | 184.0 → 162.3 | — |
| Garden | 85 → 91 | 128,744 → 194,341 | 90.4 → 93.4 | 19.3 |
| Galley | 35 → 40 | 54,502 → 121,166 | 89.4 → 91.1 | 19.5 |
| Service | 36 → 40 | 42,071 → 107,551 | 88.0 → 90.9 | 19.1 |
| Wheelhouse | 20 → 24 | 34,455 → 100,941 | 87.5 → 90.5 | 19.6 |
| Berths | 56 → 62 | 62,080 → 127,672 | 89.1 → 92.1 | 19.4 |
| Mess | 60 → 67 | 79,135 → 149,702 | 87.9 → 90.8 | 19.3 |
| Utility | 36 → 37 | 49,657 → 47,635 | 88.5 → 91.4 | 20.0 |
| Washroom | 27 → 27 | 31,394 → 30,535 | 88.0 → 90.9 | 19.2 |
| Exterior | 9 → 11 | 65,182 → 129,758 | 122.4 → 125.1 | 19.3 |

## Traversal and visibility checks

- Both profiles submitted pantry geometry from the radio desk and midship. The food remained present over eleven samples approaching and retreating across the former cutoff. Fixed sightlines also drew the mess, repair bench, cab, airlock and utility batteries. The cab-to-batteries check spans over six metres.
- Keyboard and emulated touch completed a full lap and stopped against the tracks. Keyboard walking also reached the outer snow boundary. The harness compared position and quaternion after returning from orbit to walking and from the boarding wheel to the cabin. Both matched within 0.00001.
- The snow clock stayed at zero with reduced motion and advanced when switched on. With weather animating during continuous outdoor walking, the p95 interval between rendered frames was 18.8 ms on desktop (86 intervals) and 18.6 ms on emulated touch (89 intervals). The 1958 expedition driver view, 2032 case-study interior, cutaway and historical restore also passed.

Run `npm run build` and serve `dist`. The two Playwright commands below use the same production entry point. Use `--chromium` to select an installed browser.

```sh
python scripts/benchmark-cabin.py http://localhost:4173 measurements/tour
python scripts/check-prairie.py http://localhost:4173
```

To regenerate the lightweight mesh pack, run `node scripts/build-sightline-lod.mjs`. Set `BASISU` to the Basis Universal executable to rebuild the KTX2 files with `node scripts/pack-cabin-gpu.mjs --models-only` and `node scripts/build-texas-sky.mjs`.

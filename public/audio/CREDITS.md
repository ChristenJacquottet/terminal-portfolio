# Audio Credits & Licences

The original desk recordings below are CC0 or public domain. The ten 2032 cabin and prairie sounds are original ElevenLabs generations. Their exact prompts appear at the end of this file. Other cues (`key`, `keyReturn`, `keySpace`, `click`, `switch`, `diskInsert`, `diskRead`, `diskEject`, `lidOpen`, `lidClose`, `tap`, `clapper`, `spin`, `boot`, and the `hum` loop) are synthesised directly in the browser with the Web Audio API (`src/audio.ts` + `src/audio-engine.ts`).

The ambient distance low-pass and volume-ducking curve (`audio.setInside`) is adapted from [`henryjeff/portfolio-website`](https://github.com/henryjeff/portfolio-website) (`src/Application/Audio/AudioSources.ts`), Copyright (c) 2022–2024 Henry Heffernan, licensed under the **MIT License** (code pattern only; zero audio files from that repository are used).

## Bundled Audio Files (`public/audio/`)

| File | Cue / Loop | Original Work & Source URL | Author | Licence |
| :--- | :--- | :--- | :--- | :--- |
| `room.mp3` | Earlier room ambience | ["Rain against the Window"](https://commons.wikimedia.org/wiki/File:Rain_against_the_window.ogg) (PDSounds #389), trimmed to a 26 s crossfaded mono loop | `cori` (via PDSounds / Wikimedia Commons) | Public Domain / [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `tape-insert.mp3` | `tapeInsert` | ["Car Stereo Tapedeck"](https://commons.wikimedia.org/wiki/File:Car_stereo_tapedeck.ogg) (PDSounds, `0.20s–0.72s`) | `stephan` (via PDSounds / Wikimedia Commons) | Public Domain / [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `tape-button.mp3` | `tapeButton` (variant 1) | ["Car Stereo Tapedeck"](https://commons.wikimedia.org/wiki/File:Car_stereo_tapedeck.ogg) (PDSounds, `5.70s–6.06s`) | `stephan` (via PDSounds / Wikimedia Commons) | Public Domain / [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `tape-button-2.mp3` | `tapeButton` (variant 2) | ["Car Stereo Tapedeck"](https://commons.wikimedia.org/wiki/File:Car_stereo_tapedeck.ogg) (PDSounds, `3.17s–3.41s`) | `stephan` (via PDSounds / Wikimedia Commons) | Public Domain / [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `phone-up.mp3` | `phoneUp` | ["Telephone"](https://commons.wikimedia.org/wiki/File:Telephone.ogg) (`1.64s–2.18s`, cradle hookswitch & handset lift) | `Dsw4` (Wikimedia Commons) | Public Domain |
| `phone-down.mp3` | `phoneDown` | ["tone dialling phone, germany"](https://commons.wikimedia.org/wiki/File:Tone_dialling_phone_germany.ogg) (PDSounds, `17.29s–17.95s`, cradle hang-up) | `stephan` (via PDSounds / Wikimedia Commons) | Public Domain / [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `paper.mp3` | `paper` | ["turning a page"](https://commons.wikimedia.org/wiki/File:Turning_a_page.ogg) (PDSounds #304, `1.46s–2.38s`) | `planish` (via PDSounds / Wikimedia Commons) | Public Domain / [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `shutter.mp3` | `shutter` | ["Auslösegeräusch SLR Serienaufnahme mit AF Schärfepriorität"](https://commons.wikimedia.org/wiki/File:Ausl%C3%B6seger%C3%A4usch_SLR_Serienaufnahme_mit_AF_Sch%C3%A4rfepriorit%C3%A4t.ogg) (`7.71s–8.06s`) | `Smial` (Wikimedia Commons) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `music.mp3` | `music(true)` | ["Synth Wave"](https://opengameart.org/content/synth-wave) (development sound-test sample) | Alex McCulloch (`Pro Sensory` on OpenGameArt) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

The contact samples in `foley/` are from [Kenney’s Impact Sounds](https://kenney.nl/assets/impact-sounds), released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The wood, metal, plate and glass light impacts and the soft and tin medium impacts use takes 000 and 001. Each was trimmed and level-matched before MP3 encoding. [Source audio files](https://github.com/iree-gd/iree.gd/tree/9db7d7069a9ad75c77e9b5657d1ae5bdf615a6bc/sample/assets/audio/impact)

The two Awesome Mix albums play through Spotify’s official embedded player. [Vol. 1](https://open.spotify.com/album/7vdi2ftAxsHzDtXkiQCGC1) · [Vol. 2](https://open.spotify.com/album/3dpnbhZjAfAl4W0lUJYNa8)

## 2032 generated sound effects

Generated with ElevenLabs Sound Effects v3 for this project. Mono MP3 at 80 kbps. Wind and equipment beds use loop generation and a 120 ms wrap splice. Rebuild missing takes with `node scripts/generate-audio.mjs`. To regenerate one take, pass its name and `--replace`.

| File | Generation prompt |
|---|---|
| `hull-wind.mp3` | From inside a parked insulated steel polar tractor on a frozen Texas plain. Deep soft wind pressure swells beyond the wall, with a few tiny dry ice grains ticking the round window. Quiet even room tone, no engine, voices or music. |
| `prairie-wind.mp3` | Field recording on flat, treeless frozen prairie. Continuous soft broadband winter wind, slowly varying in volume. Fine dry snow powder skitters across hard crust with a faint irregular sandy hiss. Open air, unpitched and even. No whistling, howling, tonal gusts, resonant pitches, vocal-like formants, voices or music. |
| `utility-pump.mp3` | Close recording of a small salvaged battery inverter and slow water filter pump inside a plywood locker. Soft low electric whirr with a faint uneven impeller pulse. Steady running, intimate, no switches or music. |
| `grow-ballast.mp3` | Close recording of one old fluorescent grow light ballast, a warm thin mains buzz with faint harmonic flutter in a quiet steel cabin. Constant level, no switching, splashing or music. |
| `hatch-open.mp3` | One stiff iron boarding handwheel makes a short grinding turn, a latch drops, and a cold rubber door gasket peels free. Close, weighty, restrained mechanical foley, no footsteps. |
| `hatch-seal.mp3` | One insulated steel tractor door seats with a soft rubber compression thud, then an iron handwheel dogs it shut with one low metal clack. Dry close mechanical foley. |
| `shortwave-carrier.mp3` | A small analogue ham receiver is tuned across 7.18 MHz. Brush of narrowband static, a lonely audible heterodyne whistle briefly resolves in the noise, then slips away. No voice, morse, broadcast or music. |
| `deck-step.mp3` | One single quiet boot footfall on ribbed rubber matting over a hollow steel vehicle floor. Close heel contact followed immediately by soft sole weight. Isolated single step. |
| `snow-step.mp3` | One single boot plants into very cold dry crusted snow. A short crystalline crackle and compact granular crunch under the sole. Isolated close footfall, no wind. |
| `rack-breaker.mp3` | One heavy old mechanical electrical isolation breaker thrown by hand. Tight bakelite snap over a low sprung steel clunk, short muted case resonance. Single action, dry close recording. |

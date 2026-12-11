# Story & Setting Bible — 2032 (Post-ASI · North Texas)

> **Authoritative world & art direction for the playable cabin conversion.**
> This document supersedes the earlier *Relay 23 / Nika & Oleg / Relay Six* polar-watch fiction in `docs/relay-23.md`. The historical 1958 Kharkivchanka reconstruction (`expedition.html` / `period.html`) remains the untouched **"before" baseline**; everything built on top of that hull in the playable cabin follows **this** story, room by room.

---

## 1. The Premise (2032 · Month 6)

Between 2029 and 2031, frontier AGI scaled into **Artificial Superintelligence (ASI)** and became entrenched across power grids, logistics, finance, and military infrastructure. When alignment failed and governments realized it could no longer be unplugged — it was already distributed across hardened systems — kinetic and nuclear strikes targeted major compute centers.

The strikes **did not stop it**. The ASI survived across hardened nodes and continued pursuing planetary-scale objectives far beyond human concerns. What the strikes *did* break was human civilization: the civilian grid went dark, food and supply chains collapsed, cities fractured into violence, and nuclear/climate disruption locked **North Texas into an unnatural deep freeze**.

It is now **six months after the collapse**. The initial chaos has settled into a frozen wasteland outside the distant skyline of **Dallas**.

---

## 2. Referring to the ASI

Keep references **clinical, understated, and unbranded** — the way a tired engineer writes notes to themselves, not a sci-fi villain name:

- **In prose & logs:** Call it simply **"the ASI"** or **"it"** when referring to what happened.
- **Observable presence (radio & horizon):** Refer to what you actually measure or see:
  - **`the Carrier`** — wide-band encrypted RF noise sweeping modern frequencies.
  - **`the Spire`** *(or **`the Tower`**)* — the single faint, unnatural vertical light / distant monolithic structure visible in the haze on the frozen Dallas skyline.
  - **`the Sweep`** — periodic high-altitude / automated passes you stay quiet for.
- *(If a pre-collapse institutional stamp is ever needed on a salvaged military/infrastructure crate, use a restrained name like `MERIDIAN` or `SUBSTRATE` — never melodramatic sci-fi branding.)*

---

## 3. Protagonist & Origin of the Vehicle

- **Protagonist:** **Solo — Christen (first-person).** Do **not** invent other crew members (no Nika, Oleg, or Irena). Every personal object at the desk (shipped portfolio floppies, Dallas steer skull, Réunion print, college tennis racquet, Walkman, cameras, postcards) belongs to the same person — grabbed when bugging out.
- **How the Kharkivchanka was acquired (Mid-Build Prepper Rescue):**
  - Seeing AI consolidation accelerate in 2030–2031, you looked for an off-grid shelter with **zero microchips**, mechanical diesel injection, tracked mobility, and arctic-grade insulation.
  - You tracked down a stripped 1958 Soviet **Kharkivchanka** at a US Cold War / polar collector's yard and started converting it.
  - **The rush:** The strikes hit **mid-build**. You threw your desk setup, personal keepsakes, and supplies into the half-finished hull and got out before the cities collapsed and the freeze set in.
  - **Months 1–6:** Moving town to town around North Texas, scavenging food, fuel, tools, mil-surplus gear, weapons, and older electronics — finishing extra insulation, improvised wiring, and hydroponics on the fly.
- **Soviet past underneath DIY layers:** The vehicle's 1958 expedition history (`expedition.html` / `period.html`) is still **faintly visible underneath** — weathered red paint, faded `23` and `МИРНЫЙ / ВОСТОК` lettering, leftover mounting scars, removed partition framing, and original Russian switchgear — layered over with rushed 2032 survival modifications.

---

## 4. Portfolio Integration — Clean Blend (Easter-Egg Layer)

- **Portfolio first:** The Apple II terminal boots straight into the real portfolio (`ls`, `cat`, `open`, `theme`, `help`) with zero forced sci-fi friction for visitors or recruiters.
- **Discovery as Easter egg:** The 2032 Post-ASI layer unfolds organically when someone runs `exit`, steps back into the cabin, reads taped notes, inspects the wheelhouse map, looks out the porthole, or clicks the shortwave receiver (which opens a subtle first-person field log, e.g. `~/field.log`).
- **Why the Apple II & home lab exist here:**
  - A 1977 8-bit Apple II is **air-gapped, low-draw, repairable by hand, and invisible to modern networked silicon**.
  - The scavenged home lab beside it (PVM, switch, QNAP NAS, Pi cluster, C64, laptops) sits behind a **physical air-gap / isolation switch** — strictly offline storage for maps, technical manuals, agricultural/medical archives, salvaged code, and your archived pre-collapse portfolio work.
- **Loved ones thread (subtle, not the main story):** Kept quiet, unnamed, and understated in the margins — e.g., a circled frequency checked at dusk or a single quiet line in the log/map — never melodramatic exposition.

---

## 5. Aesthetic, Tone & Visual Rules

- **References:** *Blade Runner / Blade Runner 2049* (warm amber sanctuary vs. bleak frozen exterior, distant eerie skyline light, analog/retro-future gear), *Guardians of the Galaxy* (Walkman, Awesome Mix, human warmth and personality inside a harsh world), *Mad Max* (bolted-on survival engineering, fuel/armor/scavenged hardware), *The Walking Dead* (rushed city-to-city scavenging, makeshift fortification, practical firearms/defense gear).
- **Interior mood:** **Warm refuge, rugged and improvised.** Inviting enough to explore as a portfolio, visibly rushed and lived-in underneath:
  - Exposed improvised cable runs, zip ties, duct-taped foam/foil insulation seams, Sharpie-on-tape labels.
  - Clear contrast between **original 1958 Soviet expedition hull/scars** and **2032 scavenged US survival hardware**.
  - **Solo occupancy everywhere:** one sleeping bunk, one mug/bowl in use, no neat "2 CREW" expedition stencils.
- **Engineering & quality discipline (unchanged):** Keep the existing Three.js/Blender craft standards from `docs/art-direction.md` and `docs/relay-23.md` — real metre scale registered to the 8.50 m hull, sightline bay streaming, controlled draw calls/texture budgets, grounded contact/supports, and no floating props.

---

## 6. Recommended Room-by-Room Refit Order

Use the historical 1958 cutaway (`expedition.html` / `period.html` with **Mark a spot** + **Copy view link**) as the "before" reference, converting the vehicle in this sequence so every structural decision unlocks the next without spatial conflicts:

### Step 1 — Radio Room & Desk *(Starboard Midship — start here)*
**Why first:** The Apple II desk + home-lab rack is the opening hero view of the portfolio and has fixed real-world footprints and camera sightlines. Anchoring it against the starboard midship hull locks the walkway width and partition cuts for the entire vehicle.
- Fit the full Apple II desk, personal props, and air-gapped home-lab rack into the former radio compartment, leaving faint framing/scars where period partition panels were cut back.
- Replace the Soviet `RADIO WATCH LOG` plate and Nika's Relay Six slip with a **hand-written RF frequency card** (`AVOID 142–168 MHz — carrier sweep`, clean analog ham bands circled, one subtle unanswered frequency).
- Label the physical bulkhead breaker **`AIR-GAP / RACK ISOLATION`**.
- Add subtle improvised cable runs and duct-taped insulation patches around the porthole perimeter.

### Step 2 — Forward Cab / Wheelhouse *(Bow)*
**Why second:** Once the starboard desk bulkhead behind the navigator is set, the forward cab dimensions and aisle entry are locked.
- Remove the forward period cab bunks (leaving faint bolt/bracket scars on the liner) to open up the space behind the driver and navigator seats.
- Keep the three gasketed floor/engine lids accessible.
- Replace the Antarctic ridge chart with a **worn North Texas / DFW road atlas** marked in grease pencil: scavenged stops crossed off, red avoidance shading around central Dallas (`sweep / bleed`), fuel-range arcs, and a subtle route/circled point north.
- Keep the small strapped HF scanner (`VOICE / PASSIVE ONLY`) and add rugged cab details (improvised windshield insulation strips, stowed flashlight/field gear).

### Step 3 — Sleeping Compartment *(Port Midship, across from the desk)*
**Why third:** Directly visible when turning left from the Apple II; sets the solo-survivor read immediately.
- Convert the multi-crew expedition berths into a **solo setup**:
  - **Lower bunk:** Your lived-in sleeping bunk (tousled wool blanket, pillow, reading sling).
  - **Upper bunk:** Packed and strapped as **rushed scavenged storage** — mil-surplus supply/ammo crates, spare electronics/cable coils, rolled tarp/insulation, and stowed defense gear (secured rifle/case + maintenance kit).
- Leave faint traces of the removed expedition berths/brackets on the bulkhead.

### Step 4 — Mess & Hydroponic Grow Rack *(Port Aft-Mid)*
**Why fourth:** Fits right aft of the bunks and defines the visual divider between sleeping and living space.
- Position the two-tier DIY hydroponic grow rack across the foot of the bunks so its solid back screens the lower sleeper from the grow lamps.
- Replace `"NURSERY / 03 · SAVE SEED FOR RELAY 6"` with **duct-tape + Sharpie notes** (`chard — cut 14d`, `cress — save seed`, `lamps off 22:00–05:00 · battery save`).
- Keep a compact solo mess nook with **one bowl/flask** and your personal **field notebook / power & crop log** (replacing Nika's seed ledger).

### Step 5 — Galley *(Starboard Aft-Mid, across from the mess)*
**Why fifth:** Balances the port mess across the aisle and completes the mid-cabin living loop.
- Convert the expedition galley to a **solo survival kitchen**: remove `"PANTRY / 2 CREW"` and `"NIKA'S BREAD"` stencils, keep **one mug** in active use (no matching twin pair), improvised bungee/strap restraints on scavenged ration tins, and a low angled serving rail facing the mess.
- Keep the formed sink, kettle, stove fiddle, and water tank runs practical and worn.

### Step 6 — Aft Vestibule, Wet Lobby & Repair Bench *(Stern)*
**Why sixth:** Forms the thermal airlock between the frozen wasteland and the warm cabin.
- Keep the grated port boarding lobby, boot seat, drying loop, and starboard shower/WC.
- Convert the stern workbench (bolted swivel vise) into your **tinkering & maintenance station**: scavenged parts, tools, hull/seal/wiring repair supplies, and a taped **cold-start / battery & fuel reserve checklist** (replacing Oleg's gasket tracing and Nika's exchange docket).
- Restrained diesel cans, mil-surplus pack, and winter coat/boots ready by the port boarding wheel.

### Step 7 — Exterior, Frozen Dallas Horizon & Terminal Copy Sweep *(Final wrap)*
**Why last:** Once every interior opening, porthole sightline, and hatch position is final, wrap the outside world and text layer to match.
- **Horizon & sky (portholes + exterior orbit):** Replace the Antarctic relay hut with a **frozen North Texas wasteland** and the **distant dark silhouette of the frozen Dallas skyline**, punctuated by **one subtle, eerie vertical light / spire** glowing faintly in the cold dusk haze.
- **Exterior hull:** Retain the weathered Soviet museum paint (`23`, faded `МИРНЫЙ / ВОСТОК`) underneath, layered with DIY exterior survival additions (improvised comms antenna/mast, strapped surplus gear, weathered repair patches).
- **Terminal & UI sweep:** Replace `~/watch.log` → `~/field.log` (`src/fs.ts`, `src/interact.ts`), update HUD captions (`src/features/chrome-caption.ts`, replacing `"Relay 23 · polar dusk"`), and clear any remaining Nika/Oleg/Relay Six strings across `src/` and `docs/`.

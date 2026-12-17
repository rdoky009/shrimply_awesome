# Simulation & Husbandry Mechanics — Shrimply Awesome

This document defines the pure, deterministic simulation rules for **Shrimply Awesome (Hardcore Breeder Edition)**. All formulas live in `shared/src/sim/` with zero DOM, React, or Express dependencies so both client and server execute identical logic.

---

## 1. Compressed 24/7 Real-Time Clock & Offline Safety Cap

Tanks run continuously in real time using UTC timestamps (`lastSimulatedAt`), but biological timelines are **compressed** so real-world multi-week milestones feel rewarding in browser play:

| Biological Process | Real-World Hobby | Game Time (Compressed 24/7) | Notes |
| :--- | :--- | :--- | :--- |
| **Fishless Tank Cycle (Fresh)** | 4 – 6 weeks | **48 – 72 real hours** (~2–3 days) | Cut to **12 – 24 hours** when seeded with a mature sponge filter |
| **Active Soil Ammonia Leach** | 2 – 4 weeks | **18 – 24 real hours** | New active aquasoil automatically leaches `NH3`, kickstarting the cycle |
| **Egg Gestation (Berried)** | 25 – 30 days | **12 – 24 real hours** | Faster for *Neocaridina* (~12h), slower for *Caridina* (~18h) & *Sulawesi* (~24h) |
| **Shrimplet → Adult** | 6 – 10 weeks | **24 – 36 real hours** | Requires mature `biofilm >= 30` to survive |
| **Active Soil Buffering Life** | 12 – 18 months | **21 – 30 real days** | Depletes faster if hard (`KH > 2`) tap water is poured into it |
| **Pellet Spoilage** | 2 – 4 hours | **2 real hours** | Spoils into `NH3` (ammonia) and `algaeLevel`; glass feeding dish halves substrate fouling |

### Offline Safety Cap (No Unfair Overnight Wipes)
- Offline catch-up integrates in fixed discrete steps (e.g., 5-minute buckets).
- **Offline Mortality Protection:** During unattended offline catch-up (`isOfflineCatchup: true`), shrimp `health` is clamped at a **critical floor of `20`** and lethal mortality rolls (ammonia death, WROD death, heat death) are suspended.
- When the player logs back in, neglected tanks show clear warning states (stressed shrimp, murky/algal water, expired soil, stale readings) and give a **grace window** during active play to intervene before lethal ticks resume.

---

## 2. The Nitrogen Cycle & Biofilm

Every tank independently tracks nitrogen chemistry and biological colonies:

| Variable | Range / Unit | Ideal (Cycled) | Description |
| :--- | :--- | :--- | :--- |
| `ammonia` (`NH3`) | `0.0 – 8.0 ppm` | `0.00 ppm` | Produced by shrimp waste, rotting food pellets, active soil leaching, or manual `DOSE_AMMONIA`. Toxic above `0.25 ppm`. |
| `nitrite` (`NO2`) | `0.0 – 8.0 ppm` | `0.00 ppm` | Produced as `aobColony` converts `NH3 → NO2`. Toxic above `0.25 ppm`. |
| `nitrate` (`NO3`) | `0.0 – 160 ppm` | `< 15 ppm` | Produced as `nobColony` converts `NO2 → NO3`. Consumed slowly by live plants; removed by partial water changes. Stressful above `30 ppm`. |
| `aobColony` | `0 – 100` | `80 – 100` | Ammonia-oxidizing bacteria living on filter media & substrate. Grows when `NH3 > 0.1` and a filter is running. |
| `nobColony` | `0 – 100` | `80 – 100` | Nitrite-oxidizing bacteria. Grows when `NO2 > 0.1` (lags behind AOB, producing the classic nitrite spike). |
| `biofilm` | `0 – 100` | `40 – 100` | Microscopic grazing layer on sponges, wood, moss, and botanicals. Essential for shrimplet survival (`>= 30`). |

### Cycling Rules
- **Tank #1 (Onboarding):** Starts pre-cycled (`aobColony = 90`, `nobColony = 90`, `biofilm = 65`, `NH3 = 0`, `NO2 = 0`, `NO3 = 5`).
- **Tank #2+ (Uncycled):** Starts sterile (`aobColony = 2`, `nobColony = 2`, `biofilm = 5`).
- **Cycled Threshold:** A tank is considered **Cycled** when `aobColony >= 80 && nobColony >= 80 && ammonia < 0.05 && nitrite < 0.05`.
- **Sponge-Filter Seeding (`SEED_SPONGE`):** Squeezing a mature sponge filter from a cycled tank into an uncycled tank transfers bacteria (`+45 aobColony`, `+45 nobColony`, `+20 biofilm`), dramatically accelerating commissioning.
- **Filter Capacity:** Running a tank without a filter caps bacterial growth at `20` and prevents safe stocking.

---

## 3. Water Chemistry, Evaporation & Active Soil

Every tank tracks 6 physical/chemical parameters alongside `algaeLevel` (`0–100`) and `waterClarity` (`0–100`):

- **`ph`** (`4.5 – 9.0`), **`gh`** (`0 – 20 dGH`), **`kh`** (`0 – 15 dKH`), **`tds`** (`0 – 600 ppm`), **`temperature`** (`14 – 34°C`), and **`soilBuffering`** (`0 – 100`, only for active aquasoil).

### Key Chemistry Dynamics
1. **Evaporation & Top-Offs:** Pure water slowly evaporates (`waterVolumePct` drops ~3–5% per real day), concentrating dissolved minerals and steadily **raising `tds`, `gh`, and `kh`**. Topping off with **Pure RO/Distilled Water** restores volume and returns TDS to baseline; topping off with tap or remineralized water causes TDS creep!
2. **Partial Water Changes (`10–25%`):** Replaces a fraction of tank water with the player's selected water mix (`TAP_DECHLORINATED`, `RO_PURE`, `RO_GH_KH`, `RO_GH_ONLY`, `RO_SULAWESI`, `BRACKISH_SALT`), blending `NO3`, `pH`, `GH`, `KH`, `TDS`, and `Temp` linearly.
   - **Osmotic Shock Penalty:** A water change `> 30%`, or one that shifts `TDS` by `> 35 ppm`, `pH` by `> 0.4`, or `Temp` by `> 3°C` in one step spikes shrimp `stress` (`+30 to +60`) and risks failed molts.
3. **Active Aquasoil Buffering:** While `soilBuffering > 0`, active soil actively absorbs `kh` (pulling it toward `0`) and buffers `ph` toward `5.8 – 6.2`. Every unit of `kh` neutralized drains `soilBuffering`. Once exhausted (`0`), `ph` drifts back toward source water until the player performs a **Substrate Reset**.
4. **Botanicals (Tannins):** Indian Almond Leaves, Alder Cones, and Cholla Wood gently lower `ph` (`-0.1 to -0.3`), boost `biofilm` growth, and reduce baseline shrimp `stress`, decaying over several real days before needing replacement.
5. **Tactile Testing & Stale Readings:** Exact chemistry values are **not** shown live for free. Each tank stores `lastTestedReadings` (value + `testedAt` timestamp). Players refresh readings using:
   - **Master Liquid Test Kit** (consumable reagent drops → updates `NH3`, `NO2`, `NO3`, `pH`).
   - **GH/KH Drop Test Kit** (consumable → updates `GH`, `KH`).
   - **Digital TDS Pen** (permanent tool → instant `TDS` reading).
   - **Tank Thermometer** (installed accessory → continuous live `Temp` reading).

---

## 4. Species Parameter Bands & Mortality Mechanics

### Species Tolerance Bands

| Genus / Species | Ideal pH | Ideal GH | Ideal KH | Ideal TDS | Ideal Temp | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Neocaridina** | `6.5 – 7.8` | `6 – 12` | `2 – 8` | `150 – 250` | `18 – 26°C` | Hardy; thrives in dechlorinated tap + inert sand/gravel |
| **Caridina (Bee / Taiwan / Pinto / Tiger)** | `5.4 – 6.5` | `4 – 6` | `0 – 1` | `100 – 160` | `20 – 23°C` | Sensitive; requires RO + `GH+` + active aquasoil; heat-sensitive above `24°C` |
| **Amano Shrimp** | `6.5 – 7.8` | `6 – 12` | `2 – 8` | `150 – 300` | `18 – 26°C` | Hardy algae grazer (`-12%` algae growth per shrimp); does not breed in freshwater |
| **Opae Ula** | `7.5 – 8.4` | `8 – 16` | `4 – 10` | `Brackish (1.010 SG)` | `18 – 27°C` | Ultra-resilient brackish volcano shrimp; very slow breeder |
| **Sulawesi Cardinal** | `7.8 – 8.5` | `6 – 8` | `4 – 6` | `120 – 180` | `27 – 29°C` | Endgame boss; requires RO + `Sulawesi 8.5` + heater; extreme swing sensitivity |

### Stress, Health & Mortality Rules
Each shrimp tracks `health` (`0–100`), `stress` (`0–100`), `foodLevel` (`0–100`), and `status` (`thriving`, `normal`, `stressed`, `wrod_warning`, `dead`):

1. **Ammonia / Nitrite Poisoning:** `NH3 > 0.25` or `NO2 > 0.25` increases `stress` rapidly and drains `health` proportional to concentration.
2. **Failed Molts — White Ring of Death (WROD):** Shrimp molt periodically as they grow/breed. If tank `GH` or `KH` is outside the species' tolerance band—or `stress >= 65`—a molt roll can fail, placing the shrimp in `wrod_warning` (visible white carapace band) for a **grace window (~2–4 hours active)** before dying unless minerals stabilize.
3. **Osmotic Shock:** Transferring a shrimp between tanks without **Drip Acclimation** when `|ΔTDS| > 35` or `|ΔpH| > 0.4` inflicts immediate shock (`+50 stress`, `-35 health`). Drip acclimation smoothly equalizes the shrimp over a short acclimation timer with zero shock.
4. **Temperature Extremes:** Exceeding species temp bounds (e.g., *Caridina* `> 25°C`, *Sulawesi* `< 24°C`) drains `health` and halts breeding.
5. **Shrimplet Biofilm & Filter Hazards:** Shrimplets (`lifeStage === 'shrimplet'`) lose `health` if `biofilm < 25`, and face a periodic intake-loss risk if the tank uses an **HOB Filter without an Intake Pre-Filter Sponge**.
6. **Dropped Eggs:** If a berried female's `stress` exceeds `75`, she may drop her egg clutch (`isBerried = false`) instead of hatching.

---

## 5. Dual-System Genetics, Breeding & Grading

### Breeding Life Cycle
1. **Sexing:** Every shrimp is `male` or `female`.
2. **Saddling:** Healthy adult females (`health >= 70`, `stress <= 35`, `foodLevel >= 40`, not berried) develop a visible **saddle** (`isSaddled = true`).
3. **Molt & Zoomies:** When a saddled female completes a healthy molt in a tank containing at least one compatible adult male, pheromone **zoomies** trigger and she becomes **berried** (`isBerried = true`, `berriedUntil = now + gestationDuration`).
4. **Hatching:** When `now >= berriedUntil` (and tank has capacity), `2 – 6` **shrimplets** hatch, inheriting genetics from both parents (`motherId`, `fatherId`).

### System A: Neocaridina (Polygenic Color Grade + Wild-Type Reversion)
- **Color Lines:** `red`, `blue`, `yellow`, `orange`, `green`, `black`, `wild`.
- **Same-Line Breeding:** Offspring inherits the parents' `colorLine`. `gradeScore` (`0–100`) is computed as:
  `clamp(0, 100, (mother.gradeScore + father.gradeScore) / 2 + normalRand(mean: 0, sd: 8))`
  *(Because both parents contribute 50%, culling pale **males** is just as vital as culling pale females!)*
- **Cross-Line Mixing (Wild-Type Reversion):** Crossing two different *Neocaridina* color lines (e.g., `red` × `blue`) has an **85% chance** to produce `wild` (`gradeScore: 5–20`) and a **15% chance** to produce a low-grade (`15–35`) version of one parent's line.
- **Neocaridina Grade Labels:**
  - `0 – 19`: **Wild-Type** (`WT`)
  - `20 – 39`: **Low Cherry / Low-Grade** (`C`)
  - `40 – 59`: **Sakura / Mid-Grade** (`B`)
  - `60 – 74`: **High-Grade Sakura** (`A`)
  - `75 – 89`: **Fire / High-Grade** (`S`)
  - `90 – 100`: **Painted / Super-Grade** (`SS`)

### System B: Caridina (Mendelian Recessive + Pattern Lines)
Each *Caridina* shrimp stores explicit Mendelian genotypes + a polygenic `gradeScore` (`0–100`):
- `beeAlleles: [BeeAllele, BeeAllele]` — `'C'` (Crystal, dominant) vs. `'TB'` (Taiwan Bee, recessive).
  - `C/C` = **Pure Red/Black Line (PRL/PBL)**
  - `C/TB` = **Mischling** (visually looks like a Crystal Red/Black, but carries the hidden `TB` gene!)
  - `TB/TB` = **Taiwan Bee** (expresses *Blue Bolt*, *Black King Kong*, *Red Panda*, or *Wine Red*)
- `tigerAlleles: [TigerAllele, TigerAllele]` — `'N'` (Normal) vs. `'T'` (Tiger). Crossing Tiger × Bee/TB produces **Tibee** / **Taitibee**; backcrossing to `TB` unlocks **Pinto** patterns (`zebra_pinto`, `spotted_head`, `galaxy_fishbone`).
- `eyeAlleles: [EyeAllele, EyeAllele]` — `'N'` (Dark Eye) vs. `'OE'` (Recessive **Orange Eye** — huge multiplier on Tigers and Pintos!).
- **Caridina Grade Labels:** `0–29 (C)`, `30–49 (B)`, `50–64 (A)`, `65–79 (S)`, `80–91 (SS)`, `92–100 (SSS / Show-Grade)`.

### Whimsical Easter-Egg Mutations
When a tank is thriving (`stress < 15`, `biofilm >= 60`) and contains a matching rare trinket (e.g., *Ceramic Teacup*, *Moon Pebble*, *Marimo Trio*), there is a **2% mutation chance** per hatched clutch for one shrimplet to appear as a rare whimsical collectible (*Matcha*, *Starlight*, *Boba*). Whimsical morphs are cherished collectibles with bonus prestige value in the Shrimp Journal.

---

## 6. Breeder Economy (`$`), Sales Channels & Anti-Soft-Lock

Currency is **Cash (`$`)** (stored as integer cents or whole dollars; display `$12.50` or `$12`).

### Pricing Formula
`unitPrice = speciesBasePrice × gradeMultiplier × linePurityMultiplier × orangeEyeBonus`

### Three Sales Channels
1. **Local Fish Store (LFS) Trade-In:**
   - Instant liquidity for any shrimp, especially **culls** and wild-type **Skittles**.
   - Pays `~40%` of base market value (`$1 – $2` for culls); requires no shipping supplies.
2. **Hobbyist Marketplace (Graded Packs):**
   - Sell packs of **5 or 10** matching-line shrimp (or labeled F1 Mischlings) at `~100%` market value.
   - Requires **Shipping Supplies** (`1× Breather Bag Pack + Insulated Box`) and **Parameter Transparency** (the tank must have been tested within the last 24h so buyers see verified `pH / GH / KH / TDS`).
3. **Specialty Breeder Orders & Auctions:**
   - Rotating high-value commissions (e.g., *"6× Painted Fire Red, Grade 90+"* or *"3× Orange Eye Galaxy Pinto, SSS"*).
   - Pays **`135% – 175%`** of market value plus Breeder Reputation.

### Anti-Soft-Lock Safety Net
- Basic dechlorinated tap water changes and sponge-filter rinsing always cost **`$0`**.
- If a player ever reaches `cash < $15` with `0` living shrimp across all tanks, the **Local Fish Store Starter Rescue** button becomes available (once per 24h), granting 2 free low-grade Red Cherry shrimp and 5 free test drops so recovery is always possible.

---

## 7. Milestone 2 Hazards (Planned Extension)

Designed cleanly into the same `TankState` architecture for Milestone 2:
- **Planaria (`planariaLevel: 0..100`):** Triggered by chronic overfeeding (spoiling pellets outside a feeding dish) or unquarantined plants; hunts shrimplets and molting adults until removed with **Glass Planaria Traps** or **No-Planaria** (warning: lethal to ornamental snails).
- **Scutariella japonica:** White snout-parasite on shrimp; treated via targeted **Salt Dip** in the grading cup.
- **Seasonal Room Temp Swings:** Ambient room temperature gently drifts warmer in summer (threatening *Caridina* without a cooling fan/chiller) and cooler in winter (requiring a heater).
- **Bacter AE Overdose:** Dosing excessive biofilm powder spikes dissolved oxygen demand, risking oxygen crash if aeration is weak.

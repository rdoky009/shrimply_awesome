# Simulation & Husbandry Mechanics — Shrimply Awesome

This document defines the pure, deterministic simulation rules for **Shrimply Awesome (Hardcore Breeder Edition)**. All formulas live in `shared/src/sim/` with zero DOM, React, or Express dependencies so both client and server execute identical logic.

---

## 1. Compressed 24/7 Real-Time Clock & Offline Safety Cap

Tanks run continuously in real time using UTC timestamps (`lastSimulatedAt`), with biological timelines compressed proportionally so multi-month selective-breeding generation turnover feels rewarding in browser play:

| Biological Process | Real-World Hobby | Game Time (Compressed 24/7) | Notes |
| :--- | :--- | :--- | :--- |
| **Fishless Tank Cycle (Fresh)** | 4 – 6 weeks (+6–8w maturity for *Caridina*/*Sulawesi*) | **48 – 72 real hours** (~2–3 days) | Cut to **12 – 24 hours** when seeded with a pH-matched mature sponge filter |
| **Active Soil Ammonia Leach** | 2 – 6 weeks (Amazonia) / minimal (Stratum) | **24h** (Amazonia) / **4h** mild (Stratum) | **Do not dose liquid ammonia** onto fresh Amazonia (`TAN > 5 ppm` stalls nitrifiers!) |
| **Egg Gestation (Berried)** | 21–35d (*Neo*), ~30d (*Caridina*), ~21d (*Sulawesi*), 30–38d (*Opae Ula*) | **12h** (*Neo*), **14h** (*Sulawesi*), **18h** (*Caridina*), **24h** (*Opae Ula*) | Warm Sulawesi hatch faster but carry smaller clutches (`8–16` eggs real / `1–3` game) |
| **Shrimplet / Larva → Adult** | 2.5–5 mo (*Neo*), 3–6 mo (*Caridina*), 6–12+ mo (*Opae Ula*) | **36h** (*Neo*), **48h** (*Caridina*), **54h** (*Sulawesi*), **96h** (*Opae Ula*) | Benthic shrimplets need `biofilm >= 25`; *Opae Ula* hatch as yolk-fed planktonic zoea larvae |
| **Active Soil Buffering Life** | 2–3+ yrs in `0 KH` RO (12–18 mo in tap); 6–12 mo in compact UGF box | **45d** (Amazonia RO) / **24d** (Stratum RO); **2.2×** faster in UGF box | UGF boxes exhaust faster due to continuous flow through small soil charge, enabling instant zero-shock hot-swapping |
| **Sulawesi 8.5 External Prep** | 3–4 days pressurized CO₂ + ≥3h aeration | **4 real hours** (yields 3 ready batches) | Instant-dissolving **Sulawesi 7.5** needs no prep; **Sulawesi 8.5** unlocks Lake Towuti bosses |
| **Pellet Spoilage** | 2 – 4 hours | **2 real hours** | Spoils into `TAN` (ammonia) and `algaeLevel`; glass feeding dish halves substrate fouling |

### Offline Safety Cap (No Unfair Overnight Wipes)
- Offline catch-up integrates in fixed discrete steps (5-minute buckets).
- **Offline Mortality Protection:** During unattended offline catch-up (`isOfflineCatchup: true`), shrimp `health` is clamped at a **critical floor of `20`** and lethal mortality rolls (ammonia death, WROD death, heat death) are suspended.
- When the player logs back in, neglected tanks show clear warning states and grant a **10-minute post-login active grace window** (`loginGraceUntil`) to intervene before lethal ticks resume.

---

## 2. The Nitrogen Cycle, Emerson NH₃ Equilibrium & Microbiology

Every tank independently tracks nitrogen chemistry and biological guilds:

| Variable | Range / Unit | Ideal (Cycled) | Description |
| :--- | :--- | :--- | :--- |
| `ammonia` (`TAN`) | `0.0 – 8.0 ppm` | `0.00 ppm` | **Total Ammonia Nitrogen** (`NH3 + NH4+`), matching what liquid test kits measure. Produced by waste, rotting pellets, active soil leaching, or manual `DOSE_AMMONIA`. |
| `nh3` *(derived)* | `mg/L` | `< 0.015 mg/L` | **Un-ionized toxic ammonia** derived dynamically from `TAN`, `pH`, and `Temp` via the Emerson et al. (1975) equilibrium. |
| `nitrite` (`NO2`) | `0.0 – 8.0 ppm` | `0.00 ppm` | Oxidizes copper in freshwater shrimp hemocyanin. Toxic above `0.25 ppm`. |
| `nitrate` (`NO3`) | `0.0 – 160 ppm` | Species-dependent | Ideal `< 20 ppm` (*Neo*/*Amano*/*Opae Ula*), `< 10 ppm` (softwater *Caridina*), `< 5 ppm` (*Sulawesi*). Consumed slowly by live plants; removed by water changes. |
| `aobColony` | `0 – 100` | `80 – 100` | Ammonia-oxidizing guild (**AOA Thaumarchaeota** + **comammox *Nitrospira*** + AOB). Freshwater biofilters—especially acidic aquasoil tanks—are dominated by AOA & comammox rather than classic AOB alone. |
| `nobColony` | `0 – 100` | `80 – 100` | Nitrite-oxidizing guild (NOB & comammox *Nitrospira*). Lags behind ammonia oxidizers during cycling, creating the classic nitrite spike. |
| `biofilterPhAffinity` | `4.5 – 9.0` | Matches tank `pH` | Tracks the pH regime the biofilter's microbial guild is adapted to. Drifts gradually toward tank `pH` as colonies grow. |
| `biofilm` | `0 – 100` | `40 – 100` | Microscopic grazing layer on sponges, wood, moss, and botanicals. Essential for benthic shrimplet survival (`>= 25`). |

### Dynamic Un-Ionized NH₃ Toxicity (Emerson 1975)
Test kits read Total Ammonia Nitrogen (`TAN`), but **un-ionized NH₃** drives acute toxicity:

$$\text{p}K_a = 0.09018 + \frac{2729.92}{T_{\text{K}}}, \qquad f_{\text{NH}_3} = \frac{1}{1 + 10^{\text{p}K_a - \text{pH}}}, \qquad \text{NH}_3 = \text{TAN} \times f_{\text{NH}_3}$$

- At `0.25 ppm TAN`: an acidic *Caridina* tank (`pH 6.0, 22°C`) yields only `0.00011 mg/L NH₃` (mild), whereas a hot alkaline *Sulawesi* tank (`pH 8.5, 29°C`) yields `0.048 mg/L NH₃` (over **400×** more toxic, hitting the `0.05 mg/L` acute veterinary threshold!).
- Chronic stress begins above `0.015 mg/L NH₃`, acute health drain above `0.03 mg/L NH₃`, and severe toxicity at `>= 0.05 mg/L NH₃` (plus minor high-TAN ammonium stress when `TAN > 2.0 ppm`).

### Cycling, Acid-Adapted Seeding & Nitrifier Stall Rules
- **Tank #1 (Onboarding):** Starts pre-cycled (`aobColony = 90`, `nobColony = 90`, `biofilterPhAffinity = 7.2`, `biofilm = 65`, `TAN = 0`, `NO2 = 0`, `NO3 = 5`).
- **Tank #2+ (Uncycled):** Starts sterile (`aobColony = 2`, `nobColony = 2`, `biofilm = 5`).
- **Cycled Threshold:** `aobColony >= 80 && nobColony >= 80 && ammonia < 0.05 && nitrite < 0.05`. Brackish *Opae Ula* ecospheres (tiny bioloads, often run filterless where colonies cap at `20`) use a scaled threshold of `aobColony >= 16 && nobColony >= 16` with the same `ammonia < 0.05 && nitrite < 0.05` water checks.
- **High-Ammonia / Nitrite Stall:** If `TAN > 5.0 ppm` or `NO2 > 5.0 ppm` (e.g., dosing liquid ammonia onto fresh high-leach ADA Amazonia), nitrifier growth slows by **75%** until diluted with a water change.
- **Sponge-Filter Seeding (`SEED_SPONGE`) with pH Affinity:** Squeezing a mature sponge transfers up to `+45 aobColony / +45 nobColony / +20 biofilm` when donor and target pH match (`|ΔpH| <= 0.6`). Transferring an alkaline *Neocaridina* sponge (`pH 7.5`) into an acidic *Caridina* tank (`pH 5.8`) shocks alkaline-adapted microbes, cutting transfer efficiency down to `~30%` until acid-adapted AOA establish.
- **Bottled Bacteria (`DOSE_BACTERIA`):** Full boost in neutral/alkaline water, ~50% effectiveness in acidic tannin-rich soil (`pH < 6.3`).
- **Filter Capacity:** Running without a filter caps biological colonies at `20` (note: *Opae Ula* brackish ecospheres thrive filterless with tiny bioloads!).

---

## 3. Water Chemistry, Ionic TDS, Active Soil CEC & UGF Hot-Swap

Every tank tracks `ph` (`4.5–9.0`), `gh` (`0–25 dGH`), `kh` (`0–20 dKH`), `nonHardnessTds` (sodium/chloride/marine salt/organics), `temperature` (`14–34°C`), `waterVolumePct`, `soilBuffering` (`0–100`), `algaeLevel`, and `waterClarity`.

### Stoichiometrically Derived TDS & Brackish Specific Gravity
- **Derived TDS (`computeDerivedTds`):** Computed directly from dissolved ionic components on a standard `0.64×` meter curve:
  `tds = gh * 15.5 + kh * 13.5 + nonHardnessTds + nitrate * 0.4`
  - Example: `GH 7, KH 4, nonHardnessTds 20, NO3 5` → `~185 ppm` (*Neocaridina*).
  - Example: `GH 12, KH 8` → `>= 294 ppm` (internally consistent!).
  - Example: Brackish `1.010 SG` (*Opae Ula*) carries `~13,500 ppm` dissolved marine salts (`nonHardnessTds`), yielding `specificGravity = 1.000 + tds / 1_350_000 = 1.010 SG`.
- **Evaporation & Top-Offs:** Pure water evaporates (~4%/day; faster with a Clip-On Cooling Fan), concentrating `gh`, `kh`, `nonHardnessTds`, and derived `tds` / `specificGravity`. Pure RO top-offs restore baseline; tap top-offs cause steady TDS creep.
- **Partial Water Changes (`10–80%`):** Blends tank water linearly with the selected water mix (`TAP_DECHLORINATED`, `RO_PURE`, `RO_GH_KH`, `RO_GH_ONLY`, `RO_SULAWESI_75`, `RO_SULAWESI_85`, `BRACKISH_SALT`).
  - **Osmotic Shock:** Changes `> 30%`, or shifting `|ΔTDS| > 35 ppm` (freshwater) / `|ΔSG| > 0.002` (brackish), `|ΔpH| > 0.4`, or `|ΔTemp| > 3°C` spike shrimp `stress`.
- **Active Aquasoil Cation Exchange Capacity (CEC):** Negatively charged volcanic clay/humus sites pull `Ca²⁺`/`Mg²⁺` cations and release `H⁺`, which reacts with bicarbonate (`HCO₃⁻ + H⁺ → H₂O + CO₂`) to strip `KH` toward `0` and hold acidic `pH`.
  - **Amazonia (`sub_active_amazonia`):** Heavy 24h initial ammonia leach (cycles without liquid ammonia!), deep `45d` RO buffering life.
  - **Fluval-Style Stratum (`sub_active_stratum`):** Minimal 4h mild leach (fast cycle), `24d` RO buffering life.
  - Pouring hard `KH > 1` tap water saturates CEC sites rapidly!
- **UGF Box Modular Hot-Swap (`HOT_SWAP_UGF`):** Continuous flow through a compact UGF box soil charge depletes `soilBuffering` **2.2× faster**, but enables instant **Hot-Swap** with a fresh active soil bag in inventory—restoring `soilBuffering = 100` with **zero ammonia leach, zero biofilter loss, and zero shrimp stress** (unlike full `RESET_SUBSTRATE`, which loses 35% biofilter colony, restarts soil leach, and stresses residents `+20`).
- **Alkaline Aragonite / Crushed Coral (`sub_lava_sand`):** Marine salt at `1.010 SG` supplies only `~3.5 dKH`; lava rock alone is inert. Aragonite sand actively dissolves CaCO₃ to maintain `8–12 dKH` (target `~9.5 dKH`) and `pH 7.8–8.2` for *Opae Ula* and *Sulawesi*. Because `TDS` is derived stoichiometrically from GH + KH + non-hardness salts, aragonite-buffered Sulawesi water lands at `~264 ppm` (Cardinal, Sulawesi 7.5) / `~229 ppm` (Harlequin, Sulawesi 8.5); the Sulawesi ideal TDS bands below include this range.
- **Botanicals (Tannins):** Catappa leaves, alder cones, and cholla wood grow biofilm and soothe stress; tannins measurably lower `pH` only in low-KH water (`KH < 3`).
- **Tactile Testing:**
  - **Master Liquid Test Kit** → updates `TAN (NH3/NH4+)`, `NO2`, `NO3`, `pH` (auto-computing un-ionized `NH3` warning on clipboard!).
  - **GH/KH Drop Test Kit** → updates `GH`, `KH`.
  - **Digital TDS Pen** → free freshwater `TDS` check (reads `> 999 ppm — Use Refractometer` on brackish tanks).
  - **Optical Refractometer** → free brackish `Specific Gravity (SG)` check (`1.000–1.025 SG`).
  - **Tank Thermometer** → live continuous `Temp` readout.

---

## 4. Taxonomy, Species Parameter Bands & Mortality

### Verified Taxonomy & Parameter Bands

| Species Group | Scientific Name(s) | Ideal pH | Ideal GH | Ideal KH | Ideal TDS / SG | Ideal Temp | Max NO₃ | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Neocaridina** | *Neocaridina davidi* | `6.5 – 7.8` | `6 – 8` | `2 – 5` | `150 – 260 ppm` | `18 – 26°C` | `20 ppm` | Hardy; **asymmetric cohabitation**: survives & breeds mildly suboptimally in soft acidic *Caridina* tanks once acclimated! |
| **Softwater Bee / TB / Pinto** | *Caridina logemanni* (& Taitibee hybrids) | `5.4 – 6.5` | `4 – 6` | `0 – 1` | `100 – 160 ppm` | `20 – 23°C` | `10 ppm` | Sensitive; requires RO + `GH+` + active aquasoil; declines in hard *Neo* water |
| **Tiger Caridina** | *Caridina mariae* (OEBT) / *C. cantonensis* (Tangerine) | `6.0 – 7.5` | `4 – 8` | `0 – 4` | `120 – 220 ppm` | `19 – 24°C` | `10 ppm` | Overlaps comfortably with *Neocaridina* without interbreeding! |
| **Amano Shrimp** | *Caridina multidentata* | `6.5 – 7.8` | `6 – 10` | `2 – 6` | `150 – 300 ppm` | `18 – 26°C` | `20 ppm` | Algae grazer (`-12%` algae growth each); larvae require marine water (does not breed in freshwater) |
| **Opae Ula** | *Halocaridina rubra* | `7.5 – 8.4` | Brackish | `6 – 12` | **`1.008 – 1.016 SG`** | `18 – 27°C` | `20 ppm` | **Strictly brackish** (dies in freshwater `< 1.004 SG`); needs marine salt + aragonite (`< 4 dKH` risks WROD); yolk-fed planktonic zoea larvae! |
| **Sulawesi Cardinal** | *Caridina dennerli* | `7.4 – 8.4` | `5 – 8` | `2.5 – 12` | `130 – 300 ppm` | `27 – 29°C` | `5 ppm` | Thrives on instant **Sulawesi Mineral 7.5** + inert/mineral substrate + heater (tolerates aragonite-buffered 8–12 dKH & derived ~264 TDS) |
| **Sulawesi Harlequin** | *Caridina woltereckae* | `8.0 – 8.6` | `6 – 8` | `4.5 – 12` | `130 – 260 ppm` | `27.5 – 29.5°C` | `3 ppm` | **Lake Towuti Endgame Boss:** requires CO₂-prepped **Sulawesi Mineral 8.5** + rock-solid zero-ammonia maturity (tolerates aragonite-buffered 8–12 dKH & derived ~229 TDS) |

### Stress, Molting (Pre-Molt vs. WROD) & Mortality Rules
1. **Un-Ionized NH₃ & Nitrite Toxicity:** Driven by dynamic `computeUnionizedNh3(TAN, pH, temp)` and `NO2 > 0.25 ppm`.
2. **Failed Molts — White Ring of Death (WROD):** Out-of-band `GH`/`KH` (or `< 4 dKH` in brackish *Opae Ula*) or `stress >= 65` can trigger `wrod_warning` (widened abnormal carapace gap — distinct from a normal faint pre-molt seam; healthy shed exuviae remain in-tank for 48h for calcium recycling, reducing WROD risk modestly before dissolving!). Gives a **3-hour active grace window** to stabilize minerals. Calcium Mineral Balls provide a modest `-15%` grazing supplement, never replacing proper GH/KH.
3. **Osmotic Shock:** Unacclimated transfers across differing parameters inflict `+50 stress`, `-35 health`. Drip acclimation prevents shock.
4. **Larval vs. Benthic Shrimplet Survival:**
   - **Benthic shrimplets** (*Neo*, *Caridina*, *Sulawesi*) lose health if `biofilm < 25` and risk loss in unguarded HOB intakes.
   - **Planktonic zoea larvae** (*Opae Ula*) are **yolk-fed** (immune to low biofilm!) but vulnerable to mechanical/HOB filter intakes.
5. **Dropped Eggs:** Berried females with `stress > 75` risk dropping their clutch.

---

## 5. Dual-System Genetics, Separate Grading Trees & Orange Eye Lines

### Breeding Life Cycle
- Healthy adult females (`health >= 70`, `stress <= 35`, `foodLevel >= 40`, within temp band) saddle → molt (triggering male pheromone **zoomies**) → become **berried** → hatch species-appropriate clutches (`3–6` *Neo*, `2–5` *Caridina*, `1–3` *Sulawesi*, `1–2` *Opae Ula*).
- **Temperature-Skewed Sex Ratio (*Neocaridina*):** Cooler tanks (`<= 21°C`) skew ~60% female; warmer tanks (`>= 24.5°C`) skew ~60% male.

### System A: *Neocaridina davidi* (Polygenic Grade + Wild-Type Reversion + Recessive Orange Eye)
- **Color Lines:** `red`, `yellow`, `orange`, `blue`, `green`, `black`, `wild`.
- **Same-Line Breeding:** `gradeScore = clamp(0, 100, (mother + father)/2 + N(0, 8))`.
- **Cross-Line Mixing:** 85% chance of `wild` reversion (`gradeScore 5–20`), 15% low-grade parent color.
- **Recessive Orange Eye (`eyeAlleles: ['N' | 'OE', 'N' | 'OE']`):** Crossing **OE Red Demon** or **OE Blue Dream** (`OE/OE`) into another line yields F1 carriers (`N/OE`) and F2 **25% `OE/OE`** (unlocking high-value **OE Green Jade / OE Green Demon**, **OE Yellow**, **OE Black Rose**!).
- **Grading Ladder:** `WT` (0–19) → `C` Low Cherry (20–39) → `B` Sakura (40–59) → `A` High Sakura (60–74) → `S` Fire (75–89) → `SS` Painted / Super (90–100).

### System B: *Caridina* (Mendelian Recessive + Separate Grading Trees)
- `beeAlleles` (`C` Crystal dominant vs. `TB` Taiwan Bee recessive):
  - `C/C` = PRL / PBL Crystal (`car_crs`, `car_cbs`)
  - `C/TB` = **Mischling** (`car_mischling`, hidden `TB` carrier!)
  - `TB/TB` = **Taiwan Bee** (`car_blue_bolt`, `car_king_kong`, `car_red_panda`)
  - **Backcross Advantage:** `Mischling (C/TB) × Mischling (C/TB)` = `25% TB`, `50% C/TB`, `25% C/C` non-carrier lookalikes; backcrossing `Mischling (C/TB) × Taiwan Bee (TB/TB)` doubles output to **`50% TB`** and guarantees every Crystal sibling is a `C/TB` carrier!
- `tigerAlleles` (`N` vs. `T`) & `eyeAlleles` (`N` vs. `OE`):
  - `Tiger (T/T) × Crystal (C/C)` → **Tibee** (`car_tibee`, muddled F1 hybrid).
  - Backcrossing Tibee/Tiger to `TB/TB` unlocks **Taitibee / Pinto** lines: **Zebra / Spotted Head Pinto** (`car_pinto_zebra`) → **Galaxy Fishbone** (`car_galaxy_pinto`) → pinnacle **Metallic Boa** (`car_metallic_boa`, bred from 85+ Galaxy/Pinto stock!).
- **Separate *Caridina* Grading Trees:**
  - **Crystal / Bee / PRL / Taiwan Bee (`caridina_bee_k`):** `C (K0–K2)` → `B (K4)` → `A (K6)` → `S (K8 Hinomaru)` → `SS (K10–K12 No-Entry)` → `SSS (K14 Mosura / Show)`.
  - **Tiger / Tibee / Pinto / Galaxy / Boa (`caridina_pinto`):** `Low Pattern` → `Mid Pattern` → `Spotted / Zebra` → `Spider-Legs / Fishbone` → `High Metallic` → `Show Master`.

### Whimsical Easter-Egg Mutations
Thriving *Neocaridina* tanks (`stress < 15`, `biofilm >= 60`) with matching whimsical trinkets roll a **2% clutch mutation** for at most one rare collectible (*Matcha*, *Starlight*, *Boba*). *Caridina*, *Sulawesi*, and *Opae Ula* clutches never produce these Neocaridina variants.

---

## 6. 2025–2026 Breeder Economy (`$`), Conservation Grants & Anti-Soft-Lock

Pricing reflects 2025–2026 US specialty retail & breeder swap realities:
- **Standard Mid-Tier *Caridina*:** CRS/CBS `$8` base, standard Taiwan Bees `$9–$10`, standard Zebra Pinto `$11`, standard Galaxy Fishbone `$13` (mid-tier rather than `$75+`).
- **High-Margin Hard-Water Endgame:** **Orange Eye *Neocaridina*** (`$29–$30` OE Red Demon / OE Blue Dream; `$65–$90+` OE Green Jade / High-Grade OE Neos).
- **Collector `$75–$200+` Tier:** **Metallic Boa** (`$75` base → `$220+` Show Master OE), rare **OE *Caridina***, and competition **K14 PRL Show** orders.
- **Sulawesi Conservation Economy:** USA-bred **Sulawesi Cardinals** retail at realistic `$16` base, made economically rewarding via rotating **Lake Matano & Lake Towuti Conservation Grants** (`2.2×–2.6×` payout + massive reputation) and **Sulawesi Harlequins** (`$45` base).
- **Three Channels:** LFS bulk trade-in (~40%, instant liquidity for culls), Hobbyist Marketplace (5 or 10 same-species/line packs, 100% value, requires Shipping Pack + a complete TAN/NO2/NO3/pH/GH/KH/TDS-or-SG water log tested within 24h), and Specialty Breeder Orders & Conservation Grants (`140%–260%` + Rep).
- **Anti-Soft-Lock:** Basic dechlorinated tap water and sponge rinsing cost `$0`; **LFS Starter Rescue** activates when `cash < $15` and `0` living shrimp (once per 24h).

---

## 7. Milestone 2 Hazards (Planned Extension)

Designed cleanly into `TankState` for Milestone 2 with accurate biological separation:
- **Planaria (`planariaLevel: 0..100`):** Triangle-headed eyespotted flatworms (distinguished from harmless rounded *Rhabdocoela* / detritus worms) triggered by chronic substrate overfeeding or unquarantined plants. Squishing regenerates fragments; treated with **Glass Planaria Traps** or **No-Planaria** (warning: betel-nut alkaloid leaves **multi-month residual snail toxicity** requiring activated carbon and substrate flushing).
- **Hydra:** Stinging cnidarian polyps anchored to glass, plants, and decor (cannot be salt-dipped on shrimp!). Treated via tank-wide dewormer or pausing powdered fry foods to starve blooms.
- ***Scutariella japonica*:** Tiny white flatworm ectosymbiont on the shrimp's rostrum laying eggs inside the gill chamber. Treated via **30–60s non-iodized aquarium salt dip** (`15 g/cup` *Neo*, half strength *Caridina*) **plus 21-day shed-molt removal** to break egg reinfection.
- **Copper Toxicity (Authentic Sources):** Real invertebrate wipes come from **copper fish parasite medications** (`0.15–0.20 mg/L`), **stagnant/hot copper plumbing**, **algaecides**, and **unquarantined nursery plants** dipped in copper snail killers—*not* mainstream planted-tank fertilizers (`< 0.002 mg/L` trace copper; shrimp biologically require trace copper for hemocyanin).
- **Seasonal Room Temp Swings & Bacter AE Oxygen Crash:** Summer heatwaves (`> 24°C`) require cooling fans/chillers; overdosing aerobic *Bacillus* biofilm powder depletes dissolved oxygen if aeration is weak.

# Species Roster, Equipment, Substrates & Rack Tanks — Shrimply Awesome

This document defines the domain catalogs in `shared/src/catalog/`. Every entry specifies an `assetKey`; placeholder visual specs (dimensions, colors, shapes) live in the client-owned central asset manifest (`client/src/assets/assetManifest.ts`) so the placeholder-first pixel-art renderer works immediately and swaps cleanly when custom pixel art is dropped into `client/public/assets/`.

---

## 1. Shrimp Roster (Verified Taxonomy & 2025–2026 Market Tiers)

### A. *Neocaridina davidi* (Hardy Tap / Remineralized RO; Asymmetric Softwater Tolerance)
Mixing different color lines in one tank causes wild-type reversion; recessive **Orange Eye (`OE/OE`)** can be bred onto any line for a high-margin hard-water endgame.

| ID (`speciesId`) | Display Name | Color Line | Base Market Price | Placeholder Color | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `neo_wild` | Wild-Type Neocaridina | `wild` | `$1.00` | `#8D7B68` | Translucent brownish cull / reversion morph |
| `neo_red_cherry` | Red Cherry → Painted Fire Red | `red` | `$2.50` (up to `$7.50` SS) | `#E63946` | Starter colony (4× low-grade in Tank #1) |
| `neo_yellow_neon` | Yellow Golden Back | `yellow` | `$3.50` (up to `$10.50` SS) | `#F4D35E` | Bright golden dorsal stripe |
| `neo_orange_sunkist` | Orange Sunkist | `orange` | `$3.50` (up to `$10.50` SS) | `#FB8500` | Vivid tangerine shell |
| `neo_blue_dream` | Blue Dream | `blue` | `$4.50` (up to `$13.50` SS) | `#3A86FF` | Deep sapphire velvet; high hobbyist demand |
| `neo_green_jade` | Green Jade | `green` | `$5.50` (up to `$16.50` SS) | `#2D6A4F` | Hard-to-stabilize emerald line (cross with OE for `$80+` OE Green Demon!) |
| `neo_black_rose` | Black Rose | `black` | `$5.50` (up to `$16.50` SS) | `#2B2D42` | Glossy obsidian shell |
| `neo_oe_red_demon` | Orange Eye Red Demon | `red` (`OE/OE`) | `$29` (up to `$87` SS) | `#C1121F` + `#FF9F1C` | Recessive Orange Eye *Neocaridina* endgame line |
| `neo_oe_blue_dream` | Orange Eye Blue Dream | `blue` (`OE/OE`) | `$30` (up to `$90` SS) | `#1D4ED8` + `#FF9F1C` | Stabilized OE sapphire *Neocaridina*; gateway to OE Green/Black lines |
| `neo_oe_green_jade` | Orange Eye Green Demon | `green` (`OE/OE`) | `$35` (up to `$105` SS) | `#1B7F5A` + `#FF9F1C` | Bred-only OE Green Jade endgame line (`$80+` show grade) |
| `neo_oe_yellow_neon` | Orange Eye Yellow Golden Back | `yellow` (`OE/OE`) | `$30` (up to `$90` SS) | `#D4A017` + `#FF9F1C` | Bred-only OE Yellow line |
| `neo_oe_black_rose` | Orange Eye Black Rose | `black` (`OE/OE`) | `$35` (up to `$105` SS) | `#1B1B2F` + `#FF9F1C` | Bred-only OE Black Rose line |

### B. Softwater & Tiger *Caridina* (*C. logemanni*, *C. mariae*, *C. cantonensis*)
Crystal/Bee/PRL and Taiwan Bees use the **`C–SSS (K0–K14)`** shell-opacity scale; Tigers, Tibees, Pintos, Galaxies, and Boas use the separate **Pattern & Metallic Sheen** scale.

| ID (`speciesId`) | Display Name | Scientific Name & Genetics | Base Market Price | Placeholder Color | Unlock / Breeding Path |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `car_tangerine_tiger` | Tangerine Tiger | *C. cantonensis* (`C/C, T/T`) | `$5` | `#F77F00` + `#370617` | Shop (no RO lock); cohabits with *Neocaridina* without interbreeding! |
| `car_crs` | Crystal Red (PRL) | *C. logemanni* (`C/C`) | `$8` (up to `$26` K14) | `#FF4D6D` + `#FFFFFF` | Shop (requires RO/DI or 100 Rep) |
| `car_cbs` | Crystal Black (PBL) | *C. logemanni* (`C/C`) | `$8` (up to `$26` K14) | `#1D1E22` + `#FFFFFF` | Shop |
| `car_mischling` | F1 Mischling | *C. logemanni* (`C/TB`) | `$5` | `#FF6B81` + `#F1FAEE` | Bred (`CRS × Taiwan Bee`) or Shop; hidden `TB` carrier! |
| `car_blue_bolt` | Taiwan Bee — Blue Bolt | *C. logemanni* (`TB/TB`) | `$9` (up to `$29` Extreme) | `#48CAE4` + `#CAF0F8` | Bred (`Mischling × Mischling` or `TB` backcross) or Shop |
| `car_king_kong` | Taiwan Bee — Black King Kong | *C. logemanni* (`TB/TB`) | `$10` (up to `$32` Extreme) | `#111111` + `#E5E5E5` | Bred (`TB` line) or Shop |
| `car_red_panda` | Taiwan Bee — Red Panda | *C. logemanni* (`TB/TB`) | `$10` (up to `$32` Extreme) | `#9D0208` + `#FFFFFF` | Bred (`TB` line) or Shop |
| `car_oebt` | Orange Eye Blue Tiger (OEBT) | *C. mariae* (`C/C, T/T, OE/OE`) | `$12` (up to `$38`) | `#1D3557` + `#FF9F1C` | Shop; overlapping Tiger band; gateway to Tibee/Pinto & OE crosses |
| `car_tibee` | Tibee F1 Hybrid | *C. logemanni × mariae/cantonensis* (`C/C, N/T`) | `$6` | `#8D99AE` + `#EDF2F4` | Bred (`Tiger × Crystal`); backcross to `TB/TB` for Taitibee/Pinto |
| `car_pinto_zebra` | Zebra / Spotted Head Pinto | Taitibee (`TB/TB, N/T`) | `$11` (up to `$35`) | `#1B1B1B` + `#FFFFFF` | Bred (Tiger/Tibee backcrossed to Taiwan Bee) |
| `car_galaxy_pinto` | Galaxy Fishbone | Taitibee (`TB/TB, N/T`) | `$13` (up to `$72` OE) | `#22223B` + `#F8F9FA` | Mid-upper selective Pinto line (`$9–$15` standard retail; OE multiplies value) |
| `car_metallic_boa` | Metallic Boa | Elite Taitibee (`TB/TB, N/T`) | **`$75`** (up to **`$220+`** OE Show) | `#14213D` + `#C0FDFF` | **Pinnacle collector Caridina:** selectively bred from 85+ Galaxy Fishbone lines |

### C. Utility, Brackish & Sulawesi *Caridina* Species

| ID (`speciesId`) | Display Name | Scientific Name & Habitat | Base Price | Placeholder Color | Special Role |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `amano` | Amano Shrimp | *Caridina multidentata* (Freshwater) | `$4.50` | `#A8DADC` | Utility algae-grazer (`-12%` algae growth); larvae require marine water |
| `opae_ula` | Opae Ula | *Halocaridina rubra* (**Brackish `1.010 SG`**) | `$5` | `#FF6B6B` | Strictly brackish Hawaiian volcano shrimp; yolk-fed planktonic zoea larvae; needs marine salt + aragonite |
| `sulawesi_cardinal` | Sulawesi Cardinal | *Caridina dennerli* (Lake Matano, `28°C`) | `$16` | `#9B1D20` + `#FFFFFF` | Thrives on instant **Sulawesi Mineral 7.5** + heater; big payouts via **Conservation Grants** |
| `sulawesi_harlequin` | Sulawesi Harlequin | *Caridina woltereckae* (Lake Towuti, `28.5°C`) | **`$45`** | `#590D22` + `#FFD166` | **Lake Towuti Endgame Boss:** requires CO₂-prepped **Sulawesi Mineral 8.5** + zero ammonia |

### D. Optional Whimsical Easter-Egg Collectibles (Rare Side-Mutations)
Preserved as charming rare mutations (`~2%` clutch chance when thriving + matching whimsical trinket placed):
- `whim_matcha` (**Matcha Shrimp**, `#70A9A1`) — 3+ moss items + thriving tank.
- `whim_starlight` (**Starlight Shrimp**, `#9B5DE5`) — *Blue* line + *Moon Pebble*.
- `whim_boba` (**Boba Shrimp**, `#6F4E37`) — *Ceramic Teacup Hide* + well-fed colony.

---

## 2. Equipment, Filtration & Climate Hardware

| ID | Display Name | Category | Cost | Mechanical Effect |
| :--- | :--- | :--- | :--- | :--- |
| `filter_sponge_sm` | Basic Sponge Filter + Air Pump | Filter | `$15` | Shrimp-safe bio-filtration, steady `biofilm`, seedable to new tanks (pH-affinity aware) |
| `filter_sponge_dual` | Dual-Arm Pro Sponge Filter | Filter | `$32` | 2× biofilter capacity + rapid `biofilm` regeneration |
| `filter_hob` | Hang-On-Back (HOB) Filter | Filter | `$40` | Strong water clarity & flow, **risks shrimplet & planktonic larva loss without a pre-filter sponge** |
| `addon_prefilter_sponge` | Intake Pre-Filter Sponge | Filter Add-on | `$8` | Eliminates HOB intake hazard + adds minor biofilm |
| `filter_ugf_box` | Undergravel Filter (UGF) Box | Filter (Pro) | `$55` | Compact active-soil flow depletes buffer **2.2× faster**, but unlocks **instant zero-shock Soil Hot-Swapping** (`HOT_SWAP_UGF`)! |
| `heater_mini` | Adjustable Mini Heater | Climate | `$25` | Holds steady warmth (`22–29.5°C`); mandatory for *Sulawesi*, unnecessary for indoor *Neo*/*Bee*/*Opae Ula* |
| `cooler_fan` | Clip-On Cooling Fan | Climate | `$30` | Drops tank temp by `-2°C` (accelerates evaporation → top off with `0 TDS` RO!) |
| `cooler_chiller` | Nano Aquarium Chiller | Climate (Pro) | `$140` | Locks cool `19–23°C` for elite *Caridina* with zero extra evaporation |
| `light_led_basic` | Clip-On LED Light | Lighting | `$20` | Enables live plant nitrate absorption; balanced algae growth |
| `thermometer_glass` | Glass Tank Thermometer | Tool (Installed) | `$8` | Unlocks continuous live `Temp` readout on that tank's HUD |
| `dish_glass_feeder` | Glass Feeding Dish + Tube | Accessory | `$12` | Catches sinking pellets off substrate, halving spoilage ammonia & planaria risk |
| `rodi_unit` | Under-Sink RO/DI Water Unit | Room Upgrade | `$120` | Unlocks unlimited `$0` **Pure RO/DI Water (`0 TDS`)** for top-offs & remineralizing |

---

## 3. Substrates (Chosen on Tank Setup, Reset, or UGF Hot-Swap)

| ID | Display Name | Type | Cost | Chemistry Effect |
| :--- | :--- | :--- | :--- | :--- |
| `sub_inert_gravel` | Natural Inert Gravel / Sand | Inert | `$10` | Neutral (`0` impact on pH/KH); ideal for *Neocaridina*, *Amano*, & *Tiger* |
| `sub_lava_sand` | Crushed Lava & Aragonite | Alkaline / Brackish | `$18` | Aragonite dissolves CaCO₃ to hold `KH 8–12` and `pH 7.8–8.2`; essential for *Opae Ula* & *Sulawesi* |
| `sub_active_stratum` | Fluval-Style Active Aquasoil | Active Buffer (CEC) | `$35` | Minimal 4h ammonia leach (fast cycle); pulls `KH → 0` and holds `pH ~6.1`; `24d` RO buffer life |
| `sub_active_amazonia` | Pro Active Aquasoil (Amazonia) | Active Buffer (Pro CEC) | `$55` | Heavy 24h ammonia leach (**do NOT dose ammonia!**); holds `pH ~5.8`; deep `45d` RO buffer life |

---

## 4. Testing Tools, Remineralizers, Botanicals & Consumables

### Testing & Transfer Tools (Room-Wide)
- `tool_liquid_test_kit` (**Master Liquid Test Kit**, `$28`, 30 tests) — Tests `TAN (NH3/NH4+)`, `NO2`, `NO3`, `pH` (auto-calculates un-ionized `NH3` toxicity!).
- `tool_gh_kh_kit` (**GH / KH Drop Test Kit**, `$18`, 30 tests) — Titration drop kit for `GH` and `KH`.
- `tool_tds_pen` (**Digital TDS Pen**, `$22`, permanent) — Instant freshwater `TDS` check (reads `> 999 ppm` on brackish tanks).
- `tool_refractometer` (**Optical Salinity Refractometer**, `$26`, permanent) — Instant `Specific Gravity (SG)` check (`1.000–1.025 SG`) for brackish *Opae Ula*.
- `tool_shrimp_net` (**Fine-Mesh Shrimp Net & Grading Cup**, free starter) — Inspect sex, grade, genetics, lineage, cull, or sell.
- `tool_drip_kit` (**Drip Acclimation Kit**, `$14`, permanent) — Safely equalizes parameters during transfers.

### Water Mixes & Remineralizers (Consumable)
- `chem_dechlorinator` (**Water Conditioner**, `$8`, 25 uses) — Optional tap-water conditioner: neutralizes tap chlorine/chloramines & soothes stress (`-8` stress) when selected on a tap water change.
- `chem_ammonia_bottle` (**Pure Liquid Ammonia**, `$10`, 20 doses) — Kickstarts fishless cycling on inert/low-leach substrates (avoid on fresh Amazonia!).
- `chem_quick_start` (**Bottled Nitrifying Bacteria**, `$16`, 5 doses) — Seeds nitrifiers (~50% efficiency in acidic `< 6.3 pH` soil).
- `min_gh_kh_plus` (**Mineral GH/KH+**, `$18`, 20 mixes) — Remineralizes RO water to `pH 7.2, GH 7, KH 4, ~185 TDS` for *Neocaridina*.
- `min_bee_gh_plus` (**Bee Mineral GH+**, `$22`, 20 mixes) — Remineralizes RO water to `GH 5, KH 0, ~130 TDS` for softwater *Caridina*.
- `min_sulawesi_75` (**Sulawesi Mineral 7.5**, `$24`, 20 mixes) — Instant-dissolving mineral salt (`pH 7.6, GH 6, KH 2.5, ~170 TDS`) for Sulawesi Cardinals (*C. dennerli*).
- `min_sulawesi_85` (**Sulawesi Mineral 8.5**, `$32`, 15 mixes) — Lake Towuti salt (`pH 8.4, GH 6.5, KH 5, ~168 TDS`) for Harlequins (*C. woltereckae*); requires **4h CO₂ + aeration prep** (yields 3 ready batches).
- `min_brackish_salt` (**Reef / Marine Salt Mix**, `$14`, 20 mixes) — Mixes `1.010 SG` brackish water (`~3.5 dKH` alone — pair with Aragonite substrate for `8–12 dKH`!) for *Opae Ula*.

### Botanicals, Foods & Shipping Supplies
- **Botanicals:** `bot_catappa_leaf` (`$6`), `bot_alder_cones` (`$8`), `bot_cholla_wood` (`$12`) — grow biofilm, lower stress, and gently lower pH only in soft low-KH water.
- **Foods:** `food_basic_pellet` (`$4`), `food_snowflake` (Soy Hull Snowflake — grows edible fungal mycelia, never rots!, `$10`), `food_mineral_ball` (Montmorillonite/Calcium grazing supplement, modest `-15%` WROD support, `$12`), `food_bacter_ae` (Aerobic biofilm powder; Milestone 2 DO-crash overdose risk, `$18`).
- **Shipping Supplies:** `ship_pack` (Breather Bags + Insulated Box + Heat/Cold Pack, `$6`).

### Plants, Hardscape & Optional Whimsical Decor
- **Plants:** `marimo_moss_ball`, `java_moss_clump`, `anubias_nana`, `bucephalandra`, `floating_salvinia`.
- **Hardscape & Hides:** `spider_driftwood`, `dragon_stone`, `lava_rock`, `clay_shrimp_tubes`.
- **Whimsical Trinkets & Shrimp Hats:** `teacup_hide`, `moon_pebble`, `mini_torii`, plus 7 cosmetic **Shrimp Hats**.

---

## 5. Multi-Tank Shrimp Rack Tiers

| Tank Vessel ID | Display Name | Volume | Max Shrimp | Max Decor Slots | Purchase Cost |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `tank_5gal_starter` | 5-Gal Rimless Starter | 5 gal | 15 | 6 | Free (Tank #1) / `$45` additional |
| `tank_10gal_breeder` | 10-Gal Standard Breeder | 10 gal | 35 | 10 | `$95` |
| `tank_20gal_long` | 20-Gal Long Pro Breeder | 20 gal | 65 | 14 | `$210` |
| `tank_brackish_jar` | 2-Gal Opae Ula Ecosphere | 2 gal | 20 | 4 | `$55` |

# Species Roster, Equipment, Substrates & Rack Tanks — Shrimply Awesome

This document defines the domain catalogs in `shared/src/catalog/`. Every entry specifies an `assetKey` and placeholder visual spec so the placeholder-first pixel-art renderer works immediately and swaps cleanly when custom pixel art is dropped into `client/public/assets/`.

---

## 1. Shrimp Roster

### A. Neocaridina davidi (Beginner — Hardy, Tap Water, Inert Substrate)
All *Neocaridina* morphs belong to the same species; mixing color lines in one tank causes wild-type reversion.

| ID (`speciesId`) | Display Name | Color Line | Base Market Price | Placeholder Color | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `neo_wild` | Wild-Type Neocaridina | `wild` | `$1` | `#8D7B68` | Translucent brownish cull / reversion morph |
| `neo_red_cherry` | Red Cherry → Painted Fire Red | `red` | `$3` (up to `$10` SS) | `#E63946` | Starter colony (4× low-grade in Tank #1) |
| `neo_yellow_neon` | Yellow Golden Back | `yellow` | `$4` (up to `$12` SS) | `#F4D35E` | Bright golden dorsal stripe |
| `neo_orange_sunkist` | Orange Sunkist | `orange` | `$4` (up to `$12` SS) | `#FB8500` | Vivid tangerine shell |
| `neo_blue_dream` | Blue Dream | `blue` | `$5` (up to `$14` SS) | `#3A86FF` | Deep sapphire velvet; high demand |
| `neo_green_jade` | Green Jade | `green` | `$6` (up to `$16` SS) | `#2D6A4F` | Hard-to-stabilize emerald line |
| `neo_black_rose` | Black Rose | `black` | `$6` (up to `$16` SS) | `#2B2D42` | Glossy obsidian shell |

### B. Caridina cantonensis (Advanced — RO/DI + GH+, 0 KH, Active Aquasoil, Cool Water)
Tracked with Mendelian recessive alleles (`beeAlleles`, `tigerAlleles`, `eyeAlleles`) and pattern grades (`C → SSS`).

| ID (`speciesId`) | Display Name | Genetic Line | Base Market Price | Placeholder Color | Unlock / Breeding Path |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `car_crs` | Crystal Red (PRL) | `C/C` | `$10` (up to `$50` SSS) | `#FF4D6D` + `#FFFFFF` | Shop (requires RO/DI or Caridina tier) |
| `car_cbs` | Crystal Black (PBL) | `C/C` | `$10` (up to `$50` SSS) | `#1D1E22` + `#FFFFFF` | Shop |
| `car_mischling` | F1 Mischling | `C/TB` | `$6` | `#FF6B81` + `#F1FAEE` | Bred (`CRS × Taiwan Bee`) or Shop; hidden `TB` carrier! |
| `car_blue_bolt` | Taiwan Bee — Blue Bolt | `TB/TB` | `$16` (up to `$45` SSS) | `#48CAE4` + `#CAF0F8` | Bred (`Mischling × Mischling`) or Shop |
| `car_king_kong` | Taiwan Bee — Black King Kong | `TB/TB` | `$18` (up to `$55` SSS) | `#111111` + `#E5E5E5` | Bred (`TB` line) or Shop |
| `car_red_panda` | Taiwan Bee — Red Panda | `TB/TB` | `$18` (up to `$55` SSS) | `#9D0208` + `#FFFFFF` | Bred (`TB` line) or Shop |
| `car_oebt` | Orange Eye Blue Tiger (OEBT) | `T/T, OE/OE` | `$15` (up to `$45` SSS) | `#1D3557` + `#FF9F1C` | Shop; gateway to Tibee/Pinto & Orange Eye crosses |
| `car_pinto_zebra` | Zebra / Spotted Head Pinto | `TB/TB + T` | `$30` (up to `$90` SSS) | `#1B1B1B` + `#FFFFFF` | Bred (Tibee/Taitibee backcrossed to TB) |
| `car_galaxy_pinto` | Galaxy Fishbone Pinto | `TB/TB + T` (elite) | `$65` (up to `$200+` OE SSS) | `#22223B` + `#F8F9FA` | Selective Pinto line-breeding; pinnacle Caridina prize |

### C. Utility & Specialty Species

| ID (`speciesId`) | Display Name | Environment | Base Price | Placeholder Color | Special Role |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `amano` | Amano Shrimp | Freshwater (`Neo` band) | `$5` | `#A8DADC` | Larger utility algae-muncher (`-12%` algae growth); cannot breed in freshwater |
| `opae_ula` | Opae Ula | Brackish (`1.010 SG`) | `$6` | `#FF6B6B` | Ultra-resilient Hawaiian volcano shrimp; thrives in minimal-maintenance brackish jars |
| `sulawesi_cardinal` | Sulawesi Cardinal | Hot Alkaline (`28°C, pH 8.2`) | `$25` (up to `$75`) | `#9B1D20` + `#FFFFFF` | Endgame boss species; white-gloved crimson shrimp requiring `Sulawesi 8.5` + heater |

### D. Optional Whimsical Easter-Egg Collectibles (Rare Side-Mutations)
Preserved as charming rare mutations (`~2%` clutch chance when thriving + matching whimsical trinket placed):
- `whim_matcha` (**Matcha Shrimp**, `#70A9A1`) — 3+ moss items + thriving tank.
- `whim_starlight` (**Starlight Shrimp**, `#9B5DE5`) — *Blue Dream* or *Blue Bolt* + *Moon Pebble*.
- `whim_boba` (**Boba Shrimp**, `#6F4E37`) — *Ceramic Teacup Hide* + well-fed colony.

---

## 2. Equipment, Filtration & Climate Hardware

Every tank on the Shrimp Rack has dedicated **Hardware Slots** (`filter`, `heater`, `cooler`, `light`, `feedingDish`, `thermometer`):

| ID | Display Name | Category | Cost | Mechanical Effect |
| :--- | :--- | :--- | :--- | :--- |
| `filter_sponge_sm` | Basic Sponge Filter + Air Pump | Filter | `$15` | Shrimp-safe bio-filtration, steady `biofilm` growth, can be **seeded** to cycle new tanks |
| `filter_sponge_dual` | Dual-Arm Pro Sponge Filter | Filter | `$32` | 2× bacterial capacity + faster `biofilm` regeneration |
| `filter_hob` | Hang-On-Back (HOB) Filter | Filter | `$40` | Strong water clarity & flow, **but risks shrimplet loss without a pre-filter sponge** |
| `addon_prefilter_sponge` | Intake Pre-Filter Sponge | Filter Add-on | `$8` | Eliminates HOB shrimplet intake hazard + adds minor biofilm |
| `filter_ugf_box` | Undergravel Filter (UGF) Box | Filter (Pro) | `$55` | Extends Active Aquasoil buffering lifespan by **+40%** & maximizes `aob/nob` capacity |
| `heater_mini` | Adjustable Mini Heater | Climate | `$25` | Holds tank temperature steady (`22–29°C` target); mandatory for *Sulawesi* |
| `cooler_fan` | Clip-On Cooling Fan | Climate | `$30` | Drops tank temp by `-2 to -3°C` (increases evaporation slightly) |
| `cooler_chiller` | Nano Aquarium Chiller | Climate (Pro) | `$140` | Locks exact cool temperature (`20–22°C`) for elite *Caridina* with zero extra evaporation |
| `light_led_basic` | Clip-On LED Light | Lighting | `$20` | Enables live plant nitrate absorption; balanced algae growth |
| `thermometer_glass` | Glass Tank Thermometer | Tool (Installed) | `$8` | Unlocks continuous live `Temp` readout on that tank's HUD |
| `dish_glass_feeder` | Glass Feeding Dish + Tube | Accessory | `$12` | Catches sinking pellets off the substrate, halving spoilage ammonia & planaria risk |
| `rodi_unit` | Under-Sink RO/DI Water Unit | Room Upgrade | `$120` | Unlocks unlimited `$0` **Pure RO Water (`0 TDS`)** for top-offs & *Caridina*/*Sulawesi* mixing |

---

## 3. Substrates (Chosen on Tank Setup or Reset)

| ID | Display Name | Type | Cost | Chemistry Effect |
| :--- | :--- | :--- | :--- | :--- |
| `sub_inert_gravel` | Natural Inert Gravel / Sand | Inert | `$10` | Neutral (`0` impact on pH/KH); ideal for *Neocaridina* & *Amano* |
| `sub_lava_sand` | Crushed Lava & Aragonite | Alkaline / Brackish | `$18` | Gently buffers pH upward (`7.8+`); ideal for *Opae Ula* & *Sulawesi* |
| `sub_active_stratum` | Fluval-Style Active Aquasoil | Active Buffer | `$35` | Pulls `KH → 0` and holds `pH ~6.0–6.3`; mild initial ammonia leach; `21d` base buffer life |
| `sub_active_amazonia` | Pro Active Aquasoil (Amazonia) | Active Buffer (Pro) | `$55` | Holds `pH ~5.6–6.0`, heavy initial ammonia leach (fast fishless cycle!), `30d` base buffer life |

---

## 4. Testing Tools, Remineralizers, Botanicals & Consumables

### Testing & Transfer Tools (Room-Wide)
- `tool_liquid_test_kit` (**Master Liquid Test Kit**, `$28`, 30 tests) — Tests `NH3`, `NO2`, `NO3`, `pH` via color-matching vials.
- `tool_gh_kh_kit` (**GH / KH Drop Test Kit**, `$18`, 30 tests) — Tests `GH` and `KH`.
- `tool_tds_pen` (**Digital TDS Pen**, `$22`, permanent) — Instant `TDS` check on any tank.
- `tool_shrimp_net` (**Fine-Mesh Shrimp Net & Grading Cup**, free starter) — Net shrimp to inspect sex/grade/lineage, cull, or sell.
- `tool_drip_kit` (**Drip Acclimation Kit**, `$14`, permanent) — Safely acclimates shrimp when transferring between tanks with different parameters (prevents osmotic shock).

### Water Mixes & Remineralizers (Consumable)
- `chem_dechlorinator` (**Water Conditioner**, `$8`, 25 uses) — Makes tap water safe for *Neocaridina*.
- `chem_ammonia_bottle` (**Pure Liquid Ammonia**, `$10`, 20 doses) — Kickstarts fishless cycling in uncycled tanks.
- `chem_quick_start` (**Bottled Nitrifying Bacteria**, `$16`, 5 doses) — Boosts `aobColony`/`nobColony` in new tanks.
- `min_gh_kh_plus` (**Mineral GH/KH+**, `$18`, 20 mixes) — Remineralizes RO water for *Neocaridina*.
- `min_bee_gh_plus` (**Bee Mineral GH+**, `$22`, 20 mixes) — Remineralizes RO water to `GH 5, KH 0` for *Caridina*.
- `min_sulawesi_85` (**Sulawesi 8.5 Mineral**, `$28`, 15 mixes) — Remineralizes RO water to `pH 8.2, GH 7, KH 5` for *Sulawesi*.
- `min_brackish_salt` (**Brackish Marine Salt**, `$14`, 20 mixes) — Mixes `1.010 SG` water for *Opae Ula*.

### Botanicals, Foods & Shipping Supplies
- **Botanicals:** `bot_catappa_leaf` (Indian Almond Leaf, `$6`), `bot_alder_cones` (Alder Cones, `$8`), `bot_cholla_wood` (Cholla Wood, `$12`) — boost `biofilm`, add tannins, lower stress.
- **Foods:** `food_basic_pellet` (Basic Shrimp Pellets, `$4`), `food_snowflake` (Soy Hull Snowflake — does not spoil/foul water!, `$10`), `food_mineral_ball` (Calcium Mineral Rock — lowers WROD risk, `$12`), `food_bacter_ae` (Biofilm Booster — skyrockets shrimplet survival; Milestone 2 overdose risk, `$18`).
- **Shipping Supplies:** `ship_pack` (Breather Bags + Insulated Box + Heat/Cold Pack, `$6` per pack) — required for Hobbyist Marketplace & Breeder Order shipments.

### Plants, Hardscape & Optional Whimsical Decor
- **Plants (Nitrate Absorbers + Biofilm):** `marimo_moss_ball`, `java_moss_clump`, `anubias_nana`, `bucephalandra`, `floating_salvinia`.
- **Hardscape & Hides:** `spider_driftwood`, `dragon_stone`, `lava_rock`, `clay_shrimp_tubes`.
- **Optional Whimsical Trinkets & Shrimp Hats:** `teacup_hide`, `moon_pebble`, `mini_torii`, plus the 7 cosmetic **Shrimp Hats** (`hat_leaf_sprout` through `hat_mini_crown`) equippable in Inspect mode.

---

## 5. Multi-Tank Shrimp Rack Tiers

Players start with **1 tank slot** (pre-cycled 5-gal starter tank) and unlock up to **8 independent tanks** on their Shrimp Rack:

| Tank Vessel ID | Display Name | Volume | Max Shrimp | Max Decor Slots | Purchase Cost |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `tank_5gal_starter` | 5-Gal Rimless Starter | 5 gal | 15 | 6 | Free (Tank #1) / `$45` additional |
| `tank_10gal_breeder` | 10-Gal Standard Breeder | 10 gal | 35 | 10 | `$95` |
| `tank_20gal_long` | 20-Gal Long Pro Breeder | 20 gal | 65 | 14 | `$210` |
| `tank_brackish_jar` | 2-Gal Opae Ula Ecosphere | 2 gal | 20 | 4 | `$55` |

*(Larger tanks also buffer temperature and ammonia swings more slowly—mirroring real aquarium stability!)*

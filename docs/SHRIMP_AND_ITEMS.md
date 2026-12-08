# Shrimp Roster, Decor & Jar Upgrades — Shrimply Awesome

This document defines the domain catalog for shrimp species/morphs, decor/plants, and upgradable jar vessels. Every entry specifies an `assetKey` and placeholder color so the placeholder-first pixel-art renderer works immediately and swaps cleanly when custom pixel art is added.

---

## 1. Shrimp Roster (Real + Whimsical)

### A. Real-World Shrimp Morphs

Grounded in beloved real freshwater & brackish dwarf shrimp. Players start with **Red Cherry** shrimp and can purchase or breed the rest.

| ID (`speciesId`) | Display Name | Tier | Placeholder Color | Cozy Flavor / Trait | How to Obtain |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `red_cherry` | Red Cherry | Starter | `#E63946` | Classic hardy red *Neocaridina*; always eager to graze. | Starter colony (3x) + Shop |
| `yellow_neon` | Yellow Neon | Common | `#F4D35E` | Sunny golden back stripe; brightens any moss patch. | Shop |
| `blue_dream` | Blue Dream | Uncommon | `#3A86FF` | Deep sapphire velvet shimmer when thriving. | Shop |
| `orange_sunkist` | Orange Sunkist | Common | `#FB8500` | Cheerful tangerine grazer. | Shop |
| `crystal_red` | Crystal Red | Rare | `#FF4D6D` (w/ white stripe) | Iconic red-and-white banded *Caridina*; loves crisp water (`waterClarity >= 85`). | Shop (unlocks at Jar Tier 2) |
| `amano` | Amano Shrimp | Uncommon | `#A8DADC` | Slightly larger translucent algae-muncher; gently slows algae growth by 10%. | Shop |
| `opae_ula` | Opae Ula | Rare | `#FF6B6B` | Tiny ruby Hawaiian volcano shrimp; extra resilient to sulking. | Shop (unlocks at Jar Tier 2) |

### B. Whimsical Fantasy Variants

Rare, playful morphs unlocked by combining **thriving care** with **special decor or tank conditions** (either via breeding mutations or special shop unlocks once conditions are met).

| ID (`speciesId`) | Display Name | Placeholder Color | Unlock Condition | Cozy Flavor |
| :--- | :--- | :--- | :--- | :--- |
| `matcha` | Matcha Shrimp | `#70A9A1` | `comfortScore >= 85` + at least 3 Moss/Plant items placed while Thriving. | Soft whisked-tea green; loves perching on Marimo moss balls. |
| `sakura_blossom` | Sakura Shrimp | `#FFB3C6` | Red Cherry + Crystal Red in tank + *Mini Torii* or *Blossom Branch* decor while Thriving. | Translucent petal-pink with tiny drifting petal particles. |
| `starlight` | Starlight Shrimp | `#9B5DE5` | Blue Dream in tank + *Glowing Crystal* or *Moon Pebble* decor + `waterClarity >= 90`. | Deep twilight indigo with tiny twinkling pixel specks. |
| `boba_pearl` | Boba Shrimp | `#6F4E37` | All shrimp well-fed (`foodLevel >= 40`) + *Ceramic Teacup Hide* decor. | Warm brown-sugar gradients; famously plump and cozy. |
| `moss_back` | Moss-Back Shrimp | `#4F772D` | Restore a tank from thick algae (`algaeLevel >= 80`) back to Thriving. | Wears a tiny fuzzy moss cape; a badge of cozy tank restoration! |

> **Extensibility Rule:** All shrimp definitions live in `shared/catalog/shrimp.ts` as typed data objects. Adding a new morph should require **zero** changes to rendering or simulation code—just a new catalog entry and matching asset manifest entry.

---

## 2. Plants, Hardscape & Cozy Decor

Decor items serve two roles: **visual aquascaping** and **gameplay buffs** (boosting `comfortScore`, providing sulking hideouts, slowing algae, or triggering whimsical shrimp unlocks).

### Categories

1. **Plants & Moss** (boosts `comfortScore` + slightly reduces algae growth rate)
   - `marimo_moss_ball` — Marimo Moss Ball (`#2D6A4F`, 12x12 px)
   - `java_moss_clump` — Java Moss Clump (`#40916C`, 16x12 px)
   - `anubias_nana` — Anubias Nana (`#1B4332`, 14x16 px)
   - `duckweed_float` — Floating Duckweed (`#74C69D`, 20x6 px, surface layer)
2. **Hardscape & Hides** (high `comfortScore` + shrimp hiding spots)
   - `river_pebbles` — Smooth River Pebbles (`#8D99AE`, 16x10 px)
   - `spider_driftwood` — Spider Driftwood (`#7F5539`, 24x20 px)
   - `shrimp_tube` — Clay Shrimp Tubes (`#B08968`, 14x10 px)
   - `lava_rock` — Porous Lava Rock (`#4A4E69`, 16x14 px)
3. **Whimsical Trinkets** (unlocks rare whimsical shrimp + cozy personality)
   - `teacup_hide` — Sunken Ceramic Teacup (`#E0AFA0`, 16x14 px) — *Boba Shrimp trigger*
   - `moon_pebble` — Glowing Moon Pebble (`#C77DFF`, 10x10 px) — *Starlight Shrimp trigger*
   - `mini_torii` — Tiny Mossy Torii (`#D62828`, 18x20 px) — *Sakura Shrimp trigger*
   - `tiny_lantern` — Warm Glass Lantern (`#F9C74F`, 12x16 px) — *Cozy warm glow*

### Placement Layers
To keep 2D pixel-art depth clean without complex 3D math, decor snaps to 3 simple Z-layers inside the jar:
- `background` (tall plants, driftwood, torii)
- `midground` (moss balls, rocks, hides — shrimp swim behind/in front of these)
- `surface` (floating duckweed, surface ripples)

---

## 3. Upgradable Terrarium Jars (MVP: 1 Active Jar per User)

Players start with a cozy desktop mason jar and can upgrade their vessel using Pearls. Upgrading preserves all existing shrimp and placed decor while expanding capacity and visual space.

| Tier | ID | Display Name | Max Shrimp | Max Decor Slots | Unlock Cost |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `mason_jar` | Mason Starter Jar | 6 | 5 | Free (Starter) |
| 2 | `apothecary_jar` | Apothecary Bell Jar | 12 | 9 | 150 Pearls |
| 3 | `nano_cube` | Rimless Nano Cube | 20 | 14 | 400 Pearls |
| 4 | `botanical_dome` | Grand Botanical Dome | 30 | 20 | 900 Pearls |

*(Costs and capacities are initial targets; tune in `shared/catalog/jars.ts` during playtesting.)*

---

## 4. Shrimp Journal

Every user has a persistent **Shrimp Journal** tracking:
- Discovered `speciesId` entries (silhouette until discovered).
- First discovered timestamp.
- Cute 1-sentence lore blurb + hint for undiscovered whimsical variants (e.g., *"Rumored to appear when a cozy teacup rests in well-fed water."*).

---

## 5. Shrimp Hats (Cosmetic Wardrobe)

Players can purchase whimsical miniature hats in the Shop using Pearls and equip or swap them onto any shrimp via **Inspect / Collect** mode. Hats are cosmetic (no stat modifiers) and are stored as quantities in the player's wardrobe (`user_inventory`) when unassigned—taking a hat off or swapping hats returns the previous hat cleanly to the wardrobe.

| ID (`hatId`) | Display Name | Style | Size (px) | Cost | Placeholder Colors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `hat_leaf_sprout` | Tiny Leaf Cap | `leaf_cap` | `6 × 4` | 10 Pearls | `#52B788` / `#2D6A4F` |
| `hat_cozy_beanie` | Cozy Knit Beanie | `beanie` | `6 × 4` | 12 Pearls | `#E07A5F` / `#F6F1E7` |
| `hat_straw_sunhat` | Mini Sun Hat | `sun_hat` | `8 × 4` | 15 Pearls | `#E9C46A` / `#52796F` |
| `hat_berry_beret` | Artist Beret | `beret` | `7 × 4` | 18 Pearls | `#9D0208` / `#370617` |
| `hat_top_hat` | Dapper Top Hat | `top_hat` | `7 × 5` | 25 Pearls | `#2F3E46` / `#F2CC8F` |
| `hat_wizard_cap` | Starry Wizard Hat | `wizard` | `8 × 6` | 35 Pearls | `#3A0CA3` / `#F2CC8F` |
| `hat_mini_crown` | Tiny Pearl Crown | `crown` | `6 × 4` | 50 Pearls | `#F4A261` / `#F8F9FA` |

# Simulation & Caretaking Mechanics — Shrimply Awesome

This document defines the exact simulation rules, 24/7 real-time catch-up behavior, shrimp mood states, breeding, and economy. All rules live in a pure TypeScript simulation module (`shared/sim`) shared by both client and server.

---

## 1. The Four Caretaking Pillars

Three pillars are tracked as **tank-level environment stats** (`waterClarity`, `algaeLevel`, `comfortScore`), while **Food & Satiation** (`shrimp.foodLevel`) is tracked **per individual shrimp**, all normalized and clamped to `[0, 100]`:

| Pillar | Stat Key | Sweet Spot | How It Decays / Shifts Over Time | Player Action |
| :--- | :--- | :--- | :--- | :--- |
| **Water Clarity** | `waterClarity` | `70 – 100` | Slowly decreases over real time (faster if overcrowded, plus extra clarity drops when uneaten pellets spoil). Low clarity tints the water murky green-amber. | **Water Pitcher**: Performs a gentle water refresh/top-off (`+25` to `+35`, short cooldown to encourage steady care). |
| **Food & Satiation** | `shrimp.foodLevel` (per shrimp) | `40 – 100` | Each shrimp's hunger decays over real time (`-2.5 / hour` for adults, `-3.5 / hour` for shrimplets). Full shrimp (`>= 85`) ignore pellets; hungry shrimp (`< 85`) nibble pellets bite-by-bite until hitting `100`, leaving remaining bites for others. | **Food Pinch**: Drops **1 sinking pellet** (`3` bites × `+10` food = `+30` total). Dropping when all shrimp are full is allowed with a gentle warning that extra pellets may spoil. |
| **Algae Balance** | `algaeLevel` | `10 – 35` | Grows steadily over real time (slowed slightly by grazing shrimp & live plants; boosted when uneaten pellets spoil). Above `50`, algae patches visibly coat the glass; at `100`, the glass is heavily clouded. | **Algae Scraper**: Click/drag across glass algae patches to scrape them away, lowering `algaeLevel` toward the sweet spot. |
| **Comfort & Plants** | `comfortScore` | `60 – 100` | Computed from placed decor/plants, hiding spots, and jar capacity vs. shrimp count. Does not decay over time, but drops if the colony outgrows the jar. | **Decorate / Upgrade Jar**: Place moss, driftwood, stones, and cozy trinkets; upgrade jar tier when colony grows. |

> **Design Note:** Notice that **Algae Balance** has a sweet spot (`10 – 35`), not `0`. A tiny bit of natural biofilm/algae is great for shrimp grazing; letting it overgrow (`> 50`) clouds the glass and makes shrimp sulk.

### Per-Shrimp Feeding & Pellet Spoilage

- **Uniform Starting Food:** Starter, newly bought, and newly hatched shrimp all start at `foodLevel = 65`.
- **Persisted Pellets:** Dropping food (`FEED`) creates a first-class `TankPellet` in `TankState` (and `tank_pellets` in PostgreSQL) with `bitesRemaining = 3` (`+10` food per bite), up to an active cap of `24` pellets (`SIM_CONFIG.MAX_PELLETS`) in the jar at once so the floor stays tidy.
- **Fullness & Sharing:** Shrimp ignore pellets at `foodLevel >= 85`. Hungry shrimp (`< 85`) swim to pellets, nibble bite-by-bite (`EAT_PELLET`), and stop mid-pellet upon reaching `100`, leaving any remaining bites for other hungry shrimp. Only the shrimp actively nibbling a pellet (`lastEatenByShrimpId`) may continue past `85` up to `100`, and fresh pellets require a brief sink/graze window (`PELLET_MIN_EAT_AGE_SECONDS`) before bites are accepted.
- **2-Hour Spoilage Window:** Uneaten pellets stay edible for ~2 hours (`PELLET_SPOIL_SECONDS`). Any pellet still remaining at 2 hours spoils and dissolves into the water, lowering `waterClarity` and raising `algaeLevel` proportional to its remaining bites (replacing the old jar-level overfeeding penalty).

---

## 2. Strict 24/7 Real-Time Clock (Tamagotchi Model)

The terrarium runs continuously in real time using UTC timestamps:

- Every tank stores `lastSimulatedAt` (ISO-8601 UTC timestamp).
- When the player loads the app (or syncs with the server), `elapsedSeconds = Math.max(0, (now - lastSimulatedAt) / 1000)`.
- **No artificial 24-hour cap on decay:** If a player leaves for 5 days, 5 full days of real-time evolution are simulated deterministically.
  - Algae will have grown thick (`algaeLevel -> 100`).
  - Water will be murky (`waterClarity -> ~10-20`).
  - Food will be depleted (`shrimp.foodLevel -> 0` for each shrimp).
  - Shrimp will be **Sulking**—hiding in moss, dull in color, breeding paused.
- **100% Recoverable, Zero Death:** Shrimp **never** die, disappear, or lose levels/unlocks. A few satisfying minutes of scraping the glass, refreshing the water, and dropping food pellets brings the colony right back to vibrant health.
- **Deterministic Step Integration:** To avoid floating-point drift between 1-second live ticks and multi-day offline catch-up, offline catch-up integrates in fixed discrete steps (e.g., 1-minute or 5-minute buckets, capped at a reasonable max iteration count with analytical fast-forward for very long absences like >30 days).
- **Live vs. Offline Pellet Handling:**
  - During **live 1Hz ticks** and live action syncs (`POST /api/tanks/:tankId/actions`, `POST /api/shop/buy`), `simulateElapsedTime(..., { autoEatPellets: false })` decays each shrimp's `foodLevel` and expires/spoils any pellets that reach 2 hours old, while leaving fresh pellets for the client's visual shrimp AI to swim to and eat via `EAT_PELLET`.
  - During **offline catch-up (`GET /api/tanks/active`) / time-skip**, `simulateElapsedTime(..., { autoEatPellets: true })` deterministically feeds hungry shrimp (`< 85`, hungriest first, stopping at `100`) from available edible pellets step-by-step before any leftover pellets spoil at 2 hours.

### Baseline Decay Rates (Tunable Constants in `shared/sim/constants.ts`)

| Metric | Suggested Starting Rate | Approximate Time to Neglect |
| :--- | :--- | :--- |
| `shrimp.foodLevel` (adult) | `-2.5 / hour` | ~1.5 days from full to hungry |
| `shrimp.foodLevel` (shrimplet) | `-3.5 / hour` | ~1.1 days from full to hungry (growing shrimplets need a bit more attention) |
| `waterClarity` | `-1.2 / hour` (plus penalties when uneaten pellets spoil or tank is overcrowded) | ~2.5–3 days from crystal clear to murky |
| `algaeLevel` | `+1.8 / hour` (reduced by Amano/grazing bonus & plants; boosted when uneaten pellets spoil) | ~2 days to noticeable glass algae; ~3 days to thick |
| Uneaten pellet spoilage | `2 hours` edible window | Dissolves after 2h, lowering `waterClarity` & raising `algaeLevel` proportional to remaining bites |

*(All rates should be centralized in `SIM_CONFIG` so playtesting tweaks require editing one file.)*

---

## 3. Tank Wellness & Shrimp Mood States

Each shrimp computes its own **individual wellness** score (`0 – 100`) from the jar environment and its own hunger:

- Weighted combination of jar `waterClarity` (30%), that shrimp's `foodSatisfaction(shrimp.foodLevel)` (25%; `100` when `>= 40` and ramping linearly down to `0` below `40`, with no upper penalty for being `100%` full), jar `algaeHealth` (25%, peaks in sweet spot `10–35` and falls off above `50`), and jar `comfortScore` (20%).
- Each shrimp transitions smoothly between three visible mood states based on its **individual wellness** (plus its species `sulkingResilience`), which drives its own molt chance/multiplier and its own breeding & egg-incubation eligibility.
- **`tankWellness`** is the average wellness across all shrimp in the jar, driving `tankMood` (top-bar status and the cozy restoration bonus).

| Mood | Wellness Range | Visual & Behavioral Signals | Economy & Breeding Impact |
| :--- | :--- | :--- | :--- |
| **Thriving** | `75 – 100` | Full vibrant colors, occasional shimmer particles, active swimming/grazing, eagerly swims to food pellets when hungry. | **1.5x** molt/pearl rate; eligible to become **berried** (breed); unlocks rare whimsical morph triggers. |
| **Content** | `40 – 74` | Normal colors, calm cruising and grazing. | **1.0x** molt/pearl rate; low breeding chance. |
| **Sulking** | `0 – 39` | Desaturated/dull tint, retreats into moss/decor hiding spots, slow movement, occasional tiny `"..."` or sleepy bubble emote. | **0x** breeding; molt/pearl drops pause until cared for. **Never dies.** |

---

## 4. Economy: Molts & Pearls

To reward attentive care without feeling grindy:

- **Currency Name:** **Pearls** (working name; could also display as *Shimmer Pearls* or *Molt Pearls*—keep currency label configurable in UI copy).
- **How Pearls Are Earned:**
  1. **Natural Molts (Passive + Active Collect):** Content and Thriving shrimp periodically molt, leaving a collectible shimmering molt/pearl on the substrate (up to a visual cap in the tank, e.g., 10 uncollected items so the floor stays tidy). Clicking/sweeping them collects Pearls.
  2. **Care Milestones / Daily Restoration Bonus:** Restoring a tank from Sulking back to Thriving, or scraping a big patch of algae, awards a small cozy bonus of Pearls so players are never soft-locked out of buying food/decor.
  3. **Journal Discovery Bonus:** Discovering a new shrimp morph awards a one-time Pearl bonus.
- **How Pearls Are Spent:**
  - Buying new shrimp morphs in the Shop.
  - Buying plants, hardscape, substrates, and whimsical decor.
  - Upgrading the terrarium jar tier (increases shrimp capacity & decor slots).
- **Basic Care Tools Are Always Free:** The Water Pitcher, Algae Scraper, and basic Food Pinch **never** cost Pearls—players can always care for their shrimp regardless of balance. (Optional premium treats like *Blanched Spinach* or *Spirulina Lollipop* can be bought in the shop for temporary Thrive boosts.)

---

## 5. Breeding & Shrimplets

- **Eligibility:** Requires at least 2 adult shrimp in the tank, available jar capacity (`shrimpCount < jar.maxCapacity`), and an unberried adult shrimp whose individual mood is not **Sulking** (higher chance when **Thriving**, lower when **Content**; egg incubation also pauses if that shrimp is **Sulking**).
- **Berried State:** An eligible adult shrimp has a periodic chance to become **berried** (carrying visible tiny eggs under its belly) for a cozy real-time incubation window (e.g., 4–6 hours).
- **Hatching:** When incubation completes, 1–2 tiny **shrimplets** appear in the tank! Shrimplets are smaller (rendered at shrimplet sprite scale) and grow into adults over ~12–24 real-time hours.
- **Morph Inheritance & Whimsical Mutations:**
  - Normally, shrimplets inherit one of the parents' morphs.
  - If the tank meets a **Whimsical Unlock Condition** (e.g., specific decor + high wellness + matching parent colors; see [SHRIMP_AND_ITEMS.md](SHRIMP_AND_ITEMS.md)), there is a boosted chance for the shrimplet to hatch as a rare **whimsical variant**!

---

## 6. Anti-Abuse & Sync Integrity

Because the backend is PostgreSQL + Express:
- The **server is authoritative** for `lastSimulatedAt`, Pearl balance, inventory, purchases, and offline catch-up.
- Client performs smooth local simulation ticks (`requestAnimationFrame` for visuals, 1Hz for stat interpolation) and sends player actions (`FEED`, `EAT_PELLET`, `REFRESH_WATER`, `SCRAPE_ALGAE`, `COLLECT_PEARL`, `BUY_ITEM`, `PLACE_DECOR`) to the API.
- Server validates actions against current server-simulated state, applies the mutation, persists to Postgres, and returns the canonical tank snapshot.

# Visual, Pixel-Art & UX Design — Shrimply Awesome (Hardcore Breeder Edition)

## 1. Visual Direction: Crisp Pixel-Art Shrimp Room

**Shrimply Awesome** retains its warm, readable **placeholder-first pixel-art** identity while upgrading the workspace from a single cozy jar to a tactile **hobbyist shrimp rack**. Custom pixel-art sprites will drop in seamlessly via `assetManifest.ts`.

### Virtual Pixel Resolution & Scaling
- **Virtual Canvas Resolution:** `320 × 200` virtual pixels per active tank view.
- **Crisp Scaling:**
  - Always set `ctx.imageSmoothingEnabled = false`.
  - Apply CSS `image-rendering: pixelated; image-rendering: crisp-edges;`.
  - Scale display size by clean integer multiples (`2x` = `640 × 400` desktop cap, `3x`/`4x` on larger displays) and snap all entity coordinates with `Math.round(x)`, `Math.round(y)`.
  - On narrow viewports the tank scales to the available frame width (keeping the `8:5` aspect ratio) with pixelated rendering so phones get a useful, edge-to-edge aquarium view.

---

## 2. Placeholder Shape & Visual Cue Conventions

Every hardcore biological state is readable directly on the pixel canvas without cluttering the screen with spreadsheets:

| Entity / State | Virtual Size | Placeholder Visual | Live Gameplay Cues |
| :--- | :--- | :--- | :--- |
| **Adult Shrimp** | `12 × 8` px | Species base color + accent stripe (Caridina) + 1px eye dot (`#FF9F1C` for Orange Eye!). | **Grade opacity:** Low grades look slightly translucent; `SS/SSS` glow with rich solid pigment.<br>**Saddled (Female):** Tiny yellow/gold 2×1px dot behind the head.<br>**Berried:** 3 tiny egg dots under the tail.<br>**Zoomies:** Rapid darting swim animation after a female molts.<br>**Stressed:** Desaturated tint + hides near moss/filter.<br>**WROD Warning:** Distinct **1px bright white vertical ring** behind the carapace!<br>**Acclimating:** Shown inside a corner drip-cup overlay with falling water drops. |
| **Shrimplet / Zoea** | `5 × 4` px | Mini colored pixel square (benthic) or floating pale-pink larva (*Opae Ula* planktonic zoea). | Benthic shrimplets graze moss/biofilm; *Opae Ula* zoea float yolk-fed in the water column. |
| **Dead Shrimp** | `12 × 8` px | Pale pinkish-gray flipped silhouette on substrate until netted/removed. | Gently warns player to remove before it adds `NH3`! |
| **Shed Exuvia** | `10 × 4` px | Pale translucent husk resting on the substrate for 48h. | Signals a healthy molt; slowly recycles calcium (modest WROD risk reduction) before dissolving. |
| **Sponge Filter / HOB / UGF** | `16 × 24` px | Distinct pixel silhouettes mounted in back corners with rising 1px air bubbles. | Unseeded/new sponge looks clean gray; mature biofilm-rich sponge tints warm olive-brown. |
| **Heater / Cooling Fan** | `6 × 22` / `14 × 8` px | Glass tube with tiny red heating LED / top-rim spinning pixel fan blades. | LED glows amber when actively heating. |
| **Substrate Bed** | Full tank floor | Inert gravel (speckled warm sand), Lava/Aragonite (pale volcanic), or Active Aquasoil (dark rounded pellets). | Exhausted active soil subtly shifts from rich dark brown-black to faded dusty gray. |
| **Glass Feeding Dish** | `16 × 5` px | Translucent pale cyan rimmed dish on the substrate. | Pellets dropped over it land neatly inside, keeping substrate clean. |
| **Botanicals** | `12 × 6` px | Amber leaf (Catappa), tiny dark cones (Alder), perforated tube (Cholla). | Gently tints water a warm blackwater tea hue as tannins release. |
| **Shrimp Hats (Optional)** | `6×4` to `8×6` px | Miniature pixel hats seated above the shrimp's head. | Purely cosmetic charm; flips with shrimp facing. |
| **Glass Algae & Clarity** | `8 × 8` px grid + water tint | Dithered green cells scraped away cell-by-cell; murky green/milky bloom tint during bacterial or ammonia spikes. | Immediate visual signal to test water or scrape glass. |

---

## 3. UI Layout & Tactile Hobbyist Tools

The UI feels like a clean, atmospheric **breeder's workbench**—never an overwhelming wall of raw numbers:

### Top Bar & Shrimp Rack Switcher
- **Shrimp Rack Strip:** Horizontal shelf tabs (`Tank #1`, `Tank #2`, ... `+ Add Tank`) showing each tank's name, vessel icon, cycling badge (`Cycling...` / `Cycled`), and a subtle amber/red warning dot if a tank has stale tests or stressed shrimp.
- **Breeder Header:** Cash (`$`) balance, Breeder Reputation badge, RO/DI status indicator, and quick buttons for **Shop**, **Market (Sell)**, **Journal**, **Sound**, and **Account**.

### Side Parameter Clipboard (Stale-Until-Tested)
- Displays the tank's **Water Log** clipboard: `TAN (NH3/NH4+)` (with live computed un-ionized `NH3` toxicity readout!), `NO2`, `NO3`, `pH`, `GH`, `KH`, `TDS`, `Salinity (SG)` (for brackish), `Temp`, and `Soil Buffer %`.
- Readings show their **last tested value + timestamp** (e.g., `pH 6.1 · 4h ago`). Values older than 24h fade to italicized stale text until re-tested; installed **Thermometer** updates `Temp` live.

### Bottom Tactile Tool Dock
1. **Net & Grading Cup (Inspect / Cull / Move):** Click any shrimp to scoop it into a pixel **Grading Cup** modal showing:
   - Species, Sex (`♂`/`♀`), Color Line, Grade Tier (`Fire Red — 82/100` or `SSS PRL`), visible genetics (e.g., `Carries hidden TB gene?` shown for bred Mischlings), Parents/Lineage, Health/Stress/Food bars, and optional **Shrimp Hat** equip.
   - Quick actions: **Move to Another Tank** (triggers **Drip Acclimation** if parameters differ), **Send to Cull Tank**, **Remove Dead**, or **Queue for Sale**.
2. **Water Testing Kit:** Opens a tactile **Color-Matching Vial Tray**—click `Test TAN/NO2/NO3/pH` (consumes 1 Master Kit reagent and computes toxic un-ionized `NH3`), `Test GH/KH` (consumes 1 GH/KH reagent), `Dip TDS Pen` (free freshwater check), or `Read Refractometer` (free brackish `SG` check).
3. **Water Prep & Maintenance:** Perform **Top-Off** (Pure RO vs. Tap), **Water Change** (`10%`, `20%`, `30%+` with source mix selector—including instant **Sulawesi 7.5** and CO₂-prepped **Sulawesi 8.5**—plus live ΔTDS/ΔpH shock warning!), **Dose Ammonia / Quick-Start** (with high-leach soil warning), **Seed Sponge** (with pH-affinity note), or **UGF Hot-Swap** (zero-shock active soil swap).
4. **Feed:** Select owned food (`Basic Pellet`, `Snowflake`, `Mineral Ball`, `Bacter AE`) and click to drop—aim for the **Glass Feeding Dish** to avoid fouling the soil.
5. **Algae Scraper:** Click-and-drag across the tank glass to scrub algae patches cell-by-cell.
6. **Aquascape & Hardware:** Install/swap filters, heaters, coolers, lights, botanicals, plants, hardscape, and whimsical trinkets.

### Mobile-First Layout
- **Compact Header:** On phones the top bar keeps the brand, cash balance, and a **Room** menu button; secondary actions (Sound, Guide, Shop, Market, Journal, Room badges, Sign Out) live in the expandable Room panel.
- **Rack Shelf:** The Shrimp Rack strip scrolls horizontally with touch-friendly tank tabs and keeps the + Add Tank action in reach.
- **Tank-First Stage:** The pixel canvas spans the available phone width, followed by the tank caption, quick feed/scrape actions, and a 2-column colony roster.
- **Fixed Bottom Tool Dock:** On viewports under `960px`, the bottom dock becomes a 5-item thumb bar: **Net**, **Feed**, **Test**, **Water**, and **Tools** (Algae Scraper + Hardware & Scape + food picker). Activating Feed or Algae Scraper shows a slim mode bar above the dock, and toasts sit just above it.
- **Readable Water Log:** Tested parameters render as a 2-column tile grid with compact status chips, keeping the log scannable without a wall of rows.
- **Bottom-Sheet Modals:** Under `640px`, modals slide up as full-width bottom sheets with 44px+ controls, 16px inputs, horizontally scrollable tab strips (Shop), and safe-area padding. Larger screens retain centered desktop dialogs and the two-column workbench layout.

### Beginner Onboarding
- **First-Login Welcome Sheet:** A one-time welcome modal introduces Tank #1, the Breeder's Day Book, and the tool dock; it offers **Take the 60-second tour**, **Open Breeder's Handbook**, or **Start with my tank**. Seen state is stored locally per user.
- **Breeder's Handbook:** A **Guide** entry in the desktop header and mobile Room menu opens a tabbed reference: Start Here, Tools, Water Chemistry, Breeding & Grading, Species & Racks, and Safety & FAQ. The footer can replay the Spotlight tour.
- **First Day Checklist:** A collapsible card under the Day Book tracks four real onboarding actions (run a water test, feed shrimp, inspect a shrimp, follow a Day Book step), persists progress per user, celebrates completion, and can be dismissed forever.
- **Spotlight Tour:** A skippable five-step overlay highlights the Shrimp Rack, Day Book, tank canvas, Water Log, and the visible tool dock (desktop or mobile), with Back/Next/Finish, Escape skip, scroll/resize tracking, and a centered fallback if a target is hidden.
- **Local-Only Persistence:** Onboarding state lives in `localStorage` under a versioned per-user key; no server schema or simulation changes are required.

---

## 4. Color Palette & Typography

- **UI Chrome Palette:** Warm parchment (`#F6F1E7`), muted sage (`#84A98C`), deep slate ink (`#2F3E46`), terracotta warning (`#E07A5F`), danger crimson (`#C1121F` reserved strictly for lethal ammonia/WROD alerts), and cash/grade gold (`#E9C46A`).
- **Typography:** Crisp pixel heading font (*Silkscreen* / *Press Start 2P*) paired with a clean sans-serif body font for water logs, genetics badges, and marketplace tables.

---

## 5. Author Asset Drop-In Guide

1. Export sprites as transparent `.png` files at **1× native virtual pixel size** (e.g., `12×8` px for an adult shrimp, `48×8` px for a 4-frame swim strip).
2. Place files under `client/public/assets/` (`shrimp/`, `hardware/`, `substrates/`, `botanicals/`, `decor/`, `hats/`, `ui/`).
3. Set `src` and `frames` in `client/src/assets/assetManifest.ts` and reload.

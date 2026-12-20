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

| Entity / State | Virtual Size | Placeholder Sprite | Live Gameplay Cues |
| :--- | :--- | :--- | :--- |
| **Adult Shrimp** | `12 × 8` px | Pixel **shrimp** silhouette facing right — antennae, rostrum, eye, carapace, segmented abdomen, swimmerets/legs, and flared tail fan — recolored per morph with banded (CRS/CBS), striped (tiger/pinto zebra), spotted (mischling/galaxy/harlequin), solid, or metallic pattern variants. Eye role turns Orange Eye (`#FF9F1C`) for OE morphs. | **Grade opacity:** Low grades look slightly translucent; `SS/SSS` glow with rich solid pigment.<br>**Saddled (Female):** Tiny yellow/gold 2×1px saddle dot behind the head.<br>**Berried:** 3 tiny shaded egg dots under the tail.<br>**Zoomies:** Rapid darting swim animation after a female molts.<br>**Stressed:** Desaturated tint + hides near moss/filter.<br>**WROD Warning:** Distinct **1px bright white vertical ring** behind the carapace!<br>**Acclimating:** Shown inside a corner drip-cup overlay with falling water drops. |
| **Shrimplet / Zoea** | `5 × 4` px | Benthic shrimplets use a tiny curled 5×4 shrimplet mask tinted with the species color; *Opae Ula* planktonic zoea use a pale-pink larva mask with eye and spines. | Benthic shrimplets graze moss/biofilm; *Opae Ula* zoea float yolk-fed in the water column. |
| **Dead Shrimp** | `12 × 8` px | Pale pinkish-gray belly-up adult shrimp silhouette (flipped at draw) on substrate until netted/removed. | Gently warns player to remove before it adds `NH3`! |
| **Shed Exuvia** | `10 × 4` px | Pale hollow shrimp shell with antennae and segment gaps, resting on the substrate for 48h. | Signals a healthy molt; slowly recycles calcium (modest WROD risk reduction) before dissolving. |
| **Sponge Filter / HOB / UGF** | `16 × 24` px (+ `20 × 24` dual sponge, `18 × 24` HOB, `22 × 26` UGF) | Porous sponge cylinder with uplift tube; twin sponges with bridge manifold; hang-on-back box with spillway and intake pipe + strainer; clear slotted UGF box with corner uplift pipe. | Unseeded/new sponge looks clean slate; mature biofilm-rich sponge tints warm olive-brown. |
| **Heater / Cooling Fan / Chiller** | `6 × 22` / `14 × 8` / `18 × 16` px | Glass heater tube with red coil and suction cups; clip-on fan housing with light blades; chiller box with top pipes, display window, and vent slats. | Heater pilot LED glows amber when actively heating; fan blades pulse while running. |
| **Substrate Bed** | `32 × 12` px tile | Tiled pixel textures: speckled warm gravel, fine pale volcanic sand, or dark aquasoil pellets with sparse flecks. | Exhausted active soil subtly shifts from rich dark brown-black to faded dusty gray. |
| **Glass Feeding Dish** | `16 × 5` px | Translucent pale cyan rimmed glass dish on the substrate. | Pellets dropped over it land neatly inside, keeping substrate clean. |
| **Botanicals** | `12 × 6` px | Amber Catappa leaf with center rib, cluster of 3 dark Alder cones, perforated hollow Cholla tube. | Gently tints water a warm blackwater tea hue as tannins release. |
| **Shrimp Hats (Optional)** | `6×4` to `8×6` px | Miniature pixel hats seated above the shrimp's head (leaf sprout, cozy beanie, straw sunhat, berry beret, top hat, wizard cap, mini crown). | Purely cosmetic charm; flips with shrimp facing. |
| **Glass Algae & Clarity** | `8 × 8` px grid + water tint | Dithered green cells scraped away cell-by-cell; murky green/milky bloom tint during bacterial or ammonia spikes. | Immediate visual signal to test water or scrape glass. |

**Placeholder Sprite masks:** Every non-vessel `assetKey` in `client/src/assets/assetPlaceholders.ts` defines a `mask` of pixel rows using palette roles: `.` transparent, `b` base, `a` accent, `s`/`l` derived shade/light of base, `d`/`c` derived shade/light of accent, `e` eye, `k` ink detail, `w` white, and `h` translucent glass highlight. `placeholderRenderer.ts` draws masks at crisp 1× virtual pixels; unit tests enforce that every mask matches its manifest `width × height`. Author PNG overrides replace the mask wholesale. Vessels are the one exception: they are full-scene glass frames (rectangular tanks or a lidded rounded ecosphere jar) drawn from their vessel bounds. Shop cards, the Breeder Journal, and colony roster chips render the same Placeholder Sprite masks as thumbnails; preview the whole set at `/?sprites=1`.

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

### Return Briefing
- **Surface & Naming:** The inline **Return Briefing** card sits directly above the Breeder's Day Book with the heading “While you were away”; it never blocks warnings or the tool bench. It is auto-expanded once on a qualifying return and removed by **Got it**.
- **Absence Clock & Trigger:** A versioned per-user local visit stamp tracks the player's last presence (load, interaction, visibility hide/show). An **Absence** under 30 minutes stays quiet; at 30+ minutes a briefing appears when catch-up events or active warnings are notable; at 8+ hours it always appears (quiet returns show a calm summary). First-ever sessions never show one, and quick reloads do not re-trigger.
- **Frozen Content:** A briefing is a snapshot of events that occurred during the Absence plus current visible tank state (low water, stale tests, visible algae/clarity, exhausted soil, dead/stressed/WROD/uncycled/grace warnings) — never raw untested chemistry. Headline shows absence duration and hatch/loss/warning counts; per-tank sections group **Colony**, **Tank**, and **Safety** items with repeated events aggregated (e.g., “2 juveniles matured into adults”). Each non-active tank header offers **Open Tank**.
- **Rack-Wide CTA:** The primary button labels the target tank and top next-step title, derived by ranking the same pure Day Book logic across every tank snapshot (active tank wins ties), then switches tanks if needed before running the step. **View Tank Activity** scrolls to and focuses the Tank Activity feed.
- **Attribution:** Server catch-up events carry optional `tankId` and `occurredAt`; the Activity feed and Return Briefing use those timestamps and names, so delays or multi-tank catch-up read accurately.

### Living Tank — Behavior Tells & Tactile Feedback
- **Cosmetic Shrimp Behavior Tells (client-only, no simulation state):** Calm adults pause to graze near substrate/decor with small bobs; resting shrimp show subtle antenna flicks; berried females favor lower cover and fan their egg clutch faster; benthic shrimplets cluster near decor/biofilm; shocked shrimp startle-dart a clamped distance away from taps/tool actions (passive hover does not startle, and net hit-testing happens before the dart); stressed shrimp retreat to hiding cover. Reduced motion keeps static poses.
- **Procedural Sound Cues:** Extending the optional Sound toggle (off by default), synthesized Web Audio one-shots cover feed plop, net swish, throttled scraper tick, test vial clink, water pour, and sale cash chime, plus gentle positive stings for hatch / whimsical mutation / tank cycled and a calm danger sting for danger events. All cues are silent when Sound is off or the tab is hidden; no audio files or background loops.
- **Canvas Action Feedback & Water Prep:** Taps and drops show pixel ripple/feed rings, netting flashes on the selected shrimp, scrubbing leaves brief green crumbs, and successful water change/top-off closes the Water Prep modal so a brief (~1.5s) canvas pour stream and splash are visible before the settled water level and toast. Reduced motion skips animated effects while preserving state updates.

---

## 4. Color Palette & Typography

- **UI Chrome Palette:** Warm parchment (`#F6F1E7`), muted sage (`#84A98C`), deep slate ink (`#2F3E46`), terracotta warning (`#E07A5F`), danger crimson (`#C1121F` reserved strictly for lethal ammonia/WROD alerts), and cash/grade gold (`#E9C46A`).
- **Typography:** Crisp pixel heading font (*Silkscreen* / *Press Start 2P*) paired with a clean sans-serif body font for water logs, genetics badges, and marketplace tables.

---

## 5. Author Asset Drop-In Guide

1. Export sprites as transparent `.png` files at **1× native virtual pixel size** (e.g., `12×8` px for an adult shrimp, `48×8` px for a 4-frame swim strip).
2. Place files under `client/public/assets/` (`shrimp/`, `hardware/`, `substrates/`, `botanicals/`, `decor/`, `hats/`, `ui/`).
3. Set `src` and `frames` in `client/src/assets/assetManifest.ts` and reload.

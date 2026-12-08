# Visual, Pixel-Art & UX Design — Shrimply Awesome

## 1. Visual Direction: Placeholder-First Pixel Art

**Shrimply Awesome** is a cozy pixel-art game. During initial development, all sprites are rendered as **clean, expressive geometric placeholder shapes** (e.g., red squares for Red Cherry shrimp, green blocks for moss balls) so gameplay, caretaking feel, and architecture come first. Custom pixel-art sprites will be dropped in later by the creator.

### Virtual Pixel Resolution & Scaling
- **Virtual Canvas Resolution:** `320 × 200` (16:10 cozy desktop diorama) or `320 × 240` (4:3 classic Tamagotchi/retro feel). Let's standardize on **`320 × 200`** virtual pixels for the scene canvas (jar centered on a cozy desk shelf with room for tools/HUD around it).
- **Crisp Integer Scaling:**
  - Always set `ctx.imageSmoothingEnabled = false` on the Canvas 2D context.
  - Apply CSS `image-rendering: pixelated; image-rendering: crisp-edges;` on the `<canvas>` element.
  - Scale the canvas display size by integer multiples (`2x`, `3x`, `4x`) whenever viewport space allows so every virtual pixel is razor-sharp.
  - Snap all entity draw positions to integer virtual pixels (`Math.round(x)`, `Math.round(y)`).

---

## 2. Placeholder Shape Conventions

Placeholders should be immediately readable and charming on their own, while matching the exact bounding boxes of future pixel sprites:

| Entity Type | Virtual Bounding Box | Placeholder Visual | Mood / State Cue |
| :--- | :--- | :--- | :--- |
| **Adult Shrimp** | `10 × 6` px (or `12 × 8` px) | Solid colored rectangle/square using the species' `placeholder.color` + 1px dark eye dot on the facing side. | **Thriving:** Full color + occasional 1px white sparkle.<br>**Sulking:** 50% desaturated tint + hides near decor + tiny `...` pixel bubble.<br>**Hungry (`< 40%`):** Subtle hungry pixel cue on canvas.<br>**Food Tool Active:** Tiny pixel fullness bar above every shrimp.<br>**Hover (Inspect):** Pixel name tag appends food `%`.<br>**Berried:** 2–3 tiny yellow/gold 1px dots underneath. |
| **Shrimplet** | `5 × 4` px | Mini colored square in species color. | Moves with cute quick hops. |
| **Shrimp Hats** | `6×4` to `8×6` px | Miniature pixel silhouettes (leaf cap, beanie, sun hat, beret, top hat, wizard hat, crown) seated above the shrimp's head. | Desaturates slightly when the wearing shrimp is sulking; flips with shrimp facing. |
| **Food Pellet** | `3 × 3` px | Warm brown pixel dot (`#8D5B4C`) dropped 1 per click (`3` bites × `+10` food); sinks gently to the substrate and shrinks as hungry shrimp graze it, puffing tiny pixel nibble crumbs on each bite. | Hungry shrimp (`< 85%`) steer toward pellets and stop mid-pellet upon hitting `100%`; full shrimp ignore pellets. Aging pellets subtly tint murky as they approach their 2-hour spoilage window. |
| **Molt / Pearl** | `5 × 5` px | Pale iridescent square/diamond (`#F8F9FA` with `#A8DADC` glint) resting on substrate. | Subtle 2-frame pulse so players spot and click it. |
| **Plants & Decor** | `10×10` to `24×20` px | Distinct colored silhouettes (circle for Marimo moss ball, layered rects for driftwood/torii) using catalog colors. | Subtle 1px sway for plants. |
| **Glass Algae** | Grid of `8 × 8` px cells over jar glass | Semi-transparent pixel-dithered green squares (`rgba(76, 149, 108, alpha)`) that grow outward as `algaeLevel` rises. | Disappear cell-by-cell under the Algae Scraper cursor! |
| **Water Clarity** | Full jar interior overlay | Subtle tint shifting from crystal pale cyan (`clarity 100`) to murky olive-amber (`clarity < 40`). | Smoothly clears with bubbles when Water Pitcher is used. |

---

## 3. Cozy UI & Tactile Interaction

The UI should feel like a warm, uncluttered desk nook—never a spreadsheet or dashboard:

### Layout
- **Centerpiece:** The pixel-art terrarium canvas takes 70–80% of the viewport.
- **Top Bar (Minimal):** Tank name, Jar Tier badge, Mood badge, Pearl counter, quick buttons for **Shop**, **Shrimp Journal**, **Sound** toggle, account/cloud sync controls, and a **`+12h Preview`** button (shown in local preview mode only) to preview real-time catch-up locally.
- **Bottom Tool Dock (Tactile Caretaking):**
  1. **Inspect / Hand (Default):** Click shrimp to see nickname, species, mood, **individual food bar & fullness status**, and equip or swap **Shrimp Hats** from your wardrobe (hovering appends food `%` to the pixel name tag); click Pearls/Molts to collect; gently tap glass to make thriving shrimp hop.
  2. **Algae Scraper:** Cursor becomes a tiny pixel squeegee; click-and-drag across the jar glass to scrub algae cells off in real time.
  3. **Water Pitcher:** Click the jar to pour a refreshing stream of pixel water bubbles, boosting `waterClarity`.
  4. **Food Pinch:** Click inside the jar to drop **1 sinking pellet** (`+30` food over 3 bites, up to `24` active pellets in the jar at once). While holding the Food tool, tiny pixel fullness bars appear above every shrimp so you can see who is hungry. Dropping food when all shrimp are already full (`>= 85%`) is allowed with a gentle warning that uneaten pellets may spoil.
  5. **Decorate Mode:** Drag-and-drop owned plants/decor inside the jar, flip horizontally, or stow back into inventory.
- **Subtle Tank Health Indicators:** Three small, cozy pixel-bar meters for jar environment (**Clarity**, **Algae Sweet-Spot**, **Comfort**) tucked neatly beside or below the jar—using warm greens/golds/muted ambers rather than harsh red danger alerts. Food/hunger is tracked and displayed per individual shrimp rather than as a jar meter.

---

## 4. Color Palette & Typography

- **UI Chrome Palette:** Warm cream/parchment (`#F6F1E7`), soft sage (`#84A98C`), deep forest ink (`#2F3E46`), terracotta accent (`#E07A5F`), and pearl gold (`#F2CC8F`).
- **Typography:** Pair a crisp pixel/retro heading font (e.g., *Silkscreen*, *Press Start 2P*, or *VT323*) with a highly legible rounded body font for shop descriptions and journal lore so long text stays easy to read.

---

## 5. Author Asset Drop-In Guide (For Future Art)

When you are ready to replace placeholder shapes with your own pixel art:
1. Export sprites as transparent `.png` files at **1× native virtual pixel size** (e.g., `12×8` px for an adult shrimp, or `48×8` px for a 4-frame horizontal walk/swim strip).
2. Place files in `client/public/assets/` matching the logical folder structure (`shrimp/`, `decor/`, `jars/`, `ui/`).
3. Point the item's `src` and `frames` count in `client/src/assets/assetManifest.ts`.
4. Reload—the renderer automatically switches from placeholder shape to your pixel art with nearest-neighbor scaling.

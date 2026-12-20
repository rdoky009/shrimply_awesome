# Creator Pixel-Art Drop-In Guide

Place your custom pixel-art `.png` files in this directory (`client/public/assets/`) to replace any Placeholder Sprite with zero simulation or game logic changes.

Every `assetKey` ships with a built-in **Placeholder Sprite** — a small recolorable pixel mask (`b` base, `a` accent, plus derived shade/light/eye/ink roles) defined in `client/src/assets/assetPlaceholders.ts`. Preview the whole placeholder sheet at `/?sprites=1`.

## Folder Structure

```text
client/public/assets/
├── shrimp/        # Adult shrimp sprites (12x8 px per frame, horizontal strip)
├── hardware/      # Filters, heaters, coolers, lights, thermometer, feeding dish
├── substrates/    # Tiling substrate textures (32x12 px)
├── botanicals/    # Catappa leaf, alder cones, cholla wood (12x6 px)
├── decor/         # Plants, hardscape, and whimsical decor (10x10 to 24x20 px)
├── hats/          # Cosmetic shrimp hats (6x4 to 8x6 px)
└── food/          # Food pellets/snowflakes etc. (4x4 px)
```

## Exporting Sprites

1. Export as transparent **`.png`** at **1× native virtual pixel size** (do not upscale).
2. For animated sprites (e.g. a 4-frame shrimp swim/graze strip), lay frames out **horizontally left-to-right** in a single PNG (for example, `48×8` px for 4 frames of a `12×8` px shrimp).
3. Shrimp sprites should face **right** by default; the renderer automatically mirrors them horizontally when swimming left.

## Activating an Asset

Open `client/src/assets/assetManifest.ts` and add `src` (and optional `frames` / `width` / `height`) to the matching entry in `ASSET_OVERRIDES`:

```ts
shrimp_neo_red_cherry: {
  src: '/assets/shrimp/neo_red_cherry.png',
  frames: 4,
},
```

Reload the browser—the renderer automatically switches from the Placeholder Sprite mask to your pixel art with crisp nearest-neighbor scaling.

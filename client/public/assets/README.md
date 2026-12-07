# Creator Pixel-Art Drop-In Guide

Place your custom pixel-art `.png` files in this directory (`client/public/assets/`) to replace any placeholder shape with zero simulation or game logic changes.

## Folder Structure

```text
client/public/assets/
├── shrimp/   # Adult shrimp sprites (10x6 or 12x8 px per frame, horizontal strip)
├── decor/    # Plants, hardscape, and whimsical decor (10x10 to 24x20 px)
├── jars/     # Terrarium jar overlays (180x132 px)
└── ui/       # Shared items (food pellet 3x3 px, molt pearl 5x5 px)
```

## Exporting Sprites

1. Export as transparent **`.png`** at **1× native virtual pixel size** (do not upscale).
2. For animated sprites (e.g. a 4-frame shrimp swim/graze strip), lay frames out **horizontally left-to-right** in a single PNG (for example, `40×6` px for 4 frames of a `10×6` px shrimp).
3. Shrimp sprites should face **right** by default; the renderer automatically mirrors them horizontally when swimming left.

## Activating an Asset

Open `client/src/assets/assetManifest.ts` and add `src` (and optional `frames` / `frameDurationMs`) to the matching entry in `ASSET_OVERRIDES`:

```ts
shrimp_red_cherry: {
  src: '/assets/shrimp/red_cherry.png',
  frames: 4,
  frameDurationMs: 180,
},
```

Reload the browser—the renderer automatically switches from the placeholder shape to your pixel art with crisp nearest-neighbor scaling.

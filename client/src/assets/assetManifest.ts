import { DECOR_CATALOG, HAT_CATALOG, JAR_CATALOG, SHRIMP_CATALOG } from '@shrimply/shared';
import { JAR_RECT } from '../game/tankVisuals';

export type PlaceholderShape = 'rect' | 'circle' | 'diamond' | 'arch' | 'jar' | 'plant' | 'surface_plant';

export interface AssetSpec {
  key: string;
  /** Optional path under client/public/assets/ for author-supplied pixel art PNGs. */
  src?: string;
  /** Number of horizontal animation frames in the sprite sheet (defaults to 1). */
  frames?: number;
  /** Milliseconds per animation frame when `frames > 1` (defaults to 220). */
  frameDurationMs?: number;
  width: number;
  height: number;
  placeholder: {
    shape: PlaceholderShape;
    color: string;
    accentColor?: string;
  };
}

/**
 * Drop-in overrides for author-supplied pixel-art PNGs in `client/public/assets/`.
 * Add an entry here (e.g. `shrimp_red_cherry: { src: '/assets/shrimp/red_cherry.png', frames: 4 }`)
 * to swap out any placeholder with zero simulation changes.
 */
export const ASSET_OVERRIDES: Partial<
  Record<string, Pick<AssetSpec, 'src' | 'frames' | 'frameDurationMs'>>
> = {};

function buildManifest(): Record<string, AssetSpec> {
  const manifest: Record<string, AssetSpec> = {};

  // Shrimp species from shared catalog
  for (const species of SHRIMP_CATALOG) {
    manifest[species.assetKey] = {
      key: species.assetKey,
      width: species.width,
      height: species.height,
      placeholder: {
        shape: 'rect',
        color: species.placeholderColor,
        accentColor: species.accentColor,
      },
    };
  }

  // Decor items from shared catalog
  for (const decor of DECOR_CATALOG) {
    let shape: PlaceholderShape = 'rect';
    let accentColor: string | undefined;
    if (decor.layer === 'surface') {
      shape = 'surface_plant';
      accentColor = '#2D6A4F';
    } else if (decor.decorId === 'marimo_moss_ball') {
      shape = 'circle';
    } else if (decor.decorId === 'mini_torii') {
      shape = 'arch';
    } else if (decor.category === 'plants') {
      shape = 'plant';
    }

    manifest[decor.assetKey] = {
      key: decor.assetKey,
      width: decor.width,
      height: decor.height,
      placeholder: {
        shape,
        color: decor.placeholderColor,
        ...(accentColor ? { accentColor } : {}),
      },
    };
  }

  // Jar tiers from shared catalog
  for (const jar of JAR_CATALOG) {
    manifest[jar.assetKey] = {
      key: jar.assetKey,
      width: JAR_RECT.width,
      height: JAR_RECT.height,
      placeholder: {
        shape: 'jar',
        color: jar.placeholderColor,
      },
    };
  }

  // Shrimp hats from shared catalog
  for (const hat of HAT_CATALOG) {
    manifest[hat.assetKey] = {
      key: hat.assetKey,
      width: hat.width,
      height: hat.height,
      placeholder: {
        shape: 'rect',
        color: hat.placeholderColor,
        accentColor: hat.accentColor,
      },
    };
  }

  // Shared game objects (pellets, pearls, bubbles)
  manifest['item_food_pellet'] = {
    key: 'item_food_pellet',
    width: 3,
    height: 3,
    placeholder: {
      shape: 'rect',
      color: '#8D5B4C',
    },
  };

  manifest['item_molt_pearl'] = {
    key: 'item_molt_pearl',
    width: 5,
    height: 5,
    placeholder: {
      shape: 'diamond',
      color: '#F8F9FA',
      accentColor: '#A8DADC',
    },
  };

  manifest['tool_algae_scraper'] = {
    key: 'tool_algae_scraper',
    width: 12,
    height: 8,
    placeholder: {
      shape: 'rect',
      color: '#E07A5F',
      accentColor: '#2F3E46',
    },
  };

  // Apply any creator-supplied pixel-art overrides
  for (const [key, override] of Object.entries(ASSET_OVERRIDES)) {
    const existing = manifest[key];
    if (existing && override) {
      manifest[key] = { ...existing, ...override };
    }
  }

  return manifest;
}

export const ASSET_MANIFEST: Record<string, AssetSpec> = buildManifest();

export function getAssetSpec(key: string): AssetSpec {
  const spec = ASSET_MANIFEST[key];
  if (spec) return spec;
  return {
    key,
    width: 10,
    height: 10,
    placeholder: {
      shape: 'rect',
      color: '#D4A373',
    },
  };
}

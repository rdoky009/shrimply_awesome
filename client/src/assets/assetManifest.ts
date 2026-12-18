import {
  CONSUMABLE_CATALOG,
  DECOR_CATALOG,
  EQUIPMENT_CATALOG,
  HAT_CATALOG,
  SPECIES_CATALOG,
  SUBSTRATE_CATALOG,
  VESSEL_CATALOG,
} from '@shrimply/shared';

export interface AssetOverride {
  src?: string;
  frames?: number;
  width?: number;
  height?: number;
}

export interface AssetSpec {
  key: string;
  src?: string;
  width: number;
  height: number;
  frames?: number;
  placeholder: {
    shape: 'rect' | 'circle' | 'rounded' | 'triangle';
    color: string;
    accentColor?: string;
  };
}

/**
 * Author-supplied PNG drop-in overrides.
 * Drop transparent 1x pixel-art PNGs into `client/public/assets/` and add an entry here
 * (e.g. `shrimp_neo_red_cherry: { src: '/assets/shrimp_neo_red_cherry.png', frames: 4 }`)
 * — zero renderer or simulation code edits required!
 * Optional width/height overrides adjust the virtual bounding box without code edits.
 */
export const ASSET_OVERRIDES: Partial<Record<string, AssetOverride>> = {};

function withOverride(spec: AssetSpec): AssetSpec {
  const ov = ASSET_OVERRIDES[spec.key];
  if (!ov) return spec;
  return {
    ...spec,
    src: ov.src ?? spec.src,
    frames: ov.frames ?? spec.frames,
    width: ov.width ?? spec.width,
    height: ov.height ?? spec.height,
  };
}

const manifest: Record<string, AssetSpec> = {};

// Register all shrimp species & morphs
for (const sp of SPECIES_CATALOG) {
  manifest[sp.assetKey] = withOverride({
    key: sp.assetKey,
    width: 12,
    height: 8,
    frames: 1,
    placeholder: {
      shape: 'rounded',
      color: sp.placeholderColor,
      accentColor: sp.accentColor,
    },
  });
}

// Register all equipment hardware
for (const eq of EQUIPMENT_CATALOG) {
  manifest[eq.assetKey] = withOverride({
    key: eq.assetKey,
    width: eq.width,
    height: eq.height,
    placeholder: {
      shape: 'rect',
      color: eq.placeholderColor,
      accentColor: eq.accentColor,
    },
  });
}

// Register substrates
for (const sub of SUBSTRATE_CATALOG) {
  manifest[sub.assetKey] = withOverride({
    key: sub.assetKey,
    width: 32,
    height: 12,
    placeholder: {
      shape: 'rect',
      color: sub.placeholderColor,
      accentColor: sub.exhaustedColor,
    },
  });
}

// Register consumables, botanicals, foods, testing tools
for (const c of CONSUMABLE_CATALOG) {
  const isFood = c.category === 'food';
  const isBotanical = c.category === 'botanical';
  manifest[c.assetKey] = withOverride({
    key: c.assetKey,
    width: isFood ? 4 : 12,
    height: isFood ? 4 : isBotanical ? 6 : 8,
    placeholder: {
      shape: 'rounded',
      color: c.placeholderColor,
      accentColor: c.accentColor,
    },
  });
}

// Register decor
for (const d of DECOR_CATALOG) {
  manifest[d.assetKey] = withOverride({
    key: d.assetKey,
    width: d.width,
    height: d.height,
    placeholder: {
      shape: d.category === 'plants' ? 'circle' : 'rounded',
      color: d.placeholderColor,
    },
  });
}

// Register cosmetic Shrimp Hats
for (const h of HAT_CATALOG) {
  manifest[h.assetKey] = withOverride({
    key: h.assetKey,
    width: h.width,
    height: h.height,
    placeholder: {
      shape: 'rounded',
      color: h.placeholderColor,
      accentColor: h.accentColor,
    },
  });
}

// Register vessels
for (const v of VESSEL_CATALOG) {
  manifest[v.assetKey] = withOverride({
    key: v.assetKey,
    width: v.bounds.width,
    height: v.bounds.height,
    placeholder: {
      shape: 'rect',
      color: '#D8ECF2',
      accentColor: '#2F3E46',
    },
  });
}

// Register biological & tool visual cues (swappable PNGs)
manifest['cue_saddle'] = withOverride({
  key: 'cue_saddle',
  width: 2,
  height: 1,
  placeholder: { shape: 'rect', color: '#F4D35E' },
});
manifest['cue_berried'] = withOverride({
  key: 'cue_berried',
  width: 5,
  height: 2,
  placeholder: { shape: 'circle', color: '#F4A261' },
});
manifest['cue_wrod'] = withOverride({
  key: 'cue_wrod',
  width: 1,
  height: 6,
  placeholder: { shape: 'rect', color: '#FFFFFF' },
});
manifest['cue_dead_shrimp'] = withOverride({
  key: 'cue_dead_shrimp',
  width: 12,
  height: 8,
  placeholder: { shape: 'rect', color: '#D8B4A0', accentColor: '#B89B8C' },
});
manifest['cue_zoea_larva'] = withOverride({
  key: 'cue_zoea_larva',
  width: 5,
  height: 4,
  placeholder: { shape: 'rounded', color: '#FFD6E0', accentColor: '#FF9EB5' },
});
manifest['cue_drip_cup'] = withOverride({
  key: 'cue_drip_cup',
  width: 32,
  height: 24,
  placeholder: { shape: 'rect', color: '#CAF0F8', accentColor: '#0077B6' },
});

export const ASSET_MANIFEST: Readonly<Record<string, AssetSpec>> = manifest;

const FALLBACK_ASSET: AssetSpec = {
  key: 'fallback',
  width: 10,
  height: 10,
  placeholder: { shape: 'rect', color: '#E07A5F' },
};

export function getAssetSpec(key: string): AssetSpec {
  return ASSET_MANIFEST[key] ?? FALLBACK_ASSET;
}

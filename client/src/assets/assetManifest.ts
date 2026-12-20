import { PLACEHOLDER_SPECS } from './assetPlaceholders';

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
    color: string;
    accentColor?: string;
    mask?: readonly string[];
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

// Every catalog assetKey and visual cue is registered from the client-owned placeholder map.
for (const [key, placeholder] of Object.entries(PLACEHOLDER_SPECS)) {
  manifest[key] = withOverride({
    key,
    width: placeholder.width,
    height: placeholder.height,
    frames: placeholder.frames,
    placeholder: {
      color: placeholder.color,
      ...(placeholder.accentColor ? { accentColor: placeholder.accentColor } : {}),
      ...(placeholder.mask ? { mask: placeholder.mask } : {}),
    },
  });
}

export const ASSET_MANIFEST: Readonly<Record<string, AssetSpec>> = manifest;

const FALLBACK_ASSET: AssetSpec = {
  key: 'fallback',
  width: 10,
  height: 10,
  placeholder: {
    color: '#E07A5F',
    mask: [
      '..........',
      '.bbbbbbbb.',
      '.b......b.',
      '.b.bbbb.b.',
      '.b....b.b.',
      '.b...b..b.',
      '.b..b...b.',
      '.b......b.',
      '.bbbbbbbb.',
      '..........',
    ],
  },
};

export function getAssetSpec(key: string): AssetSpec {
  return ASSET_MANIFEST[key] ?? FALLBACK_ASSET;
}

export function getPlaceholderColor(key: string): string {
  return getAssetSpec(key).placeholder.color;
}

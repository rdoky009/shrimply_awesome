import { describe, expect, it } from 'vitest';
import {
  CONSUMABLE_CATALOG,
  DECOR_CATALOG,
  EQUIPMENT_CATALOG,
  HAT_CATALOG,
  SPECIES_CATALOG,
  SUBSTRATE_CATALOG,
  VESSEL_CATALOG,
} from '@shrimply/shared';
import { PLACEHOLDER_SPECS } from './assetPlaceholders';
import { ASSET_MANIFEST, getAssetSpec } from './assetManifest';

const ALLOWED_ROLES = new Set(['.', 'b', 'a', 's', 'l', 'd', 'c', 'e', 'k', 'w', 'h']);

const CATALOG_ASSET_KEYS = [
  ...SPECIES_CATALOG.map((s) => s.assetKey),
  ...EQUIPMENT_CATALOG.map((e) => e.assetKey),
  ...SUBSTRATE_CATALOG.map((s) => s.assetKey),
  ...CONSUMABLE_CATALOG.map((c) => c.assetKey),
  ...DECOR_CATALOG.map((d) => d.assetKey),
  ...HAT_CATALOG.map((h) => h.assetKey),
  ...VESSEL_CATALOG.map((v) => v.assetKey),
];

describe('placeholder sprite masks', () => {
  it('registers every catalog assetKey in the manifest', () => {
    for (const key of CATALOG_ASSET_KEYS) {
      expect(PLACEHOLDER_SPECS[key], `missing placeholder for ${key}`).toBeDefined();
      expect(getAssetSpec(key).key).toBe(key);
    }
  });

  it('gives every non-vessel assetKey a pixel mask matching its bounding box', () => {
    for (const [key, spec] of Object.entries(PLACEHOLDER_SPECS)) {
      if (key.startsWith('vessel_')) continue;
      expect(spec.mask, `${key} is missing a mask`).toBeDefined();
      expect(spec.mask!.length, `${key} mask height`).toBe(spec.height);
      spec.mask!.forEach((row, idx) => {
        expect(row.length, `${key} mask row ${idx} width`).toBe(spec.width);
      });
    }
  });

  it('uses only palette roles the mask renderer understands', () => {
    for (const [key, spec] of Object.entries(PLACEHOLDER_SPECS)) {
      for (const row of spec.mask ?? []) {
        for (const ch of row) {
          expect(ALLOWED_ROLES.has(ch), `${key} has unknown mask role "${ch}"`).toBe(true);
        }
      }
    }
  });

  it('propagates masks into the asset manifest placeholder specs', () => {
    for (const [key, spec] of Object.entries(PLACEHOLDER_SPECS)) {
      expect(ASSET_MANIFEST[key]?.placeholder.mask).toEqual(spec.mask);
      expect(ASSET_MANIFEST[key]?.width).toBe(spec.width);
      expect(ASSET_MANIFEST[key]?.height).toBe(spec.height);
    }
  });
});

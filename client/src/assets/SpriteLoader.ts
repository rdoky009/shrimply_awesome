import { ASSET_MANIFEST, type AssetSpec, getAssetSpec } from './assetManifest';

export interface LoadedAsset {
  spec: AssetSpec;
  image: HTMLImageElement | null;
}

/**
 * Loads author-supplied pixel-art PNGs if `src` is configured in ASSET_MANIFEST.
 * Falls back cleanly to `image: null` so the renderer draws placeholder shapes
 * with zero simulation or gameplay changes.
 */
class SpriteLoader {
  private cache = new Map<string, HTMLImageElement | null>();
  private loading = new Set<string>();

  getAsset(key: string): LoadedAsset {
    const spec = getAssetSpec(key);
    if (!spec.src) {
      return { spec, image: null };
    }

    if (this.cache.has(key)) {
      return { spec, image: this.cache.get(key) ?? null };
    }

    if (!this.loading.has(key)) {
      this.loading.add(key);
      const img = new Image();
      img.onload = () => {
        this.cache.set(key, img);
        this.loading.delete(key);
      };
      img.onerror = () => {
        this.cache.set(key, null);
        this.loading.delete(key);
      };
      img.src = spec.src;
    }

    return { spec, image: null };
  }

  preloadAll(): void {
    for (const key of Object.keys(ASSET_MANIFEST)) {
      this.getAsset(key);
    }
  }
}

export const spriteLoader = new SpriteLoader();

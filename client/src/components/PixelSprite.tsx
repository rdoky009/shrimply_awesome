import { useEffect, useRef } from 'react';
import { getAssetSpec } from '../assets/assetManifest';
import { drawPlaceholderMask, hasPlaceholderMask } from '../assets/placeholderRenderer';

interface PixelSpriteProps {
  assetKey: string;
  className?: string;
}

/**
 * Renders an asset's Placeholder Sprite mask as a crisp CSS-scaled pixel canvas.
 * Falls back to a flat color chip when an asset has no mask (e.g. vessels) or
 * when an author PNG override replaces the placeholder.
 */
export function PixelSprite({ assetKey, className }: PixelSpriteProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spec = getAssetSpec(assetKey);
  const placeholder = spec.placeholder;
  const drawable = hasPlaceholderMask(placeholder) && !spec.src;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !drawable) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    drawPlaceholderMask(ctx, placeholder, 0, 0);
  }, [assetKey, drawable, placeholder]);

  if (!drawable) {
    const color = spec.src ? 'var(--swatch-locked)' : placeholder.color;
    return (
      <span
        className={`color-swatch${className ? ` ${className}` : ''}`}
        aria-hidden="true"
        style={{ background: color }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      width={spec.width}
      height={spec.height}
      className={`color-swatch pixel-sprite${className ? ` ${className}` : ''}`}
      aria-hidden="true"
    />
  );
}

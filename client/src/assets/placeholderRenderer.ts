// Shared pixel-mask renderer for Placeholder Sprites.
// Draws 1x virtual-pixel masks using palette roles resolved from the manifest colors.

export interface PlaceholderVisual {
  color: string;
  accentColor?: string;
  mask?: readonly string[];
}

export interface MaskSource extends PlaceholderVisual {
  width?: number;
  height?: number;
}

export interface DrawPlaceholderOptions {
  /** Mirror the mask horizontally within its bounding box (facing left). */
  flipX?: boolean;
  /** Multiplied onto the canvas global alpha while drawing. */
  alpha?: number;
  /** 0..1 desaturation applied to base/accent colors (stressed shrimp). */
  desaturate?: number;
  /** Override the base role color (e.g., mature sponge biofilm tint). */
  baseColor?: string;
  /** Override the accent role color (e.g., pulsing fan blades). */
  accentColor?: string;
  /** Override the 'e' role color (Orange Eye shrimp). */
  eyeColor?: string;
}

const INK = '#22303A';
const WHITE = '#FFFFFF';
const GLASS_HIGHLIGHT = 'rgba(255,255,255,0.45)';

export function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return [r, g, b];
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function desaturateHexToRgba(hex: string, amount: number, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex);
  const gray = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
  const nr = Math.round(r + (gray - r) * amount);
  const ng = Math.round(g + (gray - g) * amount);
  const nb = Math.round(b + (gray - b) * amount);
  return `rgba(${nr}, ${ng}, ${nb}, ${alpha})`;
}

function mixHex(hex: string, target: [number, number, number], amount: number): string {
  const [r, g, b] = parseHexRgb(hex);
  const mr = Math.round(r + (target[0] - r) * amount);
  const mg = Math.round(g + (target[1] - g) * amount);
  const mb = Math.round(b + (target[2] - b) * amount);
  return `#${[mr, mg, mb].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
}

function desaturateHex(hex: string, amount: number): string {
  const [r, g, b] = parseHexRgb(hex);
  const gray = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
  const nr = Math.round(r + (gray - r) * amount);
  const ng = Math.round(g + (gray - g) * amount);
  const nb = Math.round(b + (gray - b) * amount);
  return `#${[nr, ng, nb].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
}

export function resolvePlaceholderPalette(
  placeholder: PlaceholderVisual,
  opts: DrawPlaceholderOptions = {},
): Record<string, string> {
  const desat = opts.desaturate ?? 0;
  const rawBase = opts.baseColor ?? placeholder.color;
  const rawAccent = opts.accentColor ?? placeholder.accentColor ?? rawBase;
  const base = desat > 0 ? desaturateHex(rawBase, desat) : rawBase;
  const accent = desat > 0 ? desaturateHex(rawAccent, desat) : rawAccent;
  return {
    b: base,
    a: accent,
    s: mixHex(base, [0, 0, 0], 0.4),
    l: mixHex(base, [255, 255, 255], 0.34),
    d: mixHex(accent, [0, 0, 0], 0.4),
    c: mixHex(accent, [255, 255, 255], 0.34),
    e: opts.eyeColor ?? '#111111',
    k: INK,
    w: WHITE,
    h: GLASS_HIGHLIGHT,
  };
}

function maskBounds(source: MaskSource): { width: number; height: number; mask: readonly string[] } | null {
  const mask = source.mask;
  if (!mask || mask.length === 0) return null;
  const width = source.width ?? Math.max(...mask.map((row) => row.length));
  return { width, height: mask.length, mask };
}

export function hasPlaceholderMask(source: MaskSource | undefined | null): boolean {
  return Boolean(source?.mask && source.mask.length > 0);
}

/** Draws a Placeholder Sprite mask at integer virtual-pixel coordinates. Returns false when no mask exists. */
export function drawPlaceholderMask(
  ctx: CanvasRenderingContext2D,
  source: MaskSource,
  x: number,
  y: number,
  opts: DrawPlaceholderOptions = {},
): boolean {
  const bounds = maskBounds(source);
  if (!bounds) return false;
  const palette = resolvePlaceholderPalette(source, opts);
  const ox = Math.round(x);
  const oy = Math.round(y);
  ctx.save();
  if (opts.alpha !== undefined) {
    ctx.globalAlpha *= opts.alpha;
  }
  for (let row = 0; row < bounds.mask.length; row++) {
    const line = bounds.mask[row]!;
    for (let col = 0; col < line.length; col++) {
      const ch = line[col]!;
      if (ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (!color) continue;
      const dx = opts.flipX ? bounds.width - 1 - col : col;
      ctx.fillStyle = color;
      ctx.fillRect(ox + dx, oy + row, 1, 1);
    }
  }
  ctx.restore();
  return true;
}

/** Tiles a Placeholder Sprite mask across a clipped rectangle (substrate beds, LED bar segments). */
export function drawPlaceholderMaskTiled(
  ctx: CanvasRenderingContext2D,
  source: MaskSource,
  x: number,
  y: number,
  width: number,
  height: number,
  opts: DrawPlaceholderOptions = {},
): boolean {
  const bounds = maskBounds(source);
  if (!bounds) return false;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(width);
  const rh = Math.round(height);
  if (rw <= 0 || rh <= 0) return false;
  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.clip();
  for (let ty = ry; ty < ry + rh; ty += bounds.height) {
    for (let tx = rx; tx < rx + rw; tx += bounds.width) {
      drawPlaceholderMask(ctx, source, tx, ty, opts);
    }
  }
  ctx.restore();
  return true;
}

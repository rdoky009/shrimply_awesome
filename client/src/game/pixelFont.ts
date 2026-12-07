/**
 * Crisp 5px-tall 1-bit pixel bitmap font rendered with integer fillRect calls.
 * Avoids browser Canvas fillText anti-aliasing blur on the 320x200 virtual canvas.
 */

export const PIXEL_FONT_HEIGHT = 5;
const LETTER_SPACING = 1;
const SPACE_WIDTH = 2;

const GLYPHS: Readonly<Record<string, readonly string[]>> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.###', '#...', '#.##', '#..#', '.##.'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.##.', '#..#', '#..#', '#.##', '.###'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  Z: ['###', '..#', '.#.', '#..', '###'],
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['##.', '..#', '.#.', '#..', '###'],
  '3': ['##.', '..#', '.#.', '..#', '##.'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '##.', '..#', '##.'],
  '6': ['.##', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '##.'],
  '!': ['#', '#', '#', '.', '#'],
  '?': ['##.', '..#', '.#.', '...', '.#.'],
  '+': ['...', '.#.', '###', '.#.', '...'],
  '-': ['...', '...', '###', '...', '...'],
  '.': ['.', '.', '.', '.', '#'],
  ',': ['..', '..', '..', '.#', '#.'],
  ':': ['.', '#', '.', '#', '.'],
  "'": ['#', '#', '.', '.', '.'],
  '(': ['.#', '#.', '#.', '#.', '.#'],
  ')': ['#.', '.#', '.#', '.#', '#.'],
  '/': ['..#', '..#', '.#.', '#..', '#..'],
  _: ['...', '...', '...', '...', '###'],
  '%': ['#.#', '..#', '.#.', '#..', '#.#'],
};

export function measurePixelText(text: string): number {
  const upper = text.toUpperCase();
  let width = 0;
  for (let i = 0; i < upper.length; i++) {
    const ch = upper[i]!;
    if (ch === ' ') {
      width += SPACE_WIDTH;
    } else {
      const glyph = GLYPHS[ch];
      width += glyph ? (glyph[0]?.length ?? 3) : 3;
    }
    if (i < upper.length - 1) {
      width += LETTER_SPACING;
    }
  }
  return width;
}

export function drawPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
): void {
  const upper = text.toUpperCase();
  let cursorX = Math.round(x);
  const startY = Math.round(y);
  ctx.fillStyle = color;

  for (let i = 0; i < upper.length; i++) {
    const ch = upper[i]!;
    if (ch === ' ') {
      cursorX += SPACE_WIDTH + LETTER_SPACING;
      continue;
    }
    const glyph = GLYPHS[ch] ?? GLYPHS['?']!;
    const glyphWidth = glyph[0]?.length ?? 3;
    for (let row = 0; row < glyph.length; row++) {
      const line = glyph[row]!;
      for (let col = 0; col < line.length; col++) {
        if (line[col] === '#') {
          ctx.fillRect(cursorX + col, startY + row, 1, 1);
        }
      }
    }
    cursorX += glyphWidth + LETTER_SPACING;
  }
}

export function drawPixelTag(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  topY: number,
  options: {
    textColor: string;
    bgColor?: string;
    maxWidth?: number;
    maxHeight?: number;
  },
): void {
  const padX = 2;
  const padY = 2;
  const textW = measurePixelText(text);
  const boxW = textW + padX * 2;
  const boxH = PIXEL_FONT_HEIGHT + padY * 2;

  const maxX = (options.maxWidth ?? 320) - boxW - 2;
  const maxY = (options.maxHeight ?? 200) - boxH - 2;
  const boxX = Math.max(2, Math.min(maxX, Math.round(centerX - boxW / 2)));
  const boxY = Math.max(2, Math.min(maxY, Math.round(topY)));

  ctx.fillStyle = options.bgColor ?? '#2F3E46';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  drawPixelText(ctx, text, boxX + padX, boxY + padY, options.textColor);
}

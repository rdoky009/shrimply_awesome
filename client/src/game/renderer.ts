import {
  DECOR_BY_ID,
  HAT_BY_ID,
  JAR_BY_ID,
  SHRIMP_BY_ID,
  SIM_CONFIG,
  getDecorFootprint,
  getPelletAgeSeconds,
  type PlacedDecor,
  type ShrimpEntity,
  type TankCollectible,
  type TankState,
} from '@shrimply/shared';
import { spriteLoader, type LoadedAsset } from '../assets/SpriteLoader';
import { PIXEL_FONT_HEIGHT, drawPixelTag } from './pixelFont';
import { clampShrimpFoodLevel, getShrimpFoodPresentation } from './shrimpFood';
import {
  ALGAE_CELL_SIZE,
  ALGAE_COLS,
  ALGAE_ROWS,
  type FoodPellet,
  JAR_RECT,
  type ShrimpVisualState,
  type TankVisualWorld,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
  hitTestShrimp,
} from './tankVisuals';

export type ActiveTool = 'inspect' | 'scraper' | 'pitcher' | 'food' | 'decorate';

export interface RenderOptions {
  activeTool: ActiveTool;
  cursor: { x: number; y: number; inside: boolean };
  selectedShrimpId: string | null;
  selectedDecorId: string | null;
}

/** Mixes two hex colors by `amount` [0..1]. */
function mixHex(hexA: string, hexB: string, amount: number): string {
  const a = hexA.replace('#', '');
  const b = hexB.replace('#', '');
  if (a.length !== 6 || b.length !== 6) return hexA;
  const t = Math.max(0, Math.min(1, amount));
  const r = Math.round(parseInt(a.slice(0, 2), 16) * (1 - t) + parseInt(b.slice(0, 2), 16) * t);
  const g = Math.round(parseInt(a.slice(2, 4), 16) * (1 - t) + parseInt(b.slice(2, 4), 16) * t);
  const bl = Math.round(parseInt(a.slice(4, 6), 16) * (1 - t) + parseInt(b.slice(4, 6), 16) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

/** Mixes a hex color toward neutral gray by `amount` [0..1] for sulking desaturation. */
function desaturateHex(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const gray = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
  const nr = Math.round(r + (gray - r) * amount);
  const ng = Math.round(g + (gray - g) * amount);
  const nb = Math.round(b + (gray - b) * amount);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

function drawBackdrop(ctx: CanvasRenderingContext2D): void {
  // Warm cream wall
  ctx.fillStyle = '#EFE7D6';
  ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);

  // Subtle sunlit wallpaper stripe
  ctx.fillStyle = '#E8DEC8';
  for (let x = 0; x < VIRTUAL_WIDTH; x += 20) {
    ctx.fillRect(x, 0, 10, 152);
  }

  // Cozy wooden desk shelf
  ctx.fillStyle = '#C9A27B';
  ctx.fillRect(0, 152, VIRTUAL_WIDTH, 48);
  ctx.fillStyle = '#B08962';
  ctx.fillRect(0, 152, VIRTUAL_WIDTH, 3);
  ctx.fillStyle = '#9C7550';
  ctx.fillRect(0, 166, VIRTUAL_WIDTH, 2);

  // Soft shadow under jar
  ctx.fillStyle = 'rgba(47, 62, 70, 0.18)';
  ctx.fillRect(JAR_RECT.x + 8, JAR_RECT.y + JAR_RECT.height - 2, JAR_RECT.width - 16, 6);
}

function drawJarBack(ctx: CanvasRenderingContext2D, tank: TankState, time: number): void {
  const jarDef = JAR_BY_ID[tank.jarId];
  const jarAsset = spriteLoader.getAsset(jarDef?.assetKey ?? 'jar_mason');
  const rimColor = jarAsset.spec.placeholder.color;

  const clarity = Math.max(0, Math.min(100, tank.stats.waterClarity)) / 100;
  const r = Math.round(138 + (205 - 138) * clarity);
  const g = Math.round(134 + (235 - 134) * clarity);
  const b = Math.round(96 + (232 - 96) * clarity);

  if (jarAsset.image) {
    drawSpriteFrame(
      ctx,
      jarAsset,
      time,
      JAR_RECT.x,
      JAR_RECT.y,
      jarAsset.spec.width,
      jarAsset.spec.height,
    );
    // Water clarity overlay (semi-transparent so custom jar pixel art shows through)
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.55)`;
    ctx.fillRect(
      JAR_RECT.waterX,
      JAR_RECT.waterY,
      JAR_RECT.waterWidth,
      JAR_RECT.substrateY - JAR_RECT.waterY,
    );
  } else {
    // Cork / lid lip at top
    ctx.fillStyle = '#B68D65';
    ctx.fillRect(JAR_RECT.x + 28, JAR_RECT.y - 6, JAR_RECT.width - 56, 8);
    ctx.fillStyle = '#9C734B';
    ctx.fillRect(JAR_RECT.x + 28, JAR_RECT.y, JAR_RECT.width - 56, 2);

    // Outer glass wall frame
    ctx.fillStyle = rimColor;
    ctx.fillRect(JAR_RECT.x, JAR_RECT.y + 4, JAR_RECT.width, JAR_RECT.height - 4);
    ctx.fillRect(JAR_RECT.x + 12, JAR_RECT.y + 1, JAR_RECT.width - 24, 5);

    // Air gap above water
    ctx.fillStyle = '#F3F7F5';
    ctx.fillRect(JAR_RECT.waterX, JAR_RECT.y + 8, JAR_RECT.waterWidth, JAR_RECT.waterY - (JAR_RECT.y + 8));

    // Water body (shifts from crystal pale cyan to murky olive-amber as clarity drops)
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.fillRect(
      JAR_RECT.waterX,
      JAR_RECT.waterY,
      JAR_RECT.waterWidth,
      JAR_RECT.substrateY - JAR_RECT.waterY,
    );
  }

  // Gentle animated water surface shimmer line
  const shimmerOffset = Math.round(Math.sin(time * 2) * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fillRect(JAR_RECT.waterX, JAR_RECT.waterY, JAR_RECT.waterWidth, 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillRect(JAR_RECT.waterX + 18 + shimmerOffset, JAR_RECT.waterY, 26, 1);
  ctx.fillRect(JAR_RECT.waterX + 96 - shimmerOffset, JAR_RECT.waterY, 18, 1);

  if (!jarAsset.image) {
    // Substrate / aquasoil bed
    ctx.fillStyle = '#5C4B42';
    ctx.fillRect(
      JAR_RECT.waterX,
      JAR_RECT.substrateY,
      JAR_RECT.waterWidth,
      JAR_RECT.y + JAR_RECT.height - 4 - JAR_RECT.substrateY,
    );
    // Substrate pebble texture
    ctx.fillStyle = '#735F54';
    for (let px = JAR_RECT.waterX + 3; px < JAR_RECT.waterX + JAR_RECT.waterWidth - 4; px += 7) {
      ctx.fillRect(px, JAR_RECT.substrateY + 2, 3, 2);
      ctx.fillRect(px + 3, JAR_RECT.substrateY + 6, 2, 2);
    }
  }
}

function drawSpriteFrame(
  ctx: CanvasRenderingContext2D,
  asset: LoadedAsset,
  timeSeconds: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  const { image, spec } = asset;
  if (!image) return;
  const frameCount = Math.max(1, spec.frames ?? 1);
  if (frameCount === 1) {
    ctx.drawImage(image, dx, dy, dw, dh);
    return;
  }
  const durationSec = Math.max(0.05, (spec.frameDurationMs ?? 220) / 1000);
  const frameIdx = Math.floor(timeSeconds / durationSec) % frameCount;
  const srcW = Math.floor(image.naturalWidth / frameCount) || dw;
  const srcH = image.naturalHeight || dh;
  ctx.drawImage(image, frameIdx * srcW, 0, srcW, srcH, dx, dy, dw, dh);
}

function drawDecorItem(
  ctx: CanvasRenderingContext2D,
  placed: PlacedDecor,
  time: number,
  isSelected: boolean,
): void {
  const def = DECOR_BY_ID[placed.decorId];
  if (!def) return;

  const asset = spriteLoader.getAsset(def.assetKey);
  const sway =
    def.category === 'plants' ? Math.round(Math.sin(time * 1.8 + placed.x * 0.12) * 1) : 0;
  const x = Math.round(placed.x);
  const y = Math.round(placed.y);
  const w = asset.spec.width;
  const h = asset.spec.height;

  ctx.save();
  if (placed.flipped) {
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    ctx.translate(-x, -y);
  }

  if (asset.image) {
    drawSpriteFrame(
      ctx,
      asset,
      time + placed.x * 0.05,
      x + (def.category === 'plants' ? sway : 0),
      y,
      w,
      h,
    );
  } else {
    const { shape, color, accentColor } = asset.spec.placeholder;
    ctx.fillStyle = color;

    if (shape === 'surface_plant') {
      // Surface-floating plant cluster strictly inside (x, y, w, h)
      const sx = x + sway;
      ctx.fillRect(sx + 1, y + 1, Math.max(2, Math.floor(w * 0.3)), 2);
      ctx.fillRect(sx + Math.floor(w * 0.35), y, Math.max(2, Math.floor(w * 0.3)), 2);
      ctx.fillRect(sx + Math.floor(w * 0.68), y + 1, Math.max(2, Math.floor(w * 0.25)), 2);
      ctx.fillStyle = accentColor ?? color;
      ctx.globalAlpha = 0.7;
      ctx.fillRect(sx + 3, y + 3, 1, Math.max(1, h - 3));
      ctx.fillRect(sx + Math.floor(w * 0.48), y + 2, 1, Math.max(1, h - 2));
      ctx.fillRect(sx + Math.floor(w * 0.78), y + 3, 1, Math.max(1, h - 4));
      ctx.globalAlpha = 1;
    } else if (shape === 'circle') {
      // Pixel-crisp Marimo moss ball (gentle 1px bob/sway)
      const cx = x + sway;
      ctx.fillRect(cx + 2, y, w - 4, h);
      ctx.fillRect(cx, y + 2, w, h - 4);
      ctx.fillRect(cx + 1, y + 1, w - 2, h - 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fillRect(cx + 3, y + 2, 3, 2);
    } else if (shape === 'arch') {
      // Mini Torii Gate silhouette
      ctx.fillRect(x, y, w, 3);
      ctx.fillRect(x + 2, y + 5, w - 4, 2);
      ctx.fillRect(x + 3, y + 3, 3, h - 3);
      ctx.fillRect(x + w - 6, y + 3, 3, h - 3);
    } else if (shape === 'plant') {
      // Layered pixel plant fronds: base rooted, upper fronds sway in current
      ctx.fillRect(x + Math.floor(w / 2) - 1 + sway, y + 2, 2, Math.floor(h / 2));
      ctx.fillRect(x + Math.floor(w / 2) - 1, y + Math.floor(h / 2), 2, Math.ceil(h / 2));
      ctx.fillRect(x + 1 + sway, y + 4, Math.floor(w / 2), 3);
      ctx.fillRect(x + Math.floor(w / 2) - 1 + sway, y + 7, Math.floor(w / 2), 3);
      ctx.fillRect(x + 2, y + 10, w - 4, h - 10);
    } else {
      // Hardscape / whimsical block
      ctx.fillRect(x, y + 2, w, h - 2);
      ctx.fillRect(x + 2, y, w - 4, 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
      ctx.fillRect(x, y + h - 2, w, 2);
    }
  }
  ctx.restore();

  if (isSelected) {
    ctx.strokeStyle = '#F2CC8F';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 1.5, y - 1.5, w + 3, h + 3);
  }
}

function drawShrimpHat(
  ctx: CanvasRenderingContext2D,
  entity: ShrimpEntity,
  x: number,
  y: number,
  w: number,
  facing: 'left' | 'right',
  animPhase: number,
): number {
  if (!entity.hatId) return 0;
  const hat = HAT_BY_ID[entity.hatId];
  if (!hat) return 0;

  const asset = spriteLoader.getAsset(hat.assetKey);
  const hw = asset.spec.width;
  const hh = asset.spec.height;

  // Seat hat over the head side of the shrimp
  const headCenterX = facing === 'right' ? x + w - 3 : x + 3;
  const hx = Math.round(headCenterX - hw / 2);
  const hy = Math.round(y - hh + 1);

  if (asset.image) {
    ctx.save();
    if (facing === 'left') {
      ctx.translate(hx + hw, hy);
      ctx.scale(-1, 1);
      drawSpriteFrame(ctx, asset, animPhase * 0.25, 0, 0, hw, hh);
    } else {
      drawSpriteFrame(ctx, asset, animPhase * 0.25, hx, hy, hw, hh);
    }
    ctx.restore();
    return hh;
  }

  const mainColor =
    entity.mood === 'sulking' ? desaturateHex(hat.placeholderColor, 0.45) : hat.placeholderColor;
  const accentColor = hat.accentColor
    ? entity.mood === 'sulking'
      ? desaturateHex(hat.accentColor, 0.45)
      : hat.accentColor
    : '#F8F9FA';

  switch (hat.style) {
    case 'top_hat': {
      // Brim + tall crown + band
      ctx.fillStyle = mainColor;
      ctx.fillRect(hx, hy + hh - 1, hw, 1);
      ctx.fillRect(hx + 1, hy, hw - 2, hh - 1);
      ctx.fillStyle = accentColor;
      ctx.fillRect(hx + 1, hy + hh - 2, hw - 2, 1);
      break;
    }
    case 'sun_hat': {
      // Wide brim + dome + ribbon
      ctx.fillStyle = mainColor;
      ctx.fillRect(hx, hy + hh - 1, hw, 1);
      ctx.fillRect(hx + 2, hy + 1, hw - 4, hh - 2);
      ctx.fillStyle = accentColor;
      ctx.fillRect(hx + 2, hy + hh - 2, hw - 4, 1);
      break;
    }
    case 'beret': {
      // Soft slanted puff + tiny stem
      const tilt = facing === 'right' ? 0 : 1;
      ctx.fillStyle = mainColor;
      ctx.fillRect(hx + tilt, hy + 1, hw - 1, 2);
      ctx.fillRect(hx + 1, hy + 3, hw - 2, 1);
      ctx.fillStyle = accentColor;
      ctx.fillRect(hx + Math.floor(hw / 2), hy, 1, 1);
      break;
    }
    case 'crown': {
      // Base band + 3 points + pearl gem
      ctx.fillStyle = mainColor;
      ctx.fillRect(hx, hy + 2, hw, 2);
      ctx.fillRect(hx, hy + 1, 1, 1);
      ctx.fillRect(hx + Math.floor(hw / 2), hy, 1, 2);
      ctx.fillRect(hx + hw - 1, hy + 1, 1, 1);
      ctx.fillStyle = accentColor;
      ctx.fillRect(hx + Math.floor(hw / 2), hy + 2, 1, 1);
      break;
    }
    case 'wizard': {
      // Wide brim + tapering cone + tiny star
      ctx.fillStyle = mainColor;
      ctx.fillRect(hx, hy + hh - 1, hw, 1);
      ctx.fillRect(hx + 1, hy + hh - 3, hw - 2, 2);
      ctx.fillRect(hx + 2, hy + 1, hw - 4, 2);
      const tipX = facing === 'right' ? hx + 2 : hx + hw - 3;
      ctx.fillRect(tipX, hy, 1, 1);
      ctx.fillStyle = accentColor;
      ctx.fillRect(hx + Math.floor(hw / 2), hy + hh - 3, 1, 1);
      break;
    }
    case 'beanie': {
      // Ribbed dome + pom-pom
      ctx.fillStyle = mainColor;
      ctx.fillRect(hx + 1, hy + 1, hw - 2, 2);
      ctx.fillRect(hx, hy + 3, hw, 1);
      ctx.fillStyle = accentColor;
      ctx.fillRect(hx + Math.floor(hw / 2) - 1, hy, 2, 1);
      break;
    }
    case 'leaf_cap': {
      // Leaf cap + tiny stem sprout
      ctx.fillStyle = mainColor;
      ctx.fillRect(hx + 1, hy + 2, hw - 2, 2);
      ctx.fillRect(hx, hy + 3, hw, 1);
      ctx.fillStyle = accentColor;
      ctx.fillRect(hx + Math.floor(hw / 2), hy + 1, 1, 1);
      ctx.fillRect(hx + Math.floor(hw / 2) + (facing === 'right' ? 1 : -1), hy, 1, 1);
      break;
    }
  }

  return hh;
}

function getShrimpDrawMetrics(entity: ShrimpEntity, vis: ShrimpVisualState) {
  const species = SHRIMP_BY_ID[entity.speciesId];
  const asset = species ? spriteLoader.getAsset(species.assetKey) : null;
  const w = entity.lifeStage === 'shrimplet' ? 5 : (asset?.spec.width ?? 10);
  const h = entity.lifeStage === 'shrimplet' ? 4 : (asset?.spec.height ?? 6);
  const hatH = entity.hatId ? (HAT_BY_ID[entity.hatId]?.height ?? 0) : 0;
  const swimBob = vis.activity === 'swimming' ? Math.round(Math.sin(vis.animPhase) * 1) : 0;
  const x = Math.round(vis.x);
  const y = Math.round(vis.y + vis.hopOffset) + swimBob;
  return { species, asset, w, h, hatH, x, y };
}

function drawShrimp(
  ctx: CanvasRenderingContext2D,
  entity: ShrimpEntity,
  vis: ShrimpVisualState,
  isSelected: boolean,
  isHovered: boolean,
  time: number,
  showFoodBar: boolean,
): void {
  const { species, asset, w, h, x, y } = getShrimpDrawMetrics(entity, vis);
  if (!species || !asset) return;

  const { facing, activity, animPhase } = vis;
  const sparkleActive = vis.sparkleTimer <= 0;
  const animStep = Math.floor(animPhase) % 2;

  if (asset.image) {
    ctx.save();
    if (facing === 'left') {
      ctx.translate(x + w, y);
      ctx.scale(-1, 1);
      drawSpriteFrame(ctx, asset, animPhase * 0.25, 0, 0, w, h);
    } else {
      drawSpriteFrame(ctx, asset, animPhase * 0.25, x, y, w, h);
    }
    ctx.restore();
  } else {
    const baseColor =
      entity.mood === 'sulking'
        ? desaturateHex(species.placeholderColor, 0.55)
        : species.placeholderColor;

    // Body rectangle
    ctx.fillStyle = baseColor;
    ctx.fillRect(x, y, w, h);

    // Optional accent band (e.g. Crystal Red stripes, Blue Rili)
    if (species.accentColor && entity.lifeStage === 'adult') {
      ctx.fillStyle =
        entity.mood === 'sulking' ? desaturateHex(species.accentColor, 0.5) : species.accentColor;
      ctx.fillRect(x + Math.floor(w / 2) - 1, y, 2, h);
    }

    // 1px dark eye dot on the facing side
    ctx.fillStyle = '#1E1B18';
    const eyeX = facing === 'right' ? x + w - 2 : x + 1;
    ctx.fillRect(eyeX, y + 1, 1, 1);

    // Animated antennae pixel (nibbles when grazing)
    ctx.fillStyle = 'rgba(47, 62, 70, 0.45)';
    const antX = facing === 'right' ? x + w : x - 1;
    const antY = activity === 'grazing' ? y + 1 + animStep : y + 1;
    ctx.fillRect(antX, antY, 1, 1);

    // Subtle 2-frame swimming legs / grazing pleopods under adult shrimp
    if (entity.lifeStage === 'adult' && activity !== 'idle') {
      ctx.fillStyle = 'rgba(47, 62, 70, 0.35)';
      const legOffset = animStep;
      ctx.fillRect(x + 2 + legOffset, y + h, 1, 1);
      ctx.fillRect(x + w - 4 + legOffset, y + h, 1, 1);
    }
  }

  // Equipped hat
  const hatHeight = drawShrimpHat(ctx, entity, x, y, w, facing, animPhase);
  const topOffset = hatHeight > 0 ? hatHeight : 0;

  // Berried indicator: 2-3 tiny gold 1px dots underneath
  if (entity.isBerried) {
    ctx.fillStyle = '#F2CC8F';
    ctx.fillRect(x + 2, y + h, 1, 1);
    ctx.fillRect(x + 4, y + h, 1, 1);
    ctx.fillRect(x + 6, y + h, 1, 1);
  }

  // Thriving sparkle
  if (entity.mood === 'thriving' && sparkleActive) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + Math.floor(w / 2), y - 3 - topOffset, 1, 1);
    ctx.fillRect(x + Math.floor(w / 2) - 1, y - 2 - topOffset, 3, 1);
    ctx.fillRect(x + Math.floor(w / 2), y - 1 - topOffset, 1, 1);
  }

  // Sulking tiny `...` pixel bubble
  if (entity.mood === 'sulking') {
    const pulse = Math.floor(time * 2) % 3;
    ctx.fillStyle = 'rgba(246, 241, 231, 0.85)';
    ctx.fillRect(x, y - 6 - topOffset, 9, 4);
    ctx.fillStyle = '#2F3E46';
    for (let i = 0; i <= pulse; i++) {
      ctx.fillRect(x + 2 + i * 2, y - 4 - topOffset, 1, 1);
    }
  }

  // Subtle hungry pixel cue (< 40% food) when not already showing Food tool bars
  if (entity.foodLevel < SIM_CONFIG.FOOD_SWEET_MIN && !showFoodBar) {
    const bob = Math.floor(time * 1.5) % 2;
    const cueX =
      entity.mood === 'sulking'
        ? Math.min(VIRTUAL_WIDTH - 7, x + 10)
        : x + Math.floor(w / 2) - 2;
    const cueY = y - 6 - topOffset - bob;
    ctx.fillStyle = 'rgba(246, 241, 231, 0.9)';
    ctx.fillRect(cueX, cueY, 5, 4);
    ctx.fillStyle = '#8D5B4C';
    ctx.fillRect(cueX + 2, cueY + 1, 1, 2);
  }

  // Hover & selection bounding box (includes equipped hat when present)
  if (isHovered || isSelected) {
    const boxY = y - topOffset;
    const boxH = h + topOffset;
    ctx.lineWidth = 1;
    if (isHovered) {
      ctx.strokeStyle = 'rgba(47, 62, 70, 0.55)';
      ctx.strokeRect(x - 2.5, boxY - 2.5, w + 5, boxH + 5);
    }
    ctx.strokeStyle = isSelected ? '#F2CC8F' : '#FFFFFF';
    ctx.strokeRect(x - 1.5, boxY - 1.5, w + 3, boxH + 3);
  }
}

function drawShrimpFoodBar(
  ctx: CanvasRenderingContext2D,
  entity: ShrimpEntity,
  vis: ShrimpVisualState,
): void {
  const { w, hatH, x, y } = getShrimpDrawMetrics(entity, vis);

  const barW = 10;
  const barH = 3;
  const barX = Math.max(2, Math.min(VIRTUAL_WIDTH - barW - 2, x + Math.floor(w / 2) - 5));
  const barY = Math.max(2, y - hatH - 5);

  const foodPct = clampShrimpFoodLevel(entity.foodLevel);
  const fillW = Math.round((foodPct / SIM_CONFIG.MAX_SHRIMP_FOOD_LEVEL) * 8);
  const fillColor = getShrimpFoodPresentation(entity.foodLevel).color;

  ctx.fillStyle = '#2F3E46';
  ctx.fillRect(barX, barY, barW, barH);
  ctx.fillStyle = '#F6F1E7';
  ctx.fillRect(barX + 1, barY + 1, 8, 1);
  if (fillW > 0) {
    ctx.fillStyle = fillColor;
    ctx.fillRect(barX + 1, barY + 1, fillW, 1);
  }
}

function drawShrimpHoverName(
  ctx: CanvasRenderingContext2D,
  entity: ShrimpEntity,
  vis: ShrimpVisualState,
): void {
  const { species, w, hatH, x, y } = getShrimpDrawMetrics(entity, vis);
  const name = entity.name?.trim() || species?.displayName || entity.speciesId;
  const label = `${name} ${Math.round(entity.foodLevel)}%`;

  const tagH = PIXEL_FONT_HEIGHT + 4;
  const clearance =
    hatH + (entity.mood === 'sulking' || entity.foodLevel < SIM_CONFIG.FOOD_SWEET_MIN ? 8 : 3);

  drawPixelTag(ctx, label, x + Math.floor(w / 2), y - clearance - tagH, {
    textColor: '#F6F1E7',
    bgColor: '#2F3E46',
    maxWidth: VIRTUAL_WIDTH,
    maxHeight: VIRTUAL_HEIGHT,
  });
}

function drawCollectible(ctx: CanvasRenderingContext2D, item: TankCollectible, time: number): void {
  const asset = spriteLoader.getAsset('item_molt_pearl');
  const x = Math.round(item.x);
  const y = Math.round(item.y);

  if (asset.image) {
    drawSpriteFrame(ctx, asset, time, x, y, asset.spec.width, asset.spec.height);
    return;
  }

  const pulse = Math.floor(time * 2.5) % 2 === 0;
  // 5x5 pale iridescent diamond
  ctx.fillStyle = asset.spec.placeholder.color;
  ctx.fillRect(x + 2, y, 1, 5);
  ctx.fillRect(x + 1, y + 1, 3, 3);
  ctx.fillRect(x, y + 2, 5, 1);

  ctx.fillStyle = pulse ? (asset.spec.placeholder.accentColor ?? '#A8DADC') : '#F2CC8F';
  ctx.fillRect(x + 2, y + 1, 1, 1);
  ctx.fillRect(x + 1, y + 2, 1, 1);
}

function drawFoodPellet(
  ctx: CanvasRenderingContext2D,
  pellet: FoodPellet,
  time: number,
  nowMs: number,
): void {
  const asset = spriteLoader.getAsset('item_food_pellet');
  const x = Math.round(pellet.x + (SIM_CONFIG.PELLET_INITIAL_BITES - pellet.bitesRemaining) * 0.5);
  const y = Math.round(pellet.y);
  const ageRatio = Math.min(1, getPelletAgeSeconds(pellet, nowMs) / SIM_CONFIG.PELLET_SPOIL_SECONDS);
  const spoilTint = ageRatio >= 0.5 ? (ageRatio - 0.5) * 1.4 : 0;

  if (asset.image) {
    const scale = Math.max(1, pellet.bitesRemaining) / 3;
    const dw = Math.max(1, Math.round(asset.spec.width * scale));
    const dh = Math.max(1, Math.round(asset.spec.height * scale));
    drawSpriteFrame(ctx, asset, time, x, y, dw, dh);
    if (spoilTint > 0) {
      ctx.fillStyle = `rgba(107, 122, 74, ${(spoilTint * 0.55).toFixed(2)})`;
      ctx.fillRect(x, y, dw, dh);
    }
    return;
  }

  ctx.fillStyle =
    spoilTint > 0
      ? mixHex(asset.spec.placeholder.color, '#6B7A4A', spoilTint)
      : asset.spec.placeholder.color;
  ctx.fillRect(x, y, pellet.bitesRemaining, pellet.bitesRemaining);
  if (pellet.bitesRemaining >= 2) {
    ctx.fillStyle = 'rgba(255, 240, 215, 0.28)';
    ctx.fillRect(x, y, 1, 1);
  }
}

function drawAlgaeLayer(ctx: CanvasRenderingContext2D, world: TankVisualWorld): void {
  for (let r = 0; r < ALGAE_ROWS; r++) {
    for (let c = 0; c < ALGAE_COLS; c++) {
      const alpha = world.algaeGrid[r * ALGAE_COLS + c] ?? 0;
      if (alpha <= 0.02) continue;

      const x = JAR_RECT.waterX + c * ALGAE_CELL_SIZE;
      const y = JAR_RECT.waterY + r * ALGAE_CELL_SIZE;

      ctx.fillStyle = `rgba(76, 149, 108, ${(alpha * 0.65).toFixed(2)})`;
      ctx.fillRect(x, y, ALGAE_CELL_SIZE, ALGAE_CELL_SIZE);

      // Pixel dithered specks inside cell
      ctx.fillStyle = `rgba(54, 114, 79, ${(alpha * 0.75).toFixed(2)})`;
      ctx.fillRect(x + 1, y + 1, 2, 2);
      ctx.fillRect(x + 5, y + 4, 2, 2);
    }
  }
}

function drawJarGlassHighlights(ctx: CanvasRenderingContext2D, time: number): void {
  // Subtle left & right glass specular reflections
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.fillRect(JAR_RECT.x + 8, JAR_RECT.y + 12, 3, JAR_RECT.height - 26);
  ctx.fillRect(JAR_RECT.x + 13, JAR_RECT.y + 18, 1, JAR_RECT.height - 40);

  // Soft sunlit shimmer traveling gently down the left glass edge
  const glintY = JAR_RECT.y + 20 + Math.round(((Math.sin(time * 0.9) + 1) / 2) * (JAR_RECT.height - 56));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fillRect(JAR_RECT.x + 8, glintY, 3, 10);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(JAR_RECT.x + JAR_RECT.width - 11, JAR_RECT.y + 16, 2, JAR_RECT.height - 32);

  // Crisp outer glass border
  ctx.strokeStyle = '#6C8489';
  ctx.lineWidth = 1;
  ctx.strokeRect(JAR_RECT.x + 0.5, JAR_RECT.y + 4.5, JAR_RECT.width - 1, JAR_RECT.height - 5);
}

function drawToolCursor(ctx: CanvasRenderingContext2D, opts: RenderOptions): void {
  if (!opts.cursor.inside) return;
  const x = Math.round(opts.cursor.x);
  const y = Math.round(opts.cursor.y);

  if (opts.activeTool === 'scraper') {
    const scraperAsset = spriteLoader.getAsset('tool_algae_scraper');
    const sw = scraperAsset.spec.width;
    const sh = scraperAsset.spec.height;
    const sx = x - Math.floor(sw / 2);
    const sy = y - 2;
    if (scraperAsset.image) {
      drawSpriteFrame(ctx, scraperAsset, 0, sx, sy, sw, sh);
    } else {
      // Tiny pixel squeegee preview using manifest placeholder spec
      ctx.fillStyle = scraperAsset.spec.placeholder.color;
      ctx.fillRect(sx, sy, sw, 3);
      ctx.fillStyle = scraperAsset.spec.placeholder.accentColor ?? '#2F3E46';
      ctx.fillRect(x - 1, sy + 3, 2, Math.max(1, sh - 3));
    }
  } else if (opts.activeTool === 'food') {
    const pelletAsset = spriteLoader.getAsset('item_food_pellet');
    if (pelletAsset.image) {
      drawSpriteFrame(
        ctx,
        pelletAsset,
        0,
        x - 1,
        y - 1,
        pelletAsset.spec.width,
        pelletAsset.spec.height,
      );
    } else {
      ctx.fillStyle = pelletAsset.spec.placeholder.color;
      ctx.fillRect(x - 1, y - 1, pelletAsset.spec.width, pelletAsset.spec.height);
    }
  }
}

export function renderTerrarium(
  ctx: CanvasRenderingContext2D,
  tank: TankState,
  world: TankVisualWorld,
  opts: RenderOptions,
): void {
  ctx.imageSmoothingEnabled = false;

  drawBackdrop(ctx);
  drawJarBack(ctx, tank, world.timeSeconds);

  // Background decor
  for (const d of tank.placedDecor) {
    if (d.layer === 'background') {
      drawDecorItem(ctx, d, world.timeSeconds, opts.selectedDecorId === d.id);
    }
  }

  // Shrimp hover hit-test (only active in Inspect / Collect mode)
  const hoveredShrimp =
    opts.activeTool === 'inspect' && opts.cursor.inside
      ? hitTestShrimp(tank, world, opts.cursor.x, opts.cursor.y)
      : null;

  // Midground decor + pellets + shrimp depth-sorted by Y so shrimp swim behind/in front of decor
  // and settled pellets remain clearly visible on top of midground decor beside grazing shrimp
  type MidgroundDrawEntry =
    | { kind: 'decor'; sortY: number; decor: PlacedDecor }
    | { kind: 'pellet'; sortY: number; pellet: FoodPellet }
    | { kind: 'shrimp'; sortY: number; shrimp: ShrimpEntity; vis: ShrimpVisualState };

  const midgroundEntries: MidgroundDrawEntry[] = [];
  for (const d of tank.placedDecor) {
    if (d.layer === 'midground') {
      const footprint = getDecorFootprint(d.decorId, d.layer);
      midgroundEntries.push({
        kind: 'decor',
        sortY: d.y + footprint.height - 4,
        decor: d,
      });
    }
  }
  for (const p of world.pellets) {
    midgroundEntries.push({
      kind: 'pellet',
      sortY: p.y + p.bitesRemaining + 0.5,
      pellet: p,
    });
  }
  for (const s of tank.shrimp) {
    const vis = world.shrimp.get(s.id);
    if (!vis) continue;
    const shrimpH = s.lifeStage === 'shrimplet' ? 4 : (SHRIMP_BY_ID[s.speciesId]?.height ?? 6);
    midgroundEntries.push({
      kind: 'shrimp',
      sortY: vis.y + shrimpH,
      shrimp: s,
      vis,
    });
  }
  midgroundEntries.sort((a, b) => a.sortY - b.sortY);

  const nowMs = Date.parse(tank.lastSimulatedAt);
  const showFoodBars = opts.activeTool === 'food';

  for (const entry of midgroundEntries) {
    if (entry.kind === 'decor') {
      drawDecorItem(ctx, entry.decor, world.timeSeconds, opts.selectedDecorId === entry.decor.id);
    } else if (entry.kind === 'pellet') {
      drawFoodPellet(ctx, entry.pellet, world.timeSeconds, nowMs);
    } else {
      drawShrimp(
        ctx,
        entry.shrimp,
        entry.vis,
        opts.selectedShrimpId === entry.shrimp.id,
        hoveredShrimp?.id === entry.shrimp.id,
        world.timeSeconds,
        showFoodBars,
      );
    }
  }

  // Food nibble crumbs
  if (world.crumbs.length > 0) {
    const pelletColor = spriteLoader.getAsset('item_food_pellet').spec.placeholder.color;
    ctx.fillStyle = pelletColor;
    for (const c of world.crumbs) {
      ctx.globalAlpha = Math.max(0, Math.min(1, c.life / c.maxLife));
      ctx.fillRect(Math.round(c.x), Math.round(c.y), 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  // Collectibles (Molts / Pearls) — drawn after midground so pearls remain visible & clickable
  for (const item of tank.collectibles) {
    drawCollectible(ctx, item, world.timeSeconds);
  }

  // Bubbles
  for (const b of world.bubbles) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.fillRect(Math.round(b.x), Math.round(b.y), b.radius, b.radius);
  }

  // Surface decor (floating duckweed sits on top of the water column)
  for (const d of tank.placedDecor) {
    if (d.layer === 'surface') {
      drawDecorItem(ctx, d, world.timeSeconds, opts.selectedDecorId === d.id);
    }
  }

  // Glass algae cells
  drawAlgaeLayer(ctx, world);

  // Glass highlights on top
  drawJarGlassHighlights(ctx, world.timeSeconds);

  // Tiny pixel fullness bars over every shrimp while Food tool is active
  if (showFoodBars) {
    for (const s of tank.shrimp) {
      const vis = world.shrimp.get(s.id);
      if (vis) {
        drawShrimpFoodBar(ctx, s, vis);
      }
    }
  }

  // Hovered shrimp name tooltip (Inspect / Collect mode)
  if (hoveredShrimp) {
    const vis = world.shrimp.get(hoveredShrimp.id);
    if (vis) {
      drawShrimpHoverName(ctx, hoveredShrimp, vis);
    }
  }

  // Floating text feedback (crisp 1-bit pixel tags)
  const tagH = PIXEL_FONT_HEIGHT + 4;
  for (const ft of world.floatingTexts) {
    ctx.globalAlpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
    drawPixelTag(ctx, ft.text, ft.x, ft.y - tagH, {
      textColor: ft.color,
      bgColor: '#2F3E46',
      maxWidth: VIRTUAL_WIDTH,
      maxHeight: VIRTUAL_HEIGHT,
    });
  }
  ctx.globalAlpha = 1;

  drawToolCursor(ctx, opts);
}

import {
  DEFAULT_VESSEL_BOUNDS,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
  getConsumableDef,
  getDecorItem,
  getEquipmentDef,
  getHatItem,
  getSpeciesDef,
  getSubstrateDef,
  getVesselDef,
  hasOrangeEyes,
  type EquipmentSlot,
  type HatStyle,
  type ShrimpEntity,
  type TankSnapshot,
  type VesselBounds,
} from '@shrimply/shared';
import { spriteLoader, type LoadedAsset } from '../assets/SpriteLoader';
import { PIXEL_FONT_HEIGHT, drawPixelTag } from './pixelFont';
import { ALGAE_CELL_SIZE, algaeCellKey, computeWaterlineY } from './tankGeometry';

export interface ShrimpVisualPose {
  id: string;
  x: number;
  y: number;
  facing: 'left' | 'right';
  targetX: number;
  targetY: number;
  waitTimer: number;
}

export interface BubbleParticle {
  x: number;
  y: number;
  speed: number;
}

export interface ClickPulse {
  x: number;
  y: number;
  kind: 'feed' | 'scrape';
  ageSec: number;
}

export interface RenderContextState {
  tank: TankSnapshot;
  poses: Map<string, ShrimpVisualPose>;
  bubbles: BubbleParticle[];
  selectedShrimpId: string | null;
  hoveredShrimpId: string | null;
  scrapedAlgaeCells?: ReadonlySet<number>;
  pulses?: readonly ClickPulse[];
  timeSec: number;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return [r, g, b];
}

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function desaturateHexToRgba(hex: string, amount: number, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex);
  const gray = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
  const nr = Math.round(r + (gray - r) * amount);
  const ng = Math.round(g + (gray - g) * amount);
  const nb = Math.round(b + (gray - b) * amount);
  return `rgba(${nr}, ${ng}, ${nb}, ${alpha})`;
}

function drawPlaceholderShape(
  ctx: CanvasRenderingContext2D,
  placeholder: LoadedAsset['spec']['placeholder'],
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const { shape, color, accentColor } = placeholder;
  ctx.fillStyle = color;
  if (shape === 'circle') {
    ctx.fillRect(x + 2, y, Math.max(2, w - 4), h);
    ctx.fillRect(x, y + 2, w, Math.max(2, h - 4));
    if (accentColor) {
      ctx.fillStyle = accentColor;
      ctx.fillRect(x + 3, y + 2, Math.min(3, Math.max(1, w - 6)), 2);
    }
    return;
  }
  if (shape === 'triangle') {
    for (let row = 0; row < h; row++) {
      const inset = Math.floor((row / Math.max(1, h)) * (w / 2));
      ctx.fillRect(Math.round(x + inset), Math.round(y + row), Math.max(1, w - inset * 2), 1);
    }
    return;
  }
  if (shape === 'rounded') {
    ctx.fillRect(x + 1, y, Math.max(1, w - 2), h);
    ctx.fillRect(x, y + 1, w, Math.max(1, h - 2));
    if (accentColor) {
      ctx.fillStyle = accentColor;
      ctx.fillRect(x + 2, y + 1, Math.max(1, w - 4), 1);
    }
    return;
  }
  ctx.fillRect(x, y, w, h);
  if (accentColor) {
    ctx.fillStyle = accentColor;
    ctx.fillRect(x, y + Math.max(0, h - 2), w, Math.min(2, h));
  }
}

function drawSpriteFrame(
  ctx: CanvasRenderingContext2D,
  loaded: LoadedAsset,
  x: number,
  y: number,
  w: number,
  h: number,
  facing: 'left' | 'right',
  timeSec: number,
): void {
  if (!loaded.image) return;
  const frames = Math.max(1, loaded.spec.frames ?? 1);
  const frameIdx = Math.floor(timeSec * 4) % frames;
  const srcW = Math.max(1, Math.floor(loaded.image.width / frames));
  const srcH = loaded.image.height;

  ctx.save();
  if (facing === 'left') {
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    ctx.drawImage(loaded.image, frameIdx * srcW, 0, srcW, srcH, 0, 0, w, h);
  } else {
    ctx.drawImage(loaded.image, frameIdx * srcW, 0, srcW, srcH, x, y, w, h);
  }
  ctx.restore();
}

function getSlotAsset(tank: TankSnapshot, slot: EquipmentSlot) {
  const eq = tank.equipment.find((e) => e.slot === slot);
  if (!eq) return null;
  const def = getEquipmentDef(eq.itemId);
  const loaded = spriteLoader.getAsset(def?.assetKey ?? 'fallback');
  return { def, loaded, w: loaded.spec.width, h: loaded.spec.height };
}

function drawAssetOrPlaceholder(
  ctx: CanvasRenderingContext2D,
  loaded: LoadedAsset,
  x: number,
  y: number,
  w: number,
  h: number,
  drawPlaceholder: () => void,
): void {
  if (loaded.image) {
    ctx.drawImage(loaded.image, x, y, w, h);
  } else {
    drawPlaceholder();
  }
}

export function renderTankCanvas(
  ctx: CanvasRenderingContext2D,
  state: RenderContextState,
): void {
  const {
    tank,
    poses,
    bubbles,
    selectedShrimpId,
    hoveredShrimpId,
    scrapedAlgaeCells,
    pulses,
    timeSec,
  } = state;
  const vessel = getVesselDef(tank.vesselId);
  const b = vessel?.bounds ?? DEFAULT_VESSEL_BOUNDS;

  ctx.imageSmoothingEnabled = false;

  drawRoomAndLight(ctx, tank, b);
  const { waterY, waterH } = drawWaterAndSubstrate(ctx, tank, b);
  drawInstalledHardware(ctx, tank, b, waterY, timeSec);
  drawDecorAndBotanicals(ctx, tank, b);
  drawExuviae(ctx, tank);
  drawPelletsAndBubbles(ctx, tank, bubbles, waterY);

  // Shrimp (Adult, Shrimplet/Zoea, Dead, WROD, Saddled, Berried, Hats)
  const nowMs = Date.now();
  const acclimatingShrimp: ShrimpEntity[] = [];
  let hoveredPair: { shrimp: ShrimpEntity; pose: ShrimpVisualPose } | null = null;
  for (const s of tank.shrimp) {
    if (s.acclimatingUntil && Date.parse(s.acclimatingUntil) > nowMs) {
      acclimatingShrimp.push(s);
      continue;
    }
    const pose = poses.get(s.id);
    if (!pose) continue;
    const isHovered = s.id === hoveredShrimpId;
    if (isHovered) {
      hoveredPair = { shrimp: s, pose };
    }
    drawShrimp(ctx, s, pose, s.id === selectedShrimpId, isHovered, timeSec);
  }

  drawAlgaeAndGlass(ctx, tank, vessel?.assetKey, b, waterY, waterH, scrapedAlgaeCells);
  drawClickPulses(ctx, pulses ?? []);
  if (acclimatingShrimp.length > 0) {
    drawDripCup(ctx, acclimatingShrimp[0]!, b, timeSec);
  }
  if (hoveredPair) {
    drawShrimpHoverTag(ctx, hoveredPair.shrimp, hoveredPair.pose);
  }
}

function drawRoomAndLight(
  ctx: CanvasRenderingContext2D,
  tank: TankSnapshot,
  b: VesselBounds,
): void {
  ctx.fillStyle = '#E8DFCE';
  ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);

  // Rack wooden shelf under tank
  ctx.fillStyle = '#9C7A54';
  ctx.fillRect(0, b.y + b.height, VIRTUAL_WIDTH, 10);
  ctx.fillStyle = '#7F5539';
  ctx.fillRect(0, b.y + b.height + 10, VIRTUAL_WIDTH, VIRTUAL_HEIGHT - (b.y + b.height + 10));

  const lightEq = tank.equipment.find((e) => e.slot === 'light');
  if (!lightEq) return;

  const lightDef = getEquipmentDef(lightEq.itemId);
  const lightAsset = spriteLoader.getAsset(lightDef?.assetKey ?? 'equip_light_led_basic');
  ctx.fillStyle = 'rgba(255, 248, 210, 0.28)';
  ctx.fillRect(b.x + 4, b.y - 8, b.width - 8, b.height + 6);

  if (lightAsset.image) {
    const lw = lightAsset.spec.width;
    const lh = lightAsset.spec.height;
    const lx = Math.round(b.x + (b.width - lw) / 2);
    ctx.drawImage(lightAsset.image, lx, b.y - lh - 3, lw, lh);
  } else {
    const lx = Math.round(b.x + b.width * 0.2);
    const lw = Math.round(b.width * 0.6);
    ctx.fillStyle = lightAsset.spec.placeholder.color;
    ctx.fillRect(lx, b.y - 9, lw, 4);
    ctx.fillStyle = lightAsset.spec.placeholder.accentColor ?? '#FFF3B0';
    ctx.fillRect(Math.round(b.x + b.width * 0.22), b.y - 5, Math.round(b.width * 0.56), 2);
  }
}

function drawWaterAndSubstrate(
  ctx: CanvasRenderingContext2D,
  tank: TankSnapshot,
  b: VesselBounds,
): { waterY: number; waterH: number } {
  ctx.fillStyle = '#F7F4EC';
  ctx.fillRect(b.x, b.y, b.width, b.height);

  const waterY = computeWaterlineY(b, tank.waterVolumePct);
  const waterH = b.substrateY - waterY;

  const tanninStrength = Math.min(0.26, tank.botanicals.length * 0.08);
  const murkiness = Math.max(0, (90 - tank.waterClarity) / 100);
  ctx.fillStyle = '#CBE6EE';
  ctx.fillRect(b.x, waterY, b.width, waterH);

  if (tanninStrength > 0) {
    ctx.fillStyle = `rgba(141, 85, 36, ${tanninStrength})`;
    ctx.fillRect(b.x, waterY, b.width, waterH);
  }
  if (murkiness > 0.05) {
    // Murky green / milky bacterial bloom tint during clarity drops (ammonia/bacterial spikes)
    ctx.fillStyle = `rgba(116, 155, 98, ${Math.min(0.45, murkiness * 0.65)})`;
    ctx.fillRect(b.x, waterY, b.width, waterH);
    ctx.fillStyle = `rgba(236, 242, 232, ${Math.min(0.28, murkiness * 0.42)})`;
    ctx.fillRect(b.x, waterY, b.width, waterH);
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fillRect(b.x + 2, waterY, b.width - 4, 2);

  // Substrate Bed (routed strictly through Asset Registry)
  const sub = getSubstrateDef(tank.substrateId);
  const subAsset = spriteLoader.getAsset(sub?.assetKey ?? 'fallback');
  const subHeight = b.y + b.height - b.substrateY;
  const isExhaustedActive = sub?.type === 'active' && tank.soilBuffering <= 10;
  if (subAsset.image) {
    const tileW = Math.max(1, subAsset.spec.width);
    for (let sx = b.x; sx < b.x + b.width; sx += tileW) {
      const drawW = Math.min(tileW, b.x + b.width - sx);
      ctx.drawImage(subAsset.image, 0, 0, drawW, subAsset.image.height, sx, b.substrateY, drawW, subHeight);
    }
  } else {
    ctx.fillStyle = isExhaustedActive
      ? (subAsset.spec.placeholder.accentColor ?? '#7A7267')
      : subAsset.spec.placeholder.color;
    ctx.fillRect(b.x, b.substrateY, b.width, subHeight);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let gx = b.x + 3; gx < b.x + b.width - 3; gx += 6) {
      for (let gy = b.substrateY + 2; gy < b.y + b.height - 2; gy += 5) {
        const offset = ((gx + gy) % 3) - 1;
        ctx.fillRect(gx + offset, gy, 2, 2);
      }
    }
  }

  return { waterY, waterH };
}

function drawDecorAndBotanicals(
  ctx: CanvasRenderingContext2D,
  tank: TankSnapshot,
  b: VesselBounds,
): void {
  for (const layer of ['background', 'midground', 'surface'] as const) {
    for (const d of tank.decor) {
      if (d.layer !== layer) continue;
      const def = getDecorItem(d.itemId);
      if (!def) continue;
      const loaded = spriteLoader.getAsset(def.assetKey);
      const cx = Math.round(d.x);
      const cy = Math.round(d.y);
      const w = loaded.spec.width;
      const h = loaded.spec.height;
      const halfW = Math.round(w / 2);
      const halfH = Math.round(h / 2);

      ctx.save();
      ctx.translate(cx, cy);
      if (d.flipped) {
        ctx.scale(-1, 1);
      }
      if (loaded.image) {
        ctx.drawImage(loaded.image, -halfW, -halfH, w, h);
      } else {
        drawPlaceholderShape(
          ctx,
          loaded.spec.placeholder,
          -halfW,
          -halfH,
          w,
          h,
        );
      }
      ctx.restore();
    }
  }

  // Active Botanicals (12×6 native pixel bounding box with distinct placeholder shapes)
  tank.botanicals.forEach((bot, idx) => {
    const def = getConsumableDef(bot.itemId);
    if (!def) return;
    const loaded = spriteLoader.getAsset(def.assetKey);
    const w = loaded.spec.width;
    const h = loaded.spec.height;
    const bx = Math.round(b.x + 34 + ((idx * 38) % Math.max(40, b.width - 68)));
    const by = b.substrateY - h;

    if (loaded.image) {
      ctx.drawImage(loaded.image, bx, by, w, h);
    } else {
      const color = loaded.spec.placeholder.color;
      const accent = loaded.spec.placeholder.accentColor ?? color;
      const variant = def.visualVariant;
      if (variant === 'alder_cones') {
        // Cluster of 3 tiny dark cones
        ctx.fillStyle = color;
        ctx.fillRect(bx + 1, by + 2, 3, 4);
        ctx.fillRect(bx + 5, by + 1, 3, 5);
        ctx.fillRect(bx + 9, by + 2, 3, 4);
        ctx.fillStyle = accent;
        ctx.fillRect(bx + 2, by + 3, 1, 2);
        ctx.fillRect(bx + 6, by + 2, 1, 2);
      } else if (variant === 'cholla_wood') {
        // Perforated hollow cholla tube
        ctx.fillStyle = color;
        ctx.fillRect(bx, by + 1, w, h - 1);
        ctx.fillStyle = accent;
        ctx.fillRect(bx + 2, by + 2, 2, 2);
        ctx.fillRect(bx + 6, by + 3, 2, 2);
        ctx.fillRect(bx + 9, by + 2, 2, 2);
      } else {
        // Tapered Catappa leaf with center rib
        ctx.fillStyle = color;
        ctx.fillRect(bx + 2, by + 1, w - 4, h - 1);
        ctx.fillRect(bx, by + 2, w, h - 3);
        ctx.fillStyle = accent;
        ctx.fillRect(bx + 1, by + 3, w - 2, 1);
      }
    }
  });
}

function drawExuviae(ctx: CanvasRenderingContext2D, tank: TankSnapshot): void {
  const exuviaAsset = spriteLoader.getAsset('cue_exuvia');
  const w = exuviaAsset.spec.width;
  const h = exuviaAsset.spec.height;
  for (const exuvia of tank.exuviae ?? []) {
    const x = Math.round(exuvia.x - w / 2);
    const y = Math.round(exuvia.y - h + 1);
    if (exuviaAsset.image) {
      ctx.drawImage(exuviaAsset.image, x, y, w, h);
    } else {
      ctx.fillStyle = exuviaAsset.spec.placeholder.color;
      ctx.fillRect(x + 1, y + 1, w - 2, h - 1);
      ctx.fillStyle = exuviaAsset.spec.placeholder.accentColor ?? '#C9B79C';
      ctx.fillRect(x + 2, y + 2, Math.max(1, w - 5), 1);
    }
  }
}

function drawPelletsAndBubbles(
  ctx: CanvasRenderingContext2D,
  tank: TankSnapshot,
  bubbles: BubbleParticle[],
  waterY: number,
): void {
  for (const p of tank.pellets) {
    const def = getConsumableDef(p.foodItemId);
    const loaded = spriteLoader.getAsset(def?.assetKey ?? 'food_basic_pellet');
    const px = Math.round(p.x);
    const targetY = Math.round(p.y);
    // Use the server-authored simulation timestamp so client clock skew cannot skew the sink animation.
    const ageMs = Math.max(0, Date.parse(tank.lastSimulatedAt) - Date.parse(p.spawnedAt));
    const sinkProgress = Math.min(1, ageMs / 1200);
    const startY = Math.max(waterY + 6, targetY - 36);
    const py = Math.round(startY + (targetY - startY) * sinkProgress);
    const pw = loaded.spec.width;
    const ph = loaded.spec.height;
    if (loaded.image) {
      ctx.drawImage(loaded.image, px - Math.floor(pw / 2), py - Math.floor(ph / 2), pw, ph);
    } else {
      ctx.fillStyle = loaded.spec.placeholder.color;
      ctx.fillRect(px - 2, py - 1, pw, Math.max(2, ph - 2));
      if (loaded.spec.placeholder.accentColor) {
        ctx.fillStyle = loaded.spec.placeholder.accentColor;
        ctx.fillRect(px - 1, py - 1, 2, 1);
      }
    }
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  for (const bub of bubbles) {
    if (bub.y >= waterY + 2) {
      ctx.fillRect(Math.round(bub.x), Math.round(bub.y), 1, 1);
    }
  }
}

function drawAlgaeAndGlass(
  ctx: CanvasRenderingContext2D,
  tank: TankSnapshot,
  vesselAssetKey: string | undefined,
  b: VesselBounds,
  waterY: number,
  waterH: number,
  scrapedAlgaeCells?: ReadonlySet<number>,
): void {
  if (tank.algaeLevel > 8) {
    const cellCount = Math.floor((tank.algaeLevel / 100) * 42);
    const cols = Math.max(1, Math.floor(b.width / ALGAE_CELL_SIZE));
    const rows = Math.max(1, Math.floor(waterH / ALGAE_CELL_SIZE));
    ctx.fillStyle = 'rgba(82, 148, 86, 0.34)';
    for (let i = 0; i < cellCount; i++) {
      const col = (i * 7 + 3) % cols;
      const row = (i * 5 + 1) % rows;
      if (scrapedAlgaeCells?.has(algaeCellKey(col, row))) continue;
      const ax = b.x + col * ALGAE_CELL_SIZE;
      const ay = waterY + row * ALGAE_CELL_SIZE;
      ctx.fillRect(ax + 1, ay + 1, 6, 6);
      ctx.fillRect(ax + 2, ay + 3, 2, 2);
    }
  }

  const vesselAsset = spriteLoader.getAsset(vesselAssetKey ?? 'vessel_tank_5gal');
  if (vesselAsset.image) {
    ctx.drawImage(vesselAsset.image, b.x, b.y, b.width, b.height);
  } else {
    ctx.strokeStyle = vesselAsset.spec.placeholder.accentColor ?? '#2F3E46';
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x, b.y, b.width, b.height);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(b.x + 3, b.y + 4, 2, b.height - 10);
  }
}

const PULSE_DURATION_SEC = 0.5;

function drawClickPulses(
  ctx: CanvasRenderingContext2D,
  pulses: readonly ClickPulse[],
): void {
  for (const pulse of pulses) {
    if (pulse.ageSec >= PULSE_DURATION_SEC) continue;
    const progress = pulse.ageSec / PULSE_DURATION_SEC;
    const radius = 2 + Math.floor(progress * 7);
    const x = Math.round(pulse.x);
    const y = Math.round(pulse.y);
    const color =
      pulse.kind === 'feed'
        ? `rgba(233, 196, 106, ${1 - progress})`
        : `rgba(255, 255, 255, ${0.8 * (1 - progress)})`;
    ctx.fillStyle = color;
    // Cardinal points of an expanding pixel ring.
    ctx.fillRect(x - radius, y, 1, 1);
    ctx.fillRect(x + radius, y, 1, 1);
    ctx.fillRect(x, y - radius, 1, 1);
    ctx.fillRect(x, y + radius, 1, 1);
    if (progress > 0.25) {
      const diag = Math.max(1, Math.round(radius * 0.7));
      ctx.fillRect(x - diag, y - diag, 1, 1);
      ctx.fillRect(x + diag, y - diag, 1, 1);
      ctx.fillRect(x - diag, y + diag, 1, 1);
      ctx.fillRect(x + diag, y + diag, 1, 1);
    }
  }
}

function drawDripCup(
  ctx: CanvasRenderingContext2D,
  firstShrimp: ShrimpEntity,
  b: VesselBounds,
  timeSec: number,
): void {
  const cupAsset = spriteLoader.getAsset('cue_drip_cup');
  const cw = cupAsset.spec.width;
  const ch = cupAsset.spec.height;
  const cupX = b.x + b.width - cw - 6;
  const cupY = b.y + 6;

  if (cupAsset.image) {
    ctx.drawImage(cupAsset.image, cupX, cupY, cw, ch);
  } else {
    ctx.fillStyle = hexToRgba(cupAsset.spec.placeholder.color, 0.85);
    ctx.fillRect(cupX, cupY, cw, ch);
    ctx.strokeStyle = cupAsset.spec.placeholder.accentColor ?? '#0077B6';
    ctx.lineWidth = 1;
    // Offset 1px stroke by 0.5px to keep crisp pixel edges without sub-pixel blur
    ctx.strokeRect(cupX + 0.5, cupY + 0.5, cw - 1, ch - 1);
  }

  // Falling drip drop
  const dripY = cupY - 4 + Math.floor((timeSec * 14) % 10);
  ctx.fillStyle = '#00B4D8';
  ctx.fillRect(cupX + Math.floor(cw / 2), dripY, 2, 3);

  // Mini shrimp inside cup (sliced properly for multi-frame strips)
  const sp = getSpeciesDef(firstShrimp.speciesId);
  const cupShrimpAsset = spriteLoader.getAsset(sp?.assetKey ?? 'fallback');
  const miniW = Math.min(cupShrimpAsset.spec.width, cw - 8);
  const miniH = Math.min(cupShrimpAsset.spec.height, ch - 10);
  const miniX = cupX + Math.floor((cw - miniW) / 2);
  const miniY = cupY + Math.floor((ch - miniH) / 2) + 2;
  if (cupShrimpAsset.image) {
    drawSpriteFrame(ctx, cupShrimpAsset, miniX, miniY, miniW, miniH, 'right', timeSec);
  } else {
    ctx.fillStyle = cupShrimpAsset.spec.placeholder.color;
    ctx.fillRect(miniX, miniY + 1, miniW, Math.max(2, miniH - 2));
  }
}

function drawInstalledHardware(
  ctx: CanvasRenderingContext2D,
  tank: TankSnapshot,
  b: VesselBounds,
  waterY: number,
  timeSec: number,
): void {
  // Filter (back-left corner — distinct silhouettes for Sponge / Dual Sponge / UGF / HOB)
  const filterSlot = getSlotAsset(tank, 'filter');
  if (filterSlot) {
    const { def, loaded, w: fw, h: fh } = filterSlot;
    const fx = b.x + 10;
    const variant = def?.visualVariant;
    const isHob = variant === 'hob';
    const fy = isHob ? b.y - 4 : b.substrateY - fh;
    drawAssetOrPlaceholder(ctx, loaded, fx, fy, fw, fh, () => {
      if (isHob) {
        // Hang-On-Back top box + intake pipe (anchored to the top rim like custom PNGs)
        ctx.fillStyle = loaded.spec.placeholder.color;
        ctx.fillRect(fx, fy, fw, 12);
        ctx.fillStyle = loaded.spec.placeholder.accentColor ?? '#8D99AE';
        ctx.fillRect(fx + 6, b.y + 8, 4, b.substrateY - b.y - 18);
      } else if (variant === 'sponge_dual') {
        // Dual-arm twin sponge cylinders + central uplift tube
        const isMature = tank.isCycled && tank.biofilm >= 45;
        ctx.fillStyle = isMature ? '#4B5842' : loaded.spec.placeholder.color;
        ctx.fillRect(fx, fy + 8, 7, 16);
        ctx.fillRect(fx + 13, fy + 8, 7, 16);
        ctx.fillStyle = loaded.spec.placeholder.accentColor ?? '#81B29A';
        ctx.fillRect(fx + 7, fy + 11, 6, 3);
        ctx.fillRect(fx + 8, fy - 4, 4, 18);
      } else if (variant === 'ugf') {
        // Modular clear acrylic UGF soil box with intake slots + corner uplift
        ctx.fillStyle = loaded.spec.placeholder.color;
        ctx.fillRect(fx, fy + 8, fw, 18);
        ctx.fillStyle = loaded.spec.placeholder.accentColor ?? '#E09F3E';
        ctx.fillRect(fx + 2, fy + 12, fw - 4, 2);
        ctx.fillRect(fx + 2, fy + 16, fw - 4, 2);
        ctx.fillRect(fx + fw - 6, fy - 2, 4, 12);
      } else {
        // Basic single sponge filter (olive biofilm tint when mature)
        const isMature = tank.isCycled && tank.biofilm >= 45;
        ctx.fillStyle = isMature ? '#535D47' : loaded.spec.placeholder.color;
        ctx.fillRect(fx + 1, fy + 8, 14, 16);
        ctx.fillStyle = loaded.spec.placeholder.accentColor ?? '#9A8C98';
        ctx.fillRect(fx + 6, fy - 4, 4, 14);
      }
    });

    const prefilter = getSlotAsset(tank, 'prefilter');
    if (prefilter) {
      const px = fx + 5;
      const py = b.substrateY - prefilter.h - 8;
      drawAssetOrPlaceholder(ctx, prefilter.loaded, px, py, prefilter.w, prefilter.h, () => {
        ctx.fillStyle = prefilter.loaded.spec.placeholder.color;
        ctx.fillRect(px, py, prefilter.w, prefilter.h);
      });
    }
  }

  // Heater (back-right corner — LED glows amber only when actively heating!)
  const heater = getSlotAsset(tank, 'heater');
  if (heater) {
    const hx = b.x + b.width - heater.w - 12;
    const hy = waterY + 12;
    drawAssetOrPlaceholder(ctx, heater.loaded, hx, hy, heater.w, heater.h, () => {
      ctx.fillStyle = heater.loaded.spec.placeholder.color;
      ctx.fillRect(hx, hy, heater.w, heater.h);
      ctx.fillStyle = tank.isHeaterActive ? '#F77F00' : '#495057';
      ctx.fillRect(hx + 1, hy + 4, Math.max(2, heater.w - 2), 2);
    });
  }

  // Cooling Fan / Chiller (top-right rim)
  const cooler = getSlotAsset(tank, 'cooler');
  if (cooler) {
    const cx = b.x + b.width - cooler.w - 12;
    const cy = b.y - Math.min(8, cooler.h);
    drawAssetOrPlaceholder(ctx, cooler.loaded, cx, cy, cooler.w, cooler.h, () => {
      ctx.fillStyle = cooler.loaded.spec.placeholder.color;
      ctx.fillRect(cx, cy, cooler.w, cooler.h);
      ctx.fillStyle =
        Math.floor(timeSec * 8) % 2 === 0
          ? '#90E0EF'
          : (cooler.loaded.spec.placeholder.accentColor ?? '#48CAE4');
      ctx.fillRect(cx + 2, cy + 2, Math.max(4, cooler.w - 4), Math.max(2, cooler.h - 4));
    });
  }

  // Glass Thermometer (left wall)
  const thermo = getSlotAsset(tank, 'thermometer');
  if (thermo) {
    const tx = b.x + 4;
    const ty = waterY + 10;
    drawAssetOrPlaceholder(ctx, thermo.loaded, tx, ty, thermo.w, thermo.h, () => {
      ctx.fillStyle = thermo.loaded.spec.placeholder.color;
      ctx.fillRect(tx, ty, thermo.w, thermo.h);
      ctx.fillStyle = thermo.loaded.spec.placeholder.accentColor ?? '#EF233C';
      ctx.fillRect(
        tx + 1,
        ty + Math.floor(thermo.h * 0.45),
        Math.max(1, thermo.w - 2),
        Math.floor(thermo.h * 0.5),
      );
    });
  }

  // Glass Feeding Dish (center substrate — exact spec width × height = 16×5)
  const dish = getSlotAsset(tank, 'feeding_dish');
  if (dish) {
    const dx = Math.round(b.x + b.width * 0.5 - dish.w / 2);
    const dy = b.substrateY - dish.h;
    drawAssetOrPlaceholder(ctx, dish.loaded, dx, dy, dish.w, dish.h, () => {
      ctx.fillStyle = hexToRgba(dish.loaded.spec.placeholder.color, 0.72);
      ctx.fillRect(dx, dy, dish.w, dish.h);
      ctx.fillStyle = dish.loaded.spec.placeholder.accentColor ?? '#90E0EF';
      ctx.fillRect(dx, dy + dish.h - 1, dish.w, 1);
    });
  }
}

function drawHatPlaceholder(
  ctx: CanvasRenderingContext2D,
  style: HatStyle,
  hx: number,
  hy: number,
  w: number,
  h: number,
  color: string,
  accent: string,
): void {
  ctx.fillStyle = color;
  switch (style) {
    case 'crown':
      ctx.fillRect(hx, hy + h - 2, w, 2);
      ctx.fillRect(hx, hy, 1, h - 1);
      ctx.fillRect(hx + Math.floor(w / 2), hy, 1, h - 1);
      ctx.fillRect(hx + w - 1, hy, 1, h - 1);
      ctx.fillStyle = accent;
      ctx.fillRect(hx + 1, hy + h - 2, w - 2, 1);
      break;
    case 'wizard':
      ctx.fillRect(hx, hy + h - 1, w, 1);
      ctx.fillRect(hx + 1, hy + 1, Math.max(1, w - 2), h - 2);
      ctx.fillRect(hx + Math.floor(w / 2), hy, 1, 2);
      ctx.fillStyle = accent;
      ctx.fillRect(hx + 1, hy + h - 2, Math.max(1, w - 2), 1);
      break;
    case 'top_hat':
      ctx.fillRect(hx, hy + h - 1, w, 1);
      ctx.fillRect(hx + 1, hy, Math.max(2, w - 2), h - 1);
      ctx.fillStyle = accent;
      ctx.fillRect(hx + 1, hy + h - 2, Math.max(2, w - 2), 1);
      break;
    case 'sun_hat':
      ctx.fillRect(hx - 1, hy + h - 1, w + 2, 1);
      ctx.fillRect(hx + 1, hy, Math.max(2, w - 2), h - 1);
      ctx.fillStyle = accent;
      ctx.fillRect(hx + 1, hy + h - 2, Math.max(2, w - 2), 1);
      break;
    case 'leaf_cap':
      ctx.fillRect(hx, hy + 1, w, Math.max(1, h - 1));
      ctx.fillStyle = accent;
      ctx.fillRect(hx + Math.floor(w / 2), hy, 1, h);
      break;
    case 'beret':
      ctx.fillRect(hx, hy + 1, w, Math.max(1, h - 1));
      ctx.fillRect(hx + 1, hy, Math.max(1, w - 2), 1);
      ctx.fillStyle = accent;
      ctx.fillRect(hx + Math.floor(w / 2), hy - 1, 1, 1);
      break;
    case 'beanie':
    default:
      ctx.fillRect(hx, hy, w, h);
      ctx.fillStyle = accent;
      ctx.fillRect(hx, hy + h - 1, w, 1);
      break;
  }
}

function getShrimpDrawMetrics(s: ShrimpEntity, pose: ShrimpVisualPose) {
  const sp = getSpeciesDef(s.speciesId);
  const isBaby = s.lifeStage === 'shrimplet';
  const isZoea = isBaby && sp?.hatchlingType === 'planktonic_zoea';
  const loaded = spriteLoader.getAsset(isZoea ? 'cue_zoea_larva' : (sp?.assetKey ?? 'fallback'));
  // Author-supplied manifest width/height drives the virtual bounding box.
  // Benthic shrimplets scale proportionally from the species asset to ~5×4 px.
  const w =
    isBaby && !isZoea
      ? Math.max(1, Math.round(loaded.spec.width * (5 / 12)))
      : loaded.spec.width;
  const h =
    isBaby && !isZoea
      ? Math.max(1, Math.round(loaded.spec.height * (4 / 8)))
      : loaded.spec.height;
  const drawX = Math.round(pose.x - w / 2);
  const drawY = Math.round(pose.y - h / 2);
  const hat = !isBaby && s.hatId ? getHatItem(s.hatId) : undefined;
  const hatTopOffset = hat
    ? Math.max(0, spriteLoader.getAsset(hat.assetKey).spec.height - 1)
    : 0;
  return { sp, isBaby, isZoea, w, h, drawX, drawY, hat, hatTopOffset, loaded };
}

function drawShrimp(
  ctx: CanvasRenderingContext2D,
  s: ShrimpEntity,
  pose: ShrimpVisualPose,
  isSelected: boolean,
  isHovered: boolean,
  timeSec: number,
): void {
  const { sp, isBaby, isZoea, w, h, drawX, drawY, hat, hatTopOffset, loaded } =
    getShrimpDrawMetrics(s, pose);

  // Dead shrimp (routed through Asset Registry `cue_dead_shrimp`, flipped belly-up silhouette)
  if (s.status === 'dead') {
    const deadAsset = spriteLoader.getAsset('cue_dead_shrimp');
    const deadW = deadAsset.spec.width;
    const deadH = deadAsset.spec.height;
    const deadX = Math.round(pose.x - deadW / 2);
    const deadY = Math.round(pose.y - deadH / 2);
    ctx.save();
    ctx.translate(deadX, deadY + deadH);
    ctx.scale(1, -1);
    if (deadAsset.image) {
      drawSpriteFrame(ctx, deadAsset, 0, 0, deadW, deadH, pose.facing, timeSec);
    } else {
      ctx.fillStyle = deadAsset.spec.placeholder.color;
      ctx.fillRect(0, 2, deadW, Math.max(3, deadH - 3));
      ctx.fillStyle = deadAsset.spec.placeholder.accentColor ?? '#B89B8C';
      ctx.fillRect(2, 4, Math.max(2, deadW - 4), 1);
    }
    ctx.restore();
    if (isHovered || isSelected) {
      drawShrimpBoundingBox(ctx, deadX, deadY, deadW, deadH, 0, isHovered, isSelected);
    }
    return;
  }

  // Planktonic Opae Ula zoea larva (floating pale-pink larva cue)
  if (isZoea) {
    const zoeaAsset = loaded;
    if (zoeaAsset.image) {
      drawSpriteFrame(ctx, zoeaAsset, drawX, drawY, w, h, pose.facing, timeSec);
    } else {
      ctx.fillStyle = hexToRgba(zoeaAsset.spec.placeholder.color, 0.9);
      ctx.fillRect(drawX + 1, drawY, Math.max(1, Math.round(w * 0.4)), h);
      ctx.fillStyle = zoeaAsset.spec.placeholder.accentColor ?? '#FF9EB5';
      ctx.fillRect(drawX + 1, drawY + 1, 1, 1);
    }
    if (isHovered || isSelected) {
      drawShrimpBoundingBox(ctx, drawX, drawY, w, h, 0, isHovered, isSelected);
    }
    return;
  }
  const isStressed = s.status === 'stressed';

  if (loaded.image) {
    ctx.save();
    if (isStressed) {
      ctx.globalAlpha = 0.7;
    }
    drawSpriteFrame(ctx, loaded, drawX, drawY, w, h, pose.facing, timeSec);
    ctx.restore();
  } else {
    const alpha = isStressed ? 0.72 : 0.62 + (s.gradeScore / 100) * 0.38;
    const baseColor = loaded.spec.placeholder.color;
    ctx.fillStyle = isStressed
      ? desaturateHexToRgba(baseColor, 0.65, alpha)
      : hexToRgba(baseColor, alpha);
    ctx.fillRect(drawX, drawY + 1, w, h - 2);

    // Tail fan
    const tailX = pose.facing === 'right' ? drawX - 2 : drawX + w;
    ctx.fillRect(tailX, drawY + 2, 2, Math.max(2, h - 4));

    // Caridina / Sulawesi accent stripe
    if (!isBaby && loaded.spec.placeholder.accentColor) {
      ctx.fillStyle = isStressed
        ? desaturateHexToRgba(loaded.spec.placeholder.accentColor, 0.5, 0.8)
        : loaded.spec.placeholder.accentColor;
      ctx.fillRect(drawX + 4, drawY + 1, 3, h - 2);
    }

    // Eye pixel (luminous Orange Eye if OE/OE!)
    const eyeX = pose.facing === 'right' ? drawX + w - 2 : drawX + 1;
    ctx.fillStyle = hasOrangeEyes(s) ? '#FF9F1C' : '#111111';
    ctx.fillRect(eyeX, drawY + 2, 1, 1);
  }

  if (!isBaby) {
    // Saddled adult female cue
    if (s.isSaddled && !s.isBerried) {
      const saddleAsset = spriteLoader.getAsset('cue_saddle');
      const saddleX = pose.facing === 'right' ? drawX + w - 5 : drawX + 3;
      if (saddleAsset.image) {
        ctx.drawImage(saddleAsset.image, saddleX, drawY + 1, saddleAsset.spec.width, saddleAsset.spec.height);
      } else {
        ctx.fillStyle = saddleAsset.spec.placeholder.color;
        ctx.fillRect(saddleX, drawY + 1, 2, 1);
      }
    }

    // Berried egg clutch (3 tiny animated fanning dots under abdomen)
    if (s.isBerried) {
      const berriedAsset = spriteLoader.getAsset('cue_berried');
      const eggBase = drawX + 3;
      const bounce = Math.floor(timeSec * 4) % 2;
      if (berriedAsset.image) {
        ctx.drawImage(berriedAsset.image, eggBase, drawY + h - 1 + bounce, berriedAsset.spec.width, berriedAsset.spec.height);
      } else {
        ctx.fillStyle = berriedAsset.spec.placeholder.color;
        ctx.fillRect(eggBase, drawY + h - 1 + bounce, 1, 1);
        ctx.fillRect(eggBase + 2, drawY + h - 1 + (1 - bounce), 1, 1);
        ctx.fillRect(eggBase + 4, drawY + h - 1 + bounce, 1, 1);
      }
    }

    // WROD Warning: distinct 1px bright white vertical ring behind carapace
    if (s.status === 'wrod_warning') {
      const wrodAsset = spriteLoader.getAsset('cue_wrod');
      const ringX = pose.facing === 'right' ? drawX + w - 4 : drawX + 3;
      if (wrodAsset.image) {
        ctx.drawImage(wrodAsset.image, ringX, drawY + 1, wrodAsset.spec.width, h - 2);
      } else {
        ctx.fillStyle = wrodAsset.spec.placeholder.color;
        ctx.fillRect(ringX, drawY + 1, 1, h - 2);
      }
    }

    // Optional Cosmetic Shrimp Hat (distinct silhouettes per HatStyle)
    if (hat) {
      const hatAsset = spriteLoader.getAsset(hat.assetKey);
      const hw = hatAsset.spec.width;
      const hh = hatAsset.spec.height;
      const hx = pose.facing === 'right' ? drawX + w - hw : drawX;
      const hy = drawY - hh + 1;
      if (hatAsset.image) {
        drawSpriteFrame(ctx, hatAsset, hx, hy, hw, hh, pose.facing, timeSec);
      } else if (pose.facing === 'left') {
        // Flip placeholder hat horizontally with the shrimp's facing direction.
        ctx.save();
        ctx.translate(hx + hw, hy);
        ctx.scale(-1, 1);
        drawHatPlaceholder(
          ctx,
          hat.style,
          0,
          0,
          hw,
          hh,
          hatAsset.spec.placeholder.color,
          hatAsset.spec.placeholder.accentColor ?? hatAsset.spec.placeholder.color,
        );
        ctx.restore();
      } else {
        drawHatPlaceholder(
          ctx,
          hat.style,
          hx,
          hy,
          hw,
          hh,
          hatAsset.spec.placeholder.color,
          hatAsset.spec.placeholder.accentColor ?? hatAsset.spec.placeholder.color,
        );
      }
    }
  }

  if (isHovered || isSelected) {
    drawShrimpBoundingBox(ctx, drawX, drawY, w, h, hatTopOffset, isHovered, isSelected);
  }
}

function drawShrimpBoundingBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  topOffset: number,
  isHovered: boolean,
  isSelected: boolean,
): void {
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

function drawShrimpHoverTag(
  ctx: CanvasRenderingContext2D,
  s: ShrimpEntity,
  pose: ShrimpVisualPose,
): void {
  const { sp, w, drawX, drawY, hatTopOffset } = getShrimpDrawMetrics(s, pose);

  const name = s.nickname?.trim() || sp?.displayName || s.speciesId;
  const label = s.status === 'dead' ? `${name} (Dead)` : `${name} ${Math.round(s.foodLevel)}%`;
  const tagH = PIXEL_FONT_HEIGHT + 4;

  drawPixelTag(ctx, label, drawX + Math.floor(w / 2), drawY - hatTopOffset - 4 - tagH, {
    textColor: '#F6F1E7',
    bgColor: '#2F3E46',
    maxWidth: VIRTUAL_WIDTH,
    maxHeight: VIRTUAL_HEIGHT,
  });
}

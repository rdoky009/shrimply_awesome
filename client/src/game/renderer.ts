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
  type ShrimpEntity,
  type TankSnapshot,
  type VesselBounds,
} from '@shrimply/shared';
import { spriteLoader, type LoadedAsset } from '../assets/SpriteLoader';
import { SHRIMPLET_PLACEHOLDER_MASK } from '../assets/assetPlaceholders';
import {
  desaturateHexToRgba,
  drawPlaceholderMask,
  drawPlaceholderMaskTiled,
  hexToRgba,
} from '../assets/placeholderRenderer';
import { PIXEL_FONT_HEIGHT, drawPixelTag } from './pixelFont';
import type { ShrimpBehaviorMode } from './shrimpBehavior';
import { ALGAE_CELL_SIZE, algaeCellKey, computeWaterlineY } from './tankGeometry';

export interface ShrimpVisualPose {
  id: string;
  x: number;
  y: number;
  facing: 'left' | 'right';
  targetX: number;
  targetY: number;
  waitTimer: number;
  mode: ShrimpBehaviorMode;
  modeTimer: number;
  phase: number;
}

export interface BubbleParticle {
  x: number;
  y: number;
  speed: number;
}

export type CanvasEffectKind = 'feed' | 'scrape' | 'ripple' | 'net' | 'pour';

export interface ClickPulse {
  x: number;
  y: number;
  kind: CanvasEffectKind;
  ageSec: number;
}

export const PULSE_BASE_DURATION_SEC = 0.5;
export const POUR_EFFECT_DURATION_SEC = 1.5;

export function getCanvasEffectDurationSec(kind: CanvasEffectKind): number {
  return kind === 'pour' ? POUR_EFFECT_DURATION_SEC : PULSE_BASE_DURATION_SEC;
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
  drawCanvasEffects(ctx, b, waterY, pulses ?? [], timeSec);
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
  const shelfY = b.y + b.height;

  // Warm wall backdrop with a soft top light band and faint pixel speckle.
  ctx.fillStyle = '#EFE7D6';
  ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
  ctx.fillStyle = 'rgba(255, 252, 244, 0.65)';
  ctx.fillRect(0, 0, VIRTUAL_WIDTH, 14);
  ctx.fillStyle = 'rgba(47, 62, 70, 0.05)';
  for (let py = 16; py < shelfY - 4; py += 18) {
    const offset = (Math.floor(py / 18) % 2) * 12;
    for (let px = 10 + offset; px < VIRTUAL_WIDTH - 6; px += 24) {
      ctx.fillRect(px, py, 2, 2);
    }
  }

  // Wooden rack shelf under the tank
  ctx.fillStyle = '#6E4F35';
  ctx.fillRect(0, shelfY + 12, VIRTUAL_WIDTH, VIRTUAL_HEIGHT - (shelfY + 12));
  ctx.fillStyle = '#88613F';
  ctx.fillRect(0, shelfY + 6, VIRTUAL_WIDTH, 6);
  ctx.fillStyle = '#B48A60';
  ctx.fillRect(0, shelfY, VIRTUAL_WIDTH, 6);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(0, shelfY, VIRTUAL_WIDTH, 1);
  ctx.fillStyle = 'rgba(31, 42, 48, 0.16)';
  ctx.fillRect(b.x - 3, shelfY + 2, b.width + 6, 2);

  const lightEq = tank.equipment.find((e) => e.slot === 'light');
  if (!lightEq) return;

  const lightDef = getEquipmentDef(lightEq.itemId);
  const lightAsset = spriteLoader.getAsset(lightDef?.assetKey ?? 'equip_light_led_basic');
  ctx.fillStyle = 'rgba(255, 248, 210, 0.22)';
  ctx.fillRect(b.x + 4, b.y - 8, b.width - 8, b.height + 6);

  if (lightAsset.image) {
    const lw = lightAsset.spec.width;
    const lh = lightAsset.spec.height;
    const lx = Math.round(b.x + (b.width - lw) / 2);
    ctx.drawImage(lightAsset.image, lx, b.y - lh - 3, lw, lh);
  } else {
    const lx = Math.round(b.x + b.width * 0.2);
    const lw = Math.round(b.width * 0.6);
    if (!drawPlaceholderMaskTiled(ctx, lightAsset.spec.placeholder, lx, b.y - 9, lw, 6)) {
      ctx.fillStyle = lightAsset.spec.placeholder.color;
      ctx.fillRect(lx, b.y - 9, lw, 4);
    }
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

  // Layered water depth bands keep the pixel look while adding depth.
  ctx.fillStyle = '#D6ECF2';
  ctx.fillRect(b.x, waterY, b.width, waterH);
  if (waterH > 0) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fillRect(b.x, waterY, b.width, Math.min(8, Math.max(2, Math.floor(waterH * 0.08))));
    ctx.fillStyle = 'rgba(88, 148, 168, 0.12)';
    ctx.fillRect(b.x, waterY + Math.floor(waterH * 0.45), b.width, waterH - Math.floor(waterH * 0.45));
    ctx.fillStyle = 'rgba(47, 94, 112, 0.13)';
    ctx.fillRect(b.x, waterY + Math.floor(waterH * 0.78), b.width, waterH - Math.floor(waterH * 0.78));
  }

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
    const exhaustedColor = subAsset.spec.placeholder.accentColor ?? '#7A7267';
    const drewTile = drawPlaceholderMaskTiled(
      ctx,
      subAsset.spec.placeholder,
      b.x,
      b.substrateY,
      b.width,
      subHeight,
      isExhaustedActive
        ? { baseColor: exhaustedColor, accentColor: exhaustedColor }
        : undefined,
    );
    if (!drewTile) {
      ctx.fillStyle = isExhaustedActive ? exhaustedColor : subAsset.spec.placeholder.color;
      ctx.fillRect(b.x, b.substrateY, b.width, subHeight);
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
      } else if (!drawPlaceholderMask(ctx, loaded.spec.placeholder, -halfW, -halfH)) {
        ctx.fillStyle = loaded.spec.placeholder.color;
        ctx.fillRect(-halfW, -halfH, w, h);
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
    } else if (!drawPlaceholderMask(ctx, loaded.spec.placeholder, bx, by)) {
      ctx.fillStyle = loaded.spec.placeholder.color;
      ctx.fillRect(bx, by, w, h);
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
    } else if (!drawPlaceholderMask(ctx, exuviaAsset.spec.placeholder, x, y, { alpha: 0.82 })) {
      ctx.fillStyle = exuviaAsset.spec.placeholder.color;
      ctx.fillRect(x + 1, y + 1, w - 2, h - 1);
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
    const drawPX = px - Math.floor(pw / 2);
    const drawPY = py - Math.floor(ph / 2);
    if (loaded.image) {
      ctx.drawImage(loaded.image, drawPX, drawPY, pw, ph);
    } else if (!drawPlaceholderMask(ctx, loaded.spec.placeholder, drawPX, drawPY)) {
      ctx.fillStyle = loaded.spec.placeholder.color;
      ctx.fillRect(px - 2, py - 1, pw, Math.max(2, ph - 2));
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
    const accent = vesselAsset.spec.placeholder.accentColor ?? '#2F3E46';
    if (vesselAssetKey === 'vessel_brackish_jar') {
      // Rounded ecosphere jar: lid, stepped shoulders, glass body, base.
      ctx.fillStyle = accent;
      ctx.fillRect(b.x + Math.round(b.width / 2) - 5, b.y, 10, 3);
      ctx.fillRect(b.x + Math.round(b.width / 2) - 10, b.y + 3, 20, 4);
      ctx.fillRect(b.x + Math.round(b.width / 2) - 14, b.y + 7, 28, 2);
      ctx.fillRect(b.x + 5, b.y + 9, 4, 5);
      ctx.fillRect(b.x + b.width - 9, b.y + 9, 4, 5);
      ctx.fillRect(b.x + 2, b.y + 14, 3, 5);
      ctx.fillRect(b.x + b.width - 5, b.y + 14, 3, 5);
      ctx.fillRect(b.x, b.y + 19, 2, b.height - 25);
      ctx.fillRect(b.x + b.width - 2, b.y + 19, 2, b.height - 25);
      ctx.fillRect(b.x + 2, b.y + b.height - 6, b.width - 4, 6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.fillRect(b.x + 6, b.y + 14, 1, Math.max(4, waterH - 20));
      ctx.fillRect(b.x + 8, b.y + 16, 2, 2);
    } else {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x + 1, b.y + 1, b.width - 2, b.height - 2);
      // Glass glance highlight down the left edge and a crisp top rim.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.fillRect(b.x + 3, b.y + 5, 1, Math.max(4, waterH - 8));
      ctx.fillRect(b.x + 5, b.y + 5, 2, 2);
      ctx.fillStyle = accent;
      ctx.fillRect(b.x + 2, b.y + b.height - 5, b.width - 4, 3);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.fillRect(b.x + 3, b.y + 3, b.width - 6, 1);
    }
  }
}

function drawPixelRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  progress: number,
): void {
  ctx.fillRect(x - radius, y, 1, 1);
  ctx.fillRect(x + radius, y, 1, 1);
  ctx.fillRect(x, y - radius, 1, 1);
  ctx.fillRect(x, y + radius, 1, 1);
  if (progress > 0.2) {
    const diag = Math.max(1, Math.round(radius * 0.7));
    ctx.fillRect(x - diag, y - diag, 1, 1);
    ctx.fillRect(x + diag, y - diag, 1, 1);
    ctx.fillRect(x - diag, y + diag, 1, 1);
    ctx.fillRect(x + diag, y + diag, 1, 1);
  }
  if (progress > 0.55 && radius > 4) {
    const inner = Math.max(2, radius - 3);
    ctx.fillRect(x - inner, y - 1, 1, 1);
    ctx.fillRect(x + inner, y - 1, 1, 1);
    ctx.fillRect(x - inner, y + 1, 1, 1);
    ctx.fillRect(x + inner, y + 1, 1, 1);
  }
}

function drawCanvasEffects(
  ctx: CanvasRenderingContext2D,
  b: VesselBounds,
  waterY: number,
  pulses: readonly ClickPulse[],
  timeSec: number,
): void {
  for (const pulse of pulses) {
    const duration = getCanvasEffectDurationSec(pulse.kind);
    if (pulse.ageSec >= duration) continue;
    const progress = pulse.ageSec / duration;

    if (pulse.kind === 'pour') {
      const fade = progress > 0.78 ? Math.max(0, (1 - progress) / 0.22) : 1;
      const streamX = Math.round(b.x + b.width * 0.64);
      const topY = Math.round(b.y - 4);
      const bottomY = Math.round(waterY + 4);
      const wave = Math.floor(timeSec * 24) % 2;
      ctx.fillStyle = `rgba(126, 200, 227, ${0.78 * fade})`;
      for (let y = topY; y < bottomY; y += 3) {
        const phase = (Math.floor((y + timeSec * 60) / 3) + wave) % 3;
        if (phase !== 1) {
          ctx.fillRect(streamX + (phase === 0 ? -1 : 1), y, 2, 2);
        }
      }
      ctx.fillRect(streamX - 1, topY, 4, 2);
      const splashRadius = 2 + Math.floor(progress * 9);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.65 * fade})`;
      ctx.fillRect(streamX - splashRadius, Math.round(waterY), 2, 1);
      ctx.fillRect(streamX + splashRadius, Math.round(waterY), 2, 1);
      ctx.fillRect(
        streamX,
        Math.round(waterY) - Math.max(1, Math.floor(progress * 3)),
        2,
        1,
      );
      continue;
    }

    const x = Math.round(pulse.x);
    const y = Math.round(pulse.y);
    const radius = (pulse.kind === 'net' ? 3 : 2) + Math.floor(progress * 8);

    if (pulse.kind === 'scrape') {
      ctx.fillStyle = `rgba(216, 243, 220, ${0.85 * (1 - progress)})`;
      drawPixelRing(ctx, x, y, radius, progress);
      ctx.fillStyle = `rgba(82, 183, 136, ${0.9 * (1 - progress)})`;
      for (let i = 0; i < 4; i += 1) {
        const dir = i % 2 === 0 ? -1 : 1;
        const cx = x + dir * (2 + Math.floor(progress * 8) + i * 2);
        const cy = y + Math.floor(progress * 9) + (i % 2);
        ctx.fillRect(Math.round(cx), Math.round(cy), 2, 1);
      }
      continue;
    }

    if (pulse.kind === 'net') {
      ctx.fillStyle = `rgba(255, 248, 210, ${0.95 * (1 - progress)})`;
      drawPixelRing(ctx, x, y, radius + 1, progress);
      if (radius > 3) {
        ctx.fillStyle = `rgba(233, 196, 106, ${0.8 * (1 - progress)})`;
        drawPixelRing(ctx, x, y, radius - 2, progress);
      }
      continue;
    }

    ctx.fillStyle =
      pulse.kind === 'feed'
        ? `rgba(233, 196, 106, ${1 - progress})`
        : `rgba(126, 200, 227, ${0.85 * (1 - progress)})`;
    drawPixelRing(ctx, x, y, radius, progress);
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
  } else if (!drawPlaceholderMask(ctx, cupAsset.spec.placeholder, cupX, cupY, { alpha: 0.92 })) {
    ctx.fillStyle = hexToRgba(cupAsset.spec.placeholder.color, 0.85);
    ctx.fillRect(cupX, cupY, cw, ch);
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
  } else if (!drawPlaceholderMask(ctx, cupShrimpAsset.spec.placeholder, miniX, miniY)) {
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
      const ph = loaded.spec.placeholder;
      if (isHob && ph.mask) {
        // Hang-on-back box from the mask, with an intake pipe reaching down the tank wall.
        drawPlaceholderMask(ctx, { ...ph, mask: ph.mask.slice(0, 12) }, fx, fy);
        const pipeX = fx + 7;
        const pipeTop = fy + 12;
        const pipeH = Math.max(6, b.substrateY - pipeTop - 8);
        ctx.fillStyle = ph.accentColor ?? '#8D99AE';
        ctx.fillRect(pipeX, pipeTop, 4, pipeH);
        ctx.fillStyle = '#5C677D';
        ctx.fillRect(pipeX + 1, pipeTop, 1, pipeH - 6);
        ctx.fillStyle = ph.accentColor ?? '#8D99AE';
        ctx.fillRect(pipeX - 1, pipeTop + pipeH - 6, 6, 6);
        return;
      }
      const isMature = tank.isCycled && tank.biofilm >= 45;
      const matureTint = variant === 'sponge_dual' ? '#4B5842' : '#535D47';
      const opts =
        (variant === 'sponge' || variant === 'sponge_dual') && isMature
          ? { baseColor: matureTint }
          : undefined;
      if (!drawPlaceholderMask(ctx, ph, fx, fy, opts)) {
        ctx.fillStyle = ph.color;
        ctx.fillRect(fx, fy, fw, fh);
      }
    });

    const prefilter = getSlotAsset(tank, 'prefilter');
    if (prefilter) {
      const px = fx + 5;
      const py = b.substrateY - prefilter.h - 8;
      drawAssetOrPlaceholder(ctx, prefilter.loaded, px, py, prefilter.w, prefilter.h, () => {
        if (!drawPlaceholderMask(ctx, prefilter.loaded.spec.placeholder, px, py)) {
          ctx.fillStyle = prefilter.loaded.spec.placeholder.color;
          ctx.fillRect(px, py, prefilter.w, prefilter.h);
        }
      });
    }
  }

  // Heater (back-right corner — pilot LED glows amber only when actively heating!)
  const heater = getSlotAsset(tank, 'heater');
  if (heater) {
    const hx = b.x + b.width - heater.w - 12;
    const hy = waterY + 12;
    drawAssetOrPlaceholder(ctx, heater.loaded, hx, hy, heater.w, heater.h, () => {
      const ph = heater.loaded.spec.placeholder;
      if (!drawPlaceholderMask(ctx, ph, hx, hy)) {
        ctx.fillStyle = ph.color;
        ctx.fillRect(hx, hy, heater.w, heater.h);
      }
      ctx.fillStyle = tank.isHeaterActive ? '#F77F00' : '#495057';
      ctx.fillRect(hx + 2, hy, Math.max(1, heater.w - 4), 2);
    });
  }

  // Cooling Fan / Chiller (top-right rim)
  const cooler = getSlotAsset(tank, 'cooler');
  if (cooler) {
    const cx = b.x + b.width - cooler.w - 12;
    const cy = b.y - Math.min(8, cooler.h);
    drawAssetOrPlaceholder(ctx, cooler.loaded, cx, cy, cooler.w, cooler.h, () => {
      const ph = cooler.loaded.spec.placeholder;
      const isFan = cooler.def?.itemId === 'cooler_fan';
      const spinColor = Math.floor(timeSec * 8) % 2 === 0 ? '#90E0EF' : undefined;
      const opts = isFan && spinColor ? { accentColor: spinColor } : undefined;
      if (!drawPlaceholderMask(ctx, ph, cx, cy, opts)) {
        ctx.fillStyle = ph.color;
        ctx.fillRect(cx, cy, cooler.w, cooler.h);
      }
    });
  }

  // Glass Thermometer (left wall)
  const thermo = getSlotAsset(tank, 'thermometer');
  if (thermo) {
    const tx = b.x + 4;
    const ty = waterY + 10;
    drawAssetOrPlaceholder(ctx, thermo.loaded, tx, ty, thermo.w, thermo.h, () => {
      if (!drawPlaceholderMask(ctx, thermo.loaded.spec.placeholder, tx, ty)) {
        ctx.fillStyle = thermo.loaded.spec.placeholder.color;
        ctx.fillRect(tx, ty, thermo.w, thermo.h);
      }
    });
  }

  // Glass Feeding Dish (center substrate — exact spec width × height = 16×5)
  const dish = getSlotAsset(tank, 'feeding_dish');
  if (dish) {
    const dx = Math.round(b.x + b.width * 0.5 - dish.w / 2);
    const dy = b.substrateY - dish.h;
    drawAssetOrPlaceholder(ctx, dish.loaded, dx, dy, dish.w, dish.h, () => {
      if (!drawPlaceholderMask(ctx, dish.loaded.spec.placeholder, dx, dy, { alpha: 0.85 })) {
        ctx.fillStyle = hexToRgba(dish.loaded.spec.placeholder.color, 0.72);
        ctx.fillRect(dx, dy, dish.w, dish.h);
      }
    });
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
  const metrics = getShrimpDrawMetrics(s, pose);
  const { sp, isBaby, isZoea, w, h, drawX, hat, hatTopOffset, loaded } = metrics;
  const grazeBob =
    pose.mode === 'graze' ? Math.floor(timeSec * 3 + pose.phase) % 2 : 0;
  const drawY = metrics.drawY + grazeBob;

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
    } else if (
      !drawPlaceholderMask(ctx, deadAsset.spec.placeholder, 0, 0, {
        flipX: pose.facing === 'left',
      })
    ) {
      ctx.fillStyle = deadAsset.spec.placeholder.color;
      ctx.fillRect(0, 2, deadW, Math.max(3, deadH - 3));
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
    } else if (
      !drawPlaceholderMask(ctx, zoeaAsset.spec.placeholder, drawX, drawY, {
        flipX: pose.facing === 'left',
        alpha: 0.9,
      })
    ) {
      ctx.fillStyle = hexToRgba(zoeaAsset.spec.placeholder.color, 0.9);
      ctx.fillRect(drawX + 1, drawY, Math.max(1, Math.round(w * 0.4)), h);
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
    const eyeColor = hasOrangeEyes(s) ? '#FF9F1C' : '#111111';
    const facingLeft = pose.facing === 'left';
    const maskSource = isBaby
      ? {
          width: 5,
          height: 4,
          color: loaded.spec.placeholder.color,
          accentColor: loaded.spec.placeholder.accentColor,
          mask: SHRIMPLET_PLACEHOLDER_MASK,
        }
      : loaded.spec.placeholder;
    const drewMask = drawPlaceholderMask(ctx, maskSource, drawX, drawY, {
      flipX: facingLeft,
      alpha,
      desaturate: isStressed ? 0.65 : 0,
      eyeColor,
    });
    if (!drewMask) {
      ctx.fillStyle = isStressed
        ? desaturateHexToRgba(baseColor, 0.65, alpha)
        : hexToRgba(baseColor, alpha);
      ctx.fillRect(drawX, drawY + 1, w, h - 2);
    }

    // Resting antenna flick tells (placeholder mask only; custom sprites animate via frames)
    if (!isBaby && pose.mode === 'rest') {
      const flick = Math.floor(timeSec * 2 + pose.phase) % 2;
      const antennaX = facingLeft ? drawX + 2 : drawX + 9;
      ctx.fillStyle = isStressed
        ? desaturateHexToRgba(baseColor, 0.65, 0.7)
        : hexToRgba(baseColor, 0.9);
      ctx.fillRect(antennaX, drawY - 1 - flick, 1, 1);
    }
  }

  if (!isBaby) {
    // Saddled adult female cue
    if (s.isSaddled && !s.isBerried) {
      const saddleAsset = spriteLoader.getAsset('cue_saddle');
      const saddleX = pose.facing === 'right' ? drawX + w - 5 : drawX + 3;
      if (saddleAsset.image) {
        ctx.drawImage(saddleAsset.image, saddleX, drawY + 1, saddleAsset.spec.width, saddleAsset.spec.height);
      } else if (!drawPlaceholderMask(ctx, saddleAsset.spec.placeholder, saddleX, drawY + 1)) {
        ctx.fillStyle = saddleAsset.spec.placeholder.color;
        ctx.fillRect(saddleX, drawY + 1, 2, 1);
      }
    }

    // Berried egg clutch (3 tiny animated fanning eggs under abdomen)
    if (s.isBerried) {
      const berriedAsset = spriteLoader.getAsset('cue_berried');
      const eggBase = drawX + 3;
      const bounce = Math.floor(timeSec * 6) % 2;
      if (berriedAsset.image) {
        ctx.drawImage(berriedAsset.image, eggBase, drawY + h - 1 + bounce, berriedAsset.spec.width, berriedAsset.spec.height);
      } else if (
        !drawPlaceholderMask(ctx, berriedAsset.spec.placeholder, eggBase, drawY + h - 2 + bounce)
      ) {
        ctx.fillStyle = berriedAsset.spec.placeholder.color;
        ctx.fillRect(eggBase, drawY + h - 1 + bounce, 1, 1);
      }
    }

    // WROD Warning: distinct bright white vertical ring behind carapace
    if (s.status === 'wrod_warning') {
      const wrodAsset = spriteLoader.getAsset('cue_wrod');
      const ringX = pose.facing === 'right' ? drawX + w - 4 : drawX + 3;
      if (wrodAsset.image) {
        ctx.drawImage(wrodAsset.image, ringX, drawY + 1, wrodAsset.spec.width, h - 2);
      } else if (!drawPlaceholderMask(ctx, wrodAsset.spec.placeholder, ringX, drawY + 1)) {
        ctx.fillStyle = wrodAsset.spec.placeholder.color;
        ctx.fillRect(ringX, drawY + 1, 1, h - 2);
      }
    }

    // Optional Cosmetic Shrimp Hat (Placeholder Sprite masks flip with facing)
    if (hat) {
      const hatAsset = spriteLoader.getAsset(hat.assetKey);
      const hw = hatAsset.spec.width;
      const hh = hatAsset.spec.height;
      const hx = pose.facing === 'right' ? drawX + w - hw : drawX;
      const hy = drawY - hh + 1;
      if (hatAsset.image) {
        drawSpriteFrame(ctx, hatAsset, hx, hy, hw, hh, pose.facing, timeSec);
      } else if (
        !drawPlaceholderMask(ctx, hatAsset.spec.placeholder, hx, hy, {
          flipX: pose.facing === 'left',
        })
      ) {
        ctx.fillStyle = hatAsset.spec.placeholder.color;
        ctx.fillRect(hx, hy, hw, hh);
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

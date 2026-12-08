import {
  DECOR_BY_ID,
  HAT_BY_ID,
  TANK_WATER_BOUNDS,
  clampDecorPosition,
  getDecorFootprint,
  type DecorLayer,
  type PlacedDecor,
  type ShrimpEntity,
  type TankCollectible,
  type TankState,
} from '@shrimply/shared';

export const VIRTUAL_WIDTH = 320;
export const VIRTUAL_HEIGHT = 200;

/** Virtual pixel bounds for the centered glass terrarium jar. */
export const JAR_RECT = {
  x: 70,
  y: 28,
  width: 180,
  height: 136,
  waterHeight: 108,
  ...TANK_WATER_BOUNDS,
} as const;

export const ALGAE_CELL_SIZE = 8;
export const ALGAE_COLS = Math.floor(JAR_RECT.waterWidth / ALGAE_CELL_SIZE);
export const ALGAE_ROWS = Math.floor((JAR_RECT.waterHeight + 8) / ALGAE_CELL_SIZE);

export type ShrimpActivity = 'swimming' | 'grazing' | 'idle';

export interface ShrimpVisualState {
  id: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facing: 'left' | 'right';
  activity: ShrimpActivity;
  animPhase: number;
  pauseTimer: number;
  hopOffset: number;
  hopVel: number;
  sparkleTimer: number;
}

export interface FoodPellet {
  id: string;
  x: number;
  y: number;
  size: number; // 3 down to 1 as grazed
  settled: boolean;
}

export interface WaterBubble {
  x: number;
  y: number;
  vy: number;
  radius: number;
  wobblePhase: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number; // seconds remaining
  maxLife: number;
}

export interface TankVisualWorld {
  shrimp: Map<string, ShrimpVisualState>;
  pellets: FoodPellet[];
  bubbles: WaterBubble[];
  floatingTexts: FloatingText[];
  /** Grid of algae opacity [0..1] per 8x8 cell over the jar glass. */
  algaeGrid: number[];
  /** Accumulated scraped algae waiting to be flushed to simulation. */
  pendingAlgaeScrape: number;
  /** True while the user is actively dragging the algae scraper across the glass. */
  isScraping: boolean;
  timeSeconds: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** Deterministic-ish growth order from glass edges inward so algae looks organic. */
const ALGAE_CELL_PRIORITY: number[] = (() => {
  const cells: { idx: number; score: number }[] = [];
  for (let r = 0; r < ALGAE_ROWS; r++) {
    for (let c = 0; c < ALGAE_COLS; c++) {
      const idx = r * ALGAE_COLS + c;
      const edgeDistX = Math.min(c, ALGAE_COLS - 1 - c) / (ALGAE_COLS / 2);
      const edgeDistY = Math.min(r, ALGAE_ROWS - 1 - r) / (ALGAE_ROWS / 2);
      const edgeDist = Math.min(edgeDistX, edgeDistY);
      // Deterministic hash jitter so edges grow organically
      const hash = Math.sin(idx * 12.9898 + 78.233) * 43758.5453;
      const jitter = (hash - Math.floor(hash)) * 0.45;
      cells.push({ idx, score: edgeDist + jitter });
    }
  }
  cells.sort((a, b) => a.score - b.score);
  return cells.map((c) => c.idx);
})();

export function createTankVisualWorld(tank: TankState): TankVisualWorld {
  const world: TankVisualWorld = {
    shrimp: new Map(),
    pellets: [],
    bubbles: [],
    floatingTexts: [],
    algaeGrid: new Array<number>(ALGAE_COLS * ALGAE_ROWS).fill(0),
    pendingAlgaeScrape: 0,
    isScraping: false,
    timeSeconds: 0,
  };

  syncVisualWorldWithTank(world, tank);
  syncAlgaeGridToLevel(world, tank.stats.algaeLevel);
  return world;
}

export function syncVisualWorldWithTank(world: TankVisualWorld, tank: TankState): void {
  const activeIds = new Set<string>();

  for (const s of tank.shrimp) {
    activeIds.add(s.id);
    if (!world.shrimp.has(s.id)) {
      const x = clamp(
        s.x || randRange(JAR_RECT.waterX + 12, JAR_RECT.waterX + JAR_RECT.waterWidth - 16),
        JAR_RECT.waterX + 8,
        JAR_RECT.waterX + JAR_RECT.waterWidth - 14,
      );
      const y = clamp(
        s.y || randRange(JAR_RECT.waterY + 24, JAR_RECT.substrateY - 8),
        JAR_RECT.waterY + 10,
        JAR_RECT.substrateY - 6,
      );
      world.shrimp.set(s.id, {
        id: s.id,
        x,
        y,
        targetX: x,
        targetY: y,
        facing: s.facing,
        activity: 'idle',
        animPhase: randRange(0, 10),
        pauseTimer: randRange(0.2, 1.5),
        hopOffset: 0,
        hopVel: 0,
        sparkleTimer: randRange(1, 4),
      });
    }
  }

  for (const existingId of world.shrimp.keys()) {
    if (!activeIds.has(existingId)) {
      world.shrimp.delete(existingId);
    }
  }
}

export function syncAlgaeGridToLevel(world: TankVisualWorld, algaeLevel: number): void {
  const totalCells = ALGAE_COLS * ALGAE_ROWS;
  // Below 5 algae, glass looks crystal clear
  const normalized = clamp((algaeLevel - 5) / 95, 0, 1);
  const targetFilled = Math.round(normalized * totalCells);

  let currentFilled = 0;
  for (let i = 0; i < totalCells; i++) {
    if ((world.algaeGrid[i] ?? 0) > 0) {
      currentFilled++;
    }
  }

  if (targetFilled > currentFilled) {
    let toAdd = targetFilled - currentFilled;
    for (let i = 0; i < totalCells && toAdd > 0; i++) {
      const cellIdx = ALGAE_CELL_PRIORITY[i] ?? 0;
      if ((world.algaeGrid[cellIdx] ?? 0) <= 0) {
        const intensity = clamp(0.35 + (1 - i / Math.max(1, targetFilled)) * 0.55, 0.25, 0.9);
        world.algaeGrid[cellIdx] = intensity;
        toAdd--;
      }
    }
  } else if (targetFilled < currentFilled) {
    let toRemove = currentFilled - targetFilled;
    for (let i = totalCells - 1; i >= 0 && toRemove > 0; i--) {
      const cellIdx = ALGAE_CELL_PRIORITY[i] ?? 0;
      if ((world.algaeGrid[cellIdx] ?? 0) > 0) {
        world.algaeGrid[cellIdx] = 0;
        toRemove--;
      }
    }
  }
}

/** Reconciles the visual algae grid with simulation/server state unless the player is actively scraping. */
export function reconcileAlgaeGrid(world: TankVisualWorld, serverAlgaeLevel: number): void {
  if (world.isScraping) return;
  const effectiveAlgae = Math.max(0, serverAlgaeLevel - world.pendingAlgaeScrape);
  syncAlgaeGridToLevel(world, effectiveAlgae);
}

export function spawnFoodPellets(world: TankVisualWorld, clickX: number): void {
  const clampedX = clamp(
    clickX,
    JAR_RECT.waterX + 8,
    JAR_RECT.waterX + JAR_RECT.waterWidth - 8,
  );
  const count = 4;
  for (let i = 0; i < count; i++) {
    world.pellets.push({
      id: `pellet_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      x: clamp(
        clampedX + randRange(-12, 12),
        JAR_RECT.waterX + 6,
        JAR_RECT.waterX + JAR_RECT.waterWidth - 6,
      ),
      y: JAR_RECT.waterY + randRange(1, 6),
      size: 3,
      settled: false,
    });
  }
}

export function spawnWaterBubbles(world: TankVisualWorld, count = 18): void {
  for (let i = 0; i < count; i++) {
    world.bubbles.push({
      x: randRange(JAR_RECT.waterX + 10, JAR_RECT.waterX + JAR_RECT.waterWidth - 10),
      y: randRange(JAR_RECT.waterY + 12, JAR_RECT.substrateY - 6),
      vy: randRange(18, 36),
      radius: Math.random() > 0.6 ? 2 : 1,
      wobblePhase: randRange(0, Math.PI * 2),
    });
  }
}

export function addFloatingText(
  world: TankVisualWorld,
  x: number,
  y: number,
  text: string,
  color = '#F2CC8F',
): void {
  world.floatingTexts.push({
    x,
    y,
    text,
    color,
    life: 1.4,
    maxLife: 1.4,
  });
}

export function tapGlass(world: TankVisualWorld, tank: TankState): void {
  for (const s of tank.shrimp) {
    if (s.mood !== 'sulking') {
      const vis = world.shrimp.get(s.id);
      if (vis) {
        vis.hopVel = -28 - Math.random() * 14;
      }
    }
  }
}

export function isInsideJar(vx: number, vy: number): boolean {
  return (
    vx >= JAR_RECT.waterX &&
    vx <= JAR_RECT.waterX + JAR_RECT.waterWidth &&
    vy >= JAR_RECT.waterY - 6 &&
    vy <= JAR_RECT.substrateY + 8
  );
}

const DECOR_HIT_LAYERS: readonly DecorLayer[] = ['surface', 'midground', 'background'];

export function hitTestDecor(tank: TankState, vx: number, vy: number): PlacedDecor | null {
  for (const layer of DECOR_HIT_LAYERS) {
    for (let i = tank.placedDecor.length - 1; i >= 0; i--) {
      const d = tank.placedDecor[i]!;
      if (d.layer !== layer) continue;
      const { width: w, height: h } = getDecorFootprint(d.decorId, d.layer);
      if (vx >= d.x - 2 && vx <= d.x + w + 2 && vy >= d.y - 2 && vy <= d.y + h + 2) {
        return d;
      }
    }
  }
  return null;
}

export function hitTestCollectible(tank: TankState, vx: number, vy: number): TankCollectible | null {
  for (const c of tank.collectibles) {
    if (vx >= c.x - 4 && vx <= c.x + 9 && vy >= c.y - 4 && vy <= c.y + 9) {
      return c;
    }
  }
  return null;
}

export function clampDecorDragPosition(
  decorId: string,
  vx: number,
  vy: number,
): { x: number; y: number } {
  const footprint = getDecorFootprint(decorId);
  return clampDecorPosition(footprint, vx - footprint.width / 2, vy - footprint.height / 2);
}

export function getDefaultDecorPlacement(decorId: string): { x: number; y: number } | null {
  const def = DECOR_BY_ID[decorId];
  if (!def) return null;
  const randSpan = Math.max(0, JAR_RECT.waterWidth - def.width - 40);
  const rawX = JAR_RECT.waterX + 20 + Math.random() * randSpan;
  const rawY = def.layer === 'surface' ? JAR_RECT.waterY - 1 : JAR_RECT.substrateY - def.height + 1;
  return clampDecorPosition(def, rawX, rawY);
}

export function hitTestShrimp(
  tank: TankState,
  world: TankVisualWorld,
  vx: number,
  vy: number,
): ShrimpEntity | null {
  for (const s of tank.shrimp) {
    const vis = world.shrimp.get(s.id);
    if (!vis) continue;
    const hatH = s.hatId ? (HAT_BY_ID[s.hatId]?.height ?? 0) : 0;
    const sy = vis.y + vis.hopOffset;
    if (vx >= vis.x - 3 && vx <= vis.x + 14 && vy >= sy - 3 - hatH && vy <= sy + 10) {
      return s;
    }
  }
  return null;
}

/**
 * Scrubs algae cells within a small squeegee radius around virtual (vx, vy).
 * Returns the amount of algaeLevel (0..100 scale) scrubbed in this stroke.
 */
export function scrubAlgaeAt(world: TankVisualWorld, vx: number, vy: number): number {
  const relX = vx - JAR_RECT.waterX;
  const relY = vy - JAR_RECT.waterY;
  const centerCol = Math.floor(relX / ALGAE_CELL_SIZE);
  const centerRow = Math.floor(relY / ALGAE_CELL_SIZE);

  let clearedCellCount = 0;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const r = centerRow + dr;
      const c = centerCol + dc;
      if (r < 0 || r >= ALGAE_ROWS || c < 0 || c >= ALGAE_COLS) continue;
      const idx = r * ALGAE_COLS + c;
      const current = world.algaeGrid[idx] ?? 0;
      if (current > 0) {
        world.algaeGrid[idx] = 0;
        clearedCellCount += 1;
      }
    }
  }

  if (clearedCellCount <= 0) return 0;

  const totalCells = ALGAE_COLS * ALGAE_ROWS;
  let remainingFilled = 0;
  for (let i = 0; i < totalCells; i++) {
    if ((world.algaeGrid[i] ?? 0) > 0) {
      remainingFilled++;
    }
  }

  // Exact inverse of syncAlgaeGridToLevel: 95 algae units span all totalCells,
  // plus clear the 5-unit crystal-clear floor once the last visible cell is scrubbed.
  const scrapedAmount = (clearedCellCount / totalCells) * 95 + (remainingFilled === 0 ? 5 : 0);
  world.pendingAlgaeScrape += scrapedAmount;
  return scrapedAmount;
}

function pickNextTarget(
  shrimp: ShrimpEntity,
  tank: TankState,
  world: TankVisualWorld,
): { x: number; y: number } {
  // Sulking shrimp retreat near hiding spots or bottom corners
  if (shrimp.mood === 'sulking') {
    const hides = tank.placedDecor.filter((d) => DECOR_BY_ID[d.decorId]?.isHidingSpot);
    if (hides.length > 0) {
      const hide = hides[Math.floor(Math.random() * hides.length)]!;
      return {
        x: clamp(hide.x + randRange(-8, 12), JAR_RECT.waterX + 6, JAR_RECT.waterX + JAR_RECT.waterWidth - 14),
        y: clamp(hide.y + randRange(-4, 6), JAR_RECT.waterY + 14, JAR_RECT.substrateY - 6),
      };
    }
    return {
      x: Math.random() > 0.5 ? JAR_RECT.waterX + 12 : JAR_RECT.waterX + JAR_RECT.waterWidth - 22,
      y: JAR_RECT.substrateY - randRange(6, 12),
    };
  }

  // Steer toward active food pellets if any exist
  if (world.pellets.length > 0 && Math.random() < 0.7) {
    const pellet = world.pellets[Math.floor(Math.random() * world.pellets.length)]!;
    return {
      x: clamp(pellet.x - 4, JAR_RECT.waterX + 6, JAR_RECT.waterX + JAR_RECT.waterWidth - 14),
      y: clamp(pellet.y - 3, JAR_RECT.waterY + 12, JAR_RECT.substrateY - 6),
    };
  }

  // Otherwise swim or graze cozy spots around the jar
  const preferBottom = Math.random() < 0.65;
  return {
    x: randRange(JAR_RECT.waterX + 10, JAR_RECT.waterX + JAR_RECT.waterWidth - 18),
    y: preferBottom
      ? randRange(JAR_RECT.substrateY - 22, JAR_RECT.substrateY - 6)
      : randRange(JAR_RECT.waterY + 18, JAR_RECT.substrateY - 24),
  };
}

export function stepVisualWorld(world: TankVisualWorld, tank: TankState, dt: number): void {
  const clampedDt = Math.min(dt, 0.1);
  world.timeSeconds += clampedDt;

  // 1. Update sinking food pellets
  for (const pellet of world.pellets) {
    if (!pellet.settled) {
      pellet.y += 16 * clampedDt;
      if (pellet.y >= JAR_RECT.substrateY - pellet.size) {
        pellet.y = JAR_RECT.substrateY - pellet.size;
        pellet.settled = true;
      }
    }
  }

  // 2. Update bubbles
  for (let i = world.bubbles.length - 1; i >= 0; i--) {
    const b = world.bubbles[i]!;
    b.y -= b.vy * clampedDt;
    b.wobblePhase += clampedDt * 5;
    b.x += Math.sin(b.wobblePhase) * 6 * clampedDt;
    if (b.y <= JAR_RECT.waterY + 2) {
      world.bubbles.splice(i, 1);
    }
  }

  // 3. Update floating texts
  for (let i = world.floatingTexts.length - 1; i >= 0; i--) {
    const ft = world.floatingTexts[i]!;
    ft.y -= 12 * clampedDt;
    ft.life -= clampedDt;
    if (ft.life <= 0) {
      world.floatingTexts.splice(i, 1);
    }
  }

  // 4. Update shrimp AI
  for (const s of tank.shrimp) {
    const vis = world.shrimp.get(s.id);
    if (!vis) continue;

    // Hop physics
    if (vis.hopOffset < 0 || vis.hopVel !== 0) {
      vis.hopOffset += vis.hopVel * clampedDt;
      vis.hopVel += 120 * clampedDt;
      if (vis.hopOffset >= 0) {
        vis.hopOffset = 0;
        vis.hopVel = 0;
      }
    }

    // Sparkle timer for thriving shrimp
    if (s.mood === 'thriving') {
      vis.sparkleTimer -= clampedDt;
      if (vis.sparkleTimer <= -0.35) {
        vis.sparkleTimer = randRange(2.2, 5.0);
      }
    }

    // Advance animation phase
    vis.animPhase += clampedDt * (vis.activity === 'swimming' ? 6.5 : vis.activity === 'grazing' ? 5.0 : 2.0);

    if (vis.pauseTimer > 0) {
      vis.pauseTimer -= clampedDt;
      continue;
    }

    const dx = vis.targetX - vis.x;
    const dy = vis.targetY - vis.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 2.5) {
      // Check if grazing a nearby pellet or near substrate/moss
      let grazed = false;
      for (let i = world.pellets.length - 1; i >= 0; i--) {
        const p = world.pellets[i]!;
        if (Math.hypot(p.x - (vis.x + 5), p.y - (vis.y + 3)) < 10) {
          p.size -= 1;
          grazed = true;
          if (p.size <= 0) {
            world.pellets.splice(i, 1);
          }
          break;
        }
      }

      const nearBottom = vis.y >= JAR_RECT.substrateY - 16;
      vis.activity = s.mood === 'sulking' ? 'idle' : grazed || nearBottom ? 'grazing' : 'idle';

      const next = pickNextTarget(s, tank, world);
      vis.targetX = next.x;
      vis.targetY = next.y;
      vis.pauseTimer =
        s.mood === 'sulking'
          ? randRange(2.0, 4.5)
          : s.lifeStage === 'shrimplet'
            ? randRange(0.2, 0.8)
            : randRange(0.6, 2.2);
    } else {
      vis.activity = 'swimming';
      const baseSpeed =
        s.mood === 'sulking' ? 7 : s.lifeStage === 'shrimplet' ? 22 : s.mood === 'thriving' ? 18 : 13;
      const step = Math.min(dist, baseSpeed * clampedDt);
      vis.x += (dx / dist) * step;
      vis.y += (dy / dist) * step;
      if (Math.abs(dx) > 0.5) {
        vis.facing = dx >= 0 ? 'right' : 'left';
      }
    }
  }
}

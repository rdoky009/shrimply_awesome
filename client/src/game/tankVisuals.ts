import {
  DECOR_BY_ID,
  HAT_BY_ID,
  SHRIMP_BY_ID,
  SIM_CONFIG,
  TANK_WATER_BOUNDS,
  clampDecorPosition,
  getDecorFootprint,
  getPelletAgeSeconds,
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
  targetPelletId: string | null;
  grazeTimer: number;
}

export interface FoodPellet {
  id: string;
  x: number;
  y: number;
  bitesRemaining: number;
  settled: boolean;
  spawnedAt: string;
}

export interface PelletBiteEvent {
  pelletId: string;
  shrimpId: string;
}

export interface FoodCrumb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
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
  crumbs: FoodCrumb[];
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
    crumbs: [],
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
        targetPelletId: null,
        grazeTimer: 0,
      });
    }
  }

  for (const existingId of world.shrimp.keys()) {
    if (!activeIds.has(existingId)) {
      world.shrimp.delete(existingId);
    }
  }

  // Sync visual pellets with persisted TankState.pellets while preserving smooth sinking
  const existingPellets = new Map(world.pellets.map((p) => [p.id, p]));
  const activePelletIds = new Set<string>();
  const nowMs = Date.parse(tank.lastSimulatedAt);
  const nextPellets: FoodPellet[] = [];
  let hadNewPellet = false;

  for (const p of tank.pellets) {
    if (p.bitesRemaining <= 0) continue;
    activePelletIds.add(p.id);
    const existing = existingPellets.get(p.id);
    const floorY = JAR_RECT.substrateY - p.bitesRemaining;

    if (existing) {
      existing.x = p.x;
      existing.bitesRemaining = p.bitesRemaining;
      existing.spawnedAt = p.spawnedAt;
      if (existing.settled) {
        existing.y = floorY;
      }
      nextPellets.push(existing);
    } else {
      hadNewPellet = true;
      const ageSec = getPelletAgeSeconds(p, nowMs);
      const initialY = Math.min(floorY, p.y + ageSec * 16);
      nextPellets.push({
        id: p.id,
        x: p.x,
        y: initialY,
        bitesRemaining: p.bitesRemaining,
        settled: initialY >= floorY,
        spawnedAt: p.spawnedAt,
      });
    }
  }

  world.pellets = nextPellets;

  for (const vis of world.shrimp.values()) {
    if (vis.targetPelletId !== null && !activePelletIds.has(vis.targetPelletId)) {
      vis.targetPelletId = null;
      vis.grazeTimer = 0;
    }
  }

  if (hadNewPellet) {
    // Alert idle/wandering hungry shrimp so they promptly notice and swim toward new food
    for (const s of tank.shrimp) {
      if (s.foodLevel >= SIM_CONFIG.SHRIMP_HUNGRY_THRESHOLD) continue;
      const vis = world.shrimp.get(s.id);
      if (vis && !vis.targetPelletId) {
        vis.pauseTimer = Math.min(vis.pauseTimer, randRange(0.05, 0.3));
        vis.targetX = vis.x;
        vis.targetY = vis.y;
      }
    }
  }
}

export function remapVisualPelletId(
  world: TankVisualWorld,
  oldId: string,
  newId: string,
): void {
  if (oldId === newId) return;
  for (const p of world.pellets) {
    if (p.id === oldId) {
      p.id = newId;
    }
  }
  for (const vis of world.shrimp.values()) {
    if (vis.targetPelletId === oldId) {
      vis.targetPelletId = newId;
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

export function clearTransientCrumbs(world: TankVisualWorld): void {
  world.crumbs.length = 0;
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

function getShrimpSize(shrimp: ShrimpEntity): { width: number; height: number } {
  if (shrimp.lifeStage === 'shrimplet') {
    return { width: 5, height: 4 };
  }
  const species = SHRIMP_BY_ID[shrimp.speciesId];
  return {
    width: species?.width ?? 8,
    height: species?.height ?? 6,
  };
}

function getPelletApproachPosition(
  pellet: FoodPellet,
  shrimpX: number,
  shrimpW: number,
  shrimpH: number,
): { x: number; y: number } {
  const minX = JAR_RECT.waterX + 3;
  const maxX = JAR_RECT.waterX + JAR_RECT.waterWidth - shrimpW - 3;
  const leftSideX = pellet.x - shrimpW - 1;
  const rightSideX = pellet.x + pellet.bitesRemaining + 1;

  const canStandLeft = leftSideX >= minX;
  const canStandRight = rightSideX <= maxX;

  let targetX: number;
  if (canStandLeft && canStandRight) {
    const shrimpCenterX = shrimpX + shrimpW / 2;
    const pelletCenterX = pellet.x + pellet.bitesRemaining / 2;
    targetX = shrimpCenterX <= pelletCenterX ? leftSideX : rightSideX;
  } else if (canStandLeft) {
    targetX = leftSideX;
  } else if (canStandRight) {
    targetX = rightSideX;
  } else {
    targetX = clamp(pellet.x - shrimpW / 2, minX, maxX);
  }

  const targetY = clamp(
    pellet.y + pellet.bitesRemaining - shrimpH,
    JAR_RECT.waterY + 12,
    JAR_RECT.substrateY - shrimpH,
  );
  return { x: targetX, y: targetY };
}

function pickTargetPellet(
  shrimp: ShrimpEntity,
  vis: ShrimpVisualState,
  world: TankVisualWorld,
): FoodPellet | null {
  if (shrimp.foodLevel >= SIM_CONFIG.SHRIMP_HUNGRY_THRESHOLD) return null;
  const ediblePellets = world.pellets.filter((p) => p.bitesRemaining > 0);
  if (ediblePellets.length === 0) return null;

  let candidates: FoodPellet[] = ediblePellets;
  if (shrimp.mood === 'sulking') {
    const settled = ediblePellets.filter((p) => p.settled);
    if (settled.length > 0) {
      candidates = settled;
    } else if (Math.random() >= 0.6) {
      return null;
    }
  }

  let bestPellet: FoodPellet | null = null;
  let bestScore = Infinity;

  for (const pellet of candidates) {
    let assignedCount = 0;
    for (const other of world.shrimp.values()) {
      if (other.id !== vis.id && other.targetPelletId === pellet.id) {
        assignedCount++;
      }
    }
    const dist = Math.hypot(pellet.x - vis.x, pellet.y - vis.y);
    const score = dist + assignedCount * 45;
    if (score < bestScore) {
      bestScore = score;
      bestPellet = pellet;
    }
  }

  return bestPellet;
}

function spawnFoodCrumbs(world: TankVisualWorld, x: number, y: number): void {
  const count = Math.random() < 0.5 ? 2 : 3;
  for (let i = 0; i < count; i++) {
    const maxLife = randRange(0.25, 0.45);
    world.crumbs.push({
      x: x + randRange(-1, 1),
      y: y + randRange(-1, 0),
      vx: randRange(-14, 14),
      vy: randRange(-24, -10),
      life: maxLife,
      maxLife,
    });
  }
}

function pickNextTarget(
  shrimp: ShrimpEntity,
  tank: TankState,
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

  // Otherwise swim or graze cozy spots around the jar
  const preferBottom = Math.random() < 0.65;
  return {
    x: randRange(JAR_RECT.waterX + 10, JAR_RECT.waterX + JAR_RECT.waterWidth - 18),
    y: preferBottom
      ? randRange(JAR_RECT.substrateY - 22, JAR_RECT.substrateY - 6)
      : randRange(JAR_RECT.waterY + 18, JAR_RECT.substrateY - 24),
  };
}

function pickIdlePause(shrimp: ShrimpEntity): number {
  if (shrimp.mood === 'sulking') return randRange(2.0, 4.5);
  if (shrimp.lifeStage === 'shrimplet') return randRange(0.2, 0.8);
  return randRange(0.6, 2.2);
}

export function stepVisualWorld(
  world: TankVisualWorld,
  tank: TankState,
  dt: number,
): PelletBiteEvent[] {
  const clampedDt = Math.min(dt, 0.1);
  world.timeSeconds += clampedDt;
  const bites: PelletBiteEvent[] = [];

  // 1. Update sinking food pellets (and keep settled pellets flush on substrate as they shrink)
  for (const pellet of world.pellets) {
    const floorY = JAR_RECT.substrateY - pellet.bitesRemaining;
    if (!pellet.settled) {
      pellet.y += 16 * clampedDt;
      if (pellet.y >= floorY) {
        pellet.y = floorY;
        pellet.settled = true;
      }
    } else if (pellet.y < floorY) {
      pellet.y = floorY;
    }
  }

  // 2. Update food nibble crumbs
  for (let i = world.crumbs.length - 1; i >= 0; i--) {
    const c = world.crumbs[i]!;
    c.x += c.vx * clampedDt;
    c.y += c.vy * clampedDt;
    c.vy += 55 * clampedDt;
    c.life -= clampedDt;
    if (c.life <= 0) {
      world.crumbs.splice(i, 1);
    }
  }

  // 3. Update bubbles
  for (let i = world.bubbles.length - 1; i >= 0; i--) {
    const b = world.bubbles[i]!;
    b.y -= b.vy * clampedDt;
    b.wobblePhase += clampedDt * 5;
    b.x += Math.sin(b.wobblePhase) * 6 * clampedDt;
    if (b.y <= JAR_RECT.waterY + 2) {
      world.bubbles.splice(i, 1);
    }
  }

  // 4. Update floating texts
  for (let i = world.floatingTexts.length - 1; i >= 0; i--) {
    const ft = world.floatingTexts[i]!;
    ft.y -= 12 * clampedDt;
    ft.life -= clampedDt;
    if (ft.life <= 0) {
      world.floatingTexts.splice(i, 1);
    }
  }

  // 5. Update shrimp AI
  for (const s of tank.shrimp) {
    const vis = world.shrimp.get(s.id);
    if (!vis) continue;

    const { width: shrimpW, height: shrimpH } = getShrimpSize(s);
    const baseSpeed =
      s.mood === 'sulking' ? 7 : s.lifeStage === 'shrimplet' ? 22 : s.mood === 'thriving' ? 18 : 13;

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

    // Resolve actively targeted food pellet
    let targetedPellet = vis.targetPelletId
      ? (world.pellets.find((p) => p.id === vis.targetPelletId) ?? null)
      : null;

    if (targetedPellet && (s.foodLevel >= SIM_CONFIG.MAX_SHRIMP_FOOD_LEVEL || targetedPellet.bitesRemaining <= 0)) {
      targetedPellet = null;
      vis.targetPelletId = null;
      vis.grazeTimer = 0;
    }

    if (vis.targetPelletId !== null && !targetedPellet) {
      vis.targetPelletId = null;
      vis.grazeTimer = 0;
      if (world.pellets.length > 0 && s.foodLevel < SIM_CONFIG.SHRIMP_HUNGRY_THRESHOLD) {
        vis.pauseTimer = randRange(0.1, 0.3);
        vis.targetX = vis.x;
        vis.targetY = vis.y;
      }
    }

    if (targetedPellet) {
      const approach = getPelletApproachPosition(targetedPellet, vis.x, shrimpW, shrimpH);
      vis.targetX = approach.x;
      vis.targetY = approach.y;

      if (vis.pauseTimer > 0) {
        vis.pauseTimer -= clampedDt;
        continue;
      }

      const dx = vis.targetX - vis.x;
      const dy = vis.targetY - vis.y;
      const dist = Math.hypot(dx, dy);
      const arriveRadius = vis.activity === 'grazing' ? 4.5 : 2.5;

      if (dist <= arriveRadius) {
        if (dist > 0.25) {
          const followStep = Math.min(dist, baseSpeed * clampedDt);
          vis.x += (dx / dist) * followStep;
          vis.y += (dy / dist) * followStep;
        }
        vis.activity = 'grazing';
        const pelletCenterX = targetedPellet.x + targetedPellet.bitesRemaining / 2;
        const shrimpCenterX = vis.x + shrimpW / 2;
        vis.facing = pelletCenterX >= shrimpCenterX ? 'right' : 'left';

        vis.grazeTimer -= clampedDt;
        if (vis.grazeTimer <= 0) {
          targetedPellet.bitesRemaining -= 1;
          if (targetedPellet.settled && targetedPellet.bitesRemaining > 0) {
            targetedPellet.y = JAR_RECT.substrateY - targetedPellet.bitesRemaining;
          }
          bites.push({ pelletId: targetedPellet.id, shrimpId: s.id });
          spawnFoodCrumbs(
            world,
            targetedPellet.x + Math.max(1, targetedPellet.bitesRemaining) / 2,
            targetedPellet.y,
          );

          const projectedFood = Math.min(
            SIM_CONFIG.MAX_SHRIMP_FOOD_LEVEL,
            s.foodLevel + SIM_CONFIG.PELLET_FOOD_PER_BITE,
          );
          if (targetedPellet.bitesRemaining <= 0) {
            const idx = world.pellets.indexOf(targetedPellet);
            if (idx !== -1) {
              world.pellets.splice(idx, 1);
            }
            vis.targetPelletId = null;
            vis.grazeTimer = 0;
            vis.targetX = vis.x;
            vis.targetY = vis.y;
            vis.pauseTimer =
              world.pellets.length > 0 && projectedFood < SIM_CONFIG.SHRIMP_HUNGRY_THRESHOLD
                ? randRange(0.15, 0.4)
                : pickIdlePause(s);
          } else if (projectedFood >= SIM_CONFIG.MAX_SHRIMP_FOOD_LEVEL) {
            // Shrimp is now full mid-pellet: leave remaining bites for other hungry shrimp
            vis.targetPelletId = null;
            vis.grazeTimer = 0;
            vis.targetX = vis.x;
            vis.targetY = vis.y;
            vis.pauseTimer = pickIdlePause(s);
          } else {
            vis.grazeTimer =
              s.mood === 'sulking'
                ? randRange(0.9, 1.3)
                : s.lifeStage === 'shrimplet'
                  ? randRange(0.45, 0.7)
                  : randRange(0.55, 0.85);
          }
        }
      } else {
        vis.activity = 'swimming';
        const swimSpeed = s.mood === 'sulking' ? baseSpeed : baseSpeed * 1.25;
        const step = Math.min(dist, swimSpeed * clampedDt);
        vis.x += (dx / dist) * step;
        vis.y += (dy / dist) * step;
        if (Math.abs(dx) > 0.5) {
          vis.facing = dx >= 0 ? 'right' : 'left';
        }
        vis.grazeTimer = randRange(0.2, 0.4);
      }
      continue;
    }

    if (vis.pauseTimer > 0) {
      vis.pauseTimer -= clampedDt;
      continue;
    }

    const dx = vis.targetX - vis.x;
    const dy = vis.targetY - vis.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 2.5) {
      const chosenPellet = pickTargetPellet(s, vis, world);
      if (chosenPellet) {
        vis.targetPelletId = chosenPellet.id;
        vis.grazeTimer = randRange(0.2, 0.4);
        vis.pauseTimer = randRange(0.05, 0.25);
        continue;
      }

      const nearBottom = vis.y >= JAR_RECT.substrateY - 16;
      vis.activity = s.mood === 'sulking' ? 'idle' : nearBottom ? 'grazing' : 'idle';

      const next = pickNextTarget(s, tank);
      vis.targetX = next.x;
      vis.targetY = next.y;
      vis.pauseTimer = pickIdlePause(s);
    } else {
      vis.activity = 'swimming';
      const step = Math.min(dist, baseSpeed * clampedDt);
      vis.x += (dx / dist) * step;
      vis.y += (dy / dist) * step;
      if (Math.abs(dx) > 0.5) {
        vis.facing = dx >= 0 ? 'right' : 'left';
      }
    }
  }

  return bites;
}

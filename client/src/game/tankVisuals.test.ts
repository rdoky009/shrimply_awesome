import { describe, expect, it } from 'vitest';
import {
  applyPlayerAction,
  createStarterTank,
  simulateElapsedTime,
  type TankState,
} from '@shrimply/shared';
import {
  JAR_RECT,
  createTankVisualWorld,
  stepVisualWorld,
  syncVisualWorldWithTank,
} from './tankVisuals';

const BASE_TIME = '2026-01-01T00:00:00.000Z';

function createTestTank(): TankState {
  return createStarterTank({
    id: 'test_tank',
    name: 'Test Jar',
    nowIso: BASE_TIME,
  });
}

function dropPellet(tank: TankState, x: number, id?: string): TankState {
  return applyPlayerAction(tank, { type: 'FEED', x, pelletId: id }, BASE_TIME).state;
}

function stepAndApplyBites(
  world: ReturnType<typeof createTankVisualWorld>,
  tank: TankState,
  dt: number,
): { tank: TankState; biteCount: number } {
  const bites = stepVisualWorld(world, tank, dt);
  const nowIso = new Date(Date.parse(BASE_TIME) + Math.round(world.timeSeconds * 1000)).toISOString();
  let nextTank = tank;
  for (const bite of bites) {
    nextTank = applyPlayerAction(
      nextTank,
      { type: 'EAT_PELLET', pelletId: bite.pelletId, shrimpId: bite.shrimpId },
      nowIso,
    ).state;
  }
  if (bites.length > 0) {
    syncVisualWorldWithTank(world, nextTank);
  }
  return { tank: nextTank, biteCount: bites.length };
}

describe('tankVisuals food pellet consumption', () => {
  it('tracks, shrinks, spawns crumbs, and consumes dropped pellets for hungry shrimp', () => {
    let tank = createTestTank();
    const world = createTankVisualWorld(tank);

    tank = dropPellet(tank, JAR_RECT.waterX + JAR_RECT.waterWidth / 2, 'p1');
    tank = dropPellet(tank, JAR_RECT.waterX + JAR_RECT.waterWidth / 2 + 12, 'p2');
    syncVisualWorldWithTank(world, tank);
    expect(world.pellets).toHaveLength(2);

    let sawShrunkPellet = false;
    let sawCrumbs = false;
    let totalBites = 0;
    const dt = 1 / 30;
    for (let i = 0; i < 30 * 15; i++) {
      const res = stepAndApplyBites(world, tank, dt);
      tank = res.tank;
      totalBites += res.biteCount;
      if (world.pellets.some((p) => p.bitesRemaining < 3)) {
        sawShrunkPellet = true;
      }
      if (world.crumbs.length > 0) {
        sawCrumbs = true;
      }
      if (tank.pellets.length === 0) {
        break;
      }
    }

    expect(sawShrunkPellet).toBe(true);
    expect(sawCrumbs).toBe(true);
    expect(totalBites).toBe(6);
    expect(tank.pellets).toHaveLength(0);
    expect(world.pellets).toHaveLength(0);
  });

  it('ignores pellets when all shrimp are full (>= 85%)', () => {
    let tank = createTestTank();
    for (const s of tank.shrimp) {
      s.foodLevel = 90;
    }
    const world = createTankVisualWorld(tank);

    tank = dropPellet(tank, JAR_RECT.waterX + 80, 'p_full');
    syncVisualWorldWithTank(world, tank);
    expect(world.pellets).toHaveLength(1);

    let totalBites = 0;
    const dt = 1 / 30;
    for (let i = 0; i < 30 * 10; i++) {
      const res = stepAndApplyBites(world, tank, dt);
      tank = res.tank;
      totalBites += res.biteCount;
    }

    expect(totalBites).toBe(0);
    expect(tank.pellets).toHaveLength(1);
    expect(tank.pellets[0]!.bitesRemaining).toBe(3);
  });

  it('stops mid-pellet when a shrimp hits 100%, leaving remaining bites for another hungry shrimp', () => {
    let tank = createTestTank();
    tank.shrimp[0]!.foodLevel = 80; // needs 2 bites to hit 100
    tank.shrimp[1]!.foodLevel = 50; // hungry, will finish the 3rd bite
    tank.shrimp[2]!.foodLevel = 95; // full, ignores pellet
    const world = createTankVisualWorld(tank);

    tank = dropPellet(tank, JAR_RECT.waterX + 80, 'p_share');
    syncVisualWorldWithTank(world, tank);

    const dt = 1 / 30;
    for (let i = 0; i < 30 * 20; i++) {
      const res = stepAndApplyBites(world, tank, dt);
      tank = res.tank;
      if (tank.pellets.length === 0) break;
    }

    expect(tank.pellets).toHaveLength(0);
    // Shrimp 2 (95) never ate; total +30 food went to shrimp 0 and shrimp 1
    expect(tank.shrimp[2]!.foodLevel).toBe(95);
    expect(tank.shrimp[0]!.foodLevel + tank.shrimp[1]!.foodLevel).toBe(160);
  });

  it('consumes pellets dropped at the extreme left and right jar edges', () => {
    let tank = createTestTank();
    const world = createTankVisualWorld(tank);

    tank = dropPellet(tank, JAR_RECT.waterX + 2, 'p_left');
    tank = dropPellet(tank, JAR_RECT.waterX + JAR_RECT.waterWidth - 2, 'p_right');
    syncVisualWorldWithTank(world, tank);
    expect(world.pellets).toHaveLength(2);

    const dt = 1 / 30;
    for (let i = 0; i < 30 * 25; i++) {
      const res = stepAndApplyBites(world, tank, dt);
      tank = res.tank;
      if (tank.pellets.length === 0) break;
    }

    expect(tank.pellets).toHaveLength(0);
    expect(world.pellets).toHaveLength(0);
  });

  it('still consumes settled pellets when all shrimp are sulking and hungry', () => {
    let tank = createTestTank();
    tank.tankMood = 'sulking';
    for (const s of tank.shrimp) {
      s.mood = 'sulking';
      s.foodLevel = 20;
    }
    const world = createTankVisualWorld(tank);

    tank = dropPellet(tank, JAR_RECT.waterX + 80, 'p_sulk');
    syncVisualWorldWithTank(world, tank);

    const dt = 1 / 30;
    for (let i = 0; i < 30 * 35; i++) {
      const res = stepAndApplyBites(world, tank, dt);
      tank = res.tank;
      if (tank.pellets.length === 0) break;
    }

    expect(tank.pellets).toHaveLength(0);
    expect(world.pellets).toHaveLength(0);
  });

  it('keeps settled pellets flush on the substrate as they shrink', () => {
    let tank = createTestTank();
    const world = createTankVisualWorld(tank);

    tank = dropPellet(tank, JAR_RECT.waterX + 80, 'p_flush');
    syncVisualWorldWithTank(world, tank);
    const dt = 1 / 30;
    for (let i = 0; i < 30 * 15; i++) {
      const res = stepAndApplyBites(world, tank, dt);
      tank = res.tank;
      for (const p of world.pellets) {
        if (p.settled) {
          expect(p.y).toBe(JAR_RECT.substrateY - p.bitesRemaining);
        }
      }
      if (tank.pellets.length === 0) break;
    }
  });

  it('spawns unsunk pellets near the surface when dropped at the shifted clock after a +12h preview', () => {
    let tank = createTestTank();
    const twelveHoursLater = new Date(Date.parse(BASE_TIME) + 12 * 3600 * 1000).toISOString();
    tank = simulateElapsedTime(tank, twelveHoursLater, 1).state;

    const world = createTankVisualWorld(tank);
    tank = applyPlayerAction(
      tank,
      { type: 'FEED', x: JAR_RECT.waterX + 80, pelletId: 'p_after_skip' },
      tank.lastSimulatedAt,
    ).state;
    syncVisualWorldWithTank(world, tank);

    expect(world.pellets).toHaveLength(1);
    const pellet = world.pellets[0]!;
    expect(pellet.settled).toBe(false);
    expect(pellet.y).toBe(JAR_RECT.waterY + 2);

    // Sinks gradually over time rather than teleporting to the substrate
    stepVisualWorld(world, tank, 0.1);
    expect(pellet.settled).toBe(false);
    expect(pellet.y).toBeGreaterThan(JAR_RECT.waterY + 2);
    expect(pellet.y).toBeLessThan(JAR_RECT.substrateY - pellet.bitesRemaining);
  });
});

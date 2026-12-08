import { describe, expect, it } from 'vitest';
import { createStarterTank } from '@shrimply/shared';
import { createPelletSyncTracker } from './pelletSyncTracker';
import { createTankVisualWorld, remapVisualPelletId, syncVisualWorldWithTank } from './tankVisuals';

const BASE_TIME = '2026-01-01T00:00:00.000Z';

describe('pelletSyncTracker', () => {
  it('maps optimistic temp pellet IDs to server UUIDs and rewrites queued EAT_PELLET actions', () => {
    const tracker = createPelletSyncTracker();
    tracker.reset([]);

    const tank = createStarterTank({ id: 't1', nowIso: BASE_TIME });
    tank.pellets.push({
      id: 'temp_pellet_1',
      x: 150,
      y: 44,
      bitesRemaining: 3,
      spawnedAt: BASE_TIME,
    });
    const world = createTankVisualWorld(tank);
    syncVisualWorldWithTank(world, tank);
    const firstVis = world.shrimp.values().next().value!;
    firstVis.targetPelletId = 'temp_pellet_1';

    // Server responds with canonical UUID
    const mapped = tracker.reconcileServerPellets(
      [{ id: 'srv-uuid-1', x: 150, y: 44, bitesRemaining: 3, spawnedAt: BASE_TIME }],
      'temp_pellet_1',
    );
    expect(mapped).toEqual({ tempPelletId: 'temp_pellet_1', serverPelletId: 'srv-uuid-1' });

    remapVisualPelletId(world, mapped!.tempPelletId, mapped!.serverPelletId);
    expect(world.pellets[0]!.id).toBe('srv-uuid-1');
    expect(firstVis.targetPelletId).toBe('srv-uuid-1');

    // Queued EAT_PELLET referencing temp ID is rewritten to server UUID
    const resolved = tracker.resolveAction({
      type: 'EAT_PELLET',
      pelletId: 'temp_pellet_1',
      shrimpId: 's1',
    });
    expect(resolved).toEqual({
      type: 'EAT_PELLET',
      pelletId: 'srv-uuid-1',
      shrimpId: 's1',
    });
  });

  it('maps multiple concurrent optimistic pellets distinctly and clears mappings on reset', () => {
    const tracker = createPelletSyncTracker();
    tracker.reset([]);

    const m1 = tracker.reconcileServerPellets(
      [{ id: 'srv-1', x: 140, y: 44, bitesRemaining: 3, spawnedAt: BASE_TIME }],
      'temp-1',
    );
    const m2 = tracker.reconcileServerPellets(
      [
        { id: 'srv-1', x: 140, y: 44, bitesRemaining: 3, spawnedAt: BASE_TIME },
        { id: 'srv-2', x: 160, y: 44, bitesRemaining: 3, spawnedAt: BASE_TIME },
      ],
      'temp-2',
    );

    expect(m1?.serverPelletId).toBe('srv-1');
    expect(m2?.serverPelletId).toBe('srv-2');

    tracker.reset([{ id: 'srv-2', x: 160, y: 44, bitesRemaining: 3, spawnedAt: BASE_TIME }]);
    const afterReset = tracker.resolveAction({
      type: 'EAT_PELLET',
      pelletId: 'temp-1',
      shrimpId: 's1',
    });
    expect(afterReset).toEqual({
      type: 'EAT_PELLET',
      pelletId: 'temp-1',
      shrimpId: 's1',
    });
  });
});

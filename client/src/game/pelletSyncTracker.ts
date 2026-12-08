import type { TankAction, TankPellet } from '@shrimply/shared';

export interface PelletIdMapping {
  tempPelletId: string;
  serverPelletId: string;
}

export interface PelletSyncTracker {
  reset: (pellets: readonly TankPellet[]) => void;
  setKnownServerPellets: (pellets: readonly TankPellet[]) => void;
  resolveAction: (action: TankAction) => TankAction;
  reconcileServerPellets: (
    pellets: readonly TankPellet[],
    tempPelletId?: string,
  ) => PelletIdMapping | null;
}

/**
 * Tracks optimistic client pellet IDs against server-assigned UUIDs so queued
 * `EAT_PELLET` actions resolve to canonical server pellet IDs.
 */
export function createPelletSyncTracker(): PelletSyncTracker {
  const tempToServerIds = new Map<string, string>();
  let knownServerPelletIds = new Set<string>();

  return {
    reset(pellets) {
      tempToServerIds.clear();
      knownServerPelletIds = new Set(pellets.map((p) => p.id));
    },

    setKnownServerPellets(pellets) {
      knownServerPelletIds = new Set(pellets.map((p) => p.id));
    },

    resolveAction(action) {
      if (action.type !== 'EAT_PELLET') return action;
      const mappedId = tempToServerIds.get(action.pelletId) ?? action.pelletId;
      return mappedId === action.pelletId ? action : { ...action, pelletId: mappedId };
    },

    reconcileServerPellets(pellets, tempPelletId) {
      let mapping: PelletIdMapping | null = null;
      if (tempPelletId) {
        const created = pellets.find((p) => !knownServerPelletIds.has(p.id));
        if (created) {
          tempToServerIds.set(tempPelletId, created.id);
          mapping = { tempPelletId, serverPelletId: created.id };
        }
      }
      knownServerPelletIds = new Set(pellets.map((p) => p.id));
      return mapping;
    },
  };
}

import { useCallback, useRef } from 'react';
import type { SimulationEvent, TankAction, TankPellet, TankState } from '@shrimply/shared';
import { type AuthUser, postTankAction } from '../api/client';
import {
  type TankVisualWorld,
  reconcileAlgaeGrid,
  remapVisualPelletId,
} from '../game/tankVisuals';

interface UseCloudTankSyncParams {
  user: AuthUser | null;
  tankRef: React.MutableRefObject<TankState>;
  worldRef: React.MutableRefObject<TankVisualWorld>;
  setTank: React.Dispatch<React.SetStateAction<TankState>>;
  normalizeTank: (tankState: TankState) => TankState;
  announceSimEvents: (events: SimulationEvent[]) => void;
}

export function useCloudTankSync({
  user,
  tankRef,
  worldRef,
  setTank,
  normalizeTank,
  announceSimEvents,
}: UseCloudTankSyncParams) {
  const cloudQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingCloudCountRef = useRef(0);
  const pelletIdMapRef = useRef<Map<string, string>>(new Map());
  const knownServerPelletIdsRef = useRef<Set<string>>(new Set());

  const setKnownServerPellets = useCallback((pellets: TankPellet[]) => {
    knownServerPelletIdsRef.current = new Set(pellets.map((p) => p.id));
  }, []);

  const resetCloudSync = useCallback((pellets: TankPellet[]) => {
    pelletIdMapRef.current.clear();
    knownServerPelletIdsRef.current = new Set(pellets.map((p) => p.id));
    pendingCloudCountRef.current = 0;
  }, []);

  const syncActionToCloud = useCallback(
    async (
      action: TankAction,
      opts?: { tempPelletId?: string },
    ): Promise<TankState | null> => {
      if (!user) return null;
      pendingCloudCountRef.current += 1;

      let resolveResult!: (value: TankState | null) => void;
      const resultPromise = new Promise<TankState | null>((resolve) => {
        resolveResult = resolve;
      });

      cloudQueueRef.current = cloudQueueRef.current.then(async () => {
        try {
          let resolvedAction: TankAction = action;
          if (action.type === 'EAT_PELLET') {
            const mappedId = pelletIdMapRef.current.get(action.pelletId) ?? action.pelletId;
            resolvedAction = { ...action, pelletId: mappedId };
          }

          const res = await postTankAction(tankRef.current.id, resolvedAction);
          const syncedTank = normalizeTank(res.tank);

          if (opts?.tempPelletId) {
            const created = syncedTank.pellets.find(
              (p) => !knownServerPelletIdsRef.current.has(p.id),
            );
            if (created) {
              pelletIdMapRef.current.set(opts.tempPelletId, created.id);
              remapVisualPelletId(worldRef.current, opts.tempPelletId, created.id);
            }
          }
          knownServerPelletIdsRef.current = new Set(syncedTank.pellets.map((p) => p.id));

          if (res.events.length > 0) {
            announceSimEvents(res.events);
          }
          if (pendingCloudCountRef.current <= 1) {
            tankRef.current = syncedTank;
            setTank(syncedTank);
            reconcileAlgaeGrid(worldRef.current, syncedTank.stats.algaeLevel);
          }
          resolveResult(syncedTank);
        } catch (err) {
          console.warn('[cloud-sync]', err);
          resolveResult(null);
        } finally {
          pendingCloudCountRef.current = Math.max(0, pendingCloudCountRef.current - 1);
        }
      });

      return resultPromise;
    },
    [announceSimEvents, normalizeTank, setTank, tankRef, user, worldRef],
  );

  return {
    syncActionToCloud,
    resetCloudSync,
    setKnownServerPellets,
  };
}

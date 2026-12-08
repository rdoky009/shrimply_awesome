import { useCallback, useRef } from 'react';
import type { TankAction, TankPellet, TankState } from '@shrimply/shared';
import { type AuthUser, postTankAction } from '../api/client';
import { createPelletSyncTracker } from '../game/pelletSyncTracker';
import { reconcileAlgaeGrid, remapVisualPelletId } from '../game/tankVisuals';
import type { TankRuntime } from './tankRuntime';

interface UseCloudTankSyncParams {
  user: AuthUser | null;
  runtime: TankRuntime;
  normalizeTank: (tankState: TankState) => TankState;
}

export function useCloudTankSync({ user, runtime, normalizeTank }: UseCloudTankSyncParams) {
  const { tankRef, worldRef, setTank, announceSimEvents } = runtime;
  const cloudQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingCloudCountRef = useRef(0);
  const pelletTrackerRef = useRef(createPelletSyncTracker());

  const setKnownServerPellets = useCallback((pellets: TankPellet[]) => {
    pelletTrackerRef.current.setKnownServerPellets(pellets);
  }, []);

  const resetCloudSync = useCallback((pellets: TankPellet[]) => {
    pelletTrackerRef.current.reset(pellets);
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
          const resolvedAction = pelletTrackerRef.current.resolveAction(action);
          const res = await postTankAction(tankRef.current.id, resolvedAction);
          const syncedTank = normalizeTank(res.tank);

          const mapped = pelletTrackerRef.current.reconcileServerPellets(
            syncedTank.pellets,
            opts?.tempPelletId,
          );
          if (mapped) {
            remapVisualPelletId(worldRef.current, mapped.tempPelletId, mapped.serverPelletId);
          }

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

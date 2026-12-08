import { useCallback, useRef, type MutableRefObject } from 'react';
import type { TankState } from '@shrimply/shared';

/**
 * Manages the virtual simulation clock offset for local preview time-skips,
 * ensuring 1Hz live ticks and optimistic pellet timestamps stay monotonic with `lastSimulatedAt`.
 */
export function usePreviewClock(tankRef: MutableRefObject<TankState>) {
  const previewOffsetMsRef = useRef(0);

  const getSimNowIso = useCallback(() => {
    const candidateMs = Date.now() + previewOffsetMsRef.current;
    const lastSimMs = Date.parse(tankRef.current.lastSimulatedAt);
    const effectiveMs = Number.isFinite(lastSimMs) ? Math.max(candidateMs, lastSimMs) : candidateMs;
    return new Date(effectiveMs).toISOString();
  }, [tankRef]);

  const resetPreviewClock = useCallback(() => {
    previewOffsetMsRef.current = 0;
  }, []);

  const advancePreviewClock = useCallback(
    (hours: number): string => {
      const lastSimMs = Date.parse(tankRef.current.lastSimulatedAt);
      const baseMs = Math.max(
        Date.now() + previewOffsetMsRef.current,
        Number.isFinite(lastSimMs) ? lastSimMs : Date.now(),
      );
      const targetMs = baseMs + hours * 3600 * 1000;
      previewOffsetMsRef.current = targetMs - Date.now();
      return new Date(targetMs).toISOString();
    },
    [tankRef],
  );

  return {
    getSimNowIso,
    resetPreviewClock,
    advancePreviewClock,
  };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DECOR_BY_ID,
  SHRIMP_BY_ID,
  SIM_CONFIG,
  applyPlayerAction,
  type SimulationEvent,
  type TankAction,
  type TankState,
} from '@shrimply/shared';
import { cozyAudio } from '../audio/cozyAudio';
import { type ActiveTool, renderTerrarium } from '../game/renderer';
import {
  JAR_RECT,
  type TankVisualWorld,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
  addFloatingText,
  hitTestShrimp,
  scrubAlgaeAt,
  spawnFoodPellets,
  spawnWaterBubbles,
  stepVisualWorld,
  syncVisualWorldWithTank,
  tapGlass,
} from '../game/tankVisuals';

function computeIntegerScale(): number {
  const maxW = Math.max(320, window.innerWidth - 48);
  const maxH = Math.max(200, window.innerHeight - 310);
  const scale = Math.floor(Math.min(maxW / VIRTUAL_WIDTH, maxH / VIRTUAL_HEIGHT));
  return Math.max(1, Math.min(3, scale));
}

function isInsideJar(vx: number, vy: number): boolean {
  return (
    vx >= JAR_RECT.waterX &&
    vx <= JAR_RECT.waterX + JAR_RECT.waterWidth &&
    vy >= JAR_RECT.waterY - 6 &&
    vy <= JAR_RECT.substrateY + 8
  );
}

interface UseTerrariumCanvasParams {
  tank: TankState;
  tankRef: React.MutableRefObject<TankState>;
  worldRef: React.MutableRefObject<TankVisualWorld>;
  activeTool: ActiveTool;
  activeToolRef: React.MutableRefObject<ActiveTool>;
  selectedShrimpRef: React.MutableRefObject<string | null>;
  selectedDecorRef: React.MutableRefObject<string | null>;
  setTank: React.Dispatch<React.SetStateAction<TankState>>;
  setSelectedShrimpId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedDecorId: React.Dispatch<React.SetStateAction<string | null>>;
  setStatusMessage: React.Dispatch<React.SetStateAction<string>>;
  syncActionToCloud: (action: TankAction) => Promise<TankState | null>;
  announceSimEvents: (events: SimulationEvent[]) => void;
}

export function useTerrariumCanvas({
  tank,
  tankRef,
  worldRef,
  activeTool,
  activeToolRef,
  selectedShrimpRef,
  selectedDecorRef,
  setTank,
  setSelectedShrimpId,
  setSelectedDecorId,
  setStatusMessage,
  syncActionToCloud,
  announceSimEvents,
}: UseTerrariumCanvasParams) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scale, setScale] = useState<number>(() => computeIntegerScale());
  const cursorRef = useRef({ x: 0, y: 0, inside: false });
  const isPointerDownRef = useRef(false);
  const draggingDecorIdRef = useRef<string | null>(null);

  // Keep integer canvas scaling responsive on window resize
  useEffect(() => {
    const onResize = () => setScale(computeIntegerScale());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Sync visual entities whenever tank state updates
  useEffect(() => {
    syncVisualWorldWithTank(worldRef.current, tank);
  }, [tank, worldRef]);

  // Smooth 60fps animation loop for shrimp AI, bubbles, pellets, and Canvas 2D rendering
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      stepVisualWorld(worldRef.current, tankRef.current, dt);

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        renderTerrarium(ctx, tankRef.current, worldRef.current, {
          activeTool: activeToolRef.current,
          cursor: cursorRef.current,
          selectedShrimpId: selectedShrimpRef.current,
          selectedDecorId: selectedDecorRef.current,
        });
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [activeToolRef, selectedDecorRef, selectedShrimpRef, tankRef, worldRef]);

  const toVirtualCoords = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const vx = ((e.clientX - rect.left) / rect.width) * VIRTUAL_WIDTH;
    const vy = ((e.clientY - rect.top) / rect.height) * VIRTUAL_HEIGHT;
    return { vx, vy };
  }, []);

  const flushAlgaeScrape = useCallback(() => {
    const pending = worldRef.current.pendingAlgaeScrape;
    if (pending < 0.01) return;
    worldRef.current.pendingAlgaeScrape = 0;

    setTank((prev) => {
      const res = applyPlayerAction(
        prev,
        { type: 'SCRAPE_ALGAE', amount: pending },
        new Date().toISOString(),
      );
      if (res.events.length > 0) {
        announceSimEvents(res.events);
      }
      return res.state;
    });
    void syncActionToCloud({ type: 'SCRAPE_ALGAE', amount: pending });
  }, [announceSimEvents, setTank, syncActionToCloud, worldRef]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isPointerDownRef.current = true;
    const { vx, vy } = toVirtualCoords(e);
    cursorRef.current = { x: vx, y: vy, inside: true };
    const currentTank = tankRef.current;

    if (activeTool === 'scraper') {
      if (isInsideJar(vx, vy) && scrubAlgaeAt(worldRef.current, vx, vy) > 0) {
        cozyAudio.playScrape();
      }
      return;
    }

    if (activeTool === 'pitcher') {
      if (!isInsideJar(vx, vy)) return;
      cozyAudio.playWaterPour();
      spawnWaterBubbles(worldRef.current, 20);
      setTank((prev) => {
        const res = applyPlayerAction(prev, { type: 'REFRESH_WATER' }, new Date().toISOString());
        if (res.state.stats.waterClarity > prev.stats.waterClarity) {
          addFloatingText(worldRef.current, vx, vy - 6, 'Fresh water!', '#A8DADC');
          setStatusMessage('Poured fresh water — clarity restored!');
        } else {
          setStatusMessage('Water was just refreshed — give the bubbles a moment to settle.');
        }
        if (res.events.length > 0) {
          announceSimEvents(res.events);
        }
        return res.state;
      });
      void syncActionToCloud({ type: 'REFRESH_WATER' });
      return;
    }

    if (activeTool === 'food') {
      if (!isInsideJar(vx, vy)) return;
      if (currentTank.stats.foodLevel >= SIM_CONFIG.OVERFED_THRESHOLD) {
        setStatusMessage('The jar already has plenty of food! Wait a bit to avoid overfeeding.');
      }
      cozyAudio.playFeedPlop();
      spawnFoodPellets(worldRef.current, vx);
      setTank((prev) => {
        const res = applyPlayerAction(prev, { type: 'FEED' }, new Date().toISOString());
        addFloatingText(worldRef.current, vx, JAR_RECT.waterY + 4, 'Yum!', '#F2CC8F');
        return res.state;
      });
      void syncActionToCloud({ type: 'FEED' });
      return;
    }

    if (activeTool === 'decorate') {
      for (let i = currentTank.placedDecor.length - 1; i >= 0; i--) {
        const d = currentTank.placedDecor[i]!;
        const def = DECOR_BY_ID[d.decorId];
        const w = def?.width ?? 16;
        const h = def?.height ?? 16;
        if (vx >= d.x - 2 && vx <= d.x + w + 2 && vy >= d.y - 2 && vy <= d.y + h + 2) {
          setSelectedDecorId(d.id);
          draggingDecorIdRef.current = d.id;
          return;
        }
      }
      setSelectedDecorId(null);
      return;
    }

    // Default: Inspect / Collect
    for (const c of currentTank.collectibles) {
      if (vx >= c.x - 4 && vx <= c.x + 9 && vy >= c.y - 4 && vy <= c.y + 9) {
        cozyAudio.playPearlChime();
        setTank((prev) => {
          const res = applyPlayerAction(
            prev,
            { type: 'COLLECT_PEARL', collectibleId: c.id },
            new Date().toISOString(),
          );
          addFloatingText(worldRef.current, c.x + 2, c.y - 4, `+${c.pearlValue} Pearls`, '#F2CC8F');
          setStatusMessage(`Collected a shimmering pearl (+${c.pearlValue} Pearls)!`);
          return res.state;
        });
        void syncActionToCloud({ type: 'COLLECT_PEARL', collectibleId: c.id });
        return;
      }
    }

    const hitShrimp = hitTestShrimp(currentTank, worldRef.current, vx, vy);
    if (hitShrimp) {
      setSelectedShrimpId(hitShrimp.id);
      const species = SHRIMP_BY_ID[hitShrimp.speciesId];
      setStatusMessage(
        `${hitShrimp.name ?? species?.displayName ?? hitShrimp.speciesId} (${species?.displayName}) — feeling ${hitShrimp.mood}!`,
      );
      return;
    }

    setSelectedShrimpId(null);
    if (isInsideJar(vx, vy)) {
      cozyAudio.playGlassTap();
      tapGlass(worldRef.current, currentTank);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { vx, vy } = toVirtualCoords(e);
    cursorRef.current = { x: vx, y: vy, inside: true };

    if (!isPointerDownRef.current) return;

    if (activeTool === 'scraper' && isInsideJar(vx, vy)) {
      if (scrubAlgaeAt(worldRef.current, vx, vy) > 0) {
        cozyAudio.playScrape();
      }
    } else if (activeTool === 'decorate' && draggingDecorIdRef.current) {
      const targetId = draggingDecorIdRef.current;
      const target = tankRef.current.placedDecor.find((d) => d.id === targetId);
      if (!target) return;
      const def = DECOR_BY_ID[target.decorId];
      const w = def?.width ?? 16;
      const h = def?.height ?? 16;
      const nx = Math.max(
        JAR_RECT.waterX + 2,
        Math.min(JAR_RECT.waterX + JAR_RECT.waterWidth - w - 2, Math.round(vx - w / 2)),
      );
      const ny = Math.max(
        JAR_RECT.waterY + 6,
        Math.min(JAR_RECT.substrateY - h + 2, Math.round(vy - h / 2)),
      );
      setTank(
        (prev) =>
          applyPlayerAction(
            prev,
            { type: 'MOVE_DECOR', placedDecorId: targetId, x: nx, y: ny },
            new Date().toISOString(),
          ).state,
      );
    }
  };

  const handlePointerUp = () => {
    if (isPointerDownRef.current && activeTool === 'scraper') {
      flushAlgaeScrape();
    }
    if (isPointerDownRef.current && activeTool === 'decorate' && draggingDecorIdRef.current) {
      const moved = tankRef.current.placedDecor.find((d) => d.id === draggingDecorIdRef.current);
      if (moved) {
        void syncActionToCloud({
          type: 'MOVE_DECOR',
          placedDecorId: moved.id,
          x: moved.x,
          y: moved.y,
        });
      }
    }
    isPointerDownRef.current = false;
    draggingDecorIdRef.current = null;
  };

  const handlePointerLeave = () => {
    cursorRef.current.inside = false;
    handlePointerUp();
  };

  return {
    canvasRef,
    scale,
    isPointerDownRef,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerLeave,
  };
}

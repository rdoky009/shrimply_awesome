import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SHRIMP_BY_ID,
  SIM_CONFIG,
  applyPlayerAction,
  clampPelletPosition,
  type SimulationEvent,
  type TankAction,
  type TankState,
} from '@shrimply/shared';
import { cozyAudio } from '../audio/cozyAudio';
import { type ActiveTool, renderTerrarium } from '../game/renderer';
import {
  JAR_RECT,
  type PelletBiteEvent,
  type TankVisualWorld,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
  addFloatingText,
  clampDecorDragPosition,
  hitTestCollectible,
  hitTestDecor,
  hitTestShrimp,
  isInsideJar,
  scrubAlgaeAt,
  spawnWaterBubbles,
  stepVisualWorld,
  syncVisualWorldWithTank,
  tapGlass,
} from '../game/tankVisuals';

function computeIntegerScale(): number {
  const maxW = Math.max(320, window.innerWidth - 48);
  const maxH = Math.max(200, window.innerHeight - 310);
  const scale = Math.floor(Math.min(maxW / VIRTUAL_WIDTH, maxH / VIRTUAL_HEIGHT));
  return Math.max(1, Math.min(4, scale));
}

interface UseTerrariumCanvasParams {
  tank: TankState;
  tankRef: React.MutableRefObject<TankState>;
  worldRef: React.MutableRefObject<TankVisualWorld>;
  activeTool: ActiveTool;
  selectedShrimpId: string | null;
  selectedDecorId: string | null;
  setTank: React.Dispatch<React.SetStateAction<TankState>>;
  setSelectedShrimpId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedDecorId: React.Dispatch<React.SetStateAction<string | null>>;
  setStatusMessage: React.Dispatch<React.SetStateAction<string>>;
  syncActionToCloud: (action: TankAction) => Promise<TankState | null>;
  announceSimEvents: (events: SimulationEvent[]) => void;
  onFeedPellet: (x: number, tempPelletId: string) => void;
  onPelletBites: (bites: PelletBiteEvent[]) => void;
  getNowIso: () => string;
}

export function useTerrariumCanvas({
  tank,
  tankRef,
  worldRef,
  activeTool,
  selectedShrimpId,
  selectedDecorId,
  setTank,
  setSelectedShrimpId,
  setSelectedDecorId,
  setStatusMessage,
  syncActionToCloud,
  announceSimEvents,
  onFeedPellet,
  onPelletBites,
  getNowIso,
}: UseTerrariumCanvasParams) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scale, setScale] = useState<number>(() => computeIntegerScale());
  const cursorRef = useRef({ x: 0, y: 0, inside: false });
  const isPointerDownRef = useRef(false);
  const draggingDecorIdRef = useRef<string | null>(null);

  const activeToolRef = useRef(activeTool);
  const selectedShrimpRef = useRef(selectedShrimpId);
  const selectedDecorRef = useRef(selectedDecorId);
  const onPelletBitesRef = useRef(onPelletBites);

  activeToolRef.current = activeTool;
  selectedShrimpRef.current = selectedShrimpId;
  selectedDecorRef.current = selectedDecorId;
  onPelletBitesRef.current = onPelletBites;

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

  // Clear scraping flag if tool switches away from scraper mid-stroke
  useEffect(() => {
    if (activeTool !== 'scraper') {
      worldRef.current.isScraping = false;
    }
  }, [activeTool, worldRef]);

  // Smooth 60fps animation loop for shrimp AI, bubbles, pellets, and Canvas 2D rendering
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const bites = stepVisualWorld(worldRef.current, tankRef.current, dt);
      if (bites.length > 0) {
        onPelletBitesRef.current(bites);
      }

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
  }, [worldRef]);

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
        getNowIso(),
      );
      if (res.events.length > 0) {
        announceSimEvents(res.events);
      }
      return res.state;
    });
    void syncActionToCloud({ type: 'SCRAPE_ALGAE', amount: pending });
  }, [announceSimEvents, getNowIso, setTank, syncActionToCloud, worldRef]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isPointerDownRef.current = true;
    worldRef.current.isScraping = activeTool === 'scraper';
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
        const res = applyPlayerAction(prev, { type: 'REFRESH_WATER' }, getNowIso());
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
      if (currentTank.pellets.length >= SIM_CONFIG.MAX_PELLETS) {
        setStatusMessage(
          'There are already plenty of pellets in the jar! Let your shrimp finish some first.',
        );
        return;
      }
      const allFull =
        currentTank.shrimp.length > 0 &&
        currentTank.shrimp.every((s) => s.foodLevel >= SIM_CONFIG.SHRIMP_HUNGRY_THRESHOLD);
      if (allFull) {
        setStatusMessage(
          'All your shrimp are already full — extra pellets may spoil if left uneaten!',
        );
      } else {
        setStatusMessage('Dropped a sinking food pellet!');
      }
      const clamped = clampPelletPosition(vx);
      const tempPelletId = `pellet_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      cozyAudio.playFeedPlop();
      addFloatingText(worldRef.current, clamped.x, JAR_RECT.waterY + 4, 'Plop!', '#F2CC8F');
      onFeedPellet(clamped.x, tempPelletId);
      return;
    }

    if (activeTool === 'decorate') {
      const hitDecor = hitTestDecor(currentTank, vx, vy);
      if (hitDecor) {
        setSelectedDecorId(hitDecor.id);
        draggingDecorIdRef.current = hitDecor.id;
        return;
      }
      setSelectedDecorId(null);
      return;
    }

    // Default: Inspect / Collect
    const hitPearl = hitTestCollectible(currentTank, vx, vy);
    if (hitPearl) {
      cozyAudio.playPearlChime();
      setTank((prev) => {
        const res = applyPlayerAction(
          prev,
          { type: 'COLLECT_PEARL', collectibleId: hitPearl.id },
          getNowIso(),
        );
        addFloatingText(
          worldRef.current,
          hitPearl.x + 2,
          hitPearl.y - 4,
          `+${hitPearl.pearlValue} Pearls`,
          '#F2CC8F',
        );
        setStatusMessage(`Collected a shimmering pearl (+${hitPearl.pearlValue} Pearls)!`);
        return res.state;
      });
      void syncActionToCloud({ type: 'COLLECT_PEARL', collectibleId: hitPearl.id });
      return;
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
      const { x: nx, y: ny } = clampDecorDragPosition(target.decorId, vx, vy);
      setTank(
        (prev) =>
          applyPlayerAction(
            prev,
            { type: 'MOVE_DECOR', placedDecorId: targetId, x: nx, y: ny },
            getNowIso(),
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
    worldRef.current.isScraping = false;
    draggingDecorIdRef.current = null;
  };

  const handlePointerLeave = () => {
    cursorRef.current.inside = false;
    handlePointerUp();
  };

  return {
    canvasRef,
    scale,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerLeave,
  };
}

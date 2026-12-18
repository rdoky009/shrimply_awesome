import { useEffect, useRef } from 'react';
import {
  DEFAULT_VESSEL_BOUNDS,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
  getDecorItem,
  getEquipmentDef,
  getSpeciesDef,
  getVesselDef,
  type TankSnapshot,
} from '@shrimply/shared';
import {
  renderTankCanvas,
  type BubbleParticle,
  type ClickPulse,
  type ShrimpVisualPose,
} from '../game/renderer';
import { computeWaterlineY, pointToAlgaeCell } from '../game/tankGeometry';

export type ActiveTool = 'net' | 'feed' | 'scrape';

interface PendingTap {
  pointerId: number;
  startX: number;
  startY: number;
  virtualX: number;
  virtualY: number;
  moved: boolean;
}

interface UseTankCanvasOptions {
  tank: TankSnapshot | null;
  activeTool: ActiveTool;
  selectedShrimpId: string | null;
  onSelectShrimp: (shrimpId: string | null) => void;
  onFeedAt: (x: number, y: number) => void;
  onEatPellet: (pelletId: string, shrimpId: string) => void;
  onScrapeAlgae: () => void;
}

export function useTankCanvas({
  tank,
  activeTool,
  selectedShrimpId,
  onSelectShrimp,
  onFeedAt,
  onEatPellet,
  onScrapeAlgae,
}: UseTankCanvasOptions) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const posesRef = useRef<Map<string, ShrimpVisualPose>>(new Map());
  const bubblesRef = useRef<BubbleParticle[]>([]);
  const tankRef = useRef<TankSnapshot | null>(tank);
  const selectedRef = useRef<string | null>(selectedShrimpId);
  const hoveredShrimpIdRef = useRef<string | null>(null);
  const toolRef = useRef<ActiveTool>(activeTool);
  const lastScrapeMsRef = useRef(0);
  const draggingRef = useRef(false);
  const pendingTapRef = useRef<PendingTap | null>(null);
  const scrapedCellsRef = useRef<Set<number>>(new Set());
  const pulsesRef = useRef<ClickPulse[]>([]);
  const eatCooldownRef = useRef<Map<string, number>>(new Map());
  const onEatPelletRef = useRef(onEatPellet);
  const scrapeVersionRef = useRef(0);
  const reducedMotionRef = useRef(false);

  tankRef.current = tank;
  selectedRef.current = selectedShrimpId;
  toolRef.current = activeTool;
  onEatPelletRef.current = onEatPellet;

  // Reset locally scrubbed algae cells when switching tanks or when algae clears
  useEffect(() => {
    scrapedCellsRef.current.clear();
    pulsesRef.current.length = 0;
    scrapeVersionRef.current += 1;
  }, [tank?.id]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncReducedMotion = (matches: boolean) => {
      reducedMotionRef.current = matches;
    };
    syncReducedMotion(mediaQuery.matches);
    const onChange = (event: MediaQueryListEvent) => {
      syncReducedMotion(event.matches);
    };
    mediaQuery.addEventListener('change', onChange);
    return () => {
      mediaQuery.removeEventListener('change', onChange);
    };
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastRenderedTank: TankSnapshot | null = null;
    let lastRenderedCanvas: HTMLCanvasElement | null = null;
    let lastRenderedSelected: string | null = null;
    let lastRenderedHovered: string | null = null;
    let lastRenderedTool: ActiveTool | null = null;
    let lastRenderedScrapeVersion = -1;
    let wasReducedMotion = false;

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);

      if (typeof document !== 'undefined' && document.hidden) {
        lastTime = now;
        return;
      }

      const currentTank = tankRef.current;
      const canvas = canvasRef.current;
      if (!currentTank || !canvas) {
        lastTime = now;
        return;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        lastTime = now;
        return;
      }

      if (reducedMotionRef.current) {
        lastTime = now;
        const selectedId = selectedRef.current;
        const hoveredId = hoveredShrimpIdRef.current;
        const tool = toolRef.current;
        const scrapeVersion = scrapeVersionRef.current;
        const dirty =
          !wasReducedMotion ||
          currentTank !== lastRenderedTank ||
          canvas !== lastRenderedCanvas ||
          selectedId !== lastRenderedSelected ||
          hoveredId !== lastRenderedHovered ||
          tool !== lastRenderedTool ||
          scrapeVersion !== lastRenderedScrapeVersion;

        if (!dirty) return;

        wasReducedMotion = true;
        lastRenderedTank = currentTank;
        lastRenderedCanvas = canvas;
        lastRenderedSelected = selectedId;
        lastRenderedHovered = hoveredId;
        lastRenderedTool = tool;
        lastRenderedScrapeVersion = scrapeVersion;
        bubblesRef.current.length = 0;
        pulsesRef.current.length = 0;

        updateVisualPoses(
          currentTank,
          posesRef.current,
          bubblesRef.current,
          0,
          eatCooldownRef.current,
          (pelletId, shrimpId) => onEatPelletRef.current(pelletId, shrimpId),
        );
        renderTankCanvas(ctx, {
          tank: currentTank,
          poses: posesRef.current,
          bubbles: bubblesRef.current,
          selectedShrimpId: selectedId,
          hoveredShrimpId: hoveredId,
          scrapedAlgaeCells: scrapedCellsRef.current,
          pulses: pulsesRef.current,
          timeSec: 0,
        });
        return;
      }

      wasReducedMotion = false;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      for (let i = pulsesRef.current.length - 1; i >= 0; i--) {
        const pulse = pulsesRef.current[i]!;
        pulse.ageSec += dt;
        if (pulse.ageSec >= 0.5) pulsesRef.current.splice(i, 1);
      }

      updateVisualPoses(
        currentTank,
        posesRef.current,
        bubblesRef.current,
        dt,
        eatCooldownRef.current,
        (pelletId, shrimpId) => onEatPelletRef.current(pelletId, shrimpId),
      );
      renderTankCanvas(ctx, {
        tank: currentTank,
        poses: posesRef.current,
        bubbles: bubblesRef.current,
        selectedShrimpId: selectedRef.current,
        hoveredShrimpId: hoveredShrimpIdRef.current,
        scrapedAlgaeCells: scrapedCellsRef.current,
        pulses: pulsesRef.current,
        timeSec: now / 1000,
      });
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  function toVirtualCoords(clientX: number, clientY: number): { x: number; y: number } | null {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * VIRTUAL_WIDTH;
    const y = ((clientY - rect.top) / rect.height) * VIRTUAL_HEIGHT;
    return { x, y };
  }

  function findShrimpAt(x: number, y: number, radius = 14): string | null {
    let closestId: string | null = null;
    let closestDist = radius;
    for (const [id, pose] of posesRef.current.entries()) {
      const dist = Math.hypot(pose.x - x, pose.y - y);
      if (dist < closestDist) {
        closestDist = dist;
        closestId = id;
      }
    }
    return closestId;
  }

  function scrubAlgaeAt(currentTank: TankSnapshot, x: number, y: number): void {
    const vessel = getVesselDef(currentTank.vesselId);
    const b = vessel?.bounds ?? DEFAULT_VESSEL_BOUNDS;
    const waterY = computeWaterlineY(b, currentTank.waterVolumePct);
    if (x < b.x || x > b.x + b.width || y < waterY || y > b.substrateY) return;

    const { key: cellKey } = pointToAlgaeCell(x, y, b, waterY);
    const newlyScrubbed = !scrapedCellsRef.current.has(cellKey);
    scrapedCellsRef.current.add(cellKey);
    if (newlyScrubbed) {
      scrapeVersionRef.current += 1;
      if (!reducedMotionRef.current) {
        pulsesRef.current.push({ x, y, kind: 'scrape', ageSec: 0 });
        if (pulsesRef.current.length > 12) pulsesRef.current.shift();
      }
    }

    const now = Date.now();
    if (newlyScrubbed && now - lastScrapeMsRef.current > 350) {
      lastScrapeMsRef.current = now;
      onScrapeAlgae();
    }
  }

  function performTapAction(x: number, y: number, radius = 14): void {
    if (toolRef.current === 'feed') {
      if (!reducedMotionRef.current) {
        pulsesRef.current.push({ x, y, kind: 'feed', ageSec: 0 });
        if (pulsesRef.current.length > 8) pulsesRef.current.shift();
      }
      onFeedAt(Math.round(x), Math.round(y));
      return;
    }

    // Net / Inspect mode: hit-test nearest shrimp
    onSelectShrimp(findShrimpAt(x, y, radius));
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>): void {
    const pt = toVirtualCoords(e.clientX, e.clientY);
    const currentTank = tankRef.current;
    if (!pt || !currentTank) return;

    if (toolRef.current === 'scrape') {
      draggingRef.current = true;
      scrubAlgaeAt(currentTank, pt.x, pt.y);
      return;
    }

    // Mouse clicks act immediately. Touch/pen waits for pointerup so a scroll gesture
    // that starts on the canvas doesn't accidentally feed or net a shrimp.
    if (e.pointerType === 'mouse') {
      performTapAction(pt.x, pt.y);
      return;
    }

    pendingTapRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      virtualX: pt.x,
      virtualY: pt.y,
      moved: false,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>): void {
    const pt = toVirtualCoords(e.clientX, e.clientY);
    const currentTank = tankRef.current;

    const pending = pendingTapRef.current;
    if (pending && pending.pointerId === e.pointerId) {
      if (Math.hypot(e.clientX - pending.startX, e.clientY - pending.startY) > 10) {
        pending.moved = true;
      }
    }

    hoveredShrimpIdRef.current =
      e.pointerType === 'mouse' && pt && currentTank ? findShrimpAt(pt.x, pt.y) : null;

    if (!draggingRef.current || toolRef.current !== 'scrape' || !pt || !currentTank) return;
    scrubAlgaeAt(currentTank, pt.x, pt.y);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLCanvasElement>): void {
    const pending = pendingTapRef.current;
    if (pending && pending.pointerId === e.pointerId) {
      pendingTapRef.current = null;
      if (!pending.moved) {
        // Larger touch hit radius so a shrimp on a scaled-down phone canvas is easy to tap.
        performTapAction(pending.virtualX, pending.virtualY, 24);
      }
    }
    draggingRef.current = false;
  }

  function handlePointerLeave(): void {
    draggingRef.current = false;
    pendingTapRef.current = null;
    hoveredShrimpIdRef.current = null;
  }

  return {
    canvasRef,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerLeave,
  };
}

function updateVisualPoses(
  tank: TankSnapshot,
  poses: Map<string, ShrimpVisualPose>,
  bubbles: BubbleParticle[],
  dt: number,
  eatCooldowns: Map<string, number>,
  onEatPellet: (pelletId: string, shrimpId: string) => void,
): void {
  const nowMs = Date.now();
  const vessel = getVesselDef(tank.vesselId);
  const b = vessel?.bounds ?? DEFAULT_VESSEL_BOUNDS;

  const minX = b.x + 12;
  const maxX = b.x + b.width - 12;
  const minY = b.waterlineY + 14;
  const maxY = b.substrateY - 5;

  // Prune removed shrimp
  const aliveIds = new Set(tank.shrimp.map((s) => s.id));
  for (const id of poses.keys()) {
    if (!aliveIds.has(id)) poses.delete(id);
  }

  // Update each shrimp pose
  for (const s of tank.shrimp) {
    let pose = poses.get(s.id);
    if (!pose) {
      const startX = minX + Math.random() * (maxX - minX);
      const startY = maxY - Math.random() * 24;
      pose = {
        id: s.id,
        x: startX,
        y: startY,
        facing: Math.random() < 0.5 ? 'left' : 'right',
        targetX: startX,
        targetY: startY,
        waitTimer: Math.random() * 1.5,
      };
      poses.set(s.id, pose);
    }

    if (s.status === 'dead') {
      pose.y = maxY;
      continue;
    }

    // Static frame (e.g. reduced motion): poses exist for hit-testing, but nothing drifts.
    if (dt <= 0) continue;

    // Planktonic zoea larvae (Opae Ula) drift suspended in the water column!
    const sp = getSpeciesDef(s.speciesId);
    const isPlanktonicLarva =
      s.lifeStage === 'shrimplet' && sp?.hatchlingType === 'planktonic_zoea';

    // Breeding zoomies for adult males when a saddled female is present!
    const isZooming = tank.hasActiveZoomies && s.sex === 'male' && s.lifeStage === 'adult';
    const speed = isZooming ? 38 : isPlanktonicLarva ? 7 : s.lifeStage === 'shrimplet' ? 10 : 16;

    // Seek nearest food pellet if hungry and not acclimating (yolk-fed larvae do not seek pellets!)
    const isAcclimating = s.acclimatingUntil !== null && Date.parse(s.acclimatingUntil) > nowMs;
    const pellet = !isAcclimating && !isPlanktonicLarva ? tank.pellets[0] : undefined;
    const seekingPellet = Boolean(pellet && s.foodLevel < 85 && !isZooming);
    if (seekingPellet && pellet) {
      pose.targetX = pellet.x;
      pose.targetY = pellet.y - 2;
    } else if (pose.waitTimer > 0) {
      pose.waitTimer -= dt;
      continue;
    }

    const dx = pose.targetX - pose.x;
    const dy = pose.targetY - pose.y;
    const dist = Math.hypot(dx, dy);

    if (seekingPellet && pellet && dist < 3.5) {
      const lastAte = eatCooldowns.get(pellet.id) ?? 0;
      if (nowMs - lastAte > 2200) {
        eatCooldowns.set(pellet.id, nowMs);
        onEatPellet(pellet.id, s.id);
      }
      pose.waitTimer = 0.6;
    } else if (dist < 2.5) {
      pose.waitTimer = isZooming ? 0.15 : 0.8 + Math.random() * 2.2;
      if (s.status === 'stressed' && !isPlanktonicLarva) {
        // Stressed shrimp hide near moss/hiding-spot decor or back-left filter corner
        const hidingDecor = tank.decor.find((d) => getDecorItem(d.itemId)?.isHidingSpot);
        const hideX = hidingDecor ? hidingDecor.x : b.x + 18;
        const hideY = hidingDecor ? Math.min(maxY, hidingDecor.y + 4) : maxY - 4;
        pose.targetX = Math.max(minX, Math.min(maxX, hideX + (Math.random() * 16 - 8)));
        pose.targetY = Math.max(minY, Math.min(maxY, hideY + (Math.random() * 8 - 4)));
      } else {
        pose.targetX = minX + Math.random() * (maxX - minX);
        pose.targetY = isPlanktonicLarva
          ? minY + Math.random() * Math.max(12, (maxY - minY) * 0.65)
          : isZooming
            ? minY + Math.random() * (maxY - minY)
            : maxY - Math.random() * (s.lifeStage === 'shrimplet' ? 14 : 38);
      }
    } else {
      const step = Math.min(dist, speed * dt);
      pose.x += (dx / dist) * step;
      pose.y += (dy / dist) * step;
      if (Math.abs(dx) > 0.3) {
        pose.facing = dx > 0 ? 'right' : 'left';
      }
    }
  }

  if (dt <= 0) return;

  // Update rising air-driven filter bubbles (Sponge & UGF filters; HOB has no air uplift)
  const filterEq = tank.equipment.find((e) => e.slot === 'filter');
  const hasAirDrivenFilter = Boolean(
    filterEq && getEquipmentDef(filterEq.itemId)?.airDriven === true,
  );
  if (hasAirDrivenFilter && bubbles.length < 10 && Math.random() < dt * 4) {
    bubbles.push({
      x: b.x + 17 + (Math.random() * 4 - 2),
      y: b.substrateY - 26,
      speed: 14 + Math.random() * 10,
    });
  }
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const bub = bubbles[i]!;
    bub.y -= bub.speed * dt;
    if (bub.y < b.waterlineY) {
      bubbles.splice(i, 1);
    }
  }
}

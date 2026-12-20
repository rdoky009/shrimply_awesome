import { useEffect, useRef } from 'react';
import {
  DEFAULT_VESSEL_BOUNDS,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
  getDecorItem,
  getEquipmentDef,
  getSpeciesDef,
  getVesselDef,
  type ShrimpEntity,
  type TankSnapshot,
} from '@shrimply/shared';
import {
  getCanvasEffectDurationSec,
  renderTankCanvas,
  type BubbleParticle,
  type CanvasEffectKind,
  type ClickPulse,
  type ShrimpVisualPose,
} from '../game/renderer';
import { chooseIdleBehavior, computeStartleTarget } from '../game/shrimpBehavior';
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
  pourEffectNonce?: number;
}

export function useTankCanvas({
  tank,
  activeTool,
  selectedShrimpId,
  onSelectShrimp,
  onFeedAt,
  onEatPellet,
  onScrapeAlgae,
  pourEffectNonce = 0,
}: UseTankCanvasOptions) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const posesRef = useRef<Map<string, ShrimpVisualPose>>(new Map());
  const bubblesRef = useRef<BubbleParticle[]>([]);
  const tankRef = useRef<TankSnapshot | null>(tank);
  const selectedRef = useRef<string | null>(selectedShrimpId);
  const hoveredShrimpIdRef = useRef<string | null>(null);
  const toolRef = useRef<ActiveTool>(activeTool);
  const lastScrapeMsRef = useRef(0);
  const lastStartleMsRef = useRef(0);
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
    if (!pourEffectNonce || reducedMotionRef.current) return;
    pulsesRef.current.push({ x: 0, y: 0, kind: 'pour', ageSec: 0 });
    if (pulsesRef.current.length > 16) pulsesRef.current.shift();
  }, [pourEffectNonce]);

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
        if (pulse.ageSec >= getCanvasEffectDurationSec(pulse.kind)) {
          pulsesRef.current.splice(i, 1);
        }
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

  function addPulse(kind: CanvasEffectKind, x: number, y: number, cap = 12): void {
    if (reducedMotionRef.current) return;
    pulsesRef.current.push({ x, y, kind, ageSec: 0 });
    if (pulsesRef.current.length > cap) pulsesRef.current.shift();
  }

  function triggerStartleAt(
    currentTank: TankSnapshot,
    x: number,
    y: number,
    radius = 24,
  ): void {
    if (reducedMotionRef.current) return;
    const now = Date.now();
    if (now - lastStartleMsRef.current < 90) return;
    lastStartleMsRef.current = now;
    const vessel = getVesselDef(currentTank.vesselId);
    const b = vessel?.bounds ?? DEFAULT_VESSEL_BOUNDS;
    const minX = b.x + 12;
    const maxX = b.x + b.width - 12;
    const minY = b.waterlineY + 14;
    const maxY = b.substrateY - 5;
    for (const shrimp of currentTank.shrimp) {
      if (shrimp.status === 'dead') continue;
      if (shrimp.acclimatingUntil && Date.parse(shrimp.acclimatingUntil) > now) continue;
      const pose = posesRef.current.get(shrimp.id);
      if (!pose) continue;
      if (Math.hypot(pose.x - x, pose.y - y) > radius) continue;
      const target = computeStartleTarget({
        x: pose.x,
        y: pose.y,
        pointerX: x,
        pointerY: y,
        minX,
        maxX,
        minY,
        maxY,
        distance: 20,
      });
      pose.targetX = target.x;
      pose.targetY = target.y;
      pose.mode = 'startle';
      pose.modeTimer = 0.45;
      pose.waitTimer = 0;
    }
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
      addPulse('scrape', x, y);
      triggerStartleAt(currentTank, x, y, 18);
    }

    const now = Date.now();
    if (newlyScrubbed && now - lastScrapeMsRef.current > 350) {
      lastScrapeMsRef.current = now;
      onScrapeAlgae();
    }
  }

  function performTapAction(x: number, y: number, radius = 14): void {
    const currentTank = tankRef.current;
    if (toolRef.current === 'feed') {
      addPulse('feed', x, y, 10);
      addPulse('ripple', x, y, 12);
      onFeedAt(Math.round(x), Math.round(y));
      if (currentTank) triggerStartleAt(currentTank, x, y);
      return;
    }

    // Net / Inspect mode: hit-test nearest shrimp before any startle dart begins
    const selectedId = findShrimpAt(x, y, radius);
    onSelectShrimp(selectedId);
    if (selectedId) {
      const pose = posesRef.current.get(selectedId);
      if (pose) addPulse('net', pose.x, pose.y, 10);
    }
    addPulse('ripple', x, y, 12);
    if (currentTank) triggerStartleAt(currentTank, x, y, 22);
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

  const rand = (min: number, max: number): number => min + Math.random() * (max - min);
  const clamp = (value: number, min: number, max: number): number =>
    Math.max(min, Math.min(max, value));

  const decorItems = tank.decor;
  const hidingDecor = decorItems.filter((d) => getDecorItem(d.itemId)?.isHidingSpot);

  const pickDecor = (preferHiding: boolean) => {
    const pool = preferHiding && hidingDecor.length > 0 ? hidingDecor : decorItems;
    if (pool.length === 0) return null;
    return pool[Math.floor(Math.random() * pool.length)] ?? pool[0] ?? null;
  };

  const pickClusterAnchor = (preferHiding: boolean): { x: number; y: number } => {
    const decor = pickDecor(preferHiding);
    if (decor) {
      return {
        x: clamp(decor.x, minX, maxX),
        y: clamp(decor.y + 6, minY, maxY),
      };
    }
    return {
      x: clamp(b.x + b.width * 0.5 + rand(-b.width * 0.22, b.width * 0.22), minX, maxX),
      y: maxY - 4,
    };
  };

  const pickGrazeTarget = (s: ShrimpEntity): { x: number; y: number } => {
    if (s.lifeStage === 'shrimplet') {
      const anchor = pickClusterAnchor(true);
      return {
        x: clamp(anchor.x + rand(-14, 14), minX, maxX),
        y: clamp(anchor.y + rand(-4, 8), minY, maxY),
      };
    }
    if (s.isBerried) {
      const anchor = pickDecor(true);
      if (anchor) {
        return {
          x: clamp(anchor.x + rand(-12, 12), minX, maxX),
          y: clamp(anchor.y + rand(2, 10), minY, maxY),
        };
      }
      return { x: rand(minX, maxX), y: maxY - rand(0, 12) };
    }
    const decor = Math.random() < 0.4 ? pickDecor(false) : null;
    if (decor) {
      return {
        x: clamp(decor.x + rand(-14, 14), minX, maxX),
        y: clamp(decor.y + rand(4, 12), minY, maxY),
      };
    }
    return { x: rand(minX, maxX), y: maxY - rand(0, 6) };
  };

  const pickRoamTarget = (s: ShrimpEntity): { x: number; y: number } => {
    const sp = getSpeciesDef(s.speciesId);
    const isPlanktonic =
      s.lifeStage === 'shrimplet' && sp?.hatchlingType === 'planktonic_zoea';
    if (isPlanktonic) {
      return {
        x: rand(minX, maxX),
        y: minY + Math.random() * Math.max(12, (maxY - minY) * 0.65),
      };
    }
    if (s.isBerried) {
      const decor = pickDecor(true);
      if (decor) {
        return {
          x: clamp(decor.x + rand(-12, 12), minX, maxX),
          y: clamp(decor.y + rand(4, 10), minY, maxY),
        };
      }
      return { x: rand(minX, maxX), y: maxY - rand(0, 12) };
    }
    if (s.lifeStage === 'shrimplet') {
      const anchor = pickClusterAnchor(false);
      return {
        x: clamp(anchor.x + rand(-20, 20), minX, maxX),
        y: clamp(anchor.y + rand(-8, 10), minY, maxY),
      };
    }
    return { x: rand(minX, maxX), y: maxY - Math.random() * 38 };
  };

  const pickHideTarget = (): { x: number; y: number } => {
    const decor = hidingDecor[0] ?? null;
    const hideX = decor ? decor.x : b.x + 18;
    const hideY = decor ? Math.min(maxY, decor.y + 4) : maxY - 4;
    return {
      x: clamp(hideX + rand(-8, 8), minX, maxX),
      y: clamp(hideY + rand(-4, 4), minY, maxY),
    };
  };

  const setBehavior = (pose: ShrimpVisualPose, s: ShrimpEntity): void => {
    const sp = getSpeciesDef(s.speciesId);
    const isPlanktonic =
      s.lifeStage === 'shrimplet' && sp?.hatchlingType === 'planktonic_zoea';
    const mode = chooseIdleBehavior(Math.random, {
      isShrimplet: s.lifeStage === 'shrimplet',
      isBerried: s.isBerried,
      isPlanktonic,
    });
    if (mode === 'rest') {
      pose.mode = 'rest';
      pose.targetX = pose.x;
      pose.targetY = pose.y;
      pose.waitTimer = rand(1.2, 3.4);
      return;
    }
    if (mode === 'graze') {
      pose.mode = 'graze';
      const target = pickGrazeTarget(s);
      pose.targetX = target.x;
      pose.targetY = target.y;
      pose.waitTimer = 0;
      return;
    }
    pose.mode = 'roam';
    const target = pickRoamTarget(s);
    pose.targetX = target.x;
    pose.targetY = target.y;
    pose.waitTimer = 0;
  };

  const movePose = (pose: ShrimpVisualPose, speed: number, delta: number): number => {
    const dx = pose.targetX - pose.x;
    const dy = pose.targetY - pose.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 0.001) return dist;
    const step = Math.min(dist, speed * delta);
    pose.x += (dx / dist) * step;
    pose.y += (dy / dist) * step;
    if (Math.abs(dx) > 0.3) {
      pose.facing = dx > 0 ? 'right' : 'left';
    }
    return dist;
  };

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
        mode: 'roam',
        modeTimer: 0,
        phase: Math.random() * Math.PI * 2,
      };
      poses.set(s.id, pose);
    }

    if (s.status === 'dead') {
      pose.y = maxY;
      pose.mode = 'rest';
      pose.waitTimer = 0;
      continue;
    }

    // Static frame (e.g. reduced motion): poses exist for hit-testing, but nothing drifts.
    if (dt <= 0) continue;

    const sp = getSpeciesDef(s.speciesId);
    const isShrimplet = s.lifeStage === 'shrimplet';
    const isPlanktonicLarva = isShrimplet && sp?.hatchlingType === 'planktonic_zoea';
    const isZooming = tank.hasActiveZoomies && s.sex === 'male' && s.lifeStage === 'adult';
    const isAcclimating = Boolean(s.acclimatingUntil && Date.parse(s.acclimatingUntil) > nowMs);
    const isStressed = s.status === 'stressed' && !isPlanktonicLarva;
    const baseSpeed = isPlanktonicLarva ? 7 : isShrimplet ? 10 : 16;

    // Startle dart after a tap/tool action nearby
    if (pose.mode === 'startle') {
      pose.modeTimer -= dt;
      const dist = movePose(pose, 40, dt);
      if (pose.modeTimer <= 0 || dist < 2.5) {
        pose.mode = 'roam';
        pose.modeTimer = 0;
        pose.waitTimer = 0;
        pose.targetX = pose.x;
        pose.targetY = pose.y;
      }
      continue;
    }

    // Breeding zoomies for adult males when a saddled female is present
    if (isZooming) {
      if (pose.mode !== 'zoom') {
        pose.mode = 'zoom';
        pose.waitTimer = 0;
        pose.targetX = pose.x;
        pose.targetY = pose.y;
      }
      if (pose.waitTimer > 0) {
        pose.waitTimer -= dt;
        continue;
      }
      const dist = Math.hypot(pose.targetX - pose.x, pose.targetY - pose.y);
      if (dist < 2.5) {
        pose.waitTimer = 0.15;
        pose.targetX = rand(minX, maxX);
        pose.targetY = rand(minY, maxY);
      } else {
        movePose(pose, 38, dt);
      }
      continue;
    }
    if (pose.mode === 'zoom') {
      pose.mode = 'roam';
      pose.waitTimer = 0;
      pose.targetX = pose.x;
      pose.targetY = pose.y;
    }

    // Stressed shrimp retreat to cover and stay low
    if (isStressed) {
      if (pose.mode !== 'hide') {
        pose.mode = 'hide';
        pose.waitTimer = 0;
        const target = pickHideTarget();
        pose.targetX = target.x;
        pose.targetY = target.y;
      }
      if (pose.waitTimer > 0) {
        pose.waitTimer -= dt;
        continue;
      }
      const dist = Math.hypot(pose.targetX - pose.x, pose.targetY - pose.y);
      if (dist < 2.5) {
        pose.waitTimer = rand(0.8, 2.2);
      } else {
        movePose(pose, baseSpeed, dt);
      }
      continue;
    }
    if (pose.mode === 'hide') {
      pose.mode = 'roam';
      pose.waitTimer = 0;
      pose.targetX = pose.x;
      pose.targetY = pose.y;
    }

    // Pellet seeking overrides idle grazing/resting when hungry
    const pellet = !isAcclimating && !isPlanktonicLarva ? tank.pellets[0] : undefined;
    const seekingPellet = Boolean(pellet && s.foodLevel < 85);
    if (seekingPellet && pellet) {
      pose.targetX = pellet.x;
      pose.targetY = pellet.y - 2;
      const dist = Math.hypot(pose.targetX - pose.x, pose.targetY - pose.y);
      if (dist < 3.5) {
        pose.mode = 'graze';
        const lastAte = eatCooldowns.get(pellet.id) ?? 0;
        if (nowMs - lastAte > 2200) {
          eatCooldowns.set(pellet.id, nowMs);
          onEatPellet(pellet.id, s.id);
        }
        pose.waitTimer = 0.6;
      } else {
        pose.mode = 'roam';
        movePose(pose, baseSpeed, dt);
      }
      continue;
    }

    if (pose.waitTimer > 0) {
      pose.waitTimer -= dt;
      continue;
    }
    if (pose.mode === 'rest' || pose.mode === 'graze') {
      setBehavior(pose, s);
      if (pose.mode === 'rest') continue;
    }

    const dist = Math.hypot(pose.targetX - pose.x, pose.targetY - pose.y);
    if (dist < 2.5) {
      if (pose.mode === 'graze') {
        pose.waitTimer = rand(1.4, 4.2);
        pose.targetX = pose.x;
        pose.targetY = pose.y;
      } else {
        setBehavior(pose, s);
      }
    } else {
      movePose(pose, baseSpeed, dt);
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

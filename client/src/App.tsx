import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APP_NAME,
  DECOR_BY_ID,
  HAT_BY_ID,
  JAR_BY_ID,
  SHRIMP_BY_ID,
  SIM_CONFIG,
  applyPlayerAction,
  computeComfortScore,
  createStarterTank,
  simulateElapsedTime,
  type PlacedDecor,
  type SimulationEvent,
  type TankState,
} from '@shrimply/shared';
import {
  type AuthUser,
  type ClientTankAction,
  buyShopItem,
  getActiveTank,
  getMe,
  loginUser,
  logoutUser,
  postTankAction,
  registerUser,
} from './api/client';
import { spriteLoader } from './assets/SpriteLoader';
import { cozyAudio } from './audio/cozyAudio';
import { JournalModal } from './components/JournalModal';
import { ShopModal, type ShopTab } from './components/ShopModal';
import { type ActiveTool, renderTerrarium } from './game/renderer';
import {
  JAR_RECT,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
  addFloatingText,
  createTankVisualWorld,
  scrubAlgaeAt,
  spawnFoodPellets,
  spawnWaterBubbles,
  stepVisualWorld,
  syncAlgaeGridToLevel,
  syncVisualWorldWithTank,
  tapGlass,
} from './game/tankVisuals';
import './styles.css';

const TOOLS: { id: ActiveTool; label: string; hint: string }[] = [
  { id: 'inspect', label: 'Inspect / Collect', hint: 'Click shrimp to inspect, pearls to collect, or tap glass.' },
  { id: 'scraper', label: 'Algae Scraper', hint: 'Click and drag across the jar glass to scrub algae cells.' },
  { id: 'pitcher', label: 'Water Pitcher', hint: 'Click the jar to pour fresh bubbly water.' },
  { id: 'food', label: 'Food Pinch', hint: 'Click inside the jar to drop sinking shrimp pellets.' },
  { id: 'decorate', label: 'Decorate', hint: 'Click decor to select/drag, or place an item from your tray.' },
];

const STARTER_DECOR_TRAY = ['marimo_moss_ball', 'java_moss_tuft', 'driftwood_twig', 'mini_torii_gate'];

function computeIntegerScale(): number {
  const maxW = Math.max(320, window.innerWidth - 48);
  const maxH = Math.max(200, window.innerHeight - 310);
  const scale = Math.floor(Math.min(maxW / VIRTUAL_WIDTH, maxH / VIRTUAL_HEIGHT));
  return Math.max(1, Math.min(3, scale));
}

export function App() {
  const [tank, setTank] = useState<TankState>(() => {
    const starter = createStarterTank({
      id: 'local_starter_tank',
      name: 'Sunlit Desk Jar',
      nowIso: new Date().toISOString(),
    });
    // Seat starter decor cleanly on the jar's substrate floor
    starter.placedDecor = starter.placedDecor.map((d) => {
      const def = DECOR_BY_ID[d.decorId];
      const h = def?.height ?? 14;
      return { ...d, y: Math.min(d.y, JAR_RECT.substrateY - h + 2) };
    });
    // Start with a little algae and 1 collectible pearl so tools are immediately fun to try
    starter.stats.algaeLevel = 32;
    starter.collectibles.push({
      id: 'starter_pearl_1',
      kind: 'molt_pearl',
      pearlValue: SIM_CONFIG.BASE_PEARL_VALUE,
      x: JAR_RECT.waterX + 128,
      y: JAR_RECT.substrateY - 5,
      spawnedAt: starter.lastSimulatedAt,
    });
    return starter;
  });

  const [activeTool, setActiveTool] = useState<ActiveTool>('inspect');
  const [selectedShrimpId, setSelectedShrimpId] = useState<string | null>(null);
  const [selectedDecorId, setSelectedDecorId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Welcome to your cozy shrimp jar! Try scrubbing algae, feeding, or collecting the pearl.',
  );
  const [scale, setScale] = useState<number>(() => computeIntegerScale());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | null>(null);
  const [authEmail, setAuthEmail] = useState('');
  const [authUsername, setAuthUsername] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [showShop, setShowShop] = useState(false);
  const [shopInitialTab, setShopInitialTab] = useState<ShopTab>('shrimp');
  const [showJournal, setShowJournal] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [decorTray, setDecorTray] = useState<string[]>(STARTER_DECOR_TRAY);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tankRef = useRef<TankState>(tank);
  const activeToolRef = useRef<ActiveTool>(activeTool);
  const selectedShrimpRef = useRef<string | null>(selectedShrimpId);
  const selectedDecorRef = useRef<string | null>(selectedDecorId);
  const worldRef = useRef(createTankVisualWorld(tank));
  const cursorRef = useRef({ x: 0, y: 0, inside: false });
  const isPointerDownRef = useRef(false);
  const draggingDecorIdRef = useRef<string | null>(null);

  tankRef.current = tank;
  activeToolRef.current = activeTool;
  selectedShrimpRef.current = selectedShrimpId;
  selectedDecorRef.current = selectedDecorId;

  // Preload any author-supplied sprites
  useEffect(() => {
    spriteLoader.preloadAll();
  }, []);

  const announceSimEvents = useCallback((events: SimulationEvent[]) => {
    for (const ev of events) {
      if (ev.type === 'shrimp_berried') {
        addFloatingText(worldRef.current, 160, 62, 'Berried!', '#F2CC8F');
        setStatusMessage('One of your shrimp is berried with tiny golden eggs!');
      } else if (ev.type === 'shrimplet_hatched') {
        const sp = SHRIMP_BY_ID[ev.speciesId];
        addFloatingText(
          worldRef.current,
          160,
          52,
          ev.isWhimsical ? `Whimsical ${sp?.displayName ?? 'Hatch'}!` : 'New Shrimplet!',
          '#F2CC8F',
        );
        setStatusMessage(
          ev.isWhimsical
            ? `A rare whimsical ${sp?.displayName ?? ev.speciesId} shrimplet hatched!`
            : `A tiny ${sp?.displayName ?? ev.speciesId} shrimplet hatched!`,
        );
      } else if (ev.type === 'species_discovered') {
        const sp = SHRIMP_BY_ID[ev.speciesId];
        addFloatingText(worldRef.current, 160, 42, `Journal +${ev.bonusPearls}`, '#D8F3DC');
        setStatusMessage(
          `Discovered ${sp?.displayName ?? ev.speciesId} in your Shrimp Journal (+${ev.bonusPearls} Pearls)!`,
        );
      } else if (ev.type === 'restoration_bonus') {
        addFloatingText(worldRef.current, 160, 56, `Thriving! +${ev.bonusPearls}`, '#D8F3DC');
        setStatusMessage(`Your shrimp perked right up! +${ev.bonusPearls} restoration Pearls.`);
      } else if (ev.type === 'algae_scrape_bonus') {
        addFloatingText(worldRef.current, 160, 70, `+${ev.bonusPearls} Pearls!`, '#F2CC8F');
        setStatusMessage(`Sparkling glass! Earned +${ev.bonusPearls} bonus Pearls.`);
      }
    }
  }, []);

  const loadCloudTank = useCallback(async () => {
    const res = await getActiveTank();
    const clampedDecor = res.tank.placedDecor.map((d) => {
      const def = DECOR_BY_ID[d.decorId];
      const h = def?.height ?? 14;
      return { ...d, y: Math.min(d.y, JAR_RECT.substrateY - h + 2) };
    });
    const syncedTank = { ...res.tank, placedDecor: clampedDecor };
    setTank(syncedTank);
    syncAlgaeGridToLevel(worldRef.current, syncedTank.stats.algaeLevel);
    announceSimEvents(res.events);
    if (res.elapsedSeconds > 60 && res.events.length === 0) {
      const mins = Math.round(res.elapsedSeconds / 60);
      setStatusMessage(`Cloud synced! Caught up ${mins} min of real-time tank life.`);
    }
  }, [announceSimEvents]);

  // Check for existing cloud session on startup
  useEffect(() => {
    let active = true;
    getMe()
      .then(async ({ user: me }) => {
        if (!active) return;
        setUser(me);
        await loadCloudTank();
      })
      .catch(() => {
        // Offline or not logged in — stay in seamless local preview mode
      });
    return () => {
      active = false;
    };
  }, [loadCloudTank]);

  const syncActionToCloud = useCallback(
    async (action: ClientTankAction) => {
      if (!user) return;
      try {
        const res = await postTankAction(tankRef.current.id, action);
        setTank(res.tank);
        const isActivelyScraping =
          isPointerDownRef.current && activeToolRef.current === 'scraper';
        if (!isActivelyScraping) {
          const effectiveAlgae = Math.max(
            0,
            res.tank.stats.algaeLevel - worldRef.current.pendingAlgaeScrape,
          );
          syncAlgaeGridToLevel(worldRef.current, effectiveAlgae);
        }
      } catch (err) {
        console.warn('[cloud-sync]', err);
      }
    },
    [user],
  );

  // Keep integer canvas scaling responsive on window resize
  useEffect(() => {
    const onResize = () => setScale(computeIntegerScale());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Sync visual entities whenever tank state updates
  useEffect(() => {
    syncVisualWorldWithTank(worldRef.current, tank);
  }, [tank]);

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
  }, []);

  // Periodic local real-time simulation tick (every 10 seconds)
  useEffect(() => {
    const interval = window.setInterval(() => {
      setTank((prev) => {
        const res = simulateElapsedTime(prev, new Date().toISOString());
        const isActivelyScraping =
          isPointerDownRef.current && activeToolRef.current === 'scraper';
        if (!isActivelyScraping) {
          const effectiveAlgae = Math.max(
            0,
            res.state.stats.algaeLevel - worldRef.current.pendingAlgaeScrape,
          );
          syncAlgaeGridToLevel(worldRef.current, effectiveAlgae);
        }
        return res.state;
      });
    }, 10_000);
    return () => window.clearInterval(interval);
  }, []);

  const toVirtualCoords = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const vx = ((e.clientX - rect.left) / rect.width) * VIRTUAL_WIDTH;
    const vy = ((e.clientY - rect.top) / rect.height) * VIRTUAL_HEIGHT;
    return { vx, vy };
  }, []);

  const isInsideJar = (vx: number, vy: number) =>
    vx >= JAR_RECT.waterX &&
    vx <= JAR_RECT.waterX + JAR_RECT.waterWidth &&
    vy >= JAR_RECT.waterY - 6 &&
    vy <= JAR_RECT.substrateY + 8;

  const flushAlgaeScrape = useCallback(() => {
    const pending = worldRef.current.pendingAlgaeScrape;
    if (pending < 0.01) return;
    worldRef.current.pendingAlgaeScrape = 0;

    setTank((prev) => {
      const res = applyPlayerAction(prev, { type: 'SCRAPE_ALGAE', amount: pending }, new Date().toISOString());
      for (const ev of res.events) {
        if (ev.type === 'algae_scrape_bonus') {
          cozyAudio.playPearlChime();
          addFloatingText(worldRef.current, 160, 70, `+${ev.bonusPearls} Pearls!`, '#F2CC8F');
          setStatusMessage(`Sparkling glass! Earned +${ev.bonusPearls} bonus Pearls.`);
        } else if (ev.type === 'restoration_bonus') {
          cozyAudio.playPearlChime();
          addFloatingText(worldRef.current, 160, 56, `Thriving! +${ev.bonusPearls}`, '#D8F3DC');
          setStatusMessage(`Your shrimp perked right up! +${ev.bonusPearls} restoration Pearls.`);
        }
      }
      return res.state;
    });
    void syncActionToCloud({ type: 'SCRAPE_ALGAE', amount: pending });
  }, [syncActionToCloud]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isPointerDownRef.current = true;
    const { vx, vy } = toVirtualCoords(e);
    cursorRef.current = { x: vx, y: vy, inside: true };

    if (activeTool === 'scraper') {
      if (isInsideJar(vx, vy)) {
        if (scrubAlgaeAt(worldRef.current, vx, vy) > 0) {
          cozyAudio.playScrape();
        }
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
        return res.state;
      });
      void syncActionToCloud({ type: 'REFRESH_WATER' });
      return;
    }

    if (activeTool === 'food') {
      if (!isInsideJar(vx, vy)) return;
      if (tank.stats.foodLevel >= SIM_CONFIG.OVERFED_THRESHOLD) {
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
      // Hit-test existing placed decor (topmost first)
      for (let i = tank.placedDecor.length - 1; i >= 0; i--) {
        const d = tank.placedDecor[i]!;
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
    // 1. Check collectibles (Pearls)
    for (const c of tank.collectibles) {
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

    // 2. Check shrimp hit-test
    for (const s of tank.shrimp) {
      const vis = worldRef.current.shrimp.get(s.id);
      if (!vis) continue;
      const hatH = s.hatId ? (HAT_BY_ID[s.hatId]?.height ?? 0) : 0;
      const sy = vis.y + vis.hopOffset;
      if (vx >= vis.x - 3 && vx <= vis.x + 14 && vy >= sy - 3 - hatH && vy <= sy + 10) {
        setSelectedShrimpId(s.id);
        const species = SHRIMP_BY_ID[s.speciesId];
        setStatusMessage(
          `${s.name ?? species?.displayName ?? s.speciesId} (${species?.displayName}) — feeling ${s.mood}!`,
        );
        return;
      }
    }

    // 3. Gentle glass tap makes thriving shrimp hop
    setSelectedShrimpId(null);
    if (isInsideJar(vx, vy)) {
      cozyAudio.playGlassTap();
      tapGlass(worldRef.current, tank);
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
      setTank((prev) => ({
        ...prev,
        placedDecor: prev.placedDecor.map((d) => {
          if (d.id !== targetId) return d;
          const def = DECOR_BY_ID[d.decorId];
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
          return { ...d, x: nx, y: ny };
        }),
      }));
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

  const handleTimeSkip = (hours: number) => {
    setTank((prev) => {
      const futureIso = new Date(Date.parse(prev.lastSimulatedAt) + hours * 3600 * 1000).toISOString();
      const res = simulateElapsedTime(prev, futureIso);
      syncAlgaeGridToLevel(worldRef.current, res.state.stats.algaeLevel);
      if (res.events.length > 0) {
        announceSimEvents(res.events);
      } else {
        setStatusMessage(`Simulated +${hours}h real-time catch-up. Tank mood is now ${res.state.tankMood}.`);
      }
      return res.state;
    });
  };

  const handleShopBuy = async (kind: 'shrimp' | 'decor' | 'jar' | 'hat', itemId: string) => {
    if (user) {
      const res = await buyShopItem({ kind, itemId });
      if (res.tank) {
        setTank(res.tank);
        syncAlgaeGridToLevel(worldRef.current, res.tank.stats.algaeLevel);
      }
      if (kind === 'decor' && !decorTray.includes(itemId)) {
        setDecorTray((prev) => [...prev, itemId]);
      }
      if (kind === 'hat') {
        const hat = HAT_BY_ID[itemId];
        cozyAudio.playPearlChime();
        setStatusMessage(
          `Bought ${hat?.displayName ?? 'a shrimp hat'}! Click a shrimp in Inspect mode to dress them up.`,
        );
      } else {
        setStatusMessage('Purchase complete!');
      }
      return;
    }

    // Local preview mode purchase
    if (kind === 'shrimp') {
      const sp = SHRIMP_BY_ID[itemId];
      if (!sp || sp.shopPrice === null) throw new Error('Cannot buy this shrimp');
      if (tank.pearls < sp.shopPrice) throw new Error('Not enough Pearls');
      setTank((prev) => ({
        ...prev,
        pearls: prev.pearls - sp.shopPrice!,
        shrimp: [
          ...prev.shrimp,
          {
            id: `local_shrimp_${Date.now()}`,
            speciesId: sp.speciesId,
            lifeStage: 'adult',
            ageSeconds: SIM_CONFIG.SHRIMPLET_MATURITY_SECONDS,
            mood: prev.tankMood,
            isBerried: false,
            berriedRemainingSeconds: 0,
            x: 150,
            y: 120,
            facing: 'right',
          },
        ],
        discoveredSpecies: prev.discoveredSpecies.includes(sp.speciesId)
          ? prev.discoveredSpecies
          : [...prev.discoveredSpecies, sp.speciesId],
      }));
      setStatusMessage(`Welcomed a new ${sp.displayName} to your jar!`);
    } else if (kind === 'decor') {
      const d = DECOR_BY_ID[itemId];
      if (!d) throw new Error('Unknown decor');
      if (tank.pearls < d.shopPrice) throw new Error('Not enough Pearls');
      setTank((prev) => ({ ...prev, pearls: prev.pearls - d.shopPrice }));
      if (!decorTray.includes(itemId)) {
        setDecorTray((prev) => [...prev, itemId]);
      }
      setStatusMessage(`Bought ${d.displayName}! Switch to Decorate mode to place it.`);
    } else if (kind === 'hat') {
      const hat = HAT_BY_ID[itemId];
      if (!hat) throw new Error('Unknown hat');
      if (tank.pearls < hat.shopPrice) throw new Error('Not enough Pearls');
      cozyAudio.playPearlChime();
      setTank((prev) => ({
        ...prev,
        pearls: prev.pearls - hat.shopPrice,
        ownedHats: {
          ...prev.ownedHats,
          [hat.hatId]: (prev.ownedHats[hat.hatId] ?? 0) + 1,
        },
      }));
      setStatusMessage(
        `Bought ${hat.displayName}! Click any shrimp in Inspect mode to put it on them.`,
      );
    } else if (kind === 'jar') {
      const j = JAR_BY_ID[itemId];
      if (!j) throw new Error('Unknown jar');
      if (tank.pearls < j.unlockCost) throw new Error('Not enough Pearls');
      setTank((prev) => ({
        ...prev,
        pearls: prev.pearls - j.unlockCost,
        jarId: j.jarId,
      }));
      setStatusMessage(`Upgraded to ${j.displayName}!`);
    }
  };

  const handleEquipHat = (shrimpId: string, hatId: string | null) => {
    const target = tank.shrimp.find((s) => s.id === shrimpId);
    if (!target) return;

    const hat = hatId ? HAT_BY_ID[hatId] : null;
    const shrimpName = target.name ?? SHRIMP_BY_ID[target.speciesId]?.displayName ?? 'Shrimp';

    setTank((prev) => {
      const res = applyPlayerAction(
        prev,
        { type: 'EQUIP_HAT', shrimpId, hatId },
        new Date().toISOString(),
      );
      return res.state;
    });

    const vis = worldRef.current.shrimp.get(shrimpId);
    if (hat && vis) {
      cozyAudio.playPearlChime();
      addFloatingText(worldRef.current, vis.x + 5, vis.y - 8, 'Snazzy!', '#F2CC8F');
    }

    setStatusMessage(
      hat
        ? `${shrimpName} is now wearing the ${hat.displayName}!`
        : `Took off ${shrimpName}'s hat and returned it to your wardrobe.`,
    );
    void syncActionToCloud({ type: 'EQUIP_HAT', shrimpId, hatId });
  };

  const handlePlaceDecor = (decorId: string) => {
    const def = DECOR_BY_ID[decorId];
    const jar = JAR_BY_ID[tank.jarId];
    if (!def || !jar) return;
    if (tank.placedDecor.length >= jar.maxDecorSlots) {
      setStatusMessage(`This jar holds up to ${jar.maxDecorSlots} decor items. Stow one to add another.`);
      return;
    }

    const newDecor: PlacedDecor = {
      id: `decor_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      decorId,
      x: Math.round(JAR_RECT.waterX + 20 + Math.random() * (JAR_RECT.waterWidth - def.width - 40)),
      y: JAR_RECT.substrateY - def.height + 1,
      layer: def.layer,
      flipped: false,
    };

    setTank((prev) => {
      const nextDecor = [...prev.placedDecor, newDecor];
      const nextComfort = computeComfortScore(nextDecor, prev.shrimp.length, prev.jarId);
      return {
        ...prev,
        placedDecor: nextDecor,
        stats: { ...prev.stats, comfortScore: nextComfort },
      };
    });
    setSelectedDecorId(newDecor.id);
    setStatusMessage(`Placed ${def.displayName}! Drag it anywhere in the jar.`);
    void syncActionToCloud({
      type: 'PLACE_DECOR',
      decorId: newDecor.decorId,
      x: newDecor.x,
      y: newDecor.y,
    });
  };

  const handleFlipSelectedDecor = () => {
    if (!selectedDecorId) return;
    setTank((prev) => ({
      ...prev,
      placedDecor: prev.placedDecor.map((d) =>
        d.id === selectedDecorId ? { ...d, flipped: !d.flipped } : d,
      ),
    }));
    void syncActionToCloud({ type: 'FLIP_DECOR', placedDecorId: selectedDecorId });
  };

  const handleStowSelectedDecor = () => {
    if (!selectedDecorId) return;
    const toRemove = selectedDecorId;
    setTank((prev) => {
      const nextDecor = prev.placedDecor.filter((d) => d.id !== toRemove);
      const nextComfort = computeComfortScore(nextDecor, prev.shrimp.length, prev.jarId);
      return {
        ...prev,
        placedDecor: nextDecor,
        stats: { ...prev.stats, comfortScore: nextComfort },
      };
    });
    setSelectedDecorId(null);
    setStatusMessage('Stowed decor back into your tray.');
    void syncActionToCloud({ type: 'REMOVE_DECOR', placedDecorId: toRemove });
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authModalMode) return;
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res =
        authModalMode === 'register'
          ? await registerUser({
              email: authEmail,
              username: authUsername,
              password: authPassword,
            })
          : await loginUser({ email: authEmail, password: authPassword });
      setUser(res.user);
      setAuthModalMode(null);
      setAuthPassword('');
      await loadCloudTank();
      setStatusMessage(`Welcome, ${res.user.username}! Cloud sync is active.`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logoutUser();
    } finally {
      setUser(null);
      setStatusMessage('Signed out. Switched back to local preview mode.');
    }
  };

  const jarDef = JAR_BY_ID[tank.jarId];
  const selectedShrimp = useMemo(
    () => tank.shrimp.find((s) => s.id === selectedShrimpId) ?? null,
    [tank.shrimp, selectedShrimpId],
  );

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand-group">
          <h1 className="brand-title">{APP_NAME}</h1>
          <span className="badge">{jarDef?.displayName ?? 'Starter Jar'}</span>
          <span className={`badge badge-${tank.tankMood}`}>Mood: {tank.tankMood}</span>
        </div>
        <div className="top-actions">
          <span className="pearl-pill">Pearls: {tank.pearls}</span>
          <button
            type="button"
            className="btn-small"
            onClick={() => {
              setShopInitialTab('shrimp');
              setShowShop(true);
            }}
          >
            Shop
          </button>
          <button type="button" className="btn-small" onClick={() => setShowJournal(true)}>
            Journal ({tank.discoveredSpecies.length})
          </button>
          <button
            type="button"
            className="btn-small"
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              cozyAudio.setEnabled(next);
              if (next) cozyAudio.playPearlChime();
            }}
            title="Toggle cozy ambient bubbles and tool sounds"
          >
            {soundEnabled ? 'Sound: On' : 'Sound: Off'}
          </button>
          {user ? (
            <>
              <span className="badge">@{user.username}</span>
              <button type="button" className="btn-small" onClick={handleLogout}>
                Log Out
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn-small"
              onClick={() => {
                setAuthError(null);
                setAuthModalMode('login');
              }}
            >
              Cloud Sync / Sign In
            </button>
          )}
          <button
            type="button"
            className="btn-small"
            onClick={() => handleTimeSkip(12)}
            title="Preview 12 hours of real-time catch-up"
          >
            +12h Preview
          </button>
        </div>
      </header>

      <section className="stage-wrap">
        <div className="canvas-frame">
          <canvas
            ref={canvasRef}
            width={VIRTUAL_WIDTH}
            height={VIRTUAL_HEIGHT}
            className="terrarium-canvas"
            style={{
              width: `${VIRTUAL_WIDTH * scale}px`,
              height: `${VIRTUAL_HEIGHT * scale}px`,
              cursor: activeTool === 'scraper' ? 'none' : activeTool === 'decorate' ? 'grab' : 'pointer',
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => {
              cursorRef.current.inside = false;
              handlePointerUp();
            }}
          />
        </div>
        <div className="status-banner">{statusMessage}</div>
      </section>

      <section className="meters-row" aria-label="Tank health indicators">
        <div className="meter-card">
          <div className="meter-header">
            <span>Clarity</span>
            <span>{Math.round(tank.stats.waterClarity)}%</span>
          </div>
          <div className="meter-track">
            <div
              className="meter-fill"
              style={{
                width: `${Math.round(tank.stats.waterClarity)}%`,
                backgroundColor: tank.stats.waterClarity >= 60 ? '#84A98C' : '#D4A373',
              }}
            />
          </div>
        </div>

        <div className="meter-card">
          <div className="meter-header">
            <span>Food</span>
            <span>{Math.round(tank.stats.foodLevel)}%</span>
          </div>
          <div className="meter-track">
            <div
              className="meter-fill"
              style={{
                width: `${Math.round(tank.stats.foodLevel)}%`,
                backgroundColor:
                  tank.stats.foodLevel > SIM_CONFIG.OVERFED_THRESHOLD
                    ? '#E07A5F'
                    : tank.stats.foodLevel >= SIM_CONFIG.FOOD_SWEET_MIN
                      ? '#84A98C'
                      : '#D4A373',
              }}
            />
          </div>
        </div>

        <div className="meter-card">
          <div className="meter-header">
            <span>Algae</span>
            <span>{Math.round(tank.stats.algaeLevel)}%</span>
          </div>
          <div className="meter-track">
            <div
              className="meter-fill"
              style={{
                width: `${Math.round(tank.stats.algaeLevel)}%`,
                backgroundColor:
                  tank.stats.algaeLevel <= SIM_CONFIG.ALGAE_SWEET_MAX
                    ? '#84A98C'
                    : tank.stats.algaeLevel <= 65
                      ? '#D4A373'
                      : '#E07A5F',
              }}
            />
          </div>
        </div>

        <div className="meter-card">
          <div className="meter-header">
            <span>Comfort</span>
            <span>{Math.round(tank.stats.comfortScore)}%</span>
          </div>
          <div className="meter-track">
            <div
              className="meter-fill"
              style={{
                width: `${Math.round(tank.stats.comfortScore)}%`,
                backgroundColor: '#52796F',
              }}
            />
          </div>
        </div>
      </section>

      <nav className="tool-dock" aria-label="Caretaking tools">
        {TOOLS.map((tool) => (
          <button
            key={tool.id}
            type="button"
            className={`tool-btn ${activeTool === tool.id ? 'active' : ''}`}
            onClick={() => {
              setActiveTool(tool.id);
              setStatusMessage(tool.hint);
            }}
          >
            {tool.label}
          </button>
        ))}
      </nav>

      {activeTool === 'decorate' && (
        <section className="sub-panel">
          <div className="decor-tray">
            <strong>Place Decor ({tank.placedDecor.length}/{jarDef?.maxDecorSlots ?? 4}):</strong>
            {decorTray.map((decorId) => {
              const def = DECOR_BY_ID[decorId];
              if (!def) return null;
              return (
                <button
                  key={decorId}
                  type="button"
                  className="btn-small"
                  onClick={() => handlePlaceDecor(decorId)}
                >
                  + {def.displayName}
                </button>
              );
            })}
          </div>
          {selectedDecorId && (
            <div className="decor-tray">
              <button type="button" className="btn-small" onClick={handleFlipSelectedDecor}>
                Flip
              </button>
              <button type="button" className="btn-small" onClick={handleStowSelectedDecor}>
                Stow
              </button>
            </div>
          )}
        </section>
      )}

      {selectedShrimp && activeTool === 'inspect' && (
        <section className="sub-panel">
          <div>
            <strong>{selectedShrimp.name ?? 'Shrimp'}</strong> —{' '}
            {SHRIMP_BY_ID[selectedShrimp.speciesId]?.displayName} ({selectedShrimp.lifeStage})
            {' · '}Mood: <strong>{selectedShrimp.mood}</strong>
            {selectedShrimp.isBerried ? ' · Berried!' : ''}
          </div>
          <div className="decor-tray">
            <strong>Hat:</strong>
            {selectedShrimp.hatId && HAT_BY_ID[selectedShrimp.hatId] ? (
              <>
                <span className="badge">{HAT_BY_ID[selectedShrimp.hatId]!.displayName}</span>
                <button
                  type="button"
                  className="btn-small"
                  onClick={() => handleEquipHat(selectedShrimp.id, null)}
                >
                  Take Off
                </button>
              </>
            ) : (
              <span className="badge">None</span>
            )}
            {Object.entries(tank.ownedHats)
              .filter(([, qty]) => qty > 0)
              .map(([hatId, qty]) => {
                const hat = HAT_BY_ID[hatId];
                if (!hat) return null;
                return (
                  <button
                    key={hatId}
                    type="button"
                    className="btn-small"
                    onClick={() => handleEquipHat(selectedShrimp.id, hatId)}
                  >
                    Wear {hat.displayName}
                    {qty > 1 ? ` (${qty})` : ''}
                  </button>
                );
              })}
            <button
              type="button"
              className="btn-small"
              onClick={() => {
                setShopInitialTab('hats');
                setShowShop(true);
              }}
            >
              Buy Hats
            </button>
          </div>
        </section>
      )}

      {showShop && (
        <ShopModal
          tank={tank}
          initialTab={shopInitialTab}
          onBuy={handleShopBuy}
          onClose={() => setShowShop(false)}
        />
      )}

      {showJournal && (
        <JournalModal
          discoveredSpecies={tank.discoveredSpecies}
          onClose={() => setShowJournal(false)}
        />
      )}

      {authModalMode && (
        <div className="modal-backdrop" onClick={() => setAuthModalMode(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h2>{authModalMode === 'login' ? 'Sign In to Cloud Sync' : 'Create Cozy Account'}</h2>
            <form className="modal-form" onSubmit={handleAuthSubmit}>
              <input
                type="email"
                className="modal-input"
                placeholder="Email"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                required
              />
              {authModalMode === 'register' && (
                <input
                  type="text"
                  className="modal-input"
                  placeholder="Username"
                  value={authUsername}
                  onChange={(e) => setAuthUsername(e.target.value)}
                  required
                />
              )}
              <input
                type="password"
                className="modal-input"
                placeholder="Password (min 6 chars)"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                minLength={6}
                required
              />
              {authError && <div className="modal-error">{authError}</div>}
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-small"
                  onClick={() =>
                    setAuthModalMode(authModalMode === 'login' ? 'register' : 'login')
                  }
                >
                  {authModalMode === 'login' ? 'Need an account?' : 'Have an account?'}
                </button>
                <button type="submit" className="tool-btn active" disabled={authBusy}>
                  {authBusy ? 'Saving...' : authModalMode === 'login' ? 'Sign In' : 'Register'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

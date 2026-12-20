import { useState } from 'react';
import { CONSUMABLE_CATALOG, type UserProfile } from '@shrimply/shared';
import type { ActiveTool } from '../hooks/useTankCanvas';
import { Modal } from './Modal';
import {
  FeedIcon,
  HardwareIcon,
  NetIcon,
  ScrapeIcon,
  TestIcon,
  ToolsIcon,
  WaterIcon,
} from './icons';

interface ToolDockProps {
  user: UserProfile;
  activeTool: ActiveTool;
  selectedFoodId: string;
  onSelectTool: (tool: ActiveTool) => void;
  onSelectFood: (foodId: string) => void;
  onOpenTestKit: () => void;
  onOpenWaterPrep: () => void;
  onOpenHardware: () => void;
}

const FOODS = CONSUMABLE_CATALOG.filter((c) => c.category === 'food');

export function ToolDock({
  user,
  activeTool,
  selectedFoodId,
  onSelectTool,
  onSelectFood,
  onOpenTestKit,
  onOpenWaterPrep,
  onOpenHardware,
}: ToolDockProps) {
  const [showTools, setShowTools] = useState(false);

  return (
    <>
      <nav className="tool-dock tool-dock-desktop" aria-label="Tank tools" data-tour="tool-dock">
        <button
          type="button"
          className={`dock-btn ${activeTool === 'net' ? 'dock-btn-active' : ''}`}
          aria-pressed={activeTool === 'net'}
          aria-label="Net / Grading Cup"
          title="Net / Grading Cup — click a shrimp to inspect"
          onClick={() => onSelectTool('net')}
        >
          <NetIcon size={17} />
          <span>Net / Cup</span>
        </button>

        <button
          type="button"
          className="dock-btn"
          title="Open the Water Test Kit"
          onClick={onOpenTestKit}
        >
          <TestIcon size={17} />
          <span>Water Test Kit</span>
        </button>

        <button
          type="button"
          className="dock-btn"
          aria-label="Water Prep & Cycle"
          title="Water Prep & Cycle"
          onClick={onOpenWaterPrep}
        >
          <WaterIcon size={17} />
          <span>Water Prep</span>
        </button>

        <div className="dock-feed-group">
          <button
            type="button"
            className={`dock-btn ${activeTool === 'feed' ? 'dock-btn-active' : ''}`}
            aria-pressed={activeTool === 'feed'}
            aria-label="Feed — click tank to drop food"
            title="Feed (Click Tank)"
            onClick={() => onSelectTool('feed')}
          >
            <FeedIcon size={17} />
            <span>Feed</span>
          </button>
          <select
            aria-label="Food type"
            title={FOODS.find((f) => f.itemId === selectedFoodId)?.displayName}
            value={selectedFoodId}
            onChange={(e) => onSelectFood(e.target.value)}
            className="dock-select"
          >
            {FOODS.map((f) => (
              <option key={f.itemId} value={f.itemId}>
                {f.displayName} ({user.inventory[f.itemId] ?? 0})
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          className={`dock-btn ${activeTool === 'scrape' ? 'dock-btn-active' : ''}`}
          aria-pressed={activeTool === 'scrape'}
          title="Algae Scraper — drag across the tank glass"
          onClick={() => onSelectTool('scrape')}
        >
          <ScrapeIcon size={17} />
          <span>Algae Scraper</span>
        </button>

        <button
          type="button"
          className="dock-btn"
          aria-label="Hardware & Scape"
          title="Hardware & Scape"
          onClick={onOpenHardware}
        >
          <HardwareIcon size={17} />
          <span>Hardware &amp; Scape</span>
        </button>
      </nav>

      <div className="mobile-dock">
        {activeTool === 'feed' && (
          <div className="mobile-feed-bar">
            <span className="mobile-feed-bar-label">
              <FeedIcon size={16} />
              Food
            </span>
            <select
              aria-label="Food type"
              value={selectedFoodId}
              onChange={(e) => onSelectFood(e.target.value)}
            >
              {FOODS.map((f) => (
                <option key={f.itemId} value={f.itemId}>
                  {f.displayName} ({user.inventory[f.itemId] ?? 0})
                </option>
              ))}
            </select>
          </div>
        )}

        {activeTool === 'scrape' && (
          <div className="mobile-mode-bar" role="status">
            <ScrapeIcon size={16} />
            <span>Algae Scraper active — drag across the tank glass.</span>
          </div>
        )}

        <nav className="mobile-tool-dock" aria-label="Tank tools" data-tour="tool-dock">
          <button
            type="button"
            className={`mobile-dock-btn ${activeTool === 'net' ? 'mobile-dock-btn-active' : ''}`}
            aria-pressed={activeTool === 'net'}
            onClick={() => onSelectTool('net')}
          >
            <NetIcon size={22} />
            <span>Net</span>
          </button>
          <button
            type="button"
            className={`mobile-dock-btn ${activeTool === 'feed' ? 'mobile-dock-btn-active' : ''}`}
            aria-pressed={activeTool === 'feed'}
            onClick={() => onSelectTool('feed')}
          >
            <FeedIcon size={22} />
            <span>Feed</span>
          </button>
          <button
            type="button"
            className="mobile-dock-btn"
            aria-haspopup="dialog"
            onClick={onOpenTestKit}
          >
            <TestIcon size={22} />
            <span>Test</span>
          </button>
          <button
            type="button"
            className="mobile-dock-btn"
            aria-haspopup="dialog"
            onClick={onOpenWaterPrep}
          >
            <WaterIcon size={22} />
            <span>Water</span>
          </button>
          <button
            type="button"
            className={`mobile-dock-btn ${activeTool === 'scrape' ? 'mobile-dock-btn-active' : ''}`}
            aria-haspopup="dialog"
            aria-label={
              activeTool === 'scrape' ? 'Tools, Algae Scraper active' : 'Tools'
            }
            onClick={() => setShowTools(true)}
          >
            <ToolsIcon size={22} />
            <span>Tools</span>
          </button>
        </nav>
      </div>

      {showTools && (
        <Modal title="Tank Tools" onClose={() => setShowTools(false)} closeOnBackdrop={false}>
          <div className="tool-sheet">
            <label className="tool-sheet-label">
              Food type
              <select
                aria-label="Food type"
                value={selectedFoodId}
                onChange={(e) => onSelectFood(e.target.value)}
              >
                {FOODS.map((f) => (
                  <option key={f.itemId} value={f.itemId}>
                    {f.displayName} ({user.inventory[f.itemId] ?? 0})
                  </option>
                ))}
              </select>
            </label>

            <div className="tool-sheet-actions">
              <button
                type="button"
                className="tool-sheet-action"
                onClick={() => {
                  onSelectTool('scrape');
                  setShowTools(false);
                }}
              >
                <span className="tool-sheet-icon">
                  <ScrapeIcon size={20} />
                </span>
                <span className="tool-sheet-copy">
                  <strong>Algae Scraper</strong>
                  <small>Drag across the viewing glass to scrub algae cells away.</small>
                </span>
              </button>
              <button
                type="button"
                className="tool-sheet-action"
                onClick={() => {
                  setShowTools(false);
                  onOpenHardware();
                }}
              >
                <span className="tool-sheet-icon">
                  <HardwareIcon size={20} />
                </span>
                <span className="tool-sheet-copy">
                  <strong>Hardware &amp; Scape</strong>
                  <small>Install equipment, place plants, decor, and botanicals.</small>
                </span>
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

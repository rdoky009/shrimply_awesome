import { CONSUMABLE_CATALOG, type UserProfile } from '@shrimply/shared';
import type { ActiveTool } from '../hooks/useTankCanvas';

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
  return (
    <div className="tool-dock">
      <button
        type="button"
        className={`dock-btn ${activeTool === 'net' ? 'dock-btn-active' : ''}`}
        aria-pressed={activeTool === 'net'}
        onClick={() => onSelectTool('net')}
      >
        Net / Grading Cup
      </button>

      <button type="button" className="dock-btn" onClick={onOpenTestKit}>
        Water Test Kit
      </button>

      <button type="button" className="dock-btn" onClick={onOpenWaterPrep}>
        Water Prep &amp; Cycle
      </button>

      <div className="dock-feed-group">
        <button
          type="button"
          className={`dock-btn ${activeTool === 'feed' ? 'dock-btn-active' : ''}`}
          aria-pressed={activeTool === 'feed'}
          onClick={() => onSelectTool('feed')}
        >
          Feed (Click Tank)
        </button>
        <select
          aria-label="Food type"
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
        onClick={() => onSelectTool('scrape')}
      >
        Algae Scraper
      </button>

      <button type="button" className="dock-btn" onClick={onOpenHardware}>
        Hardware &amp; Scape
      </button>
    </div>
  );
}

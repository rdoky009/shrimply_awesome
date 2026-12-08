import type { ActiveTool } from '../game/renderer';

export const TOOLS: { id: ActiveTool; label: string; hint: string }[] = [
  { id: 'inspect', label: 'Inspect / Collect', hint: 'Click shrimp to inspect, pearls to collect, or tap glass.' },
  { id: 'scraper', label: 'Algae Scraper', hint: 'Click and drag across the jar glass to scrub algae cells.' },
  { id: 'pitcher', label: 'Water Pitcher', hint: 'Click the jar to pour fresh bubbly water.' },
  { id: 'food', label: 'Food Pinch', hint: 'Click inside the jar to drop 1 sinking pellet. Hungry shrimp (<85%) will nibble it!' },
  { id: 'decorate', label: 'Decorate', hint: 'Click decor to select/drag, or place an item from your inventory.' },
];

interface ToolDockProps {
  activeTool: ActiveTool;
  onSelectTool: (tool: ActiveTool, hint: string) => void;
}

export function ToolDock({ activeTool, onSelectTool }: ToolDockProps) {
  return (
    <nav className="tool-dock" aria-label="Caretaking tools">
      {TOOLS.map((tool) => (
        <button
          key={tool.id}
          type="button"
          className={`tool-btn ${activeTool === tool.id ? 'active' : ''}`}
          onClick={() => onSelectTool(tool.id, tool.hint)}
        >
          {tool.label}
        </button>
      ))}
    </nav>
  );
}

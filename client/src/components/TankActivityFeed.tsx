import { useState } from 'react';
import type { ActivityEntry, ActivityKind } from '../utils/activityLog';
import { formatElapsedAgo } from '../utils/time';

export interface TankActivityFeedProps {
  entries: readonly ActivityEntry[];
  nowMs: number;
  onClear: () => void;
}

const PREVIEW_ACTIVITY_COUNT = 4;
const ACTIVITY_ICONS: Record<ActivityKind, string> = {
  success: '✓',
  warning: '▲',
  danger: '!',
  info: '•',
};

export function TankActivityFeed({
  entries,
  nowMs,
  onClear,
}: TankActivityFeedProps) {
  const [expanded, setExpanded] = useState(false);
  const newestFirst = entries.slice().reverse();
  const visible = expanded ? newestFirst : newestFirst.slice(0, PREVIEW_ACTIVITY_COUNT);

  return (
    <section
      className="activity-panel"
      id="tank-activity-feed"
      tabIndex={-1}
      aria-label="Tank activity feed"
    >
      <div className="activity-header">
        <strong>TANK ACTIVITY</strong>
        {entries.length > 0 && (
          <button type="button" className="btn-small" onClick={onClear}>
            Clear
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <p className="muted-note">Tank is quiet — events will appear here.</p>
      ) : (
        <>
          <ol
            className="activity-list"
            tabIndex={0}
            aria-label="Tank activity entries"
          >
            {visible.map((entry) => (
              <li
                key={entry.id}
                className={`activity-item activity-kind-${entry.kind}`}
              >
                <span className="activity-badge" aria-hidden="true">
                  {ACTIVITY_ICONS[entry.kind]}
                </span>
                <div className="activity-body">
                  <span>{entry.message}</span>
                  <div className="activity-meta">
                    {entry.tankName && (
                      <span className="activity-tank">{entry.tankName}</span>
                    )}
                    <time dateTime={entry.timestamp}>
                      {formatElapsedAgo(entry.timestamp, nowMs)}
                    </time>
                  </div>
                </div>
              </li>
            ))}
          </ol>
          {newestFirst.length > PREVIEW_ACTIVITY_COUNT && (
            <button
              type="button"
              className="btn-small"
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? 'Show latest' : `View all (${entries.length})`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

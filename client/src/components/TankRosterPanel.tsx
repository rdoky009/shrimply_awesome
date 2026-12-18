import { getGradeBadge, getSpeciesDef, type ShrimpEntity } from '@shrimply/shared';
import { FeedIcon, ScrapeIcon } from './icons';

interface TankRosterPanelProps {
  shrimp: ShrimpEntity[];
  selectedShrimpId: string | null;
  actionPending: boolean;
  onInspect: (shrimpId: string) => void;
  onFeed: () => void;
  onScrape: () => void;
  foodLabel?: string;
}

/** Keyboard- and screen-reader-accessible roster of tank shrimp plus quick care actions. */
export function TankRosterPanel({
  shrimp,
  selectedShrimpId,
  actionPending,
  onInspect,
  onFeed,
  onScrape,
  foodLabel,
}: TankRosterPanelProps) {
  return (
    <section className="tank-roster" aria-label="Tank roster and quick actions">
      <h2 className="sr-only">Tank roster and quick actions</h2>

      <div className="tank-roster-actions">
        <button
          type="button"
          className="btn-small roster-action"
          disabled={actionPending}
          onClick={onFeed}
          title={foodLabel ? `Drop ${foodLabel} into the tank` : 'Drop food into the tank'}
        >
          <span className="roster-action-main">
            <FeedIcon size={16} />
            <span>Drop Food</span>
          </span>
          {foodLabel && <small className="roster-action-sub">{foodLabel}</small>}
        </button>
        <button
          type="button"
          className="btn-small roster-action"
          disabled={actionPending}
          onClick={onScrape}
        >
          <span className="roster-action-main">
            <ScrapeIcon size={16} />
            <span>Scrape Algae</span>
          </span>
          <small className="roster-action-sub">Clean viewing glass</small>
        </button>
      </div>

      {shrimp.length === 0 ? (
        <p className="muted-note">No shrimp in this tank yet.</p>
      ) : (
        <div className="tank-roster-list">
          {shrimp.map((s) => {
            const sp = getSpeciesDef(s.speciesId);
            const speciesName = sp?.displayName ?? s.speciesId;
            const displayName = s.nickname ?? speciesName;
            const badge = getGradeBadge(s.speciesId, s.gradeScore);
            const isDead = s.status === 'dead';
            const sexWord = s.sex === 'female' ? 'female' : 'male';
            const sexSymbol = s.sex === 'female' ? '♀' : '♂';
            const namedSpecies = s.nickname ? ` (${speciesName})` : '';
            const ariaLabel = isDead
              ? `Inspect ${displayName}${namedSpecies} (dead)`
              : `Inspect ${displayName}${namedSpecies} ${sexWord}, grade ${badge.tier} — ${Math.round(s.gradeScore)}/100`;

            return (
              <button
                key={s.id}
                type="button"
                className="btn-small roster-chip"
                aria-label={ariaLabel}
                aria-pressed={s.id === selectedShrimpId}
                onClick={() => onInspect(s.id)}
              >
                <span aria-hidden="true">
                  {displayName} · {sexSymbol} · {badge.tier}
                  {isDead ? ' · dead' : ''}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

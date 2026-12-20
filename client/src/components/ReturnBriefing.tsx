import type { ReturnBriefingData } from '../utils/returnBriefing';

interface ReturnBriefingProps {
  briefing: ReturnBriefingData;
  onRunPrimaryAction: () => void;
  onOpenTank: (tankId: string) => void;
  onViewActivity: () => void;
  onDismiss: () => void;
}

const CATEGORY_LABELS = {
  colony: 'Colony',
  tank: 'Tank',
  safety: 'Safety',
} as const;

export function ReturnBriefing({
  briefing,
  onRunPrimaryAction,
  onOpenTank,
  onViewActivity,
  onDismiss,
}: ReturnBriefingProps) {
  const primary = briefing.primaryAction;
  return (
    <section className="return-briefing" aria-label="Return briefing">
      <div className="return-briefing-header">
        <div className="return-briefing-title-group">
          <span className="section-icon" aria-hidden="true">
            ☼
          </span>
          <strong className="return-briefing-title">WHILE YOU WERE AWAY</strong>
        </div>
        <button type="button" className="btn-small" onClick={onDismiss}>
          Got it
        </button>
      </div>

      <p className="return-briefing-headline" aria-live="polite">
        {briefing.headline}
      </p>

      {briefing.isCalm && (
        <p className="return-briefing-calm">
          No losses or warnings while you were away — {briefing.rackLivingCount} shrimp across{' '}
          {briefing.tankCount} {briefing.tankCount === 1 ? 'tank' : 'tanks'}.
        </p>
      )}

      {briefing.tankSections.length > 0 && (
        <div className="return-briefing-tanks">
          {briefing.tankSections.map((section) => (
            <section
              key={section.tankId}
              className="return-briefing-tank"
              aria-label={`${section.tankName} briefing summary`}
            >
              <div className="return-briefing-tank-head">
                <strong>{section.tankName}</strong>
                {section.isActive ? (
                  <span className="return-briefing-active-badge">Active</span>
                ) : (
                  <button
                    type="button"
                    className="btn-small return-briefing-open-tank"
                    onClick={() => onOpenTank(section.tankId)}
                  >
                    Open Tank
                  </button>
                )}
              </div>
              <ul className="return-briefing-items">
                {section.items.map((item) => (
                  <li
                    key={item.id}
                    className={`return-briefing-item return-briefing-tone-${item.tone}`}
                  >
                    <span className="return-briefing-category">
                      {CATEGORY_LABELS[item.category]}
                    </span>
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <div className="return-briefing-actions">
        {primary && (
          <button
            type="button"
            className={`btn-small return-briefing-primary ${
              primary.step.tone === 'danger' ? 'btn-warning' : 'btn-accent'
            }`}
            onClick={onRunPrimaryAction}
          >
            {primary.tankName} · {primary.step.title}
          </button>
        )}
        <button type="button" className="btn-small" onClick={onViewActivity}>
          View Tank Activity
        </button>
      </div>
    </section>
  );
}

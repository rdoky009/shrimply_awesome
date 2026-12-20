import { useId } from 'react';
import type { NextStep } from '../utils/nextSteps';
import { BookIcon } from './icons';

export interface DayBookProps {
  steps: readonly NextStep[];
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onRunStep: (step: NextStep) => void;
}

export function DayBook({
  steps,
  collapsed,
  onToggleCollapsed,
  onRunStep,
}: DayBookProps) {
  const panelId = useId();
  const summary =
    steps.length === 0
      ? 'All calm'
      : `${steps.length} next step${steps.length === 1 ? '' : 's'}`;

  return (
    <section
      className="day-book"
      aria-label="Breeder's Day Book next steps"
      data-tour="daybook"
    >
      <div className="day-book-header">
        <div className="day-book-title-group">
          <span className="section-icon" aria-hidden="true">
            <BookIcon size={15} />
          </span>
          <strong className="day-book-title">BREEDER&apos;S DAY BOOK</strong>
          <span className="day-book-summary">{summary}</span>
        </div>
        <button
          type="button"
          className="btn-small"
          aria-expanded={!collapsed}
          aria-controls={panelId}
          onClick={onToggleCollapsed}
        >
          {collapsed ? 'Show' : 'Hide'}
        </button>
      </div>
      <div id={panelId} className="day-book-body">
        {!collapsed &&
          (steps.length === 0 ? (
            <p className="muted-note day-book-calm">
              Tank is stable — no urgent next steps. Keep an eye on the Water Log and enjoy
              the colony.
            </p>
          ) : (
            <ol className="day-book-list">
              {steps.map((step) => (
                <li key={step.id} className={`day-book-step tone-${step.tone}`}>
                  <div className="day-book-step-copy">
                    <strong>{step.title}</strong>
                    <p className="muted-note">{step.detail}</p>
                  </div>
                  <button
                    type="button"
                    className={`btn-small ${
                      step.tone === 'danger' ? 'btn-warning' : 'btn-accent'
                    }`}
                    onClick={() => onRunStep(step)}
                  >
                    {step.actionLabel}
                  </button>
                </li>
              ))}
            </ol>
          ))}
      </div>
    </section>
  );
}

import { useId, useState } from 'react';
import {
  FIRST_DAY_TASKS,
  isFirstDayComplete,
  type FirstDayTaskId,
} from '../utils/firstDayChecklist';
import { ChecklistIcon } from './icons';

interface FirstDayChecklistProps {
  completedTaskIds: readonly FirstDayTaskId[];
  hidden: boolean;
  onDismiss: () => void;
}

export function FirstDayChecklist({
  completedTaskIds,
  hidden,
  onDismiss,
}: FirstDayChecklistProps) {
  const [collapsed, setCollapsed] = useState(true);
  const panelId = useId();

  if (hidden) return null;

  const completed = new Set(completedTaskIds);
  const doneCount = FIRST_DAY_TASKS.filter((task) => completed.has(task.id)).length;
  const allDone = isFirstDayComplete(completedTaskIds);

  return (
    <section className="first-day" aria-label="First Day beginner checklist">
      <div className="first-day-header">
        <div className="first-day-title-group">
          <span className="section-icon" aria-hidden="true">
            <ChecklistIcon size={15} />
          </span>
          <strong className="first-day-title">FIRST DAY</strong>
          <span className="first-day-summary">
            {doneCount} / {FIRST_DAY_TASKS.length}
          </span>
          {allDone && <span className="badge first-day-complete-badge">COMPLETE</span>}
        </div>
        <button
          type="button"
          className="btn-small"
          aria-expanded={!collapsed}
          aria-controls={panelId}
          onClick={() => setCollapsed((prev) => !prev)}
        >
          {collapsed ? 'Show' : 'Hide'}
        </button>
      </div>

      <div
        className="first-day-progress"
        role="progressbar"
        aria-label="First Day checklist progress"
        aria-valuemin={0}
        aria-valuemax={FIRST_DAY_TASKS.length}
        aria-valuenow={doneCount}
      >
        <div
          className="first-day-progress-fill"
          style={{ width: `${(doneCount / FIRST_DAY_TASKS.length) * 100}%` }}
        />
      </div>

      {!collapsed && (
        <div id={panelId} className="first-day-body">
          {allDone && (
            <p className="first-day-celebrate">
              First Day complete — you know your way around the room!
            </p>
          )}
          <ul className="first-day-list">
            {FIRST_DAY_TASKS.map((task) => {
              const done = completed.has(task.id);
              return (
                <li
                  key={task.id}
                  className={`first-day-task${done ? ' first-day-task-done' : ''}`}
                >
                  <span className="first-day-check" aria-hidden="true">
                    {done ? '✓' : '○'}
                  </span>
                  <span className="first-day-task-copy">
                    <strong>{task.title}</strong>
                    <small>{task.detail}</small>
                  </span>
                  <span className="sr-only">{done ? 'Completed' : 'Not completed'}</span>
                </li>
              );
            })}
          </ul>
          <div className="first-day-footer">
            <button
              type="button"
              className={`btn-small${allDone ? ' btn-accent' : ''}`}
              onClick={onDismiss}
            >
              Dismiss checklist
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

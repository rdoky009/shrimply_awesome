import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { HANDBOOK_TABS, type HandbookTabId } from '../utils/handbookContent';
import { Modal } from './Modal';

interface HandbookModalProps {
  onStartTour: () => void;
  onClose: () => void;
}

export function HandbookModal({ onStartTour, onClose }: HandbookModalProps) {
  const [activeTabId, setActiveTabId] = useState<HandbookTabId>('start');
  const tabRefs = useRef<Partial<Record<HandbookTabId, HTMLButtonElement | null>>>({});
  const baseId = useId();

  const activeTab = HANDBOOK_TABS.find((tab) => tab.id === activeTabId) ?? HANDBOOK_TABS[0]!;
  const panelId = `${baseId}-panel-${activeTab.id}`;
  const activeTabButtonId = `${baseId}-tab-${activeTab.id}`;

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % HANDBOOK_TABS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + HANDBOOK_TABS.length) % HANDBOOK_TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = HANDBOOK_TABS.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = HANDBOOK_TABS[nextIndex]!;
    setActiveTabId(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  };

  return (
    <Modal title="Breeder's Handbook" onClose={onClose} size="xl">
      <div className="handbook">
        <div className="tab-strip handbook-tabs" role="tablist" aria-label="Handbook topics">
          {HANDBOOK_TABS.map((tab, index) => {
            const isActive = tab.id === activeTab.id;
            return (
              <button
                key={tab.id}
                ref={(node) => {
                  tabRefs.current[tab.id] = node;
                }}
                id={`${baseId}-tab-${tab.id}`}
                type="button"
                role="tab"
                className={`btn-small ${isActive ? 'btn-accent' : ''}`}
                aria-selected={isActive}
                aria-controls={`${baseId}-panel-${tab.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => setActiveTabId(tab.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div
          className="handbook-panel"
          id={panelId}
          role="tabpanel"
          aria-labelledby={activeTabButtonId}
          tabIndex={0}
        >
          {activeTab.sections.map((section) => (
            <section key={section.heading} className="handbook-section panel-section">
              <h3>{section.heading}</h3>
              {section.paragraphs?.map((paragraph) => (
                <p key={paragraph} className="handbook-copy">
                  {paragraph}
                </p>
              ))}
              {section.callout && <p className="handbook-callout">{section.callout}</p>}
              {section.bullets && (
                <ul className="handbook-list">
                  {section.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              )}
              {section.terms && (
                <dl className="handbook-terms">
                  {section.terms.map((term) => (
                    <div key={term.term} className="handbook-term">
                      <dt>{term.term}</dt>
                      <dd>{term.description}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          ))}
        </div>
      </div>

      <div className="modal-footer-row handbook-footer">
        <button type="button" className="btn-small btn-accent" onClick={onStartTour}>
          Take the 60-second tour
        </button>
      </div>
    </Modal>
  );
}

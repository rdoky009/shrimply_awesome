import { useEffect, useState } from 'react';
import { SHRIMP_CATALOG } from '@shrimply/shared';
import { getJournal } from '../api/client';

interface JournalModalProps {
  discoveredSpecies: string[];
  discoveredAt: Record<string, string>;
  isAuthenticated: boolean;
  onClose: () => void;
}

function formatDiscoveryDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function JournalModal({
  discoveredSpecies,
  discoveredAt,
  isAuthenticated,
  onClose,
}: JournalModalProps) {
  const [cloudDates, setCloudDates] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    getJournal()
      .then((res) => {
        if (!active) return;
        const map: Record<string, string> = {};
        for (const entry of res.entries) {
          if (entry.discovered && entry.discoveredAt) {
            map[entry.speciesId] = entry.discoveredAt;
          }
        }
        setCloudDates(map);
      })
      .catch(() => {
        // Fall back to tank's local discoveredAt map
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const mergedDates = { ...discoveredAt, ...cloudDates };
  const discoveredSet = new Set([...discoveredSpecies, ...Object.keys(mergedDates)]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header-row">
          <h2>
            Shrimp Journal ({discoveredSet.size}/{SHRIMP_CATALOG.length})
          </h2>
          <button type="button" className="btn-small" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="catalog-grid">
          {SHRIMP_CATALOG.map((species) => {
            const discovered = discoveredSet.has(species.speciesId);
            const firstSeenIso = mergedDates[species.speciesId];
            return (
              <div
                key={species.speciesId}
                className={`catalog-card ${discovered ? '' : 'catalog-undiscovered'}`}
              >
                <div className="catalog-title-row">
                  <span
                    className="color-swatch"
                    style={{
                      backgroundColor: discovered ? species.placeholderColor : '#9EA7A2',
                    }}
                  />
                  <strong>{discovered ? species.displayName : '???'}</strong>
                  <span className="badge">{species.category}</span>
                </div>
                <p className="catalog-desc">
                  {discovered ? species.lore : `Hint: ${species.unlockHint}`}
                </p>
                {discovered && firstSeenIso && (
                  <div className="catalog-footer">
                    <span className="badge" title={firstSeenIso}>
                      Discovered {formatDiscoveryDate(firstSeenIso)}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

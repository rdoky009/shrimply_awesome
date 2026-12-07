import { SHRIMP_CATALOG } from '@shrimply/shared';

interface JournalModalProps {
  discoveredSpecies: string[];
  onClose: () => void;
}

export function JournalModal({ discoveredSpecies, onClose }: JournalModalProps) {
  const discoveredSet = new Set(discoveredSpecies);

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
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

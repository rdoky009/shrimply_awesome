import {
  SPECIES_CATALOG,
  getGradeBadge,
  type JournalResponse,
} from '@shrimply/shared';
import { Modal } from './Modal';
import { PixelSprite } from './PixelSprite';

interface JournalModalProps {
  journal: JournalResponse;
  onClose: () => void;
}

export function JournalModal({ journal, onClose }: JournalModalProps) {
  const entries = journal.entries;
  const byId = new Map(entries.map((e) => [e.speciesId, e]));
  const hintsById = new Map(journal.hints.map((h) => [h.speciesId, h]));

  return (
    <Modal
      title={`Breeder Journal (${entries.length} / ${SPECIES_CATALOG.length} Discovered)`}
      onClose={onClose}
      size="xl"
    >
      <div className="shop-grid">
        {SPECIES_CATALOG.map((sp) => {
          const entry = byId.get(sp.speciesId);
          const badge = entry ? getGradeBadge(sp.speciesId, entry.bestGrade) : null;
          return (
            <div
              key={sp.speciesId}
              className={`shop-card ${entry ? '' : 'journal-locked'}`}
            >
              <div className="shop-card-top">
                {entry ? (
                  <PixelSprite assetKey={sp.assetKey} />
                ) : (
                  <span
                    className="color-swatch"
                    aria-hidden="true"
                    style={{ background: 'var(--swatch-locked)' }}
                  />
                )}
                <strong>{entry ? sp.displayName : '???'}</strong>
                {badge && <span className="badge">{badge.tier}</span>}
              </div>
              <p className="muted-note">
                {entry
                  ? `Best Grade: ${Math.round(entry.bestGrade)}/100 · ${sp.description}`
                  : `Hint: ${hintsById.get(sp.speciesId)?.hint ?? sp.discoveryHint}`}
              </p>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

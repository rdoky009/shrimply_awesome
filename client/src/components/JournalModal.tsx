import {
  SPECIES_CATALOG,
  getGradeBadge,
  type JournalResponse,
} from '@shrimply/shared';
import { getAssetSpec } from '../assets/assetManifest';
import { Modal } from './Modal';

interface JournalModalProps {
  journal: JournalResponse;
  onClose: () => void;
}

export function JournalModal({ journal, onClose }: JournalModalProps) {
  const entries = journal.entries;
  const byId = new Map(entries.map((e) => [e.speciesId, e]));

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
                <span
                  className="color-swatch"
                  style={{
                    background: entry ? getAssetSpec(sp.assetKey).placeholder.color : '#A5A5A5',
                  }}
                />
                <strong>{entry ? sp.displayName : '???'}</strong>
                {badge && <span className="badge">{badge.tier}</span>}
              </div>
              <p className="muted-note">
                {entry
                  ? `Best Grade: ${Math.round(entry.bestGrade)}/100 · ${sp.description}`
                  : `Hint: ${sp.discoveryHint}`}
              </p>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

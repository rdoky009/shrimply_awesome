import { useState } from 'react';
import {
  MAX_RACK_SLOTS,
  SUBSTRATE_CATALOG,
  VESSEL_CATALOG,
  getVesselDef,
  type TankSummary,
  type UserProfile,
} from '@shrimply/shared';
import { formatCash } from '../utils/format';

interface RackSwitcherProps {
  user: UserProfile;
  tanks: TankSummary[];
  activeTankId: string | null;
  onSelectTank: (tankId: string) => void;
  onCommissionTank: (payload: {
    name: string;
    vesselId: string;
    substrateId: string;
  }) => Promise<void>;
}

export function RackSwitcher({
  user,
  tanks,
  activeTankId,
  onSelectTank,
  onCommissionTank,
}: RackSwitcherProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState(`Tank #${tanks.length + 1}`);
  const [vesselId, setVesselId] = useState('tank_5gal_starter');
  const [substrateId, setSubstrateId] = useState('sub_inert_gravel');
  const [busy, setBusy] = useState(false);

  const maxSlots = Math.min(user.maxRackSlots, MAX_RACK_SLOTS);
  const selectedVessel = VESSEL_CATALOG.find((v) => v.vesselId === vesselId);
  const selectedSub = SUBSTRATE_CATALOG.find((s) => s.substrateId === substrateId);
  const totalCost = (selectedVessel?.priceCents ?? 0) + (selectedSub?.priceCents ?? 0);

  async function handleCreate() {
    setBusy(true);
    try {
      await onCommissionTank({ name: name.trim() || `Tank #${tanks.length + 1}`, vesselId, substrateId });
      setShowAdd(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rack-strip">
      {tanks.map((t) => {
        const active = t.id === activeTankId;
        const vessel = getVesselDef(t.vesselId);
        const vesselBadge = vessel ? `${vessel.gallons}g` : 'Tank';
        return (
          <button
            key={t.id}
            type="button"
            className={`rack-tab ${active ? 'rack-tab-active' : ''}`}
            onClick={() => onSelectTank(t.id)}
          >
            <span className="rack-tab-title">
              <span className="vessel-icon" title={vessel?.displayName ?? t.vesselId}>
                ▭ {vesselBadge}
              </span>{' '}
              #{t.rackSlot} {t.name}
            </span>
            <span className="rack-tab-meta">
              <span className={`cycle-pill ${t.isCycled ? 'cycle-ok' : 'cycle-pending'}`}>
                {t.isCycled ? 'Cycled' : 'Cycling...'}
              </span>
              <span>{t.livingCount} 🦐</span>
              {t.liveTemp !== null && <span>{t.liveTemp.toFixed(1)}°C</span>}
              {t.hasWarning && (
                <span
                  className={`warn-dot ${t.warningSeverity === 'amber' ? 'warn-dot-amber' : 'warn-dot-red'}`}
                  title={t.warningReason ?? 'Attention needed'}
                >
                  !
                </span>
              )}
            </span>
          </button>
        );
      })}

      {tanks.length < maxSlots ? (
        <button
          type="button"
          className="rack-tab rack-tab-add"
          onClick={() => {
            setName(`Tank #${tanks.length + 1}`);
            setShowAdd(true);
          }}
        >
          + Add Tank ({tanks.length}/{maxSlots})
        </button>
      ) : (
        <span className="rack-slot-cap">
          Rack Full ({tanks.length}/{maxSlots})
        </span>
      )}

      {showAdd && (
        <div className="modal-backdrop" onClick={() => setShowAdd(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Commission New Tank (Uncycled)</h2>
              <button type="button" className="btn-small" onClick={() => setShowAdd(false)}>
                Close
              </button>
            </div>
            <p className="muted-note">
              Every new tank starts sterile &amp; uncycled! Install a filter and dose Ammonia or Seed
              Sponge from a mature tank before stocking shrimp.
            </p>
            <div className="form-stack">
              <label>
                Tank Name
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={32} />
              </label>
              <label>
                Vessel
                <select value={vesselId} onChange={(e) => setVesselId(e.target.value)}>
                  {VESSEL_CATALOG.map((v) => (
                    <option key={v.vesselId} value={v.vesselId}>
                      {v.displayName} ({v.gallons}g, max {v.maxShrimp} shrimp) — {formatCash(v.priceCents)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Substrate
                <select value={substrateId} onChange={(e) => setSubstrateId(e.target.value)}>
                  {SUBSTRATE_CATALOG.map((s) => (
                    <option key={s.substrateId} value={s.substrateId}>
                      {s.displayName} — {formatCash(s.priceCents)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="modal-footer-row">
                <strong>Total: {formatCash(totalCost)}</strong>
                <button
                  type="button"
                  className="btn-small btn-accent"
                  disabled={busy || user.cashCents < totalCost}
                  onClick={handleCreate}
                >
                  {busy ? 'Setting up...' : 'Commission Tank'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

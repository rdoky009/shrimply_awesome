import { useState } from 'react';
import {
  SUBSTRATE_CATALOG,
  VESSEL_CATALOG,
  getRackSlotLimit,
  getTankCommissionCostCents,
  type CommissionTankRequest,
  type UserProfile,
} from '@shrimply/shared';
import { formatCash } from '../utils/format';

interface CommissionTankFormProps {
  user: UserProfile;
  tankCount: number;
  onCommissionTank: (payload: CommissionTankRequest) => Promise<void>;
  onSuccess?: () => void;
}

/** Shared tank commissioning form used by the Rack Switcher and Shop Vessels tab. */
export function CommissionTankForm({
  user,
  tankCount,
  onCommissionTank,
  onSuccess,
}: CommissionTankFormProps) {
  const [name, setName] = useState(`Tank #${tankCount + 1}`);
  const [vesselId, setVesselId] = useState('tank_5gal_starter');
  const [substrateId, setSubstrateId] = useState('sub_inert_gravel');
  const [busy, setBusy] = useState(false);

  const maxSlots = getRackSlotLimit(user.maxRackSlots);
  const rackFull = tankCount >= maxSlots;
  const totalCost = getTankCommissionCostCents(vesselId, substrateId);

  async function handleCreate() {
    if (busy) return;
    setBusy(true);
    try {
      await onCommissionTank({
        name: name.trim() || `Tank #${tankCount + 1}`,
        vesselId,
        substrateId,
      });
      onSuccess?.();
    } catch {
      // App.handleCommissionTank already shows an error toast on failure.
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="form-stack">
      <p className="muted-note">
        Every new tank starts sterile &amp; uncycled! Install a filter and dose Ammonia or Seed
        Sponge from a mature tank before stocking shrimp. Rack slots used: {tankCount}/{maxSlots}.
      </p>
      <label>
        Tank Name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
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
      {rackFull && (
        <p className="text-warning">
          Your Shrimp Rack is full ({tankCount}/{maxSlots} tanks).
        </p>
      )}
      <div className="modal-footer-row">
        <strong>Total: {formatCash(totalCost)}</strong>
        <button
          type="button"
          className="btn-small btn-accent"
          disabled={rackFull || busy || user.cashCents < totalCost}
          onClick={handleCreate}
        >
          {busy ? 'Setting up...' : 'Commission Tank'}
        </button>
      </div>
    </div>
  );
}

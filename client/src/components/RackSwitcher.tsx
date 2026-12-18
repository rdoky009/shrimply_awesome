import { useState } from 'react';
import {
  getRackSlotLimit,
  getVesselDef,
  type CommissionTankRequest,
  type TankSummary,
  type UserProfile,
} from '@shrimply/shared';
import { CommissionTankForm } from './CommissionTankForm';
import { Modal } from './Modal';

interface RackSwitcherProps {
  user: UserProfile;
  tanks: TankSummary[];
  activeTankId: string | null;
  onSelectTank: (tankId: string) => void;
  onCommissionTank: (payload: CommissionTankRequest) => Promise<void>;
}

export function RackSwitcher({
  user,
  tanks,
  activeTankId,
  onSelectTank,
  onCommissionTank,
}: RackSwitcherProps) {
  const [showAdd, setShowAdd] = useState(false);
  const maxSlots = getRackSlotLimit(user.maxRackSlots);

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
          onClick={() => setShowAdd(true)}
        >
          + Add Tank ({tanks.length}/{maxSlots})
        </button>
      ) : (
        <span className="rack-slot-cap">
          Rack Full ({tanks.length}/{maxSlots})
        </span>
      )}

      {showAdd && (
        <Modal title="Commission New Tank (Uncycled)" onClose={() => setShowAdd(false)}>
          <CommissionTankForm
            key={tanks.length}
            user={user}
            tankCount={tanks.length}
            onCommissionTank={onCommissionTank}
            onSuccess={() => setShowAdd(false)}
          />
        </Modal>
      )}
    </div>
  );
}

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
import { ShrimpIcon, TankIcon } from './icons';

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
    <>
      <nav className="rack-strip" aria-label="Shrimp rack" data-tour="rack">
        {tanks.map((t) => {
          const active = t.id === activeTankId;
          const vessel = getVesselDef(t.vesselId);
          const vesselBadge = vessel ? `${vessel.gallons}g` : 'Tank';
          return (
            <button
              key={t.id}
              type="button"
              className={`rack-tab ${active ? 'rack-tab-active' : ''}`}
              aria-current={active ? 'page' : undefined}
              title={`#${t.rackSlot} ${t.name}`}
              onClick={() => onSelectTank(t.id)}
            >
              <span className="rack-tab-title">
                <span className="vessel-icon" title={vessel?.displayName ?? t.vesselId}>
                  <TankIcon size={13} aria-hidden="true" /> {vesselBadge}
                </span>{' '}
                #{t.rackSlot} {t.name}
              </span>
              <span className="rack-tab-meta">
                <span className={`cycle-pill ${t.isCycled ? 'cycle-ok' : 'cycle-pending'}`}>
                  {t.isCycled ? 'Cycled' : 'Cycling...'}
                </span>
                <span className="shrimp-count">
                  {t.livingCount}
                  <ShrimpIcon size={13} />
                  <span className="sr-only"> shrimp</span>
                </span>
                {t.liveTemp !== null && <span>{t.liveTemp.toFixed(1)}°C</span>}
                {t.hasWarning && (
                  <span
                    className={`warn-dot ${t.warningSeverity === 'amber' ? 'warn-dot-amber' : 'warn-dot-red'}`}
                    role="img"
                    aria-label={t.warningReason ?? 'Attention needed'}
                    title={t.warningReason ?? 'Attention needed'}
                  >
                    <span aria-hidden="true">!</span>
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
      </nav>

      {showAdd && (
        <Modal
          title="Commission New Tank (Uncycled)"
          onClose={() => setShowAdd(false)}
          closeOnBackdrop={false}
        >
          <CommissionTankForm
            key={tanks.length}
            user={user}
            tankCount={tanks.length}
            onCommissionTank={onCommissionTank}
            onSuccess={() => setShowAdd(false)}
          />
        </Modal>
      )}
    </>
  );
}

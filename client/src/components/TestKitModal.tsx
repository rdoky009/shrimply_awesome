import {
  NH3_ACUTE_THRESHOLD,
  NH3_SEVERE_THRESHOLD,
  type TankAction,
  type TankSnapshot,
  type UserProfile,
} from '@shrimply/shared';
import { computeTestedNh3, formatTdsReading } from '../utils/format';
import type { ShopTab } from '../utils/shopTabs';
import { Modal } from './Modal';

interface TestKitModalProps {
  user: UserProfile;
  tank: TankSnapshot;
  actionPending: boolean;
  onAction: (action: TankAction) => Promise<boolean>;
  onOpenShop: (tab?: ShopTab) => void;
  onClose: () => void;
}

function tanColor(val?: number): string {
  if (val === undefined) return 'var(--vial-empty)';
  if (val < 0.05) return 'var(--vial-tan-low)';
  if (val < 0.25) return 'var(--vial-tan)';
  if (val < 1.0) return 'var(--vial-tan-high)';
  return 'var(--vial-tan-max)';
}

function no2Color(val?: number): string {
  if (val === undefined) return 'var(--vial-empty)';
  if (val < 0.05) return 'var(--vial-no2-low)';
  if (val < 0.5) return 'var(--vial-no2)';
  return 'var(--vial-no2-high)';
}

function no3Color(val?: number): string {
  if (val === undefined) return 'var(--vial-empty)';
  if (val < 10) return 'var(--vial-no3-low)';
  if (val < 20) return 'var(--vial-no3)';
  return 'var(--vial-no3-high)';
}

function phColor(val?: number): string {
  if (val === undefined) return 'var(--vial-empty)';
  if (val < 6.4) return 'var(--vial-ph-low)';
  if (val < 7.4) return 'var(--vial-ph)';
  return 'var(--vial-ph-high)';
}

export function TestKitModal({
  user,
  tank,
  actionPending,
  onAction,
  onOpenShop,
  onClose,
}: TestKitModalProps) {
  const masterLeft = user.inventory['tool_liquid_test_kit'] ?? 0;
  const ghKhLeft = user.inventory['tool_gh_kh_kit'] ?? 0;
  const r = tank.lastTestedReadings;

  const derivedNh3 = computeTestedNh3(tank);
  const tdsText = r.tds ? formatTdsReading(r.tds.value, true) : '—';

  return (
    <Modal title="Water Testing Bench" onClose={onClose} size="wide">
      <p className="modal-subtitle">{tank.name}</p>
      <div className="vial-tray">
        {[
          { label: 'TAN', color: tanColor(r.ammonia?.value), filled: Boolean(r.ammonia), text: r.ammonia ? `${r.ammonia.value} ppm` : '—' },
          { label: 'NO2', color: no2Color(r.nitrite?.value), filled: Boolean(r.nitrite), text: r.nitrite ? `${r.nitrite.value} ppm` : '—' },
          { label: 'NO3', color: no3Color(r.nitrate?.value), filled: Boolean(r.nitrate), text: r.nitrate ? `${r.nitrate.value} ppm` : '—' },
          { label: 'pH', color: phColor(r.ph?.value), filled: Boolean(r.ph), text: r.ph ? String(r.ph.value) : '—' },
          { label: 'GH / KH', color: r.gh ? 'var(--vial-ghkh)' : 'var(--vial-empty)', filled: Boolean(r.gh), text: r.gh && r.kh ? `${r.gh.value} / ${r.kh.value}` : '—' },
          { label: 'TDS', color: r.tds ? 'var(--vial-tds)' : 'var(--vial-empty)', filled: Boolean(r.tds), text: tdsText },
          { label: 'Salinity', color: r.salinity ? 'var(--vial-salinity)' : 'var(--vial-empty)', filled: Boolean(r.salinity), text: r.salinity ? `${r.salinity.value.toFixed(3)} SG` : '—' },
        ].map((v) => (
          <div key={v.label} className="vial-card">
            <div className="vial-tube" style={{ position: 'relative', overflow: 'hidden', background: 'var(--vial-tube-bg)' }}>
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: v.color,
                  transform: v.filled ? 'scaleY(0.82)' : 'scaleY(0.18)',
                  transformOrigin: 'bottom',
                  transition: 'transform 0.45s ease-out, background-color 0.45s ease',
                }}
              />
            </div>
            <strong>{v.label}</strong>
            <span>{v.text}</span>
          </div>
        ))}
      </div>

      {derivedNh3 !== null && (
        <p className={derivedNh3 >= NH3_ACUTE_THRESHOLD ? 'alert-danger' : 'nh3-note'}>
          <strong>Computed Un-Ionized NH₃ (Emerson equilibrium):</strong>{' '}
          {derivedNh3.toFixed(4)} mg/L{' '}
          {derivedNh3 >= NH3_SEVERE_THRESHOLD
            ? '— ACUTELY LETHAL! High pH/temp amplifies ammonia toxicity!'
            : derivedNh3 >= NH3_ACUTE_THRESHOLD
              ? '— Toxic stress zone! Perform a partial water change.'
              : '— Safe free-ammonia fraction at current pH/temp.'}
        </p>
      )}

      <div className="action-grid">
        <button
          type="button"
          className="btn-small btn-accent"
          disabled={masterLeft <= 0 || actionPending}
          onClick={() => onAction({ type: 'TEST_WATER', kitType: 'master' })}
        >
          Run Master Liquid Test ({masterLeft} left)
        </button>
        {masterLeft <= 0 && (
          <button
            type="button"
            className="btn-small"
            onClick={() => onOpenShop('chem')}
          >
            Restock Master Kit in Shop
          </button>
        )}

        <button
          type="button"
          className="btn-small btn-accent"
          disabled={ghKhLeft <= 0 || actionPending}
          onClick={() => onAction({ type: 'TEST_WATER', kitType: 'gh_kh' })}
        >
          Run GH / KH Drop Test ({ghKhLeft} left)
        </button>
        {ghKhLeft <= 0 && (
          <button
            type="button"
            className="btn-small"
            onClick={() => onOpenShop('chem')}
          >
            Restock GH/KH Kit in Shop
          </button>
        )}

        <button
          type="button"
          className="btn-small"
          disabled={user.hasTdsPen && actionPending}
          onClick={() =>
            user.hasTdsPen ? void onAction({ type: 'CHECK_TDS' }) : onOpenShop('chem')
          }
        >
          {user.hasTdsPen ? 'Dip Digital TDS Pen (Free)' : 'Buy TDS Pen in Shop'}
        </button>

        <button
          type="button"
          className="btn-small"
          disabled={user.hasRefractometer && actionPending}
          onClick={() =>
            user.hasRefractometer
              ? void onAction({ type: 'CHECK_SALINITY' })
              : onOpenShop('chem')
          }
        >
          {user.hasRefractometer
            ? 'Read Optical Refractometer (SG)'
            : 'Buy Refractometer in Shop'}
        </button>
      </div>
    </Modal>
  );
}

import {
  NH3_ACUTE_THRESHOLD,
  NH3_SEVERE_THRESHOLD,
  type TankAction,
  type TankSnapshot,
  type UserProfile,
} from '@shrimply/shared';
import { computeTestedNh3, formatTdsReading } from '../utils/format';

interface TestKitModalProps {
  user: UserProfile;
  tank: TankSnapshot;
  onAction: (action: TankAction) => Promise<boolean>;
  onClose: () => void;
}

function tanColor(val?: number): string {
  if (val === undefined) return '#D8D2C5';
  if (val < 0.05) return '#E9D8A6';
  if (val < 0.25) return '#94D2BD';
  if (val < 1.0) return '#52B788';
  return '#1B4332';
}

function no2Color(val?: number): string {
  if (val === undefined) return '#D8D2C5';
  if (val < 0.05) return '#90E0EF';
  if (val < 0.5) return '#9B5DE5';
  return '#5A189A';
}

function no3Color(val?: number): string {
  if (val === undefined) return '#D8D2C5';
  if (val < 10) return '#F4D35E';
  if (val < 20) return '#F4A261';
  return '#C1121F';
}

function phColor(val?: number): string {
  if (val === undefined) return '#D8D2C5';
  if (val < 6.4) return '#E9C46A';
  if (val < 7.4) return '#52B788';
  return '#3A86FF';
}

export function TestKitModal({ user, tank, onAction, onClose }: TestKitModalProps) {
  const masterLeft = user.inventory['tool_liquid_test_kit'] ?? 0;
  const ghKhLeft = user.inventory['tool_gh_kh_kit'] ?? 0;
  const r = tank.lastTestedReadings;

  const derivedNh3 = computeTestedNh3(tank);
  const tdsText = r.tds ? formatTdsReading(r.tds.value, true) : '—';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Water Testing Bench — {tank.name}</h2>
          <button type="button" className="btn-small" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="vial-tray">
          {[
            { label: 'TAN', color: tanColor(r.ammonia?.value), filled: Boolean(r.ammonia), text: r.ammonia ? `${r.ammonia.value} ppm` : '—' },
            { label: 'NO2', color: no2Color(r.nitrite?.value), filled: Boolean(r.nitrite), text: r.nitrite ? `${r.nitrite.value} ppm` : '—' },
            { label: 'NO3', color: no3Color(r.nitrate?.value), filled: Boolean(r.nitrate), text: r.nitrate ? `${r.nitrate.value} ppm` : '—' },
            { label: 'pH', color: phColor(r.ph?.value), filled: Boolean(r.ph), text: r.ph ? String(r.ph.value) : '—' },
            { label: 'GH / KH', color: r.gh ? '#2A9D8F' : '#D8D2C5', filled: Boolean(r.gh), text: r.gh && r.kh ? `${r.gh.value} / ${r.kh.value}` : '—' },
            { label: 'TDS', color: r.tds ? '#264653' : '#D8D2C5', filled: Boolean(r.tds), text: tdsText },
            { label: 'Salinity', color: r.salinity ? '#1D3557' : '#D8D2C5', filled: Boolean(r.salinity), text: r.salinity ? `${r.salinity.value.toFixed(3)} SG` : '—' },
          ].map((v) => (
            <div key={v.label} className="vial-card">
              <div className="vial-tube" style={{ position: 'relative', overflow: 'hidden', background: '#EDE8DC' }}>
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: 0,
                    height: v.filled ? '82%' : '18%',
                    background: v.color,
                    transition: 'height 0.45s ease-out, background-color 0.45s ease',
                  }}
                />
              </div>
              <strong>{v.label}</strong>
              <span>{v.text}</span>
            </div>
          ))}
        </div>

        {derivedNh3 !== null && (
          <p className={derivedNh3 >= NH3_ACUTE_THRESHOLD ? 'text-danger' : 'muted-note'}>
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
            disabled={masterLeft <= 0}
            onClick={() => onAction({ type: 'TEST_WATER', kitType: 'master' })}
          >
            Run Master Liquid Test ({masterLeft} left)
          </button>

          <button
            type="button"
            className="btn-small btn-accent"
            disabled={ghKhLeft <= 0}
            onClick={() => onAction({ type: 'TEST_WATER', kitType: 'gh_kh' })}
          >
            Run GH / KH Drop Test ({ghKhLeft} left)
          </button>

          <button
            type="button"
            className="btn-small"
            disabled={!user.hasTdsPen}
            onClick={() => onAction({ type: 'CHECK_TDS' })}
          >
            {user.hasTdsPen ? 'Dip Digital TDS Pen (Free)' : 'Buy TDS Pen in Shop'}
          </button>

          <button
            type="button"
            className="btn-small"
            disabled={!user.hasRefractometer}
            onClick={() => onAction({ type: 'CHECK_SALINITY' })}
          >
            {user.hasRefractometer
              ? 'Read Optical Refractometer (SG)'
              : 'Buy Refractometer in Shop'}
          </button>
        </div>
      </div>
    </div>
  );
}

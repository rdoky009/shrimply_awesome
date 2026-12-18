import {
  NH3_ACUTE_THRESHOLD,
  STALE_TEST_HOURS,
  getSubstrateDef,
  type TankSnapshot,
  type TestableParam,
} from '@shrimply/shared';
import { computeTestedNh3, formatTdsReading } from '../utils/format';

interface WaterLogClipboardProps {
  tank: TankSnapshot;
  onOpenTestKit: () => void;
}

function formatAgo(iso: string): { text: string; isStale: boolean } {
  const diffMs = Math.max(0, Date.now() - Date.parse(iso));
  const mins = Math.floor(diffMs / 60_000);
  const hours = diffMs / 3_600_000;
  const isStale = hours >= STALE_TEST_HOURS;
  if (mins < 2) return { text: 'just now', isStale };
  if (mins < 60) return { text: `${mins}m ago`, isStale };
  const h = Math.floor(hours);
  if (h < 48) return { text: `${h}h ago`, isStale };
  return { text: `${Math.floor(h / 24)}d ago`, isStale };
}

const ROWS: Array<{ key: TestableParam; label: string; unit: string }> = [
  { key: 'ammonia', label: 'TAN (NH3/NH4+)', unit: 'ppm' },
  { key: 'nitrite', label: 'NO2 (Nitrite)', unit: 'ppm' },
  { key: 'nitrate', label: 'NO3 (Nitrate)', unit: 'ppm' },
  { key: 'ph', label: 'pH', unit: '' },
  { key: 'gh', label: 'GH', unit: 'dGH' },
  { key: 'kh', label: 'KH', unit: 'dKH' },
  { key: 'tds', label: 'TDS', unit: 'ppm' },
  { key: 'salinity', label: 'Salinity', unit: 'SG' },
];

export function WaterLogClipboard({ tank, onOpenTestKit }: WaterLogClipboardProps) {
  const sub = getSubstrateDef(tank.substrateId);

  // Derive un-ionized toxic NH3 (Emerson 1975) when both TAN and pH have been tested
  const derivedNh3 = computeTestedNh3(tank);

  return (
    <aside className="clipboard-panel">
      <div className="clipboard-header">
        <strong>WATER LOG</strong>
        <span className={`cycle-pill ${tank.isCycled ? 'cycle-ok' : 'cycle-pending'}`}>
          {tank.isCycled ? 'CYCLED' : 'UNCYCLED'}
        </span>
      </div>

      <div className="clipboard-list">
        {ROWS.map((row) => {
          const reading = tank.lastTestedReadings[row.key];
          const ago = reading ? formatAgo(reading.testedAt) : null;
          const formattedVal = reading
            ? row.key === 'tds'
              ? formatTdsReading(reading.value, false, reading.overRange)
              : row.key === 'salinity'
                ? `${reading.value.toFixed(3)} SG`
                : `${reading.value}${row.unit ? ` ${row.unit}` : ''}`
            : null;
          return (
            <div
              key={row.key}
              className={`log-row ${!reading || ago?.isStale ? 'log-row-stale' : ''}`}
            >
              <span>{row.label}</span>
              <span className="log-val">
                {reading ? (
                  <>
                    <strong>{formattedVal}</strong>
                    <small>{ago?.text}</small>
                  </>
                ) : (
                  <em>Untested</em>
                )}
              </span>
            </div>
          );
        })}

        {derivedNh3 !== null && (
          <div className="log-row">
            <span>Free NH3 (Toxic)</span>
            <strong className={derivedNh3 >= NH3_ACUTE_THRESHOLD ? 'text-danger' : ''}>
              {derivedNh3.toFixed(4)} mg/L
            </strong>
          </div>
        )}

        <div className="log-row">
          <span>Temp</span>
          <span className="log-val">
            {tank.liveTemp !== null ? (
              <strong>{tank.liveTemp.toFixed(1)}°C (Live)</strong>
            ) : (
              <em>No Thermometer</em>
            )}
          </span>
        </div>

        <hr className="clipboard-divider" />

        <div className="log-row">
          <span>Water Level</span>
          <strong>{Math.round(tank.waterVolumePct)}%</strong>
        </div>
        <div className="log-row">
          <span>Biofilm</span>
          <strong>{Math.round(tank.biofilm)} / 100</strong>
        </div>
        <div className="log-row">
          <span>Algae</span>
          <strong>{Math.round(tank.algaeLevel)}%</strong>
        </div>
        {sub?.type === 'active' && (
          <div className="log-row">
            <span>Soil Buffer</span>
            <strong className={tank.soilBuffering <= 15 ? 'text-warning' : ''}>
              {Math.round(tank.soilBuffering)}%
            </strong>
          </div>
        )}
      </div>

      <button type="button" className="btn-small btn-accent full-width" onClick={onOpenTestKit}>
        Open Test Kit
      </button>
    </aside>
  );
}

import {
  NH3_ACUTE_THRESHOLD,
  getSubstrateDef,
  type TankSnapshot,
  type TestableParam,
} from '@shrimply/shared';
import { computeTestedNh3, formatTdsReading } from '../utils/format';
import { formatElapsedAgo, isTestReadingStale } from '../utils/time';
import { TestIcon } from './icons';

interface WaterLogClipboardProps {
  tank: TankSnapshot;
  nowMs: number;
  onOpenTestKit: () => void;
}

const ROWS: Array<{ key: TestableParam; shortLabel: string; detail: string; unit: string }> = [
  { key: 'ammonia', shortLabel: 'TAN', detail: 'NH3/NH4+', unit: 'ppm' },
  { key: 'nitrite', shortLabel: 'NO2', detail: 'Nitrite', unit: 'ppm' },
  { key: 'nitrate', shortLabel: 'NO3', detail: 'Nitrate', unit: 'ppm' },
  { key: 'ph', shortLabel: 'pH', detail: 'Acidity', unit: '' },
  { key: 'gh', shortLabel: 'GH', detail: 'General Hardness', unit: 'dGH' },
  { key: 'kh', shortLabel: 'KH', detail: 'Carbonate Hardness', unit: 'dKH' },
  { key: 'tds', shortLabel: 'TDS', detail: 'Total Dissolved', unit: 'ppm' },
  { key: 'salinity', shortLabel: 'Salinity', detail: 'Brackish SG', unit: 'SG' },
];

export function WaterLogClipboard({ tank, nowMs, onOpenTestKit }: WaterLogClipboardProps) {
  const sub = getSubstrateDef(tank.substrateId);

  // Derive un-ionized toxic NH3 (Emerson 1975) when both TAN and pH have been tested
  const derivedNh3 = computeTestedNh3(tank);
  const nh3IsToxic = derivedNh3 !== null && derivedNh3 >= NH3_ACUTE_THRESHOLD;

  return (
    <aside className="clipboard-panel" aria-label="Water log" data-tour="water-log">
      <div className="clipboard-header">
        <div className="clipboard-title">
          <TestIcon size={16} />
          <strong>WATER LOG</strong>
        </div>
        <span className={`cycle-pill ${tank.isCycled ? 'cycle-ok' : 'cycle-pending'}`}>
          {tank.isCycled ? 'CYCLED' : 'UNCYCLED'}
        </span>
      </div>

      <div className="water-log-grid">
        {ROWS.map((row) => {
          const reading = tank.lastTestedReadings[row.key];
          const agoText = reading ? formatElapsedAgo(reading.testedAt, nowMs) : null;
          const isStale = reading ? isTestReadingStale(reading.testedAt, nowMs) : true;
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
              className={`log-tile ${isStale ? 'log-row-stale' : ''}`}
            >
              <span className="log-tile-label">
                {row.shortLabel}
                <small>{row.detail}</small>
              </span>
              <span className="log-val">
                {reading ? <strong>{formattedVal}</strong> : <em>Untested</em>}
              </span>
              {reading && <small className="log-tile-time">{agoText}</small>}
            </div>
          );
        })}
      </div>

      {derivedNh3 !== null && (
        <div className={`nh3-row ${nh3IsToxic ? 'nh3-row-danger' : ''}`}>
          <span>Free NH3 (Toxic)</span>
          <strong className={nh3IsToxic ? 'text-danger' : ''}>
            {derivedNh3.toFixed(4)} mg/L
          </strong>
        </div>
      )}

      <div className="water-log-status">
        <div className="status-chip status-chip-wide">
          <span>Temp</span>
          <strong>
            {tank.liveTemp !== null ? `${tank.liveTemp.toFixed(1)}°C (Live)` : 'No Thermometer'}
          </strong>
        </div>
        <div className="status-chip">
          <span>Water</span>
          <strong>{Math.round(tank.waterVolumePct)}%</strong>
        </div>
        <div className="status-chip">
          <span>Biofilm</span>
          <strong>{Math.round(tank.biofilm)} / 100</strong>
        </div>
        <div className="status-chip">
          <span>Algae</span>
          <strong>{Math.round(tank.algaeLevel)}%</strong>
        </div>
        {sub?.type === 'active' && (
          <div className="status-chip">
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

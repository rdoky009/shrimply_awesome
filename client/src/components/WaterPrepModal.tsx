import { useEffect, useState } from 'react';
import {
  SUBSTRATE_CATALOG,
  SULAWESI_85_BATCHES_PER_PREP,
  SULAWESI_85_PREP_HOURS,
  WATER_MIX_PROFILES,
  computeSpecificGravity,
  getEquipmentDef,
  isBrackishTds,
  previewWaterChangeFromReadings,
  type TankAction,
  type TankSnapshot,
  type TankSummary,
  type UserProfile,
  type WaterMixType,
} from '@shrimply/shared';
import type { ShopTab } from '../utils/shopTabs';
import { Modal } from './Modal';

interface WaterPrepModalProps {
  user: UserProfile;
  tank: TankSnapshot;
  allTanks: TankSummary[];
  actionPending: boolean;
  onAction: (action: TankAction) => Promise<boolean>;
  onOpenShop: (tab?: ShopTab) => void;
  onClose: () => void;
}

const MIX_KEYS = Object.keys(WATER_MIX_PROFILES) as WaterMixType[];
const ACTIVE_SUBSTRATES = SUBSTRATE_CATALOG.filter((s) => s.type === 'active');

function formatCountdown(iso: string, nowMs: number): string {
  const remMs = Math.max(0, Date.parse(iso) - nowMs);
  const mins = Math.ceil(remMs / 60_000);
  if (mins <= 0) return 'Ready!';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function WaterPrepModal({
  user,
  tank,
  allTanks,
  actionPending,
  onAction,
  onOpenShop,
  onClose,
}: WaterPrepModalProps) {
  const [percent, setPercent] = useState(20);
  const [waterMix, setWaterMix] = useState<WaterMixType>('TAP_DECHLORINATED');
  const [useConditioner, setUseConditioner] = useState(false);
  const [seedSourceId, setSeedSourceId] = useState<string>(
    allTanks.find((t) => t.id !== tank.id && t.hasMatureSponge)?.id ?? '',
  );
  const [targetTemp, setTargetTemp] = useState<number>(
    tank.equipment.find((e) => e.targetTemp !== null)?.targetTemp ?? 22,
  );
  const [resetSubId, setResetSubId] = useState('sub_active_stratum');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const selectedMix = WATER_MIX_PROFILES[waterMix];
  const hasSulawesi85Ready = user.sulawesi85BatchesReady > 0;
  const prepInProgress =
    user.sulawesi85PrepReadyAt !== null && Date.parse(user.sulawesi85PrepReadyAt) > nowMs;

  useEffect(() => {
    if (!prepInProgress) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [prepInProgress]);
  const canUseMix =
    (!selectedMix.requiresRodi || user.hasRodiUnit) &&
    (selectedMix.requiresSulawesi85Prep
      ? hasSulawesi85Ready
      : !selectedMix.requiredItemId || (user.inventory[selectedMix.requiredItemId] ?? 0) > 0);
  const mixDisabledReason = canUseMix
    ? null
    : selectedMix.requiresRodi && !user.hasRodiUnit
      ? 'Needs an Under-Sink RO/DI Unit — buy one in the Shop.'
      : selectedMix.requiresSulawesi85Prep
        ? 'Needs prepped Sulawesi 8.5 batches — start CO₂ prep in the panel below.'
        : selectedMix.requiredItemId && (user.inventory[selectedMix.requiredItemId] ?? 0) <= 0
          ? 'Missing the required water-treatment item in inventory — buy more in the Shop.'
          : 'This water mix is unavailable.';

  const shockPreview = previewWaterChangeFromReadings(
    {
      tds: tank.lastTestedReadings.tds?.value ?? null,
      salinity: tank.lastTestedReadings.salinity?.value ?? null,
      ph: tank.lastTestedReadings.ph?.value ?? null,
      temp: tank.liveTemp,
    },
    percent,
    waterMix,
  );

  const runWaterMaintenance = async (action: TankAction): Promise<void> => {
    const ok = await onAction(action);
    if (ok) onClose();
  };

  const hasTempControl = tank.equipment.some(
    (e) => getEquipmentDef(e.itemId)?.tempControl === true,
  );
  const hasUgfBox = tank.equipment.some(
    (e) => getEquipmentDef(e.itemId)?.enablesHotSwap === true,
  );

  const hasSponge = tank.equipment.some(
    (e) => e.slot === 'filter' && getEquipmentDef(e.itemId)?.isSeedableSponge === true,
  );
  const matureDonorTanks = allTanks.filter((t) => t.id !== tank.id && t.hasMatureSponge);
  const mixIsBrackish = isBrackishTds(selectedMix.tds);

  return (
    <Modal
      title="Water Prep & Cycling"
      onClose={onClose}
      closeOnBackdrop={false}
      size="wide"
    >
      <p className="modal-subtitle">{tank.name}</p>
      <section className="panel-section">
        <h3>Partial Water Change</h3>
        <div className="inline-row">
          <label>
            <span>
              Volume: <strong>{percent}%</strong>
            </span>
            <input
              type="range"
              min={10}
              max={80}
              step={5}
              value={percent}
              onChange={(e) => setPercent(Number(e.target.value))}
            />
          </label>
          <label>
            Water Mix
            <select
              value={waterMix}
              onChange={(e) => setWaterMix(e.target.value as WaterMixType)}
            >
              {MIX_KEYS.map((k) => {
                const p = WATER_MIX_PROFILES[k];
                const qty = p.requiresSulawesi85Prep
                  ? ` (${user.sulawesi85BatchesReady} prepped)`
                  : p.requiredItemId
                    ? ` (${user.inventory[p.requiredItemId] ?? 0})`
                    : '';
                return (
                  <option key={k} value={k}>
                    {p.displayName}
                    {qty}
                  </option>
                );
              })}
            </select>
          </label>
        </div>
        <p className="muted-note">
          Mix profile: pH {selectedMix.ph} · GH {selectedMix.gh} · KH {selectedMix.kh} ·{' '}
          {mixIsBrackish
            ? `${computeSpecificGravity(selectedMix.tds).toFixed(3)} SG`
            : `TDS ${selectedMix.tds}`}{' '}
          · {selectedMix.temperature}°C
        </p>
        <p className="muted-note">
          Est. shift vs tested:{' '}
          {shockPreview.deltaPh !== null ? `ΔpH ${shockPreview.deltaPh.toFixed(2)}` : 'ΔpH (test pH)'}
          {' · '}
          {shockPreview.brackishContext
            ? shockPreview.deltaSg !== null
              ? `ΔSG ${shockPreview.deltaSg.toFixed(4)}`
              : 'ΔSG (read refractometer)'
            : shockPreview.deltaTds !== null
              ? `ΔTDS ${Math.round(shockPreview.deltaTds)} ppm`
              : 'ΔTDS (check TDS)'}
          {shockPreview.deltaTemp !== null ? ` · ΔTemp ${shockPreview.deltaTemp.toFixed(1)}°C` : ''}
        </p>
        {shockPreview.isShock && (
          <p className="text-warning">
            <strong>Osmotic Shock Warning:</strong> {shockPreview.reasons.join(' · ')}
          </p>
        )}
        {waterMix === 'TAP_DECHLORINATED' && (
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={useConditioner}
              onChange={(e) => setUseConditioner(e.target.checked)}
            />
            Add Water Conditioner (-8 stress, 1 use; current:{' '}
            {user.inventory['chem_dechlorinator'] ?? 0}) — otherwise tap change is $0
          </label>
        )}
        <div className="inline-row">
          <button
            type="button"
            className="btn-small btn-accent"
            disabled={!canUseMix || actionPending}
            onClick={() => {
              void runWaterMaintenance({
                type: 'WATER_CHANGE',
                percent,
                waterMix,
                useConditioner: waterMix === 'TAP_DECHLORINATED' && useConditioner,
              });
            }}
          >
            Perform {percent}% Water Change
          </button>
          {!canUseMix && mixDisabledReason && (
            <button
              type="button"
              className="btn-small"
              onClick={() => onOpenShop('chem')}
            >
              Open Shop
            </button>
          )}
        </div>
        {!canUseMix && mixDisabledReason && (
          <p className="muted-note">{mixDisabledReason}</p>
        )}
      </section>

      <section className="panel-section">
        <h3>Sulawesi 8.5 External CO₂ &amp; Aeration Prep Bucket</h3>
        <p className="muted-note">
          Sulawesi 7.5 dissolves instantly for Cardinals. Sulawesi 8.5 (for Lake Towuti Harlequins)
          requires {SULAWESI_85_PREP_HOURS}h pressurized CO₂ injection + aeration, yielding{' '}
          {SULAWESI_85_BATCHES_PER_PREP} ready batches.
        </p>
        <div className="inline-row">
          <span>
            Prepped 8.5 Batches: <strong>{user.sulawesi85BatchesReady}</strong>
            {prepInProgress && user.sulawesi85PrepReadyAt
              ? ` · Bubbling CO₂ (${formatCountdown(user.sulawesi85PrepReadyAt, nowMs)} left)`
              : ''}
          </span>
          <button
            type="button"
            className="btn-small"
            disabled={
              !user.hasRodiUnit ||
              prepInProgress ||
              (user.inventory['min_sulawesi_85'] ?? 0) <= 0 ||
              actionPending
            }
            onClick={() => onAction({ type: 'PREP_SULAWESI_85' })}
          >
            Start 8.5 CO₂ Prep ({user.inventory['min_sulawesi_85'] ?? 0} salt)
          </button>
          {(!user.hasRodiUnit || (user.inventory['min_sulawesi_85'] ?? 0) <= 0) && (
            <button
              type="button"
              className="btn-small"
              onClick={() => onOpenShop('chem')}
            >
              Open Shop
            </button>
          )}
        </div>
      </section>

      <section className="panel-section">
        <h3>Evaporation Top-Off (Current: {Math.round(tank.waterVolumePct)}%)</h3>
        <div className="inline-row">
          <button
            type="button"
            className="btn-small btn-accent"
            disabled={!user.hasRodiUnit || actionPending}
            onClick={() => {
              void runWaterMaintenance({ type: 'TOP_OFF', waterMix: 'RO_PURE' });
            }}
          >
            Top Off with Pure RO (No TDS Creep)
          </button>
          <button
            type="button"
            className="btn-small"
            disabled={actionPending}
            onClick={() => {
              void runWaterMaintenance({ type: 'TOP_OFF', waterMix: 'TAP_DECHLORINATED' });
            }}
          >
            Top Off with Tap ($0, raises TDS)
          </button>
          {!user.hasRodiUnit && (
            <button
              type="button"
              className="btn-small btn-accent"
              onClick={() => onOpenShop('chem')}
            >
              Get RO/DI Unit in Shop
            </button>
          )}
        </div>
        {!user.hasRodiUnit && (
          <p className="muted-note">
            Pure RO top-offs require an Under-Sink RO/DI Unit.
          </p>
        )}
      </section>

      <section className="panel-section">
        <h3>Fishless Cycling &amp; Sponge Seeding</h3>
        <p className="muted-note">
          Tip: Do not dose liquid ammonia onto fresh Amazonia (&gt;5 ppm TAN stalls nitrifiers!).
          Cross-pH sponge seeding loses efficiency while acid-adapted AOA establish.
        </p>
        <div className="inline-row">
          <button
            type="button"
            className="btn-small"
            disabled={(user.inventory['chem_ammonia_bottle'] ?? 0) <= 0 || actionPending}
            onClick={() => onAction({ type: 'DOSE_AMMONIA' })}
          >
            Dose Liquid Ammonia ({user.inventory['chem_ammonia_bottle'] ?? 0})
          </button>
          <button
            type="button"
            className="btn-small"
            disabled={(user.inventory['chem_quick_start'] ?? 0) <= 0 || actionPending}
            onClick={() => onAction({ type: 'DOSE_BACTERIA' })}
          >
            Dose Bottled Bacteria ({user.inventory['chem_quick_start'] ?? 0})
          </button>
          <button
            type="button"
            className="btn-small"
            disabled={!hasSponge || actionPending}
            onClick={() => onAction({ type: 'RINSE_SPONGE' })}
            title="Gently squeeze sponge in old tank water to restore clarity without hurting nitrifiers"
          >
            Rinse Sponge ($0)
          </button>
        </div>

        {matureDonorTanks.length > 0 && (
          <div className="inline-row" style={{ marginTop: 8 }}>
            <select
              aria-label="Mature donor tank"
              value={seedSourceId}
              onChange={(e) => setSeedSourceId(e.target.value)}
            >
              {matureDonorTanks.map((t) => (
                <option key={t.id} value={t.id}>
                  Squeeze mature sponge from #{t.rackSlot} {t.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn-small btn-accent"
              disabled={!seedSourceId || actionPending}
              onClick={() => onAction({ type: 'SEED_SPONGE', sourceTankId: seedSourceId })}
            >
              Seed Sponge (pH-Affinity Aware)
            </button>
          </div>
        )}
      </section>

      {hasTempControl && (
        <section className="panel-section">
          <h3>Thermostat Control</h3>
          <div className="inline-row">
            <input
              type="number"
              aria-label="Target temperature in Celsius"
              min={19}
              max={29.5}
              step={0.5}
              value={targetTemp}
              onChange={(e) => setTargetTemp(Number(e.target.value))}
            />
            <button
              type="button"
              className="btn-small"
              disabled={actionPending}
              onClick={() => onAction({ type: 'SET_TEMP', targetTemp })}
            >
              Set Target Temp ({targetTemp}°C)
            </button>
          </div>
        </section>
      )}

      <section className="panel-section">
        <h3>{hasUgfBox ? 'UGF Modular Hot-Swap & Substrate Reset' : 'Substrate Reset'}</h3>
        {hasUgfBox && (
          <p className="muted-note">
            UGF Box installed! Hot-swapping loads a pre-cycled active soil box with{' '}
            <strong>zero ammonia leach, zero cycle drop, and zero stress</strong>.
          </p>
        )}
        <div className="inline-row">
          <select
            aria-label="Substrate for reset"
            value={resetSubId}
            onChange={(e) => setResetSubId(e.target.value)}
          >
            {SUBSTRATE_CATALOG.map((s) => (
              <option key={s.substrateId} value={s.substrateId}>
                {s.displayName} (Owned: {user.inventory[s.substrateId] ?? 0})
              </option>
            ))}
          </select>
          {hasUgfBox && ACTIVE_SUBSTRATES.some((s) => s.substrateId === resetSubId) && (
            <button
              type="button"
              className="btn-small btn-accent"
              disabled={(user.inventory[resetSubId] ?? 0) <= 0 || actionPending}
              onClick={() => onAction({ type: 'HOT_SWAP_UGF', substrateId: resetSubId })}
            >
              Hot-Swap UGF Soil (Zero Shock)
            </button>
          )}
          <button
            type="button"
            className="btn-small"
            disabled={(user.inventory[resetSubId] ?? 0) <= 0 || actionPending}
            onClick={() => onAction({ type: 'RESET_SUBSTRATE', substrateId: resetSubId })}
          >
            Full Reset (-35% Biofilter)
          </button>
          {(user.inventory[resetSubId] ?? 0) <= 0 && (
            <button
              type="button"
              className="btn-small"
              onClick={() => onOpenShop('substrates')}
            >
              Open Substrate Shop
            </button>
          )}
        </div>
      </section>
    </Modal>
  );
}

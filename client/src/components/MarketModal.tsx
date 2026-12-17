import { useState } from 'react';
import {
  STALE_TEST_HOURS,
  TDS_PEN_MAX_PPM,
  calculateChannelPayoutCents,
  getGradeBadge,
  getSpeciesDef,
  hasOrangeEyes,
  type MarketOrder,
  type MarketResponse,
  type SellRequest,
  type TankSnapshot,
  type TestableParam,
} from '@shrimply/shared';
import { formatCash } from '../utils/format';

interface MarketModalProps {
  tank: TankSnapshot;
  market: MarketResponse;
  initialSelectedIds?: string[];
  onSell: (req: SellRequest) => Promise<void>;
  onTriggerRescue: () => Promise<void>;
  onClose: () => void;
}

export function MarketModal({
  tank,
  market,
  initialSelectedIds,
  onSell,
  onTriggerRescue,
  onClose,
}: MarketModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelectedIds ?? []);
  const [busy, setBusy] = useState(false);

  const living = tank.shrimp.filter((s) => s.status !== 'dead');
  const selectedShrimp = living.filter((s) => selectedIds.includes(s.id));

  const lfsQuote = calculateChannelPayoutCents(selectedShrimp, 'LFS');
  const mktQuote = calculateChannelPayoutCents(selectedShrimp, 'MARKETPLACE');

  const cutoffMs = Date.now() - STALE_TEST_HOURS * 3_600_000;
  const isFresh = (param: TestableParam): boolean => {
    const reading = tank.lastTestedReadings[param];
    return reading !== undefined && Date.parse(reading.testedAt) >= cutoffMs;
  };
  const sameSpecies =
    selectedShrimp.length > 0 &&
    selectedShrimp.every((s) => s.speciesId === selectedShrimp[0]!.speciesId);
  const selectedIsBrackish =
    selectedShrimp.some((s) => getSpeciesDef(s.speciesId)?.bands.specificGravity !== undefined) ||
    (tank.lastTestedReadings.tds !== undefined &&
      tank.lastTestedReadings.tds.value > TDS_PEN_MAX_PPM);
  const hasFreshMarketplaceTests =
    isFresh('ph') &&
    isFresh('gh') &&
    isFresh('kh') &&
    (selectedIsBrackish ? isFresh('salinity') : isFresh('tds'));

  const canShipMarketplace =
    (selectedShrimp.length === 5 || selectedShrimp.length === 10) &&
    sameSpecies &&
    hasFreshMarketplaceTests &&
    market.shippingPacksOwned > 0 &&
    !busy;

  const canFulfillOrder = (ord: MarketOrder): boolean =>
    !busy &&
    market.shippingPacksOwned > 0 &&
    selectedShrimp.length === ord.quantityNeeded &&
    selectedShrimp.every(
      (s) =>
        s.speciesId === ord.speciesId &&
        s.gradeScore >= ord.minGrade &&
        (!ord.requireOe || hasOrangeEyes(s)),
    );

  function toggle(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleSell(channel: SellRequest['channel'], orderId?: string) {
    setBusy(true);
    try {
      await onSell({ channel, tankId: tank.id, shrimpIds: selectedIds, orderId });
      setSelectedIds([]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-xl" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Breeder Market — Selling from {tank.name}</h2>
          <button type="button" className="btn-small" onClick={onClose}>
            Close
          </button>
        </div>

        {market.canTriggerRescue && (
          <div className="alert-danger">
            <strong>Low Cash &amp; Empty Colonies!</strong> Trigger your free LFS Starter Rescue
            (+2 Red Cherries &amp; +5 Test Drops).{' '}
            <button
              type="button"
              className="btn-small btn-accent"
              disabled={busy}
              onClick={onTriggerRescue}
            >
              Claim Free LFS Rescue
            </button>
          </div>
        )}

        <p className="muted-note">
          Shipping Packs owned: <strong>{market.shippingPacksOwned}</strong> · Selected:{' '}
          <strong>{selectedShrimp.length}</strong> shrimp
        </p>

        <div className="market-shrimp-list">
          {living.length === 0 ? (
            <p className="muted-note">No living shrimp in this tank.</p>
          ) : (
            living.map((s) => {
              const sp = getSpeciesDef(s.speciesId);
              const badge = getGradeBadge(s.speciesId, s.gradeScore);
              const checked = selectedIds.includes(s.id);
              return (
                <label
                  key={s.id}
                  className={`market-shrimp-chip ${checked ? 'market-shrimp-selected' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(s.id)}
                  />
                  <span>
                    {s.nickname ?? sp?.displayName} ({s.sex === 'female' ? '♀' : '♂'}) ·{' '}
                    <strong>
                      {badge.tier} ({Math.round(s.gradeScore)})
                    </strong>
                    {hasOrangeEyes(s) ? ' · OE' : ''}
                  </span>
                </label>
              );
            })
          )}
        </div>

        <div className="market-channels">
          <div className="shop-card">
            <h3>1. Local Fish Store (LFS) Trade-In</h3>
            <p className="muted-note">
              Instant bulk trade-in (~40% value). Best for culls &amp; wild-type Skittles. No shipping
              pack needed.
            </p>
            <button
              type="button"
              className="btn-small btn-accent"
              disabled={selectedShrimp.length === 0 || busy}
              onClick={() => handleSell('LFS')}
            >
              Trade In ({selectedShrimp.length}) for {formatCash(lfsQuote.payoutCents)}
            </button>
          </div>

          <div className="shop-card">
            <h3>2. Hobbyist Marketplace (Pack of 5 or 10)</h3>
            <p className="muted-note">
              100% market value! Requires 5 or 10 matching-species shrimp, 1× Shipping Pack, and
              pH/GH/KH/{selectedIsBrackish ? 'Salinity (SG)' : 'TDS'} tested within 24h.
            </p>
            {selectedShrimp.length > 0 && !sameSpecies && (
              <p className="text-danger">Selected shrimp must all be the same species/line.</p>
            )}
            {!hasFreshMarketplaceTests && (
              <p className="text-danger">
                Run fresh pH, GH, KH, and {selectedIsBrackish ? 'Refractometer SG' : 'TDS'} tests
                (&lt;24h) before listing.
              </p>
            )}
            <button
              type="button"
              className="btn-small btn-accent"
              disabled={!canShipMarketplace}
              onClick={() => handleSell('MARKETPLACE')}
            >
              Ship Pack ({selectedShrimp.length}) for {formatCash(mktQuote.payoutCents)}
            </button>
          </div>
        </div>

        <section className="panel-section">
          <h3>3. Breeder Orders, Show Auctions &amp; Sulawesi Conservation Grants</h3>
          <div className="shop-grid">
            {market.orders.map((ord) => (
              <div key={ord.id} className="shop-card">
                <strong>{ord.title}</strong>
                <p className="muted-note">
                  Needs {ord.quantityNeeded}× {getSpeciesDef(ord.speciesId)?.displayName} (Grade{' '}
                  {ord.minGrade}+{ord.requireOe ? ', Orange Eye' : ''})
                </p>
                <div className="inline-row">
                  <strong>
                    {formatCash(ord.payoutCents)} (+{ord.reputationGain} Rep)
                  </strong>
                  <button
                    type="button"
                    className="btn-small btn-accent"
                    disabled={!canFulfillOrder(ord)}
                    onClick={() => handleSell('BREEDER_ORDER', ord.id)}
                  >
                    Fulfill Order
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

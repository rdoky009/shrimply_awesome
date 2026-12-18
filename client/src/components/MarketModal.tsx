import { useState } from 'react';
import {
  calculateChannelPayoutCents,
  canFulfillBreederOrder,
  getGradeBadge,
  getMarketplacePackIssue,
  getSpeciesDef,
  hasOrangeEyes,
  isMarketplaceBrackish,
  type MarketOrder,
  type MarketResponse,
  type SellRequest,
  type TankSnapshot,
} from '@shrimply/shared';
import { formatCash } from '../utils/format';

interface MarketModalProps {
  tank: TankSnapshot;
  market: MarketResponse;
  initialSelectedIds?: string[];
  onSell: (req: SellRequest) => Promise<boolean>;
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

  const nowMs = Date.now();
  const tankIsBrackish = isMarketplaceBrackish(selectedShrimp, tank.lastTestedReadings);
  const packIssue = getMarketplacePackIssue(
    selectedShrimp,
    { lastTestedReadings: tank.lastTestedReadings, isBrackish: tankIsBrackish },
    market.shippingPacksOwned > 0,
    nowMs,
  );
  const canShipMarketplace = !busy && packIssue === null;

  const canFulfillOrder = (ord: MarketOrder): boolean =>
    !busy && canFulfillBreederOrder(selectedShrimp, ord, market.shippingPacksOwned > 0);

  function toggle(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleSell(channel: SellRequest['channel'], orderId?: string) {
    setBusy(true);
    try {
      const ok = await onSell({ channel, tankId: tank.id, shrimpIds: selectedIds, orderId });
      if (ok) setSelectedIds([]);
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
          <div className="alert-warning">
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
              Instant bulk trade-in (~{market.lfsBuybackPercent}% value). Best for culls &amp;
              wild-type Skittles. No shipping pack needed.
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
            <h3>
              2. Hobbyist Marketplace (Pack of {market.marketplacePackSizes.join(' or ')})
            </h3>
            <p className="muted-note">
              {market.marketplacePayoutPercent}% market value! Requires{' '}
              {market.marketplacePackSizes.join(' or ')} matching-species shrimp, 1× Shipping Pack,
              and pH/GH/KH/{tankIsBrackish ? 'Salinity (SG)' : 'TDS'} tested within 24h.
            </p>
            {selectedShrimp.length > 0 && packIssue && (
              <p className="text-warning">{packIssue}</p>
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

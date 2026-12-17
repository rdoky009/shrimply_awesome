import { useState } from 'react';
import {
  CONSUMABLE_CATALOG,
  DECOR_CATALOG,
  EQUIPMENT_CATALOG,
  HAT_CATALOG,
  MAX_RACK_SLOTS,
  SPECIES_CATALOG,
  SUBSTRATE_CATALOG,
  VESSEL_CATALOG,
  isRoomUpgradeOwned,
  type BuyItemRequest,
  type ShopItemType,
  type TankSnapshot,
  type UserProfile,
} from '@shrimply/shared';
import { getAssetSpec } from '../assets/assetManifest';
import { formatCash } from '../utils/format';

type ShopTab = 'broodstock' | 'hardware' | 'substrates' | 'chem' | 'food' | 'vessels' | 'decor';

interface ShopModalProps {
  user: UserProfile;
  activeTank: TankSnapshot | null;
  tankCount: number;
  onBuy: (payload: BuyItemRequest) => Promise<void>;
  onCommissionTank: (payload: {
    name: string;
    vesselId: string;
    substrateId: string;
  }) => Promise<void>;
  onClose: () => void;
}

export function ShopModal({
  user,
  activeTank,
  tankCount,
  onBuy,
  onCommissionTank,
  onClose,
}: ShopModalProps) {
  const [tab, setTab] = useState<ShopTab>('broodstock');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [vesselSubId, setVesselSubId] = useState('sub_inert_gravel');
  const maxSlots = Math.min(user.maxRackSlots, MAX_RACK_SLOTS);

  async function handleBuy(
    itemType: ShopItemType,
    itemId: string,
    sex?: 'male' | 'female',
  ) {
    setBusyId(`${itemId}:${sex ?? ''}`);
    try {
      await onBuy({ itemType, itemId, tankId: activeTank?.id, sex });
    } finally {
      setBusyId(null);
    }
  }

  async function handleBuyVessel(vesselId: string) {
    setBusyId(`vessel:${vesselId}`);
    try {
      await onCommissionTank({
        name: `Tank #${tankCount + 1}`,
        vesselId,
        substrateId: vesselSubId,
      });
      onClose();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-xl" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Breeder Supply Shop — Cash: {formatCash(user.cashCents)}</h2>
          <button type="button" className="btn-small" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="tab-strip">
          {(
            [
              ['broodstock', 'Broodstock'],
              ['hardware', 'Hardware'],
              ['substrates', 'Substrates'],
              ['chem', 'Test & Water Chem'],
              ['food', 'Food, Botanicals & Ship'],
              ['vessels', 'Vessels'],
              ['decor', 'Plants, Decor & Hats'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`btn-small ${tab === key ? 'btn-accent' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="shop-grid">
          {tab === 'broodstock' &&
            SPECIES_CATALOG.filter((s) => s.shopPriceCents !== null).map((sp) => {
              const rodiLocked =
                sp.requiresRodiUnlock === true && !user.hasRodiUnit && user.reputation < 100;
              return (
                <div key={sp.speciesId} className="shop-card">
                  <div className="shop-card-top">
                    <span
                      className="color-swatch"
                      style={{ background: getAssetSpec(sp.assetKey).placeholder.color }}
                    />
                    <strong>{sp.displayName}</strong>
                    <span>{formatCash(sp.shopPriceCents!)}</span>
                  </div>
                  <p className="muted-note">
                    <em>{sp.scientificName}</em> —{' '}
                    {rodiLocked
                      ? 'Locked: Requires Under-Sink RO/DI Unit or 100+ Reputation.'
                      : sp.description}
                  </p>
                  <div className="inline-row">
                    <button
                      type="button"
                      className="btn-small btn-accent"
                      disabled={
                        rodiLocked ||
                        !activeTank ||
                        user.cashCents < sp.shopPriceCents! ||
                        busyId !== null
                      }
                      onClick={() => handleBuy('species', sp.speciesId, 'female')}
                    >
                      Buy ♀ to {activeTank?.name ?? 'Tank'}
                    </button>
                    <button
                      type="button"
                      className="btn-small"
                      disabled={
                        rodiLocked ||
                        !activeTank ||
                        user.cashCents < sp.shopPriceCents! ||
                        busyId !== null
                      }
                      onClick={() => handleBuy('species', sp.speciesId, 'male')}
                    >
                      Buy ♂
                    </button>
                  </div>
                </div>
              );
            })}

          {tab === 'hardware' &&
            EQUIPMENT_CATALOG.map((eq) => (
              <div key={eq.itemId} className="shop-card">
                <div className="shop-card-top">
                  <strong>{eq.displayName}</strong>
                  <span>{formatCash(eq.priceCents)}</span>
                </div>
                <p className="muted-note">{eq.description}</p>
                <div className="inline-row">
                  <small>In bag: {user.inventory[eq.itemId] ?? 0}</small>
                  <button
                    type="button"
                    className="btn-small btn-accent"
                    disabled={user.cashCents < eq.priceCents || busyId !== null}
                    onClick={() => handleBuy('equipment', eq.itemId)}
                  >
                    Buy
                  </button>
                </div>
              </div>
            ))}

          {tab === 'substrates' &&
            SUBSTRATE_CATALOG.map((sub) => (
              <div key={sub.substrateId} className="shop-card">
                <div className="shop-card-top">
                  <span
                    className="color-swatch"
                    style={{ background: getAssetSpec(sub.assetKey).placeholder.color }}
                  />
                  <strong>{sub.displayName}</strong>
                  <span>{formatCash(sub.priceCents)}</span>
                </div>
                <p className="muted-note">{sub.description}</p>
                <div className="inline-row">
                  <small>Bags owned: {user.inventory[sub.substrateId] ?? 0}</small>
                  <button
                    type="button"
                    className="btn-small btn-accent"
                    disabled={user.cashCents < sub.priceCents || busyId !== null}
                    onClick={() => handleBuy('substrate', sub.substrateId)}
                  >
                    Buy Bag
                  </button>
                </div>
              </div>
            ))}

          {tab === 'chem' &&
            CONSUMABLE_CATALOG.filter(
              (c) =>
                c.priceCents > 0 &&
                (c.category === 'testing' ||
                  c.category === 'room_upgrade' ||
                  c.category === 'water_chem' ||
                  c.category === 'remineralizer'),
            ).map((c) => {
              const alreadyOwned = isRoomUpgradeOwned(user, c.itemId);
              return (
                <div key={c.itemId} className="shop-card">
                  <div className="shop-card-top">
                    <strong>{c.displayName}</strong>
                    <span>{formatCash(c.priceCents)}</span>
                  </div>
                  <p className="muted-note">{c.description}</p>
                  <div className="inline-row">
                    <small>
                      {c.isPermanent
                        ? alreadyOwned
                          ? 'Installed'
                          : 'Room Upgrade'
                        : `Uses left: ${user.inventory[c.itemId] ?? 0}`}
                    </small>
                    <button
                      type="button"
                      className="btn-small btn-accent"
                      disabled={alreadyOwned || user.cashCents < c.priceCents || busyId !== null}
                      onClick={() => handleBuy('consumable', c.itemId)}
                    >
                      {alreadyOwned ? 'Owned' : `Buy${c.usesPerPurchase > 1 ? ` (+${c.usesPerPurchase})` : ''}`}
                    </button>
                  </div>
                </div>
              );
            })}

          {tab === 'food' &&
            CONSUMABLE_CATALOG.filter(
              (c) =>
                c.category === 'food' || c.category === 'botanical' || c.category === 'shipping',
            ).map((c) => (
              <div key={c.itemId} className="shop-card">
                <div className="shop-card-top">
                  <strong>{c.displayName}</strong>
                  <span>{formatCash(c.priceCents)}</span>
                </div>
                <p className="muted-note">{c.description}</p>
                <div className="inline-row">
                  <small>Owned: {user.inventory[c.itemId] ?? 0}</small>
                  <button
                    type="button"
                    className="btn-small btn-accent"
                    disabled={user.cashCents < c.priceCents || busyId !== null}
                    onClick={() => handleBuy('consumable', c.itemId)}
                  >
                    Buy (+{c.usesPerPurchase})
                  </button>
                </div>
              </div>
            ))}

          {tab === 'vessels' && (
            <>
              <div className="shop-card" style={{ gridColumn: '1 / -1' }}>
                <div className="inline-row">
                  <label>
                    Starting Substrate for New Tank ({tankCount}/{maxSlots} Rack Slots Used):
                    <select value={vesselSubId} onChange={(e) => setVesselSubId(e.target.value)}>
                      {SUBSTRATE_CATALOG.map((s) => (
                        <option key={s.substrateId} value={s.substrateId}>
                          {s.displayName} (+{formatCash(s.priceCents)})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
              {VESSEL_CATALOG.map((v) => {
                const sub = SUBSTRATE_CATALOG.find((s) => s.substrateId === vesselSubId);
                const total = v.priceCents + (sub?.priceCents ?? 0);
                const rackFull = tankCount >= maxSlots;
                return (
                  <div key={v.vesselId} className="shop-card">
                    <div className="shop-card-top">
                      <strong>
                        {v.displayName} ({v.gallons}g)
                      </strong>
                      <span>{formatCash(v.priceCents)}</span>
                    </div>
                    <p className="muted-note">
                      Max {v.maxShrimp} shrimp · Max {v.maxDecor} decor · {v.description}
                    </p>
                    <div className="inline-row">
                      <small>With substrate: {formatCash(total)}</small>
                      <button
                        type="button"
                        className="btn-small btn-accent"
                        disabled={rackFull || user.cashCents < total || busyId !== null}
                        onClick={() => handleBuyVessel(v.vesselId)}
                      >
                        {rackFull ? 'Rack Full' : 'Commission Tank'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </>
          )}

          {tab === 'decor' && (
            <>
              {DECOR_CATALOG.map((d) => (
                <div key={d.decorId} className="shop-card">
                  <div className="shop-card-top">
                    <span
                      className="color-swatch"
                      style={{ background: getAssetSpec(d.assetKey).placeholder.color }}
                    />
                    <strong>{d.displayName}</strong>
                    <span>{formatCash(d.priceCents)}</span>
                  </div>
                  <p className="muted-note">{d.description}</p>
                  <div className="inline-row">
                    <small>In bag: {user.inventory[d.decorId] ?? 0}</small>
                    <button
                      type="button"
                      className="btn-small btn-accent"
                      disabled={user.cashCents < d.priceCents || busyId !== null}
                      onClick={() => handleBuy('decor', d.decorId)}
                    >
                      Buy
                    </button>
                  </div>
                </div>
              ))}
              {HAT_CATALOG.map((h) => (
                <div key={h.hatId} className="shop-card">
                  <div className="shop-card-top">
                    <span
                      className="color-swatch"
                      style={{ background: getAssetSpec(h.assetKey).placeholder.color }}
                    />
                    <strong>🎩 {h.displayName}</strong>
                    <span>{formatCash(h.priceCents)}</span>
                  </div>
                  <p className="muted-note">{h.description}</p>
                  <div className="inline-row">
                    <small>In bag: {user.inventory[h.hatId] ?? 0}</small>
                    <button
                      type="button"
                      className="btn-small btn-accent"
                      disabled={user.cashCents < h.priceCents || busyId !== null}
                      onClick={() => handleBuy('hat', h.hatId)}
                    >
                      Buy Hat
                    </button>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

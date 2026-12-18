import { useState, type ReactNode } from 'react';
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
  isSpeciesRodiLocked,
  type BuyItemRequest,
  type CommissionTankRequest,
  type ShopItemType,
  type TankSnapshot,
  type UserProfile,
} from '@shrimply/shared';
import { getAssetSpec } from '../assets/assetManifest';
import { formatCash } from '../utils/format';
import { Modal } from './Modal';

type ShopTab = 'broodstock' | 'hardware' | 'substrates' | 'chem' | 'food' | 'vessels' | 'decor';

interface ShopModalProps {
  user: UserProfile;
  activeTank: TankSnapshot | null;
  tankCount: number;
  onBuy: (payload: BuyItemRequest) => Promise<void>;
  onCommissionTank: (payload: CommissionTankRequest) => Promise<void>;
  onClose: () => void;
}

function ShopItemCard({
  title,
  priceCents,
  swatchColor,
  description,
  meta,
  action,
}: {
  title: ReactNode;
  priceCents: number;
  swatchColor?: string;
  description: ReactNode;
  meta?: ReactNode;
  action: ReactNode;
}) {
  return (
    <div className="shop-card">
      <div className="shop-card-top">
        {swatchColor !== undefined && (
          <span className="color-swatch" style={{ background: swatchColor }} />
        )}
        <strong>{title}</strong>
        <span>{formatCash(priceCents)}</span>
      </div>
      <p className="muted-note">{description}</p>
      <div className="inline-row">
        {meta !== undefined && <small>{meta}</small>}
        {action}
      </div>
    </div>
  );
}

function BuyButton({
  label,
  disabled,
  onClick,
  accent = true,
}: {
  label: ReactNode;
  disabled: boolean;
  onClick: () => void;
  accent?: boolean;
}) {
  return (
    <button
      type="button"
      className={`btn-small${accent ? ' btn-accent' : ''}`}
      disabled={disabled}
      onClick={onClick}
    >
      {label}
    </button>
  );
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
  const busy = busyId !== null;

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
    <Modal
      title={`Breeder Supply Shop — Cash: ${formatCash(user.cashCents)}`}
      onClose={onClose}
      size="xl"
    >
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
            const price = sp.shopPriceCents!;
            const rodiLocked = isSpeciesRodiLocked(sp, user);
            const disabled = rodiLocked || !activeTank || user.cashCents < price || busy;
            return (
              <ShopItemCard
                key={sp.speciesId}
                title={sp.displayName}
                priceCents={price}
                swatchColor={getAssetSpec(sp.assetKey).placeholder.color}
                description={
                  <>
                    <em>{sp.scientificName}</em> —{' '}
                    {rodiLocked
                      ? 'Locked: Requires Under-Sink RO/DI Unit or 100+ Reputation.'
                      : sp.description}
                  </>
                }
                action={
                  <>
                    <BuyButton
                      label={`Buy ♀ to ${activeTank?.name ?? 'Tank'}`}
                      disabled={disabled}
                      onClick={() => handleBuy('species', sp.speciesId, 'female')}
                    />
                    <BuyButton
                      label="Buy ♂"
                      disabled={disabled}
                      accent={false}
                      onClick={() => handleBuy('species', sp.speciesId, 'male')}
                    />
                  </>
                }
              />
            );
          })}

        {tab === 'hardware' &&
          EQUIPMENT_CATALOG.map((eq) => (
            <ShopItemCard
              key={eq.itemId}
              title={eq.displayName}
              priceCents={eq.priceCents}
              description={eq.description}
              meta={`In bag: ${user.inventory[eq.itemId] ?? 0}`}
              action={
                <BuyButton
                  label="Buy"
                  disabled={user.cashCents < eq.priceCents || busy}
                  onClick={() => handleBuy('equipment', eq.itemId)}
                />
              }
            />
          ))}

        {tab === 'substrates' &&
          SUBSTRATE_CATALOG.map((sub) => (
            <ShopItemCard
              key={sub.substrateId}
              title={sub.displayName}
              priceCents={sub.priceCents}
              swatchColor={getAssetSpec(sub.assetKey).placeholder.color}
              description={sub.description}
              meta={`Bags owned: ${user.inventory[sub.substrateId] ?? 0}`}
              action={
                <BuyButton
                  label="Buy Bag"
                  disabled={user.cashCents < sub.priceCents || busy}
                  onClick={() => handleBuy('substrate', sub.substrateId)}
                />
              }
            />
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
            const meta = c.isPermanent
              ? alreadyOwned
                ? 'Installed'
                : 'Room Upgrade'
              : `Uses left: ${user.inventory[c.itemId] ?? 0}`;
            return (
              <ShopItemCard
                key={c.itemId}
                title={c.displayName}
                priceCents={c.priceCents}
                description={c.description}
                meta={meta}
                action={
                  <BuyButton
                    label={
                      alreadyOwned
                        ? 'Owned'
                        : `Buy${c.usesPerPurchase > 1 ? ` (+${c.usesPerPurchase})` : ''}`
                    }
                    disabled={alreadyOwned || user.cashCents < c.priceCents || busy}
                    onClick={() => handleBuy('consumable', c.itemId)}
                  />
                }
              />
            );
          })}

        {tab === 'food' &&
          CONSUMABLE_CATALOG.filter(
            (c) =>
              c.category === 'food' || c.category === 'botanical' || c.category === 'shipping',
          ).map((c) => (
            <ShopItemCard
              key={c.itemId}
              title={c.displayName}
              priceCents={c.priceCents}
              description={c.description}
              meta={`Owned: ${user.inventory[c.itemId] ?? 0}`}
              action={
                <BuyButton
                  label={`Buy (+${c.usesPerPurchase})`}
                  disabled={user.cashCents < c.priceCents || busy}
                  onClick={() => handleBuy('consumable', c.itemId)}
                />
              }
            />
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
                <ShopItemCard
                  key={v.vesselId}
                  title={`${v.displayName} (${v.gallons}g)`}
                  priceCents={v.priceCents}
                  description={`Max ${v.maxShrimp} shrimp · Max ${v.maxDecor} decor · ${v.description}`}
                  meta={`With substrate: ${formatCash(total)}`}
                  action={
                    <BuyButton
                      label={rackFull ? 'Rack Full' : 'Commission Tank'}
                      disabled={rackFull || user.cashCents < total || busy}
                      onClick={() => handleBuyVessel(v.vesselId)}
                    />
                  }
                />
              );
            })}
          </>
        )}

        {tab === 'decor' && (
          <>
            {DECOR_CATALOG.map((d) => (
              <ShopItemCard
                key={d.decorId}
                title={d.displayName}
                priceCents={d.priceCents}
                swatchColor={getAssetSpec(d.assetKey).placeholder.color}
                description={d.description}
                meta={`In bag: ${user.inventory[d.decorId] ?? 0}`}
                action={
                  <BuyButton
                    label="Buy"
                    disabled={user.cashCents < d.priceCents || busy}
                    onClick={() => handleBuy('decor', d.decorId)}
                  />
                }
              />
            ))}
            {HAT_CATALOG.map((h) => (
              <ShopItemCard
                key={h.hatId}
                title={`🎩 ${h.displayName}`}
                priceCents={h.priceCents}
                swatchColor={getAssetSpec(h.assetKey).placeholder.color}
                description={h.description}
                meta={`In bag: ${user.inventory[h.hatId] ?? 0}`}
                action={
                  <BuyButton
                    label="Buy Hat"
                    disabled={user.cashCents < h.priceCents || busy}
                    onClick={() => handleBuy('hat', h.hatId)}
                  />
                }
              />
            ))}
          </>
        )}
      </div>
    </Modal>
  );
}

import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  CONSUMABLE_CATALOG,
  DECOR_CATALOG,
  EQUIPMENT_CATALOG,
  HAT_CATALOG,
  SPECIES_CATALOG,
  SUBSTRATE_CATALOG,
  isRoomUpgradeOwned,
  isSpeciesRodiLocked,
  type BuyItemRequest,
  type CommissionTankRequest,
  type ShopItemType,
  type TankSnapshot,
  type UserProfile,
} from '@shrimply/shared';
import { formatCash } from '../utils/format';
import { SHOP_TABS, type ShopTab } from '../utils/shopTabs';
import { CommissionTankForm } from './CommissionTankForm';
import { Modal } from './Modal';
import { PixelSprite } from './PixelSprite';

interface ShopModalProps {
  user: UserProfile;
  activeTank: TankSnapshot | null;
  tankCount: number;
  initialTab?: ShopTab;
  onBuy: (payload: BuyItemRequest) => Promise<void>;
  onCommissionTank: (payload: CommissionTankRequest) => Promise<void>;
  onClose: () => void;
}

function ShopItemCard({
  title,
  priceCents,
  swatchAssetKey,
  description,
  meta,
  action,
}: {
  title: ReactNode;
  priceCents: number;
  swatchAssetKey?: string;
  description: ReactNode;
  meta?: ReactNode;
  action: ReactNode;
}) {
  return (
    <div className="shop-card">
      <div className="shop-card-top">
        {swatchAssetKey !== undefined && <PixelSprite assetKey={swatchAssetKey} />}
        <strong className="shop-card-title">{title}</strong>
        <span className="shop-price">{formatCash(priceCents)}</span>
      </div>
      <p className="muted-note">{description}</p>
      <div className="shop-card-footer">
        {meta !== undefined && <small className="shop-card-meta">{meta}</small>}
        <div className="shop-card-actions">{action}</div>
      </div>
    </div>
  );
}

function BuyButton({
  label,
  ariaLabel,
  disabled,
  onClick,
  accent = true,
}: {
  label: ReactNode;
  ariaLabel?: string;
  disabled: boolean;
  onClick: () => void;
  accent?: boolean;
}) {
  return (
    <button
      type="button"
      className={`btn-small${accent ? ' btn-accent' : ''}`}
      aria-label={ariaLabel}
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
  initialTab,
  onBuy,
  onCommissionTank,
  onClose,
}: ShopModalProps) {
  const [tab, setTab] = useState<ShopTab>(initialTab ?? 'broodstock');
  const [busyId, setBusyId] = useState<string | null>(null);
  const busy = busyId !== null;
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        nextIndex = (index + 1) % SHOP_TABS.length;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        nextIndex = (index - 1 + SHOP_TABS.length) % SHOP_TABS.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = SHOP_TABS.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const nextTab = SHOP_TABS[nextIndex];
    if (!nextTab) return;
    setTab(nextTab[0]);
    tabRefs.current[nextIndex]?.focus();
  }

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

  return (
    <Modal
      title="Breeder Supply Shop"
      onClose={onClose}
      closeOnBackdrop={false}
      size="xl"
    >
      <div className="shop-summary">
        <span className="shop-summary-label">Cash on hand</span>
        <span className="cash-pill">{formatCash(user.cashCents)}</span>
      </div>
      <div className="tab-strip" role="tablist" aria-label="Shop categories">
        {SHOP_TABS.map(([key, label], index) => (
          <button
            key={key}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            type="button"
            role="tab"
            id={`shop-tab-${key}`}
            className={`btn-small ${tab === key ? 'btn-accent' : ''}`}
            aria-selected={tab === key}
            aria-controls="shop-panel"
            tabIndex={tab === key ? 0 : -1}
            onClick={() => setTab(key)}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        className="shop-grid"
        id="shop-panel"
        role="tabpanel"
        aria-labelledby={`shop-tab-${tab}`}
        tabIndex={0}
      >
        {tab === 'broodstock' && (
          <p className="shop-intro">
            Broodstock is delivered to <strong>{activeTank?.name ?? 'your active tank'}</strong>.
          </p>
        )}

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
                swatchAssetKey={sp.assetKey}
                description={
                  <>
                    <em>{sp.scientificName}</em> —{' '}
                    {rodiLocked
                      ? 'Locked: Requires Under-Sink RO/DI Unit or 100+ Reputation.'
                      : sp.description}
                  </>
                }
                action={
                  <div className="buy-pair">
                    <BuyButton
                      label="Buy ♀"
                      ariaLabel={`Buy female ${sp.displayName} to ${activeTank?.name ?? 'Tank'}`}
                      disabled={disabled}
                      onClick={() => handleBuy('species', sp.speciesId, 'female')}
                    />
                    <BuyButton
                      label="Buy ♂"
                      ariaLabel={`Buy male ${sp.displayName} to ${activeTank?.name ?? 'Tank'}`}
                      disabled={disabled}
                      accent={false}
                      onClick={() => handleBuy('species', sp.speciesId, 'male')}
                    />
                  </div>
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
              swatchAssetKey={eq.assetKey}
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
              swatchAssetKey={sub.assetKey}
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
                swatchAssetKey={c.assetKey}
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
              swatchAssetKey={c.assetKey}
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
          <div className="shop-card" style={{ gridColumn: '1 / -1' }}>
            <h3>Commission New Tank (Uncycled)</h3>
            <CommissionTankForm
              user={user}
              tankCount={tankCount}
              onCommissionTank={onCommissionTank}
              onSuccess={onClose}
            />
          </div>
        )}

        {tab === 'decor' && (
          <>
            {DECOR_CATALOG.map((d) => (
              <ShopItemCard
                key={d.decorId}
                title={d.displayName}
                priceCents={d.priceCents}
                swatchAssetKey={d.assetKey}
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
                title={h.displayName}
                priceCents={h.priceCents}
                swatchAssetKey={h.assetKey}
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

import { useState } from 'react';
import {
  DECOR_CATALOG,
  HAT_CATALOG,
  JAR_BY_ID,
  JAR_CATALOG,
  SHRIMP_CATALOG,
  type ShopPurchaseKind,
  type TankState,
} from '@shrimply/shared';

export type ShopTab = 'shrimp' | 'decor' | 'hats' | 'jars';

interface ShopModalProps {
  tank: TankState;
  initialTab?: ShopTab;
  onBuy: (kind: ShopPurchaseKind, itemId: string) => Promise<void>;
  onClose: () => void;
}

export function ShopModal({ tank, initialTab = 'shrimp', onBuy, onClose }: ShopModalProps) {
  const [tab, setTab] = useState<ShopTab>(initialTab);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const currentJar = JAR_BY_ID[tank.jarId];
  const currentTier = currentJar?.tier ?? 1;
  const maxShrimp = currentJar?.maxShrimp ?? 6;

  const handlePurchase = async (kind: ShopPurchaseKind, itemId: string) => {
    setError(null);
    setBusyId(itemId);
    try {
      await onBuy(kind, itemId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Purchase failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header-row">
          <h2>Cozy Shrimp &amp; Decor Shop</h2>
          <div className="top-actions">
            <span className="pearl-pill">Pearls: {tank.pearls}</span>
            <button type="button" className="btn-small" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        <div className="tab-row">
          <button
            type="button"
            className={`btn-small ${tab === 'shrimp' ? 'tab-active' : ''}`}
            onClick={() => setTab('shrimp')}
          >
            Shrimp ({tank.shrimp.length}/{maxShrimp})
          </button>
          <button
            type="button"
            className={`btn-small ${tab === 'decor' ? 'tab-active' : ''}`}
            onClick={() => setTab('decor')}
          >
            Plants &amp; Decor
          </button>
          <button
            type="button"
            className={`btn-small ${tab === 'hats' ? 'tab-active' : ''}`}
            onClick={() => setTab('hats')}
          >
            Shrimp Hats
          </button>
          <button
            type="button"
            className={`btn-small ${tab === 'jars' ? 'tab-active' : ''}`}
            onClick={() => setTab('jars')}
          >
            Jar Upgrades
          </button>
        </div>

        {error && <div className="modal-error">{error}</div>}
        {tab === 'hats' && (
          <p className="catalog-desc">
            Click any shrimp in <strong>Inspect / Collect</strong> mode to put on or swap their hat!
          </p>
        )}

        <div className="catalog-grid">
          {tab === 'shrimp' &&
            SHRIMP_CATALOG.filter((s) => s.shopPrice !== null).map((s) => {
              const price = s.shopPrice!;
              const lockedByTier = currentTier < s.requiredJarTier;
              const fullTank = tank.shrimp.length >= maxShrimp;
              const disabled = lockedByTier || fullTank || tank.pearls < price || busyId === s.speciesId;
              return (
                <div key={s.speciesId} className="catalog-card">
                  <div className="catalog-title-row">
                    <span
                      className="color-swatch"
                      style={{ backgroundColor: s.placeholderColor }}
                    />
                    <strong>{s.displayName}</strong>
                  </div>
                  <p className="catalog-desc">{s.lore}</p>
                  <div className="catalog-footer">
                    <span className="badge">{price} Pearls</span>
                    <button
                      type="button"
                      className="btn-small"
                      disabled={disabled}
                      onClick={() => handlePurchase('shrimp', s.speciesId)}
                    >
                      {lockedByTier
                        ? `Tier ${s.requiredJarTier}`
                        : fullTank
                          ? 'Jar Full'
                          : busyId === s.speciesId
                            ? '...'
                            : 'Buy'}
                    </button>
                  </div>
                </div>
              );
            })}

          {tab === 'decor' &&
            DECOR_CATALOG.map((d) => {
              const inInventory = tank.ownedDecor[d.decorId] ?? 0;
              const placedCount = tank.placedDecor.filter((p) => p.decorId === d.decorId).length;
              const totalOwned = inInventory + placedCount;
              const disabled = tank.pearls < d.shopPrice || busyId === d.decorId;
              return (
                <div key={d.decorId} className="catalog-card">
                  <div className="catalog-title-row">
                    <span
                      className="color-swatch"
                      style={{ backgroundColor: d.placeholderColor }}
                    />
                    <strong>{d.displayName}</strong>
                    {totalOwned > 0 && <span className="badge">Owned: {totalOwned}</span>}
                  </div>
                  <p className="catalog-desc">
                    {d.description} (+{d.comfortBonus} comfort
                    {d.algaeReductionBonus > 0
                      ? `, -${Math.round(d.algaeReductionBonus * 100)}% algae`
                      : ''}
                    )
                  </p>
                  <div className="catalog-footer">
                    <span className="badge">{d.shopPrice} Pearls</span>
                    <button
                      type="button"
                      className="btn-small"
                      disabled={disabled}
                      onClick={() => handlePurchase('decor', d.decorId)}
                    >
                      {busyId === d.decorId ? '...' : 'Buy'}
                    </button>
                  </div>
                </div>
              );
            })}

          {tab === 'hats' &&
            HAT_CATALOG.map((hat) => {
              const inWardrobe = tank.ownedHats[hat.hatId] ?? 0;
              const wornCount = tank.shrimp.filter((s) => s.hatId === hat.hatId).length;
              const totalOwned = inWardrobe + wornCount;
              const disabled = tank.pearls < hat.shopPrice || busyId === hat.hatId;
              return (
                <div key={hat.hatId} className="catalog-card">
                  <div className="catalog-title-row">
                    <span
                      className="color-swatch"
                      style={{
                        background: hat.accentColor
                          ? `linear-gradient(135deg, ${hat.placeholderColor} 60%, ${hat.accentColor} 60%)`
                          : hat.placeholderColor,
                      }}
                    />
                    <strong>{hat.displayName}</strong>
                    {totalOwned > 0 && <span className="badge">Owned: {totalOwned}</span>}
                  </div>
                  <p className="catalog-desc">{hat.description}</p>
                  <div className="catalog-footer">
                    <span className="badge">{hat.shopPrice} Pearls</span>
                    <button
                      type="button"
                      className="btn-small"
                      disabled={disabled}
                      onClick={() => handlePurchase('hat', hat.hatId)}
                    >
                      {busyId === hat.hatId ? '...' : 'Buy'}
                    </button>
                  </div>
                </div>
              );
            })}

          {tab === 'jars' &&
            JAR_CATALOG.map((j) => {
              const owned = j.tier <= currentTier;
              const disabled = owned || tank.pearls < j.unlockCost || busyId === j.jarId;
              return (
                <div key={j.jarId} className="catalog-card">
                  <div className="catalog-title-row">
                    <span
                      className="color-swatch"
                      style={{ backgroundColor: j.placeholderColor }}
                    />
                    <strong>
                      Tier {j.tier}: {j.displayName}
                    </strong>
                  </div>
                  <p className="catalog-desc">
                    Holds up to {j.maxShrimp} shrimp and {j.maxDecorSlots} decor items.
                  </p>
                  <div className="catalog-footer">
                    <span className="badge">
                      {owned ? 'Owned' : `${j.unlockCost} Pearls`}
                    </span>
                    <button
                      type="button"
                      className="btn-small"
                      disabled={disabled}
                      onClick={() => handlePurchase('jar', j.jarId)}
                    >
                      {owned ? 'Active' : busyId === j.jarId ? '...' : 'Upgrade'}
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}

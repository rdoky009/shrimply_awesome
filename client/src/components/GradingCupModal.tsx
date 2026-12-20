import { useState } from 'react';
import {
  HAT_CATALOG,
  calculateChannelPayoutCents,
  calculateShrimpMarketPriceCents,
  getGradeBadge,
  getSpeciesDef,
  hasOrangeEyes,
  isMischlingCarrier,
  isOrangeEyeCarrier,
  type ShrimpEntity,
  type TankAction,
  type TankSummary,
  type UserProfile,
} from '@shrimply/shared';
import { formatCash } from '../utils/format';
import type { ShopTab } from '../utils/shopTabs';
import { Modal } from './Modal';

interface GradingCupModalProps {
  user: UserProfile;
  shrimp: ShrimpEntity;
  tankShrimp: ShrimpEntity[];
  currentTankId: string;
  allTanks: TankSummary[];
  actionPending: boolean;
  onAction: (action: TankAction) => Promise<boolean>;
  onOpenShop?: (tab?: ShopTab) => void;
  onQueueForSale: (shrimpId: string) => void;
  onClose: () => void;
}

export function GradingCupModal({
  user,
  shrimp,
  tankShrimp,
  currentTankId,
  allTanks,
  actionPending,
  onAction,
  onOpenShop,
  onQueueForSale,
  onClose,
}: GradingCupModalProps) {
  const sp = getSpeciesDef(shrimp.speciesId);
  const badge = getGradeBadge(shrimp.speciesId, shrimp.gradeScore);
  const marketVal = calculateShrimpMarketPriceCents(shrimp);
  const lfsVal = calculateChannelPayoutCents([shrimp], 'LFS').payoutCents;
  const otherTanks = allTanks.filter((t) => t.id !== currentTankId);
  const cullTank = otherTanks.find((t) => t.isCullTank);

  const mother = shrimp.motherId ? tankShrimp.find((s) => s.id === shrimp.motherId) : undefined;
  const father = shrimp.fatherId ? tankShrimp.find((s) => s.id === shrimp.fatherId) : undefined;
  const formatParent = (parent: ShrimpEntity | undefined, id: string | null): string => {
    if (!id) return 'Broodstock';
    if (parent) {
      const pSp = getSpeciesDef(parent.speciesId);
      return parent.nickname ?? `${pSp?.displayName ?? parent.speciesId} (G${Math.round(parent.gradeScore)})`;
    }
    return `#${id.slice(0, 6)}`;
  };

  const [nickname, setNickname] = useState(shrimp.nickname ?? '');
  const [targetTankId, setTargetTankId] = useState(otherTanks[0]?.id ?? '');
  const [useDrip, setUseDrip] = useState(user.hasDripKit);

  const ownedHats = HAT_CATALOG.filter((h) => (user.inventory[h.hatId] ?? 0) > 0);
  const stageLabel =
    shrimp.lifeStage === 'shrimplet' && sp?.hatchlingType === 'planktonic_zoea'
      ? 'planktonic zoea larva (yolk-fed)'
      : shrimp.lifeStage;

  return (
    <Modal
      title={
        <>
          Grading Cup — {shrimp.nickname ?? sp?.displayName ?? shrimp.speciesId}{' '}
          <span className="modal-title-meta">
            {shrimp.sex === 'female' ? '♀ Female' : '♂ Male'}
          </span>
        </>
      }
      onClose={onClose}
      closeOnBackdrop={false}
    >
      {shrimp.status === 'wrod_warning' && (
        <div className="alert-danger">
          WHITE RING OF DEATH WARNING! Widened abnormal carapace split (not a normal faint
          pre-molt seam). Stabilize tank GH/KH immediately to save this shrimp!
        </div>
      )}

      <div className="inspect-grid">
        <div>
          <strong>Species:</strong> {sp?.displayName}{' '}
          {sp?.scientificName ? <em>({sp.scientificName})</em> : null}
        </div>
        <div>
          <strong>Color Line:</strong> {shrimp.colorLine}
        </div>
        <div>
          <strong>Grade:</strong> {badge.tier} — {badge.label} ({Math.round(shrimp.gradeScore)}/100)
        </div>
        <div>
          <strong>Stage:</strong> {stageLabel} · <strong>Status:</strong> {shrimp.status}
        </div>
        <div>
          <strong>Est. Value:</strong> {formatCash(marketVal)} (LFS: {formatCash(lfsVal)})
        </div>
        {(shrimp.beeAlleles || shrimp.eyeAlleles) && (
          <div>
            <strong>Genetics:</strong>{' '}
            {shrimp.beeAlleles ? `Bee [${shrimp.beeAlleles.join('/')}]` : 'Neocaridina'}
            {shrimp.tigerAlleles ? ` · Tiger [${shrimp.tigerAlleles.join('/')}]` : ''}
            {hasOrangeEyes(shrimp)
              ? ' · ORANGE EYE (OE/OE)'
              : isOrangeEyeCarrier(shrimp)
                ? ' · OE Carrier (N/OE)'
                : ''}
            {isMischlingCarrier(shrimp) ? ' · Hidden TB Carrier!' : ''}
          </div>
        )}
        <div>
          <strong>Breeding:</strong>{' '}
          {shrimp.isBerried
            ? 'Berried (carrying eggs!)'
            : shrimp.isSaddled
              ? 'Saddled (ready to molt & breed)'
              : 'Normal'}
        </div>
        <div>
          <strong>Lineage:</strong> ♀ {formatParent(mother, shrimp.motherId)} × ♂{' '}
          {formatParent(father, shrimp.fatherId)}
        </div>
      </div>

      <div className="stat-bars">
        {[
          { label: 'Health', value: Math.round(shrimp.health), cls: 'fill-health' },
          { label: 'Stress', value: Math.round(shrimp.stress), cls: 'fill-stress' },
          { label: 'Food', value: Math.round(shrimp.foodLevel), cls: 'fill-food' },
        ].map((bar) => (
          <div key={bar.label} className="stat-bar-item">
            <div className="stat-bar-label">
              <span>{bar.label}</span>
              <strong>{bar.value}%</strong>
            </div>
            <div
              className="stat-bar-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.max(0, Math.min(100, bar.value))}
              aria-label={`${bar.label} ${bar.value}%`}
            >
              <div
                className={`stat-bar-fill ${bar.cls}`}
                style={{ width: `${Math.max(0, Math.min(100, bar.value))}%` }}
                aria-hidden="true"
              />
            </div>
          </div>
        ))}
      </div>

      {shrimp.status === 'dead' ? (
        <button
          type="button"
          className="btn-small btn-warning full-width"
          disabled={actionPending}
          onClick={async () => {
            if (await onAction({ type: 'REMOVE_DEAD_SHRIMP', shrimpId: shrimp.id })) {
              onClose();
            }
          }}
        >
          Remove Dead Shrimp (Prevents Ammonia Spike)
        </button>
      ) : (
        <>
          <div className="panel-section">
            <div className="inline-row">
              <input
                aria-label="Shrimp nickname"
                placeholder="Give nickname..."
                value={nickname}
                maxLength={24}
                onChange={(e) => setNickname(e.target.value)}
              />
              <button
                type="button"
                className="btn-small"
                disabled={actionPending}
                onClick={() => onAction({ type: 'RENAME_SHRIMP', shrimpId: shrimp.id, nickname })}
              >
                Save Name
              </button>
            </div>
          </div>

          {otherTanks.length > 0 && (
            <div className="panel-section">
              <h3>Transfer / Cull to Another Tank</h3>
              <div className="inline-row">
                <select
                  aria-label="Destination tank"
                  value={targetTankId}
                  onChange={(e) => setTargetTankId(e.target.value)}
                >
                  {otherTanks.map((t) => (
                    <option key={t.id} value={t.id}>
                      #{t.rackSlot} {t.name} ({t.isCycled ? 'Cycled' : 'Uncycled'})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn-small btn-accent"
                  disabled={!targetTankId || actionPending}
                  onClick={async () => {
                    const ok = await onAction({
                      type: 'TRANSFER_SHRIMP',
                      shrimpId: shrimp.id,
                      targetTankId,
                      useDripAcclimation: useDrip,
                    });
                    if (ok) onClose();
                  }}
                >
                  Move Shrimp
                </button>
              </div>
              <div className="inline-row">
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={useDrip}
                    disabled={!user.hasDripKit}
                    onChange={(e) => setUseDrip(e.target.checked)}
                  />
                  {user.hasDripKit
                    ? 'Use Drip Acclimation (Prevents osmotic shock)'
                    : 'Buy Drip Acclimation Kit in Shop to prevent shock'}
                </label>
                {!user.hasDripKit && onOpenShop && (
                  <button
                    type="button"
                    className="btn-small"
                    onClick={() => onOpenShop('chem')}
                  >
                    Open Shop
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="panel-section">
            <div className="inline-row">
              {cullTank && (
                <button
                  type="button"
                  className="btn-small"
                  disabled={actionPending}
                  onClick={async () => {
                    const ok = await onAction({
                      type: 'TRANSFER_SHRIMP',
                      shrimpId: shrimp.id,
                      targetTankId: cullTank.id,
                      useDripAcclimation: user.hasDripKit,
                    });
                    if (ok) onClose();
                  }}
                >
                  Send to Cull Tank ({cullTank.name})
                </button>
              )}
              {otherTanks.length > 0 && !cullTank && (
                <span className="muted-note">
                  Mark a tank as Cull / Skittles Tank in Hardware to enable one-click culling.
                </span>
              )}
              <button
                type="button"
                className="btn-small btn-accent"
                onClick={() => onQueueForSale(shrimp.id)}
              >
                Queue for Sale in Market
              </button>
            </div>
          </div>

          <div className="panel-section">
            <h3>Cosmetic Shrimp Hat</h3>
            <div className="inline-row">
              {shrimp.hatId && (
                <button
                  type="button"
                  className="btn-small"
                  disabled={actionPending}
                  onClick={() => onAction({ type: 'EQUIP_HAT', shrimpId: shrimp.id, hatId: null })}
                >
                  Remove Hat
                </button>
              )}
              {ownedHats.map((h) => (
                <button
                  key={h.hatId}
                  type="button"
                  className="btn-small"
                  disabled={actionPending}
                  onClick={() =>
                    onAction({ type: 'EQUIP_HAT', shrimpId: shrimp.id, hatId: h.hatId })
                  }
                >
                  Equip {h.displayName}
                </button>
              ))}
              {ownedHats.length === 0 && !shrimp.hatId && (
                <span className="muted-note">Buy cosmetic hats in the Shop!</span>
              )}
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}

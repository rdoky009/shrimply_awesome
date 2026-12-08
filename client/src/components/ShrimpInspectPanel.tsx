import { HAT_BY_ID, SHRIMP_BY_ID, type ShrimpEntity } from '@shrimply/shared';
import { getShrimpFoodColor, getShrimpFoodStatus } from '../game/shrimpFood';

interface ShrimpInspectPanelProps {
  shrimp: ShrimpEntity;
  ownedHats: Record<string, number>;
  onEquipHat: (shrimpId: string, hatId: string | null) => void;
  onBuyHats: () => void;
}

export function ShrimpInspectPanel({
  shrimp,
  ownedHats,
  onEquipHat,
  onBuyHats,
}: ShrimpInspectPanelProps) {
  const foodPct = Math.round(Math.max(0, Math.min(100, shrimp.foodLevel)));
  const foodStatus = getShrimpFoodStatus(shrimp.foodLevel);
  const foodColor = getShrimpFoodColor(shrimp.foodLevel);

  return (
    <section className="sub-panel">
      <div>
        <strong>{shrimp.name ?? 'Shrimp'}</strong> —{' '}
        {SHRIMP_BY_ID[shrimp.speciesId]?.displayName} ({shrimp.lifeStage})
        {' · '}Mood: <strong>{shrimp.mood}</strong>
        {shrimp.isBerried ? ' · Berried!' : ''}
      </div>
      <div className="shrimp-food-row" aria-label={`Food level ${foodPct}% (${foodStatus})`}>
        <span>
          <strong>Food:</strong> {foodPct}% ({foodStatus})
        </span>
        <div className="meter-track shrimp-food-track">
          <div
            className="meter-fill"
            style={{
              width: `${foodPct}%`,
              backgroundColor: foodColor,
            }}
          />
        </div>
      </div>
      <div className="decor-tray">
        <strong>Hat:</strong>
        {shrimp.hatId && HAT_BY_ID[shrimp.hatId] ? (
          <>
            <span className="badge">{HAT_BY_ID[shrimp.hatId]!.displayName}</span>
            <button
              type="button"
              className="btn-small"
              onClick={() => onEquipHat(shrimp.id, null)}
            >
              Take Off
            </button>
          </>
        ) : (
          <span className="badge">None</span>
        )}
        {Object.entries(ownedHats)
          .filter(([, qty]) => qty > 0)
          .map(([hatId, qty]) => {
            const hat = HAT_BY_ID[hatId];
            if (!hat) return null;
            return (
              <button
                key={hatId}
                type="button"
                className="btn-small"
                onClick={() => onEquipHat(shrimp.id, hatId)}
              >
                Wear {hat.displayName}
                {qty > 1 ? ` (${qty})` : ''}
              </button>
            );
          })}
        <button type="button" className="btn-small" onClick={onBuyHats}>
          Buy Hats
        </button>
      </div>
    </section>
  );
}

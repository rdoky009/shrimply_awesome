import { DECOR_BY_ID, JAR_BY_ID, type TankState } from '@shrimply/shared';

interface DecorTrayProps {
  tank: TankState;
  selectedDecorId: string | null;
  onPlaceDecor: (decorId: string) => void;
  onFlipSelected: () => void;
  onStowSelected: () => void;
  onBuyDecor: () => void;
}

export function DecorTray({
  tank,
  selectedDecorId,
  onPlaceDecor,
  onFlipSelected,
  onStowSelected,
  onBuyDecor,
}: DecorTrayProps) {
  const jarDef = JAR_BY_ID[tank.jarId];
  const ownedEntries = Object.entries(tank.ownedDecor).filter(
    ([decorId, qty]) => qty > 0 && Boolean(DECOR_BY_ID[decorId]),
  );

  return (
    <section className="sub-panel">
      <div className="decor-tray">
        <strong>
          Decor Inventory ({tank.placedDecor.length}/{jarDef?.maxDecorSlots ?? 5} placed):
        </strong>
        {ownedEntries.length === 0 ? (
          <span className="badge">None unplaced</span>
        ) : (
          ownedEntries.map(([decorId, qty]) => {
            const def = DECOR_BY_ID[decorId]!;
            return (
              <button
                key={decorId}
                type="button"
                className="btn-small"
                onClick={() => onPlaceDecor(decorId)}
              >
                + {def.displayName}
                {qty > 1 ? ` (${qty})` : ''}
              </button>
            );
          })
        )}
        <button type="button" className="btn-small" onClick={onBuyDecor}>
          Buy Decor
        </button>
      </div>
      {selectedDecorId && (
        <div className="decor-tray">
          <button type="button" className="btn-small" onClick={onFlipSelected}>
            Flip
          </button>
          <button type="button" className="btn-small" onClick={onStowSelected}>
            Stow
          </button>
        </div>
      )}
    </section>
  );
}

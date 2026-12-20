import { useState } from 'react';
import {
  CONSUMABLE_CATALOG,
  DECOR_CATALOG,
  DEFAULT_VESSEL_BOUNDS,
  EQUIPMENT_CATALOG,
  clamp,
  getDecorItem,
  getEquipmentDef,
  getVesselDef,
  type TankAction,
  type TankSnapshot,
  type UserProfile,
} from '@shrimply/shared';
import { getAssetSpec } from '../assets/assetManifest';
import { Modal } from './Modal';

interface HardwareModalProps {
  user: UserProfile;
  tank: TankSnapshot;
  actionPending: boolean;
  onAction: (action: TankAction) => Promise<boolean>;
  onClose: () => void;
}

const BOTANICALS = CONSUMABLE_CATALOG.filter((c) => c.category === 'botanical');

export function HardwareModal({
  user,
  tank,
  actionPending,
  onAction,
  onClose,
}: HardwareModalProps) {
  const [tankName, setTankName] = useState(tank.name);
  const vessel = getVesselDef(tank.vesselId);
  const b = vessel?.bounds ?? DEFAULT_VESSEL_BOUNDS;

  const ownedGear = EQUIPMENT_CATALOG.filter((e) => (user.inventory[e.itemId] ?? 0) > 0);
  const ownedDecor = DECOR_CATALOG.filter((d) => (user.inventory[d.decorId] ?? 0) > 0);

  return (
    <Modal
      title="Hardware & Aquascape"
      onClose={onClose}
      closeOnBackdrop={false}
      size="wide"
    >
      <p className="modal-subtitle">{tank.name}</p>
      <section className="panel-section">
        <h3>Tank Label</h3>
        <div className="inline-row">
          <input
            type="text"
            aria-label="Tank name"
            value={tankName}
            maxLength={40}
            onChange={(e) => setTankName(e.target.value)}
            placeholder="Tank name"
          />
          <button
            type="button"
            className="btn-small btn-accent"
            disabled={!tankName.trim() || tankName.trim() === tank.name || actionPending}
            onClick={() => onAction({ type: 'RENAME_TANK', name: tankName.trim() })}
          >
            Rename Tank
          </button>
        </div>
        <div className="inline-row">
          <span className="muted-note">
            Cull / Skittles Tank designation makes this tank the destination for
            &ldquo;Send to Cull Tank&rdquo; actions in the Grading Cup.
          </span>
          <button
            type="button"
            className={`btn-small ${tank.isCullTank ? '' : 'btn-accent'}`}
            disabled={actionPending}
            onClick={() => onAction({ type: 'SET_CULL_TANK', isCull: !tank.isCullTank })}
          >
            {tank.isCullTank ? 'Unmark Cull Tank' : 'Mark as Cull / Skittles Tank'}
          </button>
        </div>
      </section>

      <section className="panel-section">
        <h3>Installed Hardware</h3>
        {tank.equipment.length === 0 ? (
          <p className="muted-note">No hardware installed yet! Install a filter first.</p>
        ) : (
          <div className="chip-row">
            {tank.equipment.map((eq) => {
              const def = getEquipmentDef(eq.itemId);
              return (
                <span key={eq.id} className="badge">
                  {eq.slot}: {def?.displayName ?? eq.itemId}
                  {eq.targetTemp !== null ? ` (${eq.targetTemp}°C)` : ''}
                </span>
              );
            })}
          </div>
        )}

        <h4 style={{ marginTop: 10 }}>Install from Inventory</h4>
        <div className="chip-row">
          {ownedGear.length === 0 ? (
            <span className="muted-note">Buy filters, heaters, lights, or feeding dishes in the Shop.</span>
          ) : (
            ownedGear.map((eq) => (
              <button
                key={eq.itemId}
                type="button"
                className="btn-small btn-accent"
                disabled={actionPending}
                onClick={() => onAction({ type: 'INSTALL_EQUIPMENT', itemId: eq.itemId })}
              >
                Install {eq.displayName} ({user.inventory[eq.itemId]})
              </button>
            ))
          )}
        </div>
      </section>

      <section className="panel-section">
        <h3>Botanicals (Active: {tank.botanicals.length})</h3>
        <div className="chip-row">
          {BOTANICALS.map((bot) => {
            const qty = user.inventory[bot.itemId] ?? 0;
            return (
              <button
                key={bot.itemId}
                type="button"
                className="btn-small"
                disabled={qty <= 0 || actionPending}
                onClick={() => onAction({ type: 'ADD_BOTANICAL', itemId: bot.itemId })}
              >
                Add {bot.displayName} ({qty})
              </button>
            );
          })}
        </div>
      </section>

      <section className="panel-section">
        <h3>
          Placed Plants &amp; Hardscape ({tank.decor.length}/{vessel?.maxDecor ?? 6})
        </h3>
        <div className="chip-row">
          {tank.decor.map((d) => {
            const def = getDecorItem(d.itemId);
            return (
              <div key={d.id} className="inline-row" style={{ gap: 4 }}>
                <span className="badge">{def?.displayName ?? d.itemId}</span>
                <button
                  type="button"
                  className="btn-small"
                  disabled={actionPending}
                  aria-label="Move Left"
                  title="Move Left"
                  onClick={() =>
                    onAction({
                      type: 'MOVE_DECOR',
                      placedDecorId: d.id,
                      x: Math.round(clamp(d.x - 14, b.x + 16, b.x + b.width - 16)),
                      y: d.y,
                    })
                  }
                >
                  <span aria-hidden="true">←</span>
                </button>
                <button
                  type="button"
                  className="btn-small"
                  disabled={actionPending}
                  aria-label="Move Right"
                  title="Move Right"
                  onClick={() =>
                    onAction({
                      type: 'MOVE_DECOR',
                      placedDecorId: d.id,
                      x: Math.round(clamp(d.x + 14, b.x + 16, b.x + b.width - 16)),
                      y: d.y,
                    })
                  }
                >
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  className="btn-small"
                  disabled={actionPending}
                  aria-label="Flip horizontally"
                  title="Flip horizontally"
                  onClick={() => onAction({ type: 'FLIP_DECOR', placedDecorId: d.id })}
                >
                  <span aria-hidden="true">⇄</span>
                </button>
                <button
                  type="button"
                  className="btn-small"
                  disabled={actionPending}
                  aria-label="Remove back to inventory"
                  title="Remove back to inventory"
                  onClick={() => onAction({ type: 'REMOVE_DECOR', placedDecorId: d.id })}
                >
                  <span aria-hidden="true">✕</span>
                </button>
              </div>
            );
          })}
        </div>

        <h4 style={{ marginTop: 10 }}>Place from Inventory</h4>
        <div className="chip-row">
          {ownedDecor.length === 0 ? (
            <span className="muted-note">Buy moss, plants, or hardscape in the Shop.</span>
          ) : (
            ownedDecor.map((d) => (
              <button
                key={d.decorId}
                type="button"
                className="btn-small btn-accent"
                disabled={actionPending}
                onClick={() => {
                  const rx = Math.round(b.x + 28 + Math.random() * Math.max(40, b.width - 56));
                  const ry =
                    d.layer === 'surface'
                      ? b.waterlineY + 4
                      : b.substrateY - Math.round(getAssetSpec(d.assetKey).height / 2);
                  onAction({ type: 'PLACE_DECOR', itemId: d.decorId, x: rx, y: ry });
                }}
              >
                Place {d.displayName} ({user.inventory[d.decorId]})
              </button>
            ))
          )}
        </div>
      </section>
    </Modal>
  );
}

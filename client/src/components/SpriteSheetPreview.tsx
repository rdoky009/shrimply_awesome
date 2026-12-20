import { useEffect, useRef } from 'react';
import { PLACEHOLDER_SPECS, type PlaceholderSpec } from '../assets/assetPlaceholders';
import { drawPlaceholderMask } from '../assets/placeholderRenderer';

const SCALE = 4;

const GROUPS: ReadonlyArray<{ title: string; match: (key: string) => boolean }> = [
  { title: 'Shrimp & Cues', match: (k) => k.startsWith('shrimp_') || k.startsWith('cue_') },
  { title: 'Equipment', match: (k) => k.startsWith('equip_') },
  { title: 'Substrates', match: (k) => k.startsWith('sub_') },
  { title: 'Tools', match: (k) => k.startsWith('tool_') },
  { title: 'Chemistry & Minerals', match: (k) => k.startsWith('chem_') || k.startsWith('min_') },
  { title: 'Botanicals & Foods', match: (k) => k.startsWith('bot_') || k.startsWith('food_') || k.startsWith('ship_') },
  { title: 'Decor', match: (k) => k.startsWith('decor_') },
  { title: 'Hats', match: (k) => k.startsWith('hat_') },
  { title: 'Vessels (glass frames)', match: (k) => k.startsWith('vessel_') },
];

function MaskPreview({
  assetKey,
  spec,
  scale,
}: {
  assetKey: string;
  spec: PlaceholderSpec;
  scale: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    drawPlaceholderMask(ctx, spec, 0, 0);
  }, [assetKey, spec]);

  if (!spec.mask) {
    return (
      <span
        className="sprite-sheet-chip"
        style={{ background: spec.color, borderColor: spec.accentColor ?? '#2F3E46' }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      width={spec.width}
      height={spec.height}
      className="sprite-sheet-canvas"
      style={{ width: `${spec.width * scale}px`, height: `${spec.height * scale}px` }}
    />
  );
}

export function SpriteSheetPreview() {
  const entries = Object.entries(PLACEHOLDER_SPECS);
  return (
    <div className="sprite-sheet">
      <header className="sprite-sheet-header">
        <h1>Placeholder Sprite Sheet</h1>
        <p>
          Every assetKey at {SCALE}× (crisp virtual pixels). Add a PNG override in{' '}
          <code>client/public/assets/</code> + <code>ASSET_OVERRIDES</code> to replace any of these.
        </p>
      </header>
      {GROUPS.map((group) => {
        const items = entries.filter(([key]) => group.match(key));
        if (items.length === 0) return null;
        return (
          <section key={group.title} className="sprite-sheet-group">
            <h2>{group.title}</h2>
            <div className="sprite-sheet-grid">
              {items.map(([key, spec]) => (
                <figure key={key} className="sprite-sheet-card">
                  <div className="sprite-sheet-stage">
                    <MaskPreview
                      assetKey={key}
                      spec={spec}
                      scale={spec.width <= 6 ? 8 : spec.width >= 100 ? 0.25 : SCALE}
                    />
                  </div>
                  <figcaption>
                    <code>{key}</code>
                    <span>
                      {spec.width}×{spec.height}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

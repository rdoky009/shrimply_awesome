import { SIM_CONFIG, type TankStats } from '@shrimply/shared';

interface TankMetersProps {
  stats: TankStats;
}

export function TankMeters({ stats }: TankMetersProps) {
  return (
    <section className="meters-row" aria-label="Tank health indicators">
      <div className="meter-card">
        <div className="meter-header">
          <span>Clarity</span>
          <span>{Math.round(stats.waterClarity)}%</span>
        </div>
        <div className="meter-track">
          <div
            className="meter-fill"
            style={{
              width: `${Math.round(stats.waterClarity)}%`,
              backgroundColor: stats.waterClarity >= 60 ? '#84A98C' : '#D4A373',
            }}
          />
        </div>
      </div>

      <div className="meter-card">
        <div className="meter-header">
          <span>Food</span>
          <span>{Math.round(stats.foodLevel)}%</span>
        </div>
        <div className="meter-track">
          <div
            className="meter-fill"
            style={{
              width: `${Math.round(stats.foodLevel)}%`,
              backgroundColor:
                stats.foodLevel > SIM_CONFIG.OVERFED_THRESHOLD
                  ? '#E07A5F'
                  : stats.foodLevel >= SIM_CONFIG.FOOD_SWEET_MIN
                    ? '#84A98C'
                    : '#D4A373',
            }}
          />
        </div>
      </div>

      <div className="meter-card">
        <div className="meter-header">
          <span>Algae</span>
          <span>{Math.round(stats.algaeLevel)}%</span>
        </div>
        <div className="meter-track">
          <div
            className="meter-fill"
            style={{
              width: `${Math.round(stats.algaeLevel)}%`,
              backgroundColor:
                stats.algaeLevel <= SIM_CONFIG.ALGAE_SWEET_MAX
                  ? '#84A98C'
                  : stats.algaeLevel <= 65
                    ? '#D4A373'
                    : '#E07A5F',
            }}
          />
        </div>
      </div>

      <div className="meter-card">
        <div className="meter-header">
          <span>Comfort</span>
          <span>{Math.round(stats.comfortScore)}%</span>
        </div>
        <div className="meter-track">
          <div
            className="meter-fill"
            style={{
              width: `${Math.round(stats.comfortScore)}%`,
              backgroundColor: '#52796F',
            }}
          />
        </div>
      </div>
    </section>
  );
}

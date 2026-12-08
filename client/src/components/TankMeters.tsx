import { SIM_CONFIG, type TankStats } from '@shrimply/shared';

interface TankMetersProps {
  stats: TankStats;
}

export function TankMeters({ stats }: TankMetersProps) {
  const meters = [
    {
      label: 'Clarity',
      value: Math.round(stats.waterClarity),
      color: stats.waterClarity >= 60 ? '#84A98C' : '#D4A373',
    },
    {
      label: 'Food',
      value: Math.round(stats.foodLevel),
      color:
        stats.foodLevel > SIM_CONFIG.OVERFED_THRESHOLD
          ? '#E07A5F'
          : stats.foodLevel >= SIM_CONFIG.FOOD_SWEET_MIN
            ? '#84A98C'
            : '#D4A373',
    },
    {
      label: 'Algae',
      value: Math.round(stats.algaeLevel),
      color:
        stats.algaeLevel <= SIM_CONFIG.ALGAE_SWEET_MAX
          ? '#84A98C'
          : stats.algaeLevel <= 65
            ? '#D4A373'
            : '#E07A5F',
    },
    {
      label: 'Comfort',
      value: Math.round(stats.comfortScore),
      color: '#52796F',
    },
  ];

  return (
    <section className="meters-row" aria-label="Tank health indicators">
      {meters.map((meter) => (
        <div key={meter.label} className="meter-card">
          <div className="meter-header">
            <span>{meter.label}</span>
            <span>{meter.value}%</span>
          </div>
          <div className="meter-track">
            <div
              className="meter-fill"
              style={{
                width: `${meter.value}%`,
                backgroundColor: meter.color,
              }}
            />
          </div>
        </div>
      ))}
    </section>
  );
}

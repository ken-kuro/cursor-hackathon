import { formatPercent } from '../../types';

interface SaturationBarProps {
  score: number;
  confidence: number;
  showLabel?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

function getBarColor(score: number): string {
  if (score < 0.3) return 'bg-crisis-red';
  if (score < 0.6) return 'bg-crisis-orange';
  if (score < 0.9) return 'bg-crisis-yellow';
  return 'bg-crisis-green';
}

function getConfidenceStyle(confidence: number): string {
  if (confidence < 0.3) return 'pattern-stripes opacity-60';
  if (confidence < 0.6) return 'pattern-stripes opacity-80';
  return '';
}

const sizeStyles = {
  sm: 'h-1.5',
  md: 'h-2',
  lg: 'h-3',
};

export function SaturationBar({
  score,
  confidence,
  showLabel = false,
  size = 'md',
}: SaturationBarProps) {
  const barColor = getBarColor(score);
  const confidenceStyle = getConfidenceStyle(confidence);

  return (
    <div className="w-full">
      {showLabel && (
        <div className="flex justify-between text-xs mb-1">
          <span className="text-command-muted">Saturation</span>
          <span className="text-command-text font-mono">
            {formatPercent(score)}
            {confidence < 0.5 && (
              <span className="text-command-muted ml-1">
                (±{formatPercent(1 - confidence)})
              </span>
            )}
          </span>
        </div>
      )}
      <div className={`w-full bg-command-border rounded-full overflow-hidden ${sizeStyles[size]}`}>
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor} ${confidenceStyle}`}
          style={{ width: `${Math.min(100, score * 100)}%` }}
        />
      </div>
    </div>
  );
}

interface CategoryBarsProps {
  byCategory: Record<string, number>;
  gap: Record<string, number>;
}

export function CategoryBars({ byCategory, gap }: CategoryBarsProps) {
  const categories = [
    { key: 'food', icon: '🍚', label: 'Food' },
    { key: 'water', icon: '💧', label: 'Water' },
    { key: 'medical', icon: '🏥', label: 'Medical' },
    { key: 'shelter', icon: '🏠', label: 'Shelter' },
    { key: 'rescue', icon: '🚁', label: 'Rescue' },
  ];

  return (
    <div className="space-y-2">
      {categories.map(({ key, icon, label }) => {
        const score = byCategory[key] ?? 0;
        const remaining = gap[key] ?? 0;
        const barColor = getBarColor(score);

        return (
          <div key={key} className="flex items-center gap-2">
            <span className="w-5 text-center">{icon}</span>
            <span className="w-16 text-xs text-command-muted">{label}</span>
            <div className="flex-1 h-1.5 bg-command-border rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${barColor}`}
                style={{ width: `${Math.min(100, score * 100)}%` }}
              />
            </div>
            <span className="w-12 text-xs text-right font-mono text-command-muted">
              {remaining > 0 ? `-${Math.round(remaining)}` : '✓'}
            </span>
          </div>
        );
      })}
    </div>
  );
}


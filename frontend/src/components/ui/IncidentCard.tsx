import type { Incident } from '../../types';
import { STATUS_LABELS, URGENCY_LABELS, URGENCY_COLORS, formatPercent } from '../../types';
import { Badge } from './Badge';
import { SaturationBar, CategoryBars } from './SaturationBar';

interface IncidentCardProps {
  incident: Incident;
  onClick?: () => void;
  isSelected?: boolean;
  showDetails?: boolean;
  actions?: React.ReactNode;
}

function getStatusVariant(status: string): 'default' | 'success' | 'warning' | 'danger' | 'info' | 'muted' {
  switch (status) {
    case 'unverified':
      return 'muted';
    case 'verified_pending':
      return 'danger';
    case 'in_progress':
      return 'warning';
    case 'partially_satisfied':
      return 'info';
    case 'satisfied':
      return 'success';
    case 'closed':
      return 'muted';
    default:
      return 'default';
  }
}

function getTimeSince(dateStr: string): string {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const hours = Math.floor((now - then) / (1000 * 60 * 60));

  if (hours < 1) return 'Just now';
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function IncidentCard({
  incident,
  onClick,
  isSelected = false,
  showDetails = false,
  actions,
}: IncidentCardProps) {
  const { saturation } = incident;

  return (
    <div
      onClick={onClick}
      className={`
        bg-command-surface border rounded-lg p-4 transition-all
        ${onClick ? 'cursor-pointer hover:border-command-muted' : ''}
        ${isSelected ? 'border-crisis-orange ring-1 ring-crisis-orange/30' : 'border-command-border'}
      `}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="flex-1 min-w-0">
          <h3 className="font-medium text-command-text truncate">
            {incident.locationName}
          </h3>
          <p className="text-xs text-command-muted mt-0.5">
            {incident.populationAffected} people affected • {getTimeSince(incident.reportedAt)}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <Badge variant={getStatusVariant(incident.status)}>
            {STATUS_LABELS[incident.status]}
          </Badge>
        </div>
      </div>

      {/* Urgency & Saturation */}
      <div className="flex items-center gap-3 mb-3">
        <div className="flex items-center gap-1">
          <span className={`text-sm font-medium ${URGENCY_COLORS[incident.urgencyWeight]}`}>
            ●
          </span>
          <span className="text-xs text-command-muted">
            {URGENCY_LABELS[incident.urgencyWeight]}
          </span>
        </div>
        <div className="flex-1">
          <SaturationBar
            score={saturation.score}
            confidence={saturation.confidence}
            size="sm"
          />
        </div>
        <span className="text-xs font-mono text-command-text">
          {formatPercent(saturation.score)}
        </span>
      </div>

      {/* Confidence Warning */}
      {saturation.confidence < 0.4 && (
        <div className="flex items-center gap-1.5 text-xs text-crisis-yellow mb-3">
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span>Low confidence - external aid estimated</span>
        </div>
      )}

      {/* Detailed breakdown */}
      {showDetails && (
        <div className="mt-4 pt-4 border-t border-command-border">
          <h4 className="text-xs font-medium text-command-muted mb-2">Supply Status</h4>
          <CategoryBars byCategory={saturation.byCategory} gap={saturation.gap} />

          {/* Assigned rescuers */}
          {incident.assignedRescuerIds.length > 0 && (
            <div className="mt-4">
              <h4 className="text-xs font-medium text-command-muted mb-2">
                Assigned Rescuers ({incident.assignedRescuerIds.length})
              </h4>
              <div className="flex flex-wrap gap-1">
                {incident.assignedRescuerIds.map((id) => (
                  <span
                    key={id}
                    className="inline-flex items-center px-2 py-0.5 bg-command-border rounded text-xs"
                  >
                    🚗 {id.slice(0, 8)}...
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Recent deliveries */}
          {incident.deliveries.length > 0 && (
            <div className="mt-4">
              <h4 className="text-xs font-medium text-command-muted mb-2">
                Recent Deliveries ({incident.deliveries.length})
              </h4>
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {incident.deliveries.slice(-3).map((delivery) => (
                  <div
                    key={delivery.id}
                    className="flex items-center justify-between text-xs bg-command-bg rounded px-2 py-1"
                  >
                    <span className="text-command-text">{delivery.rescuerName}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-command-muted">
                        {Object.entries(delivery.supplies)
                          .filter(([, v]) => v && v > 0)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(', ')}
                      </span>
                      {delivery.verificationStatus === 'coordinator_verified' ? (
                        <span className="text-crisis-green">✓</span>
                      ) : (
                        <span className="text-crisis-yellow">○</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Actions */}
      {actions && (
        <div className="mt-4 pt-4 border-t border-command-border">
          {actions}
        </div>
      )}
    </div>
  );
}


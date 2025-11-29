import { Rescuer, TrustEvent, TrustEventType } from '../types/index.js';

/**
 * Trust score configuration
 */
const CONFIG = {
  // Score adjustments
  DELIVERY_VERIFIED_BONUS: 0.02,
  DELIVERY_DISPUTED_PENALTY: 0.1,
  FALSE_REPORT_PENALTY: 0.2,
  TIME_DECAY_PENALTY: 0.01,
  // Bounds
  MIN_TRUST_SCORE: 0.1,
  MAX_TRUST_SCORE: 1.0,
  // Initial scores by role
  INITIAL_RESCUER_TRUST: 0.5,
  INITIAL_COORDINATOR_TRUST: 0.9,
  // Thresholds for flagging
  LOW_TRUST_THRESHOLD: 0.3,
  FLAG_THRESHOLD: 3, // Number of flagged reports before shadow-ban
};

/**
 * Get initial trust score based on role
 */
export function getInitialTrustScore(role: 'rescuer' | 'coordinator'): number {
  return role === 'coordinator'
    ? CONFIG.INITIAL_COORDINATOR_TRUST
    : CONFIG.INITIAL_RESCUER_TRUST;
}

/**
 * Update a rescuer's trust score based on an event
 * Returns the new trust score
 */
export function updateTrustScore(
  rescuer: Rescuer,
  event: TrustEvent
): number {
  let newScore = rescuer.trustScore;

  switch (event.type) {
    case 'delivery_verified':
      // Coordinator confirmed their delivery report was accurate
      newScore = Math.min(
        CONFIG.MAX_TRUST_SCORE,
        newScore + CONFIG.DELIVERY_VERIFIED_BONUS
      );
      break;

    case 'delivery_disputed':
      // Their report was found inaccurate
      newScore = Math.max(
        CONFIG.MIN_TRUST_SCORE,
        newScore - CONFIG.DELIVERY_DISPUTED_PENALTY
      );
      break;

    case 'false_report':
      // They reported a non-existent incident
      newScore = Math.max(
        CONFIG.MIN_TRUST_SCORE,
        newScore - CONFIG.FALSE_REPORT_PENALTY
      );
      break;

    case 'time_decay':
      // Inactive users slowly lose trust (but not below a baseline)
      newScore = Math.max(
        CONFIG.INITIAL_RESCUER_TRUST,
        newScore - CONFIG.TIME_DECAY_PENALTY
      );
      break;
  }

  return newScore;
}

/**
 * Calculate accuracy rating based on delivery history
 */
export function calculateAccuracyRating(
  totalDeliveries: number,
  flaggedReports: number
): number {
  if (totalDeliveries === 0) {
    return 1.0; // No data, assume accurate
  }

  const accurateDeliveries = totalDeliveries - flaggedReports;
  return Math.max(0, accurateDeliveries / totalDeliveries);
}

/**
 * Check if a rescuer should be flagged for suspicious behavior
 */
export function shouldFlagRescuer(rescuer: Rescuer): {
  shouldFlag: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];

  // Low trust score
  if (rescuer.trustScore < CONFIG.LOW_TRUST_THRESHOLD) {
    reasons.push('Low trust score');
  }

  // Too many flagged reports
  if (rescuer.flaggedReports >= CONFIG.FLAG_THRESHOLD) {
    reasons.push('Multiple flagged reports');
  }

  // Low accuracy rating
  if (rescuer.completedDeliveries >= 5 && rescuer.accuracyRating < 0.5) {
    reasons.push('Low accuracy rating');
  }

  return {
    shouldFlag: reasons.length > 0,
    reasons,
  };
}

/**
 * Determine if a user's reports should go to review queue (shadow-ban)
 */
export function shouldShadowBan(rescuer: Rescuer): boolean {
  return (
    rescuer.flaggedReports >= CONFIG.FLAG_THRESHOLD ||
    rescuer.trustScore < CONFIG.MIN_TRUST_SCORE + 0.1
  );
}

/**
 * Calculate report weight for saturation calculations
 * Higher trust = higher weight
 */
export function getReportWeight(rescuer: Rescuer): number {
  // Base weight from trust score
  const trustWeight = rescuer.trustScore;

  // Bonus for good accuracy history
  const accuracyBonus = rescuer.completedDeliveries >= 3
    ? rescuer.accuracyRating * 0.2
    : 0;

  // Penalty for flagged reports
  const flagPenalty = Math.min(0.3, rescuer.flaggedReports * 0.1);

  return Math.max(0.3, Math.min(1, trustWeight + accuracyBonus - flagPenalty));
}

/**
 * Priority inflation detection
 * Returns true if user consistently over-reports urgency
 */
export interface UrgencyHistory {
  reported: number;
  actual: number;
}

export function detectPriorityInflation(
  urgencyHistory: UrgencyHistory[]
): { isInflating: boolean; avgInflation: number } {
  if (urgencyHistory.length < 3) {
    return { isInflating: false, avgInflation: 0 };
  }

  const inflations = urgencyHistory.map((h) => h.reported - h.actual);
  const avgInflation =
    inflations.reduce((a, b) => a + b, 0) / inflations.length;

  // Flag if average inflation is >= 1 urgency level
  return {
    isInflating: avgInflation >= 1,
    avgInflation,
  };
}


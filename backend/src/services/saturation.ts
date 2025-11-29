import {
  Incident,
  SaturationResult,
  SupplyNeeds,
  emptySupplyNeeds,
  sumSupplies,
  SUPPLY_CATEGORIES,
} from '../types/index.js';

/**
 * Configuration for external aid estimation
 */
const CONFIG = {
  // Base assumption: we see 30% of all aid (Adoption Gap)
  BASE_VISIBILITY: 0.30,
  // Time decay parameters (hours)
  PEAK_EXTERNAL_AID_HOURS: 24,
  DECAY_WINDOW_HOURS: 72,
  // Multiplier caps
  MAX_VIRALITY_MULTIPLIER: 3,
  // Verification weight
  VERIFIED_WEIGHT: 1.0,
  SELF_REPORTED_WEIGHT: 0.85,
};

/**
 * Calculate known fulfillment from tracked deliveries
 * Weights deliveries by verification status
 */
export function calculateKnownFulfillment(incident: Incident): SupplyNeeds {
  const fulfilled = emptySupplyNeeds();

  for (const delivery of incident.deliveries) {
    // Weight by verification status
    const weight =
      delivery.verificationStatus === 'coordinator_verified'
        ? CONFIG.VERIFIED_WEIGHT
        : CONFIG.SELF_REPORTED_WEIGHT;

    for (const category of SUPPLY_CATEGORIES) {
      const value = delivery.supplies[category];
      if (value !== undefined && value > 0) {
        fulfilled[category] += value * weight;
      }
    }
  }

  return fulfilled;
}

/**
 * Estimate external aid using Time-Decay + Virality model
 * Addresses the "Adoption Gap" - we only see ~10% of rescuers
 */
export function estimateExternalAid(
  incident: Incident,
  knownFulfillment: number
): number {
  // If we have no known fulfillment, we can't estimate external aid
  if (knownFulfillment <= 0) {
    return 0;
  }

  const now = Date.now();
  const reportedAt = new Date(incident.reportedAt).getTime();
  const hoursSinceReport = (now - reportedAt) / (1000 * 60 * 60);

  // Virality increases external aid (popular incidents get more unofficial help)
  // Range: 1x to MAX_VIRALITY_MULTIPLIER
  const viralityMultiplier = 1 + (incident.viralityScore * (CONFIG.MAX_VIRALITY_MULTIPLIER - 1));

  // Accessible areas get more ad-hoc help
  // Range: 0.5x to 1x (remote areas get less external help)
  const accessibilityMultiplier = 0.5 + (incident.accessibilityScore * 0.5);

  // Time decay: external aid peaks at PEAK_EXTERNAL_AID_HOURS, decays over DECAY_WINDOW_HOURS
  // This models how media attention and ad-hoc response works
  const timeDelta = Math.abs(hoursSinceReport - CONFIG.PEAK_EXTERNAL_AID_HOURS);
  const timeDecay = Math.max(0, 1 - timeDelta / CONFIG.DECAY_WINDOW_HOURS);

  // Calculate the external aid multiplier
  // (1 / BASE_VISIBILITY - 1) gives us how much external aid exists for each unit of visible aid
  // e.g., if we see 30%, then 70% is invisible, so multiplier base is 70/30 = 2.33
  const externalMultiplier =
    (1 / CONFIG.BASE_VISIBILITY - 1) *
    viralityMultiplier *
    accessibilityMultiplier *
    timeDecay;

  return knownFulfillment * externalMultiplier;
}

/**
 * Calculate the complete saturation result for an incident
 * Returns score, confidence, per-category breakdown, and remaining gaps
 */
export function calculateSaturation(incident: Incident): SaturationResult {
  const known = calculateKnownFulfillment(incident);
  const totalNeed = sumSupplies(incident.needs);
  const totalKnown = sumSupplies(known);

  // Handle edge case: no needs specified
  if (totalNeed <= 0) {
    return {
      score: 1,
      confidence: 0,
      byCategory: {
        food: 1,
        water: 1,
        medical: 1,
        shelter: 1,
        rescue: 1,
      },
      gap: emptySupplyNeeds(),
    };
  }

  // Calculate external aid estimate
  const externalEstimate = estimateExternalAid(incident, totalKnown);
  const totalEstimated = totalKnown + externalEstimate;

  // Overall saturation score (capped at 1)
  const score = Math.min(1, totalEstimated / totalNeed);

  // Confidence is HIGH when most data comes from our system
  // LOW when we're relying heavily on external estimates
  // If totalEstimated is 0, confidence is 0 (we have no data)
  const confidence = totalEstimated > 0
    ? Math.min(1, totalKnown / totalEstimated)
    : 0;

  // Per-category breakdown
  const byCategory: Record<keyof SupplyNeeds, number> = {
    food: 0,
    water: 0,
    medical: 0,
    shelter: 0,
    rescue: 0,
  };

  const gap = emptySupplyNeeds();

  for (const category of SUPPLY_CATEGORIES) {
    const need = incident.needs[category];
    if (need <= 0) {
      byCategory[category] = 1;
      gap[category] = 0;
      continue;
    }

    // Distribute external aid proportionally across categories
    const categoryKnown = known[category];
    const categoryExternalRatio = totalKnown > 0 ? categoryKnown / totalKnown : 0;
    const categoryExternal = externalEstimate * categoryExternalRatio;
    const categoryTotal = categoryKnown + categoryExternal;

    byCategory[category] = Math.min(1, categoryTotal / need);
    gap[category] = Math.max(0, need - categoryTotal);
  }

  return {
    score,
    confidence,
    byCategory,
    gap,
  };
}

/**
 * Get a human-readable interpretation of saturation
 */
export function interpretSaturation(saturation: SaturationResult): {
  level: 'critical' | 'low' | 'moderate' | 'adequate' | 'satisfied';
  confidenceLevel: 'unknown' | 'low' | 'medium' | 'high';
  message: string;
} {
  // Determine saturation level
  let level: 'critical' | 'low' | 'moderate' | 'adequate' | 'satisfied';
  if (saturation.score < 0.2) {
    level = 'critical';
  } else if (saturation.score < 0.4) {
    level = 'low';
  } else if (saturation.score < 0.7) {
    level = 'moderate';
  } else if (saturation.score < 0.9) {
    level = 'adequate';
  } else {
    level = 'satisfied';
  }

  // Determine confidence level
  let confidenceLevel: 'unknown' | 'low' | 'medium' | 'high';
  if (saturation.confidence < 0.2) {
    confidenceLevel = 'unknown';
  } else if (saturation.confidence < 0.5) {
    confidenceLevel = 'low';
  } else if (saturation.confidence < 0.8) {
    confidenceLevel = 'medium';
  } else {
    confidenceLevel = 'high';
  }

  // Generate message
  const scorePercent = Math.round(saturation.score * 100);
  const confidencePercent = Math.round(saturation.confidence * 100);

  let message: string;
  if (confidenceLevel === 'unknown') {
    message = `Insufficient data. Showing ${scorePercent}% saturation estimate, but confidence is very low (${confidencePercent}%).`;
  } else if (confidenceLevel === 'low') {
    message = `${scorePercent}% of needs estimated to be met, but we're relying heavily on external aid estimates (${confidencePercent}% confidence).`;
  } else {
    message = `${scorePercent}% of needs met with ${confidencePercent}% confidence based on verified deliveries.`;
  }

  return { level, confidenceLevel, message };
}

/**
 * Check if incident should transition to "partially_satisfied" status
 */
export function shouldBePartiallySatisfied(saturation: SaturationResult): boolean {
  // At least 30% satisfied with reasonable confidence
  return saturation.score >= 0.3 && saturation.confidence >= 0.3;
}

/**
 * Check if incident can transition to "satisfied" status
 * Requires high saturation AND high confidence
 */
export function canBeSatisfied(saturation: SaturationResult): boolean {
  // At least 90% satisfied with high confidence
  return saturation.score >= 0.9 && saturation.confidence >= 0.6;
}


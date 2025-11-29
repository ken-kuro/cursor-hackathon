import {
  Incident,
  Rescuer,
  Coordinates,
  SupplyNeeds,
  SaturationResult,
  SUPPLY_CATEGORIES,
} from '../types/index.js';
import { calculateSaturation } from './saturation.js';

/**
 * Routing configuration
 */
const CONFIG = {
  // Max distance to consider (km)
  MAX_RELEVANT_DISTANCE_KM: 50,
  // Uncertainty bonus multiplier (prioritize uncertain areas slightly)
  UNCERTAINTY_BONUS: 0.3,
  // Minimum capacity match to recommend
  MIN_CAPACITY_MATCH: 0.1,
  // Number of recommendations to return
  MAX_RECOMMENDATIONS: 5,
};

/**
 * Calculate haversine distance between two coordinates in kilometers
 */
export function haversineDistance(
  coord1: Coordinates | null,
  coord2: Coordinates
): number {
  if (!coord1) {
    // If rescuer has no location, return max distance
    return CONFIG.MAX_RELEVANT_DISTANCE_KM;
  }

  const R = 6371; // Earth's radius in km
  const dLat = toRad(coord2.lat - coord1.lat);
  const dLon = toRad(coord2.lng - coord1.lng);
  const lat1 = toRad(coord1.lat);
  const lat2 = toRad(coord2.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(lat1) * Math.cos(lat2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Calculate how well a rescuer's capacity matches the incident's needs gap
 * Returns 0-1 where 1 is a perfect match
 */
export function calculateCapacityMatch(
  capacity: Partial<SupplyNeeds>,
  gap: SupplyNeeds
): number {
  let matchScore = 0;
  let totalGap = 0;

  for (const category of SUPPLY_CATEGORIES) {
    const need = gap[category];
    if (need > 0) {
      totalGap += need;
      const rescuerCapacity = capacity[category] ?? 0;
      if (rescuerCapacity > 0) {
        // Score based on how much of the gap they can fill
        matchScore += Math.min(rescuerCapacity, need);
      }
    }
  }

  // Return ratio of what they can provide vs what's needed
  return totalGap > 0 ? matchScore / totalGap : 0;
}

/**
 * Priority score calculation for routing
 * Higher score = more urgent/suitable assignment
 */
export interface PriorityScoreBreakdown {
  total: number;
  urgency: number;
  needGap: number;
  uncertaintyBonus: number;
  capacityMatch: number;
  distancePenalty: number;
}

export function calculatePriorityScore(
  incident: Incident,
  rescuer: Rescuer,
  saturation?: SaturationResult
): PriorityScoreBreakdown {
  // Calculate or use provided saturation
  const sat = saturation ?? calculateSaturation(incident);

  // Distance penalty (normalized to 0-1)
  const distance = haversineDistance(rescuer.currentLocation, incident.coordinates);
  const distancePenalty = Math.min(1, distance / CONFIG.MAX_RELEVANT_DISTANCE_KM);

  // Urgency boost (1-5 scale)
  const urgency = incident.urgencyWeight;

  // Need gap (prioritize where we can make impact)
  const needGap = 1 - sat.score;

  // Confidence bonus: LOW confidence = we're uncertain = slight priority boost
  // This helps prevent "False Green" by sending someone to verify
  const uncertaintyBonus = 1 + CONFIG.UNCERTAINTY_BONUS * (1 - sat.confidence);

  // Capacity match: can this rescuer help with what's needed?
  const capacityMatch = calculateCapacityMatch(rescuer.capacity, sat.gap);

  // Don't recommend if rescuer can't help at all
  if (capacityMatch < CONFIG.MIN_CAPACITY_MATCH && !rescuer.canRescue) {
    return {
      total: 0,
      urgency,
      needGap,
      uncertaintyBonus,
      capacityMatch,
      distancePenalty,
    };
  }

  // For rescue-capable responders, give minimum score if there are rescue needs
  const rescueBonus = rescuer.canRescue && sat.gap.rescue > 0 ? 0.5 : 0;
  const effectiveCapacityMatch = Math.max(capacityMatch, rescueBonus);

  // FINAL SCORE (higher = more urgent)
  const total =
    (urgency * needGap * uncertaintyBonus * effectiveCapacityMatch) /
    (1 + distancePenalty);

  return {
    total,
    urgency,
    needGap,
    uncertaintyBonus,
    capacityMatch: effectiveCapacityMatch,
    distancePenalty,
  };
}

/**
 * Incident recommendation for a rescuer
 */
export interface IncidentRecommendation {
  incident: Incident;
  saturation: SaturationResult;
  priorityScore: PriorityScoreBreakdown;
  distance: number;
}

/**
 * Get recommended incident assignments for a rescuer
 * Returns top N incidents sorted by priority
 */
export function getRecommendedAssignments(
  rescuer: Rescuer,
  incidents: Incident[],
  maxRecommendations: number = CONFIG.MAX_RECOMMENDATIONS
): IncidentRecommendation[] {
  // Filter out closed/satisfied incidents and incidents already assigned to this rescuer
  const eligibleIncidents = incidents.filter(
    (i) =>
      i.status !== 'closed' &&
      i.status !== 'satisfied' &&
      i.id !== rescuer.currentAssignment
  );

  // Calculate priority scores for all eligible incidents
  const scored: IncidentRecommendation[] = eligibleIncidents.map((incident) => {
    const saturation = calculateSaturation(incident);
    const priorityScore = calculatePriorityScore(incident, rescuer, saturation);
    const distance = haversineDistance(rescuer.currentLocation, incident.coordinates);

    return {
      incident,
      saturation,
      priorityScore,
      distance,
    };
  });

  // Sort by priority score (descending) and take top N
  return scored
    .filter((r) => r.priorityScore.total > 0)
    .sort((a, b) => b.priorityScore.total - a.priorityScore.total)
    .slice(0, maxRecommendations);
}

/**
 * Check if an incident is potentially over-served
 * (too many rescuers heading there)
 */
export function isOverServed(
  incident: Incident,
  allRescuers: Rescuer[]
): { isOverServed: boolean; assignedCount: number; estimatedDelivery: number } {
  const saturation = calculateSaturation(incident);
  const totalGap = Object.values(saturation.gap).reduce((a, b) => a + b, 0);

  // Count rescuers assigned or en route to this incident
  const assignedRescuers = allRescuers.filter(
    (r) =>
      r.currentAssignment === incident.id &&
      (r.status === 'en_route' || r.status === 'on_site')
  );

  // Estimate what they'll deliver
  let estimatedDelivery = 0;
  for (const rescuer of assignedRescuers) {
    for (const category of SUPPLY_CATEGORIES) {
      estimatedDelivery += rescuer.capacity[category] ?? 0;
    }
  }

  // Over-served if estimated delivery exceeds remaining gap by 50%
  const isOverServed = estimatedDelivery > totalGap * 1.5;

  return {
    isOverServed,
    assignedCount: assignedRescuers.length,
    estimatedDelivery,
  };
}

/**
 * Get incidents that need attention (stale, unverified, or critical)
 */
export function getIncidentsNeedingAttention(
  incidents: Incident[]
): {
  stale: Incident[];
  unverified: Incident[];
  critical: Incident[];
} {
  const now = Date.now();
  const STALE_THRESHOLD_HOURS = 24;

  const stale: Incident[] = [];
  const unverified: Incident[] = [];
  const critical: Incident[] = [];

  for (const incident of incidents) {
    if (incident.status === 'closed' || incident.status === 'satisfied') {
      continue;
    }

    // Check for stale incidents
    const lastActivity = new Date(incident.lastActivityAt).getTime();
    const hoursSinceActivity = (now - lastActivity) / (1000 * 60 * 60);
    if (hoursSinceActivity > STALE_THRESHOLD_HOURS) {
      stale.push(incident);
    }

    // Check for unverified
    if (incident.status === 'unverified') {
      unverified.push(incident);
    }

    // Check for critical (high urgency + low saturation)
    const saturation = calculateSaturation(incident);
    if (incident.urgencyWeight >= 4 && saturation.score < 0.3) {
      critical.push(incident);
    }
  }

  return { stale, unverified, critical };
}


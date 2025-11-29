import { SupplyNeeds } from './supplies.js';

/**
 * Geographic coordinates
 */
export interface Coordinates {
  lat: number;
  lng: number;
}

/**
 * Incident status - Multi-state to handle "Partial Satisfaction"
 */
export type IncidentStatus =
  | 'unverified'           // AI-parsed or low-trust source
  | 'verified_pending'     // Coordinator confirmed, awaiting aid
  | 'in_progress'          // Rescuers assigned/en-route
  | 'partially_satisfied'  // Some needs met, gaps remain
  | 'satisfied'            // All needs met, pending close
  | 'closed';              // Coordinator verified complete

/**
 * Source of incident report - affects initial trust
 */
export type IncidentSource =
  | 'ai_parsed'        // Extracted from social media/messages
  | 'user_report'      // Reported by a rescuer
  | 'coordinator'      // Created by coordinator
  | 'official_agency'; // From official disaster response agency

/**
 * Delivery verification status
 */
export type DeliveryVerificationStatus =
  | 'self_reported'        // Rescuer reported, not yet verified
  | 'coordinator_verified'; // Coordinator confirmed delivery

/**
 * A single delivery made to an incident
 */
export interface Delivery {
  id: string;
  rescuerId: string;
  rescuerName: string;
  timestamp: Date;
  supplies: Partial<SupplyNeeds>;
  verificationStatus: DeliveryVerificationStatus;
  notes?: string;
}

/**
 * Actions that can be taken on an incident for verification
 */
export type VerificationAction =
  | 'verify_incident'  // Coordinator verifies incident is real
  | 'update_needs'     // Update the needs assessment
  | 'dispute'          // Dispute the incident validity
  | 'close';           // Close the incident

/**
 * A verification event in the incident's audit log
 */
export interface VerificationEvent {
  id: string;
  userId: string;
  userName: string;
  userRole: 'rescuer' | 'coordinator';
  action: VerificationAction;
  previousValue?: unknown;
  newValue?: unknown;
  timestamp: Date;
  reason?: string;
}

/**
 * Urgency weight for prioritization (1-5 scale)
 */
export type UrgencyWeight = 1 | 2 | 3 | 4 | 5;

/**
 * Main Incident type
 */
export interface Incident {
  id: string;

  // --- LOCATION ---
  coordinates: Coordinates;
  locationName: string;
  accessibilityScore: number; // 0-1 (road access, terrain difficulty)

  // --- NEEDS (Hybrid: Categories + Urgency) ---
  needs: SupplyNeeds;
  urgencyWeight: UrgencyWeight;
  populationAffected: number;

  // --- DELIVERY TRACKING (for Partial Satisfaction) ---
  deliveries: Delivery[];

  // --- STATUS (Multi-state, not binary) ---
  status: IncidentStatus;

  // --- TRUST & VERIFICATION ---
  source: IncidentSource;
  sourceCredibility: number; // 0-1, affects initial trust
  verificationLog: VerificationEvent[];
  disputeCount: number;

  // --- TEMPORAL (for Time-Decay Model) ---
  reportedAt: Date;
  viralityScore: number; // 0-1, based on social media/news mentions
  lastActivityAt: Date;

  // --- ASSIGNMENT TRACKING ---
  assignedRescuerIds: string[];
}

/**
 * Saturation calculation result
 */
export interface SaturationResult {
  score: number;        // 0-1, overall saturation
  confidence: number;   // 0-1, how much we trust this score
  byCategory: Record<keyof SupplyNeeds, number>;
  gap: SupplyNeeds;     // Remaining unfulfilled needs
}

/**
 * Incident with computed saturation (for API responses)
 */
export interface IncidentWithSaturation extends Incident {
  saturation: SaturationResult;
}

/**
 * Create incident input (for API)
 */
export interface CreateIncidentInput {
  coordinates: Coordinates;
  locationName: string;
  accessibilityScore?: number;
  needs: SupplyNeeds;
  urgencyWeight: UrgencyWeight;
  populationAffected: number;
  source: IncidentSource;
  viralityScore?: number;
}

/**
 * Update incident input (for API)
 */
export interface UpdateIncidentInput {
  locationName?: string;
  accessibilityScore?: number;
  needs?: Partial<SupplyNeeds>;
  urgencyWeight?: UrgencyWeight;
  populationAffected?: number;
  status?: IncidentStatus;
  viralityScore?: number;
}

/**
 * Log delivery input (for API)
 */
export interface LogDeliveryInput {
  rescuerId: string;
  supplies: Partial<SupplyNeeds>;
  notes?: string;
}


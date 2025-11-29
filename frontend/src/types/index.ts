/**
 * Supply Categories (Hybrid Model)
 */
export interface SupplyNeeds {
  food: number;
  water: number;
  medical: number;
  shelter: number;
  rescue: number;
}

export const SUPPLY_CATEGORIES: (keyof SupplyNeeds)[] = [
  'food', 'water', 'medical', 'shelter', 'rescue'
];

export const SUPPLY_LABELS: Record<keyof SupplyNeeds, string> = {
  food: 'Food (meals)',
  water: 'Water (liters)',
  medical: 'Medical Kits',
  shelter: 'Shelter (people)',
  rescue: 'Rescue (people)',
};

export const SUPPLY_ICONS: Record<keyof SupplyNeeds, string> = {
  food: '🍚',
  water: '💧',
  medical: '🏥',
  shelter: '🏠',
  rescue: '🚁',
};

/**
 * Geographic coordinates
 */
export interface Coordinates {
  lat: number;
  lng: number;
}

/**
 * Incident types
 */
export type IncidentStatus =
  | 'unverified'
  | 'verified_pending'
  | 'in_progress'
  | 'partially_satisfied'
  | 'satisfied'
  | 'closed';

export type IncidentSource =
  | 'ai_parsed'
  | 'user_report'
  | 'coordinator'
  | 'official_agency';

export type DeliveryVerificationStatus =
  | 'self_reported'
  | 'coordinator_verified';

export interface Delivery {
  id: string;
  rescuerId: string;
  rescuerName: string;
  timestamp: string; // ISO string from API
  supplies: Partial<SupplyNeeds>;
  verificationStatus: DeliveryVerificationStatus;
  notes?: string;
}

export type VerificationAction =
  | 'verify_incident'
  | 'update_needs'
  | 'dispute'
  | 'close';

export interface VerificationEvent {
  id: string;
  userId: string;
  userName: string;
  userRole: 'rescuer' | 'coordinator';
  action: VerificationAction;
  previousValue?: unknown;
  newValue?: unknown;
  timestamp: string;
  reason?: string;
}

export type UrgencyWeight = 1 | 2 | 3 | 4 | 5;

export interface SaturationResult {
  score: number;
  confidence: number;
  byCategory: Record<keyof SupplyNeeds, number>;
  gap: SupplyNeeds;
}

export interface Incident {
  id: string;
  coordinates: Coordinates;
  locationName: string;
  accessibilityScore: number;
  needs: SupplyNeeds;
  urgencyWeight: UrgencyWeight;
  populationAffected: number;
  deliveries: Delivery[];
  status: IncidentStatus;
  source: IncidentSource;
  sourceCredibility: number;
  verificationLog: VerificationEvent[];
  disputeCount: number;
  reportedAt: string;
  viralityScore: number;
  lastActivityAt: string;
  assignedRescuerIds: string[];
  saturation: SaturationResult;
}

/**
 * Rescuer types
 */
export type VehicleType =
  | 'foot'
  | 'motorcycle'
  | 'car'
  | 'truck'
  | 'boat'
  | 'helicopter';

export type RescuerStatus =
  | 'available'
  | 'en_route'
  | 'on_site'
  | 'returning'
  | 'offline';

export type UserRole = 'rescuer' | 'coordinator';

export interface Assignment {
  incidentId: string;
  incidentName: string;
  assignedAt: string;
  completedAt?: string;
  deliveredSupplies?: Partial<SupplyNeeds>;
  outcome: 'completed' | 'partial' | 'cancelled' | 'pending';
}

export interface Rescuer {
  id: string;
  name: string;
  phone?: string;
  currentLocation: Coordinates | null;
  lastLocationUpdate: string | null;
  capacity: Partial<SupplyNeeds>;
  vehicleType: VehicleType;
  canRescue: boolean;
  currentAssignment: string | null;
  status: RescuerStatus;
  assignmentHistory: Assignment[];
  role: UserRole;
  trustScore: number;
  completedDeliveries: number;
  accuracyRating: number;
  flaggedReports: number;
  createdAt: string;
  lastActiveAt: string;
}

export interface IncidentRecommendation {
  incidentId: string;
  incidentName: string;
  priorityScore: number;
  distance: number;
  urgency: number;
  saturationGap: number;
}

/**
 * API Response wrapper
 */
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Status display helpers
 */
export const STATUS_COLORS: Record<IncidentStatus, string> = {
  unverified: 'bg-gray-500',
  verified_pending: 'bg-crisis-red',
  in_progress: 'bg-crisis-orange',
  partially_satisfied: 'bg-crisis-yellow',
  satisfied: 'bg-crisis-green',
  closed: 'bg-gray-600',
};

export const STATUS_LABELS: Record<IncidentStatus, string> = {
  unverified: 'Unverified',
  verified_pending: 'Pending',
  in_progress: 'In Progress',
  partially_satisfied: 'Partial',
  satisfied: 'Satisfied',
  closed: 'Closed',
};

export const URGENCY_COLORS: Record<UrgencyWeight, string> = {
  1: 'text-gray-400',
  2: 'text-blue-400',
  3: 'text-yellow-400',
  4: 'text-orange-400',
  5: 'text-red-400',
};

export const URGENCY_LABELS: Record<UrgencyWeight, string> = {
  1: 'Low',
  2: 'Moderate',
  3: 'Elevated',
  4: 'High',
  5: 'Critical',
};

/**
 * Helper to get saturation color
 */
export function getSaturationColor(score: number, confidence: number): string {
  if (confidence < 0.3) return 'bg-gray-500'; // Low confidence = unknown
  if (score < 0.3) return 'bg-crisis-red';
  if (score < 0.6) return 'bg-crisis-orange';
  if (score < 0.9) return 'bg-crisis-yellow';
  return 'bg-crisis-green';
}

/**
 * Helper to format percentage
 */
export function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}


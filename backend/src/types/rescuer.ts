import { Coordinates } from './incident.js';
import { SupplyNeeds } from './supplies.js';

/**
 * Vehicle types that rescuers can use
 */
export type VehicleType =
  | 'foot'
  | 'motorcycle'
  | 'car'
  | 'truck'
  | 'boat'
  | 'helicopter';

/**
 * Rescuer status
 */
export type RescuerStatus =
  | 'available'   // Ready for assignment
  | 'en_route'    // Heading to incident
  | 'on_site'     // At incident location
  | 'returning'   // Heading back
  | 'offline';    // Not active

/**
 * User role in the system
 */
export type UserRole = 'rescuer' | 'coordinator';

/**
 * Assignment history entry
 */
export interface Assignment {
  incidentId: string;
  incidentName: string;
  assignedAt: Date;
  completedAt?: Date;
  deliveredSupplies?: Partial<SupplyNeeds>;
  outcome: 'completed' | 'partial' | 'cancelled' | 'pending';
}

/**
 * Main Rescuer type
 */
export interface Rescuer {
  id: string;
  name: string;
  phone?: string;

  // --- LOCATION ---
  currentLocation: Coordinates | null;
  lastLocationUpdate: Date | null;

  // --- CAPACITY ---
  capacity: Partial<SupplyNeeds>; // What they can carry/provide
  vehicleType: VehicleType;
  canRescue: boolean; // Trained for extraction?

  // --- ASSIGNMENT ---
  currentAssignment: string | null; // Incident ID
  status: RescuerStatus;
  assignmentHistory: Assignment[];

  // --- TRUST (Built over time) ---
  role: UserRole;
  trustScore: number; // 0-1, affects report weight
  completedDeliveries: number;
  accuracyRating: number; // 0-1, how accurate are their reports?
  flaggedReports: number; // "Crying wolf" counter

  // --- METADATA ---
  createdAt: Date;
  lastActiveAt: Date;
}

/**
 * Trust event types for updating trust scores
 */
export type TrustEventType =
  | 'delivery_verified'   // Coordinator confirmed their delivery
  | 'delivery_disputed'   // Their report was found inaccurate
  | 'false_report'        // They reported a non-existent incident
  | 'time_decay';         // Inactive users slowly lose trust

/**
 * Trust event for updating rescuer trust scores
 */
export interface TrustEvent {
  type: TrustEventType;
  timestamp: Date;
  details?: string;
}

/**
 * Create rescuer input (for API)
 */
export interface CreateRescuerInput {
  name: string;
  phone?: string;
  capacity?: Partial<SupplyNeeds>;
  vehicleType?: VehicleType;
  canRescue?: boolean;
  role?: UserRole;
}

/**
 * Update rescuer input (for API)
 */
export interface UpdateRescuerInput {
  name?: string;
  phone?: string;
  currentLocation?: Coordinates | null;
  capacity?: Partial<SupplyNeeds>;
  vehicleType?: VehicleType;
  canRescue?: boolean;
  status?: RescuerStatus;
  currentAssignment?: string | null;
}

/**
 * Rescuer with priority-scored incidents (for API responses)
 */
export interface RescuerWithRecommendations extends Rescuer {
  recommendations: Array<{
    incidentId: string;
    incidentName: string;
    priorityScore: number;
    distance: number;
    urgency: number;
    saturationGap: number;
  }>;
}

/**
 * Source credibility mapping for different source types
 */
export const SOURCE_CREDIBILITY: Record<string, number> = {
  official_agency: 1.0,
  coordinator: 0.9,
  user_report: 0.6,
  ai_parsed: 0.4,
};


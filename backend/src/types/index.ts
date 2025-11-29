// Re-export all types
export * from './supplies.js';
export * from './incident.js';
export * from './rescuer.js';

/**
 * Socket event payloads
 */
export interface SocketEvents {
  // Server -> Client
  'incident:new': { incident: import('./incident.js').IncidentWithSaturation };
  'incident:update': { incidentId: string; changes: Partial<import('./incident.js').Incident>; saturation: import('./incident.js').SaturationResult };
  'incident:delete': { incidentId: string };
  'saturation:update': { incidentId: string; saturation: import('./incident.js').SaturationResult };
  'rescuer:update': { rescuer: import('./rescuer.js').Rescuer };
  'rescuer:location': { rescuerId: string; location: import('./incident.js').Coordinates };
  'assignment:update': { rescuerId: string; incidentId: string | null };

  // Client -> Server
  'rescuer:location:update': { location: import('./incident.js').Coordinates };
  'rescuer:status:update': { status: import('./rescuer.js').RescuerStatus };
  'assignment:accept': { incidentId: string };
  'assignment:cancel': { incidentId: string };
  'delivery:log': { incidentId: string; supplies: Partial<import('./supplies.js').SupplyNeeds>; notes?: string };
}

/**
 * API Response wrapper
 */
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}


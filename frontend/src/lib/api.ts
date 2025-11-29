import type {
  Incident,
  Rescuer,
  ApiResponse,
  SupplyNeeds,
  IncidentStatus,
} from '../types';

const API_BASE = '/api';

async function fetchApi<T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  const data: ApiResponse<T> = await response.json();

  if (!data.success) {
    throw new Error(data.error || 'API request failed');
  }

  return data.data as T;
}

// ========== INCIDENTS ==========

export async function getIncidents(): Promise<Incident[]> {
  return fetchApi<Incident[]>('/incidents');
}

export async function getIncident(id: string): Promise<Incident> {
  return fetchApi<Incident>(`/incidents/${id}`);
}

export async function createIncident(input: {
  coordinates: { lat: number; lng: number };
  locationName: string;
  accessibilityScore?: number;
  needs: SupplyNeeds;
  urgencyWeight: 1 | 2 | 3 | 4 | 5;
  populationAffected: number;
  source: 'ai_parsed' | 'user_report' | 'coordinator' | 'official_agency';
  viralityScore?: number;
}): Promise<Incident> {
  return fetchApi<Incident>('/incidents', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateIncident(
  id: string,
  input: Partial<{
    locationName: string;
    accessibilityScore: number;
    needs: Partial<SupplyNeeds>;
    urgencyWeight: 1 | 2 | 3 | 4 | 5;
    populationAffected: number;
    status: IncidentStatus;
    viralityScore: number;
  }>
): Promise<Incident> {
  return fetchApi<Incident>(`/incidents/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function updateIncidentStatus(
  id: string,
  status: IncidentStatus,
  userId: string,
  userName: string,
  userRole: 'rescuer' | 'coordinator',
  reason?: string
): Promise<Incident> {
  return fetchApi<Incident>(`/incidents/${id}/status`, {
    method: 'POST',
    body: JSON.stringify({ status, userId, userName, userRole, reason }),
  });
}

export async function logDelivery(
  incidentId: string,
  rescuerId: string,
  supplies: Partial<SupplyNeeds>,
  notes?: string
): Promise<Incident> {
  return fetchApi<Incident>(`/incidents/${incidentId}/delivery`, {
    method: 'POST',
    body: JSON.stringify({ rescuerId, supplies, notes }),
  });
}

export async function verifyDelivery(
  incidentId: string,
  deliveryId: string
): Promise<{ verified: boolean }> {
  return fetchApi<{ verified: boolean }>(
    `/incidents/${incidentId}/delivery/${deliveryId}/verify`,
    { method: 'POST' }
  );
}

// ========== RESCUERS ==========

export async function getRescuers(): Promise<Rescuer[]> {
  return fetchApi<Rescuer[]>('/rescuers');
}

export async function getRescuer(id: string): Promise<Rescuer> {
  return fetchApi<Rescuer>(`/rescuers/${id}`);
}

export async function createRescuer(input: {
  name: string;
  phone?: string;
  capacity?: Partial<SupplyNeeds>;
  vehicleType?: string;
  canRescue?: boolean;
  role?: 'rescuer' | 'coordinator';
}): Promise<Rescuer> {
  return fetchApi<Rescuer>('/rescuers', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateRescuer(
  id: string,
  input: Partial<{
    name: string;
    phone: string;
    currentLocation: { lat: number; lng: number } | null;
    capacity: Partial<SupplyNeeds>;
    vehicleType: string;
    canRescue: boolean;
    status: string;
    currentAssignment: string | null;
  }>
): Promise<Rescuer> {
  return fetchApi<Rescuer>(`/rescuers/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function assignRescuer(
  rescuerId: string,
  incidentId: string
): Promise<Rescuer> {
  return fetchApi<Rescuer>(`/rescuers/${rescuerId}/assign`, {
    method: 'POST',
    body: JSON.stringify({ incidentId }),
  });
}

export async function unassignRescuer(rescuerId: string): Promise<Rescuer> {
  return fetchApi<Rescuer>(`/rescuers/${rescuerId}/unassign`, {
    method: 'POST',
  });
}

export async function getRecommendations(
  rescuerId: string
): Promise<
  Array<{
    incidentId: string;
    incidentName: string;
    priorityScore: number;
    distance: number;
    urgency: number;
    saturationGap: number;
  }>
> {
  return fetchApi(`/rescuers/${rescuerId}/recommendations`);
}

// ========== STATS ==========

export async function getStats(): Promise<{
  totalIncidents: number;
  activeIncidents: number;
  unverifiedIncidents: number;
  criticalIncidents: number;
  staleIncidents: number;
  totalRescuers: number;
  activeRescuers: number;
  assignedRescuers: number;
}> {
  return fetchApi('/stats');
}

// ========== DEMO ==========

export async function resetDemo(): Promise<{
  incidents: number;
  rescuers: number;
}> {
  return fetchApi('/reset', { method: 'POST' });
}


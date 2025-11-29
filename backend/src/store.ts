import { v4 as uuidv4 } from 'uuid';
import {
  Incident,
  Rescuer,
  Delivery,
  VerificationEvent,
  IncidentStatus,
  CreateIncidentInput,
  UpdateIncidentInput,
  CreateRescuerInput,
  UpdateRescuerInput,
  LogDeliveryInput,
  IncidentWithSaturation,
  SOURCE_CREDIBILITY,
} from './types/index.js';
import { calculateSaturation } from './services/saturation.js';
import { getInitialTrustScore } from './services/trust.js';

/**
 * In-memory data store for MVP
 */
class Store {
  private incidents: Map<string, Incident> = new Map();
  private rescuers: Map<string, Rescuer> = new Map();

  constructor() {
    this.seedData();
  }

  // ========== INCIDENTS ==========

  getAllIncidents(): IncidentWithSaturation[] {
    return Array.from(this.incidents.values()).map((incident) => ({
      ...incident,
      saturation: calculateSaturation(incident),
    }));
  }

  getIncident(id: string): IncidentWithSaturation | null {
    const incident = this.incidents.get(id);
    if (!incident) return null;
    return {
      ...incident,
      saturation: calculateSaturation(incident),
    };
  }

  createIncident(input: CreateIncidentInput): IncidentWithSaturation {
    const now = new Date();
    const incident: Incident = {
      id: uuidv4(),
      coordinates: input.coordinates,
      locationName: input.locationName,
      accessibilityScore: input.accessibilityScore ?? 0.5,
      needs: input.needs,
      urgencyWeight: input.urgencyWeight,
      populationAffected: input.populationAffected,
      deliveries: [],
      status: input.source === 'coordinator' || input.source === 'official_agency'
        ? 'verified_pending'
        : 'unverified',
      source: input.source,
      sourceCredibility: SOURCE_CREDIBILITY[input.source] ?? 0.5,
      verificationLog: [],
      disputeCount: 0,
      reportedAt: now,
      viralityScore: input.viralityScore ?? 0,
      lastActivityAt: now,
      assignedRescuerIds: [],
    };

    this.incidents.set(incident.id, incident);
    return {
      ...incident,
      saturation: calculateSaturation(incident),
    };
  }

  updateIncident(id: string, input: UpdateIncidentInput): IncidentWithSaturation | null {
    const incident = this.incidents.get(id);
    if (!incident) return null;

    const updated: Incident = {
      ...incident,
      ...input,
      needs: input.needs
        ? { ...incident.needs, ...input.needs }
        : incident.needs,
      lastActivityAt: new Date(),
    };

    this.incidents.set(id, updated);
    return {
      ...updated,
      saturation: calculateSaturation(updated),
    };
  }

  updateIncidentStatus(
    id: string,
    status: IncidentStatus,
    userId: string,
    userName: string,
    userRole: 'rescuer' | 'coordinator',
    reason?: string
  ): IncidentWithSaturation | null {
    const incident = this.incidents.get(id);
    if (!incident) return null;

    const event: VerificationEvent = {
      id: uuidv4(),
      userId,
      userName,
      userRole,
      action: status === 'closed' ? 'close' : 'verify_incident',
      previousValue: incident.status,
      newValue: status,
      timestamp: new Date(),
      reason,
    };

    const updated: Incident = {
      ...incident,
      status,
      verificationLog: [...incident.verificationLog, event],
      lastActivityAt: new Date(),
    };

    this.incidents.set(id, updated);
    return {
      ...updated,
      saturation: calculateSaturation(updated),
    };
  }

  logDelivery(
    incidentId: string,
    input: LogDeliveryInput
  ): IncidentWithSaturation | null {
    const incident = this.incidents.get(incidentId);
    if (!incident) return null;

    const rescuer = this.rescuers.get(input.rescuerId);
    if (!rescuer) return null;

    const delivery: Delivery = {
      id: uuidv4(),
      rescuerId: input.rescuerId,
      rescuerName: rescuer.name,
      timestamp: new Date(),
      supplies: input.supplies,
      verificationStatus: 'self_reported',
      notes: input.notes,
    };

    // Update incident
    const updatedIncident: Incident = {
      ...incident,
      deliveries: [...incident.deliveries, delivery],
      status: incident.status === 'verified_pending' ? 'in_progress' : incident.status,
      lastActivityAt: new Date(),
    };
    this.incidents.set(incidentId, updatedIncident);

    // Update rescuer stats
    const updatedRescuer: Rescuer = {
      ...rescuer,
      completedDeliveries: rescuer.completedDeliveries + 1,
      lastActiveAt: new Date(),
    };
    this.rescuers.set(input.rescuerId, updatedRescuer);

    return {
      ...updatedIncident,
      saturation: calculateSaturation(updatedIncident),
    };
  }

  verifyDelivery(incidentId: string, deliveryId: string): boolean {
    const incident = this.incidents.get(incidentId);
    if (!incident) return false;

    const deliveryIndex = incident.deliveries.findIndex((d) => d.id === deliveryId);
    if (deliveryIndex === -1) return false;

    incident.deliveries[deliveryIndex].verificationStatus = 'coordinator_verified';
    incident.lastActivityAt = new Date();
    this.incidents.set(incidentId, incident);

    return true;
  }

  deleteIncident(id: string): boolean {
    return this.incidents.delete(id);
  }

  // ========== RESCUERS ==========

  getAllRescuers(): Rescuer[] {
    return Array.from(this.rescuers.values());
  }

  getRescuer(id: string): Rescuer | null {
    return this.rescuers.get(id) ?? null;
  }

  createRescuer(input: CreateRescuerInput): Rescuer {
    const now = new Date();
    const role = input.role ?? 'rescuer';
    const rescuer: Rescuer = {
      id: uuidv4(),
      name: input.name,
      phone: input.phone,
      currentLocation: null,
      lastLocationUpdate: null,
      capacity: input.capacity ?? {},
      vehicleType: input.vehicleType ?? 'car',
      canRescue: input.canRescue ?? false,
      currentAssignment: null,
      status: 'offline',
      assignmentHistory: [],
      role,
      trustScore: getInitialTrustScore(role),
      completedDeliveries: 0,
      accuracyRating: 1.0,
      flaggedReports: 0,
      createdAt: now,
      lastActiveAt: now,
    };

    this.rescuers.set(rescuer.id, rescuer);
    return rescuer;
  }

  updateRescuer(id: string, input: UpdateRescuerInput): Rescuer | null {
    const rescuer = this.rescuers.get(id);
    if (!rescuer) return null;

    const updated: Rescuer = {
      ...rescuer,
      ...input,
      lastActiveAt: new Date(),
      lastLocationUpdate: input.currentLocation !== undefined
        ? new Date()
        : rescuer.lastLocationUpdate,
    };

    this.rescuers.set(id, updated);
    return updated;
  }

  assignRescuer(rescuerId: string, incidentId: string): boolean {
    const rescuer = this.rescuers.get(rescuerId);
    const incident = this.incidents.get(incidentId);
    if (!rescuer || !incident) return false;

    // Update rescuer
    rescuer.currentAssignment = incidentId;
    rescuer.status = 'en_route';
    rescuer.lastActiveAt = new Date();
    this.rescuers.set(rescuerId, rescuer);

    // Update incident
    if (!incident.assignedRescuerIds.includes(rescuerId)) {
      incident.assignedRescuerIds.push(rescuerId);
      incident.lastActivityAt = new Date();
      this.incidents.set(incidentId, incident);
    }

    return true;
  }

  unassignRescuer(rescuerId: string): boolean {
    const rescuer = this.rescuers.get(rescuerId);
    if (!rescuer) return false;

    const incidentId = rescuer.currentAssignment;
    if (incidentId) {
      const incident = this.incidents.get(incidentId);
      if (incident) {
        incident.assignedRescuerIds = incident.assignedRescuerIds.filter(
          (id) => id !== rescuerId
        );
        this.incidents.set(incidentId, incident);
      }
    }

    rescuer.currentAssignment = null;
    rescuer.status = 'available';
    rescuer.lastActiveAt = new Date();
    this.rescuers.set(rescuerId, rescuer);

    return true;
  }

  deleteRescuer(id: string): boolean {
    return this.rescuers.delete(id);
  }

  // ========== SEED DATA ==========

  private seedData(): void {
    // Create sample incidents (simulating a flood disaster in Ho Chi Minh City)
    const sampleIncidents: CreateIncidentInput[] = [
      {
        coordinates: { lat: 10.7769, lng: 106.7009 },
        locationName: 'Bình Thạnh - Riverside Area',
        accessibilityScore: 0.3,
        needs: { food: 500, water: 2000, medical: 50, shelter: 100, rescue: 15 },
        urgencyWeight: 5,
        populationAffected: 250,
        source: 'official_agency',
        viralityScore: 0.8,
      },
      {
        coordinates: { lat: 10.7725, lng: 106.6980 },
        locationName: 'Chợ Bến Thành Area',
        accessibilityScore: 0.7,
        needs: { food: 300, water: 1000, medical: 30, shelter: 50, rescue: 0 },
        urgencyWeight: 3,
        populationAffected: 150,
        source: 'coordinator',
        viralityScore: 0.5,
      },
      {
        coordinates: { lat: 10.8031, lng: 106.7144 },
        locationName: 'Thảo Điền School',
        accessibilityScore: 0.8,
        needs: { food: 200, water: 500, medical: 20, shelter: 80, rescue: 0 },
        urgencyWeight: 4,
        populationAffected: 120,
        source: 'user_report',
        viralityScore: 0.3,
      },
      {
        coordinates: { lat: 10.7503, lng: 106.6637 },
        locationName: 'Quận 8 - Canal District',
        accessibilityScore: 0.2,
        needs: { food: 100, water: 400, medical: 40, shelter: 30, rescue: 25 },
        urgencyWeight: 5,
        populationAffected: 60,
        source: 'ai_parsed',
        viralityScore: 0.1,
      },
      {
        coordinates: { lat: 10.8556, lng: 106.6271 },
        locationName: 'Tân Bình Industrial Zone',
        accessibilityScore: 0.6,
        needs: { food: 150, water: 600, medical: 15, shelter: 20, rescue: 5 },
        urgencyWeight: 2,
        populationAffected: 45,
        source: 'coordinator',
        viralityScore: 0.2,
      },
      {
        coordinates: { lat: 10.7628, lng: 106.6824 },
        locationName: 'Chùa Vĩnh Nghiêm Shelter',
        accessibilityScore: 0.9,
        needs: { food: 400, water: 1500, medical: 25, shelter: 200, rescue: 0 },
        urgencyWeight: 3,
        populationAffected: 300,
        source: 'official_agency',
        viralityScore: 0.6,
      },
    ];

    for (const input of sampleIncidents) {
      this.createIncident(input);
    }

    // Create sample rescuers
    const sampleRescuers: CreateRescuerInput[] = [
      {
        name: 'Alpha Team Leader',
        phone: '+66-81-234-5678',
        capacity: { food: 100, water: 200, medical: 10 },
        vehicleType: 'truck',
        canRescue: true,
        role: 'coordinator',
      },
      {
        name: 'Volunteer Unit 1',
        capacity: { food: 50, water: 100 },
        vehicleType: 'car',
        canRescue: false,
        role: 'rescuer',
      },
      {
        name: 'Medical Response Team',
        capacity: { medical: 50, water: 50 },
        vehicleType: 'car',
        canRescue: true,
        role: 'rescuer',
      },
      {
        name: 'Boat Rescue Unit',
        capacity: { rescue: 10, water: 100 },
        vehicleType: 'boat',
        canRescue: true,
        role: 'rescuer',
      },
      {
        name: 'Community Volunteer',
        capacity: { food: 30, water: 50 },
        vehicleType: 'motorcycle',
        canRescue: false,
        role: 'rescuer',
      },
    ];

    for (const input of sampleRescuers) {
      const rescuer = this.createRescuer(input);
      // Set some initial locations around Ho Chi Minh City
      this.updateRescuer(rescuer.id, {
        currentLocation: {
          lat: 10.78 + (Math.random() - 0.5) * 0.05,
          lng: 106.69 + (Math.random() - 0.5) * 0.05,
        },
        status: 'available',
      });
    }

    // Add some sample deliveries to show partial satisfaction
    const incidents = this.getAllIncidents();
    if (incidents.length > 0) {
      const firstIncident = incidents[0];
      const rescuers = this.getAllRescuers();
      if (rescuers.length > 0) {
        this.logDelivery(firstIncident.id, {
          rescuerId: rescuers[0].id,
          supplies: { food: 50, water: 200 },
          notes: 'Initial supply drop - more needed',
        });
      }
    }
  }
}

// Export singleton instance
export const store = new Store();

// Reset function that can be called to reinitialize the store
export function resetStore(): void {
  // Clear all data
  const incidents = store.getAllIncidents();
  const rescuers = store.getAllRescuers();
  
  for (const incident of incidents) {
    store.deleteIncident(incident.id);
  }
  for (const rescuer of rescuers) {
    store.deleteRescuer(rescuer.id);
  }
  
  // Reinitialize with seed data by creating a new store instance won't work with singleton
  // So we need to manually re-seed
  const sampleIncidents = [
    {
      coordinates: { lat: 10.7769, lng: 106.7009 },
      locationName: 'Bình Thạnh - Riverside Area',
      accessibilityScore: 0.3,
      needs: { food: 500, water: 2000, medical: 50, shelter: 100, rescue: 15 },
      urgencyWeight: 5 as const,
      populationAffected: 250,
      source: 'official_agency' as const,
      viralityScore: 0.8,
    },
    {
      coordinates: { lat: 10.7725, lng: 106.6980 },
      locationName: 'Chợ Bến Thành Area',
      accessibilityScore: 0.7,
      needs: { food: 300, water: 1000, medical: 30, shelter: 50, rescue: 0 },
      urgencyWeight: 3 as const,
      populationAffected: 150,
      source: 'coordinator' as const,
      viralityScore: 0.5,
    },
    {
      coordinates: { lat: 10.8031, lng: 106.7144 },
      locationName: 'Thảo Điền School',
      accessibilityScore: 0.8,
      needs: { food: 200, water: 500, medical: 20, shelter: 80, rescue: 0 },
      urgencyWeight: 4 as const,
      populationAffected: 120,
      source: 'user_report' as const,
      viralityScore: 0.3,
    },
    {
      coordinates: { lat: 10.7503, lng: 106.6637 },
      locationName: 'Quận 8 - Canal District',
      accessibilityScore: 0.2,
      needs: { food: 100, water: 400, medical: 40, shelter: 30, rescue: 25 },
      urgencyWeight: 5 as const,
      populationAffected: 60,
      source: 'ai_parsed' as const,
      viralityScore: 0.1,
    },
    {
      coordinates: { lat: 10.8556, lng: 106.6271 },
      locationName: 'Tân Bình Industrial Zone',
      accessibilityScore: 0.6,
      needs: { food: 150, water: 600, medical: 15, shelter: 20, rescue: 5 },
      urgencyWeight: 2 as const,
      populationAffected: 45,
      source: 'coordinator' as const,
      viralityScore: 0.2,
    },
    {
      coordinates: { lat: 10.7628, lng: 106.6824 },
      locationName: 'Chùa Vĩnh Nghiêm Shelter',
      accessibilityScore: 0.9,
      needs: { food: 400, water: 1500, medical: 25, shelter: 200, rescue: 0 },
      urgencyWeight: 3 as const,
      populationAffected: 300,
      source: 'official_agency' as const,
      viralityScore: 0.6,
    },
  ];

  for (const input of sampleIncidents) {
    store.createIncident(input);
  }

  const sampleRescuers = [
    {
      name: 'Alpha Team Leader',
      phone: '+66-81-234-5678',
      capacity: { food: 100, water: 200, medical: 10 },
      vehicleType: 'truck' as const,
      canRescue: true,
      role: 'coordinator' as const,
    },
    {
      name: 'Volunteer Unit 1',
      capacity: { food: 50, water: 100 },
      vehicleType: 'car' as const,
      canRescue: false,
      role: 'rescuer' as const,
    },
    {
      name: 'Medical Response Team',
      capacity: { medical: 50, water: 50 },
      vehicleType: 'car' as const,
      canRescue: true,
      role: 'rescuer' as const,
    },
    {
      name: 'Boat Rescue Unit',
      capacity: { rescue: 10, water: 100 },
      vehicleType: 'boat' as const,
      canRescue: true,
      role: 'rescuer' as const,
    },
    {
      name: 'Community Volunteer',
      capacity: { food: 30, water: 50 },
      vehicleType: 'motorcycle' as const,
      canRescue: false,
      role: 'rescuer' as const,
    },
  ];

  for (const input of sampleRescuers) {
    const rescuer = store.createRescuer(input);
    store.updateRescuer(rescuer.id, {
      currentLocation: {
        lat: 10.78 + (Math.random() - 0.5) * 0.05,
        lng: 106.69 + (Math.random() - 0.5) * 0.05,
      },
      status: 'available',
    });
  }
}


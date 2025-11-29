import { Server, Socket } from 'socket.io';
import { store } from '../store.js';
import { Coordinates, RescuerStatus, SupplyNeeds } from '../types/index.js';
import { calculateSaturation } from '../services/saturation.js';
import { getRecommendedAssignments } from '../services/routing.js';

/**
 * Socket connection state
 */
interface SocketState {
  rescuerId: string | null;
  role: 'rescuer' | 'coordinator' | null;
}

const socketStates = new Map<string, SocketState>();

/**
 * Set up socket event handlers
 */
export function setupSocketHandlers(io: Server): void {
  io.on('connection', (socket: Socket) => {
    console.log(`Client connected: ${socket.id}`);

    // Initialize socket state
    socketStates.set(socket.id, { rescuerId: null, role: null });

    // ========== AUTHENTICATION ==========

    socket.on('auth:login', (data: { rescuerId: string }) => {
      const rescuer = store.getRescuer(data.rescuerId);
      if (!rescuer) {
        socket.emit('auth:error', { message: 'Rescuer not found' });
        return;
      }

      const state = socketStates.get(socket.id);
      if (state) {
        state.rescuerId = data.rescuerId;
        state.role = rescuer.role;
      }

      // Update rescuer status to available
      store.updateRescuer(data.rescuerId, { status: 'available' });

      // Send initial data
      socket.emit('auth:success', {
        rescuer,
        incidents: store.getAllIncidents(),
        rescuers: store.getAllRescuers(),
      });

      // Broadcast rescuer status update
      io.emit('rescuer:update', { rescuer: store.getRescuer(data.rescuerId) });

      console.log(`Rescuer logged in: ${rescuer.name} (${data.rescuerId})`);
    });

    // ========== RESCUER LOCATION ==========

    socket.on('rescuer:location:update', (data: { location: Coordinates }) => {
      const state = socketStates.get(socket.id);
      if (!state?.rescuerId) return;

      const rescuer = store.updateRescuer(state.rescuerId, {
        currentLocation: data.location,
      });

      if (rescuer) {
        // Broadcast location update to all clients
        io.emit('rescuer:location', {
          rescuerId: state.rescuerId,
          location: data.location,
        });
      }
    });

    // ========== RESCUER STATUS ==========

    socket.on('rescuer:status:update', (data: { status: RescuerStatus }) => {
      const state = socketStates.get(socket.id);
      if (!state?.rescuerId) return;

      const rescuer = store.updateRescuer(state.rescuerId, {
        status: data.status,
      });

      if (rescuer) {
        io.emit('rescuer:update', { rescuer });
      }
    });

    // ========== ASSIGNMENTS ==========

    socket.on('assignment:accept', (data: { incidentId: string }) => {
      const state = socketStates.get(socket.id);
      if (!state?.rescuerId) return;

      const success = store.assignRescuer(state.rescuerId, data.incidentId);
      if (success) {
        const rescuer = store.getRescuer(state.rescuerId);
        const incident = store.getIncident(data.incidentId);

        io.emit('rescuer:update', { rescuer });
        io.emit('assignment:update', {
          rescuerId: state.rescuerId,
          incidentId: data.incidentId,
        });

        if (incident) {
          io.emit('incident:update', {
            incidentId: data.incidentId,
            changes: { assignedRescuerIds: incident.assignedRescuerIds },
            saturation: incident.saturation,
          });
        }

        console.log(`Assignment: ${rescuer?.name} -> ${incident?.locationName}`);
      }
    });

    socket.on('assignment:cancel', () => {
      const state = socketStates.get(socket.id);
      if (!state?.rescuerId) return;

      const rescuer = store.getRescuer(state.rescuerId);
      const previousIncidentId = rescuer?.currentAssignment;

      const success = store.unassignRescuer(state.rescuerId);
      if (success) {
        io.emit('rescuer:update', { rescuer: store.getRescuer(state.rescuerId) });
        io.emit('assignment:update', {
          rescuerId: state.rescuerId,
          incidentId: null,
        });

        if (previousIncidentId) {
          const incident = store.getIncident(previousIncidentId);
          if (incident) {
            io.emit('incident:update', {
              incidentId: previousIncidentId,
              changes: { assignedRescuerIds: incident.assignedRescuerIds },
              saturation: incident.saturation,
            });
          }
        }
      }
    });

    // ========== DELIVERIES ==========

    socket.on(
      'delivery:log',
      (data: { incidentId: string; supplies: Partial<SupplyNeeds>; notes?: string }) => {
        const state = socketStates.get(socket.id);
        if (!state?.rescuerId) return;

        const incident = store.logDelivery(data.incidentId, {
          rescuerId: state.rescuerId,
          supplies: data.supplies,
          notes: data.notes,
        });

        if (incident) {
          // Broadcast incident update with new saturation
          io.emit('incident:update', {
            incidentId: data.incidentId,
            changes: {
              deliveries: incident.deliveries,
              status: incident.status,
            },
            saturation: incident.saturation,
          });

          io.emit('saturation:update', {
            incidentId: data.incidentId,
            saturation: incident.saturation,
          });

          // Update rescuer stats
          io.emit('rescuer:update', {
            rescuer: store.getRescuer(state.rescuerId),
          });

          console.log(
            `Delivery logged: ${state.rescuerId} -> ${incident.locationName}`
          );
        }
      }
    );

    // ========== RECOMMENDATIONS ==========

    socket.on('recommendations:request', () => {
      const state = socketStates.get(socket.id);
      if (!state?.rescuerId) return;

      const rescuer = store.getRescuer(state.rescuerId);
      if (!rescuer) return;

      const incidents = store.getAllIncidents();
      const recommendations = getRecommendedAssignments(rescuer, incidents);

      socket.emit('recommendations:response', {
        recommendations: recommendations.map((r) => ({
          incidentId: r.incident.id,
          incidentName: r.incident.locationName,
          priorityScore: r.priorityScore.total,
          distance: r.distance,
          urgency: r.incident.urgencyWeight,
          saturationGap: 1 - r.saturation.score,
          coordinates: r.incident.coordinates,
        })),
      });
    });

    // ========== DISCONNECT ==========

    socket.on('disconnect', () => {
      const state = socketStates.get(socket.id);
      if (state?.rescuerId) {
        // Update rescuer to offline
        store.updateRescuer(state.rescuerId, { status: 'offline' });
        io.emit('rescuer:update', {
          rescuer: store.getRescuer(state.rescuerId),
        });
        console.log(`Rescuer disconnected: ${state.rescuerId}`);
      }
      socketStates.delete(socket.id);
      console.log(`Client disconnected: ${socket.id}`);
    });
  });
}

/**
 * Broadcast incident update to all clients
 */
export function broadcastIncidentUpdate(io: Server, incidentId: string): void {
  const incident = store.getIncident(incidentId);
  if (incident) {
    io.emit('incident:update', {
      incidentId,
      changes: incident,
      saturation: incident.saturation,
    });
  }
}

/**
 * Broadcast new incident to all clients
 */
export function broadcastNewIncident(io: Server, incidentId: string): void {
  const incident = store.getIncident(incidentId);
  if (incident) {
    io.emit('incident:new', { incident });
  }
}

/**
 * Broadcast incident deletion to all clients
 */
export function broadcastIncidentDelete(io: Server, incidentId: string): void {
  io.emit('incident:delete', { incidentId });
}


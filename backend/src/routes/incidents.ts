import { Router, Request, Response } from 'express';
import { Server } from 'socket.io';
import { store } from '../store.js';
import {
  CreateIncidentInput,
  UpdateIncidentInput,
  LogDeliveryInput,
  IncidentStatus,
  ApiResponse,
  IncidentWithSaturation,
} from '../types/index.js';
import {
  broadcastIncidentUpdate,
  broadcastNewIncident,
  broadcastIncidentDelete,
} from '../socket/handlers.js';

export function createIncidentRoutes(io: Server): Router {
  const router = Router();

  // GET /api/incidents - Get all incidents
  router.get('/', (_req: Request, res: Response) => {
    const incidents = store.getAllIncidents();
    const response: ApiResponse<IncidentWithSaturation[]> = {
      success: true,
      data: incidents,
    };
    res.json(response);
  });

  // GET /api/incidents/:id - Get single incident
  router.get('/:id', (req: Request, res: Response) => {
    const incident = store.getIncident(req.params.id);
    if (!incident) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Incident not found',
      };
      res.status(404).json(response);
      return;
    }
    const response: ApiResponse<IncidentWithSaturation> = {
      success: true,
      data: incident,
    };
    res.json(response);
  });

  // POST /api/incidents - Create incident
  router.post('/', (req: Request, res: Response) => {
    try {
      const input: CreateIncidentInput = req.body;

      // Validate required fields
      if (!input.coordinates || !input.locationName || !input.needs) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Missing required fields: coordinates, locationName, needs',
        };
        res.status(400).json(response);
        return;
      }

      const incident = store.createIncident(input);
      broadcastNewIncident(io, incident.id);

      const response: ApiResponse<IncidentWithSaturation> = {
        success: true,
        data: incident,
      };
      res.status(201).json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
      res.status(500).json(response);
    }
  });

  // PATCH /api/incidents/:id - Update incident
  router.patch('/:id', (req: Request, res: Response) => {
    try {
      const input: UpdateIncidentInput = req.body;
      const incident = store.updateIncident(req.params.id, input);

      if (!incident) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Incident not found',
        };
        res.status(404).json(response);
        return;
      }

      broadcastIncidentUpdate(io, incident.id);

      const response: ApiResponse<IncidentWithSaturation> = {
        success: true,
        data: incident,
      };
      res.json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
      res.status(500).json(response);
    }
  });

  // POST /api/incidents/:id/status - Update incident status
  router.post('/:id/status', (req: Request, res: Response) => {
    try {
      const { status, userId, userName, userRole, reason } = req.body as {
        status: IncidentStatus;
        userId: string;
        userName: string;
        userRole: 'rescuer' | 'coordinator';
        reason?: string;
      };

      if (!status || !userId || !userName || !userRole) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Missing required fields: status, userId, userName, userRole',
        };
        res.status(400).json(response);
        return;
      }

      const incident = store.updateIncidentStatus(
        req.params.id,
        status,
        userId,
        userName,
        userRole,
        reason
      );

      if (!incident) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Incident not found',
        };
        res.status(404).json(response);
        return;
      }

      broadcastIncidentUpdate(io, incident.id);

      const response: ApiResponse<IncidentWithSaturation> = {
        success: true,
        data: incident,
      };
      res.json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
      res.status(500).json(response);
    }
  });

  // POST /api/incidents/:id/delivery - Log a delivery
  router.post('/:id/delivery', (req: Request, res: Response) => {
    try {
      const input: LogDeliveryInput = req.body;

      if (!input.rescuerId || !input.supplies) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Missing required fields: rescuerId, supplies',
        };
        res.status(400).json(response);
        return;
      }

      const incident = store.logDelivery(req.params.id, input);

      if (!incident) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Incident or rescuer not found',
        };
        res.status(404).json(response);
        return;
      }

      broadcastIncidentUpdate(io, incident.id);

      // Also broadcast saturation update
      io.emit('saturation:update', {
        incidentId: incident.id,
        saturation: incident.saturation,
      });

      const response: ApiResponse<IncidentWithSaturation> = {
        success: true,
        data: incident,
      };
      res.json(response);
    } catch (error) {
      const response: ApiResponse<null> = {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
      res.status(500).json(response);
    }
  });

  // POST /api/incidents/:id/delivery/:deliveryId/verify - Verify a delivery
  router.post('/:id/delivery/:deliveryId/verify', (req: Request, res: Response) => {
    const success = store.verifyDelivery(req.params.id, req.params.deliveryId);

    if (!success) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Incident or delivery not found',
      };
      res.status(404).json(response);
      return;
    }

    broadcastIncidentUpdate(io, req.params.id);

    const response: ApiResponse<{ verified: boolean }> = {
      success: true,
      data: { verified: true },
    };
    res.json(response);
  });

  // DELETE /api/incidents/:id - Delete incident
  router.delete('/:id', (req: Request, res: Response) => {
    const success = store.deleteIncident(req.params.id);

    if (!success) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Incident not found',
      };
      res.status(404).json(response);
      return;
    }

    broadcastIncidentDelete(io, req.params.id);

    const response: ApiResponse<{ deleted: boolean }> = {
      success: true,
      data: { deleted: true },
    };
    res.json(response);
  });

  return router;
}


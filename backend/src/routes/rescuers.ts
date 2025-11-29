import { Router, Request, Response } from 'express';
import { Server } from 'socket.io';
import { store } from '../store.js';
import {
  CreateRescuerInput,
  UpdateRescuerInput,
  ApiResponse,
  Rescuer,
} from '../types/index.js';
import { getRecommendedAssignments } from '../services/routing.js';

export function createRescuerRoutes(io: Server): Router {
  const router = Router();

  // GET /api/rescuers - Get all rescuers
  router.get('/', (_req: Request, res: Response) => {
    const rescuers = store.getAllRescuers();
    const response: ApiResponse<Rescuer[]> = {
      success: true,
      data: rescuers,
    };
    res.json(response);
  });

  // GET /api/rescuers/:id - Get single rescuer
  router.get('/:id', (req: Request, res: Response) => {
    const rescuer = store.getRescuer(req.params.id);
    if (!rescuer) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Rescuer not found',
      };
      res.status(404).json(response);
      return;
    }
    const response: ApiResponse<Rescuer> = {
      success: true,
      data: rescuer,
    };
    res.json(response);
  });

  // GET /api/rescuers/:id/recommendations - Get recommended assignments
  router.get('/:id/recommendations', (req: Request, res: Response) => {
    const rescuer = store.getRescuer(req.params.id);
    if (!rescuer) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Rescuer not found',
      };
      res.status(404).json(response);
      return;
    }

    const incidents = store.getAllIncidents();
    const recommendations = getRecommendedAssignments(rescuer, incidents);

    const response: ApiResponse<
      Array<{
        incidentId: string;
        incidentName: string;
        priorityScore: number;
        distance: number;
        urgency: number;
        saturationGap: number;
      }>
    > = {
      success: true,
      data: recommendations.map((r) => ({
        incidentId: r.incident.id,
        incidentName: r.incident.locationName,
        priorityScore: r.priorityScore.total,
        distance: r.distance,
        urgency: r.incident.urgencyWeight,
        saturationGap: 1 - r.saturation.score,
      })),
    };
    res.json(response);
  });

  // POST /api/rescuers - Create rescuer
  router.post('/', (req: Request, res: Response) => {
    try {
      const input: CreateRescuerInput = req.body;

      if (!input.name) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Missing required field: name',
        };
        res.status(400).json(response);
        return;
      }

      const rescuer = store.createRescuer(input);

      io.emit('rescuer:update', { rescuer });

      const response: ApiResponse<Rescuer> = {
        success: true,
        data: rescuer,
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

  // PATCH /api/rescuers/:id - Update rescuer
  router.patch('/:id', (req: Request, res: Response) => {
    try {
      const input: UpdateRescuerInput = req.body;
      const rescuer = store.updateRescuer(req.params.id, input);

      if (!rescuer) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Rescuer not found',
        };
        res.status(404).json(response);
        return;
      }

      io.emit('rescuer:update', { rescuer });

      const response: ApiResponse<Rescuer> = {
        success: true,
        data: rescuer,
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

  // POST /api/rescuers/:id/assign - Assign rescuer to incident
  router.post('/:id/assign', (req: Request, res: Response) => {
    const { incidentId } = req.body as { incidentId: string };

    if (!incidentId) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Missing required field: incidentId',
      };
      res.status(400).json(response);
      return;
    }

    const success = store.assignRescuer(req.params.id, incidentId);

    if (!success) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Rescuer or incident not found',
      };
      res.status(404).json(response);
      return;
    }

    const rescuer = store.getRescuer(req.params.id);
    const incident = store.getIncident(incidentId);

    io.emit('rescuer:update', { rescuer });
    io.emit('assignment:update', {
      rescuerId: req.params.id,
      incidentId,
    });

    if (incident) {
      io.emit('incident:update', {
        incidentId,
        changes: { assignedRescuerIds: incident.assignedRescuerIds },
        saturation: incident.saturation,
      });
    }

    const response: ApiResponse<Rescuer> = {
      success: true,
      data: rescuer!,
    };
    res.json(response);
  });

  // POST /api/rescuers/:id/unassign - Unassign rescuer
  router.post('/:id/unassign', (req: Request, res: Response) => {
    const rescuer = store.getRescuer(req.params.id);
    const previousIncidentId = rescuer?.currentAssignment;

    const success = store.unassignRescuer(req.params.id);

    if (!success) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Rescuer not found',
      };
      res.status(404).json(response);
      return;
    }

    const updatedRescuer = store.getRescuer(req.params.id);

    io.emit('rescuer:update', { rescuer: updatedRescuer });
    io.emit('assignment:update', {
      rescuerId: req.params.id,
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

    const response: ApiResponse<Rescuer> = {
      success: true,
      data: updatedRescuer!,
    };
    res.json(response);
  });

  // DELETE /api/rescuers/:id - Delete rescuer
  router.delete('/:id', (req: Request, res: Response) => {
    // First unassign if needed
    store.unassignRescuer(req.params.id);

    const success = store.deleteRescuer(req.params.id);

    if (!success) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'Rescuer not found',
      };
      res.status(404).json(response);
      return;
    }

    const response: ApiResponse<{ deleted: boolean }> = {
      success: true,
      data: { deleted: true },
    };
    res.json(response);
  });

  return router;
}


import { Router, Request, Response } from 'express';
import { Server } from 'socket.io';
import { store } from '../store.js';
import { parseEmergencyMessage, ParsedMessage } from '../services/gemini.js';
import { ApiResponse, IncidentWithSaturation } from '../types/index.js';
import { broadcastNewIncident } from '../socket/handlers.js';

export function createMessageRoutes(io: Server): Router {
  const router = Router();

  /**
   * POST /api/messages/parse
   * Parse a raw emergency message using Gemini AI
   */
  router.post('/parse', async (req: Request, res: Response) => {
    try {
      const { message } = req.body as { message: string };

      if (!message || typeof message !== 'string') {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Message is required',
        };
        res.status(400).json(response);
        return;
      }

      // Get existing incidents for duplicate detection
      const existingIncidents = store.getAllIncidents().map((i) => ({
        id: i.id,
        locationName: i.locationName,
      }));

      const parsed = await parseEmergencyMessage(message, existingIncidents);

      const response: ApiResponse<ParsedMessage> = {
        success: true,
        data: parsed,
      };
      res.json(response);
    } catch (error) {
      console.error('Error parsing message:', error);
      const response: ApiResponse<null> = {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to parse message',
      };
      res.status(500).json(response);
    }
  });

  /**
   * POST /api/messages/parse-and-create
   * Parse a message and automatically create an incident if it's an emergency
   */
  router.post('/parse-and-create', async (req: Request, res: Response) => {
    try {
      const { message } = req.body as { message: string };

      if (!message || typeof message !== 'string') {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Message is required',
        };
        res.status(400).json(response);
        return;
      }

      const existingIncidents = store.getAllIncidents().map((i) => ({
        id: i.id,
        locationName: i.locationName,
      }));

      const parsed = await parseEmergencyMessage(message, existingIncidents);

      if (!parsed.isEmergency || !parsed.incident) {
        const response: ApiResponse<{ parsed: ParsedMessage; incident: null }> = {
          success: true,
          data: { parsed, incident: null },
        };
        res.json(response);
        return;
      }

      // Create the incident
      const incident = store.createIncident({
        coordinates: parsed.incident.coordinates!,
        locationName: parsed.incident.locationName!,
        accessibilityScore: parsed.incident.accessibilityScore,
        needs: parsed.incident.needs!,
        urgencyWeight: parsed.incident.urgencyWeight!,
        populationAffected: parsed.incident.populationAffected!,
        source: 'ai_parsed',
        viralityScore: parsed.incident.viralityScore,
      });

      // Broadcast new incident to all clients
      broadcastNewIncident(io, incident.id);

      const response: ApiResponse<{ parsed: ParsedMessage; incident: IncidentWithSaturation }> = {
        success: true,
        data: { parsed, incident },
      };
      res.status(201).json(response);
    } catch (error) {
      console.error('Error parsing and creating incident:', error);
      const response: ApiResponse<null> = {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to process message',
      };
      res.status(500).json(response);
    }
  });

  /**
   * POST /api/messages/batch
   * Parse multiple messages at once
   */
  router.post('/batch', async (req: Request, res: Response) => {
    try {
      const { messages } = req.body as { messages: string[] };

      if (!messages || !Array.isArray(messages)) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Messages array is required',
        };
        res.status(400).json(response);
        return;
      }

      const existingIncidents = store.getAllIncidents().map((i) => ({
        id: i.id,
        locationName: i.locationName,
      }));

      const results: ParsedMessage[] = [];
      for (const message of messages.slice(0, 10)) { // Limit to 10
        const parsed = await parseEmergencyMessage(message, existingIncidents);
        results.push(parsed);
      }

      const response: ApiResponse<ParsedMessage[]> = {
        success: true,
        data: results,
      };
      res.json(response);
    } catch (error) {
      console.error('Error batch parsing messages:', error);
      const response: ApiResponse<null> = {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to parse messages',
      };
      res.status(500).json(response);
    }
  });

  return router;
}


import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { createIncidentRoutes } from './routes/incidents.js';
import { createRescuerRoutes } from './routes/rescuers.js';
import { createMessageRoutes } from './routes/messages.js';
import { setupSocketHandlers } from './socket/handlers.js';
import { store, resetStore } from './store.js';
import { getIncidentsNeedingAttention } from './services/routing.js';

const PORT = process.env.PORT || 3001;

// Create Express app
const app = express();
const httpServer = createServer(app);

// Create Socket.io server
const io = new Server(httpServer, {
  cors: {
    origin: ['http://localhost:5173', 'http://localhost:3000'],
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
  },
});

// Middleware
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:3000'],
  credentials: true,
}));
app.use(express.json());

// Request logging
app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

// API Routes
app.use('/api/incidents', createIncidentRoutes(io));
app.use('/api/rescuers', createRescuerRoutes(io));
app.use('/api/messages', createMessageRoutes(io));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    incidents: store.getAllIncidents().length,
    rescuers: store.getAllRescuers().length,
  });
});

// Dashboard stats for coordinator
app.get('/api/stats', (_req, res) => {
  const incidents = store.getAllIncidents();
  const rescuers = store.getAllRescuers();
  const attention = getIncidentsNeedingAttention(incidents);

  res.json({
    success: true,
    data: {
      totalIncidents: incidents.length,
      activeIncidents: incidents.filter(
        (i) => i.status !== 'closed' && i.status !== 'satisfied'
      ).length,
      unverifiedIncidents: attention.unverified.length,
      criticalIncidents: attention.critical.length,
      staleIncidents: attention.stale.length,
      totalRescuers: rescuers.length,
      activeRescuers: rescuers.filter((r) => r.status !== 'offline').length,
      assignedRescuers: rescuers.filter((r) => r.currentAssignment !== null).length,
    },
  });
});

// Reset demo data - useful for hackathon presentations
app.post('/api/reset', (_req, res) => {
  console.log('🔄 Resetting demo data...');
  resetStore();
  
  // Broadcast reset event to all connected clients
  io.emit('demo:reset', { 
    message: 'Demo data has been reset',
    incidents: store.getAllIncidents(),
    rescuers: store.getAllRescuers(),
  });

  res.json({
    success: true,
    message: 'Demo data reset successfully',
    data: {
      incidents: store.getAllIncidents().length,
      rescuers: store.getAllRescuers().length,
    },
  });
});

// Set up Socket.io handlers
setupSocketHandlers(io);

// Start server
httpServer.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════════════════════╗
║                                                               ║
║   🚨 Relief Load Balancer - Backend Server                    ║
║                                                               ║
║   Server running on http://localhost:${PORT}                    ║
║   WebSocket ready for connections                             ║
║                                                               ║
║   API Endpoints:                                              ║
║   - GET  /api/health          Health check                    ║
║   - GET  /api/stats           Dashboard statistics            ║
║   - GET  /api/incidents       List all incidents              ║
║   - POST /api/incidents       Create incident                 ║
║   - GET  /api/rescuers        List all rescuers               ║
║   - POST /api/rescuers        Create rescuer                  ║
║                                                               ║
║   Initial Data:                                               ║
║   - ${store.getAllIncidents().length} sample incidents loaded                           ║
║   - ${store.getAllRescuers().length} sample rescuers loaded                             ║
║                                                               ║
╚═══════════════════════════════════════════════════════════════╝
  `);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  httpServer.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});


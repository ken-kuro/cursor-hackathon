import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import type { Incident, Rescuer, Coordinates, SupplyNeeds, SaturationResult } from '../types';

// Socket connects from browser, so always use the exposed port on the host
const SOCKET_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface UseSocketReturn {
  isConnected: boolean;
  incidents: Incident[];
  rescuers: Rescuer[];
  currentRescuer: Rescuer | null;
  login: (rescuerId: string) => void;
  updateLocation: (location: Coordinates) => void;
  updateStatus: (status: string) => void;
  acceptAssignment: (incidentId: string) => void;
  cancelAssignment: () => void;
  logDelivery: (incidentId: string, supplies: Partial<SupplyNeeds>, notes?: string) => void;
  requestRecommendations: () => void;
  recommendations: Array<{
    incidentId: string;
    incidentName: string;
    priorityScore: number;
    distance: number;
    urgency: number;
    saturationGap: number;
    coordinates: Coordinates;
  }>;
}

export function useSocket(): UseSocketReturn {
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [rescuers, setRescuers] = useState<Rescuer[]>([]);
  const [currentRescuer, setCurrentRescuer] = useState<Rescuer | null>(null);
  const [recommendations, setRecommendations] = useState<UseSocketReturn['recommendations']>([]);

  // Fetch initial data via REST API (for coordinators who don't login)
  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        const [incidentsRes, rescuersRes] = await Promise.all([
          fetch(`${SOCKET_URL}/api/incidents`),
          fetch(`${SOCKET_URL}/api/rescuers`),
        ]);
        
        if (incidentsRes.ok) {
          const incidentsData = await incidentsRes.json();
          if (incidentsData.success && incidentsData.data) {
            setIncidents(incidentsData.data);
          }
        }
        
        if (rescuersRes.ok) {
          const rescuersData = await rescuersRes.json();
          if (rescuersData.success && rescuersData.data) {
            setRescuers(rescuersData.data);
          }
        }
      } catch (error) {
        console.error('Failed to fetch initial data:', error);
      }
    };
    
    fetchInitialData();
  }, []);

  useEffect(() => {
    // Create socket connection
    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    // Connection events
    socket.on('connect', () => {
      console.log('Socket connected');
      setIsConnected(true);
    });

    socket.on('disconnect', () => {
      console.log('Socket disconnected');
      setIsConnected(false);
    });
    
    // Handle demo reset event - refetch all data
    socket.on('demo:reset', (data: { incidents: Incident[]; rescuers: Rescuer[] }) => {
      console.log('Demo reset received');
      setIncidents(data.incidents);
      setRescuers(data.rescuers);
      setCurrentRescuer(null);
    });

    // Auth events
    socket.on('auth:success', (data: {
      rescuer: Rescuer;
      incidents: Incident[];
      rescuers: Rescuer[];
    }) => {
      console.log('Auth success:', data.rescuer.name);
      setCurrentRescuer(data.rescuer);
      setIncidents(data.incidents);
      setRescuers(data.rescuers);
    });

    socket.on('auth:error', (data: { message: string }) => {
      console.error('Auth error:', data.message);
    });

    // Incident events
    socket.on('incident:new', (data: { incident: Incident }) => {
      setIncidents((prev) => [...prev, data.incident]);
    });

    socket.on('incident:update', (data: {
      incidentId: string;
      changes: Partial<Incident>;
      saturation: SaturationResult;
    }) => {
      setIncidents((prev) =>
        prev.map((inc) =>
          inc.id === data.incidentId
            ? { ...inc, ...data.changes, saturation: data.saturation }
            : inc
        )
      );
    });

    socket.on('incident:delete', (data: { incidentId: string }) => {
      setIncidents((prev) => prev.filter((inc) => inc.id !== data.incidentId));
    });

    socket.on('saturation:update', (data: {
      incidentId: string;
      saturation: SaturationResult;
    }) => {
      setIncidents((prev) =>
        prev.map((inc) =>
          inc.id === data.incidentId
            ? { ...inc, saturation: data.saturation }
            : inc
        )
      );
    });

    // Rescuer events
    socket.on('rescuer:update', (data: { rescuer: Rescuer }) => {
      setRescuers((prev) =>
        prev.map((r) => (r.id === data.rescuer.id ? data.rescuer : r))
      );
      // Update current rescuer if it's us
      setCurrentRescuer((prev) =>
        prev?.id === data.rescuer.id ? data.rescuer : prev
      );
    });

    socket.on('rescuer:location', (data: {
      rescuerId: string;
      location: Coordinates;
    }) => {
      setRescuers((prev) =>
        prev.map((r) =>
          r.id === data.rescuerId
            ? { ...r, currentLocation: data.location }
            : r
        )
      );
    });

    // Assignment events
    socket.on('assignment:update', (data: {
      rescuerId: string;
      incidentId: string | null;
    }) => {
      setRescuers((prev) =>
        prev.map((r) =>
          r.id === data.rescuerId
            ? { ...r, currentAssignment: data.incidentId }
            : r
        )
      );
    });

    // Recommendations
    socket.on('recommendations:response', (data: {
      recommendations: UseSocketReturn['recommendations'];
    }) => {
      setRecommendations(data.recommendations);
    });

    // Cleanup on unmount
    return () => {
      socket.disconnect();
    };
  }, []);

  const login = useCallback((rescuerId: string) => {
    socketRef.current?.emit('auth:login', { rescuerId });
  }, []);

  const updateLocation = useCallback((location: Coordinates) => {
    socketRef.current?.emit('rescuer:location:update', { location });
  }, []);

  const updateStatus = useCallback((status: string) => {
    socketRef.current?.emit('rescuer:status:update', { status });
  }, []);

  const acceptAssignment = useCallback((incidentId: string) => {
    socketRef.current?.emit('assignment:accept', { incidentId });
  }, []);

  const cancelAssignment = useCallback(() => {
    socketRef.current?.emit('assignment:cancel', {});
  }, []);

  const logDelivery = useCallback(
    (incidentId: string, supplies: Partial<SupplyNeeds>, notes?: string) => {
      socketRef.current?.emit('delivery:log', { incidentId, supplies, notes });
    },
    []
  );

  const requestRecommendations = useCallback(() => {
    socketRef.current?.emit('recommendations:request', {});
  }, []);

  return {
    isConnected,
    incidents,
    rescuers,
    currentRescuer,
    login,
    updateLocation,
    updateStatus,
    acceptAssignment,
    cancelAssignment,
    logDelivery,
    requestRecommendations,
    recommendations,
  };
}


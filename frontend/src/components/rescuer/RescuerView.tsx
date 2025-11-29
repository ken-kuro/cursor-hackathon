import { useState, useEffect } from 'react';
import { useSocket } from '../../hooks/useSocket';
import { useGeolocation } from '../../hooks/useGeolocation';
import { useDemoMode, useToast } from '../../App';
import { getRescuers, createRescuer, logDelivery } from '../../lib/api';
import type { Incident, Rescuer, SupplyNeeds } from '../../types';
import { IncidentMap } from '../map/IncidentMap';
import { SUPPLY_CATEGORIES, SUPPLY_ICONS, SUPPLY_LABELS, URGENCY_LABELS, formatPercent } from '../../types';

interface RescuerViewProps {
  onLogout: () => void;
}

export function RescuerView({ onLogout }: RescuerViewProps) {
  const {
    isConnected,
    incidents,
    rescuers,
    currentRescuer,
    login,
    updateLocation,
    updateStatus,
    acceptAssignment,
    cancelAssignment,
  } = useSocket();

  const { location: realGeoLocation, requestLocation } = useGeolocation({ watchPosition: true });
  const { isDemoMode, demoLocation, setTargetLocation, setSimulatedDistance } = useDemoMode();
  const { showToast } = useToast();
  
  // Use demo location when in demo mode, otherwise use real geolocation
  const geoLocation = isDemoMode ? demoLocation : realGeoLocation;

  const [viewState, setViewState] = useState<'select' | 'map' | 'mission' | 'delivery'>('select');
  const [availableRescuers, setAvailableRescuers] = useState<Rescuer[]>([]);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [deliveryForm, setDeliveryForm] = useState<Partial<SupplyNeeds>>({});

  // Fetch rescuers on mount
  useEffect(() => {
    getRescuers().then(setAvailableRescuers).catch(console.error);
  }, []);

  // Request geolocation when logged in (only if not in demo mode)
  useEffect(() => {
    if (currentRescuer && !geoLocation && !isDemoMode) {
      requestLocation();
    }
  }, [currentRescuer, geoLocation, requestLocation, isDemoMode]);

  // Send location updates (works with both real and demo locations)
  useEffect(() => {
    if (currentRescuer && geoLocation) {
      updateLocation(geoLocation);
    }
  }, [currentRescuer, geoLocation, updateLocation]);

  // Get current mission
  const currentMission = currentRescuer?.currentAssignment
    ? incidents.find(i => i.id === currentRescuer.currentAssignment)
    : null;

  // Auto-switch to mission view when assigned
  useEffect(() => {
    if (currentMission && viewState === 'map') {
      setViewState('mission');
    }
  }, [currentMission, viewState]);

  const handleLogin = async (rescuerId?: string) => {
    if (rescuerId) {
      login(rescuerId);
    } else {
      const rescuer = await createRescuer({ name: `Rescuer ${Date.now()}`, vehicleType: 'car', role: 'rescuer' });
      login(rescuer.id);
    }
    setViewState('map');
  };

  const handleAcceptMission = (incident: Incident) => {
    acceptAssignment(incident.id);
    setSelectedIncident(null);
    setViewState('mission');
    showToast(`Mission accepted: ${incident.locationName}`, 'success');
    
    // Set target location for demo mode
    if (isDemoMode) {
      setTargetLocation(incident.coordinates);
      setSimulatedDistance(100); // Start far away
    }
  };

  const handleCompleteMission = async () => {
    if (currentMission && currentRescuer && Object.values(deliveryForm).some(v => v && v > 0)) {
      await logDelivery(currentMission.id, currentRescuer.id, deliveryForm);
      showToast('Delivery logged successfully!', 'success');
    }
    cancelAssignment();
    updateStatus('available');
    setDeliveryForm({});
    setViewState('map');
    showToast('Mission completed. Ready for next assignment.', 'info');
    
    // Clear target location for demo mode
    if (isDemoMode) {
      setTargetLocation(null);
      setSimulatedDistance(100);
    }
  };

  // Select Rescuer Screen
  if (viewState === 'select') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6">
        <button onClick={onLogout} className="text-slate-400 hover:text-white mb-6 flex items-center gap-1">
          ← Back
        </button>
        
        <h1 className="text-2xl font-bold text-white mb-6">Select Your Profile</h1>
        
        <div className="space-y-3 max-w-md">
          {availableRescuers.filter(r => r.role === 'rescuer').slice(0, 5).map(rescuer => (
            <button
              key={rescuer.id}
              onClick={() => handleLogin(rescuer.id)}
              className="w-full bg-slate-800 border border-slate-700 rounded-xl p-4 text-left hover:border-green-500 transition-colors"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-medium text-white">{rescuer.name}</h3>
                  <p className="text-slate-400 text-sm">{rescuer.vehicleType} • {rescuer.completedDeliveries} deliveries</p>
                </div>
                <span className={`px-2 py-1 rounded text-xs ${rescuer.status === 'offline' ? 'bg-slate-600 text-slate-300' : 'bg-green-500/20 text-green-400'}`}>
                  {rescuer.status}
                </span>
              </div>
            </button>
          ))}
          
          <button
            onClick={() => handleLogin()}
            className="w-full border-2 border-dashed border-slate-600 rounded-xl p-4 text-slate-400 hover:border-slate-500 hover:text-slate-300 transition-colors"
          >
            + Create New Profile
          </button>
        </div>
      </div>
    );
  }

  if (!currentRescuer) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-slate-400">Connecting...</div>
      </div>
    );
  }

  // Mission View
  if (viewState === 'mission' && currentMission) {
    return (
      <MissionScreen
        incident={currentMission}
        rescuer={currentRescuer}
        deliveryForm={deliveryForm}
        onDeliveryChange={setDeliveryForm}
        onComplete={handleCompleteMission}
        onCancel={() => {
          cancelAssignment();
          updateStatus('available');
          setViewState('map');
          showToast('Mission cancelled', 'warning');
          // Clear target location for demo mode
          if (isDemoMode) {
            setTargetLocation(null);
            setSimulatedDistance(100);
          }
        }}
        onArrived={() => {
          updateStatus('on_site');
          showToast('Arrived on site! Log your delivery.', 'success');
        }}
        userLocation={geoLocation}
      />
    );
  }

  // Map View
  return (
    <div className="h-screen flex flex-col bg-slate-900">
      {/* Header */}
      <header className="bg-slate-800 border-b border-slate-700 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-green-500 to-emerald-600 flex items-center justify-center">
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            </svg>
          </div>
          <div>
            <h1 className="font-medium text-white">{currentRescuer.name}</h1>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-green-400' : 'bg-red-400'}`} />
              {currentRescuer.status}
              {geoLocation && (
                <span className={isDemoMode ? 'text-purple-400' : 'text-green-400'}>
                  • {isDemoMode ? '🎮 Demo' : '📍 GPS'}
                </span>
              )}
            </div>
          </div>
        </div>
        <button onClick={onLogout} className="text-slate-400 hover:text-white text-sm">Exit</button>
      </header>

      {/* Map */}
      <div className="flex-1 relative">
        <IncidentMap
          incidents={incidents}
          rescuers={rescuers}
          selectedIncidentId={selectedIncident?.id}
          onSelectIncident={setSelectedIncident}
          center={geoLocation || undefined}
        />
      </div>

      {/* Bottom Panel */}
      {selectedIncident ? (
        <IncidentPanel
          incident={selectedIncident}
          onAccept={() => handleAcceptMission(selectedIncident)}
          onClose={() => setSelectedIncident(null)}
        />
      ) : (
        <QuickStats incidents={incidents} />
      )}
    </div>
  );
}

function QuickStats({ incidents }: { incidents: Incident[] }) {
  const active = incidents.filter(i => i.status !== 'closed' && i.status !== 'satisfied');
  const critical = active.filter(i => i.urgencyWeight >= 4 && i.saturation.score < 0.3);

  return (
    <div className="bg-slate-800 border-t border-slate-700 px-4 py-3">
      <div className="flex items-center justify-around text-center">
        <div>
          <div className="text-2xl font-bold text-white">{active.length}</div>
          <div className="text-slate-400 text-xs">Active Incidents</div>
        </div>
        <div>
          <div className="text-2xl font-bold text-red-400">{critical.length}</div>
          <div className="text-slate-400 text-xs">Need Help</div>
        </div>
        <div className="text-slate-400 text-sm">
          Tap an incident on the map to accept
        </div>
      </div>
    </div>
  );
}

function IncidentPanel({ incident, onAccept, onClose }: { incident: Incident; onAccept: () => void; onClose: () => void }) {
  const satColor = incident.saturation.score < 0.3 ? 'bg-red-500' 
    : incident.saturation.score < 0.6 ? 'bg-orange-500'
    : incident.saturation.score < 0.9 ? 'bg-yellow-500' : 'bg-green-500';

  return (
    <div className="bg-slate-800 border-t border-slate-700 p-4">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className={`w-12 h-12 rounded-full ${satColor} flex items-center justify-center text-white font-bold`}>
            {Math.round(incident.saturation.score * 100)}%
          </div>
          <div>
            <h3 className="font-medium text-white">{incident.locationName}</h3>
            <p className="text-slate-400 text-sm">
              {incident.populationAffected} people • {URGENCY_LABELS[incident.urgencyWeight]}
            </p>
          </div>
        </div>
        <button onClick={onClose} className="text-slate-400 hover:text-white">✕</button>
      </div>

      <div className="flex gap-2 mb-3 flex-wrap">
        {Object.entries(incident.saturation.gap).filter(([, v]) => v > 0).map(([key, value]) => (
          <span key={key} className="px-2 py-1 bg-slate-700 rounded text-xs text-slate-300">
            {SUPPLY_ICONS[key as keyof typeof SUPPLY_ICONS]} {key}: -{Math.round(value)}
          </span>
        ))}
      </div>

      <button
        onClick={onAccept}
        className="w-full py-3 bg-green-500 hover:bg-green-600 text-white rounded-lg font-medium transition-colors"
      >
        Accept Mission
      </button>
    </div>
  );
}

function MissionScreen({ 
  incident, 
  rescuer, 
  deliveryForm,
  onDeliveryChange,
  onComplete, 
  onCancel,
  onArrived,
  userLocation
}: { 
  incident: Incident; 
  rescuer: Rescuer;
  deliveryForm: Partial<SupplyNeeds>;
  onDeliveryChange: (form: Partial<SupplyNeeds>) => void;
  onComplete: () => void; 
  onCancel: () => void;
  onArrived: () => void;
  userLocation: { lat: number; lng: number } | null;
}) {
  const isOnSite = rescuer.status === 'on_site';
  const satColor = incident.saturation.score < 0.3 ? 'bg-red-500' 
    : incident.saturation.score < 0.6 ? 'bg-orange-500'
    : incident.saturation.score < 0.9 ? 'bg-yellow-500' : 'bg-green-500';

  const openGoogleMapsNavigation = () => {
    const origin = userLocation 
      ? `${userLocation.lat},${userLocation.lng}` 
      : '';
    const destination = `${incident.coordinates.lat},${incident.coordinates.lng}`;
    const url = origin 
      ? `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&travelmode=driving`
      : `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving`;
    window.open(url, '_blank');
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col">
      {/* Status Header */}
      <div className={`px-4 py-4 ${isOnSite ? 'bg-green-600' : 'bg-orange-500'}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
              {isOnSite ? '📍' : '🚗'}
            </div>
            <div>
              <h1 className="font-bold text-white text-lg">{isOnSite ? 'On Site' : 'En Route'}</h1>
              <p className="text-white/80 text-sm">{incident.locationName}</p>
            </div>
          </div>
          {!isOnSite && (
            <button
              onClick={openGoogleMapsNavigation}
              className="flex items-center gap-2 px-4 py-2 bg-white/20 hover:bg-white/30 rounded-lg text-white font-medium transition-colors"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
              </svg>
              Navigate
            </button>
          )}
        </div>
      </div>

      {/* Mini Map showing the destination */}
      {!isOnSite && (
        <div className="h-48 bg-slate-800 relative">
          <MissionMap 
            incident={incident} 
            userLocation={userLocation}
            onNavigate={openGoogleMapsNavigation}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 p-4 overflow-y-auto">
        {/* Incident Summary */}
        <div className="bg-slate-800 rounded-xl p-4 mb-4">
          <div className="flex items-center gap-3 mb-3">
            <div className={`w-14 h-14 rounded-full ${satColor} flex items-center justify-center text-white font-bold text-lg`}>
              {Math.round(incident.saturation.score * 100)}%
            </div>
            <div>
              <h2 className="font-medium text-white">{incident.populationAffected} people affected</h2>
              <p className="text-slate-400 text-sm">{URGENCY_LABELS[incident.urgencyWeight]} priority</p>
            </div>
          </div>
          
          {/* Needs */}
          <div className="space-y-2">
            {SUPPLY_CATEGORIES.filter(cat => incident.saturation.gap[cat] > 0).map(cat => (
              <div key={cat} className="flex items-center gap-2 text-sm">
                <span>{SUPPLY_ICONS[cat]}</span>
                <span className="text-slate-300">{SUPPLY_LABELS[cat]}</span>
                <span className="text-red-400 ml-auto">-{Math.round(incident.saturation.gap[cat])} needed</span>
              </div>
            ))}
          </div>
        </div>

        {/* Delivery Form (when on site) */}
        {isOnSite && (
          <div className="bg-slate-800 rounded-xl p-4 mb-4">
            <h3 className="font-medium text-white mb-3">Log Your Delivery</h3>
            <div className="space-y-3">
              {SUPPLY_CATEGORIES.map(cat => (
                <div key={cat} className="flex items-center gap-3">
                  <span className="text-xl">{SUPPLY_ICONS[cat]}</span>
                  <span className="text-slate-300 flex-1">{SUPPLY_LABELS[cat]}</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={deliveryForm[cat] || ''}
                    onChange={(e) => onDeliveryChange({ ...deliveryForm, [cat]: parseInt(e.target.value) || 0 })}
                    className="w-20 px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-center"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="p-4 bg-slate-800 border-t border-slate-700 space-y-2">
        {!isOnSite ? (
          <>
            <button
              onClick={onArrived}
              className="w-full py-3 bg-green-500 hover:bg-green-600 text-white rounded-lg font-medium transition-colors"
            >
              I've Arrived
            </button>
            <button
              onClick={onCancel}
              className="w-full py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg transition-colors"
            >
              Cancel Mission
            </button>
          </>
        ) : (
          <>
            <button
              onClick={onComplete}
              className="w-full py-3 bg-green-500 hover:bg-green-600 text-white rounded-lg font-medium transition-colors"
            >
              Complete & Submit Delivery
            </button>
            <button
              onClick={onCancel}
              className="w-full py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg transition-colors"
            >
              Leave Without Completing
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// Mini map component for mission view
function MissionMap({ 
  incident, 
  userLocation,
  onNavigate 
}: { 
  incident: Incident; 
  userLocation: { lat: number; lng: number } | null;
  onNavigate: () => void;
}) {
  const satColor = incident.saturation.score < 0.3 ? 'bg-red-500' 
    : incident.saturation.score < 0.6 ? 'bg-orange-500'
    : incident.saturation.score < 0.9 ? 'bg-yellow-500' : 'bg-green-500';

  // Calculate simple distance if we have user location
  const distance = userLocation 
    ? Math.sqrt(
        Math.pow((incident.coordinates.lat - userLocation.lat) * 111, 2) + 
        Math.pow((incident.coordinates.lng - userLocation.lng) * 111 * Math.cos(userLocation.lat * Math.PI / 180), 2)
      ).toFixed(1)
    : null;

  return (
    <div className="w-full h-full relative bg-slate-900 overflow-hidden">
      {/* Grid Background */}
      <div className="absolute inset-0 opacity-20">
        <svg className="w-full h-full">
          <defs>
            <pattern id="mission-grid" width="30" height="30" patternUnits="userSpaceOnUse">
              <path d="M 30 0 L 0 0 0 30" fill="none" stroke="currentColor" strokeWidth="0.5" className="text-slate-600" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#mission-grid)" />
        </svg>
      </div>

      {/* Visual Route Line */}
      <svg className="absolute inset-0 w-full h-full">
        <defs>
          <linearGradient id="routeGradient" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#22c55e" />
            <stop offset="100%" stopColor="#ef4444" />
          </linearGradient>
        </defs>
        <line 
          x1="20%" y1="80%" 
          x2="80%" y2="30%" 
          stroke="url(#routeGradient)" 
          strokeWidth="3" 
          strokeDasharray="10,5"
          className="animate-pulse"
        />
      </svg>

      {/* User Location Marker */}
      {userLocation && (
        <div className="absolute bottom-4 left-[20%] transform -translate-x-1/2">
          <div className="w-8 h-8 bg-green-500 rounded-full border-3 border-white shadow-lg flex items-center justify-center animate-pulse">
            <span className="text-sm">🚗</span>
          </div>
          <div className="text-xs text-green-400 mt-1 text-center">You</div>
        </div>
      )}

      {/* Destination Marker */}
      <div className="absolute top-[30%] right-[20%] transform translate-x-1/2">
        <div className={`w-12 h-12 ${satColor} rounded-full border-3 border-white shadow-lg flex items-center justify-center animate-bounce`}>
          <span className="text-white font-bold text-xs">{Math.round(incident.saturation.score * 100)}%</span>
        </div>
        <div className="text-xs text-white mt-1 text-center truncate max-w-[100px]">{incident.locationName}</div>
      </div>

      {/* Distance Indicator */}
      {distance && (
        <div className="absolute top-2 left-2 bg-slate-800/90 px-3 py-1.5 rounded-lg">
          <span className="text-white text-sm font-medium">📍 {distance} km away</span>
        </div>
      )}

      {/* Navigate Button Overlay */}
      <button
        onClick={onNavigate}
        className="absolute bottom-2 right-2 flex items-center gap-2 px-3 py-2 bg-blue-500 hover:bg-blue-600 rounded-lg text-white text-sm font-medium transition-colors shadow-lg"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
          <path d="M21.71 11.29l-9-9a.996.996 0 00-1.41 0l-9 9a.996.996 0 000 1.41l9 9c.39.39 1.02.39 1.41 0l9-9a.996.996 0 000-1.41zM14 14.5V12h-4v3H8v-4c0-.55.45-1 1-1h5V7.5l3.5 3.5-3.5 3.5z"/>
        </svg>
        Open in Google Maps
      </button>
    </div>
  );
}

import { useState, useEffect } from 'react';
import { useSocket } from '../../hooks/useSocket';
import { useGeolocation } from '../../hooks/useGeolocation';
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

  const { location: geoLocation, requestLocation } = useGeolocation({ watchPosition: true });

  const [viewState, setViewState] = useState<'select' | 'map' | 'mission' | 'delivery'>('select');
  const [availableRescuers, setAvailableRescuers] = useState<Rescuer[]>([]);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [deliveryForm, setDeliveryForm] = useState<Partial<SupplyNeeds>>({});

  // Fetch rescuers on mount
  useEffect(() => {
    getRescuers().then(setAvailableRescuers).catch(console.error);
  }, []);

  // Request geolocation when logged in
  useEffect(() => {
    if (currentRescuer && !geoLocation) {
      requestLocation();
    }
  }, [currentRescuer, geoLocation, requestLocation]);

  // Send location updates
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
  };

  const handleCompleteMission = async () => {
    if (currentMission && currentRescuer && Object.values(deliveryForm).some(v => v && v > 0)) {
      await logDelivery(currentMission.id, currentRescuer.id, deliveryForm);
    }
    cancelAssignment();
    updateStatus('available');
    setDeliveryForm({});
    setViewState('map');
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
        }}
        onArrived={() => updateStatus('on_site')}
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
              {geoLocation && <span className="text-green-400">• 📍 GPS</span>}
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
  onArrived 
}: { 
  incident: Incident; 
  rescuer: Rescuer;
  deliveryForm: Partial<SupplyNeeds>;
  onDeliveryChange: (form: Partial<SupplyNeeds>) => void;
  onComplete: () => void; 
  onCancel: () => void;
  onArrived: () => void;
}) {
  const isOnSite = rescuer.status === 'on_site';
  const satColor = incident.saturation.score < 0.3 ? 'bg-red-500' 
    : incident.saturation.score < 0.6 ? 'bg-orange-500'
    : incident.saturation.score < 0.9 ? 'bg-yellow-500' : 'bg-green-500';

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col">
      {/* Status Header */}
      <div className={`px-4 py-4 ${isOnSite ? 'bg-green-600' : 'bg-orange-500'}`}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
            {isOnSite ? '📍' : '🚗'}
          </div>
          <div>
            <h1 className="font-bold text-white text-lg">{isOnSite ? 'On Site' : 'En Route'}</h1>
            <p className="text-white/80 text-sm">{incident.locationName}</p>
          </div>
        </div>
      </div>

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

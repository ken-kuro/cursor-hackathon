import { useCallback, useState } from 'react';
import {
  APIProvider,
  Map,
  AdvancedMarker,
  InfoWindow,
} from '@vis.gl/react-google-maps';
import type { Incident, Rescuer } from '../../types';
import { URGENCY_LABELS, formatPercent } from '../../types';

interface IncidentMapProps {
  incidents: Incident[];
  rescuers: Rescuer[];
  selectedIncidentId?: string | null;
  onSelectIncident?: (incident: Incident) => void;
  center?: { lat: number; lng: number };
  zoom?: number;
}

// Ho Chi Minh City center
const DEFAULT_CENTER = { lat: 10.7769, lng: 106.6950 };
const DEFAULT_ZOOM = 13;

export function IncidentMap({
  incidents,
  rescuers,
  selectedIncidentId,
  onSelectIncident,
  center = DEFAULT_CENTER,
  zoom = DEFAULT_ZOOM,
}: IncidentMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

  if (!apiKey) {
    return (
      <MapPlaceholder
        incidents={incidents}
        rescuers={rescuers}
        selectedIncidentId={selectedIncidentId}
        onSelectIncident={onSelectIncident}
      />
    );
  }

  return (
    <APIProvider apiKey={apiKey}>
      <Map
        defaultCenter={center}
        defaultZoom={zoom}
        mapId="relief-map"
        gestureHandling="greedy"
        disableDefaultUI={false}
        className="w-full h-full"
      >
        {/* Incident Markers */}
        {incidents
          .filter(i => i.status !== 'closed')
          .map(incident => (
            <IncidentMarker
              key={incident.id}
              incident={incident}
              isSelected={selectedIncidentId === incident.id}
              onClick={() => onSelectIncident?.(incident)}
            />
          ))}

        {/* Rescuer Markers */}
        {rescuers
          .filter(r => r.status !== 'offline' && r.currentLocation)
          .map(rescuer => (
            <RescuerMarker key={rescuer.id} rescuer={rescuer} />
          ))}
      </Map>
    </APIProvider>
  );
}

function IncidentMarker({
  incident,
  isSelected,
  onClick,
}: {
  incident: Incident;
  isSelected: boolean;
  onClick: () => void;
}) {
  const sat = incident.saturation.score;
  let bgColor = '#22c55e';
  let shadowColor = 'rgba(34, 197, 94, 0.4)';
  if (sat < 0.3) {
    bgColor = '#ef4444';
    shadowColor = 'rgba(239, 68, 68, 0.5)';
  } else if (sat < 0.6) {
    bgColor = '#f97316';
    shadowColor = 'rgba(249, 115, 22, 0.4)';
  } else if (sat < 0.9) {
    bgColor = '#eab308';
    shadowColor = 'rgba(234, 179, 8, 0.4)';
  }

  // Larger base size for better visibility
  const size = 36 + incident.urgencyWeight * 5;
  const isCritical = incident.urgencyWeight >= 4 && sat < 0.3;

  return (
    <AdvancedMarker position={incident.coordinates} onClick={onClick}>
      <div className="relative">
        {/* Outer ring for critical incidents */}
        {isCritical && (
          <div 
            className="absolute inset-0 rounded-full animate-ping"
            style={{ 
              backgroundColor: shadowColor,
              width: size + 16, 
              height: size + 16,
              top: -8,
              left: -8,
            }}
          />
        )}
        {/* Main marker */}
        <div
          className={`relative flex flex-col items-center justify-center rounded-full border-3 border-white cursor-pointer transition-all ${
            isSelected ? 'scale-125 ring-4 ring-white/60' : 'hover:scale-110'
          }`}
          style={{ 
            width: size, 
            height: size, 
            backgroundColor: bgColor,
            boxShadow: `0 4px 14px ${shadowColor}, 0 2px 6px rgba(0,0,0,0.3)`,
          }}
        >
          <span className="text-white font-bold text-sm leading-none">{Math.round(sat * 100)}%</span>
          <span className="text-white/80 text-[8px] leading-none mt-0.5">
            {URGENCY_LABELS[incident.urgencyWeight]}
          </span>
        </div>
        {/* Location name tooltip on hover */}
        {isSelected && (
          <div className="absolute top-full mt-1 left-1/2 transform -translate-x-1/2 whitespace-nowrap bg-slate-900 text-white text-xs px-2 py-1 rounded shadow-lg z-10">
            {incident.locationName}
          </div>
        )}
      </div>
    </AdvancedMarker>
  );
}

function RescuerMarker({ rescuer }: { rescuer: Rescuer }) {
  if (!rescuer.currentLocation) return null;

  const colors: Record<string, string> = {
    available: '#22c55e',
    en_route: '#f97316',
    on_site: '#eab308',
    returning: '#3b82f6',
  };

  return (
    <AdvancedMarker position={rescuer.currentLocation}>
      <div
        className="w-8 h-8 rounded-full border-2 border-white shadow-md flex items-center justify-center text-sm"
        style={{ backgroundColor: colors[rescuer.status] || '#6b7280' }}
        title={rescuer.name}
      >
        🚗
      </div>
    </AdvancedMarker>
  );
}

// Fallback when no API key
function MapPlaceholder({
  incidents,
  rescuers,
  selectedIncidentId,
  onSelectIncident,
}: {
  incidents: Incident[];
  rescuers: Rescuer[];
  selectedIncidentId?: string | null;
  onSelectIncident?: (incident: Incident) => void;
}) {
  const active = incidents.filter(i => i.status !== 'closed' && i.status !== 'satisfied');

  return (
    <div className="w-full h-full bg-slate-900 relative overflow-hidden">
      {/* Grid Background */}
      <div className="absolute inset-0 opacity-20">
        <svg className="w-full h-full">
          <defs>
            <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="currentColor" strokeWidth="0.5" className="text-slate-600" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid)" />
        </svg>
      </div>

      {/* Incident Dots */}
      {active.map((inc, i) => {
        const sat = inc.saturation.score;
        let color = 'bg-green-500';
        let shadowClass = 'shadow-green-500/30';
        if (sat < 0.3) {
          color = 'bg-red-500';
          shadowClass = 'shadow-red-500/40';
        } else if (sat < 0.6) {
          color = 'bg-orange-500';
          shadowClass = 'shadow-orange-500/30';
        } else if (sat < 0.9) {
          color = 'bg-yellow-500';
          shadowClass = 'shadow-yellow-500/30';
        }

        const isSelected = selectedIncidentId === inc.id;
        const isCritical = inc.urgencyWeight >= 4 && sat < 0.3;
        
        // Spread incidents in a more natural layout
        const cols = 4;
        const x = 12 + (i % cols) * 20 + (Math.random() * 5);
        const y = 12 + Math.floor(i / cols) * 22 + (Math.random() * 5);

        return (
          <button
            key={inc.id}
            onClick={() => onSelectIncident?.(inc)}
            className={`absolute transition-all duration-200 ${isSelected ? 'scale-150 z-20' : 'hover:scale-125 z-10'}`}
            style={{ left: `${x}%`, top: `${y}%` }}
          >
            <div className="relative">
              {/* Ping animation for critical incidents */}
              {isCritical && (
                <div className={`absolute inset-0 rounded-full ${color} animate-ping opacity-40`} style={{ width: 56, height: 56, top: -8, left: -8 }} />
              )}
              <div className={`w-12 h-12 rounded-full ${color} flex flex-col items-center justify-center text-white shadow-xl border-2 border-white ${shadowClass}`}>
                <span className="font-bold text-sm leading-none">{Math.round(sat * 100)}%</span>
                <span className="text-[8px] opacity-80">{URGENCY_LABELS[inc.urgencyWeight]}</span>
              </div>
              {isSelected && (
                <div className="absolute top-full mt-1 left-1/2 transform -translate-x-1/2 whitespace-nowrap bg-slate-900 text-white text-xs px-2 py-1 rounded shadow-lg">
                  {inc.locationName}
                </div>
              )}
            </div>
          </button>
        );
      })}

      {/* Rescuer Dots */}
      {rescuers
        .filter(r => r.status !== 'offline')
        .slice(0, 5)
        .map((r, i) => (
          <div
            key={r.id}
            className="absolute w-6 h-6 rounded-full bg-blue-500 border-2 border-white shadow-md flex items-center justify-center text-xs"
            style={{ left: `${15 + i * 18}%`, bottom: '20%' }}
            title={r.name}
          >
            🚗
          </div>
        ))}

      {/* Legend */}
      <div className="absolute top-4 right-4 bg-slate-800/90 backdrop-blur rounded-lg p-3 text-xs text-slate-300">
        <div className="text-slate-400 font-medium mb-2">Map Preview</div>
        <p className="text-slate-500">Add Google Maps API key for full map</p>
      </div>
    </div>
  );
}

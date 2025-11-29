import { useState, useEffect, useMemo } from 'react';
import { useSocket } from '../../hooks/useSocket';
import { getStats } from '../../lib/api';
import type { Incident, Rescuer, SupplyNeeds } from '../../types';
import { IncidentMap } from '../map/IncidentMap';
import { MessageTriage } from './MessageTriage';
import { URGENCY_LABELS, formatPercent } from '../../types';

interface DashboardProps {
  onLogout: () => void;
}

type RightPanelTab = 'incidents' | 'rescuers' | 'inventory';

export function CoordinatorDashboard({ onLogout }: DashboardProps) {
  const { isConnected, incidents, rescuers } = useSocket();
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [showTriage, setShowTriage] = useState(false);
  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>('incidents');
  const [stats, setStats] = useState({ activeIncidents: 0, criticalIncidents: 0, activeRescuers: 0 });

  useEffect(() => {
    getStats().then(s => setStats({
      activeIncidents: s.activeIncidents,
      criticalIncidents: s.criticalIncidents,
      activeRescuers: s.activeRescuers
    })).catch(console.error);
    
    const interval = setInterval(() => {
      getStats().then(s => setStats({
        activeIncidents: s.activeIncidents,
        criticalIncidents: s.criticalIncidents,
        activeRescuers: s.activeRescuers
      })).catch(console.error);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const activeIncidents = incidents.filter(i => i.status !== 'closed' && i.status !== 'satisfied');
  const activeRescuers = rescuers.filter(r => r.status !== 'offline');

  // Calculate total supply needs and deliveries
  const supplyOverview = useMemo(() => {
    const totals = {
      needed: { food: 0, water: 0, medical: 0, shelter: 0, rescue: 0 } as SupplyNeeds,
      delivered: { food: 0, water: 0, medical: 0, shelter: 0, rescue: 0 } as SupplyNeeds,
    };
    
    for (const incident of activeIncidents) {
      totals.needed.food += incident.needs.food;
      totals.needed.water += incident.needs.water;
      totals.needed.medical += incident.needs.medical;
      totals.needed.shelter += incident.needs.shelter;
      totals.needed.rescue += incident.needs.rescue;
      
      for (const delivery of incident.deliveries) {
        totals.delivered.food += delivery.supplies.food || 0;
        totals.delivered.water += delivery.supplies.water || 0;
        totals.delivered.medical += delivery.supplies.medical || 0;
        totals.delivered.shelter += delivery.supplies.shelter || 0;
        totals.delivered.rescue += delivery.supplies.rescue || 0;
      }
    }
    
    return totals;
  }, [activeIncidents]);

  return (
    <div className="h-screen flex flex-col bg-slate-900">
      {/* Header */}
      <header className="bg-slate-800 border-b border-slate-700 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-red-500 to-orange-500 flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <span className="font-semibold text-white">Command Center</span>
          </div>
          
          <div className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-xs ${isConnected ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
            <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-400 animate-pulse' : 'bg-red-400'}`} />
            {isConnected ? 'Live' : 'Offline'}
          </div>
        </div>

        {/* Quick Stats */}
        <div className="flex items-center gap-6 text-sm">
          <div className="text-center">
            <div className="text-xl font-bold text-white">{stats.activeIncidents}</div>
            <div className="text-slate-400 text-xs">Active</div>
          </div>
          <div className="text-center">
            <div className="text-xl font-bold text-red-400">{stats.criticalIncidents}</div>
            <div className="text-slate-400 text-xs">Critical</div>
          </div>
          <div className="text-center">
            <div className="text-xl font-bold text-green-400">{stats.activeRescuers}</div>
            <div className="text-slate-400 text-xs">Rescuers</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowTriage(!showTriage)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              showTriage 
                ? 'bg-orange-500 text-white' 
                : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
            }`}
          >
            🤖 AI Triage
          </button>
          <button onClick={onLogout} className="text-slate-400 hover:text-white text-sm">
            Exit
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Map */}
        <div className="flex-1 relative">
          <IncidentMap
            incidents={incidents}
            rescuers={rescuers}
            selectedIncidentId={selectedIncident?.id}
            onSelectIncident={setSelectedIncident}
          />
          
          {/* Legend */}
          <div className="absolute bottom-4 left-4 bg-slate-800/90 backdrop-blur rounded-lg p-3 text-xs">
            <div className="text-slate-400 mb-2 font-medium">Saturation Level</div>
            <div className="space-y-1">
              <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-red-500" /> Critical (&lt;30%)</div>
              <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-orange-500" /> Low (30-60%)</div>
              <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-yellow-500" /> Moderate (60-90%)</div>
              <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-green-500" /> Satisfied (&gt;90%)</div>
            </div>
          </div>
        </div>

        {/* Right Panel */}
        <div className="w-96 bg-slate-800 border-l border-slate-700 flex flex-col">
          {showTriage ? (
            <div className="flex-1 overflow-y-auto p-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-semibold text-white">AI Message Triage</h2>
                <button onClick={() => setShowTriage(false)} className="text-slate-400 hover:text-white">✕</button>
              </div>
              <MessageTriage />
            </div>
          ) : selectedIncident ? (
            <IncidentDetail incident={selectedIncident} onClose={() => setSelectedIncident(null)} />
          ) : (
            <>
              {/* Tab Buttons */}
              <div className="flex border-b border-slate-700">
                <button
                  onClick={() => setRightPanelTab('incidents')}
                  className={`flex-1 py-3 text-sm font-medium transition-colors ${
                    rightPanelTab === 'incidents'
                      ? 'text-orange-400 border-b-2 border-orange-400 bg-slate-700/50'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  🚨 Incidents ({activeIncidents.length})
                </button>
                <button
                  onClick={() => setRightPanelTab('rescuers')}
                  className={`flex-1 py-3 text-sm font-medium transition-colors ${
                    rightPanelTab === 'rescuers'
                      ? 'text-green-400 border-b-2 border-green-400 bg-slate-700/50'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  🚗 Rescuers ({activeRescuers.length})
                </button>
                <button
                  onClick={() => setRightPanelTab('inventory')}
                  className={`flex-1 py-3 text-sm font-medium transition-colors ${
                    rightPanelTab === 'inventory'
                      ? 'text-blue-400 border-b-2 border-blue-400 bg-slate-700/50'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  📦 Supplies
                </button>
              </div>

              {/* Tab Content */}
              <div className="flex-1 overflow-y-auto p-4">
                {rightPanelTab === 'incidents' && (
                  <div className="space-y-2">
                    {activeIncidents.length === 0 ? (
                      <div className="text-center py-8 text-slate-400">
                        <p className="text-4xl mb-2">✅</p>
                        <p>No active incidents</p>
                      </div>
                    ) : (
                      activeIncidents
                        .sort((a, b) => (b.urgencyWeight * (1 - b.saturation.score)) - (a.urgencyWeight * (1 - a.saturation.score)))
                        .map(incident => (
                          <IncidentListItem
                            key={incident.id}
                            incident={incident}
                            onClick={() => setSelectedIncident(incident)}
                            isSelected={false}
                          />
                        ))
                    )}
                  </div>
                )}

                {rightPanelTab === 'rescuers' && (
                  <div className="space-y-2">
                    {activeRescuers.length === 0 ? (
                      <div className="text-center py-8 text-slate-400">
                        <p className="text-4xl mb-2">🚗</p>
                        <p>No active rescuers</p>
                      </div>
                    ) : (
                      activeRescuers.map(rescuer => (
                        <RescuerListItem key={rescuer.id} rescuer={rescuer} />
                      ))
                    )}
                  </div>
                )}

                {rightPanelTab === 'inventory' && (
                  <SupplyOverview supplyOverview={supplyOverview} />
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function IncidentListItem({ incident, onClick, isSelected }: { incident: Incident; onClick: () => void; isSelected: boolean }) {
  const satColor = incident.saturation.score < 0.3 ? 'bg-red-500' 
    : incident.saturation.score < 0.6 ? 'bg-orange-500'
    : incident.saturation.score < 0.9 ? 'bg-yellow-500' : 'bg-green-500';

  return (
    <button
      onClick={onClick}
      className={`w-full text-left p-3 rounded-lg border transition-all ${
        isSelected 
          ? 'bg-slate-700 border-orange-500' 
          : 'bg-slate-700/50 border-slate-600 hover:border-slate-500'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <h3 className="font-medium text-white text-sm truncate">{incident.locationName}</h3>
          <p className="text-slate-400 text-xs mt-0.5">
            {incident.populationAffected} people • {URGENCY_LABELS[incident.urgencyWeight]}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className={`w-8 h-8 rounded-full ${satColor} flex items-center justify-center text-white text-xs font-bold`}>
            {Math.round(incident.saturation.score * 100)}
          </div>
        </div>
      </div>
    </button>
  );
}

function IncidentDetail({ incident, onClose }: { incident: Incident; onClose: () => void }) {
  const satColor = incident.saturation.score < 0.3 ? 'bg-red-500' 
    : incident.saturation.score < 0.6 ? 'bg-orange-500'
    : incident.saturation.score < 0.9 ? 'bg-yellow-500' : 'bg-green-500';

  const categories = [
    { key: 'food', icon: '🍚', label: 'Food', need: incident.needs.food, gap: incident.saturation.gap.food },
    { key: 'water', icon: '💧', label: 'Water', need: incident.needs.water, gap: incident.saturation.gap.water },
    { key: 'medical', icon: '🏥', label: 'Medical', need: incident.needs.medical, gap: incident.saturation.gap.medical },
    { key: 'shelter', icon: '🏠', label: 'Shelter', need: incident.needs.shelter, gap: incident.saturation.gap.shelter },
    { key: 'rescue', icon: '🚁', label: 'Rescue', need: incident.needs.rescue, gap: incident.saturation.gap.rescue },
  ];

  return (
    <div className="flex-1 overflow-y-auto p-4">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-white">Incident Details</h2>
        <button onClick={onClose} className="text-slate-400 hover:text-white">✕</button>
      </div>

      {/* Header Card */}
      <div className="bg-slate-700/50 rounded-lg p-4 mb-4">
        <div className="flex items-center gap-3 mb-3">
          <div className={`w-12 h-12 rounded-full ${satColor} flex items-center justify-center text-white font-bold`}>
            {Math.round(incident.saturation.score * 100)}%
          </div>
          <div>
            <h3 className="font-medium text-white">{incident.locationName}</h3>
            <p className="text-slate-400 text-sm">{incident.populationAffected} people affected</p>
          </div>
        </div>
        
        <div className="flex items-center gap-4 text-sm">
          <div>
            <span className="text-slate-400">Urgency: </span>
            <span className="text-white font-medium">{URGENCY_LABELS[incident.urgencyWeight]}</span>
          </div>
          <div>
            <span className="text-slate-400">Status: </span>
            <span className="text-white font-medium capitalize">{incident.status.replace('_', ' ')}</span>
          </div>
        </div>
      </div>

      {/* Saturation Bar */}
      <div className="mb-4">
        <div className="flex justify-between text-sm mb-1">
          <span className="text-slate-400">Overall Saturation</span>
          <span className="text-white font-mono">{formatPercent(incident.saturation.score)}</span>
        </div>
        <div className="h-3 bg-slate-700 rounded-full overflow-hidden">
          <div className={`h-full ${satColor} transition-all`} style={{ width: `${incident.saturation.score * 100}%` }} />
        </div>
        {incident.saturation.confidence < 0.5 && (
          <p className="text-yellow-400 text-xs mt-1">⚠️ Low confidence - external aid estimated</p>
        )}
      </div>

      {/* Needs Breakdown */}
      <div className="mb-4">
        <h4 className="text-slate-400 text-sm mb-2">Supply Needs</h4>
        <div className="space-y-2">
          {categories.filter(c => c.need > 0).map(cat => (
            <div key={cat.key} className="flex items-center gap-2">
              <span className="w-6 text-center">{cat.icon}</span>
              <span className="text-slate-300 text-sm w-16">{cat.label}</span>
              <div className="flex-1 h-2 bg-slate-700 rounded-full overflow-hidden">
                <div 
                  className={cat.gap > 0 ? 'bg-orange-500' : 'bg-green-500'} 
                  style={{ width: `${Math.max(0, (1 - cat.gap / cat.need) * 100)}%`, height: '100%' }} 
                />
              </div>
              <span className="text-slate-400 text-xs w-12 text-right">
                {cat.gap > 0 ? `-${Math.round(cat.gap)}` : '✓'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Assigned Rescuers */}
      {incident.assignedRescuerIds.length > 0 && (
        <div className="mb-4">
          <h4 className="text-slate-400 text-sm mb-2">Assigned Rescuers ({incident.assignedRescuerIds.length})</h4>
          <div className="flex flex-wrap gap-1">
            {incident.assignedRescuerIds.map(id => (
              <span key={id} className="px-2 py-1 bg-green-500/20 text-green-400 rounded text-xs">
                🚗 En route
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Deliveries */}
      {incident.deliveries.length > 0 && (
        <div>
          <h4 className="text-slate-400 text-sm mb-2">Recent Deliveries ({incident.deliveries.length})</h4>
          <div className="space-y-1">
            {incident.deliveries.slice(-3).map(d => (
              <div key={d.id} className="flex items-center justify-between bg-slate-700/30 rounded p-2 text-xs">
                <span className="text-slate-300">{d.rescuerName}</span>
                <span className={d.verificationStatus === 'coordinator_verified' ? 'text-green-400' : 'text-yellow-400'}>
                  {d.verificationStatus === 'coordinator_verified' ? '✓ Verified' : '○ Pending'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function RescuerListItem({ rescuer }: { rescuer: Rescuer }) {
  const statusColors: Record<string, string> = {
    available: 'bg-green-500',
    en_route: 'bg-orange-500',
    on_site: 'bg-yellow-500',
    returning: 'bg-blue-500',
    offline: 'bg-slate-500',
  };

  const statusLabels: Record<string, string> = {
    available: 'Available',
    en_route: 'En Route',
    on_site: 'On Site',
    returning: 'Returning',
    offline: 'Offline',
  };

  return (
    <div className="bg-slate-700/50 border border-slate-600 rounded-lg p-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-lg">
            {rescuer.vehicleType === 'truck' ? '🚛' :
             rescuer.vehicleType === 'boat' ? '🚤' :
             rescuer.vehicleType === 'motorcycle' ? '🏍️' :
             rescuer.vehicleType === 'helicopter' ? '🚁' : '🚗'}
          </span>
          <div>
            <h3 className="font-medium text-white text-sm">{rescuer.name}</h3>
            <p className="text-slate-400 text-xs">{rescuer.completedDeliveries} deliveries</p>
          </div>
        </div>
        <div className={`px-2 py-1 rounded text-xs text-white ${statusColors[rescuer.status]}`}>
          {statusLabels[rescuer.status]}
        </div>
      </div>
      {rescuer.currentAssignment && (
        <div className="mt-2 pt-2 border-t border-slate-600">
          <p className="text-xs text-slate-400">
            📍 Currently assigned to mission
          </p>
        </div>
      )}
    </div>
  );
}

function SupplyOverview({ supplyOverview }: { supplyOverview: { needed: SupplyNeeds; delivered: SupplyNeeds } }) {
  const categories = [
    { key: 'food' as const, icon: '🍚', label: 'Food (meals)' },
    { key: 'water' as const, icon: '💧', label: 'Water (liters)' },
    { key: 'medical' as const, icon: '🏥', label: 'Medical Kits' },
    { key: 'shelter' as const, icon: '🏠', label: 'Shelter (people)' },
    { key: 'rescue' as const, icon: '🚁', label: 'Rescue (people)' },
  ];

  const totalNeeded = Object.values(supplyOverview.needed).reduce((a, b) => a + b, 0);
  const totalDelivered = Object.values(supplyOverview.delivered).reduce((a, b) => a + b, 0);
  const overallProgress = totalNeeded > 0 ? totalDelivered / totalNeeded : 0;

  return (
    <div className="space-y-4">
      {/* Overall Progress */}
      <div className="bg-slate-700/50 rounded-lg p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-white font-medium">Overall Progress</span>
          <span className="text-2xl font-bold text-white">{Math.round(overallProgress * 100)}%</span>
        </div>
        <div className="h-3 bg-slate-600 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all ${
              overallProgress < 0.3 ? 'bg-red-500' :
              overallProgress < 0.6 ? 'bg-orange-500' :
              overallProgress < 0.9 ? 'bg-yellow-500' : 'bg-green-500'
            }`}
            style={{ width: `${overallProgress * 100}%` }}
          />
        </div>
      </div>

      {/* By Category */}
      <div className="space-y-3">
        <h3 className="text-slate-400 text-sm font-medium">Supply Status by Category</h3>
        {categories.map(cat => {
          const needed = supplyOverview.needed[cat.key];
          const delivered = supplyOverview.delivered[cat.key];
          const progress = needed > 0 ? delivered / needed : 0;
          const gap = needed - delivered;

          return (
            <div key={cat.key} className="bg-slate-700/30 rounded-lg p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span>{cat.icon}</span>
                  <span className="text-slate-300 text-sm">{cat.label}</span>
                </div>
                <span className="text-white text-sm font-medium">
                  {delivered.toLocaleString()} / {needed.toLocaleString()}
                </span>
              </div>
              <div className="h-2 bg-slate-600 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    progress < 0.3 ? 'bg-red-500' :
                    progress < 0.6 ? 'bg-orange-500' :
                    progress < 0.9 ? 'bg-yellow-500' : 'bg-green-500'
                  }`}
                  style={{ width: `${Math.min(progress, 1) * 100}%` }}
                />
              </div>
              {gap > 0 && (
                <p className="text-red-400 text-xs mt-1">⚠️ {gap.toLocaleString()} still needed</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

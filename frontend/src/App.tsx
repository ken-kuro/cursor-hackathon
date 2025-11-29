import { useState, createContext, useContext, useCallback, useMemo } from 'react'
import { CoordinatorDashboard } from './components/coordinator/Dashboard'
import { RescuerView } from './components/rescuer/RescuerView'
import { resetDemo } from './lib/api'
import type { Coordinates } from './types'

type UserRole = 'coordinator' | 'rescuer' | null

// Demo Mode Context
interface DemoModeContextType {
  isDemoMode: boolean;
  demoLocation: Coordinates | null;
  simulatedDistance: number; // 0-100% where 0 = at target, 100 = far away
  targetLocation: Coordinates | null;
  toggleDemoMode: () => void;
  setDemoLocation: (coords: Coordinates) => void;
  setSimulatedDistance: (distance: number) => void;
  setTargetLocation: (coords: Coordinates | null) => void;
}

const DemoModeContext = createContext<DemoModeContextType>({
  isDemoMode: false,
  demoLocation: null,
  simulatedDistance: 100,
  targetLocation: null,
  toggleDemoMode: () => {},
  setDemoLocation: () => {},
  setSimulatedDistance: () => {},
  setTargetLocation: () => {},
});

export const useDemoMode = () => useContext(DemoModeContext);

// Toast Context for notifications
interface Toast {
  id: string;
  message: string;
  type: 'success' | 'info' | 'warning' | 'error';
}

interface ToastContextType {
  showToast: (message: string, type?: Toast['type']) => void;
}

const ToastContext = createContext<ToastContextType>({
  showToast: () => {},
});

export const useToast = () => useContext(ToastContext);

// Demo preset locations
const DEMO_LOCATIONS = [
  { name: '📍 District 1 - Center', coords: { lat: 10.7769, lng: 106.6950 } },
  { name: '🌊 Bình Thạnh - Riverside', coords: { lat: 10.7769, lng: 106.7009 } },
  { name: '🏪 Chợ Bến Thành', coords: { lat: 10.7725, lng: 106.6980 } },
  { name: '🏫 Thảo Điền School', coords: { lat: 10.8031, lng: 106.7144 } },
  { name: '🚢 Quận 8 - Canal', coords: { lat: 10.7503, lng: 106.6637 } },
];

// Starting position (District 1 center)
const STARTING_POSITION = { lat: 10.7769, lng: 106.6950 };

function App() {
  const [role, setRole] = useState<UserRole>(null)
  const [isDemoMode, setIsDemoMode] = useState(false)
  const [simulatedDistance, setSimulatedDistance] = useState(100) // 100 = at starting position, 0 = at target
  const [targetLocation, setTargetLocation] = useState<Coordinates | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Calculate demo location based on distance from target
  const demoLocation = useMemo(() => {
    if (!isDemoMode) return null;
    
    if (!targetLocation) {
      // No target, use starting position
      return STARTING_POSITION;
    }
    
    // Interpolate between starting position and target based on simulatedDistance
    // simulatedDistance: 100 = at start, 0 = at target
    const progress = (100 - simulatedDistance) / 100;
    return {
      lat: STARTING_POSITION.lat + (targetLocation.lat - STARTING_POSITION.lat) * progress,
      lng: STARTING_POSITION.lng + (targetLocation.lng - STARTING_POSITION.lng) * progress,
    };
  }, [isDemoMode, targetLocation, simulatedDistance]);

  const toggleDemoMode = useCallback(() => {
    setIsDemoMode(prev => !prev);
  }, []);

  const setDemoLocation = useCallback((coords: Coordinates) => {
    // When manually setting location, calculate distance from target
    if (targetLocation) {
      const totalDist = Math.sqrt(
        Math.pow(targetLocation.lat - STARTING_POSITION.lat, 2) + 
        Math.pow(targetLocation.lng - STARTING_POSITION.lng, 2)
      );
      const currentDist = Math.sqrt(
        Math.pow(targetLocation.lat - coords.lat, 2) + 
        Math.pow(targetLocation.lng - coords.lng, 2)
      );
      setSimulatedDistance(Math.round((currentDist / totalDist) * 100));
    }
  }, [targetLocation]);

  const showToast = useCallback((message: string, type: Toast['type'] = 'info') => {
    const id = Date.now().toString();
    setToasts(prev => [...prev, { id, message, type }]);
    // Auto-remove after 3 seconds
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3000);
  }, []);

  const demoContextValue = {
    isDemoMode,
    demoLocation,
    simulatedDistance,
    targetLocation,
    toggleDemoMode,
    setDemoLocation,
    setSimulatedDistance,
    setTargetLocation,
  };

  const toastContextValue = {
    showToast,
  };

  return (
    <DemoModeContext.Provider value={demoContextValue}>
      <ToastContext.Provider value={toastContextValue}>
        {/* Toast Notifications */}
        <ToastContainer toasts={toasts} />

        {/* Demo Mode Control Panel */}
        <DemoPanel 
          isDemoMode={isDemoMode}
          demoLocation={demoLocation}
          simulatedDistance={simulatedDistance}
          targetLocation={targetLocation}
          onToggle={toggleDemoMode}
          onDistanceChange={setSimulatedDistance}
          showToast={showToast}
        />

        {/* Main App */}
        {!role ? (
          <RoleSelector onSelectRole={setRole} />
        ) : role === 'coordinator' ? (
          <CoordinatorDashboard onLogout={() => setRole(null)} />
        ) : (
          <RescuerView onLogout={() => setRole(null)} />
        )}
      </ToastContext.Provider>
    </DemoModeContext.Provider>
  );
}

// Toast Container Component
function ToastContainer({ toasts }: { toasts: Toast[] }) {
  if (toasts.length === 0) return null;

  const typeStyles: Record<Toast['type'], string> = {
    success: 'bg-green-500 text-white',
    info: 'bg-blue-500 text-white',
    warning: 'bg-yellow-500 text-black',
    error: 'bg-red-500 text-white',
  };

  const typeIcons: Record<Toast['type'], string> = {
    success: '✓',
    info: 'ℹ',
    warning: '⚠',
    error: '✕',
  };

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2">
      {toasts.map(toast => (
        <div
          key={toast.id}
          className={`flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg animate-slide-in ${typeStyles[toast.type]}`}
        >
          <span className="font-bold">{typeIcons[toast.type]}</span>
          <span className="font-medium">{toast.message}</span>
        </div>
      ))}
    </div>
  );
}

// Demo Panel Component
function DemoPanel({ 
  isDemoMode, 
  demoLocation,
  simulatedDistance,
  targetLocation,
  onToggle,
  onDistanceChange,
  showToast
}: { 
  isDemoMode: boolean;
  demoLocation: Coordinates | null;
  simulatedDistance: number;
  targetLocation: Coordinates | null;
  onToggle: () => void;
  onDistanceChange: (distance: number) => void;
  showToast: (message: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const handleReset = async () => {
    if (isResetting) return;
    setIsResetting(true);
    try {
      await resetDemo();
      showToast('Demo data reset! Refreshing...', 'success');
      setTimeout(() => window.location.reload(), 500);
    } catch (error) {
      showToast('Failed to reset demo data', 'error');
    } finally {
      setIsResetting(false);
    }
  };

  // Calculate approximate distance in km
  const distanceKm = targetLocation && demoLocation
    ? Math.sqrt(
        Math.pow((targetLocation.lat - demoLocation.lat) * 111, 2) + 
        Math.pow((targetLocation.lng - demoLocation.lng) * 111 * Math.cos(demoLocation.lat * Math.PI / 180), 2)
      ).toFixed(1)
    : null;

  return (
    <div className={`fixed bottom-4 left-4 z-50 transition-all ${isExpanded ? 'w-80' : 'w-auto'}`}>
      {/* Toggle Button */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className={`flex items-center gap-2 px-4 py-2 rounded-full shadow-lg font-medium transition-all ${
          isDemoMode 
            ? 'bg-purple-500 text-white' 
            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
        }`}
      >
        <span className="text-lg">🎮</span>
        {isExpanded ? 'Demo' : ''}
        {isDemoMode && <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />}
      </button>

      {/* Expanded Panel */}
      {isExpanded && (
        <div className="mt-2 bg-slate-800 border border-slate-700 rounded-xl p-4 shadow-xl">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-white font-medium">Demo Controls</h3>
            <button
              onClick={onToggle}
              className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
                isDemoMode 
                  ? 'bg-green-500 text-white' 
                  : 'bg-slate-600 text-slate-300'
              }`}
            >
              {isDemoMode ? 'ON' : 'OFF'}
            </button>
          </div>

          {isDemoMode && (
            <>
              {/* Distance Slider - Main Feature */}
              <div className="bg-gradient-to-r from-green-500/20 to-orange-500/20 rounded-lg p-4 mb-4 border border-slate-600">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-slate-300 text-sm font-medium">
                    {targetLocation ? '📍 Distance to Target' : '📍 Simulated Position'}
                  </span>
                  {distanceKm && (
                    <span className="text-white font-bold">{distanceKm} km</span>
                  )}
                </div>
                
                {targetLocation ? (
                  <>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={simulatedDistance}
                      onChange={(e) => onDistanceChange(parseInt(e.target.value))}
                      className="w-full h-3 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-purple-500"
                    />
                    <div className="flex justify-between text-xs text-slate-400 mt-1">
                      <span className="text-green-400">🎯 At Target</span>
                      <span className="text-orange-400">📍 Far Away</span>
                    </div>
                    
                    {/* Quick Buttons */}
                    <div className="flex gap-2 mt-3">
                      <button
                        onClick={() => onDistanceChange(100)}
                        className="flex-1 py-1.5 bg-orange-500/30 hover:bg-orange-500/40 text-orange-300 rounded text-xs font-medium"
                      >
                        Start
                      </button>
                      <button
                        onClick={() => onDistanceChange(50)}
                        className="flex-1 py-1.5 bg-yellow-500/30 hover:bg-yellow-500/40 text-yellow-300 rounded text-xs font-medium"
                      >
                        Halfway
                      </button>
                      <button
                        onClick={() => onDistanceChange(0)}
                        className="flex-1 py-1.5 bg-green-500/30 hover:bg-green-500/40 text-green-300 rounded text-xs font-medium"
                      >
                        Arrive
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="text-center py-2 text-slate-400 text-sm">
                    <p>Accept a mission to simulate travel</p>
                    <p className="text-xs mt-1 text-slate-500">Starting at District 1 Center</p>
                  </div>
                )}
              </div>

              {/* Current Coordinates */}
              <div className="bg-slate-700/30 rounded-lg p-2 mb-3 text-xs">
                <span className="text-slate-400">Position: </span>
                <span className="text-white font-mono">
                  {demoLocation ? `${demoLocation.lat.toFixed(4)}, ${demoLocation.lng.toFixed(4)}` : 'N/A'}
                </span>
              </div>
            </>
          )}

          {/* Reset Demo Button */}
          <button
            onClick={handleReset}
            disabled={isResetting}
            className="w-full py-2 px-3 bg-slate-700/50 hover:bg-slate-700 border border-slate-600 text-slate-300 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
          >
            {isResetting ? '⏳ Resetting...' : '🔄 Reset Demo Data'}
          </button>
        </div>
      )}
    </div>
  );
}

function RoleSelector({ onSelectRole }: { onSelectRole: (role: UserRole) => void }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-6">
      <div className="max-w-lg w-full text-center">
        {/* Logo */}
        <div className="mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-red-500 to-orange-500 mb-4 shadow-lg shadow-orange-500/25">
            <svg className="w-10 h-10 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">Relief Load Balancer</h1>
          <p className="text-slate-400">AI-Powered Disaster Response Coordination</p>
        </div>

        {/* Role Cards */}
        <div className="space-y-4">
          <button
            onClick={() => onSelectRole('coordinator')}
            className="w-full bg-slate-800/50 backdrop-blur border border-slate-700 rounded-xl p-6 text-left hover:border-orange-500/50 hover:bg-slate-800 transition-all group"
          >
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl bg-orange-500/20 flex items-center justify-center group-hover:bg-orange-500/30 transition-colors">
                <svg className="w-7 h-7 text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <div>
                <h2 className="text-xl font-semibold text-white">Command Center</h2>
                <p className="text-slate-400 text-sm">Monitor saturation, triage incidents, manage rescuers</p>
              </div>
            </div>
          </button>

          <button
            onClick={() => onSelectRole('rescuer')}
            className="w-full bg-slate-800/50 backdrop-blur border border-slate-700 rounded-xl p-6 text-left hover:border-green-500/50 hover:bg-slate-800 transition-all group"
          >
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl bg-green-500/20 flex items-center justify-center group-hover:bg-green-500/30 transition-colors">
                <svg className="w-7 h-7 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              <div>
                <h2 className="text-xl font-semibold text-white">Field Rescuer</h2>
                <p className="text-slate-400 text-sm">Accept missions, navigate to incidents, log deliveries</p>
              </div>
            </div>
          </button>
        </div>

        {/* Demo Tips */}
        <div className="mt-8 p-4 bg-purple-500/10 border border-purple-500/30 rounded-xl text-left">
          <div className="flex items-center gap-2 text-purple-400 text-sm font-medium mb-2">
            <span>🎮</span> Demo Tips
          </div>
          <ul className="text-slate-400 text-xs space-y-1">
            <li>• Click the <strong className="text-purple-300">🎮 button</strong> at bottom-left for demo controls</li>
            <li>• Enable <strong className="text-purple-300">Demo Mode</strong> to simulate GPS location</li>
            <li>• Incidents are color-coded by <strong className="text-purple-300">saturation level</strong> (red = critical)</li>
            <li>• As <strong className="text-green-300">Rescuer</strong>: tap incident → accept → navigate → arrive → log delivery</li>
          </ul>
        </div>

        <p className="text-slate-500 text-xs mt-6">
          Hackathon Demo • Real-time • Socket.io + Gemini AI
        </p>
      </div>
    </div>
  )
}

export default App

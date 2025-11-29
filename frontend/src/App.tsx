import { useState } from 'react'
import { CoordinatorDashboard } from './components/coordinator/Dashboard'
import { RescuerView } from './components/rescuer/RescuerView'

type UserRole = 'coordinator' | 'rescuer' | null

function App() {
  const [role, setRole] = useState<UserRole>(null)

  if (!role) {
    return <RoleSelector onSelectRole={setRole} />
  }

  if (role === 'coordinator') {
    return <CoordinatorDashboard onLogout={() => setRole(null)} />
  }

  return <RescuerView onLogout={() => setRole(null)} />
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

        <p className="text-slate-500 text-xs mt-8">
          Hackathon Demo • Real-time • Socket.io + Gemini AI
        </p>
      </div>
    </div>
  )
}

export default App

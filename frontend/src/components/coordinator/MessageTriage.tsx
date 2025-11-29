import { useState } from 'react';
import { SUPPLY_ICONS } from '../../types';

export function MessageTriage() {
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<{
    isEmergency: boolean;
    summary: string;
    created: boolean;
    locationName?: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;

    setIsLoading(true);
    setResult(null);

    try {
      const response = await fetch('/api/messages/parse-and-create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: message.trim() }),
      });
      const data = await response.json();

      if (data.success) {
        setResult({
          isEmergency: data.data.parsed.isEmergency,
          summary: data.data.parsed.summary,
          created: !!data.data.incident,
          locationName: data.data.incident?.locationName,
        });
        if (data.data.incident) {
          setMessage('');
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const samples = [
    'URGENT! 50 people trapped by flooding in Riverside Village. Need immediate rescue and food!',
    'Running low on drinking water at the temple. 200 people sheltering here.',
    'Medical supplies needed at Central Market. 30 injured people.',
  ];

  return (
    <div className="space-y-4">
      <p className="text-slate-400 text-sm">
        Paste emergency messages from social media or SMS. AI will extract location, needs, and create an incident.
      </p>

      <form onSubmit={handleSubmit}>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Paste emergency message here..."
          rows={4}
          className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-400 text-sm focus:outline-none focus:border-orange-500 resize-none"
        />
        <button
          type="submit"
          disabled={isLoading || !message.trim()}
          className="mt-2 w-full py-2 bg-orange-500 hover:bg-orange-600 disabled:bg-slate-600 disabled:cursor-not-allowed text-white rounded-lg font-medium text-sm transition-colors"
        >
          {isLoading ? 'Analyzing...' : '🤖 Analyze & Create Incident'}
        </button>
      </form>

      {/* Result */}
      {result && (
        <div className={`p-3 rounded-lg ${result.created ? 'bg-green-500/20 border border-green-500/30' : 'bg-slate-700'}`}>
          {result.created ? (
            <div className="text-green-400">
              <span className="font-medium">✓ Incident Created:</span> {result.locationName}
            </div>
          ) : (
            <div className="text-slate-300">
              <span className="font-medium">{result.isEmergency ? '⚠️ Emergency detected' : '❌ Not an emergency'}</span>
              <p className="text-sm text-slate-400 mt-1">{result.summary}</p>
            </div>
          )}
        </div>
      )}

      {/* Sample Messages */}
      <div>
        <p className="text-slate-500 text-xs mb-2">Try a sample:</p>
        <div className="space-y-1">
          {samples.map((sample, i) => (
            <button
              key={i}
              onClick={() => setMessage(sample)}
              className="w-full text-left px-2 py-1.5 text-xs text-slate-400 hover:text-white hover:bg-slate-700 rounded transition-colors truncate"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

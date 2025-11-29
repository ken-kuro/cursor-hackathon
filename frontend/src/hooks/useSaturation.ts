import { useMemo } from 'react';
import type { Incident, SaturationResult } from '../types';

/**
 * Calculate aggregate saturation statistics for a set of incidents
 */
export function useSaturation(incidents: Incident[]) {
  return useMemo(() => {
    const activeIncidents = incidents.filter(
      (i) => i.status !== 'closed' && i.status !== 'satisfied'
    );

    if (activeIncidents.length === 0) {
      return {
        averageSaturation: 1,
        averageConfidence: 0,
        criticalCount: 0,
        lowConfidenceCount: 0,
        byCategory: {
          food: { avg: 1, critical: 0 },
          water: { avg: 1, critical: 0 },
          medical: { avg: 1, critical: 0 },
          shelter: { avg: 1, critical: 0 },
          rescue: { avg: 1, critical: 0 },
        },
      };
    }

    // Calculate averages
    const totalSaturation = activeIncidents.reduce(
      (sum, i) => sum + i.saturation.score,
      0
    );
    const totalConfidence = activeIncidents.reduce(
      (sum, i) => sum + i.saturation.confidence,
      0
    );

    const averageSaturation = totalSaturation / activeIncidents.length;
    const averageConfidence = totalConfidence / activeIncidents.length;

    // Count critical and low confidence
    const criticalCount = activeIncidents.filter(
      (i) => i.saturation.score < 0.3 && i.urgencyWeight >= 4
    ).length;
    const lowConfidenceCount = activeIncidents.filter(
      (i) => i.saturation.confidence < 0.3
    ).length;

    // Per-category stats
    const categories = ['food', 'water', 'medical', 'shelter', 'rescue'] as const;
    const byCategory: Record<
      string,
      { avg: number; critical: number }
    > = {};

    for (const cat of categories) {
      const scores = activeIncidents.map((i) => i.saturation.byCategory[cat]);
      const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
      const critical = scores.filter((s) => s < 0.3).length;
      byCategory[cat] = { avg, critical };
    }

    return {
      averageSaturation,
      averageConfidence,
      criticalCount,
      lowConfidenceCount,
      byCategory,
    };
  }, [incidents]);
}

/**
 * Get saturation status label and color
 */
export function getSaturationStatus(saturation: SaturationResult): {
  label: string;
  color: string;
  bgColor: string;
} {
  if (saturation.confidence < 0.2) {
    return {
      label: 'Unknown',
      color: 'text-gray-400',
      bgColor: 'bg-gray-500',
    };
  }

  if (saturation.score < 0.3) {
    return {
      label: 'Critical',
      color: 'text-crisis-red',
      bgColor: 'bg-crisis-red',
    };
  }

  if (saturation.score < 0.6) {
    return {
      label: 'Low',
      color: 'text-crisis-orange',
      bgColor: 'bg-crisis-orange',
    };
  }

  if (saturation.score < 0.9) {
    return {
      label: 'Moderate',
      color: 'text-crisis-yellow',
      bgColor: 'bg-crisis-yellow',
    };
  }

  return {
    label: 'Satisfied',
    color: 'text-crisis-green',
    bgColor: 'bg-crisis-green',
  };
}

/**
 * Format saturation for display
 */
export function formatSaturation(score: number, confidence: number): string {
  const percent = Math.round(score * 100);
  if (confidence < 0.3) {
    return `~${percent}%`;
  }
  return `${percent}%`;
}


'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

type Stats = {
  overallThresholdAccuracy: number;
  last10ThresholdAccuracy: number;
  thresholdAccuracyByLevel: Record<string, number>;
  breakdownByIpType: Record<string, { count: number; accuracy: number }>;
  breakdownByBudgetTier: Record<string, { count: number; accuracy: number }>;
  breakdownByReleaseType: Record<string, { count: number; accuracy: number }>;
  optimismBias: number;
};

export default function StatsPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/stats');
      const data = await res.json();
      setStats(data);
    } catch (error) {
      console.error('Error loading stats:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-xl">Loading stats...</div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-xl">No stats available</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <h1 className="text-2xl font-bold">RT Pattern Trainer</h1>
          <div className="space-x-4">
            <Link href="/" className="text-blue-600 hover:underline">
              Game
            </Link>
            <Link href="/classify" className="text-blue-600 hover:underline">
              Classify
            </Link>
            <Link href="/history" className="text-blue-600 hover:underline">
              History
            </Link>
            <Link href="/patterns" className="text-blue-600 hover:underline">
              Patterns
            </Link>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-6 py-8">
        <h2 className="text-3xl font-bold mb-6">Statistics</h2>

        {/* Overall Stats */}
        <div className="grid grid-cols-3 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="text-sm text-gray-600 mb-2">Overall Threshold Accuracy</div>
            <div className="text-3xl font-bold">{(stats.overallThresholdAccuracy * 100).toFixed(1)}%</div>
          </div>
          <div className="bg-white rounded-lg shadow p-6">
            <div className="text-sm text-gray-600 mb-2">Last 10 Threshold Accuracy</div>
            <div className="text-3xl font-bold">{(stats.last10ThresholdAccuracy * 100).toFixed(1)}%</div>
          </div>
          <div className="bg-white rounded-lg shadow p-6">
            <div className="text-sm text-gray-600 mb-2">Optimism Bias</div>
            <div className={`text-3xl font-bold ${stats.optimismBias > 0.3 ? 'text-red-600' : stats.optimismBias > 0.15 ? 'text-orange-600' : 'text-green-600'}`}>
              {(stats.optimismBias * 100).toFixed(1)}%
            </div>
            <div className="text-xs text-gray-500 mt-1">Over-predicting high thresholds</div>
          </div>
        </div>

        {/* Accuracy by Threshold Level */}
        <div className="bg-white rounded-lg shadow p-6 mb-8">
          <h3 className="text-xl font-bold mb-4">Accuracy by Threshold Level</h3>
          <div className="space-y-3">
            {Object.entries(stats.thresholdAccuracyByLevel)
              .sort(([a], [b]) => parseInt(b.replace('≥', '')) - parseInt(a.replace('≥', '')))
              .map(([level, accuracy]) => (
                <div key={level} className="flex items-center gap-4">
                  <div className="w-24 text-sm font-medium">{level}</div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 bg-gray-200 rounded-full h-6 relative">
                        <div
                          className={`h-6 rounded-full flex items-center justify-end pr-2 ${
                            accuracy > 0.7 ? 'bg-green-600' : accuracy > 0.5 ? 'bg-orange-600' : 'bg-red-600'
                          }`}
                          style={{ width: `${accuracy * 100}%` }}
                        >
                          <span className="text-xs text-white font-medium">
                            {(accuracy * 100).toFixed(0)}%
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
          </div>
          <p className="text-sm text-gray-500 mt-4">
            Your accuracy at different score thresholds. Higher accuracy indicates better discrimination at that level.
          </p>
        </div>

        {/* Breakdowns */}
        <div className="grid grid-cols-3 gap-6">
          {/* IP Type Breakdown */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-xl font-bold mb-4">By IP Type</h3>
            <div className="space-y-2">
              {Object.entries(stats.breakdownByIpType).map(([type, data]) => (
                <div key={type} className="border-b pb-2">
                  <div className="flex justify-between mb-1">
                    <span className="text-sm font-medium">{type}</span>
                    <span className="text-sm text-gray-600">{(data.accuracy * 100).toFixed(1)}%</span>
                  </div>
                  <div className="text-xs text-gray-500">{data.count} attempts</div>
                </div>
              ))}
            </div>
          </div>

          {/* Budget Tier Breakdown */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-xl font-bold mb-4">By Budget Tier</h3>
            <div className="space-y-2">
              {Object.entries(stats.breakdownByBudgetTier).map(([tier, data]) => (
                <div key={tier} className="border-b pb-2">
                  <div className="flex justify-between mb-1">
                    <span className="text-sm font-medium">{tier}</span>
                    <span className="text-sm text-gray-600">{(data.accuracy * 100).toFixed(1)}%</span>
                  </div>
                  <div className="text-xs text-gray-500">{data.count} attempts</div>
                </div>
              ))}
            </div>
          </div>

          {/* Release Type Breakdown */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-xl font-bold mb-4">By Release Type</h3>
            <div className="space-y-2">
              {Object.entries(stats.breakdownByReleaseType).map(([type, data]) => (
                <div key={type} className="border-b pb-2">
                  <div className="flex justify-between mb-1">
                    <span className="text-sm font-medium">{type}</span>
                    <span className="text-sm text-gray-600">{(data.accuracy * 100).toFixed(1)}%</span>
                  </div>
                  <div className="text-xs text-gray-500">{data.count} attempts</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}


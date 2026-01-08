'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

type Attempt = {
  id: string;
  createdAt: string;
  actualScore: number;
  selectedBandLow: number | null;
  selectedBandHigh: number | null;
  thresholdCorrect: number | null;
  thresholdTotal: number | null;
  oneSentenceJustification: string;
  // Legacy fields
  guessedScore: number | null;
  absoluteError: number | null;
  signedError: number | null;
  confidence: number | null;
  movie: {
    id: string;
    title: string;
    year: number;
    rtScore: number;
    genres: string[];
    directorName: string;
    ipType: string;
    franchiseName: string | null;
  };
};

export default function HistoryPage() {
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [last10ThresholdAccuracy, setLast10ThresholdAccuracy] = useState(0);
  const [overallThresholdAccuracy, setOverallThresholdAccuracy] = useState(0);
  const [filters, setFilters] = useState({
    ip_type: '',
    genre: '',
    director: '',
    franchise_name: '',
  });

  const loadHistory = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.append(key, value);
      });
      const res = await fetch(`/api/history?${params}`);
      const data = await res.json();
      setAttempts(data.attempts);
      setLast10ThresholdAccuracy(data.last10ThresholdAccuracy || 0);
      setOverallThresholdAccuracy(data.overallThresholdAccuracy || 0);
    } catch (error) {
      console.error('Error loading history:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, [filters]);

  const getUniqueValues = (key: 'ip_type' | 'genre' | 'director' | 'franchise_name') => {
    const values = new Set<string>();
    attempts.forEach((a) => {
      if (!a.movie) return;
      if (key === 'ip_type') values.add(a.movie.ipType);
      if (key === 'director') values.add(a.movie.directorName);
      if (key === 'franchise_name' && a.movie.franchiseName) values.add(a.movie.franchiseName);
      if (key === 'genre') {
        const genres = Array.isArray(a.movie.genres) ? a.movie.genres : [];
        genres.forEach((g) => values.add(g));
      }
    });
    return Array.from(values).sort();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-xl">Loading history...</div>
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
            <Link href="/stats" className="text-blue-600 hover:underline">
              Stats
            </Link>
            <Link href="/patterns" className="text-blue-600 hover:underline">
              Patterns
            </Link>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-6 py-8">
        <h2 className="text-3xl font-bold mb-6">Attempt History</h2>

        {/* Stats Summary */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <div className="grid grid-cols-3 gap-4">
            <div>
              <div className="text-sm text-gray-600">Total Attempts</div>
              <div className="text-2xl font-bold">{attempts.length}</div>
            </div>
            <div>
              <div className="text-sm text-gray-600">Overall Threshold Accuracy</div>
              <div className="text-2xl font-bold">
                {overallThresholdAccuracy > 0 ? (overallThresholdAccuracy * 100).toFixed(1) + '%' : 'N/A'}
              </div>
            </div>
            <div>
              <div className="text-sm text-gray-600">Last 10 Threshold Accuracy</div>
              <div className="text-2xl font-bold">
                {last10ThresholdAccuracy > 0 ? (last10ThresholdAccuracy * 100).toFixed(1) + '%' : 'N/A'}
              </div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h3 className="font-semibold mb-4">Filters</h3>
          <div className="grid grid-cols-4 gap-4">
            <div>
              <label className="block text-sm mb-1">IP Type</label>
              <select
                value={filters.ip_type}
                onChange={(e) => setFilters({ ...filters, ip_type: e.target.value })}
                className="border border-gray-300 rounded px-3 py-2 w-full"
              >
                <option value="">All</option>
                {getUniqueValues('ip_type').map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm mb-1">Genre</label>
              <select
                value={filters.genre}
                onChange={(e) => setFilters({ ...filters, genre: e.target.value })}
                className="border border-gray-300 rounded px-3 py-2 w-full"
              >
                <option value="">All</option>
                {getUniqueValues('genre').map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm mb-1">Director</label>
              <select
                value={filters.director}
                onChange={(e) => setFilters({ ...filters, director: e.target.value })}
                className="border border-gray-300 rounded px-3 py-2 w-full"
              >
                <option value="">All</option>
                {getUniqueValues('director').map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm mb-1">Franchise</label>
              <select
                value={filters.franchise_name}
                onChange={(e) => setFilters({ ...filters, franchise_name: e.target.value })}
                className="border border-gray-300 rounded px-3 py-2 w-full"
              >
                <option value="">All</option>
                {getUniqueValues('franchise_name').map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Attempts Table */}
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Date
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Movie
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Band/Guess
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Actual
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Thresholds
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Justification
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {attempts.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-4 text-center text-gray-500">
                      No attempts yet. Start playing to see your history!
                    </td>
                  </tr>
                ) : (
                  attempts.map((attempt) => (
                    <tr key={attempt.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {new Date(attempt.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 text-sm">
                        <div className="font-medium">{attempt.movie.title}</div>
                        <div className="text-gray-500">
                          {attempt.movie.year} • {attempt.movie.directorName}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        {attempt.selectedBandLow !== null && attempt.selectedBandHigh !== null ? (
                          <span className="font-medium">
                            {attempt.selectedBandLow}-{attempt.selectedBandHigh}
                          </span>
                        ) : attempt.guessedScore !== null ? (
                          <span className="font-medium">{attempt.guessedScore}</span>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        {attempt.actualScore}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        {attempt.thresholdTotal && attempt.thresholdTotal > 0 ? (
                          <span
                            className={
                              (attempt.thresholdCorrect || 0) / attempt.thresholdTotal > 0.7
                                ? 'text-green-600'
                                : (attempt.thresholdCorrect || 0) / attempt.thresholdTotal > 0.5
                                ? 'text-orange-600'
                                : 'text-red-600'
                            }
                          >
                            {attempt.thresholdCorrect}/{attempt.thresholdTotal} (
                            {Math.round(((attempt.thresholdCorrect || 0) / attempt.thresholdTotal) * 100)}%)
                          </span>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-500 max-w-xs truncate">
                        {attempt.oneSentenceJustification}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}


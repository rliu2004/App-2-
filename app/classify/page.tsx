'use client';

import { useState } from 'react';
import Link from 'next/link';

type PatternMatch = {
  patternKey: string;
  name: string;
  score: number;
  evidence: {
    structured: string[];
    dossier: string[];
  };
  direction: string;
  magnitude: string;
};

type LearnedPrediction = {
  enabled: boolean;
  available: boolean;
  reason?: string;
  thresholds: Record<string, number>;
  band: {
    low: number;
    high: number;
    pointEstimate?: number;
  };
  pointEstimate?: number;
};

type ReasoningDriver = {
  feature: string;
  contribution: number;
  explanation: string;
};

type ReasoningResult = {
  positiveDrivers: ReasoningDriver[];
  negativeDrivers: ReasoningDriver[];
  summaryText: string;
  threshold: number;
  probability: number;
};

type ReasoningStatus = {
  enabled: boolean;
  available: boolean;
  reason?: string;
};

type ClassifyResult = {
  patterns: PatternMatch[];
  scoreRange: {
    point: number;
    low: number;
    high: number;
  };
  topDrivers: string[];
  counterfactuals: string[];
  learnedPrediction?: LearnedPrediction;
  reasoning?: ReasoningResult;
  reasoningStatus?: ReasoningStatus;
};

export default function ClassifyPage() {
  const [structured, setStructured] = useState({
    title: '',
    year: null as number | null,
    genres: [] as string[],
    director_name: '',
    studio: '',
    ip_type: '',
    franchise_name: '',
    entry_number: null as number | null,
    based_on: '',
    cinematic_universe: '',
    budget_tier: '',
    release_type: '',
    release_season: '',
    awards_play: 'unknown' as 'yes' | 'no' | 'unknown',
    festival_premiere: '',
    critic_bait_signals: [] as string[],
  });

  const [dossierText, setDossierText] = useState('');
  const [genreInput, setGenreInput] = useState('');
  const [signalInput, setSignalInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ClassifyResult | null>(null);
  const [viewMode, setViewMode] = useState<'heuristic' | 'learned' | 'compare'>('heuristic');

  // Reset view mode when result changes
  const handleResultChange = (newResult: ClassifyResult | null) => {
    setResult(newResult);
    // Auto-set view mode based on available data
    if (newResult?.learnedPrediction?.enabled && newResult.learnedPrediction?.available) {
      // If learned model is available, default to 'compare' to show both
      setViewMode('compare');
    } else if (newResult?.learnedPrediction?.enabled && !newResult.learnedPrediction?.available) {
      // If flag is on but artifact is missing, show heuristic only
      setViewMode('heuristic');
    } else {
      // Otherwise, default to heuristic
      setViewMode('heuristic');
    }
  };

  const addGenre = () => {
    if (genreInput.trim() && !structured.genres.includes(genreInput.trim())) {
      setStructured({ ...structured, genres: [...structured.genres, genreInput.trim()] });
      setGenreInput('');
    }
  };

  const removeGenre = (genre: string) => {
    setStructured({ ...structured, genres: structured.genres.filter(g => g !== genre) });
  };

  const addSignal = () => {
    if (signalInput.trim() && !structured.critic_bait_signals.includes(signalInput.trim())) {
      setStructured({ ...structured, critic_bait_signals: [...structured.critic_bait_signals, signalInput.trim()] });
      setSignalInput('');
    }
  };

  const removeSignal = (signal: string) => {
    setStructured({ ...structured, critic_bait_signals: structured.critic_bait_signals.filter(s => s !== signal) });
  };

  // Compute confidence level from threshold probabilities (entropy-based)
  const getConfidenceLevel = (thresholds: Record<string, number>): 'High' | 'Medium' | 'Low' => {
    const probs = Object.values(thresholds);
    if (probs.length === 0) return 'Low';
    
    // Compute entropy: lower entropy = higher confidence
    let entropy = 0;
    for (const p of probs) {
      if (p > 0 && p < 1) {
        entropy -= p * Math.log2(p) + (1 - p) * Math.log2(1 - p);
      }
    }
    entropy = entropy / probs.length;
    
    // Normalize to 0-1 scale (max entropy for binary is 1)
    const normalizedEntropy = entropy / 1.0;
    
    if (normalizedEntropy < 0.3) return 'High';
    if (normalizedEntropy < 0.6) return 'Medium';
    return 'Low';
  };

  // Determine which band has highest implied probability
  const getPrimaryBand = (band: { low: number; high: number }, thresholds: Record<string, number>): string => {
    // Find threshold closest to band center
    const center = (band.low + band.high) / 2;
    let closestThreshold = 50;
    let minDiff = Infinity;
    
    for (const [threshStr, prob] of Object.entries(thresholds)) {
      const thresh = parseInt(threshStr, 10);
      const diff = Math.abs(thresh - center);
      if (diff < minDiff && prob >= 0.5) {
        minDiff = diff;
        closestThreshold = thresh;
      }
    }
    
    return `${closestThreshold}+`;
  };

  const handleAnalyze = async () => {
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch('/api/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structured_fields: structured,
          dossier_text: dossierText,
        }),
      });
      const data = await res.json();
      handleResultChange(data);
    } catch (error) {
      console.error('Error classifying:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <h1 className="text-2xl font-bold">RT Pattern Trainer</h1>
          <div className="space-x-4">
            <Link href="/" className="text-blue-600 hover:underline">
              Game
            </Link>
            <Link href="/history" className="text-blue-600 hover:underline">
              History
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
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-3xl font-bold">Movie Dossier Classifier</h2>
          {/* Dev mode: Show feature flag status (subtle indicator) */}
          {result && (result.learnedPrediction?.enabled || result.reasoningStatus?.enabled) && (
            <div className="text-xs text-gray-400 space-y-1">
              {(result.learnedPrediction?.enabled || result.reasoningStatus?.enabled) && (
                <div className="flex items-center gap-2">
                  {result.learnedPrediction?.enabled && (
                    <span className={`w-2 h-2 rounded-full ${result.learnedPrediction.available ? 'bg-green-500' : 'bg-yellow-500'}`} title="USE_LEARNED_MODEL" />
                  )}
                  {result.reasoningStatus?.enabled && (
                    <span className={`w-2 h-2 rounded-full ${result.reasoningStatus.available ? 'bg-green-500' : 'bg-yellow-500'}`} title="USE_LEARNED_REASONING" />
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {/* Structured Fields */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-xl font-bold mb-4">Structured Fields</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Title</label>
                <input
                  type="text"
                  value={structured.title}
                  onChange={(e) => setStructured({ ...structured, title: e.target.value })}
                  className="border border-gray-300 rounded px-3 py-2 w-full"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Year (optional)</label>
                <input
                  type="number"
                  value={structured.year || ''}
                  onChange={(e) => setStructured({ ...structured, year: e.target.value ? parseInt(e.target.value) : null })}
                  className="border border-gray-300 rounded px-3 py-2 w-full"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Genres</label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={genreInput}
                    onChange={(e) => setGenreInput(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addGenre())}
                    className="border border-gray-300 rounded px-3 py-2 flex-1"
                    placeholder="Add genre"
                  />
                  <button onClick={addGenre} className="bg-blue-600 text-white px-4 py-2 rounded">
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(structured.genres || []).map((g) => (
                    <span
                      key={g}
                      className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-sm flex items-center gap-1"
                    >
                      {g}
                      <button onClick={() => removeGenre(g)} className="text-red-600">×</button>
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Director</label>
                <input
                  type="text"
                  value={structured.director_name}
                  onChange={(e) => setStructured({ ...structured, director_name: e.target.value })}
                  className="border border-gray-300 rounded px-3 py-2 w-full"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Studio</label>
                <input
                  type="text"
                  value={structured.studio}
                  onChange={(e) => setStructured({ ...structured, studio: e.target.value })}
                  className="border border-gray-300 rounded px-3 py-2 w-full"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">IP Type</label>
                <select
                  value={structured.ip_type}
                  onChange={(e) => setStructured({ ...structured, ip_type: e.target.value })}
                  className="border border-gray-300 rounded px-3 py-2 w-full"
                >
                  <option value="">Select...</option>
                  <option value="Original">Original</option>
                  <option value="Adaptation-Book">Adaptation-Book</option>
                  <option value="Adaptation-Comic">Adaptation-Comic</option>
                  <option value="Adaptation-Game">Adaptation-Game</option>
                  <option value="Adaptation-Remake">Adaptation-Remake</option>
                  <option value="Adaptation-TrueStory">Adaptation-TrueStory</option>
                  <option value="Sequel">Sequel</option>
                  <option value="Reboot">Reboot</option>
                  <option value="SpinOff">SpinOff</option>
                  <option value="Franchise-Entry">Franchise-Entry</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Franchise Name</label>
                <input
                  type="text"
                  value={structured.franchise_name}
                  onChange={(e) => setStructured({ ...structured, franchise_name: e.target.value })}
                  className="border border-gray-300 rounded px-3 py-2 w-full"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Entry Number</label>
                <input
                  type="number"
                  value={structured.entry_number || ''}
                  onChange={(e) => setStructured({ ...structured, entry_number: e.target.value ? parseInt(e.target.value) : null })}
                  className="border border-gray-300 rounded px-3 py-2 w-full"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Based On</label>
                <input
                  type="text"
                  value={structured.based_on}
                  onChange={(e) => setStructured({ ...structured, based_on: e.target.value })}
                  className="border border-gray-300 rounded px-3 py-2 w-full"
                  placeholder="e.g., video game, novel, comic"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Cinematic Universe</label>
                <input
                  type="text"
                  value={structured.cinematic_universe}
                  onChange={(e) => setStructured({ ...structured, cinematic_universe: e.target.value })}
                  className="border border-gray-300 rounded px-3 py-2 w-full"
                  placeholder="e.g., MCU, DCU"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Budget Tier</label>
                <select
                  value={structured.budget_tier}
                  onChange={(e) => setStructured({ ...structured, budget_tier: e.target.value })}
                  className="border border-gray-300 rounded px-3 py-2 w-full"
                >
                  <option value="">Select...</option>
                  <option value="Micro">Micro</option>
                  <option value="Low">Low</option>
                  <option value="Mid">Mid</option>
                  <option value="Big">Big</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Release Type</label>
                <select
                  value={structured.release_type}
                  onChange={(e) => setStructured({ ...structured, release_type: e.target.value })}
                  className="border border-gray-300 rounded px-3 py-2 w-full"
                >
                  <option value="">Select...</option>
                  <option value="Wide">Wide</option>
                  <option value="Limited">Limited</option>
                  <option value="Streaming">Streaming</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Release Season</label>
                <select
                  value={structured.release_season}
                  onChange={(e) => setStructured({ ...structured, release_season: e.target.value })}
                  className="border border-gray-300 rounded px-3 py-2 w-full"
                >
                  <option value="">Select...</option>
                  <option value="Winter">Winter</option>
                  <option value="Spring">Spring</option>
                  <option value="Summer">Summer</option>
                  <option value="Fall">Fall</option>
                  <option value="Holiday">Holiday</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Awards Play</label>
                <select
                  value={structured.awards_play}
                  onChange={(e) => setStructured({ ...structured, awards_play: e.target.value as 'yes' | 'no' | 'unknown' })}
                  className="border border-gray-300 rounded px-3 py-2 w-full"
                >
                  <option value="unknown">Unknown</option>
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Festival Premiere</label>
                <input
                  type="text"
                  value={structured.festival_premiere}
                  onChange={(e) => setStructured({ ...structured, festival_premiere: e.target.value })}
                  className="border border-gray-300 rounded px-3 py-2 w-full"
                  placeholder="e.g., Cannes, Sundance"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Critic Bait Signals</label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={signalInput}
                    onChange={(e) => setSignalInput(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addSignal())}
                    className="border border-gray-300 rounded px-3 py-2 flex-1"
                    placeholder="e.g., biopic, prestige drama"
                  />
                  <button onClick={addSignal} className="bg-blue-600 text-white px-4 py-2 rounded">
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(structured.critic_bait_signals || []).map((s) => (
                    <span
                      key={s}
                      className="px-2 py-1 bg-purple-100 text-purple-800 rounded text-sm flex items-center gap-1"
                    >
                      {s}
                      <button onClick={() => removeSignal(s)} className="text-red-600">×</button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Dossier Text */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-xl font-bold mb-4">Dossier Text</h3>
            <p className="text-sm text-gray-600 mb-2">
              Paste any information: synopsis, early reactions, Reddit sentiment, press blurbs, festival mentions, etc.
            </p>
            <textarea
              value={dossierText}
              onChange={(e) => setDossierText(e.target.value)}
              rows={30}
              className="border border-gray-300 rounded px-3 py-2 w-full font-mono text-sm"
              placeholder="Paste dossier text here..."
            />
          </div>
        </div>

        <div className="text-center mb-6">
          <button
            onClick={handleAnalyze}
            disabled={loading || (!structured.title && !dossierText)}
            className="bg-blue-600 text-white px-8 py-3 rounded-lg text-lg font-semibold hover:bg-blue-700 disabled:bg-gray-400"
          >
            {loading ? 'Analyzing...' : 'Analyze'}
          </button>
        </div>

        {/* View Mode Toggle (only show if learned model is enabled and available) */}
        {result && result.learnedPrediction?.enabled && result.learnedPrediction?.available && (
          <div className="bg-white rounded-lg shadow p-4 mb-6">
            <div className="flex items-center gap-4">
              <span className="text-sm font-medium text-gray-700">View Mode:</span>
              <div className="flex gap-2">
                <button
                  onClick={() => setViewMode('heuristic')}
                  className={`px-4 py-2 rounded text-sm font-medium ${
                    viewMode === 'heuristic'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                  }`}
                >
                  Heuristic Only
                </button>
                <button
                  onClick={() => setViewMode('learned')}
                  className={`px-4 py-2 rounded text-sm font-medium ${
                    viewMode === 'learned'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                  }`}
                >
                  Learned Only
                </button>
                <button
                  onClick={() => setViewMode('compare')}
                  className={`px-4 py-2 rounded text-sm font-medium ${
                    viewMode === 'compare'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                  }`}
                >
                  Compare
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Results */}
        {result && (
          <div className="bg-white rounded-lg shadow p-6 space-y-6">
            <h3 className="text-2xl font-bold">Analysis Results</h3>

            {/* Heuristic Score Range (show when viewMode is 'heuristic' or 'compare') */}
            {(viewMode === 'heuristic' || viewMode === 'compare') && (
              <div className="border-b pb-4">
                <h4 className="font-semibold mb-2">Heuristic Prediction</h4>
                <div className="flex items-center gap-4">
                  <div className="text-3xl font-bold text-blue-600">{result.scoreRange.point}</div>
                  <div className="text-gray-600">
                    Range: {result.scoreRange.low} - {result.scoreRange.high}
                  </div>
                </div>
              </div>
            )}

            {/* Learned Model Prediction (show when viewMode is 'learned' or 'compare') */}
            {result.learnedPrediction?.enabled && (viewMode === 'learned' || viewMode === 'compare') && (
              <div className="border-b pb-4">
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  <span>Learned Model (Kalshi)</span>
                  {result.learnedPrediction.available && (
                    <span className="text-xs px-2 py-1 bg-green-100 text-green-800 rounded">
                      {getConfidenceLevel(result.learnedPrediction.thresholds)} Confidence
                    </span>
                  )}
                </h4>
                
                {result.learnedPrediction.available ? (
                  <div className="space-y-4">
                    {/* Predicted Band */}
                    <div>
                      <div className="flex items-center gap-4 mb-2">
                        <div className="text-3xl font-bold text-purple-600">
                          {result.learnedPrediction.band.low} - {result.learnedPrediction.band.high}
                        </div>
                        {result.learnedPrediction.pointEstimate && (
                          <div className="text-gray-600">
                            Point Estimate: {result.learnedPrediction.pointEstimate}
                          </div>
                        )}
                      </div>
                      <div className="text-sm text-gray-600">
                        Primary Band: {getPrimaryBand(result.learnedPrediction.band, result.learnedPrediction.thresholds)}
                      </div>
                    </div>

                    {/* Threshold Probabilities Table */}
                    <div>
                      <h5 className="font-medium mb-2">Threshold Probabilities</h5>
                      <div className="overflow-x-auto">
                        <table className="min-w-full border border-gray-200">
                          <thead className="bg-gray-50">
                            <tr>
                              <th className="px-4 py-2 text-left text-sm font-medium text-gray-700 border-b">Threshold</th>
                              <th className="px-4 py-2 text-left text-sm font-medium text-gray-700 border-b">Probability</th>
                              <th className="px-4 py-2 text-left text-sm font-medium text-gray-700 border-b">Visual</th>
                            </tr>
                          </thead>
                          <tbody>
                            {Object.entries(result.learnedPrediction.thresholds)
                              .sort(([a], [b]) => parseInt(b, 10) - parseInt(a, 10))
                              .map(([threshold, prob]) => (
                                <tr key={threshold} className="border-b">
                                  <td className="px-4 py-2 text-sm font-medium">≥ {threshold}</td>
                                  <td className="px-4 py-2 text-sm">{(prob * 100).toFixed(1)}%</td>
                                  <td className="px-4 py-2">
                                    <div className="w-full bg-gray-200 rounded-full h-2">
                                      <div
                                        className={`h-2 rounded-full ${
                                          prob >= 0.7 ? 'bg-green-500' : prob >= 0.5 ? 'bg-yellow-500' : 'bg-red-500'
                                        }`}
                                        style={{ width: `${prob * 100}%` }}
                                      />
                                    </div>
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-yellow-50 border border-yellow-200 rounded p-3">
                    <p className="text-sm text-yellow-800">
                      <strong>Warning:</strong> {result.learnedPrediction.reason || 'Learned model unavailable'}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Top Drivers */}
            <div>
              <h4 className="font-semibold mb-2">Top Drivers</h4>
              <ul className="list-disc list-inside space-y-1">
                {(result.topDrivers || []).map((driver, idx) => (
                  <li key={idx} className="text-gray-700">{driver}</li>
                ))}
              </ul>
            </div>

            {/* Patterns */}
            <div>
              <h4 className="font-semibold mb-3">Likely Patterns Triggered</h4>
              <div className="space-y-4">
                {(result.patterns || []).map((pattern) => (
                  <div key={pattern.patternKey} className="border border-gray-200 rounded p-4">
                    <div className="flex items-start justify-between mb-2">
                      <Link
                        href={`/patterns#${pattern.patternKey}`}
                        className="text-lg font-semibold text-blue-600 hover:underline"
                      >
                        {pattern.name}
                      </Link>
                      <span
                        className={`px-2 py-1 rounded text-xs ${
                          pattern.direction === 'Boost'
                            ? 'bg-green-100 text-green-800'
                            : pattern.direction === 'Penalty'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-yellow-100 text-yellow-800'
                        }`}
                      >
                        {pattern.direction} ({pattern.magnitude})
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 mb-2">Score: {pattern.score}</p>
                    {pattern.evidence.structured.length > 0 && (
                      <div className="mb-2">
                        <span className="text-sm font-medium">Structured evidence: </span>
                        <span className="text-sm text-gray-700">{pattern.evidence.structured.join(', ')}</span>
                      </div>
                    )}
                    {pattern.evidence.dossier.length > 0 && (
                      <div>
                        <span className="text-sm font-medium">Dossier evidence: </span>
                        <div className="text-sm text-gray-700 mt-1 space-y-1">
                          {(pattern.evidence?.dossier || []).map((ev, idx) => (
                            <div key={idx} className="italic bg-yellow-50 p-2 rounded">
                              {ev}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Reasoning Panel (show when USE_LEARNED_REASONING is enabled) */}
            {result.reasoningStatus?.enabled && (
              <div className="border-t pt-4">
                <h4 className="font-semibold mb-3">Why This Prediction</h4>
                
                {result.reasoningStatus.available && result.reasoning ? (
                  <div className="space-y-4">
                    {/* Summary Text */}
                    <div className="bg-blue-50 border border-blue-200 rounded p-4">
                      <p className="text-sm text-blue-900">{result.reasoning.summaryText}</p>
                    </div>

                    {/* Positive Drivers */}
                    {result.reasoning.positiveDrivers && result.reasoning.positiveDrivers.length > 0 && (
                      <div>
                        <h5 className="font-medium mb-2 text-green-700">Positive Drivers</h5>
                        <ul className="list-disc list-inside space-y-1">
                          {result.reasoning.positiveDrivers.map((driver, idx) => (
                            <li key={idx} className="text-sm text-gray-700">
                              <strong>{driver.explanation}:</strong> +{driver.contribution.toFixed(3)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Negative Drivers */}
                    {result.reasoning.negativeDrivers && result.reasoning.negativeDrivers.length > 0 && (
                      <div>
                        <h5 className="font-medium mb-2 text-red-700">Negative Drivers</h5>
                        <ul className="list-disc list-inside space-y-1">
                          {result.reasoning.negativeDrivers.map((driver, idx) => (
                            <li key={idx} className="text-sm text-gray-700">
                              <strong>{driver.explanation}:</strong> {driver.contribution.toFixed(3)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Threshold Info */}
                    <div className="text-xs text-gray-500">
                      Threshold: ≥{result.reasoning.threshold} (Probability: {(result.reasoning.probability * 100).toFixed(1)}%)
                    </div>
                  </div>
                ) : (
                  <div className="bg-yellow-50 border border-yellow-200 rounded p-3">
                    <p className="text-sm text-yellow-800">
                      <strong>Info:</strong> {result.reasoningStatus.reason || 'Reasoning unavailable'}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Counterfactuals */}
            <div>
              <h4 className="font-semibold mb-2">What Would Change My Mind</h4>
              <ul className="list-disc list-inside space-y-1">
                {(result.counterfactuals || []).map((cf, idx) => (
                  <li key={idx} className="text-gray-700">{cf}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}


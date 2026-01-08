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

type ClassifyResult = {
  patterns: PatternMatch[];
  scoreRange: {
    point: number;
    low: number;
    high: number;
  };
  topDrivers: string[];
  counterfactuals: string[];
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
      setResult(data);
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
        <h2 className="text-3xl font-bold mb-6">Movie Dossier Classifier</h2>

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

        {/* Results */}
        {result && (
          <div className="bg-white rounded-lg shadow p-6 space-y-6">
            <h3 className="text-2xl font-bold">Analysis Results</h3>

            {/* Score Range */}
            <div className="border-b pb-4">
              <h4 className="font-semibold mb-2">Predicted RT Score Range</h4>
              <div className="flex items-center gap-4">
                <div className="text-3xl font-bold text-blue-600">{result.scoreRange.point}</div>
                <div className="text-gray-600">
                  Range: {result.scoreRange.low} - {result.scoreRange.high}
                </div>
              </div>
            </div>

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


'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

type Band = {
  id: string;
  low: number;
  high: number;
  label: string;
};

type Threshold = {
  value: number;
  label: string;
};

type Movie = {
  id: string;
  title: string;
  year: number;
  posterUrl: string | null;
  genres: string[];
  runtimeMinutes: number | null;
  mpaaRating: string | null;
  directorName: string;
  directorTrackRecord: string | null;
  ipType: string;
  franchiseName: string | null;
  franchiseEntryNumber: number | null;
  basedOn: string | null;
  cinematicUniverse: string | null;
  isAnimation: boolean;
  isLiveAction: boolean;
  isFamilyFriendly: boolean;
  studio: string | null;
  budgetTier: string;
  releaseType: string;
  releaseSeason: string;
  awardsPlay: boolean;
  festivalPremiere: string | null;
  criticBaitSignals: string[];
  expectationsSummary: string;
  receptionSummary: string;
  keySignals: string[];
  bands: Band[];
  thresholds: Threshold[];
};

type Pattern = {
  id: string;
  patternKey: string;
  name: string;
  description: string;
  howToUse: string;
  typicalDirection: string;
  typicalMagnitude: string;
  examples: string[];
  counterexamples: string[];
  relatedPatterns: string[];
};

type RevealData = {
  attempt: any;
  actual_score: number;
  threshold_accuracy: number;
  threshold_correct: number;
  threshold_total: number;
  boundary_miss: number;
  threshold_results: Array<{
    threshold: number;
    predictedYes: boolean;
    actualYes: boolean;
    correct: boolean;
  }>;
  expectations_summary: string;
  reception_summary: string;
  patterns_used: Pattern[];
};

export default function GamePage() {
  const [movie, setMovie] = useState<Movie | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedBand, setSelectedBand] = useState<Band | null>(null);
  const [thresholdPredictions, setThresholdPredictions] = useState<Record<number, boolean>>({});
  const [justification, setJustification] = useState('');
  const [reveal, setReveal] = useState<RevealData | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [mode, setMode] = useState('Mixed');
  const [genre, setGenre] = useState('');

  const loadMovie = async () => {
    setLoading(true);
    setReveal(null);
    setSelectedBand(null);
    setThresholdPredictions({});
    setJustification('');
    try {
      const params = new URLSearchParams({ mode });
      if (genre) params.append('genre', genre);
      const res = await fetch(`/api/movie/next?${params}`);
      const data = await res.json();
      setMovie(data);
    } catch (error) {
      console.error('Error loading movie:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMovie();
  }, [mode, genre]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movie || !selectedBand || !justification.trim()) return;

    // Ensure all thresholds have predictions
    const allThresholdsPredicted = movie.thresholds.every(t => thresholdPredictions[t.value] !== undefined);
    if (!allThresholdsPredicted) {
      alert('Please answer all threshold questions');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/attempt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          movie_id: movie.id,
          selected_band: selectedBand,
          threshold_predictions: thresholdPredictions,
          one_sentence_justification: justification,
        }),
      });
      const data = await res.json();
      setReveal(data);
    } catch (error) {
      console.error('Error submitting attempt:', error);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-xl">Loading movie...</div>
      </div>
    );
  }

  if (!movie) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-xl">No movie found</div>
      </div>
    );
  }

  // Defensive: Ensure arrays are always defined
  const genres = Array.isArray(movie.genres) ? movie.genres : [];
  const criticBaitSignals = Array.isArray(movie.criticBaitSignals) ? movie.criticBaitSignals : [];
  const bands = Array.isArray(movie.bands) ? movie.bands : [];
  const thresholds = Array.isArray(movie.thresholds) ? movie.thresholds : [];

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <h1 className="text-2xl font-bold">RT Pattern Trainer</h1>
          <div className="space-x-4">
            <Link href="/classify" className="text-blue-600 hover:underline">
              Classify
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

      <main className="max-w-5xl mx-auto px-6 py-8">
        {/* Training Mode Selector */}
        <div className="mb-6 bg-white p-4 rounded-lg shadow">
          <label className="block mb-2 font-semibold">Training Mode:</label>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            className="border border-gray-300 rounded px-3 py-2"
          >
            <option value="Mixed">Mixed</option>
            <option value="Franchise drill">Franchise drill</option>
            <option value="Adaptation drill">Adaptation drill</option>
            <option value="Prestige drill">Prestige drill</option>
            <option value="Genre drill">Genre drill</option>
          </select>
          {mode === 'Genre drill' && (
            <input
              type="text"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              placeholder="Enter genre"
              className="mt-2 border border-gray-300 rounded px-3 py-2 w-full"
            />
          )}
        </div>

        {/* Movie Display */}
        <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
          <div className="flex gap-6">
            {/* Poster */}
            <div className="flex-shrink-0">
              {movie.posterUrl ? (
                <img
                  src={movie.posterUrl}
                  alt={movie.title}
                  className="w-48 h-72 object-cover rounded"
                />
              ) : (
                <div className="w-48 h-72 bg-gray-200 rounded flex items-center justify-center text-gray-500 text-center px-2">
                  {movie.title}
                </div>
              )}
            </div>

            {/* Movie Info */}
            <div className="flex-1">
              <h2 className="text-3xl font-bold mb-2">
                {movie.title} ({movie.year})
              </h2>
              <p className="text-gray-600 mb-4">
                Directed by {movie.directorName}
                {movie.directorTrackRecord && (
                  <span className="text-sm text-gray-500"> • {movie.directorTrackRecord}</span>
                )}
              </p>
              <div className="flex flex-wrap gap-2 mb-4">
                {genres.map((g) => (
                  <span
                    key={g}
                    className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-sm"
                  >
                    {g}
                  </span>
                ))}
              </div>

              {/* Signals */}
              <div className="mt-6 space-y-3">
                <h3 className="font-semibold text-lg">Signals:</h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <span className="font-semibold">IP Type:</span> {movie.ipType}
                  </div>
                  {movie.franchiseName && (
                    <div>
                      <span className="font-semibold">Franchise:</span> {movie.franchiseName}
                      {movie.franchiseEntryNumber && ` (#${movie.franchiseEntryNumber})`}
                    </div>
                  )}
                  {movie.basedOn && (
                    <div>
                      <span className="font-semibold">Based on:</span> {movie.basedOn}
                    </div>
                  )}
                  {movie.cinematicUniverse && (
                    <div>
                      <span className="font-semibold">Universe:</span> {movie.cinematicUniverse}
                    </div>
                  )}
                  <div>
                    <span className="font-semibold">Budget:</span> {movie.budgetTier}
                  </div>
                  <div>
                    <span className="font-semibold">Release:</span> {movie.releaseType} ({movie.releaseSeason})
                  </div>
                  {movie.studio && (
                    <div>
                      <span className="font-semibold">Studio:</span> {movie.studio}
                    </div>
                  )}
                  {movie.festivalPremiere && (
                    <div>
                      <span className="font-semibold">Festival:</span> {movie.festivalPremiere}
                    </div>
                  )}
                  {movie.awardsPlay && (
                    <div>
                      <span className="font-semibold">Awards Play:</span> Yes
                    </div>
                  )}
                  {movie.isAnimation && (
                    <div>
                      <span className="font-semibold">Type:</span> Animation
                    </div>
                  )}
                  {movie.isFamilyFriendly && (
                    <div>
                      <span className="font-semibold">Family Friendly:</span> Yes
                    </div>
                  )}
                </div>
                {criticBaitSignals.length > 0 && (
                  <div className="mt-3">
                    <span className="font-semibold">Critic Signals:</span>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {criticBaitSignals.map((s) => (
                        <span
                          key={s}
                          className="px-2 py-1 bg-purple-100 text-purple-800 rounded text-xs"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Prediction Form */}
        {!reveal && (
          <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow-lg p-6 space-y-6">
            {/* Band Selection */}
            <div>
              <label className="block mb-3 font-semibold text-lg">
                Select Most Likely Score Band:
              </label>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {bands.map((band) => (
                  <button
                    key={band.id}
                    type="button"
                    onClick={() => setSelectedBand(band)}
                    className={`p-4 border-2 rounded-lg text-center transition ${
                      selectedBand?.id === band.id
                        ? 'border-blue-600 bg-blue-50 font-bold'
                        : 'border-gray-300 hover:border-gray-400'
                    }`}
                  >
                    <div className="text-lg">{band.label}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Threshold Questions */}
            {selectedBand && thresholds.length > 0 && (
              <div>
                <label className="block mb-3 font-semibold text-lg">
                  Answer YES/NO for each threshold:
                </label>
                <div className="space-y-3">
                  {thresholds.map((threshold) => (
                    <div
                      key={threshold.value}
                      className="flex items-center justify-between p-3 border border-gray-300 rounded"
                    >
                      <span className="font-medium">{threshold.label}</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setThresholdPredictions({ ...thresholdPredictions, [threshold.value]: true })}
                          className={`px-4 py-2 rounded ${
                            thresholdPredictions[threshold.value] === true
                              ? 'bg-green-600 text-white'
                              : 'bg-gray-200 hover:bg-gray-300'
                          }`}
                        >
                          YES
                        </button>
                        <button
                          type="button"
                          onClick={() => setThresholdPredictions({ ...thresholdPredictions, [threshold.value]: false })}
                          className={`px-4 py-2 rounded ${
                            thresholdPredictions[threshold.value] === false
                              ? 'bg-red-600 text-white'
                              : 'bg-gray-200 hover:bg-gray-300'
                          }`}
                        >
                          NO
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Justification */}
            <div>
              <label className="block mb-2 font-semibold">
                One-Sentence Justification (required):
              </label>
              <textarea
                value={justification}
                onChange={(e) => setJustification(e.target.value)}
                maxLength={200}
                rows={3}
                className="border border-gray-300 rounded px-3 py-2 w-full"
                placeholder="Explain your prediction..."
                required
              />
              <div className="text-sm text-gray-500 mt-1">
                {justification.length}/200 characters
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedBand || !justification.trim() || thresholds.some(t => thresholdPredictions[t.value] === undefined)}
              className="bg-blue-600 text-white px-6 py-2 rounded hover:bg-blue-700 disabled:bg-gray-400"
            >
              {submitting ? 'Submitting...' : 'Submit Prediction'}
            </button>
          </form>
        )}

        {/* Reveal Panel */}
        {reveal && (
          <div className="bg-white rounded-lg shadow-lg p-6 space-y-6">
            <div className="border-b pb-4">
              <h3 className="text-2xl font-bold mb-4">Results</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-sm text-gray-600">Your Selected Band</div>
                  <div className="text-2xl font-bold">{selectedBand?.label}</div>
                </div>
                <div>
                  <div className="text-sm text-gray-600">Actual Score</div>
                  <div className="text-2xl font-bold">{reveal.actual_score}</div>
                </div>
                <div>
                  <div className="text-sm text-gray-600">Threshold Accuracy</div>
                  <div className={`text-2xl font-bold ${reveal.threshold_accuracy > 0.7 ? 'text-green-600' : reveal.threshold_accuracy > 0.5 ? 'text-orange-600' : 'text-red-600'}`}>
                    {reveal.threshold_correct}/{reveal.threshold_total} ({Math.round(reveal.threshold_accuracy * 100)}%)
                  </div>
                </div>
                <div>
                  <div className="text-sm text-gray-600">Boundary Miss</div>
                  <div className={`text-2xl font-bold ${reveal.boundary_miss <= 5 ? 'text-green-600' : reveal.boundary_miss <= 10 ? 'text-orange-600' : 'text-red-600'}`}>
                    {reveal.boundary_miss} points
                  </div>
                </div>
              </div>
            </div>

            {/* Threshold Results */}
            <div>
              <h4 className="font-semibold mb-3">Threshold Results:</h4>
              <div className="space-y-2">
                {(reveal.threshold_results || []).map((result) => (
                  <div
                    key={result.threshold}
                    className={`p-3 rounded ${
                      result.correct ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium">RT Score ≥ {result.threshold}?</span>
                      <div className="flex items-center gap-2">
                        <span className={result.predictedYes ? 'text-blue-600' : 'text-gray-600'}>
                          Your answer: {result.predictedYes ? 'YES' : 'NO'}
                        </span>
                        <span className="text-gray-400">•</span>
                        <span className={result.actualYes ? 'text-green-600' : 'text-gray-600'}>
                          Actual: {result.actualYes ? 'YES' : 'NO'}
                        </span>
                        <span className={`ml-2 ${result.correct ? 'text-green-600' : 'text-red-600'}`}>
                          {result.correct ? '✓' : '✗'}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Expectations:</h4>
              <p className="text-gray-700">{reveal.expectations_summary}</p>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Reception:</h4>
              <p className="text-gray-700">{reveal.reception_summary}</p>
            </div>

            {reveal.patterns_used.length > 0 && (
              <div>
                <h4 className="font-semibold mb-3">Signals That Likely Mattered:</h4>
                <div className="space-y-3">
                  {(reveal.patterns_used || []).map((pattern) => (
                    <div key={pattern.id} className="border border-gray-200 rounded p-3">
                      <div className="font-semibold text-blue-600 mb-1">
                        <Link href={`/patterns#${pattern.patternKey}`}>
                          {pattern.name}
                        </Link>
                      </div>
                      <p className="text-sm text-gray-700">{pattern.description.split('.')[0]}.</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              onClick={loadMovie}
              className="bg-blue-600 text-white px-6 py-2 rounded hover:bg-blue-700"
            >
              Next Movie
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

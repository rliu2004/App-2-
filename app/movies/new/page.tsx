'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function NewMoviePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const exampleJson = `{
  "title": "Dune: Part Two",
  "year": 2024,
  "releaseDate": "2024-03-01",
  "studio": "Warner Bros.",
  "distributionType": "Wide",
  "genres": ["Sci-Fi", "Adventure", "Drama"],
  "ipType": "Sequel",
  "franchiseId": "dune",
  "sequelNumber": 2,
  "festivalPremiere": "NONE",
  "awardsPlaySignals": true,
  "rating": "PG-13",
  "runtime": 166,
  "status": "UPCOMING"
}`;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      // Parse JSON input
      let parsed;
      try {
        parsed = JSON.parse(textInput);
      } catch (parseError: any) {
        setError(`Invalid JSON: ${parseError.message}`);
        setLoading(false);
        return;
      }

      // Validate required fields
      if (!parsed.title) {
        setError('Title is required');
        setLoading(false);
        return;
      }

      // Build payload with defaults
      const payload = {
        title: parsed.title,
        year: parsed.year || null,
        releaseDate: parsed.releaseDate || null,
        studio: parsed.studio || null,
        distributionType: parsed.distributionType || 'Wide',
        genres: Array.isArray(parsed.genres) ? parsed.genres : (parsed.genres ? [parsed.genres] : []),
        ipType: parsed.ipType || 'Original',
        franchiseId: parsed.franchiseId || null,
        sequelNumber: parsed.sequelNumber || null,
        festivalPremiere: parsed.festivalPremiere || 'NONE',
        awardsPlaySignals: parsed.awardsPlaySignals || false,
        rating: parsed.rating || null,
        runtime: parsed.runtime || null,
        status: parsed.status || 'UPCOMING',
      };

      const res = await fetch('/api/movies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorData = await res.json();
        setError(`Error: ${errorData.message || 'Failed to create movie'}`);
        setLoading(false);
        return;
      }

      const data = await res.json();
      router.push(`/movies/${data.movie.id}`);
    } catch (error: any) {
      setError(`Error: ${error.message}`);
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b border-gray-200 px-6 py-4 mb-6">
        <div className="container mx-auto flex justify-between items-center">
          <Link href="/" className="text-2xl font-bold text-blue-600 hover:text-blue-700">
            RT Tomatometer Predictor
          </Link>
          <div className="space-x-4">
            <Link href="/movies" className="text-gray-700 hover:text-blue-600 font-semibold">
              Movies
            </Link>
            <Link href="/movies/new" className="text-gray-700 hover:text-blue-600">
              New Movie
            </Link>
            <Link href="/outcomes" className="text-gray-700 hover:text-blue-600">
              Outcomes
            </Link>
            <Link href="/model" className="text-gray-700 hover:text-blue-600">
              Model
            </Link>
          </div>
        </div>
      </nav>

      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <div className="mb-6">
          <Link href="/movies" className="text-blue-600 hover:underline">
            ← Back to Movies
          </Link>
        </div>

        <h1 className="text-3xl font-bold mb-6">Create New Movie</h1>

        <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4">Instructions</h2>
          <p className="mb-4 text-gray-700">
            Paste movie information as JSON in the text box below. Only <strong>title</strong> is required. All other fields are optional and will use sensible defaults.
          </p>

          <div className="bg-gray-50 p-4 rounded mb-4">
            <h3 className="font-semibold mb-2">Required Field:</h3>
            <ul className="list-disc list-inside text-sm text-gray-700 mb-4">
              <li><code className="bg-gray-200 px-1 rounded">title</code> - Movie title (string)</li>
            </ul>

            <h3 className="font-semibold mb-2">Optional Fields:</h3>
            <ul className="list-disc list-inside text-sm text-gray-700 space-y-1">
              <li><code className="bg-gray-200 px-1 rounded">year</code> - Release year (number, e.g., 2024)</li>
              <li><code className="bg-gray-200 px-1 rounded">releaseDate</code> - Release date (string, YYYY-MM-DD format)</li>
              <li><code className="bg-gray-200 px-1 rounded">studio</code> - Production studio (string)</li>
              <li><code className="bg-gray-200 px-1 rounded">distributionType</code> - "Wide", "Limited", or "Streaming" (default: "Wide")</li>
              <li><code className="bg-gray-200 px-1 rounded">genres</code> - Array of genres (e.g., ["Action", "Drama", "Sci-Fi"])</li>
              <li><code className="bg-gray-200 px-1 rounded">ipType</code> - "Original", "Adaptation-Book", "Adaptation-Comic", "Adaptation-Game", "Adaptation-Remake", "Sequel", or "Reboot" (default: "Original")</li>
              <li><code className="bg-gray-200 px-1 rounded">franchiseId</code> - Franchise identifier if part of a series (string)</li>
              <li><code className="bg-gray-200 px-1 rounded">sequelNumber</code> - Sequel number if applicable (number)</li>
              <li><code className="bg-gray-200 px-1 rounded">festivalPremiere</code> - "NONE", "SUNDANCE", "CANNES", "VENICE", "TORONTO", "SXSW", "BERLIN", or "OTHER" (default: "NONE")</li>
              <li><code className="bg-gray-200 px-1 rounded">awardsPlaySignals</code> - Awards positioning (boolean, default: false)</li>
              <li><code className="bg-gray-200 px-1 rounded">rating</code> - MPAA rating (string, e.g., "PG-13", "R", "PG")</li>
              <li><code className="bg-gray-200 px-1 rounded">runtime</code> - Runtime in minutes (number)</li>
              <li><code className="bg-gray-200 px-1 rounded">status</code> - "HISTORICAL", "UPCOMING", or "RELEASED_LABELED" (default: "UPCOMING")</li>
            </ul>
          </div>

          <div className="bg-blue-50 border border-blue-200 p-4 rounded">
            <h3 className="font-semibold mb-2 text-blue-900">Example JSON:</h3>
            <pre className="text-xs text-gray-800 overflow-x-auto whitespace-pre-wrap font-mono">
              {exampleJson}
            </pre>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block mb-2 font-semibold text-lg">Movie Information (JSON)</label>
            <textarea
              value={textInput}
              onChange={(e) => {
                setTextInput(e.target.value);
                setError(null);
              }}
              placeholder={exampleJson}
              className="w-full border border-gray-300 rounded-lg px-4 py-3 font-mono text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              rows={20}
              required
            />
            {error && (
              <div className="mt-2 p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm">
                {error}
              </div>
            )}
          </div>

          <div className="flex gap-4">
            <button
              type="submit"
              disabled={loading || !textInput.trim()}
              className="bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed font-semibold"
            >
              {loading ? 'Creating Movie...' : 'Create Movie'}
            </button>
            <button
              type="button"
              onClick={() => {
                setTextInput(exampleJson);
                setError(null);
              }}
              className="bg-gray-200 text-gray-800 px-6 py-3 rounded-lg hover:bg-gray-300"
            >
              Load Example
            </button>
            <button
              type="button"
              onClick={() => router.back()}
              className="bg-gray-300 text-gray-800 px-6 py-3 rounded-lg hover:bg-gray-400"
            >
              Cancel
            </button>
          </div>
        </form>

        <div className="mt-6 p-4 bg-yellow-50 border border-yellow-200 rounded">
          <h3 className="font-semibold mb-2 text-yellow-900">💡 Tips:</h3>
          <ul className="list-disc list-inside text-sm text-yellow-800 space-y-1">
            <li>You can copy JSON from any source and paste it here</li>
            <li>JSON must be valid - check for commas, quotes, and brackets</li>
            <li>Only include fields you have - missing optional fields will use defaults</li>
            <li>For historical movies, set <code className="bg-yellow-100 px-1 rounded">status: "HISTORICAL"</code> and add the outcome later</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

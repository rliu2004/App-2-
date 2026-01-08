'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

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

export default function PatternsPage() {
  const [patterns, setPatterns] = useState<Pattern[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedPattern, setSelectedPattern] = useState<Pattern | null>(null);

  useEffect(() => {
    loadPatterns();
  }, [search]);

  const loadPatterns = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      const res = await fetch(`/api/patterns?${params}`);
      const data = await res.json();
      setPatterns(data);
    } catch (error) {
      console.error('Error loading patterns:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Check for hash in URL for direct pattern links
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.slice(1);
      if (hash && patterns.length > 0) {
        const pattern = patterns.find((p) => p.patternKey === hash);
        if (pattern) {
          setSelectedPattern(pattern);
        }
      }
    }
  }, [patterns]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-xl">Loading patterns...</div>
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
            <Link href="/stats" className="text-blue-600 hover:underline">
              Stats
            </Link>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-6 py-8">
        <h2 className="text-3xl font-bold mb-6">Pattern Library</h2>

        {/* Search */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search patterns..."
            className="border border-gray-300 rounded px-4 py-2 w-full"
          />
        </div>

        {/* Patterns Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {(patterns || []).map((pattern) => (
            <div
              key={pattern.id}
              className="bg-white rounded-lg shadow p-6 cursor-pointer hover:shadow-lg transition"
              onClick={() => setSelectedPattern(pattern)}
            >
              <div className="flex items-start justify-between mb-2">
                <h3 className="text-lg font-bold">{pattern.name}</h3>
                <span
                  className={`px-2 py-1 rounded text-xs ${
                    pattern.typicalDirection === 'Boost'
                      ? 'bg-green-100 text-green-800'
                      : pattern.typicalDirection === 'Penalty'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-yellow-100 text-yellow-800'
                  }`}
                >
                  {pattern.typicalDirection}
                </span>
              </div>
              <p className="text-sm text-gray-600 mb-3 line-clamp-3">{pattern.description}</p>
              <div className="text-xs text-gray-500">
                Magnitude: {pattern.typicalMagnitude}
              </div>
            </div>
          ))}
        </div>

        {patterns.length === 0 && (
          <div className="bg-white rounded-lg shadow p-6 text-center text-gray-500">
            No patterns found matching your search.
          </div>
        )}

        {/* Pattern Detail Modal */}
        {selectedPattern && (
          <div
            className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
            onClick={() => setSelectedPattern(null)}
          >
            <div
              className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-6">
                <div className="flex items-start justify-between mb-4">
                  <h3 className="text-2xl font-bold">{selectedPattern.name}</h3>
                  <button
                    onClick={() => setSelectedPattern(null)}
                    className="text-gray-500 hover:text-gray-700"
                  >
                    ✕
                  </button>
                </div>

                <div className="mb-4">
                  <span
                    className={`px-3 py-1 rounded ${
                      selectedPattern.typicalDirection === 'Boost'
                        ? 'bg-green-100 text-green-800'
                        : selectedPattern.typicalDirection === 'Penalty'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-yellow-100 text-yellow-800'
                    }`}
                  >
                    {selectedPattern.typicalDirection}
                  </span>
                  <span className="ml-3 text-gray-600">
                    Typical Magnitude: {selectedPattern.typicalMagnitude}
                  </span>
                </div>

                <div className="mb-4">
                  <h4 className="font-semibold mb-2">Description</h4>
                  <p className="text-gray-700 whitespace-pre-line">{selectedPattern.description}</p>
                </div>

                <div className="mb-4">
                  <h4 className="font-semibold mb-2">How to Use</h4>
                  <p className="text-gray-700 whitespace-pre-line">{selectedPattern.howToUse}</p>
                </div>

                {selectedPattern.examples.length > 0 && (
                  <div className="mb-4">
                    <h4 className="font-semibold mb-2">Examples</h4>
                    <ul className="list-disc list-inside text-gray-700">
                      {(selectedPattern.examples || []).map((example, idx) => (
                        <li key={idx}>{example}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {selectedPattern.counterexamples.length > 0 && (
                  <div className="mb-4">
                    <h4 className="font-semibold mb-2">Counterexamples</h4>
                    <ul className="list-disc list-inside text-gray-700">
                      {(selectedPattern.counterexamples || []).map((counterexample, idx) => (
                        <li key={idx}>{counterexample}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {selectedPattern.relatedPatterns.length > 0 && (
                  <div>
                    <h4 className="font-semibold mb-2">Related Patterns</h4>
                    <div className="flex flex-wrap gap-2">
                      {(selectedPattern.relatedPatterns || []).map((relatedKey) => {
                        const related = patterns.find((p) => p.patternKey === relatedKey);
                        if (!related) return null;
                        return (
                          <button
                            key={relatedKey}
                            onClick={() => setSelectedPattern(related)}
                            className="px-3 py-1 bg-blue-100 text-blue-800 rounded text-sm hover:bg-blue-200"
                          >
                            {related.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}


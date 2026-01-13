'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function HomePage() {
  const router = useRouter();

  // Auto-redirect to movies page after a short delay
  useEffect(() => {
    const timer = setTimeout(() => {
      router.push('/movies');
    }, 2000);
    return () => clearTimeout(timer);
  }, [router]);

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="max-w-2xl mx-auto px-6 py-12 text-center">
        <h1 className="text-4xl font-bold mb-4">Rotten Tomatoes Tomatometer Predictor</h1>
        <p className="text-xl text-gray-600 mb-8">
          Data-driven band prediction for upcoming movies using ML models
        </p>

        <div className="space-y-4 mb-8">
          <div className="bg-white p-6 rounded-lg shadow">
            <h2 className="text-2xl font-semibold mb-4">Quick Navigation</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Link
                href="/movies"
                className="block bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition"
              >
                Movies
              </Link>
              <Link
                href="/movies/new"
                className="block bg-green-600 text-white px-6 py-3 rounded-lg hover:bg-green-700 transition"
              >
                New Movie
              </Link>
              <Link
                href="/outcomes"
                className="block bg-purple-600 text-white px-6 py-3 rounded-lg hover:bg-purple-700 transition"
              >
                Add Outcome
              </Link>
              <Link
                href="/model"
                className="block bg-orange-600 text-white px-6 py-3 rounded-lg hover:bg-orange-700 transition"
              >
                Model Runs
              </Link>
            </div>
          </div>
        </div>

        <p className="text-gray-500">
          Redirecting to <Link href="/movies" className="text-blue-600 hover:underline">/movies</Link>...
        </p>

        <div className="mt-8 bg-white p-6 rounded-lg shadow text-left">
          <h3 className="font-semibold mb-2">Features:</h3>
          <ul className="list-disc list-inside space-y-1 text-gray-700">
            <li>Create and manage upcoming movies</li>
            <li>Add dossiers and structured tags</li>
            <li>Run ML predictions with calibrated probabilities</li>
            <li>View interpretable "why" (top drivers and feature contributions)</li>
            <li>Track outcomes and retrain models</li>
            <li>Manage model runs and activate trained models</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

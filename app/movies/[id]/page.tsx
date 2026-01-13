'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';

type Movie = {
  id: string;
  title: string;
  releaseDate: string | null;
  status: string;
  studio: string | null;
  distributionType: string | null;
  genres: string[];
  ipType: string;
  franchiseId: string | null;
  sequelNumber: number | null;
  festivalPremiere: string | null;
  awardsPlaySignals: boolean;
  rating: string | null;
  runtime: number | null;
  outcomes: Array<{ id: string; tomatometer: number; isFinal: boolean; snapshotDate: string }>;
  movieTags: Array<{ tag: { key: string; name: string }; value: string }>;
  dossiers: Array<{ id: string; rawText: string; capturedAt: string }>;
};

type Prediction = {
  thresholds: { [key: number]: number };
  band_probs: {
    '<60': number;
    '60-69': number;
    '70-79': number;
    '80-89': number;
    '>=90': number;
  };
  top_drivers: Array<{ label: string; direction: string; contribution: number; feature_key: string }>;
};

export default function MovieDetailPage() {
  const params = useParams();
  const router = useRouter();
  const movieId = params.id as string;
  const [movie, setMovie] = useState<Movie | null>(null);
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [loading, setLoading] = useState(true);
  const [predicting, setPredicting] = useState(false);

  useEffect(() => {
    fetchMovie();
  }, [movieId]);

  async function fetchMovie() {
    setLoading(true);
    try {
      const res = await fetch(`/api/movies/${movieId}`);
      if (!res.ok) {
        throw new Error('Movie not found');
      }
      const data = await res.json();
      setMovie(data.movie);
    } catch (error) {
      console.error('Error fetching movie:', error);
      alert('Error loading movie');
    } finally {
      setLoading(false);
    }
  }

  async function runPrediction() {
    setPredicting(true);
    try {
      const res = await fetch('/api/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ movieId }),
      });

      if (!res.ok) {
        const error = await res.json();
        alert(`Error: ${error.message || 'Failed to run prediction'}`);
        return;
      }

      const data = await res.json();
      setPrediction(data);
    } catch (error: any) {
      alert(`Error: ${error.message}`);
    } finally {
      setPredicting(false);
    }
  }

  if (loading) {
    return <div className="container mx-auto px-4 py-8">Loading...</div>;
  }

  if (!movie) {
    return <div className="container mx-auto px-4 py-8">Movie not found</div>;
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-6">
        <Link href="/movies" className="text-blue-600 hover:underline">
          ← Back to Movies
        </Link>
      </div>

      <div className="mb-6">
        <h1 className="text-3xl font-bold mb-2">{movie.title}</h1>
        <p className="text-gray-600">Status: {movie.status}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <div className="border p-4 rounded">
          <h2 className="text-xl font-semibold mb-4">Movie Details</h2>
          <dl className="space-y-2">
            <div>
              <dt className="font-semibold">Release Date:</dt>
              <dd>{movie.releaseDate ? new Date(movie.releaseDate).toLocaleDateString() : '-'}</dd>
            </div>
            <div>
              <dt className="font-semibold">Studio:</dt>
              <dd>{movie.studio || '-'}</dd>
            </div>
            <div>
              <dt className="font-semibold">Distribution:</dt>
              <dd>{movie.distributionType || '-'}</dd>
            </div>
            <div>
              <dt className="font-semibold">Genres:</dt>
              <dd>{movie.genres?.join(', ') || '-'}</dd>
            </div>
            <div>
              <dt className="font-semibold">IP Type:</dt>
              <dd>{movie.ipType}</dd>
            </div>
            <div>
              <dt className="font-semibold">Festival Premiere:</dt>
              <dd>{movie.festivalPremiere || 'None'}</dd>
            </div>
            <div>
              <dt className="font-semibold">Awards Play:</dt>
              <dd>{movie.awardsPlaySignals ? 'Yes' : 'No'}</dd>
            </div>
          </dl>
        </div>

        <div className="border p-4 rounded">
          <h2 className="text-xl font-semibold mb-4">Outcomes</h2>
          {movie.outcomes && movie.outcomes.length > 0 ? (
            <div className="space-y-2">
              {movie.outcomes.map((outcome) => (
                <div key={outcome.id} className="flex justify-between">
                  <span>Tomatometer: <strong>{outcome.tomatometer}%</strong></span>
                  <span className="text-sm text-gray-600">
                    {new Date(outcome.snapshotDate).toLocaleDateString()}
                    {outcome.isFinal && ' (Final)'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-600">No outcomes yet</p>
          )}
          <Link
            href={`/outcomes?movieId=${movieId}`}
            className="mt-4 inline-block bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
          >
            Add Outcome
          </Link>
        </div>
      </div>

      <div className="border p-4 rounded mb-6">
        <h2 className="text-xl font-semibold mb-4">Prediction</h2>
        {movie.status === 'UPCOMING' ? (
          <div>
            <button
              onClick={runPrediction}
              disabled={predicting}
              className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 disabled:opacity-50 mb-4"
            >
              {predicting ? 'Predicting...' : 'Run Prediction'}
            </button>
            {prediction && (
              <div className="mt-4 space-y-4">
                <div>
                  <h3 className="font-semibold mb-2">Threshold Probabilities</h3>
                  <div className="space-y-1">
                    {Object.entries(prediction.thresholds).map(([thresh, prob]) => (
                      <div key={thresh} className="flex justify-between">
                        <span>P(Tomatometer ≥ {thresh}):</span>
                        <span className="font-semibold">{(prob * 100).toFixed(1)}%</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="font-semibold mb-2">Band Probabilities</h3>
                  <div className="space-y-1">
                    {Object.entries(prediction.band_probs).map(([band, prob]) => (
                      <div key={band} className="flex justify-between">
                        <span>{band}:</span>
                        <span className="font-semibold">{(prob * 100).toFixed(1)}%</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="font-semibold mb-2">Top Drivers</h3>
                  <div className="space-y-1">
                    {prediction.top_drivers.slice(0, 5).map((driver, i) => (
                      <div key={i} className="flex justify-between">
                        <span className={driver.direction === 'positive' ? 'text-green-600' : 'text-red-600'}>
                          {driver.label} ({driver.direction})
                        </span>
                        <span className="font-semibold">
                          {driver.contribution > 0 ? '+' : ''}
                          {driver.contribution.toFixed(3)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="text-gray-600">Predictions are only available for upcoming movies.</p>
        )}
      </div>

      <div className="border p-4 rounded mb-6">
        <h2 className="text-xl font-semibold mb-4">Tags</h2>
        {movie.movieTags && movie.movieTags.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {movie.movieTags.map((mt) => (
              <span
                key={mt.tag.key}
                className="bg-gray-200 px-3 py-1 rounded text-sm"
              >
                {mt.tag.name}: {mt.value}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-gray-600">No tags yet</p>
        )}
      </div>

      {movie.dossiers && movie.dossiers.length > 0 && (
        <div className="border p-4 rounded">
          <h2 className="text-xl font-semibold mb-4">Dossier</h2>
          <div className="space-y-4">
            {movie.dossiers.map((dossier) => (
              <div key={dossier.id} className="bg-gray-50 p-4 rounded">
                <p className="text-sm text-gray-600 mb-2">
                  Captured: {new Date(dossier.capturedAt).toLocaleString()}
                </p>
                <p className="whitespace-pre-wrap">{dossier.rawText}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}


'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type Movie = {
  id: string;
  title: string;
  releaseDate: string | null;
  status: string;
  studio: string | null;
  genres: string[];
  outcomes?: Array<{ tomatometer: number; isFinal: boolean }>;
};

export default function MoviesPage() {
  const [movies, setMovies] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>('all');

  useEffect(() => {
    fetchMovies();
  }, [filter]);

  async function fetchMovies() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter !== 'all') {
        params.set('status', filter);
      }
      const res = await fetch(`/api/movies?${params}`);
      const data = await res.json();
      const moviesData = data.movies.map((m: any) => ({
        ...m,
        genres: typeof m.genres === 'string' ? JSON.parse(m.genres) : m.genres,
      }));
      setMovies(moviesData);
    } catch (error) {
      console.error('Error fetching movies:', error);
    } finally {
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

      <div className="container mx-auto px-4 py-8">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold">Movies</h1>
          <Link
            href="/movies/new"
            className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
          >
            New Movie
          </Link>
        </div>

      <div className="mb-4">
        <label className="mr-4">Filter:</label>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="border px-3 py-1 rounded"
        >
          <option value="all">All</option>
          <option value="HISTORICAL">Historical</option>
          <option value="UPCOMING">Upcoming</option>
          <option value="RELEASED_LABELED">Released (Labeled)</option>
        </select>
      </div>

      {loading ? (
        <p>Loading...</p>
      ) : (
        <div className="space-y-4">
          {movies.length === 0 ? (
            <p>No movies found.</p>
          ) : (
            <table className="w-full border-collapse border">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border p-2 text-left">Title</th>
                  <th className="border p-2 text-left">Release Date</th>
                  <th className="border p-2 text-left">Studio</th>
                  <th className="border p-2 text-left">Genres</th>
                  <th className="border p-2 text-left">Status</th>
                  <th className="border p-2 text-left">Tomatometer</th>
                  <th className="border p-2 text-left">Actions</th>
                </tr>
              </thead>
              <tbody>
                {movies.map((movie) => (
                  <tr key={movie.id}>
                    <td className="border p-2">
                      <Link href={`/movies/${movie.id}`} className="text-blue-600 hover:underline">
                        {movie.title}
                      </Link>
                    </td>
                    <td className="border p-2">
                      {movie.releaseDate ? new Date(movie.releaseDate).toLocaleDateString() : '-'}
                    </td>
                    <td className="border p-2">{movie.studio || '-'}</td>
                    <td className="border p-2">{movie.genres?.join(', ') || '-'}</td>
                    <td className="border p-2">{movie.status}</td>
                    <td className="border p-2">
                      {movie.outcomes?.[0]?.tomatometer !== undefined
                        ? `${movie.outcomes[0].tomatometer}%`
                        : '-'}
                    </td>
                    <td className="border p-2">
                      <Link
                        href={`/movies/${movie.id}`}
                        className="text-blue-600 hover:underline text-sm"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      </div>
    </div>
  );
}


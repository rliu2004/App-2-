'use client';

import { useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';

export default function OutcomesPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const movieId = searchParams.get('movieId') || '';
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    movieId,
    tomatometer: '',
    isFinal: false,
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      const payload = {
        tomatometer: parseInt(formData.tomatometer),
        isFinal: formData.isFinal,
      };

      if (!movieId) {
        alert('Movie ID is required');
        return;
      }

      const res = await fetch(`/api/movies/${movieId}/outcome`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const error = await res.json();
        alert(`Error: ${error.message || 'Failed to create outcome'}`);
        return;
      }

      router.push(`/movies/${movieId}`);
    } catch (error: any) {
      alert(`Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-6">
        <Link href="/movies" className="text-blue-600 hover:underline">
          ← Back to Movies
        </Link>
      </div>

      <h1 className="text-3xl font-bold mb-6">Add Outcome</h1>

      <form onSubmit={handleSubmit} className="max-w-md space-y-4">
        <div>
          <label className="block mb-1 font-semibold">Movie ID *</label>
          <input
            type="text"
            required
            value={formData.movieId}
            onChange={(e) => setFormData({ ...formData, movieId: e.target.value })}
            className="w-full border px-3 py-2 rounded"
            placeholder="Enter movie ID"
          />
        </div>

        <div>
          <label className="block mb-1 font-semibold">Tomatometer (0-100) *</label>
          <input
            type="number"
            required
            min="0"
            max="100"
            value={formData.tomatometer}
            onChange={(e) => setFormData({ ...formData, tomatometer: e.target.value })}
            className="w-full border px-3 py-2 rounded"
          />
        </div>

        <div>
          <label className="block mb-1 font-semibold">
            <input
              type="checkbox"
              checked={formData.isFinal}
              onChange={(e) => setFormData({ ...formData, isFinal: e.target.checked })}
              className="mr-2"
            />
            Is Final
          </label>
        </div>

        <div className="flex gap-4">
          <button
            type="submit"
            disabled={loading}
            className="bg-blue-600 text-white px-6 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Creating...' : 'Create Outcome'}
          </button>
          <button
            type="button"
            onClick={() => router.back()}
            className="bg-gray-300 text-gray-800 px-6 py-2 rounded hover:bg-gray-400"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}


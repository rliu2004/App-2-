'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type ModelRun = {
  id: string;
  createdAt: string;
  datasetSize: number;
  featureVersion: string;
  artifactPaths: string[];
  metricsJson: any;
  isActive: boolean;
};

export default function ModelPage() {
  const [runs, setRuns] = useState<ModelRun[]>([]);
  const [activeModel, setActiveModel] = useState<ModelRun | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchRuns();
    fetchActiveModel();
  }, []);

  async function fetchRuns() {
    try {
      const res = await fetch('/api/model/runs');
      const data = await res.json();
      setRuns(data.runs || []);
    } catch (error) {
      console.error('Error fetching model runs:', error);
    } finally {
      setLoading(false);
    }
  }

  async function fetchActiveModel() {
    try {
      const res = await fetch('/api/model/active');
      if (res.ok) {
        const data = await res.json();
        setActiveModel(data.model);
      }
    } catch (error) {
      console.error('Error fetching active model:', error);
    }
  }

  async function activateModel(runId: string) {
    try {
      const res = await fetch('/api/model/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelRunId: runId }),
      });

      if (!res.ok) {
        const error = await res.json();
        alert(`Error: ${error.message || 'Failed to activate model'}`);
        return;
      }

      fetchRuns();
      fetchActiveModel();
      alert('Model activated successfully');
    } catch (error: any) {
      alert(`Error: ${error.message}`);
    }
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-6">
        <Link href="/movies" className="text-blue-600 hover:underline">
          ← Back to Movies
        </Link>
      </div>

      <h1 className="text-3xl font-bold mb-6">Model Runs</h1>

      {activeModel && (
        <div className="bg-green-50 border border-green-200 p-4 rounded mb-6">
          <h2 className="text-xl font-semibold mb-2">Active Model</h2>
          <p>Dataset Size: {activeModel.datasetSize}</p>
          <p>Feature Version: {activeModel.featureVersion}</p>
          <p>Created: {new Date(activeModel.createdAt).toLocaleString()}</p>
        </div>
      )}

      {loading ? (
        <p>Loading...</p>
      ) : (
        <div className="space-y-4">
          {runs.length === 0 ? (
            <p>No model runs found. Train a model first.</p>
          ) : (
            <table className="w-full border-collapse border">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border p-2 text-left">Created</th>
                  <th className="border p-2 text-left">Dataset Size</th>
                  <th className="border p-2 text-left">Feature Version</th>
                  <th className="border p-2 text-left">Status</th>
                  <th className="border p-2 text-left">Actions</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run) => (
                  <tr key={run.id}>
                    <td className="border p-2">
                      {new Date(run.createdAt).toLocaleString()}
                    </td>
                    <td className="border p-2">{run.datasetSize}</td>
                    <td className="border p-2">{run.featureVersion}</td>
                    <td className="border p-2">
                      {run.isActive ? (
                        <span className="text-green-600 font-semibold">Active</span>
                      ) : (
                        <span className="text-gray-600">Inactive</span>
                      )}
                    </td>
                    <td className="border p-2">
                      {!run.isActive && (
                        <button
                          onClick={() => activateModel(run.id)}
                          className="bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700 text-sm"
                        >
                          Activate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <div className="mt-6 p-4 bg-gray-50 rounded">
        <h2 className="text-lg font-semibold mb-2">Training Instructions</h2>
        <ol className="list-decimal list-inside space-y-1 text-sm">
          <li>Build dataset: <code className="bg-gray-200 px-1 rounded">npx tsx ml/build_dataset_v2.ts</code></li>
          <li>Train model: <code className="bg-gray-200 px-1 rounded">python ml/train_v2.py</code></li>
          <li>Create model run entry in database (use script or manual entry)</li>
          <li>Activate model run using the "Activate" button above</li>
        </ol>
      </div>
    </div>
  );
}


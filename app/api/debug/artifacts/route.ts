import { NextResponse } from 'next/server';
import * as path from 'path';
import * as fs from 'fs';

export async function GET() {
  // Only allow in development
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'Not available in production' }, { status: 403 });
  }

  const cwd = process.cwd();
  const expectedModelPath = path.join(cwd, 'ml', 'artifacts', 'model_thresholds_v1.json');
  const expectedWeightsPath = path.join(cwd, 'ml', 'artifacts', 'weights_report_v1.json');
  const expectedDatasetPath = path.join(cwd, 'ml', 'artifacts', 'dataset_v1.json');

  const artifactsDir = path.join(cwd, 'ml', 'artifacts');

  // Check if artifacts directory exists
  const artifactsDirExists = fs.existsSync(artifactsDir);

  // List all files in artifacts directory if it exists
  let artifactsDirContents: string[] = [];
  if (artifactsDirExists) {
    try {
      artifactsDirContents = fs.readdirSync(artifactsDir);
    } catch (e) {
      // Ignore read errors
    }
  }

  return NextResponse.json({
    process_cwd: cwd,
    artifacts_dir: artifactsDir,
    artifacts_dir_exists: artifactsDirExists,
    artifacts_dir_contents: artifactsDirContents,
    expected_paths: {
      model_thresholds: {
        path: expectedModelPath,
        exists: fs.existsSync(expectedModelPath),
        absolute: path.resolve(expectedModelPath),
      },
      weights_report: {
        path: expectedWeightsPath,
        exists: fs.existsSync(expectedWeightsPath),
        absolute: path.resolve(expectedWeightsPath),
      },
      dataset: {
        path: expectedDatasetPath,
        exists: fs.existsSync(expectedDatasetPath),
        absolute: path.resolve(expectedDatasetPath),
      },
    },
  });
}


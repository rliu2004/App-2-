/**
 * Script to create a ModelRun entry in the database after training.
 * Usage: npx tsx scripts/create_model_run.ts
 */

import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

async function main() {
  const artifactPath = path.join(process.cwd(), 'ml', 'artifacts', 'model_v2.json');
  
  if (!fs.existsSync(artifactPath)) {
    console.error(`Model artifact not found at ${artifactPath}`);
    console.error('Train model first: python ml/train_v2.py');
    process.exit(1);
  }

  // Load artifact to get metrics
  const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf-8'));
  
  const datasetPath = path.join(process.cwd(), 'ml', 'artifacts', 'dataset_v2.json');
  if (!fs.existsSync(datasetPath)) {
    console.error(`Dataset not found at ${datasetPath}`);
    console.error('Build dataset first: npx tsx ml/build_dataset_v2.ts');
    process.exit(1);
  }

  const dataset = JSON.parse(fs.readFileSync(datasetPath, 'utf-8'));
  const datasetSize = dataset.dataset_size || dataset.rows?.length || 0;

  // Create model run
  const modelRun = await prisma.modelRun.create({
    data: {
      datasetSize,
      featureVersion: artifact.version || 'v2',
      artifactPaths: JSON.stringify(['ml/artifacts/model_v2.json']),
      metricsJson: JSON.stringify(artifact.metrics || {}),
      isActive: false, // Set to true manually or via API
    },
  });

  console.log(`Model run created: ${modelRun.id}`);
  console.log(`Dataset size: ${datasetSize}`);
  console.log(`Feature version: ${modelRun.featureVersion}`);
  console.log(`\nTo activate this model run:`);
  console.log(`1. Go to /model page`);
  console.log(`2. Click "Activate" on this run`);
  console.log(`OR use API: POST /api/model/runs with body: { "modelRunId": "${modelRun.id}" }`);
}

main()
  .catch((e) => {
    console.error('Error creating model run:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });


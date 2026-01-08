// Generate bands and thresholds for a movie based on its actual score
// This creates a deterministic band set without leaking the actual score

export type Band = {
  id: string;
  low: number;
  high: number;
  label: string;
};

export type Threshold = {
  value: number;
  label: string;
};

export function generateBandsAndThresholds(actualScore: number): {
  bands: Band[];
  thresholds: Threshold[];
} {
  // Generate bands centered around actual score, but without revealing it
  // Create 5-6 bands that cover a range of ±20 points from actual
  
  const center = actualScore;
  const range = 20;
  const minBound = Math.max(0, center - range);
  const maxBound = Math.min(100, center + range);

  // Create bands: ensure we have boundaries at key points
  const bandBoundaries: number[] = [];
  
  // Start from a rounded-down boundary below center
  const startBand = Math.max(0, Math.floor((center - range) / 10) * 10);
  
  // Generate bands every 10-15 points
  for (let i = startBand; i <= maxBound + 10; i += 10) {
    if (i >= 0 && i <= 100) {
      bandBoundaries.push(i);
    }
  }
  
  // Add some granularity around the center (without revealing exact center)
  const centerRounded = Math.floor(center / 5) * 5;
  [centerRounded - 10, centerRounded - 5, centerRounded, centerRounded + 5, centerRounded + 10].forEach(b => {
    if (b >= minBound && b <= maxBound && !bandBoundaries.includes(b)) {
      bandBoundaries.push(b);
    }
  });

  // Sort and dedupe
  bandBoundaries.sort((a, b) => a - b);
  const unique = Array.from(new Set(bandBoundaries));

  // Create bands
  const bands: Band[] = [];
  for (let i = 0; i < unique.length - 1; i++) {
    const low = unique[i];
    const high = unique[i + 1] === 100 ? 100 : unique[i + 1] - 1;
    bands.push({
      id: `band-${low}-${high}`,
      low,
      high,
      label: `${low}-${high}`,
    });
  }

  // Generate thresholds (YES/NO questions)
  // Use band boundaries plus some key score thresholds
  const thresholds: Threshold[] = [];
  
  // Add thresholds at band boundaries near center
  const relevantBoundaries = unique.filter(b => b >= minBound && b <= maxBound);
  relevantBoundaries.forEach(boundary => {
    // Ensure threshold is within valid range
    const clampedBoundary = Math.max(1, Math.min(99, boundary));
    if (clampedBoundary > 0 && clampedBoundary < 100) {
      thresholds.push({
        value: clampedBoundary,
        label: `RT Score ≥ ${clampedBoundary}?`,
      });
    }
  });

  // Add some standard thresholds if they're in range
  [70, 75, 80, 85, 90, 95].forEach(t => {
    const clamped = Math.max(1, Math.min(99, t));
    if (clamped >= minBound && clamped <= maxBound && !thresholds.find(th => th.value === clamped)) {
      thresholds.push({
        value: clamped,
        label: `RT Score ≥ ${clamped}?`,
      });
    }
  });

  // Sort thresholds and ensure they're within 0-100
  thresholds.sort((a, b) => b.value - a.value);
  const validThresholds = thresholds.filter(t => t.value >= 1 && t.value <= 99);

  // Ensure bands are valid
  const validBands = bands.filter(b => b.low >= 0 && b.high <= 100 && b.low <= b.high);

  // Limit to 5-7 thresholds
  return {
    bands: validBands.slice(0, 6),
    thresholds: validThresholds.slice(0, 7),
  };
}


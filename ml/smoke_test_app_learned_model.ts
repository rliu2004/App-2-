/**
 * Module 5: Smoke Test for Learned Model Integration
 * 
 * Tests the /api/classify endpoint with learned model integration.
 * Verifies:
 * - learnedPrediction absent when flag is off
 * - learnedPrediction.enabled=true when flag is on
 * - learnedPrediction.available=false when artifact missing
 * - learnedPrediction.available=true when artifact present
 * - threshold probabilities are monotonic after processing
 */

import * as http from 'http';

const API_URL = process.env.API_URL || 'http://localhost:3000';
const USE_LEARNED_MODEL = process.env.USE_LEARNED_MODEL === 'true';

// Test payload (structured fields only, no dossier text)
const TEST_PAYLOAD = {
  structured_fields: {
    genres: ['Animation', 'Family'],
    ip_type: 'Original',
    studio: 'Disney',
    budget_tier: 'High',
    release_type: 'Theatrical',
    release_season: 'Summer',
    awards_play: 'no',
    franchise_name: null,
    entry_number: null,
  },
};

/**
 * Make HTTP POST request
 */
function makeRequest(
  url: string,
  data: any,
  headers: Record<string, string> = {}
): Promise<{ statusCode: number; body: any }> {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const postData = JSON.stringify(data);

    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port || (urlObj.protocol === 'https:' ? 443 : 80),
      path: urlObj.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData),
        ...headers,
      },
    };

    const req = http.request(options, (res) => {
      let body = '';

      res.on('data', (chunk) => {
        body += chunk;
      });

      res.on('end', () => {
        try {
          const parsedBody = JSON.parse(body);
          resolve({ statusCode: res.statusCode || 200, body: parsedBody });
        } catch (e) {
          resolve({ statusCode: res.statusCode || 200, body: body });
        }
      });
    });

    req.on('error', (e) => {
      reject(e);
    });

    req.write(postData);
    req.end();
  });
}

/**
 * Check if probabilities are monotonic: P(>=90) <= P(>=80) <= ... <= P(>=50)
 */
function checkMonotonicity(thresholds: Record<string, number>): boolean {
  const sortedThresholds = Object.keys(thresholds)
    .map((t) => parseInt(t, 10))
    .sort((a, b) => b - a); // Highest to lowest

  for (let i = 0; i < sortedThresholds.length - 1; i++) {
    const higher = sortedThresholds[i];
    const lower = sortedThresholds[i + 1];
    const probHigher = thresholds[String(higher)];
    const probLower = thresholds[String(lower)];

    if (probHigher > probLower) {
      console.error(
        `Monotonicity violation: P(>=${higher}) = ${probHigher.toFixed(4)} > P(>=${lower}) = ${probLower.toFixed(4)}`
      );
      return false;
    }
  }

  return true;
}

/**
 * Run smoke test
 */
async function runSmokeTest() {
  console.log('='.repeat(60));
  console.log('Module 5: Learned Model Smoke Test');
  console.log('='.repeat(60));
  console.log(`API URL: ${API_URL}`);
  console.log(`USE_LEARNED_MODEL: ${USE_LEARNED_MODEL}`);
  console.log('');

  let allTestsPassed = true;

  try {
    // Test 1: Call API with current flag setting
    console.log('Test 1: Calling /api/classify endpoint...');
    const response = await makeRequest(`${API_URL}/api/classify`, TEST_PAYLOAD);

    if (response.statusCode !== 200) {
      console.error(`❌ API returned status ${response.statusCode}`);
      console.error(`Response: ${JSON.stringify(response.body, null, 2)}`);
      allTestsPassed = false;
      return;
    }

    console.log('✅ API call successful');
    console.log('');

    // Test 2: Check learnedPrediction field presence
    console.log('Test 2: Checking learnedPrediction field...');
    if (USE_LEARNED_MODEL) {
      if (!('learnedPrediction' in response.body)) {
        console.error('❌ learnedPrediction field missing when flag is ON');
        allTestsPassed = false;
      } else {
        console.log('✅ learnedPrediction field present');
        const learned = response.body.learnedPrediction;

        // Test 3: Check enabled flag
        console.log('Test 3: Checking learnedPrediction.enabled...');
        if (learned.enabled !== true) {
          console.error(`❌ learnedPrediction.enabled should be true, got ${learned.enabled}`);
          allTestsPassed = false;
        } else {
          console.log('✅ learnedPrediction.enabled = true');
        }

        // Test 4: Check available flag and thresholds
        console.log('Test 4: Checking learnedPrediction.available...');
        if (learned.available === true) {
          console.log('✅ learnedPrediction.available = true (artifact present)');

          // Test 5: Check threshold probabilities exist
          console.log('Test 5: Checking threshold probabilities...');
          if (!learned.thresholds || Object.keys(learned.thresholds).length === 0) {
            console.error('❌ learnedPrediction.thresholds is empty or missing');
            allTestsPassed = false;
          } else {
            console.log(`✅ Threshold probabilities present: ${Object.keys(learned.thresholds).join(', ')}`);
            
            // Test 6: Check monotonicity
            console.log('Test 6: Checking monotonicity...');
            if (checkMonotonicity(learned.thresholds)) {
              console.log('✅ Threshold probabilities are monotonic');
            } else {
              console.error('❌ Threshold probabilities violate monotonicity');
              allTestsPassed = false;
            }
          }

          // Test 7: Check band prediction
          console.log('Test 7: Checking band prediction...');
          if (!learned.band || typeof learned.band.low !== 'number' || typeof learned.band.high !== 'number') {
            console.error('❌ learnedPrediction.band is missing or invalid');
            allTestsPassed = false;
          } else {
            console.log(`✅ Band prediction: ${learned.band.low}-${learned.band.high}`);
            if (learned.band.low < 0 || learned.band.high > 100 || learned.band.low > learned.band.high) {
              console.error('❌ Band values are invalid');
              allTestsPassed = false;
            } else {
              console.log('✅ Band values are valid');
            }
          }
        } else {
          console.log('⚠️  learnedPrediction.available = false (artifact missing or error)');
          if (learned.reason) {
            console.log(`   Reason: ${learned.reason}`);
          }
          // This is expected if artifact is missing, so not a test failure
        }
      }
    } else {
      // Flag is OFF - learnedPrediction should NOT be present
      if ('learnedPrediction' in response.body) {
        console.error('❌ learnedPrediction field present when flag is OFF');
        allTestsPassed = false;
      } else {
        console.log('✅ learnedPrediction field absent (flag is OFF)');
      }
    }

    console.log('');
    console.log('='.repeat(60));
    if (allTestsPassed) {
      console.log('✅ All tests passed!');
      console.log('='.repeat(60));
      process.exit(0);
    } else {
      console.log('❌ Some tests failed');
      console.log('='.repeat(60));
      process.exit(1);
    }
  } catch (error: any) {
    console.error('❌ Test failed with error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// Run the test
if (require.main === module) {
  runSmokeTest();
}

export { runSmokeTest };


# RT Pattern Trainer

A full-stack web application that helps users improve their ability to predict Rotten Tomatoes critic scores through pattern recognition training on historical movies.

## Features

- **Pattern Recognition Training**: Learn to identify patterns in movie signals (franchise/IP, director, studio, release context, etc.)
- **Band-Based Predictions (Kalshi-style)**: Make predictions using score bands and binary YES/NO threshold questions instead of exact numbers
- **Movie Dossier Classifier**: Paste information about any movie (structured fields + free text) to get pattern analysis and RT score predictions
- **Interactive Gameplay**: Make predictions with justifications and see detailed explanations
- **Pattern Library**: Browse and learn from 25+ curated patterns explaining critical scoring factors
- **Performance Tracking**: View detailed statistics including threshold accuracy, optimism bias, and breakdowns
- **Training Modes**: Practice with focused drills (franchises, adaptations, prestige films, genres)
- **Attempt History**: Filter and analyze your past predictions

## Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Language**: TypeScript
- **Database**: SQLite with Prisma ORM
- **Styling**: Tailwind CSS
- **No authentication** (single-user local app)
- **No external APIs** (all data is self-contained)

## Setup Instructions

### Prerequisites

- Node.js 18+ installed
- npm or yarn package manager

### Installation

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Set up the database:**
   ```bash
   npm run db:generate
   npm run db:migrate
   ```

3. **Seed the database with movies and patterns:**
   ```bash
   npm run db:seed
   ```

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   
   **Note:** The dev server is configured to run on port 3000. Check the terminal output to see which port Next.js is actually using:
   - If port 3000 is available, it will run on `http://localhost:3000`
   - If port 3000 is in use, Next.js will automatically use the next available port (3001, 3002, etc.)
   - The terminal will show: `▲ Next.js 14.x.x` followed by `- Local: http://localhost:XXXX`

5. **Open your browser:**
   Navigate to the URL shown in the terminal output (usually [http://localhost:3000](http://localhost:3000))

## Database

The app uses **one SQLite database file**: `prisma/dev.db`. 

### SQLite Locking Prevention

The app uses WAL (Write-Ahead Logging) mode to minimize database locking issues. If you encounter "database is locked" errors:

1. **Close all running dev servers** - Only one process should access the database at a time
2. **Wait a few seconds** - Locks are usually temporary
3. **Delete journal files** - If persistent, delete `prisma/dev.db-journal` (if it exists)
4. **Restart the dev server** - Usually resolves temporary locks

**Recommended workflow:**
- Stop the dev server before running migrations or seed scripts
- Run `npm run db:seed` when the server is stopped
- The seed script includes automatic retry logic for temporary locks

## Project Structure

```
.
├── app/                    # Next.js app directory
│   ├── api/               # API routes
│   │   ├── attempt/       # Submit predictions
│   │   ├── classify/      # Movie dossier classifier
│   │   ├── history/       # Get attempt history
│   │   ├── movie/         # Get next movie for training
│   │   ├── patterns/      # Pattern library API
│   │   └── stats/         # Statistics API
│   ├── classify/          # Classifier page
│   ├── history/           # History page
│   ├── patterns/          # Pattern library page
│   ├── stats/             # Statistics page
│   ├── layout.tsx         # Root layout
│   ├── page.tsx           # Game page (home)
│   └── globals.css        # Global styles
├── data/                  # Seed data
│   ├── movies_seed.json   # Movie dataset (120+ movies)
│   └── patterns_seed.json # Pattern library (25+ patterns)
├── lib/
│   ├── prisma.ts          # Prisma client singleton with WAL mode
│   └── bandUtils.ts       # Band generation utilities
├── prisma/
│   ├── schema.prisma      # Database schema
│   └── seed.ts            # Database seeding script (with retry logic)
└── package.json
```

## Usage

### Game Page (/)
1. Select a training mode (Mixed, Franchise drill, Adaptation drill, etc.)
2. Review the movie signals displayed
3. **Select a score band** that you think contains the actual RT score
4. **Answer YES/NO questions** for each threshold (e.g., "RT Score ≥ 80?")
5. Provide a one-sentence justification (required)
6. Submit to see the reveal panel with actual score, threshold accuracy, explanations, and relevant patterns

### Classify Page (/classify)
1. Fill in structured fields about a movie (title, director, IP type, etc.)
2. Optionally paste free-text dossier information (synopsis, early reactions, festival buzz, etc.)
3. Click "Analyze" to get:
   - Ranked list of likely patterns triggered with evidence
   - Predicted RT score range (low-high) with point estimate
   - Top drivers summary
   - Counterfactual scenarios that would change the prediction
4. All analyses are persisted for debugging and later review

### History Page (/history)
- View all your past attempts
- Filter by IP type, genre, director, or franchise
- See threshold accuracy metrics (overall and last 10)
- View selected bands and threshold correctness per attempt

### Stats Page (/stats)
- Overall threshold accuracy and last 10 accuracy
- Accuracy breakdown by threshold level (e.g., ≥70, ≥80, ≥90)
- Optimism bias: measure of tendency to over-predict high thresholds
- Breakdowns by IP type, budget tier, and release type showing accuracy rates

## Clean Start Commands

To start fresh or restart the app:

```bash
# 1. Install dependencies (if needed)
npm install

# 2. Generate Prisma client
npm run db:generate

# 3. Run migrations (creates/updates database schema)
npm run db:migrate

# 4. Seed the database (safe to run multiple times - prevents duplicates)
npm run db:seed

# 5. Start the dev server
npm run dev
```

### Reseeding Database (Clean Reset)

**Important:** Stop the dev server (`npm run dev`) before reseeding to avoid database locking issues.

To completely reset and reseed the database:

```bash
# 1. Stop the dev server (Ctrl+C if running)

# 2. Delete the existing database
rm prisma/dev.db
# Windows PowerShell: Remove-Item prisma/dev.db
# Or manually delete: prisma/dev.db

# 3. Run migrations to recreate the schema
npm run db:migrate

# 4. Seed with fresh data
npm run db:seed

# 5. Rebuild ML dataset artifact (after reseeding)
npx tsx ml/build_dataset.ts

# 6. Restart the dev server
npm run dev
```

**Note:** The current seed file (`data/movies_seed.json`) contains 25 movies. To restore the full ~120-movie dataset, restore the original seed file from backup or version control before running the reseed commands above.

## Database Schema

### Movies
- Core information (title, year, director, genres, RT score)
- Franchise/IP signals (type, franchise name, entry number, based on, cinematic universe)
- Production context (studio, budget tier, release type/season, awards play, festival premieres)
- Explanatory text (expectations, reception summaries, key signals mapped to patterns)

### Attempts
- User predictions with selected band (low-high) and threshold predictions
- Threshold accuracy metrics (correct/total thresholds)
- Legacy fields maintained for backwards compatibility (guessed_score, etc.)
- Linked to movies for filtering and analysis

### AttemptThresholds
- Individual threshold predictions (YES/NO) for each attempt
- Tracks predicted vs actual outcome and correctness
- Enables detailed accuracy analysis by threshold level

### Dossiers
- Stores user-submitted structured fields and free-text dossier information
- Used for the Movie Dossier Classifier feature

### DossierRuns
- Stores classification results from dossier analysis
- Includes triggered patterns, predicted score ranges, top drivers, and counterfactuals

### PatternLibrary
- Curated patterns explaining critical scoring factors
- Examples, counterexamples, and related patterns
- Practical heuristics for applying patterns

## Troubleshooting

### Port 3000 Already in Use

**Symptoms:** Next.js starts on a different port (3001, 3002, etc.) or fails to start.

**Solutions:**

**Windows:**
```powershell
# Find what's using port 3000
netstat -ano | findstr :3000

# Kill the process (replace PID with the number from above)
taskkill /PID <PID> /F
```

**Mac/Linux:**
```bash
# Find what's using port 3000
lsof -ti:3000

# Kill the process
kill -9 $(lsof -ti:3000)
```

**Alternative:** Use `npm run dev:port` to let Next.js auto-select a port, then use the URL shown in the terminal.

### SQLite Locking Issues

**Symptoms:** "database is locked" error

**Solutions:**
1. Stop the dev server: `Ctrl+C` in the terminal running `npm run dev`
2. Wait 2-3 seconds
3. If issue persists, delete journal files: `rm prisma/dev.db-journal` (or on Windows: `del prisma\dev.db-journal`)
4. Restart: `npm run dev`

**Prevention:**
- Don't run multiple dev servers simultaneously
- Stop the server before running migrations or seed scripts
- The app uses WAL mode automatically to reduce locking

### Prisma Client Out of Sync

**Symptoms:** Type errors, missing fields

**Solution:**
```bash
npm run db:generate
```

### Migration Issues

**Symptoms:** Schema changes not reflected

**Solution:**
```bash
npm run db:migrate
```

### Seed Script Issues

**Symptoms:** Duplicate data, seeding fails

**Solution:**
The seed script now uses `upsert` to prevent duplicates. If issues persist:
```bash
# Delete the database and start fresh
rm prisma/dev.db
npm run db:migrate
npm run db:seed
```

## Next Improvements (Not Implemented)

- Expand dataset beyond 120 movies
- Add spaced repetition selection algorithm (focus on movies with higher error rates)
- Implement "explain my miss" coaching feature (analyze user bias and suggest pattern applications)
- Add more granular pattern matching (partial pattern matches)
- Export/import attempt data and dossier analyses
- Add difficulty ratings to movies
- Implement streak tracking
- Enhance classifier with more sophisticated text analysis

## License

This project is for educational purposes. Movie data and patterns are for training only and do not represent actual Rotten Tomatoes scores or reviews.

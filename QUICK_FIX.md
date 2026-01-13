# Quick Fix Instructions

## Problem
The root page (`/`) still shows the old trainer game interface instead of the new ML predictor interface.

## Solution

### Step 1: Stop the Dev Server
**IMPORTANT:** If your dev server is running, **stop it first** (Ctrl+C in the terminal where `npm run dev` is running).

### Step 2: Regenerate Prisma Client
```powershell
npm run db:generate
```

### Step 3: Run Migration (if needed)
```powershell
npm run db:migrate
```

If migration fails because tables already exist, you can reset:
```powershell
# WARNING: This deletes all data!
npx prisma migrate reset --force
npm run db:seed
```

### Step 4: Restart Dev Server
```powershell
npm run dev
```

### Step 5: Navigate to New Interface
After the server starts, navigate to:
- **http://localhost:3000** - Should now show the new landing page (redirects to /movies)
- **http://localhost:3000/movies** - Movies list (main interface)
- **http://localhost:3000/movies/new** - Create new movie
- **http://localhost:3000/model** - Model runs

## What Changed

1. **Root Page (`app/page.tsx`)** - Updated to show new interface and redirect to `/movies`
2. **Schema** - Fixed SQLite compatibility (removed enums, removed @db.Text)
3. **Navigation** - Added navigation bar to movies pages

## If You Still See Old Interface

1. **Hard refresh browser**: Ctrl+Shift+R (Windows) or Cmd+Shift+R (Mac)
2. **Clear browser cache**: Or open in incognito/private window
3. **Check console**: Open browser dev tools (F12) and check for errors
4. **Verify server restarted**: Look for "Ready" message in terminal

## Verify New Interface is Working

1. Go to http://localhost:3000/movies
2. You should see:
   - Navigation bar with "Movies", "New Movie", "Outcomes", "Model" links
   - List of movies (if seeded) or empty state
   - "New Movie" button
3. Click on a movie to see:
   - Movie details
   - "Run Prediction" button (for upcoming movies)
   - Tags section
   - Dossier section (if any)

## If Movies List is Empty

You need to seed the database:
```powershell
npm run db:seed
```

This will create:
- 6 tags
- 10 historical movies with outcomes
- 2 upcoming movies

## Next Steps After Fixing

1. Build dataset: `npm run ml:build-dataset`
2. Train model: `npm run ml:train`
3. Create model run: `npm run ml:create-run`
4. Activate model: Go to `/model` page and click "Activate"

Then test predictions on upcoming movies!


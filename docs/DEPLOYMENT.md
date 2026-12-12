# GitHub Setup & Deployment Guide

This guide takes you from the project folder on your computer to a live public URL, using free services:

| Piece | Service | Free tier notes |
| --- | --- | --- |
| Source code + CI | **GitHub** | Free public repositories and Actions minutes |
| Database | **Neon** (serverless PostgreSQL) | Free plan, 1 GB storage per project, does not expire |
| Web app (API + React) | **Render** | Free web service; it sleeps after 15 minutes idle and takes about a minute to wake up |

> Why not Render's own database? Render's free PostgreSQL is deleted 30 days after creation. Neon's free plan does not expire, so your portfolio link keeps working.

> **Browser-only route (no installs):** skip Part 1. In Part 2, upload the files on github.com (*Add file → Upload files*) instead of using Git. Upload in two batches because GitHub accepts 100 files at a time: first the `client` and `server` folders, then everything else. Never upload `node_modules` or `.env`. Then do Parts 3 (skip step 4) and 4.

---

## Part 1 — Run it on your computer first

1. Install **Node.js 22 LTS** from https://nodejs.org and **PostgreSQL 16** from https://www.postgresql.org/download/. During the PostgreSQL install, remember the password you choose for the `postgres` user.
2. Install **Git** from https://git-scm.com.
3. Create the databases. Open *SQL Shell (psql)* or pgAdmin and run:
   ```sql
   CREATE DATABASE finance_dev;
   CREATE DATABASE finance_test;
   ```
4. In a terminal inside the project folder:
   ```bash
   npm install
   cp server/.env.example server/.env        # Windows PowerShell: copy server\.env.example server\.env
   ```
5. Edit `server/.env`:
   ```env
   DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/finance_dev
   JWT_SECRET=<paste output of the command below>
   ```
   To generate a secret: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
6. Create tables and demo data, then start:
   ```bash
   npm run migrate
   npm run seed
   npm run dev
   ```
7. Open http://localhost:5173 and try the demo account.
8. Run the tests. They need `finance_test`; if your password isn't empty, set the test URL first:
   ```bash
   # macOS/Linux
   TEST_DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/finance_test npm test
   # Windows PowerShell
   $env:TEST_DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/finance_test"; npm test
   ```

---

## Part 2 — Put the code on GitHub

1. Tell Git who you are (once per computer):
   ```bash
   git config --global user.name "PGMThathsarani"
   git config --global user.email "you@example.com"     # the email on your GitHub account
   ```
2. Create the local repository and first commit:
   ```bash
   git init
   git add .
   git status            # check that .env and node_modules are NOT listed
   git commit -m "Initial commit: Smart Personal Finance Management System"
   git branch -M main
   ```
3. On https://github.com/new create a repository named `smart-finance`. Leave **"Add a README"** unticked (you already have one).
4. Connect and push (replace `<username>`):
   ```bash
   git remote add origin https://github.com/<username>/smart-finance.git
   git push -u origin main
   ```
   If you're asked for a password, use a **Personal Access Token** (GitHub → Settings → Developer settings → Tokens), or sign in through the browser window Git opens.
5. Open the **Actions** tab on GitHub. The CI workflow runs type checks, all API tests against a real PostgreSQL, and a production build. A green tick means the project builds cleanly on a fresh machine.
6. Polish the repository page. Click ⚙ next to *About* and add a description, the live URL (after Part 4), and topics: `react`, `typescript`, `nodejs`, `express`, `postgresql`, `fintech`, `ai`.

### Working with Git from now on

```bash
git checkout -b feature/recurring-transactions   # new branch per feature
# ...make changes...
git add .
git commit -m "Add recurring transactions"
git push -u origin feature/recurring-transactions
# open a Pull Request on GitHub → CI runs → merge into main → Render redeploys automatically
```

Use small, descriptive commits ("Add budget copy endpoint", "Fix forecast for early rent"). Interviewers do look at commit history.

---

## Part 3 — Create the database on Neon

1. Sign up at https://neon.com (GitHub login works, no credit card needed).
2. **Create project.** Name it `smart-finance`, choose Postgres 16 or newer, and pick the region closest to your users (for Sri Lanka, **AWS Asia Pacific (Singapore)**).
3. On the project dashboard click **Connect** and copy the connection string. It looks like:
   ```
   postgresql://neondb_owner:xxxx@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```
4. Load the demo account into Neon from your computer (optional but recommended for interviews):
   ```bash
   # macOS/Linux
   DATABASE_URL="<neon string>" DATABASE_SSL=true npm run seed
   # Windows PowerShell
   $env:DATABASE_URL="<neon string>"; $env:DATABASE_SSL="true"; npm run seed
   ```
   The seed script runs migrations first, so this also creates all the tables.

---

## Part 4 — Deploy the app on Render

1. Sign up at https://render.com with your GitHub account.
2. Click **New → Blueprint**, select your `smart-finance` repository and click **Connect**. Render reads `render.yaml` from the repo.
3. Render asks for the variables marked `sync: false`:
   - `DATABASE_URL` → paste the Neon connection string
   - `ANTHROPIC_API_KEY` → leave empty for now (the rule engine will be used)

   `JWT_SECRET` is generated automatically; `NODE_ENV`, `DATABASE_SSL` and `SEED_DEMO=true` are already set. `SEED_DEMO` creates the demo account on first start, so you don't need to seed from your computer.
4. Click **Apply**. Render runs `npm ci && npm run build`, then `npm start`. The server applies migrations on start-up and serves both the API and the React app.
5. When the status shows **Live**, open `https://smart-finance-xxxx.onrender.com/api/health`. You should see `{"status":"ok",...}`. Then open the root URL and log in.

> **Manual alternative:** New → Web Service → pick the repo → Runtime *Node*, Build `npm ci && npm run build`, Start `npm start`, Instance *Free*, and add the same environment variables plus `NODE_ENV=production`, `DATABASE_SSL=true` and a `JWT_SECRET`.

From now on **every push to `main` redeploys automatically.**

> **Cold starts:** a free Render service sleeps after 15 minutes without traffic, and the first visit takes about a minute. Before an interview, open the link a couple of minutes early.

---

## Alternative — Deploy on Vercel (no card needed)

Render sometimes asks new accounts to add a card for verification. Vercel's free Hobby plan doesn't. The repo already contains what Vercel needs: `api/index.js` runs the Express app as a serverless function, and `vercel.json` builds the React app and routes `/api/*` to the function in the Singapore region (next to the Neon database).

1. Sign up at https://vercel.com with **Continue with GitHub** (use the account that owns the repo).
2. **Add New… → Project**, then **Import** the `smart-finance` repository.
3. Leave *Framework Preset* as **Other**. Build settings come from `vercel.json`.
4. Open **Environment Variables** and add:
   - `DATABASE_URL`: the Neon connection string
   - `JWT_SECRET`: a random string of 32+ characters
   - `NODE_ENV`: `production`
   - `DATABASE_SSL`: `true`
   - `SEED_DEMO`: `true`
5. Click **Deploy**. After about 2 minutes you'll get a link like `https://smart-finance-xxxx.vercel.app`.

Interview talking point: the same Express app runs as a long-running server (Render/Docker) *or* as a serverless function (Vercel), because `createApp()` is separated from `listen()`.

---

## Alternative — Deploy on Netlify (no card, no phone)

The repo also contains `netlify.toml` and `netlify/functions/api.cjs`, which run the same Express app as a Netlify Function (via `serverless-http`) and serve the React build as static files.

1. Sign up at https://app.netlify.com/signup with **GitHub**.
2. **Add new project → Import an existing project → GitHub**, and pick `smart-finance`.
3. Leave the build settings as detected (they come from `netlify.toml`).
4. Add environment variables: `DATABASE_URL`, `JWT_SECRET` (32+ random characters), `NODE_ENV=production`, `DATABASE_SSL=true`, `SEED_DEMO=true`.
5. Click **Deploy**. Your site appears at `https://<name>.netlify.app`.

Note: Netlify runs free functions in the US, so each request travels to the Singapore database and back. Expect about 1–2 seconds per page. A database in a US region would be faster.

---

## Part 5 — Turn on Claude-powered insights (optional)

1. Create an API key at https://console.anthropic.com (API usage is billed separately from Claude subscriptions; add a small credit and set a spending limit).
2. In Render → your service → **Environment**, set `ANTHROPIC_API_KEY` to the key and save. Render restarts the service.
3. Check `/api/health`: it should now show `"ai":"enabled"`. On the Analytics page, insights will be labelled *Written by AI*.

Cost control is built in: insights are cached for 30 minutes per user and month, only small aggregated JSON is sent, the cheapest model (`claude-haiku-5-5`) is the default, and any AI failure falls back to the rule engine.

---

## Part 6 — Docker (optional, any host)

```bash
docker compose up --build                                  # app + PostgreSQL
docker compose exec app node server/dist/db/seed.js        # demo data
```

The same `Dockerfile` can be deployed to Railway, Fly.io, Google Cloud Run or a VPS. Set `DATABASE_URL`, `DATABASE_SSL` and `JWT_SECRET`.

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `Invalid environment configuration: JWT_SECRET` | The secret must be at least 32 characters. |
| `password authentication failed` | Check the user and password in `DATABASE_URL`. |
| `self-signed certificate` / `SSL required` on Neon | Set `DATABASE_SSL=true`. |
| Tests fail with `database "finance_test" does not exist` | `createdb finance_test` or set `TEST_DATABASE_URL`. |
| Login works locally but not on Render | Make sure `NODE_ENV=production` is set (cookies need HTTPS, which Render provides). |
| Render build fails on `npm ci` | Commit `package-lock.json` (the root one). |
| Page refresh on `/dashboard` gives 404 | Make sure you open the Render URL, not a static host. Express serves `index.html` for all non-API routes. |

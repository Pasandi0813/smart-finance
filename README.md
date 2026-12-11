# Smart Finance — Personal Finance Management System

A full-stack web app for tracking income and expenses, managing monthly budgets, reaching savings goals and understanding spending through interactive charts and AI-powered insights.

![Dashboard](docs/screenshots/dashboard.jpg)

## Features

| Area | What it does |
| --- | --- |
| **Accounts** | Register, log in and log out securely. Passwords are hashed with bcrypt. The session lives in an httpOnly cookie. Changing your password signs out every other device. You can delete your account and all its data. |
| **Dashboard** | Shows how much is left in this month's budget and a spending-pace chart that projects month-end spending. Also shows key figures, category breakdown, budgets, goals and recent activity. |
| **Transactions** | Add, edit and delete income and expenses. Filter by date range, type and category, search descriptions, sort, paginate, and export to CSV. |
| **Categories** | 15 default categories, plus your own with a custom icon and colour. |
| **Budgets** | An overall monthly budget plus per-category limits. Live progress, a list of spending without a budget, and copying last month's budgets in one click. |
| **Savings goals** | Target amount and date, add or withdraw money, contribution history, and the monthly amount needed to finish on time. |
| **Smart alerts** | Automatic notifications at 80% and 100% of a budget, for unusually large expenses (more than 3× your average for that category) and when a goal is reached. Each alert fires only once. |
| **Analytics** | Income vs expenses over 6 or 12 months, net savings trend, category breakdown for income and expenses, and daily spending. |
| **AI insights** | Personalised advice written by Claude (Anthropic) from your monthly totals. If no API key is set, or the AI is unavailable, a built-in rule engine produces the insights instead. |
| **Monthly reports** | An on-screen report for any month and a downloadable, branded PDF. |

Screenshots: [landing](docs/screenshots/landing.jpg) · [transactions](docs/screenshots/transactions.jpg) · [budgets](docs/screenshots/budgets.jpg) · [goals](docs/screenshots/goals.jpg) · [analytics](docs/screenshots/analytics.jpg) · [reports](docs/screenshots/reports.jpg) · [mobile](docs/screenshots/dashboard-mobile.jpg)

## Tech stack

| Layer | Technology | Why |
| --- | --- | --- |
| Frontend | React 19, TypeScript, Vite | Component-based UI, type safety, fast builds |
| Styling | Tailwind CSS v4 | Design tokens and responsive layouts without large CSS files |
| Server state | TanStack Query | Caching, background refetching, automatic refresh after changes |
| Charts | Recharts | Declarative, responsive SVG charts |
| Backend | Node.js, Express 5, TypeScript | Same language end to end. Express 5 handles async errors natively |
| Database | PostgreSQL 16 | Relational data, exact `NUMERIC` money type, constraints, transactions |
| Validation | Zod | One schema checks input and produces TypeScript types |
| Auth | JWT in httpOnly cookie, bcrypt | Stateless sessions that JavaScript can't read |
| Security | Helmet, rate limiting, parameterised SQL | Defence against common web attacks (OWASP Top 10) |
| AI | Claude API (`claude-haiku-5-5`) with rule-based fallback | Natural-language insights; the app still works without an API key |
| PDF | PDFKit | Server-side report generation |
| Testing | Vitest, Supertest, Playwright | 30 API integration tests plus scripted browser checks |
| DevOps | GitHub Actions, Docker, Render, Neon | CI on every push; free hosting |

## Quick start (local)

**Prerequisites:** Node.js 20 or newer, and PostgreSQL 14 or newer (or Docker).

```bash
git clone https://github.com/<your-username>/smart-finance.git
cd smart-finance
npm install                         # installs server + client (npm workspaces)

# 1. Create the database
createdb finance_dev                # or use pgAdmin / Docker

# 2. Configure the server
cp server/.env.example server/.env  # then edit DATABASE_URL and JWT_SECRET

# 3. Create tables and the demo account
npm run migrate
npm run seed                        # demo@smartfinance.app / Demo1234

# 4. Run API (port 4000) + React app (port 5173) together
npm run dev
```

Open http://localhost:5173 and click **Try the demo account**.

**With Docker instead:** `docker compose up --build`, then `docker compose exec app node server/dist/db/seed.js` and open http://localhost:4000.

### Scripts (run from the repository root)

| Command | Description |
| --- | --- |
| `npm run dev` | API and frontend with hot reload |
| `npm run build` | Production build of client and server |
| `npm start` | Start the production server (serves the API and the built React app) |
| `npm run migrate` | Apply pending database migrations |
| `npm run seed` | Create or reset the demo account with 6 months of sample data |
| `npm test` | Run the API test suite (needs a `finance_test` database) |
| `npm run typecheck` | TypeScript checks for both packages |

## Environment variables (`server/.env`)

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `JWT_SECRET` | ✅ | Random string of at least 32 characters used to sign sessions |
| `DATABASE_SSL` | | `true` for hosted databases such as Neon |
| `PORT` | | Default `4000` |
| `CLIENT_ORIGIN` | | Dev-only CORS origin, default `http://localhost:5173` |
| `ANTHROPIC_API_KEY` | | Enables Claude-written insights |
| `SEED_DEMO` | | `true` creates the demo account on first start |
| `AI_MODEL` | | Default `claude-haiku-5-5` |

## Project structure

```
smart-finance/
├── server/                    Express API (TypeScript)
│   ├── migrations/            SQL schema files, applied in order
│   ├── src/
│   │   ├── config/env.ts      validated environment config
│   │   ├── db/                connection pool, migration runner, demo seed
│   │   ├── middleware/        auth, validation, error handling
│   │   ├── routes/            one router per resource (thin HTTP layer)
│   │   ├── services/          business logic: analytics, alerts, insights, reports
│   │   ├── app.ts             Express app (security, routes, static client)
│   │   └── server.ts          entry point: migrate, then listen
│   └── tests/                 Vitest + Supertest integration tests
├── client/                    React app (TypeScript)
│   └── src/
│       ├── components/        layout, UI kit, charts, forms
│       ├── hooks/             auth context and data hooks (TanStack Query)
│       ├── lib/               API client, types, formatting
│       └── pages/             one file per screen (lazy-loaded)
├── docs/                      architecture, API, deployment, interview guide
├── .github/workflows/ci.yml   typecheck → test → build on every push
├── Dockerfile, docker-compose.yml, render.yaml
```

## Documentation

- [Architecture & design decisions](docs/ARCHITECTURE.md)
- [REST API reference](docs/API.md)
- [GitHub & deployment guide](docs/DEPLOYMENT.md)
- [Interview preparation guide](docs/INTERVIEW_GUIDE.md)

## Testing

```bash
createdb finance_test
npm test
```

The 30 tests cover authentication, session invalidation, validation, data isolation between users, filtering and pagination, CSV injection protection, budget alert thresholds and de-duplication, goal contributions, analytics maths, rule-based and AI insights (with a mocked API), and PDF generation.

## License

MIT

# Interview Preparation Guide

Use this to explain the project confidently. Read the code alongside it: every answer points to a real file.

## 30-second pitch

> "Smart Finance is a full-stack personal finance app I built with React, TypeScript, Node.js/Express and PostgreSQL. Users track income and expenses, set budgets and savings goals, and get alerts at 80% of a budget. The dashboard forecasts month-end spending from the user's own spending pattern. Insights are written by the Claude API, with a rule-based fallback so the feature never breaks. It has 30 automated API tests, runs CI on GitHub Actions, and is deployed on Render with a Neon PostgreSQL database."

## 2-minute walkthrough (for a demo)

1. **Log in with the demo account.** Mention bcrypt, the httpOnly cookie and rate limiting.
2. **Dashboard band.** "Left to spend" plus the pace chart. Explain the pattern-based forecast (see Q&A).
3. **Add an expense** that pushes a category over budget. The budget card turns red and a notification appears in the bell. Explain the alert de-duplication.
4. **Analytics.** Insights, charts, and the privacy note (only totals go to the AI).
5. **Reports.** Download the PDF.
6. **Code.** Open `server/src/routes/transactions.routes.ts` to show validation, user scoping and parameterised SQL, then `server/tests/` to show the tests.

## How a request flows (be able to draw this)

`TransactionForm` → `useSaveTransaction()` (TanStack Query mutation) → `fetch('/api/transactions', { credentials: 'include' })` → Express: `helmet` → rate limiter → `express.json` → `cookieParser` → `requireAuth` (verify JWT, check `token_version`) → `parse(txSchema, req.body)` (Zod) → `assertCategory` (category belongs to user and matches type) → `INSERT … VALUES ($1…)` → `checkBudgetAlerts` + `checkUnusualExpense` → `201` JSON → the mutation's `onSuccess` invalidates the dashboard, budgets, notifications and other queries → the UI refreshes.

## Likely questions and strong answers

**Why this tech stack?**
TypeScript end to end means one language and shared mental models; types catch bugs before runtime. React is the industry standard for interactive UIs. PostgreSQL suits financial data: it is relational, has an exact `NUMERIC` type, and offers constraints and transactions. Express is minimal and widely used, and Express 5 handles async errors without wrappers.

**Why not MongoDB?**
The data is highly relational (users → categories → transactions → budgets), and I needed aggregations (`SUM … GROUP BY month`), foreign keys and transactions. Those are PostgreSQL's strengths.

**Why raw SQL instead of an ORM like Prisma?**
Analytics queries are aggregations that are clearer in SQL, and I wanted to show I understand SQL. I still get safety from parameterised queries, Zod-validated inputs and a whitelist for dynamic `ORDER BY`. In a larger team I'd consider an ORM or a query builder for type-safe schemas.

**How do you store money?**
As `NUMERIC(12,2)` in PostgreSQL, never as floats, because floating point can't represent 0.1 exactly. Values are rounded to 2 decimals during validation, and amounts are always positive, with a separate `type` column.

**How does authentication work? Why cookies instead of localStorage?**
After login the server signs a JWT and puts it in an **httpOnly, SameSite=Lax, Secure** cookie. JavaScript can't read httpOnly cookies, so an XSS bug can't steal the token, whereas localStorage is readable by any script. SameSite=Lax blocks cross-site POSTs, which covers CSRF. Every request also checks the token's `ver` claim against `users.token_version`, so changing your password invalidates all other sessions. A plain JWT can't normally be revoked; this is my workaround.

**How do you stop users seeing each other's data?**
Every query includes `AND user_id = $n` with the id from the verified token, never from the request. Requests for another user's records return 404, not 403, so you can't even confirm they exist. There are tests for exactly this (`tests/transactions.test.ts`).

**How do the smart alerts avoid spamming?**
Each alert has a `dedupe_key` such as `budget:{id}:{amount}:80`. The table has a unique constraint on `(user_id, dedupe_key)` and inserts use `ON CONFLICT DO NOTHING`. So "only once" is guaranteed by the database even with concurrent requests. Including the amount in the key means raising a budget re-arms its alerts.

**How does the spending forecast work?**
A naive forecast is `spent ÷ days × month length`. With rent paid on day 2, that predicted LKR 357k for the demo month, while previous months were around LKR 145k. The pattern-based forecast gives about LKR 185k (normal spending plus a one-off LKR 28.5k purchase). I fixed it by learning the user's pattern: over the last 3 months, what fraction of monthly spending had happened by this day of the month? Projected = spent so far ÷ that fraction. It falls back to linear if there's no history. *(This is a good story: I found a real bug in my own output and fixed it with data.)*

**How is AI integrated? What if the AI fails or is expensive?**
`collectFacts()` builds aggregated JSON: totals, category changes, budgets, forecast and goals. If an API key is set, it is sent to Claude with a system prompt that requires a strict JSON format. I validate the response, sanitise invalid values and truncate long text. On any error or timeout (20 s) it falls back to a deterministic rule engine, so the feature always works. Results are cached for 30 minutes, keyed by the facts, so repeated page loads don't cost money but new data gives fresh insights. **Privacy:** transaction descriptions are never sent; a test verifies this.

**Why separate rule-based insights at all?**
Reliability, cost and testability. The rules are deterministic, so they can be unit-tested, and the app is fully functional for anyone who clones it without an API key.

**How did you test it?**
30 integration tests with Vitest and Supertest hit the real Express app and a real PostgreSQL test database. They cover auth, validation, cross-user isolation, filters and pagination, CSV injection, alert thresholds and de-duplication, goal maths, analytics, AI parsing with a mocked API, and PDF output. I also ran scripted Playwright browser checks of the full user journey on desktop and mobile. CI runs everything on every push.

**What about performance?**
Composite index on `(user_id, date)`. The dashboard loads in a single request that runs its queries in parallel with `Promise.all`. A connection pool reuses DB connections. On the frontend, pages are lazy-loaded so the charts library only loads on chart pages, TanStack Query caches responses, and search input is debounced.

**What security measures did you take?** (name at least five)
bcrypt hashing, httpOnly cookies, rate limiting, parameterised SQL, Helmet security headers including CSP, Zod validation, user-scoped queries, CSV formula-injection escaping, generic production error messages, and config validated at startup.

**Why one deployment instead of separate frontend and backend hosts?**
Same origin means no CORS, no third-party-cookie issues, and one service to manage. The trade-off is that frontend and backend scale together, which is fine at this size.

**What was the hardest part?**
Pick one you can talk about honestly: the forecast accuracy issue, making alerts fire exactly once under concurrency, or designing the AI fallback so the feature is reliable.

**What would you improve next?**
Recurring transactions, refresh-token rotation and password reset by email, bank CSV import with auto-categorisation, a background job queue for alerts and scheduled email reports, and Playwright tests in CI.

## Key numbers to remember

- 7 database tables, 8 route groups, 40+ endpoints
- 30 automated API tests; CI on every push
- 15 default categories; alerts at 80% and 100%; unusual expense = more than 3× the category average (minimum 5 data points)
- Login rate limit: 10 per 15 minutes; bcrypt with 12 rounds; session 7 days
- Insights cache: 30 minutes; AI timeout: 20 seconds

## Honest limitations (say these before they ask)

- A JWT session can't be revoked individually (only all at once via `token_version`).
- The insights cache is in memory, so it would need Redis with multiple server instances.
- Currency is a label only; there is no exchange-rate conversion.
- The free Render tier has cold starts.

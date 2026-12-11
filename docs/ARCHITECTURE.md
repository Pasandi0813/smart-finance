# Architecture & Design Decisions

## 1. Project analysis — what changed from the original idea

The original feature list was solid. While planning I made these improvements so the app is useful in daily life, not just a demo:

| Original idea | Improvement and reason |
| --- | --- |
| Expense categorisation | Default categories are created at sign-up so a new user can start straight away. Users can add their own with an icon and colour. Deleting a category keeps its transactions (they become *Uncategorized*) so no financial history is lost. |
| Monthly budget management | Supports an **overall** budget *and* per-category budgets. Adds "copy last month" (budgets rarely change) and a list of spending without a budget. |
| Smart budget alerts | Alerts fire at **80%** (time to act) and **100%**, each only **once**. Raising a budget re-arms its alerts. Added **unusual expense** detection. |
| AI-powered insights | Built in two layers. A deterministic **rule engine** always works, and **Claude** writes the advice when an API key is set. Only **aggregated totals** are sent to the AI, never transaction descriptions. |
| Financial dashboard | The dashboard opens with what users actually ask: *"How much can I still spend this month, and will I stay within budget?"* |
| Spending forecast (new) | A straight-line forecast overestimates when rent is paid on day 2. The forecast instead **learns the user's own pattern**: what share of the month's spending had usually happened by today. |
| Savings goals | Each goal shows the **monthly amount needed** to reach it by its date. Withdrawals are supported, with full contribution history. |
| (new) CSV export, PDF report, demo account, account deletion, multi-currency labels | Common real-world needs and useful for demos. |

Deliberately left out of version 1 (see *Future work*): bank syncing, recurring transactions, shared household budgets and currency conversion.

## 2. System overview

```
 Browser (React SPA)
   │  fetch('/api/...', credentials: 'include')   ← httpOnly cookie sent automatically
   ▼
 Express server ─────────────────────────────────────────────────────────────
   helmet → rate limit → JSON parser → cookie parser
   │
   ├─ /api/auth           register, login, logout, profile, password
   ├─ /api/categories     ┐
   ├─ /api/transactions   │  requireAuth middleware → Zod validation →
   ├─ /api/budgets        │  route handler → service → parameterised SQL
   ├─ /api/goals          │
   ├─ /api/notifications  │
   ├─ /api/analytics      │  dashboard, trend, categories, daily, insights
   ├─ /api/reports        ┘  JSON + PDF
   ├─ static files: built React app (production)
   └─ central error handler → consistent JSON errors
   │
   ▼                                   ▼ (optional)
 PostgreSQL                         Claude API (insights)
```

**Single deployable service.** In production, Express serves the built React files *and* the API from the same origin. That means:
- no CORS configuration and no cross-site cookie problems (`SameSite=Lax` works),
- one service to deploy, monitor and pay for,
- in development, Vite's proxy forwards `/api` to Express, so it behaves the same way.

## 3. Backend design

**Layering.** `routes/` handle HTTP: parse input, call logic, send the response. `services/` contain business logic (analytics, alerts, insights, reports) shared by several routes. This keeps handlers short and logic testable.

**Validation.** Every request body, query string and URL parameter passes through a Zod schema (`parse(schema, data)`). Invalid input returns `400` with field-level messages, which the frontend shows next to the right field.

**Errors.** Express 5 forwards rejected promises to the error middleware automatically. `HttpError` carries a status code. PostgreSQL errors are mapped (unique violation → 409). Unknown errors are logged and return a generic message, so SQL or stack traces never leak.

**Data access.** The app uses plain SQL through `pg` with **parameterised queries** (`$1, $2`), not an ORM. This keeps queries transparent (useful for aggregations like analytics) and makes SQL injection impossible through values. Dynamic parts (sort order) come from a whitelist, never from user strings.

**Transactions and concurrency.** Registration (user + categories + welcome notification) runs in one DB transaction. Goal contributions lock the goal row (`SELECT … FOR UPDATE`), so two simultaneous deposits can't overwrite each other.

**Migrations.** SQL files in `server/migrations/` run in order and are recorded in `schema_migrations`. The server applies pending migrations on start-up, so deployment needs no manual step.

## 4. Database design

```
users ──< categories ──< transactions
  │            │
  │            └──< budgets (category_id NULL = overall budget)
  ├──< savings_goals ──< goal_contributions
  └──< notifications
```

| Decision | Reason |
| --- | --- |
| `NUMERIC(12,2)` for money | Exact decimal arithmetic. Floating point would turn 0.1 + 0.2 into 0.30000000000000004. |
| `CHECK (amount > 0)` and a `type` column | The amount is always positive and the type says income or expense, so sums are simple and signs can't be mixed up. |
| `ON DELETE CASCADE` from users | Deleting an account removes all personal data (privacy). |
| `ON DELETE SET NULL` on transactions.category_id | Deleting a category never deletes financial history. |
| Unique index on `(user_id, COALESCE(category_id,0), month)` | One budget per category per month. `COALESCE` is needed because `NULL ≠ NULL` in normal unique constraints. Enables `INSERT … ON CONFLICT` upserts. |
| Unique `(user_id, dedupe_key)` on notifications | Makes "alert only once" a database guarantee, not just application logic. |
| Index on `(user_id, date DESC)` | Nearly every query filters by user and date range. |
| `token_version` on users | Lets the server invalidate all existing JWTs, for example after a password change. |

## 5. Security

| Threat | Protection |
| --- | --- |
| Password theft from the DB | bcrypt with 12 salt rounds. Plain passwords are never stored or logged. |
| Brute-force login | Rate limit: 10 attempts per 15 minutes per IP on auth routes, plus a global API limit. |
| User enumeration | Login returns the same message for an unknown email and a wrong password. |
| XSS stealing tokens | JWT stored in an **httpOnly** cookie that JavaScript can't read. React escapes output by default. Helmet sets a strict Content-Security-Policy. |
| CSRF | `SameSite=Lax` cookie, JSON-only API, single origin. |
| SQL injection | Parameterised queries everywhere and a whitelist for sort columns. LIKE wildcards are escaped. |
| Broken access control (IDOR) | Every query is scoped with `AND user_id = $n`. Tests confirm user B gets 404 for user A's data. |
| Stolen or old sessions | `token_version` check on every request; password change logs out other devices. |
| CSV/formula injection | Exported cells starting with `= + - @` are prefixed with `'`. |
| Leaking internals | Generic 500 messages in production; config validated at startup. |
| Clickjacking, MIME sniffing | Helmet: `X-Frame-Options`, `X-Content-Type-Options`, HSTS. |
| Sensitive data sent to AI | Only aggregated totals are sent; descriptions never leave the server. |

## 6. Frontend design

- **Routing.** React Router with `RequireAuth` / `GuestOnly` guards. Each page is lazy-loaded (code splitting), so the charts library only downloads when a chart page opens.
- **Server state.** TanStack Query caches every API response by key. After any change (a mutation), related keys (dashboard, budgets, analytics, notifications) are invalidated, so every screen stays consistent without manual refreshing.
- **Auth state.** A React context checks `/api/auth/session` on load. A global `auth:expired` event logs the user out if any request returns 401.
- **Forms.** Client-side checks give instant feedback; server field errors are mapped back onto the same fields.
- **Design system.** Tokens are defined in `index.css` (`@theme`). Forest green is the brand and navigation colour; saffron is reserved for the single most important number on a screen; green and coral *only* mean income and expense. Bricolage Grotesque for headings, IBM Plex Sans with tabular numbers for data.
- **Accessibility.** Semantic HTML, labelled inputs, a skip link, visible focus rings, Escape closes dialogs, ARIA on progress bars and toggles, and reduced-motion support.
- **Responsive.** Sidebar on desktop, drawer and floating add button on mobile, and tables that collapse to stacked rows.

## 7. AI insights pipeline

```
collectFacts(user, month)        ← SQL aggregates: income, expense, categories vs last month,
        │                          budgets, forecast, 3-month average surplus, open goals
        ├── ANTHROPIC_API_KEY set? ──► Claude (JSON-only system prompt, 20 s timeout)
        │                                 │ validate shape, sanitise severity, truncate text
        │                                 └─ on any failure ↓
        └──────────────────────────► ruleBasedInsights(facts)   (always available)
        ▼
   cached in memory for 30 min, keyed by the facts → any data change gives fresh insights
```

## 8. Future work

- Recurring transactions (rent, salary) created automatically
- Refresh tokens with rotation and email verification / password reset
- Bank statement import (CSV / OFX) with auto-categorisation
- Shared household budgets
- Background job queue for alerts and scheduled email reports
- Redis cache for insights when running several server instances
- Playwright end-to-end tests in CI

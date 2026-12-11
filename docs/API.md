# REST API Reference

Base URL: `/api`. Requests and responses are JSON. Authentication uses the `sf_token` httpOnly cookie set by login and register. An `Authorization: Bearer <token>` header is also accepted.

**Errors** always look like this:

```json
{ "error": "Validation failed", "details": { "amount": "Amount must be greater than 0" } }
```

| Status | Meaning |
| --- | --- |
| 400 | Invalid input (`details` has field messages) |
| 401 | Not logged in or session expired |
| 404 | Not found, or belongs to another user |
| 409 | Duplicate (for example, the email is already registered) |
| 429 | Too many requests |

Months are `YYYY-MM`; dates are `YYYY-MM-DD`. Money values are numbers with 2 decimals.

## Auth — `/api/auth`

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| POST | `/register` | `{ name, email, password, currency? }` | Password: 8+ characters with a letter and a number. Creates default categories. |
| POST | `/login` | `{ email, password }` | Rate limited |
| POST | `/logout` | – | Clears the cookie |
| GET | `/session` | – | `{ user }` or `{ user: null }`, always 200 |
| GET | `/me` | – | Current user (401 if not logged in) |
| PATCH | `/me` | `{ name?, currency? }` | |
| POST | `/change-password` | `{ currentPassword, newPassword }` | Signs out other devices |
| DELETE | `/me` | `{ password }` | Deletes the account and all data |

## Categories — `/api/categories`

| Method | Path | Body |
| --- | --- | --- |
| GET | `/` | – (includes `transactionCount`) |
| POST | `/` | `{ name, type: 'income'\|'expense', color?, icon? }` |
| PUT | `/:id` | `{ name, color, icon }` |
| DELETE | `/:id` | – (its transactions become uncategorized) |

## Transactions — `/api/transactions`

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/` | Query: `type, categoryId, from, to, search, page, pageSize (≤100), sort (date_desc\|date_asc\|amount_desc\|amount_asc)`. Returns `{ transactions, pagination, totals }` |
| GET | `/export` | Same filters, returns a CSV file |
| GET | `/:id` | |
| POST | `/` | `{ type, amount, categoryId?, description?, date }` — triggers budget and unusual-expense alerts |
| PUT | `/:id` | Same body as POST |
| DELETE | `/:id` | |

## Budgets — `/api/budgets`

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/?month=` | Each budget includes `spent, remaining, percent, status (ok\|warning\|exceeded)` |
| POST | `/` | `{ month, amount, categoryId? }` — upsert; `categoryId: null` = overall budget |
| PUT | `/:id` | `{ amount }` |
| DELETE | `/:id` | |
| POST | `/copy-previous` | `{ month }` — copies last month's budgets |

## Savings goals — `/api/goals`

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/` | Includes `percent, remaining, completed, monthsLeft, monthlyNeeded, overdue` |
| POST | `/` | `{ name, targetAmount, deadline?, color? }` |
| PUT | `/:id` | Same body |
| DELETE | `/:id` | |
| GET | `/:id/contributions` | History |
| POST | `/:id/contributions` | `{ amount, note? }` — negative amount = withdrawal |

## Notifications — `/api/notifications`

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/?unreadOnly=&limit=` | `{ notifications, unreadCount }` |
| PATCH | `/:id/read` | |
| PATCH | `/read-all` | |
| DELETE | `/:id` | |

## Analytics — `/api/analytics` (all accept `?month=`)

| Path | Returns |
| --- | --- |
| `/dashboard` | Summary, forecast, 6-month trend, categories, daily pace, budgets, recent transactions, goals |
| `/summary` | Income, expense, net, savings rate, previous month, % change |
| `/trend?months=6` | Zero-filled monthly income/expense/net (2–24 months) |
| `/categories?type=expense` | Totals and % per category |
| `/daily` | Spending per day plus cumulative total |
| `/top-expenses` | Largest 10 expenses |
| `/insights?refresh=true` | `{ source: 'ai'\|'rules', summary, insights[], facts, generatedAt }` |

## Reports — `/api/reports`

| Path | Returns |
| --- | --- |
| `/monthly?month=` | Full report as JSON |
| `/monthly/pdf?month=` | A4 PDF download |

## Health

`GET /api/health` → `{ status: 'ok', ai: 'enabled'|'rules-only' }`. Used by Render's health check.

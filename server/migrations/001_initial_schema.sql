-- 001_initial_schema.sql
-- Core schema for Smart Personal Finance Management System.
-- Money is stored as NUMERIC(12,2) (never floating point) to avoid rounding errors.

CREATE TABLE users (
  id              SERIAL PRIMARY KEY,
  name            VARCHAR(100) NOT NULL,
  email           VARCHAR(255) NOT NULL UNIQUE,
  password_hash   VARCHAR(255) NOT NULL,
  currency        VARCHAR(3)   NOT NULL DEFAULT 'LKR',
  token_version   INTEGER      NOT NULL DEFAULT 0,   -- bump to invalidate all sessions
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE categories (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        VARCHAR(50) NOT NULL,
  type        VARCHAR(7)  NOT NULL CHECK (type IN ('income', 'expense')),
  color       VARCHAR(7)  NOT NULL DEFAULT '#6366f1',
  icon        VARCHAR(30) NOT NULL DEFAULT 'tag',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, name, type)
);

CREATE TABLE transactions (
  id           SERIAL PRIMARY KEY,
  user_id      INTEGER       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id  INTEGER       REFERENCES categories(id) ON DELETE SET NULL,
  type         VARCHAR(7)    NOT NULL CHECK (type IN ('income', 'expense')),
  amount       NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  description  VARCHAR(255)  NOT NULL DEFAULT '',
  date         DATE          NOT NULL,
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
-- Most queries filter by user and date range, so index that combination.
CREATE INDEX idx_transactions_user_date ON transactions (user_id, date DESC);
CREATE INDEX idx_transactions_user_category ON transactions (user_id, category_id);

-- One budget per (user, category, month). category_id NULL = overall monthly budget.
CREATE TABLE budgets (
  id           SERIAL PRIMARY KEY,
  user_id      INTEGER       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id  INTEGER       REFERENCES categories(id) ON DELETE CASCADE,
  month        CHAR(7)       NOT NULL CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount       NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
-- NULLs are distinct in a normal UNIQUE constraint, so use COALESCE in an expression index.
CREATE UNIQUE INDEX uq_budgets_user_cat_month ON budgets (user_id, COALESCE(category_id, 0), month);

CREATE TABLE savings_goals (
  id              SERIAL PRIMARY KEY,
  user_id         INTEGER       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            VARCHAR(100)  NOT NULL,
  target_amount   NUMERIC(12,2) NOT NULL CHECK (target_amount > 0),
  current_amount  NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (current_amount >= 0),
  deadline        DATE,
  color           VARCHAR(7)    NOT NULL DEFAULT '#10b981',
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE TABLE goal_contributions (
  id          SERIAL PRIMARY KEY,
  goal_id     INTEGER       NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
  amount      NUMERIC(12,2) NOT NULL CHECK (amount <> 0),
  note        VARCHAR(255)  NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE TABLE notifications (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        VARCHAR(30)  NOT NULL,               -- budget_warning, budget_exceeded, goal_reached, ...
  severity    VARCHAR(10)  NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'danger', 'success')),
  title       VARCHAR(150) NOT NULL,
  message     VARCHAR(500) NOT NULL,
  is_read     BOOLEAN      NOT NULL DEFAULT FALSE,
  dedupe_key  VARCHAR(150),                         -- prevents the same alert firing twice
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, dedupe_key)
);
CREATE INDEX idx_notifications_user_created ON notifications (user_id, created_at DESC);

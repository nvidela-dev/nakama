-- Additive upgrade. The original calendar check returns NULL for the new enum value.
ALTER TYPE nakama_finance.finance_period ADD VALUE 'daily' BEFORE 'weekly';
ALTER TABLE nakama_finance.reports ADD CONSTRAINT closed_finance_day
  CHECK (kind::text <> 'daily' OR (period_end = period_start + 1 AND data_cutoff = period_end));

-- Public reference data only. Keep the source date, never a user's chosen date or amount.
CREATE TABLE nakama_finance.bcu_usd (
  quoted_on date PRIMARY KEY,
  uyu_per_usd numeric(11,6) NOT NULL CHECK (uyu_per_usd > 0),
  fetched_at timestamptz NOT NULL DEFAULT now()
);

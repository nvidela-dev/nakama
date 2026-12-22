-- Apply separately, as the schema owner, in one transaction. Never via the project migration runner.
CREATE SCHEMA nakama_finance;
REVOKE ALL ON SCHEMA nakama_finance FROM PUBLIC;

CREATE TYPE nakama_finance.finance_period AS ENUM ('weekly','monthly','quarterly','yearly');

CREATE TABLE nakama_finance.taxonomies (
  owner_id text NOT NULL,
  version text NOT NULL CHECK (version ~ '^[a-f0-9]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, version)
);

CREATE TABLE nakama_finance.categories (
  owner_id text NOT NULL,
  version text NOT NULL,
  category_id uuid NOT NULL,
  legacy_key text NOT NULL CHECK (length(legacy_key) BETWEEN 1 AND 100),
  display_name text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 100),
  lifecycle_state text NOT NULL CHECK (lifecycle_state IN ('unknown','active','archived')),
  parent_category_id uuid,
  budget_parent_category_id uuid,
  PRIMARY KEY (owner_id, version, category_id),
  UNIQUE (owner_id, version, legacy_key),
  FOREIGN KEY (owner_id, version) REFERENCES nakama_finance.taxonomies,
  FOREIGN KEY (owner_id, version, parent_category_id) REFERENCES nakama_finance.categories,
  FOREIGN KEY (owner_id, version, budget_parent_category_id) REFERENCES nakama_finance.categories
);

-- The highest revision is the head. There is no mutable pointer that a delayed retry can rewind.
CREATE TABLE nakama_finance.reports (
  owner_id text NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  kind nakama_finance.finance_period NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  timezone text NOT NULL CHECK (timezone = 'America/Montevideo'),
  data_cutoff date NOT NULL CHECK (data_cutoff BETWEEN period_start AND period_end),
  generated_at timestamptz NOT NULL,
  source_state text NOT NULL CHECK (source_state IN ('fresh','stale','unknown')),
  taxonomy_version text NOT NULL,
  classification_version uuid NOT NULL,
  content_hash text NOT NULL CHECK (content_hash ~ '^[a-f0-9]{64}$'),
  revision int NOT NULL CHECK (revision > 0),
  previous_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, id),
  UNIQUE (owner_id, id, taxonomy_version),
  UNIQUE (owner_id, kind, period_start, revision),
  UNIQUE (owner_id, kind, period_start, id),
  FOREIGN KEY (owner_id, taxonomy_version) REFERENCES nakama_finance.taxonomies,
  FOREIGN KEY (owner_id, kind, period_start, previous_id)
    REFERENCES nakama_finance.reports(owner_id, kind, period_start, id),
  CHECK ((revision = 1) = (previous_id IS NULL)),
  CHECK (data_cutoff <= (generated_at AT TIME ZONE 'America/Montevideo')::date),
  CHECK (CASE kind
    WHEN 'weekly' THEN extract(isodow FROM period_start) = 1 AND period_end = period_start + 7 AND data_cutoff = period_end
    WHEN 'monthly' THEN extract(day FROM period_start) = 1 AND period_end = period_start + interval '1 month'
    WHEN 'quarterly' THEN date_trunc('quarter',period_start::timestamp) = period_start AND period_end = period_start + interval '3 months'
    WHEN 'yearly' THEN date_trunc('year',period_start::timestamp) = period_start AND period_end = period_start + interval '1 year'
  END)
);

CREATE TABLE nakama_finance.currency_totals (
  owner_id text NOT NULL,
  report_id uuid NOT NULL,
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  purchases numeric(22,6) NOT NULL CHECK (purchases >= 0),
  PRIMARY KEY (owner_id, report_id, currency),
  FOREIGN KEY (owner_id, report_id) REFERENCES nakama_finance.reports
);

CREATE TABLE nakama_finance.category_totals (
  owner_id text NOT NULL,
  report_id uuid NOT NULL,
  taxonomy_version text NOT NULL,
  category_id uuid NOT NULL,
  currency text NOT NULL,
  purchases numeric(22,6) NOT NULL CHECK (purchases >= 0),
  PRIMARY KEY (owner_id, report_id, currency, category_id),
  FOREIGN KEY (owner_id, report_id, currency) REFERENCES nakama_finance.currency_totals,
  FOREIGN KEY (owner_id, report_id, taxonomy_version) REFERENCES nakama_finance.reports(owner_id,id,taxonomy_version),
  FOREIGN KEY (owner_id, taxonomy_version, category_id) REFERENCES nakama_finance.categories
);

CREATE TABLE nakama_finance.budgets (
  owner_id text NOT NULL,
  report_id uuid NOT NULL,
  taxonomy_version text NOT NULL,
  category_id uuid NOT NULL,
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  basis text NOT NULL CHECK (basis IN ('calendar','payday')),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz CHECK (ends_at > starts_at),
  limit_amount numeric(22,6) CHECK (limit_amount >= 0),
  used numeric(22,6) NOT NULL CHECK (used >= 0),
  PRIMARY KEY (owner_id, report_id, currency, category_id),
  FOREIGN KEY (owner_id, report_id, taxonomy_version) REFERENCES nakama_finance.reports(owner_id,id,taxonomy_version),
  FOREIGN KEY (owner_id, taxonomy_version, category_id) REFERENCES nakama_finance.categories
);

CREATE TABLE nakama_finance.publications (
  owner_id text NOT NULL,
  publication_id uuid NOT NULL,
  request_hash text NOT NULL CHECK (request_hash ~ '^[a-f0-9]{64}$'),
  taxonomy_version text NOT NULL,
  generated_at timestamptz NOT NULL,
  persisted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, publication_id),
  FOREIGN KEY (owner_id, taxonomy_version) REFERENCES nakama_finance.taxonomies
);

CREATE TABLE nakama_finance.publication_reports (
  owner_id text NOT NULL,
  publication_id uuid NOT NULL,
  report_id uuid NOT NULL,
  source_checked_at timestamptz,
  PRIMARY KEY (owner_id, publication_id, report_id),
  FOREIGN KEY (owner_id, publication_id) REFERENCES nakama_finance.publications,
  FOREIGN KEY (owner_id, report_id) REFERENCES nakama_finance.reports
);
CREATE INDEX publication_history ON nakama_finance.publication_reports(owner_id,report_id);

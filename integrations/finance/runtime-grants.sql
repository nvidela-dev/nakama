-- The runtime login must be a dedicated non-owner without inherited grants.
REVOKE ALL ON ALL TABLES IN SCHEMA nakama_finance FROM PUBLIC, nakama_finance_app;
GRANT USAGE ON SCHEMA nakama_finance TO nakama_finance_app;
GRANT SELECT, INSERT ON nakama_finance.taxonomies, nakama_finance.categories,
  nakama_finance.reports, nakama_finance.currency_totals, nakama_finance.category_totals,
  nakama_finance.budgets, nakama_finance.publications, nakama_finance.publication_reports
  TO nakama_finance_app;
GRANT SELECT, INSERT ON nakama_finance.bcu_usd TO nakama_finance_app;

-- Source publication dates are not scan, report, or first-seen dates.
CREATE OR REPLACE VIEW nakama_jobs.posted_dates AS
WITH exact_dates AS (
  SELECT b.opportunity_key,
    CASE
      WHEN raw.value ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        AND pg_input_is_valid(raw.value, 'date') THEN raw.value::date
      WHEN raw.value ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})$'
        AND pg_input_is_valid(raw.value, 'timestamptz')
        THEN (raw.value::timestamptz AT TIME ZONE 'America/Montevideo')::date
    END AS day
  FROM job_manager.observations b
  CROSS JOIN LATERAL (VALUES
    (b.payload->>'published_at_official'),
    (b.payload->>'published_at_source'),
    (b.payload->>'publication_date'),
    (b.payload->>'posting_date'),
    (b.payload->>'posted_date'),
    (b.payload->>'postedDate'),
    (b.payload->>'published_date'),
    (b.payload#>>'{structured_source,posting_date_published}'),
    (b.payload#>>'{payload,posting_date}')
  ) AS raw(value)
  WHERE raw.value IS NOT NULL
)
SELECT 'e-' || md5(opportunity_key) AS id, min(day) AS posted_on
FROM exact_dates
WHERE day <= (now() AT TIME ZONE 'America/Montevideo')::date
GROUP BY opportunity_key;

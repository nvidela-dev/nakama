-- Expose only weekly coverage labels, never scanner evidence or raw artifact payloads.
-- A bounded run may establish a gap, but cannot prove whole-week completeness or
-- that *all* sources were unavailable for the whole week. Those require an explicit
-- coverage.week_status assessment for the same Montevideo week as the scan timestamp.
CREATE OR REPLACE VIEW nakama_jobs.heuristics_coverage AS
WITH stamped AS MATERIALIZED (
  SELECT substring(source_path FROM 6) AS stamp, body
  FROM job_manager.source_artifacts
  WHERE media_type = 'application/json'
    AND source_path ~ '^scan:[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+(Z|[+-][0-9]{2}:[0-9]{2})$'
), scans AS MATERIALIZED (
  SELECT date_trunc('week', stamp::timestamptz AT TIME ZONE 'America/Montevideo')::date AS week_on,
         stamp::timestamptz AS checked_at, body::jsonb AS d
  FROM stamped
  WHERE pg_input_is_valid(stamp, 'timestamptz') AND pg_input_is_valid(body, 'jsonb')
), classified AS (
  SELECT week_on, checked_at,
    CASE WHEN d#>>'{coverage,week_status}' IN ('complete','partial','unavailable','unknown')
      THEN d#>>'{coverage,week_status}' END AS assessment,
    EXISTS (SELECT 1 FROM (VALUES
      (d#>>'{coverage,status}'), (d#>>'{coverage,home_status}'), (d#>>'{coverage,linkedin,status}'),
      (d#>>'{coverage,linkedin_home,status}'), (d#>>'{linkedin,status}'),
      (d#>>'{linkedIn,status}'), (d#>>'{linkedin_home_feed,status}'), (d#>>'{feed,status}')
    ) AS s(value) WHERE lower(value) ~ '^(partial|unavailable|omitted|offline|blocked|denied)([^a-z]|$)')
    OR (d#>>'{coverage,target_achieved}' = 'false') IS TRUE
    OR (d#>>'{coverage,linkedin_jobs_daily_completed}' = 'false') IS TRUE
    OR (d#>>'{linkedin,target_met}' = 'false') IS TRUE
    OR EXISTS (SELECT 1 FROM (VALUES
      (CASE WHEN jsonb_typeof(d->'coverage') = 'string' THEN d->>'coverage' END),
      (CASE WHEN jsonb_typeof(d#>'{coverage,linkedin}') = 'string' THEN d#>>'{coverage,linkedin}' END), (d#>>'{coverage,linkedin_blocker}'),
      (d#>>'{coverage,feed_failure}'), (d#>>'{coverage,limit}'),
      (d#>>'{coverage,limitation}'), (d#>>'{coverage,limitations}'),
      (d#>>'{coverage,feed_limit}'), (d#>>'{coverage,home}'),
      (d#>>'{linkedin,limitations}'), (d#>>'{linkedin,reason}'),
      (d#>>'{linkedin_home_feed,limitations}'),
      (CASE WHEN jsonb_typeof(d->'linkedin_home_feed') = 'string' THEN d->>'linkedin_home_feed' END)
    ) AS s(value) WHERE value ~* '(no linkedin feed minutes|zero linkedin feed minutes|feed (was )?denied|reading denied|access deni(ed|al)|cloud offline|cloud unavailable|target not met|target not reached|well below target|terminal feed coverage not verified)')
    AS known_gap
  FROM scans
), latest_assessment AS (
  SELECT week_on, CASE WHEN count(DISTINCT assessment) = 1 THEN min(assessment) ELSE 'partial' END AS coverage
  FROM (
    SELECT week_on, assessment, dense_rank() OVER (PARTITION BY week_on ORDER BY checked_at DESC) AS recency
    FROM classified WHERE assessment IS NOT NULL
  ) AS ranked
  WHERE recency = 1
  GROUP BY week_on
)
SELECT c.week_on, coalesce(a.coverage,
  CASE WHEN bool_or(c.known_gap) THEN 'partial' ELSE 'unknown' END) AS coverage
FROM classified c LEFT JOIN latest_assessment a USING (week_on)
GROUP BY c.week_on, a.coverage;

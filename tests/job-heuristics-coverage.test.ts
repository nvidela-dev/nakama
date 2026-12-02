import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

test("weekly scan coverage uses explicit evidence, Montevideo Mondays and narrow access", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(`
      CREATE SCHEMA job_manager;
      CREATE SCHEMA nakama_jobs;
      CREATE ROLE nakama_jobs_app;
      CREATE TABLE job_manager.source_artifacts (source_path text, media_type text, body text);
      INSERT INTO job_manager.source_artifacts VALUES
      ('scan:2026-11-16T13:00Z','application/json','{"coverage":{"linkedin_active_seconds":20}}'),
      ('scan:2026-11-23T02:59Z','application/json','{"coverage":{"linkedin_home":{"status":"unavailable; signed-in access denied","active_seconds":0}}}'),
      ('scan:2026-11-23T03:00Z','application/json','{"observations":[]}'),
      ('scan:2026-11-30T15:30-03:00','application/json','{"coverage":{"week_status":"complete"}}'),
      ('scan:2026-11-30T10:00Z','application/json','{"coverage":{"week_status":"partial"}}'),
      ('scan:2026-12-07T13:00Z','application/json','{"coverage":{"week_status":"unavailable"}}'),
      ('scan:2026-12-14T13:00Z','application/json','{"coverage":{"linkedin_jobs_daily_completed":false}}'),
      ('scan:2026-12-21T13:00Z','application/json','{"coverage":{"linkedin_active_seconds":0}}'),
      ('scan:2026-12-28T13:00Z','application/json','{"coverage":{"week_status":"complete"}}'),
      ('scan:2026-12-28T13:00Z','application/json','{"coverage":{"week_status":"unavailable"}}'),
      ('scan:2027-01-04T13:00Z','text/plain','{"coverage":{"week_status":"complete"}}'),
      ('scan:2027-01-11T13:00Z','application/json','bad'),
      ('scan:2027-01-32T13:00Z','application/json','{"coverage":{"week_status":"complete"}}'),
      ('report:2027-01-04T13:00Z','application/json','{"coverage":{"week_status":"complete"}}');
      GRANT USAGE ON SCHEMA nakama_jobs TO nakama_jobs_app;
    `);
    await pg.exec(await readFile("integrations/jobs/005_job_heuristics_coverage.sql", "utf8"));
    await pg.exec("GRANT SELECT ON nakama_jobs.heuristics_coverage TO nakama_jobs_app;");
    await pg.exec("SET ROLE nakama_jobs_app");
    assert.deepEqual(
      (
        await pg.query(
          "SELECT week_on::text, coverage FROM nakama_jobs.heuristics_coverage ORDER BY week_on",
        )
      ).rows,
      [
        { week_on: "2026-11-16", coverage: "partial" },
        { week_on: "2026-11-23", coverage: "unknown" },
        { week_on: "2026-11-30", coverage: "complete" },
        { week_on: "2026-12-07", coverage: "unavailable" },
        { week_on: "2026-12-14", coverage: "partial" },
        { week_on: "2026-12-21", coverage: "unknown" },
        { week_on: "2026-12-28", coverage: "partial" },
      ],
    );
    await assert.rejects(
      pg.query("SELECT * FROM job_manager.source_artifacts"),
      /permission denied/,
    );
  } finally {
    await pg.close();
  }
});

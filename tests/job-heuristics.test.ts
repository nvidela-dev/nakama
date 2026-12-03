import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { jobsStore } from "../src/features/jobs/server/store";
import type { Database } from "../src/server/database/database";
import { jobHeuristicsRange, jobHeuristicsDays } from "../src/features/jobs/heuristics-model";

test("date ranges start at the first records and keep exact local days", () => {
  const today = "2026-12-02";
  assert.deepEqual(jobHeuristicsRange("2026-11-25", "2026-11-29", today), {
    from: "2026-11-25",
    to: "2026-11-29",
    today,
  });
  assert.deepEqual(jobHeuristicsRange("", "", today), { from: "2026-11-02", to: today, today });
  assert.equal(jobHeuristicsDays(jobHeuristicsRange("", "", today)).length, 31);
  assert.equal(jobHeuristicsRange("2000-01-01", today, today).from, "2026-11-02");
  assert.deepEqual(jobHeuristicsRange("2000-01-01", "2026-10-28", today), {
    from: "2026-11-02",
    to: "2026-11-02",
    today,
  });
  const future = "2033-12-05";
  assert.equal(jobHeuristicsDays(jobHeuristicsRange("", future, future)).length, 728);
  assert.equal(jobHeuristicsRange("2026-02-30", "2027-01-01", today).to, today);
});

test("owner-only daily discovery counts, real zero scores, coverage and shared matcher reconcile", async () => {
  const pg = new PGlite();
  try {
    const files = [
      "tests/fixtures/job-evidence.sql",
      ...[
        "001_workspace",
        "002_found_dates",
        "003_resume_match",
        "004_interview_workflow",
        "005_job_heuristics_coverage",
        "006_posted_dates",
      ].map((n) => "integrations/jobs/" + n + ".sql"),
    ];
    for (const f of files) await pg.exec(await readFile(f, "utf8"));
    await pg.exec(`
      UPDATE job_manager.observations SET observed_date='2021-01-01' WHERE observation_key='a';
      INSERT INTO job_manager.opportunities VALUES ('sample','Sample','Frontend engineer',NULL);
      INSERT INTO job_manager.observations(observation_key,opportunity_key,observed_date,first_seen_raw,payload) VALUES
      ('sample-recent','sample','2026-11-28','2026-11-23T02:00:00Z','{"stack":["TS","TypeScript","React","Python"],"fit":"Rust"}'),
      ('sample-debut','sample','2026-11-22',NULL,'{}'),
      ('sample-repeat','sample','2026-11-29',NULL,'{"stack":["TS"]}'),
      ('sample-repeat-same-day','sample','2026-11-29',NULL,'{}'),
      ('fake-repeat','fixture','2026-11-30',NULL,'{"historical_evidence_text":"Archive materialization, not a sighting"}');
      INSERT INTO nakama_jobs.manual_leads(id,owner_id,company,title,first_observed,listed_skills) VALUES
      ('m-aaaaaaaa-1234-4123-8123-123456789aaa','owner','Sample','Backend engineer','2026-11-22','Rust'),
      ('m-aaaaaaaa-1234-4123-8123-123456789aab','owner','Sample','Designer','2026-11-22',NULL),
      ('m-aaaaaaaa-1234-4123-8123-123456789aac','other','Sample','Full stack engineer','2026-11-22','Rust');
      INSERT INTO nakama_jobs.resume_profiles(owner_id,skills) VALUES ('owner',ARRAY['TypeScript']);
      CREATE ROLE nakama_jobs_app;
    `);
    await pg.exec(await readFile("integrations/jobs/runtime-grants.sql", "utf8"));
    await pg.exec("SET ROLE nakama_jobs_app");
    const db: Database = {
      query: (s, v) => pg.query(s, v),
      transaction: (fn) => pg.transaction((tx) => fn(tx)),
    };
    const email = "owner@example.invalid";
    assert.throws(
      () => jobsStore(db, { userId: "other", verifiedEmails: ["other@example.invalid"] }, email),
      /private/,
    );
    const jobs = jobsStore(db, { userId: "owner", verifiedEmails: [email] }, email);
    const data = await jobs.heuristics("2026-11-17", "2026-12-02", "2026-12-02");
    assert.equal(data.total, 3);
    assert.equal(data.undated, 1);
    assert.equal(data.hasProfile, true);
    assert.equal(data.days.length, 16);
    assert.deepEqual(
      data.days
        .filter((d) =>
          ["2026-11-22", "2026-11-28", "2026-11-29", "2026-11-30", "2026-12-02"].includes(d.date),
        )
        .map((d) => [d.date, d.total, d.duplicateSightings, d.matched, d.scored, d.coverage]),
      [
        ["2026-11-22", 3, 0, 16.5, 2, "unknown"],
        ["2026-11-28", 0, 1, null, 0, "unknown"],
        ["2026-11-29", 0, 1, null, 0, "unknown"],
        ["2026-11-30", 0, null, null, 0, "unknown"],
        ["2026-12-02", 0, null, null, 0, "partial"],
      ],
    );
    const discovered = data.days.find((d) => d.date === "2026-11-22");
    assert.deepEqual(discovered?.roles, { frontend: 1, backend: 1, fullstack: 0, other: 1 });
    assert.equal(discovered?.techUsable, 2);
    for (const name of ["TypeScript", "React", "Python", "Rust"]) {
      const tech = data.technologies.find((t) => t.label === name);
      assert.equal(discovered?.technology[tech!.id], 1);
    }
    const independent = await pg.query<{ id: string }>(
      "SELECT id FROM nakama_jobs.discoveries WHERE title='Frontend engineer'",
    );
    const score = await jobs.detail(independent.rows[0]!.id);
    assert.ok(score.match.status === "scored");
    assert.equal(score.match.percent, 33);
    await assert.rejects(
      pg.query("SELECT body FROM job_manager.source_artifacts"),
      /permission denied/,
    );
    await pg.exec(
      "RESET ROLE; DELETE FROM nakama_jobs.resume_profiles WHERE owner_id='owner'; SET ROLE nakama_jobs_app",
    );
    const noProfile = await jobs.heuristics("2026-11-22", "2026-11-22", "2026-12-02");
    assert.equal(noProfile.hasProfile, false);
    assert.equal(noProfile.days[0]?.matched, null);
    assert.equal(noProfile.days[0]?.total, 3);
  } finally {
    await pg.close();
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { jobsStore } from "../src/features/jobs/server/store";
import { createPrivateJobIssue } from "../src/features/jobs/server/linear";
import {
  weeksSinceFound,
  weekLabel,
  weekColors,
  availableFoundFilters,
  foundRange,
} from "../src/features/jobs/discovery-weeks";
import { listedSkills, resumeMatch } from "../src/features/jobs/resume-match";
import { jobDate } from "../src/features/jobs/model";
import type { Database } from "../src/server/database/database";
const base = {
  query: "",
  found: "",
  availability: "",
  employer: "",
  contract: "",
  startup: "",
  source: "",
  board: false,
  page: 1,
};
test("jobs read existing evidence and isolate board, dated events, plans and Linear reservations to the verified owner", async () => {
  const pg = new PGlite();
  const db: Database = { query: (q, v) => pg.query(q, v), transaction: (fn) => pg.transaction(fn) };
  try {
    await pg.exec(await readFile("tests/fixtures/job-evidence.sql", "utf8"));
    await pg.exec(await readFile("integrations/jobs/001_workspace.sql", "utf8"));
    await pg.exec(await readFile("integrations/jobs/002_found_dates.sql", "utf8"));
    await pg.exec(await readFile("integrations/jobs/003_resume_match.sql", "utf8"));
    // A rolling deployment can reach the existing evidence database before migration 004.
    const legacyActor = { userId: "legacy", verifiedEmails: ["legacy@example.invalid"] };
    const legacy = jobsStore(db, legacyActor, legacyActor.verifiedEmails[0], false);
    const legacyLead = (await legacy.browse(base)).rows[0]!;
    await legacy.change({
      type: "plan",
      id: legacyLead.id,
      stage: "closed",
      revision: 0,
      next_action: "",
      follow_up: null,
    });
    await legacy.change({
      type: "legacy_event",
      id: legacyLead.id,
      kind: "interview",
      token: randomUUID(),
      occurred_on: jobDate(),
      detail: "Prior round",
      practice: "",
    });
    assert.equal((await legacy.detail(legacyLead.id)).events[0]?.detail, "Prior round");
    await pg.exec(await readFile("integrations/jobs/004_interview_workflow.sql", "utf8"));
    const migrated = await jobsStore(db, legacyActor, legacyActor.verifiedEmails[0]).detail(
      legacyLead.id,
    );
    assert.equal(migrated.lead.stage, "closed");
    assert.equal(migrated.events[0]?.rating, null);
    const email = "owner@example.invalid",
      owner = { userId: "owner", verifiedEmails: [email] };
    assert.throws(() => jobsStore(db, { userId: "friend", verifiedEmails: [] }, email), /private/);
    assert.throws(() => jobsStore(db, owner, undefined), /private/);
    const store = jobsStore(db, owner, email);
    assert.equal((await store.browse(base)).total, 3);
    assert.equal((await store.browse({ ...base, board: true })).total, 0);
    const [role] = (
      await store.browse({
        ...base,
        employer: "direct",
        contract: "contractor",
        startup: "true",
        source: "linkedin",
        availability: "current",
        query: "TypeScript",
      })
    ).rows;
    assert.ok(role);
    assert.equal((await store.detail(role.id)).match.status, "no-profile");
    await pg.query(
      "INSERT INTO nakama_jobs.resume_profiles(owner_id,skills) VALUES ('owner',ARRAY['TypeScript','React'])",
    );
    await pg.query(
      "UPDATE job_manager.observations SET payload = payload || $1::jsonb WHERE observation_key='a'",
      [
        JSON.stringify({
          stack: ["TS", "React", "Python"],
          requirements: "Python and React",
          fit: "TypeScript experience, Java is on the candidate resume",
        }),
      ],
    );
    const assessed = (await store.browse(base)).matches.get(role.id);
    assert.deepEqual(assessed, {
      status: "scored",
      percent: 67,
      total: 3,
      matched: ["React", "TypeScript"],
      missing: ["Python"],
    });
    assert.deepEqual((await store.detail(role.id)).match, assessed);
    await pg.query(
      "UPDATE job_manager.observations SET payload = payload || $1::jsonb WHERE observation_key='b'",
      [
        JSON.stringify({
          historical_evidence_text: "Stack: Python and Django Fit / gaps: prior React experience",
          structured_source: { stack: "Django" },
        }),
      ],
    );

    const [archived] = (
      await store.browse({ ...base, employer: "agency", availability: "historical" })
    ).rows;
    assert.deepEqual((await store.detail(archived!.id)).match, {
      status: "scored",
      matched: [],
      missing: ["Django", "Python"],
      total: 2,
      percent: 0,
    });
    assert.equal(archived?.last_checked, null);
    assert.equal(archived?.found_on, "2020-12-27");
    assert.deepEqual(
      (await store.browse({ ...base, found: "2" }, "2021-01-04")).rows.map((r) => r.id),
      [],
    );
    assert.equal(
      (await store.browse({ ...base, found: "2", query: "nonmatching" }, "2021-01-04")).total,
      0,
    );
    const [unknown] = (await store.browse({ ...base, availability: "unknown" })).rows;
    assert.equal(unknown?.first_observed, null);
    assert.equal(unknown?.found_on, null);
    assert.equal((await store.detail(unknown!.id)).match.status, "no-requirements");
    assert.deepEqual(
      (await store.browse({ ...base, found: "unknown" })).rows.map((r) => r.id),
      [unknown!.id],
    );
    assert.equal((await store.browse(base)).rows.at(-1)?.id, unknown!.id);
    await pg.query(
      "UPDATE job_manager.observations SET first_seen_raw='2021-01-04T01:00:00Z' WHERE observation_key='a'",
    );
    assert.equal((await store.detail(role.id)).lead.found_on, "2021-01-03");
    await pg.query(
      "UPDATE job_manager.observations SET first_seen_raw='2021-02-30' WHERE observation_key='a'",
    );
    assert.equal((await store.detail(role.id)).lead.found_on, jobDate());
    await pg.query(
      "UPDATE job_manager.observations SET status_observed='live official JD; availability unverified' WHERE observation_key='a'",
    );
    assert.equal((await store.detail(role.id)).lead.availability, "unknown");
    await pg.query(
      "UPDATE job_manager.observations SET source_url='https://lnkd.in/p/synthetic' WHERE observation_key='a'",
    );
    assert.equal((await store.browse({ ...base, source: "linkedin" })).total, 1);
    await pg.query(
      "UPDATE job_manager.observations SET source_url='https://lnkd.in.example.invalid/other' WHERE observation_key='a'",
    );
    assert.equal((await store.browse({ ...base, source: "linkedin" })).total, 0);
    const manual = {
      type: "add" as const,
      token: randomUUID(),
      company: "Example",
      title: "Manual role",
      listed_skills: "TypeScript and Rust",
      url: "",
      relevance: "",
    };
    const manualId = await store.change(manual);
    assert.equal(await store.change(manual), manualId);
    assert.equal((await store.detail(manualId)).lead.found_on, jobDate());
    assert.deepEqual((await store.detail(manualId)).match, {
      status: "scored",
      matched: ["TypeScript"],
      missing: ["Rust"],
      total: 2,
      percent: 50,
    });
    await assert.rejects(
      store.change({ ...manual, token: randomUUID(), found_on: "2099-12-31" }),
      /dates/,
    );
    assert.equal((await store.browse(base)).total, 4);
    const different = jobsStore(db, { ...owner, userId: "replacement" }, email);
    await assert.rejects(different.detail(manualId), /not found/);
    assert.equal((await different.detail(role.id)).match.status, "no-profile");
    const plan = {
      type: "plan" as const,
      id: role.id,
      revision: 0,
      stage: "pursuing" as const,
      next_action: "Practice SQL",
      follow_up: "2026-12-04",
    };
    await store.change(plan);
    assert.equal((await store.detail(role.id)).events.length, 0);
    await assert.rejects(store.change(plan), /another tab/);
    assert.equal((await store.browse({ ...base, board: true })).total, 1);
    const entry = {
      type: "event" as const,
      id: role.id,
      token: randomUUID(),
      kind: "interview" as const,
      occurred_on: jobDate(),
      round_type: "Technical",
      round_outcome: "Passed",
      rating: 8,
      detail: "Technical round",
      practice: "Practice joins",
    };
    await store.change(entry);
    await store.change(entry);
    await assert.rejects(store.change({ ...entry, occurred_on: "2099-12-30" }), /dates/);
    const record = await store.detail(role.id);
    assert.equal(record.events.length, 1);
    assert.equal(record.events[0]?.practice, "Practice joins");
    assert.equal(record.lead.follow_up, plan.follow_up);
    assert.equal((await different.detail(role.id)).events.length, 0);
    assert.equal((await different.browse({ ...base, board: true })).total, 0);
    await store.change({ ...plan, revision: 1, stage: null });
    assert.equal((await store.browse({ ...base, board: true })).total, 0);
    assert.equal((await store.detail(role.id)).events.length, 1);
    const slot = await store.linearSlot(role.id);
    assert.equal((await store.linearSlot(role.id)).linear_id, slot.linear_id);
    assert.equal((await pg.query("SELECT * FROM job_manager.observations")).rows.length, 2);
    await pg.exec(await readFile("integrations/jobs/005_job_heuristics_coverage.sql", "utf8"));
    await pg.exec(await readFile("integrations/jobs/006_posted_dates.sql", "utf8"));
    await pg.exec("CREATE ROLE nakama_jobs_app");
    await pg.exec(await readFile("integrations/jobs/runtime-grants.sql", "utf8"));
    await pg.exec("SET ROLE nakama_jobs_app");
    assert.equal((await store.browse(base)).total, 4);
    await store.change({ ...plan, revision: 2 });
    await assert.rejects(pg.query("SELECT * FROM job_manager.observations"), /permission denied/);
    await assert.rejects(pg.query("DELETE FROM nakama_jobs.events"), /permission denied/);
    await assert.rejects(
      pg.query("UPDATE nakama_jobs.resume_profiles SET skills=ARRAY['Rust']"),
      /permission denied/,
    );
    const backdated = await store.change({
      ...manual,
      token: randomUUID(),
      found_on: "2020-12-28",
    });
    assert.equal((await store.detail(backdated)).lead.found_on, "2020-12-28");
    // A later page should still fall in discovery order when many newer leads are added.
    await pg.query(
      "INSERT INTO nakama_jobs.manual_leads(id,owner_id,company,title,first_observed) SELECT 'm-'||gen_random_uuid(),'owner','Sample','Role '||n,'2021-01-05' FROM generate_series(1,45) n",
    );
    const pageOne = await store.browse(base);
    const pageTwo = await store.browse({ ...base, page: 2 });
    const clamped = await store.browse({ ...base, page: 1000000 });
    assert.equal(pageOne.rows.length + pageTwo.rows.length, pageOne.total);
    assert.equal(pageTwo.total, pageOne.total);
    assert.equal(clamped.page, 2);
    assert.deepEqual(clamped.rows, pageTwo.rows);
    const empty = await store.browse({ ...base, query: "no such lead", page: 1000000 });
    assert.deepEqual(empty, {
      rows: [],
      total: 0,
      page: 1,
      matches: new Map(),
      postingDates: new Map(),
    });
    assert.deepEqual(
      pageTwo.rows.slice(-3).map((r) => r.id),
      [backdated, archived!.id, unknown!.id],
    );
    const best = await store.change({
      ...manual,
      token: randomUUID(),
      found_on: "2019-01-01",
      listed_skills: "React",
    });
    const byMatch = { ...base, sort: "match" as const };
    const high = await store.browse(byMatch);
    const low = await store.browse({ ...byMatch, direction: "asc" });
    assert.deepEqual(
      high.rows.slice(0, 5).map((r) => r.id),
      [best, role.id, manualId, backdated, archived!.id],
    );
    assert.deepEqual(
      low.rows.slice(0, 5).map((r) => r.id),
      [archived!.id, manualId, backdated, role.id, best],
    );
    for (const direction of ["asc", "desc"] as const) {
      const first = direction === "asc" ? low : high;
      const second = await store.browse({ ...byMatch, direction, page: 2 });
      assert.equal(first.rows.length, 40);
      const all = [...first.rows, ...second.rows];
      assert.equal(new Set(all.map((r) => r.id)).size, first.total);
      assert.ok(second.rows.every((r) => second.matches.get(r.id)?.status !== "scored"));
      const filtered = await store.browse({ ...byMatch, direction, employer: "direct" });
      assert.deepEqual(
        filtered.rows.map((r) => r.id),
        [role.id],
      );
    }
    const oldest = { ...base, sort: "date" as const, direction: "asc" as const };
    assert.equal((await store.browse(oldest)).rows[0]?.id, best);
    assert.equal((await store.browse({ ...oldest, page: 2 })).rows.at(-1)?.id, unknown!.id);
    const earliest = await store.change({ ...manual, token: randomUUID(), found_on: "2026-11-02" });
    const earliestWeek = await store.browse({ ...base, found: "4+" }, "2026-12-03");
    assert.deepEqual(
      earliestWeek.rows.map((r) => r.id),
      [earliest],
    );
  } finally {
    await pg.close();
  }
});
test("Linear handoff verifies privacy, retries one stable issue, and sends only the approved title", async () => {
  const id = randomUUID(),
    teamId = randomUUID(),
    title = "Prepare questions",
    url = "https://linear.app/sample/issue/SAMPLE-1";
  let isPrivate = false,
    created = false,
    creates = 0;
  const send: typeof fetch = async (_url, params) => {
    const body = JSON.parse(String(params?.body));
    const team = { id: teamId, visibility: isPrivate ? "private" : "public" };
    const issue = { id, url, team };
    if (body.query.startsWith("mutation")) {
      assert.deepEqual(body.variables.input, { id, teamId, title });
      creates++;
      created = true;
      throw new Error("reply lost");
    }
    return Response.json({ data: { team, issues: { nodes: created ? [issue] : [] } } });
  };
  await assert.rejects(createPrivateJobIssue(id, title, teamId, "test", send), /private/);
  assert.equal(creates, 0);
  isPrivate = true;
  await assert.rejects(createPrivateJobIssue(id, title, teamId, "test", send), /reply lost/);
  assert.equal(await createPrivateJobIssue(id, title, teamId, "test", send), url);
  assert.equal(creates, 1);
});

test("discovery weeks use Monday boundaries across years, and each age has a text label and grayscale treatment", () => {
  const today = "2021-01-04";
  for (const [date, weeks, label, color] of [
    [today, 0, "This week", "--theme-selected"],
    ["2021-01-03", 1, "Last week", "--theme-selected"],
    ["2020-12-27", 2, "{count} weeks ago", "bg-bg"],
    ["2020-12-20", 3, "{count} weeks ago", "bg-bg"],
    ["2020-12-14", 3, "{count} weeks ago", "bg-bg"],
    ["2020-12-13", 4, "{count} weeks ago", "text-muted"],
    ["2020-12-06", 5, "{count} weeks ago", "text-muted"],
    [null, null, "Unknown date", "muted"],
  ] as const) {
    assert.equal(weeksSinceFound(date, today), weeks);
    assert.equal(weekLabel(weeks), label);
    assert.ok(weekColors(weeks).includes(color));
  }
  assert.equal(weeksSinceFound("2020-12-28", "2021-01-03"), 0);
});

test("job discovery filters do not offer or match weeks before November 2", () => {
  assert.deepEqual(
    availableFoundFilters("2026-11-11")
      .map(([key]) => key)
      .sort(),
    ["0", "1", "unknown"],
  );
  assert.deepEqual(foundRange("1", "2026-11-11"), { since: "2026-11-02", until: "2026-11-09" });
  assert.ok(!availableFoundFilters("2026-11-30").every(([key]) => key !== "4+"));
  assert.deepEqual(foundRange("4+", "2026-12-03"), { since: "2026-11-02", until: "2026-11-09" });
  assert.equal(foundRange("unknown", "2026-11-11"), null);
});

test("résumé skills use word boundaries, aliases and distinct listed skills", () => {
  assert.deepEqual(listedSkills("Next.js JavaScript JavaScript React Native C++ C# Golang"), [
    "C#",
    "C++",
    "Go",
    "JavaScript",
    "Next.js",
    "React Native",
  ]);
  assert.deepEqual(listedSkills("go to the rest of the team, expressiveness and JavaBeans"), []);
  assert.deepEqual(resumeMatch(new Set(["PostgreSQL"]), "Postgres / PostgreSQL and PHP"), {
    status: "scored",
    percent: 50,
    total: 2,
    matched: ["PostgreSQL"],
    missing: ["PHP"],
  });
});

test("only job-level Waiting expires and a late final reply preserves the silent period and every round", async () => {
  const pg = new PGlite();
  const db: Database = { query: (q, v) => pg.query(q, v), transaction: (fn) => pg.transaction(fn) };
  try {
    for (const path of [
      "tests/fixtures/job-evidence.sql",
      ...["001_workspace", "002_found_dates", "003_resume_match", "004_interview_workflow"].map(
        (m) => "integrations/jobs/" + m + ".sql",
      ),
    ])
      await pg.exec(await readFile(path, "utf8"));
    const email = "owner@example.invalid";
    const store = jobsStore(db, { userId: "owner", verifiedEmails: [email] }, email);
    const role = (await store.browse(base)).rows[0]!;
    const plan = { type: "plan" as const, id: role.id, next_action: "", follow_up: null };
    await store.change({ ...plan, revision: 0, stage: "screening" });
    const round = {
      type: "event" as const,
      id: role.id,
      occurred_on: jobDate(),
      detail: "Review",
      practice: "Practice joins",
      rating: 8,
      round_type: "HR",
      round_outcome: "Completed",
    };
    await store.change({ ...round, kind: "screening", token: randomUUID() });
    await store.change({ ...plan, revision: 1, stage: "interview" });
    for (const round_type of ["Technical", "Team"])
      await store.change({ ...round, kind: "interview", round_type, token: randomUUID() });
    await pg.query(
      "UPDATE nakama_jobs.stage_history SET started_at=now()-interval '30 days' WHERE stage='interview'",
    );
    assert.equal((await store.detail(role.id)).lead.stage, "interview");
    await assert.rejects(
      store.change({ ...plan, revision: 2, stage: "ghosted" }),
      /current job stage/,
    );
    await store.change({ ...plan, revision: 2, stage: "waiting" });
    await pg.query(
      "UPDATE nakama_jobs.stage_history SET started_at=now()-interval '335 hours' WHERE stage='waiting'",
    );
    assert.equal((await store.detail(role.id)).lead.stage, "waiting");
    assert.equal((await store.browse({ ...base, board: true })).rows[0]?.stage, "waiting");
    assert.equal((await store.browse({ ...base, finished: true })).total, 0);
    await pg.query(
      "UPDATE nakama_jobs.stage_history SET started_at=now()-interval '336 hours' WHERE stage='waiting'",
    );
    assert.equal((await store.browse({ ...base, board: true })).total, 0);
    const finished = await store.browse({ ...base, finished: true, finishedStage: "ghosted" });
    assert.equal(finished.rows[0]?.stage, "ghosted");
    assert.ok(finished.rows[0]?.finished_at);
    assert.equal(
      (await store.browse({ ...base, finished: true, finishedStage: "accepted" })).total,
      0,
    );
    await assert.rejects(
      store.change({ ...plan, revision: 3, previous_stage: "waiting", stage: "waiting" }),
      /another tab/,
    );
    const contactTime = (
      await pg.query<{ time: string }>(
        "SELECT to_char(now() AT TIME ZONE 'America/Montevideo','YYYY-MM-DD\"T\"HH24:MI') AS time",
      )
    ).rows[0]!.time;
    const outreach = {
      type: "event" as const,
      kind: "outreach" as const,
      id: role.id,
      occurred_on: contactTime.slice(0, 10),
      contact_at: contactTime,
      contact_method: "email" as const,
      detail: "Follow-up",
      practice: "",
      follow_up: null,
    };
    await store.change({
      ...outreach,
      token: randomUUID(),
      direction: "outbound",
      response: "no_reply",
    });
    assert.equal((await store.detail(role.id)).lead.stage, "ghosted");
    const reply = {
      ...outreach,
      token: randomUUID(),
      direction: "inbound" as const,
      response: "reply" as const,
      decision: "accepted" as const,
      revision: 3,
    };
    // Make the silence end unambiguously before the reply, including its minute precision.
    await pg.query(
      "UPDATE nakama_jobs.stage_history SET started_at=now()-interval '337 hours' WHERE stage='waiting'",
    );
    await store.change(reply);
    await store.change(reply);
    const data = await store.detail(role.id);
    assert.equal(data.lead.stage, "accepted");
    assert.equal(
      (await store.browse({ ...base, finished: true, finishedStage: "ghosted" })).total,
      0,
    );
    const accepted = await store.browse({ ...base, finished: true, finishedStage: "accepted" });
    assert.equal(accepted.rows[0]?.id, role.id);
    assert.ok(accepted.rows[0]?.finished_at);
    assert.equal((await store.browse({ ...base, board: true })).total, 0);
    assert.equal(data.events.filter((e) => e.rating === 8).length, 3);
    assert.equal(data.events.filter((e) => e.kind === "outreach").length, 2);
    assert.deepEqual(
      data.stages
        .filter((e) => e.stage === "ghosted" || e.stage === "accepted")
        .map((e) => e.stage),
      ["accepted", "ghosted"],
    );
  } finally {
    await pg.close();
  }
});

test("Finished Processes lists only current outcomes for this owner and paginates by outcome time", async () => {
  const pg = new PGlite();
  const db: Database = { query: (q, v) => pg.query(q, v), transaction: (fn) => pg.transaction(fn) };
  try {
    for (const path of [
      "tests/fixtures/job-evidence.sql",
      ...["001_workspace", "002_found_dates", "003_resume_match", "004_interview_workflow"].map(
        (m) => "integrations/jobs/" + m + ".sql",
      ),
    ])
      await pg.exec(await readFile(path, "utf8"));
    const email = "owner@example.invalid";
    const store = jobsStore(db, { userId: "owner", verifiedEmails: [email] }, email);
    await pg.exec(`
      INSERT INTO nakama_jobs.manual_leads(id,owner_id,company,title,first_observed)
      SELECT 'm-'||md5(n::text)::uuid::text, CASE WHEN n=45 THEN 'other' ELSE 'owner' END,
       'Fixture staffing', 'Process '||n::text, '2025-02-01'::date - n
      FROM generate_series(1,45) n;
      INSERT INTO nakama_jobs.tracking(owner_id,lead_id,stage)
      SELECT CASE WHEN n=45 THEN 'other' ELSE 'owner' END, 'm-'||md5(n::text)::uuid::text,
       CASE WHEN n=42 THEN 'closed' WHEN n=43 THEN 'interview'
       WHEN n=44 THEN NULL WHEN n=2 THEN 'accepted' ELSE 'rejected' END
      FROM generate_series(1,45) n;
      INSERT INTO nakama_jobs.stage_history(owner_id,lead_id,stage,started_at)
      SELECT CASE WHEN n=45 THEN 'other' ELSE 'owner' END, 'm-'||md5(n::text)::uuid::text,
       CASE WHEN n=2 THEN 'accepted' ELSE 'rejected' END, '2025-03-01'::timestamptz + n * interval '1 day'
      FROM generate_series(1,45) n WHERE n<=41 OR n=45;
    `);
    const filters = { ...base, finished: true, query: "Fixture staffing" };
    const page = await store.browse(filters);
    assert.equal(page.total, 42);
    assert.equal(page.rows.length, 40);
    assert.equal(page.rows[0]?.title, "Process 41");
    const last = await store.browse({ ...filters, page: 900 });
    assert.equal(last.page, 2);
    assert.deepEqual(
      last.rows.map((r) => [r.title, r.stage, Boolean(r.finished_at)]),
      [
        ["Process 1", "rejected", true],
        ["Process 42", "closed", false],
      ],
    );
    assert.equal(
      (await store.browse({ ...filters, direction: "asc" })).rows[0]?.title,
      "Process 1",
    );
    assert.equal(
      (await store.browse({ ...filters, finishedStage: "accepted" })).rows[0]?.title,
      "Process 2",
    );
    assert.equal((await store.browse({ ...filters, finishedStage: "rejected" })).total, 40);
    assert.equal((await store.browse({ ...filters, query: "no such job", page: 12 })).page, 1);
    assert.deepEqual(
      (await store.browse({ ...base, board: true })).rows.map((r) => r.title),
      ["Process 43"],
    );
    assert.equal((await store.browse({ ...base, query: "Fixture staffing" })).total, 44);
    assert.equal((await store.detail(page.rows[0]!.id)).lead.stage, "rejected");
    const legacy = jobsStore(db, { userId: "owner", verifiedEmails: [email] }, email, false);
    const legacyClosed = await legacy.browse({ ...filters, finishedStage: "closed" });
    assert.equal(legacyClosed.rows[0]?.stage, "closed");
    assert.equal(legacyClosed.rows[0]?.finished_at, null);
  } finally {
    await pg.close();
  }
});

test("posting dates use only exact publication evidence, independently of date found", async () => {
  const pg = new PGlite();
  const db: Database = { query: (q, v) => pg.query(q, v), transaction: (fn) => pg.transaction(fn) };
  const email = "owner@example.invalid";
  const owner = { userId: "owner", verifiedEmails: [email] };
  try {
    for (const file of [
      "tests/fixtures/job-evidence.sql",
      "integrations/jobs/001_workspace.sql",
      "integrations/jobs/002_found_dates.sql",
      "integrations/jobs/003_resume_match.sql",
    ]) {
      await pg.exec(await readFile(file, "utf8"));
    }
    const noView = await jobsStore(db, owner, email, false).browse(base);
    assert.equal(noView.total, 3);
    assert.equal(noView.postingDates.size, 0);
    await pg.exec(await readFile("integrations/jobs/006_posted_dates.sql", "utf8"));
    await pg.exec(`
      UPDATE job_manager.observations SET payload = payload || '{"published_at_official":"2026-01-03T01:40:00.123+00:00"}' WHERE observation_key='a';
      UPDATE job_manager.observations SET payload = payload || '{"posting_date":"2026-02-30","posting_age":"2 days ago","published_at_source":"2099-10-13T10:02:00Z","report_date_not_verification":"2026-01-01"}' WHERE observation_key='b';
      INSERT INTO job_manager.observations(observation_key,opportunity_key,observed_date,payload) VALUES
        ('repost','fixture','2026-01-13','{"posting_date":"2026-01-12"}'),
        ('timeless','undated',NULL,'{"structured_source":{"posting_date_published":"2026-01-01"}}');
      CREATE ROLE dates_reader;
      GRANT USAGE ON SCHEMA nakama_jobs TO dates_reader;
      GRANT SELECT ON nakama_jobs.posted_dates TO dates_reader;
    `);
    await pg.exec("SET ROLE dates_reader");
    const projected = await pg.query("SELECT id,posted_on::text FROM nakama_jobs.posted_dates");
    assert.equal(projected.rows.length, 2);
    await assert.rejects(
      pg.query("SELECT payload FROM job_manager.observations"),
      /permission denied/,
    );
    await pg.exec("RESET ROLE");
    for (const sort of ["date", "match"] as const) {
      const { rows, postingDates } = await jobsStore(db, owner, email, false, true).browse({
        ...base,
        sort,
      });
      const exact = rows.find((r) => r.title === "Platform engineer")!;
      const archived = rows.find((r) => r.title === "Archived designer")!;
      const undated = rows.find((r) => r.title === "Unknown role")!;
      assert.equal(exact.found_on, "2026-01-13");
      assert.equal(postingDates.get(exact.id), "2026-01-02");
      assert.equal(archived.found_on, "2020-12-27");
      assert.equal(postingDates.get(archived.id), undefined);
      assert.equal(undated.found_on, null);
      assert.equal(postingDates.get(undated.id), "2026-01-01");
    }
  } finally {
    await pg.close();
  }
});

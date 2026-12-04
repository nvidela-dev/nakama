import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { homeMetrics } from "../src/features/shell/server/home-metrics";
import { homeActivity } from "../src/features/shell/server/home-activity-store";
import { jobsStore } from "../src/features/jobs/server/store";
import { projectService } from "../src/features/projects/server/projects";
import type { Database } from "../src/server/database/database";

const asDatabase = (pg: PGlite): Database => ({
  query: (q, v) => pg.query(q, v),
  transaction: (fn) => pg.transaction(fn),
});
const owner = { userId: "owner", verifiedEmails: ["owner@example.test"] };
const collaborator = { userId: "collaborator", verifiedEmails: ["collab@example.test"] };
const other = { userId: "other", verifiedEmails: ["other@example.test"] };

test("Home activity observes membership before returning events across three distinct workspaces", async () => {
  const pg = new PGlite();
  const jobs = new PGlite();
  const db = asDatabase(pg);
  const jobsDb = asDatabase(jobs);
  const projects = projectService(db);
  const noJobs = () => {
    assert.fail("An unprivileged session must not open the Jobs database");
  };
  try {
    for (const name of (await readdir("migrations")).filter((n) => n.endsWith(".sql")).sort())
      await pg.exec(await readFile(`migrations/${name}`, "utf8"));
    await jobs.exec(await readFile("tests/fixtures/job-evidence.sql", "utf8"));
    for (const name of (await readdir("integrations/jobs"))
      .filter((n) => /^\d+_.+\.sql$/.test(n))
      .sort())
      await jobs.exec(await readFile(`integrations/jobs/${name}`, "utf8"));
    const adminEmail = owner.verifiedEmails[0];
    assert.deepEqual(await homeActivity(db, () => jobsDb, owner, adminEmail), []);
    assert.deepEqual(
      await homeActivity(db, noJobs, { userId: "", verifiedEmails: [] }, adminEmail),
      [],
    );

    const shared = await projects.create(owner, {
      name: "Shared exploration",
      description: "Sample",
    });
    const privateProject = await projects.create(other, {
      name: "Nonmember secret",
      description: "Sample",
    });
    const invite = await projects.invite(owner, shared, collaborator.verifiedEmails[0]);
    await projects.accept(collaborator, invite.token);
    await db.query(
      "UPDATE project_activity SET created_at='2025-01-03T10:00:00Z' WHERE project_id=$1",
      [shared],
    );
    assert.notEqual(shared, privateProject);

    const prospect = randomUUID();
    await db.query("INSERT INTO prospect_catalogues(id,owner_id) VALUES('business','owner')");
    await db.query(
      "INSERT INTO prospect_memberships(catalogue_id,user_id,display_name,role) VALUES('business','owner','Owner','owner'), ('business','collaborator','Collaborator','member')",
    );
    await db.query(
      "INSERT INTO prospect_catalogue_grants(catalogue_id,user_id) VALUES('business','collaborator')",
    );
    await db.query(
      "INSERT INTO prospects(catalogue_id,id,name) VALUES('business',$1,'Consultancy record')",
      [prospect],
    );
    await db.query(
      `INSERT INTO prospect_events(catalogue_id,prospect_id,kind,actor_id,actor_name,note,created_at,profile_changes)
      VALUES('business',$1,'call','owner','Owner','call content must not reach Home','2025-01-04T14:30:00Z',NULL),
        ('business',$1,'stage','owner','Owner','','2025-01-01T12:00:00Z','{"from":"ready","to":"negotiating","private":"must not reach"}'),
        ('business',$1,'stage','owner','Owner','','2025-01-01T11:30:00Z','{"from":"negotiating","to":"negotiating","board":"added"}'),
        ('business',$1,'stage','owner','Owner','','2025-01-01T11:00:00Z',NULL)`,
      [prospect],
    );

    const ownerRole = "m-" + randomUUID();
    const otherRole = "m-" + randomUUID();
    for (const [ownerId, id] of [
      [owner.userId, ownerRole],
      [other.userId, otherRole],
    ]) {
      await jobsDb.query(
        "INSERT INTO nakama_jobs.manual_leads(id,owner_id,company,title,first_observed) VALUES($1,$2,'Example Company',$3,'2025-01-01')",
        [id, ownerId, id],
      );
      await jobsDb.query("INSERT INTO nakama_jobs.tracking(owner_id,lead_id) VALUES($1,$2)", [
        ownerId,
        id,
      ]);
      await jobsDb.query(
        `INSERT INTO nakama_jobs.events(id,owner_id,lead_id,kind,occurred_on,detail,recorded_at)
        VALUES($1,$2,$3,'interview','2025-01-05','interview notes must stay in Jobs','2026-01-01')`,
        [randomUUID(), ownerId, id],
      );
    }

    const items = await homeActivity(db, () => jobsDb, owner, adminEmail);
    assert.deepEqual(
      items.map(({ source, action, href }) => [source, action, href]),
      [
        ["jobs", "Interview logged", `/jobs?role=${ownerRole}`],
        ["consultancy", "Call logged", `/prospects?business=${prospect}`],
        ["explorations", "Exploration created", `/projects/${shared}`],
        ["consultancy", "changed from {from} to {to}", `/prospects?business=${prospect}`],
        ["consultancy", "was added to the board", `/prospects?business=${prospect}`],
        ["consultancy", "had a sales stage update", `/prospects?business=${prospect}`],
      ],
    );
    assert.equal((await jobsStore(jobsDb, owner, adminEmail).detail(ownerRole)).lead.id, ownerRole);
    assert.deepEqual(items[3]?.actionValues, { from: "Ready to call", to: "Negotiating" });
    assert.equal(items[4]?.actionValues, undefined);
    assert.equal(items[5]?.actionValues, undefined);
    assert.equal(items[0]?.dateOnly, true);
    assert.equal(items[1]?.dateOnly, undefined);
    assert.equal(items[0]?.occurredAt, "2025-01-05T03:00:00.000000Z");
    assert.equal(new Set(items.map((item) => item.id)).size, items.length);
    assert.ok(!JSON.stringify(items).includes(otherRole));
    assert.doesNotMatch(
      JSON.stringify(items),
      /must not reach|must stay|Nonmember secret|invitation/i,
    );
    assert.deepEqual(
      (await homeActivity(db, noJobs, collaborator, adminEmail)).map(({ title }) => title),
      ["Shared exploration"],
    );
    const readMetrics = (person = owner) =>
      homeMetrics(db, person === owner ? () => jobsDb : noJobs, person, adminEmail, "2025-01-09");
    const expiredRole = "m-" + randomUUID();
    await jobsDb.query(
      "INSERT INTO nakama_jobs.manual_leads(id,owner_id,company,title,first_observed) VALUES($1,'owner','Example','Expired','2025-01-01')",
      [expiredRole],
    );
    await jobsDb.query(
      "INSERT INTO nakama_jobs.tracking(owner_id,lead_id,stage) VALUES('owner',$1,'waiting')",
      [expiredRole],
    );
    await jobsDb.query(
      "INSERT INTO nakama_jobs.stage_history(owner_id,lead_id,stage,started_at) VALUES('owner',$1,'waiting',now()-interval '336 hours')",
      [expiredRole],
    );
    await jobsDb.query("UPDATE nakama_jobs.tracking SET stage='applied' WHERE owner_id='other'");
    await jobsDb.query(
      "UPDATE nakama_jobs.tracking SET stage='interview' WHERE owner_id='owner' AND lead_id=$1",
      [ownerRole],
    );
    await db.query(
      "UPDATE prospects SET status='ready',assignee_id='owner',on_board=true WHERE id=$1",
      [prospect],
    );
    await db.query(
      "INSERT INTO prospects(catalogue_id,id,name,status,assignee_id,on_board) VALUES('business',$1,'Not on board','ready','owner',false),('business',$2,'Won','deal','owner',true),('business',$3,'Someone else','ready','collaborator',true)",
      [randomUUID(), randomUUID(), randomUUID()],
    );
    const archived = await projects.create(owner, { name: "Archived", description: "Excluded" });
    await projects.setArchived(owner, archived, true);
    await db.query(
      "UPDATE project_activity SET created_at='2025-01-02T00:00:00Z' WHERE project_id=$1",
      [archived],
    );
    // One discovery with two sightings, plus one of the two owners’ manual leads.
    await jobsDb.query(
      "UPDATE job_manager.observations SET observed_date='2025-01-06' WHERE observation_key='a'",
    );
    await jobsDb.query(`INSERT INTO job_manager.observations(observation_key,opportunity_key,observed_date,payload)
      VALUES ('repeat','fixture','2025-01-09','{}')`);
    await jobsDb.query(
      "UPDATE nakama_jobs.manual_leads SET first_observed='2025-01-09' WHERE id=ANY($1::text[])",
      [[ownerRole, otherRole]],
    );
    await db.query(`UPDATE prospects SET found_on=CASE name
      WHEN 'Not on board' THEN DATE '2025-01-06' WHEN 'Someone else' THEN DATE '2025-01-09'
      WHEN 'Won' THEN DATE '2025-01-10' ELSE DATE '2025-01-05' END`);
    assert.deepEqual(await readMetrics(), {
      explorations: { active: 1, withFlow: 0, withoutFlow: 1, parked: 0, finished: 0 },
      consultancy: {
        active: 1,
        foundThisWeek: 2,
        stages: [
          { stage: "assess_fit", label: "Assess fit", count: 0 },
          { stage: "ready", label: "Ready to call", count: 1 },
          { stage: "attempted_contact", label: "Attempted contact", count: 0 },
          { stage: "in_conversation", label: "In conversation", count: 0 },
          { stage: "proposal_sent", label: "Proposal sent", count: 0 },
          { stage: "negotiating", label: "Negotiating", count: 0 },
        ],
      },
      jobs: {
        active: 1,
        foundThisWeek: 2,
        stages: [
          { stage: "pursuing", label: "Pursuing", count: 0 },
          { stage: "applied", label: "Applied", count: 0 },
          { stage: "screening", label: "Screening", count: 0 },
          { stage: "interview", label: "Interviewing", count: 1 },
          { stage: "waiting", label: "Waiting", count: 0 },
        ],
      },
    });
    assert.deepEqual(await readMetrics(collaborator), {
      explorations: { active: 1, withFlow: 0, withoutFlow: 1, parked: 0, finished: 0 },
      consultancy: null,
      jobs: null,
    });
    await projects.remove(owner, shared, collaborator.userId);
    assert.equal((await readMetrics(collaborator)).explorations.active, 0);
    assert.deepEqual(await homeActivity(db, noJobs, collaborator, adminEmail), []);

    for (let n = 0; n < 25; n++)
      await db.query(
        `INSERT INTO prospect_events(catalogue_id,prospect_id,kind,actor_id,actor_name,created_at)
        VALUES('business',$1,'call','owner','Owner','2025-01-07T00:00:00Z'::timestamptz + $2::int * interval '1 microsecond')`,
        [prospect, n],
      );
    const newest = await homeActivity(db, () => jobsDb, owner, adminEmail);
    assert.equal(newest.length, 18);
    assert.equal(newest[0]?.occurredAt, "2025-01-07T00:00:00.000024Z");
    assert.equal(newest.at(-1)?.occurredAt, "2025-01-07T00:00:00.000007Z");
  } finally {
    await Promise.all([pg.close(), jobs.close()]);
  }
});

test("prospect discovery dates survive backfill, reimports and manual updates", async () => {
  const pg = new PGlite();
  try {
    for (const file of ["025_prospect_workflow.sql", "026_prospect_source.sql"])
      await pg.exec(await readFile(`migrations/${file}`, "utf8"));
    const imported = randomUUID(),
      undated = randomUUID(),
      fresh = randomUUID();
    await pg.exec("INSERT INTO prospect_catalogues VALUES('business','owner')");
    await pg.query(
      "INSERT INTO prospects(catalogue_id,id,name) VALUES('business',$1,'Imported'),('business',$2,'Unknown')",
      [imported, undated],
    );
    await pg.exec(
      "INSERT INTO prospect_imports(catalogue_id,digest,byte_size,imported_by) VALUES('business',repeat('a',64),1,'owner')",
    );
    await pg.query(
      `INSERT INTO prospect_sources(catalogue_id,prospect_id,source_rank,digest,payload)
      VALUES ('business',$1,2,repeat('a',64),'{"dossier":{"created_at":"2025-01-06T02:59:59Z"}}')`,
      [imported],
    );
    await pg.exec(await readFile("migrations/041_prospect_discovery_date.sql", "utf8"));
    const found = async (id: string) =>
      (
        await pg.query<{ day: string | null }>(
          "SELECT found_on::text AS day FROM prospects WHERE id=$1",
          [id],
        )
      ).rows[0]?.day;
    assert.equal(await found(imported), "2025-01-05");
    assert.equal(await found(undated), null);
    await pg.query("INSERT INTO prospects(catalogue_id,id,name) VALUES('business',$1,'Fresh')", [
      fresh,
    ]);
    assert.equal(
      await found(fresh),
      (
        await pg.query<{ day: string }>(
          "SELECT (now() AT TIME ZONE 'America/Montevideo')::date::text AS day",
        )
      ).rows[0]?.day,
    );
    for (const [created, expected] of [
      ["2025-01-09", "2025-01-05"],
      ["2025-01-04", "2025-01-04"],
      ["2025-02-31", "2025-01-04"],
    ]) {
      await pg.query(
        "UPDATE prospect_sources SET payload=jsonb_build_object('dossier',jsonb_build_object('created_at',$2::text)) WHERE prospect_id=$1",
        [imported, created],
      );
      assert.equal(await found(imported), expected);
    }
    await pg.query("UPDATE prospects SET name='Updated' WHERE id=$1", [imported]);
    assert.equal(await found(imported), "2025-01-04");
  } finally {
    await pg.close();
  }
});

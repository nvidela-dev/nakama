import { z } from "zod";
import { isAppAdmin } from "@/features/access/server/app-access";
import { weekStart } from "@/features/jobs/discovery-weeks";
import { activeBoardStages, jobDate, jobStages } from "@/features/jobs/model";
import { availableSalesStages, isProspectStatus, statusLabel } from "@/features/prospects/model";
import { catalogueId } from "@/features/prospects/server/access";
import type { Queryable } from "@/server/database/database";
import { queryRows, required } from "@/server/database/query";
import type { Actor } from "@/shared/contracts/actor";
import type { HomeMetrics, HomePipelineMetrics } from "../model";

const count = z.number().int().nonnegative();
const stageCount = z.object({ stage: z.string(), count });
const explorationCounts = z.object({
  active: count,
  withFlow: count,
  withoutFlow: count,
  parked: count,
  finished: count,
});
const availability = z.object({ ready: z.boolean() });
const weeklyCount = z.object({ count: count.nullable() });
type Week = { since: string; today: string };

function pipeline(
  rows: z.infer<typeof stageCount>[],
  visible: readonly string[],
  getLabel: (stage: string) => string,
): HomePipelineMetrics {
  const counts = new Map(visible.map((stage) => [stage, 0]));
  for (const row of rows) counts.set(row.stage, row.count);
  const stages = Array.from(counts, ([stage, count]) => ({ stage, label: getLabel(stage), count }));
  return { active: stages.reduce((total, item) => total + item.count, 0), stages };
}

async function explorationMetrics(db: Queryable, userId: string) {
  return required(
    (
      await queryRows(
        db,
        explorationCounts,
        `
    SELECT count(*) FILTER (WHERE f.project_state IS NULL OR f.project_state='active')::int AS active,
      count(*) FILTER (WHERE f.project_state='active')::int AS "withFlow",
      count(*) FILTER (WHERE f.project_id IS NULL)::int AS "withoutFlow",
      count(*) FILTER (WHERE f.project_state='parked')::int AS parked,
      count(*) FILTER (WHERE f.project_state='finished_enough')::int AS finished
    FROM project_memberships m JOIN projects p ON p.id=m.project_id
    LEFT JOIN project_flows f ON f.project_id=p.id
    WHERE m.user_id=$1 AND NOT p.archived
  `,
        [userId],
      )
    )[0],
  );
}

async function consultancyMetrics(db: Queryable, userId: string, week: Week) {
  const [schema] = await queryRows(
    db,
    availability.extend({ reviews: z.boolean(), stages: z.array(z.string()), dated: z.boolean() }),
    `
    SELECT to_regclass('prospect_call_reviews') IS NOT NULL AS reviews,
      EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('prospects')
        AND attname='found_on' AND NOT attisdropped) AS dated,
      ARRAY(SELECT enumlabel::text FROM pg_enum WHERE enumtypid=to_regtype('prospect_status')) AS stages,
      EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('prospects')
      AND attname='on_board' AND NOT attisdropped) AS ready
  `,
  );
  if (!schema?.ready) return null;
  const [access] = await queryRows(
    db,
    weeklyCount,
    `SELECT ${
      schema.dated
        ? `(SELECT count(*)::int FROM prospects p
         WHERE p.catalogue_id=m.catalogue_id AND p.found_on BETWEEN $3::date AND $4::date)`
        : "NULL::int"
    } AS count
     FROM prospect_memberships m WHERE m.catalogue_id=$1 AND m.user_id=$2 AND m.role='owner'`,
    schema.dated ? [catalogueId, userId, week.since, week.today] : [catalogueId, userId],
  );
  if (!access) return null;
  const active = pipeline(
    await queryRows(
      db,
      stageCount,
      `
    SELECT p.status::text AS stage,count(*)::int AS count
    FROM prospect_memberships m JOIN prospects p ON p.catalogue_id=m.catalogue_id
    WHERE m.catalogue_id=$1 AND m.user_id=$2 AND m.role='owner'
      AND p.assignee_id=m.user_id AND p.on_board AND p.status NOT IN ('deal','rejected')
    GROUP BY p.status ORDER BY p.status
  `,
      [catalogueId, userId],
    ),
    availableSalesStages(schema.stages, schema.reviews).filter(
      (stage) => stage !== "deal" && stage !== "rejected",
    ),
    (stage) => (isProspectStatus(stage) ? statusLabel[stage] : stage),
  );
  return { ...active, foundThisWeek: access.count };
}

async function jobMetrics(db: Queryable, userId: string, week: Week) {
  const [schema] = await queryRows(
    db,
    availability.extend({ workflow: z.boolean(), dated: z.boolean() }),
    `
    SELECT to_regclass('nakama_jobs.tracking') IS NOT NULL AS ready,
      to_regclass('nakama_jobs.stage_history') IS NOT NULL AS workflow,
      coalesce(has_table_privilege(to_regclass('nakama_jobs.found_dates'), 'SELECT'), false) AS dated
  `,
  );
  if (!schema?.ready) return null;
  // Match the Job Search board's effective stage without creating or changing history.
  const notExpired = schema.workflow
    ? `AND NOT EXISTS (
    SELECT 1 FROM nakama_jobs.stage_history h
    WHERE t.stage='waiting' AND h.owner_id=t.owner_id AND h.lead_id=t.lead_id
      AND h.ended_at IS NULL AND h.started_at + interval '336 hours' <= now()
  )`
    : "";
  const [tracked, weekly] = await Promise.all([
    queryRows(
      db,
      stageCount,
      `
    SELECT t.stage,count(*)::int AS count FROM nakama_jobs.tracking t
    WHERE t.owner_id=$1 AND t.stage=ANY($2::text[])
      AND (EXISTS (SELECT 1 FROM nakama_jobs.manual_leads m WHERE m.owner_id=t.owner_id AND m.id=t.lead_id)
        OR EXISTS (SELECT 1 FROM nakama_jobs.discoveries d WHERE d.id=t.lead_id))
      ${notExpired}
    GROUP BY t.stage
  `,
      [userId, activeBoardStages(schema.workflow, true)],
    ),
    schema.dated
      ? queryRows(
          db,
          weeklyCount,
          `
    SELECT ((SELECT count(*) FROM nakama_jobs.found_dates f
             JOIN nakama_jobs.discoveries d USING(id) WHERE f.found_on BETWEEN $2::date AND $3::date)
          + (SELECT count(*) FROM nakama_jobs.manual_leads WHERE owner_id=$1
             AND first_observed BETWEEN $2::date AND $3::date))::int AS count`,
          [userId, week.since, week.today],
        )
      : null,
  ]);
  const active = pipeline(
    tracked,
    activeBoardStages(
      schema.workflow,
      tracked.some((row) => row.stage === "offer"),
    ),
    (stage) => Object.entries(jobStages).find(([key]) => key === stage)?.[1] ?? stage,
  );
  return { ...active, foundThisWeek: weekly ? required(weekly[0]).count : null };
}

export async function homeMetrics(
  db: Queryable,
  jobsDb: () => Queryable | null,
  person: Actor,
  ownerEmail: string | undefined,
  today = jobDate(),
): Promise<HomeMetrics> {
  if (!person.userId)
    return {
      explorations: { active: 0, withFlow: 0, withoutFlow: 0, parked: 0, finished: 0 },
      consultancy: null,
      jobs: null,
    };
  const week = { since: weekStart(today), today };
  const jobDb = isAppAdmin(person, ownerEmail) ? jobsDb() : null;
  const [explorations, consultancy, jobs] = await Promise.all([
    explorationMetrics(db, person.userId),
    consultancyMetrics(db, person.userId, week),
    jobDb ? jobMetrics(jobDb, person.userId, week) : null,
  ]);
  return { explorations, consultancy, jobs };
}

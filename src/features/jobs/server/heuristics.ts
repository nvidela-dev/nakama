import { z } from "zod";
import type { Queryable } from "@/server/database/database";
import { queryRows } from "@/server/database/query";
import {
  jobHeuristicsRange,
  jobHeuristicsWeeks,
  mondayOf,
  type JobHeuristicsWeek,
  type JobHeuristicsTechnology,
} from "../heuristics-model";
import { classifyJobRole, extractJobTechnologies } from "../heuristics-classifiers";
import type { ResumeMatch } from "../resume-match";

type Lead = { id: string; title: string };
type Evidence = { lead_id: string; description: string };
type ScoreSet = { matches: Map<string, ResumeMatch>; evidence: Evidence[]; hasProfile: boolean };
const coverageTag = z.enum(["complete", "partial", "unavailable", "unknown"]);
const lead = z.object({ id: z.string(), title: z.string(), found_on: z.string() });
const dateRead = z.object({ rows: z.array(lead), undated: z.number() });

export async function readJobHeuristics(
  db: Queryable,
  owner: string,
  score: (leads: Lead[]) => Promise<ScoreSet>,
  from: string,
  to: string,
  today: string,
) {
  const range = jobHeuristicsRange(from, to, today);
  // The backlog's stable discovery and owner-scoped manual identifiers are authoritative.
  // There is no documented cross-ID duplicate relation; never merge on company/title similarity.
  const [[cohort], [schema]] = await Promise.all([
    queryRows(
      db,
      dateRead,
      `
      WITH candidates AS (
        SELECT d.id,d.title,f.found_on
        FROM nakama_jobs.discoveries d LEFT JOIN nakama_jobs.found_dates f USING(id)
        UNION ALL
        SELECT m.id,m.title,m.first_observed
        FROM nakama_jobs.manual_leads m WHERE m.owner_id=$1
      )
      SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'found_on',found_on::text))
        FILTER (WHERE found_on BETWEEN $2::date AND $3::date),'[]'::jsonb) AS rows,
        count(*) FILTER (WHERE found_on IS NULL)::int AS undated
      FROM candidates`,
      [owner, range.from, range.to],
    ),
    queryRows(
      db,
      z.object({ ready: z.boolean() }),
      `
      SELECT coalesce(has_table_privilege(to_regclass('nakama_jobs.heuristics_coverage'), 'SELECT'),false) AS ready`,
    ),
  ]);
  if (!cohort) throw new Error("Could not load job discovery cohort");
  const [scores, coverages] = await Promise.all([
    score(cohort.rows),
    schema?.ready
      ? queryRows(
          db,
          z.object({ week_on: z.string(), coverage: coverageTag }),
          "SELECT week_on::text,coverage FROM nakama_jobs.heuristics_coverage WHERE week_on BETWEEN $1::date AND $2::date",
          [range.from, range.to],
        )
      : [],
  ]);
  const evidence = Map.groupBy(scores.evidence, (r) => r.lead_id);
  const leadsByWeek = Map.groupBy(cohort.rows, (r) => mondayOf(r.found_on));
  const coverageByWeek = new Map(coverages.map((r) => [r.week_on, r.coverage]));
  const catalogue = new Map<string, JobHeuristicsTechnology>();
  const technologyTotals = new Map<string, number>();
  const weeks: JobHeuristicsWeek[] = jobHeuristicsWeeks(range).map((week) => {
    const leads = leadsByWeek.get(week) ?? [];
    const roles = { frontend: 0, backend: 0, fullstack: 0, other: 0 };
    const technology: Record<string, number> = {};
    let scored = 0,
      sum = 0,
      techUsable = 0;
    for (const job of leads) {
      const requirements = (evidence.get(job.id) ?? []).map((r) => r.description);
      roles[classifyJobRole(job.title, requirements)]++;
      const skills = extractJobTechnologies(requirements);
      if (skills.length) techUsable++;
      for (const { key, label, category } of skills) {
        catalogue.set(key, { id: key, label, category });
        technology[key] = (technology[key] ?? 0) + 1;
        technologyTotals.set(key, (technologyTotals.get(key) ?? 0) + 1);
      }
      const match = scores.matches.get(job.id);
      if (match?.status === "scored") {
        scored++;
        sum += match.percent;
      }
    }
    let coverage = coverageByWeek.get(week) ?? "unknown";
    if (
      (coverage === "unavailable" && leads.length) ||
      (week === mondayOf(today) && coverage !== "unavailable")
    )
      coverage = "partial";
    return {
      week,
      roles,
      technology,
      techUsable,
      scored,
      coverage,
      total: coverage === "unavailable" ? null : leads.length,
      matched: scored ? sum / scored : null,
    };
  });
  return {
    range,
    weeks,
    undated: cohort.undated,
    hasProfile: scores.hasProfile,
    total: cohort.rows.length,
    technologies: [...catalogue.values()].sort(
      (a, b) =>
        technologyTotals.get(b.id)! - technologyTotals.get(a.id)! || a.label.localeCompare(b.label),
    ),
  };
}

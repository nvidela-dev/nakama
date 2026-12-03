import { z } from "zod";
import type { Queryable } from "@/server/database/database";
import { queryRows } from "@/server/database/query";
import {
  jobHeuristicsRange,
  jobHeuristicsDays,
  type JobHeuristicsDay,
  type JobHeuristicsTechnology,
} from "../heuristics-model";
import { classifyJobRole, extractJobTechnologies } from "../heuristics-classifiers";
import type { ResumeMatch } from "../resume-match";

type Lead = { id: string; title: string };
type Evidence = { lead_id: string; description: string };
type ScoreSet = { matches: Map<string, ResumeMatch>; evidence: Evidence[]; hasProfile: boolean };
const lead = z.object({ id: z.string(), title: z.string(), found_on: z.string() });
const dailySightings = z.object({ date: z.string(), duplicates: z.number().int().nonnegative() });
const dateRead = z.object({
  rows: z.array(lead),
  undated: z.number(),
  sightings: z.array(dailySightings),
});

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
  const [cohort] = await queryRows(
    db,
    dateRead,
    `
      WITH dated_catalogue AS MATERIALIZED (
        SELECT id, found_on FROM nakama_jobs.found_dates
      ), candidates AS (
        SELECT d.id,d.title,f.found_on
        FROM nakama_jobs.discoveries d LEFT JOIN dated_catalogue f USING(id)
        UNION ALL
        SELECT m.id,m.title,m.first_observed
        FROM nakama_jobs.manual_leads m WHERE m.owner_id=$1
      ), dated_sightings AS (
        SELECT e.observed_date AS seen_on, e.lead_id, f.found_on
        FROM nakama_jobs.evidence e JOIN dated_catalogue f ON f.id = e.lead_id
        WHERE NOT e.historical AND e.observed_date BETWEEN $2::date AND $3::date
      ), daily_sightings AS (
        SELECT seen_on, count(DISTINCT lead_id) FILTER (WHERE found_on < seen_on)::int AS duplicates
        FROM dated_sightings GROUP BY seen_on
      )
      SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'found_on',found_on::text))
        FILTER (WHERE found_on BETWEEN $2::date AND $3::date),'[]'::jsonb) AS rows,
        count(*) FILTER (WHERE found_on IS NULL)::int AS undated,
        (SELECT coalesce(jsonb_agg(jsonb_build_object('date',seen_on::text,'duplicates',duplicates)), '[]'::jsonb)
         FROM daily_sightings) AS sightings
      FROM candidates`,
    [owner, range.from, range.to],
  );
  if (!cohort) throw new Error("Could not load job discovery cohort");
  const scores = await score(cohort.rows);
  const evidence = Map.groupBy(scores.evidence, (r) => r.lead_id);
  const leadsByDate = Map.groupBy(cohort.rows, (r) => r.found_on);
  // Only logged dated canonical sightings are recoverable. A day without eligible
  // rows has no documented zero, and the evidence view cannot distinguish rechecks.
  const duplicatesByDate = new Map(cohort.sightings.map((r) => [r.date, r.duplicates]));
  const catalogue = new Map<string, JobHeuristicsTechnology>();
  const technologyTotals = new Map<string, number>();
  const days = jobHeuristicsDays(range).map<JobHeuristicsDay>((date) => {
    const leads = leadsByDate.get(date) ?? [];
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
    return {
      date,
      roles,
      technology,
      techUsable,
      scored,
      // Weekly coverage evidence does not establish daily completeness.
      coverage: date === today ? "partial" : "unknown",
      total: leads.length,
      duplicateSightings: duplicatesByDate.get(date) ?? null,
      matched: scored ? sum / scored : null,
    };
  });
  return {
    range,
    days,
    undated: cohort.undated,
    hasProfile: scores.hasProfile,
    total: cohort.rows.length,
    technologies: [...catalogue.values()].sort(
      (a, b) =>
        technologyTotals.get(b.id)! - technologyTotals.get(a.id)! || a.label.localeCompare(b.label),
    ),
  };
}

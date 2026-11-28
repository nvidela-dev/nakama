import Link from "next/link";
import { jobStages } from "../model";
import { weeksSinceFound, weekLabel } from "../discovery-weeks";
import type { JobLead, JobSort } from "../schemas";
import type { ResumeMatch } from "../resume-match";
import type { translator } from "@/shared/i18n/index";

export function MobileLeads({
  rows,
  matches,
  sort,
  direction,
  today,
  path,
  t,
}: {
  rows: Pick<JobLead, "id" | "title" | "company" | "stage" | "found_on">[];
  matches: ReadonlyMap<string, ResumeMatch>;
  sort: JobSort;
  direction: "asc" | "desc";
  today: string;
  path: (changes: Record<string, string>) => string;
  t: ReturnType<typeof translator>;
}) {
  return (
    <section aria-label={t("Leads backlog")} className="min-w-0 min-[641px]:hidden">
      <nav aria-label={t("Sort leads")} className="flex flex-wrap gap-2 text-sm">
        {(
          [
            ["date", "Date found"],
            ["match", "Résumé match"],
          ] as const
        ).map(([key, label]) => (
          <Link
            key={key}
            className="inline-flex min-h-11 min-w-11 items-center gap-1 px-1 underline"
            href={path({
              sort: key,
              direction: sort === key && direction === "desc" ? "asc" : "",
              page: "",
            })}
            aria-current={sort === key ? "true" : undefined}
          >
            {t(label)} {sort === key && (direction === "asc" ? "↑" : "↓")}
          </Link>
        ))}
      </nav>
      <ul className="divide-y divide-line">
        {rows.map((role) => {
          const match = matches.get(role.id);
          const age = weeksSinceFound(role.found_on, today);
          return (
            <li key={role.id}>
              <Link
                prefetch={false}
                href={path({ role: role.id })}
                className="grid min-h-11 w-full gap-0.5 py-3 wrap-anywhere"
              >
                <strong className="text-sm underline">{role.title}</strong>
                <span className="text-sm">{role.company}</span>
                <small className="text-xs text-muted">
                  {role.stage ? t(jobStages[role.stage]) : t("Leads backlog")} ·{" "}
                  {t(weekLabel(age), {
                    count: age ?? 0,
                  })}
                  {match?.status === "scored" && ` · ${t("Résumé match")} ${match.percent}%`}
                </small>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

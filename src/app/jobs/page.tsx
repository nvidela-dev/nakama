import { JobBoardEntry } from "@/features/jobs/components/job-board-entry";
import { MobileLeads } from "@/features/jobs/components/mobile-leads";
import { JobHeuristicsCharts } from "@/features/jobs/components/job-heuristics-charts";
import { jobHeuristicsEarliest } from "@/features/jobs/heuristics-model";
import { jobHeuristicsLayout } from "@/features/jobs/heuristics-layout";
import { RouteTabs } from "@/shared/navigation/route-tabs";
import { WorkspaceToolbar } from "@/shared/navigation/workspace-toolbar";
import {
  WorkspaceFilterField,
  WorkspaceFilterSearch,
  WorkspaceFilterSubmit,
  workspaceFilterTypography,
} from "@/shared/ui/workspace-filters";
import { WorkspaceMoreFilters } from "@/shared/ui/workspace-more-filters";
import Link from "next/link";
import Form from "next/form";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ownerJobs } from "@/features/jobs/server/connection";
import { linearJobsConfigured } from "@/features/jobs/server/linear";
import type { JobFilters, JobLead, JobSort } from "@/features/jobs/schemas";
import { ResumeMeter } from "@/features/jobs/components/resume-meter";
import { JobDetail } from "@/features/jobs/components/job-detail";
import { JobForm } from "@/features/jobs/components/job-form";
import {
  availableFoundFilters,
  weeksSinceFound,
  weekLabel,
  weekColors,
} from "@/features/jobs/discovery-weeks";
import {
  availabilityLabels,
  activeBoardStages,
  finishedStages,
  jobDate,
  jobPageSize,
  jobStages,
  sourceLink,
} from "@/features/jobs/model";
import { getLocale, getT } from "@/shared/i18n/server";
import { formatDate } from "@/shared/i18n/index";
import { Input, Select, Textarea } from "@/shared/ui/controls";
import { ProjectError } from "@/shared/contracts/errors";
import {
  WorkspaceTableCount,
  WorkspaceTableFrame,
  workspaceRegisterLayout,
} from "@/shared/ui/workspace-table";
import { ToolbarDialog } from "@/shared/ui/toolbar-dialog";
import { RegisterLoading } from "@/shared/ui/register-loading";
import { registerTables } from "@/shared/ui/register-columns";
import { WorkspaceLoading } from "@/shared/ui/workspace-loading";

export async function generateMetadata() {
  return { title: (await getT())("Job Search") };
}
function jobBoardEntry({ id, stage, revision, next_action, follow_up }: JobLead) {
  return (
    <JobBoardEntry
      id={id}
      stage={stage}
      revision={revision}
      next_action={next_action}
      follow_up={follow_up}
    />
  );
}

type Params = Record<string, string | string[] | undefined>;
export default async function JobsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const [params, jobs, t] = await Promise.all([searchParams, ownerJobs(), getT()]);
  // A search, sort, or page change inside the same route needs its own pending boundary.
  return (
    <Suspense
      key={JSON.stringify(Object.entries(params).sort(([a], [b]) => a.localeCompare(b)))}
      fallback={
        params.role ||
        params.view === "board" ||
        params.view === "finished" ||
        params.view === "heuristics" ? (
          <WorkspaceLoading
            title={t(params.view === "heuristics" ? "Job Search Heuristics" : "Job Search")}
            label={t("Loading…")}
          />
        ) : (
          <RegisterLoading register="jobs" title={t("Job Search")} label={t("Loading…")} t={t} />
        )
      }
    >
      <JobsContent jobs={jobs} params={params} t={t} />
    </Suspense>
  );
}

async function JobsContent({
  jobs,
  params,
  t,
}: {
  jobs: Awaited<ReturnType<typeof ownerJobs>>;
  params: Params;
  t: Awaited<ReturnType<typeof getT>>;
}) {
  const pick = (key: string) => (typeof params[key] === "string" ? params[key] : "");
  const view = pick("view");
  const board = view === "board";
  const finished = view === "finished";
  const heuristics = view === "heuristics";
  const showBacklog = !board && !finished && !heuristics;
  const finishedStage = finished ? pick("stage") : "";
  const today = jobDate();
  const foundOptions = availableFoundFilters(today);
  const chosenFound = foundOptions.some(([value]) => value === pick("found")) ? pick("found") : "";
  const sort: JobSort = pick("sort") === "match" ? "match" : "date";
  const direction = pick("direction") === "asc" ? "asc" : "desc";
  const filters: JobFilters = {
    sort,
    direction,
    query: pick("q"),
    found: showBacklog ? chosenFound : "",
    availability: pick("availability"),
    employer: pick("employer"),
    contract: pick("contract"),
    startup: pick("startup"),
    source: pick("source"),
    board,
    finished,
    finishedStage,
    page: Math.max(1, parseInt(pick("page"), 10) || 1),
  };
  function path(changes: Record<string, string> = {}) {
    const p = new URLSearchParams();
    for (const key of [
      "view",
      "q",
      "availability",
      "employer",
      "contract",
      "startup",
      "source",
      "found",
      "stage",
      "sort",
      "direction",
      "page",
    ]) {
      const v = key === "found" ? filters.found : pick(key);
      if (v) p.set(key, v);
    }
    for (const [k, v] of Object.entries(changes)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    return "/jobs" + (p.size ? "?" + p.toString() : "");
  }
  function jobViews() {
    return (
      <RouteTabs
        label={t("Job views")}
        items={[
          {
            href: heuristics ? "/jobs" : path({ view: "", stage: "", page: "" }),
            label: t("Leads backlog"),
            icon: "listTree",
            active: showBacklog,
          },
          {
            href: heuristics
              ? "/jobs?view=board"
              : path({ view: "board", found: "", stage: "", page: "" }),
            label: t("Active roles"),
            icon: "board",
            active: board,
          },
          {
            href: heuristics
              ? "/jobs?view=finished"
              : path({ view: "finished", found: "", stage: "", page: "" }),
            label: t("Finished Processes"),
            icon: "answered",
            active: finished,
          },
          {
            href: "/jobs?view=heuristics",
            label: t("Job Search Heuristics"),
            icon: "overview",
            active: heuristics,
          },
        ]}
      />
    );
  }
  function sortableHeader(key: JobSort, label: string, className: string) {
    const active = sort === key;
    const ascendingNext = active && direction === "desc";
    return (
      <th
        key={key}
        scope="col"
        aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : undefined}
        className={`${className} whitespace-nowrap`}
      >
        <Link
          href={path({ sort: key, direction: ascendingNext ? "asc" : "", page: "" })}
          prefetch={false}
          className="inline-flex items-center gap-1 rounded font-semibold underline-offset-4 hover:underline focus-visible:underline"
        >
          {t(label)}{" "}
          <span aria-hidden="true">{active ? (direction === "asc" ? "↑" : "↓") : "↕"}</span>
        </Link>
      </th>
    );
  }
  if (heuristics) {
    const [report, locale] = await Promise.all([
      jobs.heuristics(pick("from"), pick("to"), today),
      getLocale(),
    ]);
    return (
      <main id="main" className={jobHeuristicsLayout}>
        <h1 className="shrink-0 text-xl font-semibold">{t("Job Search Heuristics")}</h1>
        <JobHeuristicsCharts
          days={report.days}
          technologies={report.technologies}
          locale={locale}
          views={jobViews()}
          filtersActive={Boolean(pick("from") || pick("to"))}
          dateFilters={
            <Form
              action="/jobs"
              data-workspace-filters
              className={`grid grid-cols-1 min-[380px]:grid-cols-2 gap-2 ${workspaceFilterTypography}`}
            >
              <input type="hidden" name="view" value="heuristics" />
              <WorkspaceFilterField label={t("From date")}>
                <Input
                  type="date"
                  name="from"
                  min={jobHeuristicsEarliest}
                  max={report.range.today}
                  defaultValue={report.range.from}
                  required
                />
              </WorkspaceFilterField>
              <WorkspaceFilterField label={t("Through date")}>
                <Input
                  type="date"
                  name="to"
                  min={jobHeuristicsEarliest}
                  max={report.range.today}
                  defaultValue={report.range.to}
                  required
                />
              </WorkspaceFilterField>
              <div className="mt-1 flex flex-wrap items-center gap-2 min-[380px]:col-span-2">
                <WorkspaceFilterSubmit>{t("Apply date range")}</WorkspaceFilterSubmit>
                {pick("from") || pick("to") ? (
                  <Link
                    className="rounded-md px-2 py-1 text-xs text-muted hover:text-ink"
                    href="/jobs?view=heuristics"
                  >
                    {t("Reset date range")}
                  </Link>
                ) : null}
              </div>
            </Form>
          }
          summary={
            <div className="flex shrink-0 flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-muted">
              <p>{t("{count} unique jobs found in this range", { count: report.total })}</p>
              <p>{t("Days use Montevideo time. The selected dates are inclusive.")}</p>
              {report.undated > 0 && (
                <p>
                  {t("{count} jobs without a discovery date are not charted.", {
                    count: report.undated,
                  })}
                </p>
              )}
              {!report.hasProfile && <p>{t("Add résumé skills to see match percentages.")}</p>}
              {report.total === 0 && <p>{t("No dated jobs were found in this range.")}</p>}
            </div>
          }
        />
      </main>
    );
  }
  if (pick("role")) {
    let data;
    try {
      data = await jobs.detail(pick("role"));
    } catch (e) {
      if (e instanceof ProjectError) notFound();
      throw e;
    }
    return (
      <JobDetail
        key={data.lead.id}
        data={data}
        back={path()}
        linearEnabled={linearJobsConfigured()}
      />
    );
  }
  const [{ rows, total, page, matches, postingDates }, locale] = await Promise.all([
    jobs.browse(filters, today),
    getLocale(),
  ]);
  const finishedOptions = finishedStages.filter(
    (stage) =>
      stage !== "closed" ||
      finishedStage === "closed" ||
      rows.some((row) => row.stage === "closed"),
  );
  const last = Math.ceil(total / jobPageSize);
  const groups =
    sort === "date"
      ? Map.groupBy(rows, (r) => weeksSinceFound(r.found_on, today))
      : new Map([[null, rows]]);
  const primaryFilters: [string, string, [string, string][]][] = [
    ...(showBacklog
      ? [["found", "Found", foundOptions] as [string, string, [string, string][]]]
      : []),
    ["source", "Source", [["linkedin", "LinkedIn"]]],
    ["availability", "Availability", Object.entries(availabilityLabels)],
    [
      "employer",
      "Employer type",
      [
        ["direct", "Product / direct"],
        ["agency", "Consultancy / intermediary"],
        ["unknown", "Unknown"],
      ],
    ],
  ];
  const advancedCount = Number(Boolean(filters.startup)) + Number(Boolean(filters.contract));
  function selectFilter(
    name: string,
    label: string,
    options: [string, string][],
    width?: "standard",
  ) {
    return (
      <WorkspaceFilterField label={t(label)} key={name} width={width}>
        <Select
          name={name}
          defaultValue={name === "found" ? filters.found : pick(name)}
          className="w-full min-w-0 text-ink"
        >
          <option value="">{t("All")}</option>
          {options.map(([value, caption]) => (
            <option key={value} value={value}>
              {t(caption)}
            </option>
          ))}
        </Select>
      </WorkspaceFilterField>
    );
  }
  const filtering = [
    filters.query,
    filters.found,
    filters.availability,
    filters.source,
    filters.employer,
    filters.contract,
    filters.startup,
    finishedStage,
  ].some(Boolean);
  return (
    <main id="main" className={workspaceRegisterLayout}>
      <h1 className="sr-only">{t("Job Search")}</h1>
      <WorkspaceTableCount>
        {t(
          finished
            ? "{count} finished processes"
            : board
              ? "{count} roles on your board"
              : "{count} leads",
          { count: total },
        )}
      </WorkspaceTableCount>
      <WorkspaceToolbar
        label={t("Job actions")}
        action="/jobs"
        applyLabel={t("Apply filters")}
        clear={
          filtering
            ? {
                href: path({
                  q: "",
                  found: "",
                  source: "",
                  availability: "",
                  employer: "",
                  contract: "",
                  startup: "",
                  stage: "",
                  page: "",
                }),
                label: t("Clear filters"),
              }
            : undefined
        }
        views={jobViews()}
        actions={
          <ToolbarDialog label="Add job lead" icon="plus">
            <div className="mt-3">
              <JobForm operation="add" submit="Save lead">
                <label>
                  {t("Company")}
                  <Input name="company" required maxLength={200} />
                </label>
                <label>
                  {t("Role title")}
                  <Input name="title" required maxLength={250} />
                </label>
                <label>
                  {t("Date found")}
                  <Input name="found_on" type="date" required max={today} defaultValue={today} />
                </label>
                <label>
                  {t("Source URL")}
                  <Input name="url" type="url" maxLength={2000} />
                </label>
                <label>
                  {t("Skills listed for the role")}
                  <Textarea name="listed_skills" maxLength={2000} rows={2} />
                </label>
                <label>
                  {t("Relevance")}
                  <Textarea name="relevance" maxLength={2000} rows={2} />
                </label>
              </JobForm>
            </div>
          </ToolbarDialog>
        }
      >
        {sort === "match" && <input type="hidden" name="sort" value={sort} />}
        {direction === "asc" && <input type="hidden" name="direction" value={direction} />}
        {(board || finished) && <input type="hidden" name="view" value={view} />}
        <WorkspaceFilterSearch
          label={t("Search roles")}
          name="q"
          defaultValue={filters.query}
          maxLength={250}
        />
        {finished && (
          <WorkspaceFilterField label={t("Outcome")} width="standard">
            <Select aria-label={t("Outcome")} name="stage" defaultValue={finishedStage}>
              <option value="">{t("All")}</option>
              {finishedOptions.map((stage) => (
                <option key={stage} value={stage}>
                  {t(jobStages[stage])}
                </option>
              ))}
            </Select>
          </WorkspaceFilterField>
        )}
        {primaryFilters.map(([name, label, options]) =>
          selectFilter(name, label, options, "standard"),
        )}
        <WorkspaceMoreFilters
          label={t("More filters")}
          applyLabel={t("Apply filters")}
          activeCount={advancedCount}
          activeDescription={t("Active filter groups: {count}", { count: advancedCount })}
        >
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {selectFilter("startup", "Startup", [
              ["true", "Yes"],
              ["false", "No"],
              ["unknown", "Unknown"],
            ])}
            <WorkspaceFilterField label={t("Contract terms")}>
              <Input name="contract" defaultValue={filters.contract} maxLength={100} />
            </WorkspaceFilterField>
          </div>
        </WorkspaceMoreFilters>
      </WorkspaceToolbar>
      {board ? (
        <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {activeBoardStages(
            jobs.workflowReady,
            rows.some((role) => role.stage === "offer"),
          ).map((stage) => {
            const label = jobStages[stage];
            const cards = rows.filter((r) => r.stage === stage);
            return (
              <section
                key={stage}
                aria-label={t(label)}
                className="rounded-lg border border-line bg-panel p-3"
              >
                <h2 className="mb-3 flex justify-between font-semibold">
                  {t(label)} <span className="text-muted">{cards.length}</span>
                </h2>
                <ul className="grid gap-2">
                  {cards.map((r) => (
                    <li className="rounded-md border border-line p-3" key={r.id}>
                      <Link
                        className="font-semibold wrap-anywhere"
                        prefetch={false}
                        href={path({ role: r.id })}
                      >
                        {r.title}
                      </Link>
                      <p className="text-sm text-muted">{r.company}</p>
                      {r.waiting_since && (
                        <p className="text-xs text-muted">
                          {t("Waiting since")} · {r.waiting_since}
                        </p>
                      )}
                      {r.next_action && (
                        <p className="mt-2 text-sm wrap-anywhere">{r.next_action}</p>
                      )}
                      {r.follow_up && <time className="text-xs">{r.follow_up}</time>}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : finished ? (
        <>
          <nav
            className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted"
            aria-label={t("Sort finished processes")}
          >
            {(
              [
                ["date", "Date finished"],
                ["match", "Résumé match"],
              ] as const
            ).map(([key, label]) => (
              <Link
                key={key}
                href={path({
                  sort: key,
                  direction: sort === key && direction === "desc" ? "asc" : "",
                  page: "",
                })}
                aria-current={sort === key ? "true" : undefined}
                className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 hover:bg-panel focus-visible:outline-2 focus-visible:outline-lime aria-[current=true]:font-semibold aria-[current=true]:text-ink"
              >
                {t(label)}
                {sort === key ? (
                  <>
                    <span aria-hidden="true">{direction === "asc" ? "↑" : "↓"}</span>
                    <span className="sr-only">
                      {t(direction === "asc" ? "Ascending" : "Descending")}
                    </span>
                  </>
                ) : null}
              </Link>
            ))}
          </nav>
          {rows.length > 0 && (
            <ul
              className="m-0 grid min-w-0 list-none gap-2 p-0"
              aria-label={t("Finished Processes")}
            >
              {rows.map((role) => {
                const match = matches.get(role.id);
                return (
                  <li key={role.id} className="min-w-0 rounded-lg border border-line bg-panel">
                    <Link
                      href={path({ role: role.id })}
                      prefetch={false}
                      className="flex min-h-11 min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg p-3 hover:bg-[var(--theme-selected)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-lime"
                    >
                      <span className="grid min-w-0 flex-1 basis-48 gap-0.5">
                        <span className="font-semibold wrap-anywhere">{role.title}</span>
                        <span className="text-sm text-muted wrap-anywhere">{role.company}</span>
                      </span>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                        {role.stage && (
                          <span className="rounded-md border border-line bg-bg px-2 py-0.5 font-medium">
                            {t(jobStages[role.stage])}
                          </span>
                        )}
                        {role.finished_at && (
                          <time dateTime={role.finished_at} className="text-xs text-muted">
                            {formatDate(role.finished_at, locale)}
                          </time>
                        )}
                        {sort === "match" && match?.status === "scored" && (
                          <span className="text-xs text-muted">
                            {t("Résumé match")} · {match.percent}%
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : (
        <>
          <MobileLeads
            rows={rows}
            matches={matches}
            postingDates={postingDates}
            sort={sort}
            direction={direction}
            today={today}
            path={path}
            t={t}
            renderBoardEntry={jobBoardEntry}
          />
          <WorkspaceTableFrame label={t("Leads backlog")} className="hidden min-[641px]:block">
            <table aria-label={t("Leads backlog")} className={registerTables.jobs.className}>
              <thead className="border-b border-line text-xs text-muted">
                <tr>
                  {registerTables.jobs.columns.map(({ label, className }, index) =>
                    index < 2 ? (
                      sortableHeader(index === 0 ? "match" : "date", label, className)
                    ) : (
                      <th key={label} scope="col" className={`${className} font-medium`}>
                        {t(label)}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              {Array.from(groups, ([weeks, leads]) => (
                <tbody key={weeks ?? "unknown"}>
                  {sort === "date" && (
                    <tr>
                      <th
                        scope="rowgroup"
                        colSpan={registerTables.jobs.columns.length}
                        className="border-y border-line bg-panel"
                      >
                        <span
                          className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${weekColors(weeks)}`}
                        >
                          {t(weekLabel(weeks), { count: weeks ?? 0 })}
                        </span>
                      </th>
                    </tr>
                  )}
                  {leads.map((r) => {
                    const href = sourceLink(r.url);
                    const hostname = href ? new URL(href).hostname : "";
                    const age = weeksSinceFound(r.found_on, today);
                    const postedOn = postingDates.get(r.id);
                    return (
                      <tr key={r.id} className="border-t border-line align-top">
                        <td>
                          <ResumeMeter match={matches.get(r.id)!} t={t} />
                        </td>
                        <td className="whitespace-nowrap font-medium tabular-nums">
                          {r.found_on ? (
                            <time
                              dateTime={r.found_on}
                              className={`inline-block rounded px-2 py-0.5 ${weekColors(age)}`}
                            >
                              {r.found_on}
                            </time>
                          ) : (
                            "—"
                          )}
                          {sort === "match" && (
                            <span className="block text-xs font-normal text-muted">
                              {t(weekLabel(age), { count: age ?? 0 })}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap tabular-nums">
                          {postedOn ? <time dateTime={postedOn}>{postedOn}</time> : "—"}
                        </td>
                        <td className="min-w-52 wrap-anywhere">
                          <Link
                            className="font-semibold"
                            prefetch={false}
                            href={path({ role: r.id })}
                          >
                            {r.title}
                          </Link>
                          {r.stage && <p className="text-muted">{t(jobStages[r.stage])}</p>}
                        </td>
                        <td className="wrap-anywhere">{r.company}</td>
                        <td className="max-w-0">
                          {href ? (
                            <a
                              href={href}
                              title={hostname}
                              rel="noreferrer"
                              target="_blank"
                              className="inline-flex max-w-full items-baseline gap-1 align-top"
                            >
                              <span className="min-w-0 truncate">{hostname}</span>
                              <span aria-hidden="true" className="shrink-0">
                                ↗
                              </span>
                            </a>
                          ) : (
                            t("Unknown")
                          )}
                        </td>
                        <td className="whitespace-nowrap">{r.last_checked ?? "—"}</td>
                        <td>{t(availabilityLabels[r.availability])}</td>
                        <td>{jobBoardEntry(r)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </WorkspaceTableFrame>
        </>
      )}
      {!total && (
        <p className="text-muted">
          {t(
            finished
              ? filtering
                ? "No finished processes match these filters."
                : "No finished processes yet."
              : board && !filtering
                ? "Choose a lead and move it to Pursuing to start your board."
                : "No matching leads.",
          )}
        </p>
      )}
      {!board && last > 1 && (
        <nav aria-label={t("Pagination")} className="flex items-center gap-4">
          {page > 1 && <Link href={path({ page: String(page - 1) })}>← {t("Previous")}</Link>}
          <span>{t("Page {page} of {total}", { page, total: last })}</span>
          {page < last && <Link href={path({ page: String(page + 1) })}>{t("Next")} →</Link>}
        </nav>
      )}
    </main>
  );
}

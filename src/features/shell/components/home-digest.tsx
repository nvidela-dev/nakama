import Link from "next/link";
import { formatDate, translator, type Locale } from "@/shared/i18n/index";
import { Icon } from "@/shared/ui/icon";
import type { HomeActivityItem, HomeMetrics } from "../model";

const areas = {
  explorations: { label: "Explorations", icon: "compass", href: "/projects" },
  consultancy: { label: "Consultancy", icon: "consultancy", href: "/prospects?view=board" },
  jobs: { label: "Job Search", icon: "jobSearch", href: "/jobs?view=board" },
} as const;

function MetricColumn({
  area,
  total,
  description,
  breakdown,
  locale,
}: {
  area: keyof typeof areas;
  total: number;
  description: string;
  breakdown: { label: string; count: number }[];
  locale: Locale;
}) {
  const t = translator(locale);
  const format = new Intl.NumberFormat(locale === "es" ? "es-UY" : "en-US");
  const { label, icon, href } = areas[area];
  return (
    <article className="glass-surface min-w-0 bg-panel px-4 pt-2 pb-3">
      <h3>
        <Link
          href={href}
          prefetch={false}
          className="-mx-2 flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-lime hover:bg-[var(--theme-selected)]"
        >
          <span className="grid size-5 shrink-0 place-items-center text-muted">
            <Icon name={icon} size={16} />
          </span>
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span className="min-w-0 wrap-anywhere">{t(label)}</span>
            <span
              data-metric-count
              role="img"
              aria-label={`${t(description)}: ${format.format(total)}`}
              className="grid min-h-5 min-w-5 shrink-0 place-items-center rounded-full border border-line bg-bg px-1.5 text-xs leading-none text-ink tabular-nums"
            >
              {format.format(total)}
            </span>
          </span>
          <Icon name="chevronRight" className="shrink-0 text-muted" />
        </Link>
      </h3>
      {breakdown.length > 0 && (
        <dl className="mt-1 grid min-w-0 grid-cols-2 gap-x-4 border-t border-line pt-1 text-xs @min-[660px]:grid-cols-1 @min-[660px]:divide-y @min-[660px]:divide-line">
          {breakdown.map(({ label, count }) => (
            <div
              key={label}
              className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2 py-1.5"
            >
              <dt className="min-w-0 wrap-anywhere text-muted">{t(label)}</dt>
              <dd className="m-0 font-semibold tabular-nums">{format.format(count)}</dd>
            </div>
          ))}
        </dl>
      )}
    </article>
  );
}

export function HomeDigest({
  activity,
  metrics,
  locale,
}: {
  activity: HomeActivityItem[];
  metrics: HomeMetrics;
  locale: Locale;
}) {
  const t = translator(locale);
  const dateLocale = locale === "es" ? "es-UY" : "en-US";
  const calendarDate = new Intl.DateTimeFormat(dateLocale, {
    dateStyle: "medium",
    timeZone: "America/Montevideo",
  });
  const compactTime = new Intl.DateTimeFormat(dateLocale, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "America/Montevideo",
  });
  const days = new Map<string, HomeActivityItem[]>();
  for (const item of activity) {
    const day = calendarDate.format(new Date(item.occurredAt));
    const group = days.get(day);
    if (group) group.push(item);
    else days.set(day, [item]);
  }
  return (
    <main
      id="main"
      className="mx-auto grid w-full max-w-255 min-w-0 content-start gap-6 px-4 py-6 sm:px-6 lg:py-8"
    >
      <header>
        <h1 className="sr-only">{t("Home")}</h1>
        <p className="mt-1 text-muted">{t("Pick up where you left off across your workspace.")}</p>
      </header>
      <div className="@container grid min-w-0 grid-cols-1 gap-9">
        <section aria-labelledby="home-workspace-overview" className="grid min-w-0 gap-3">
          <h2 id="home-workspace-overview" className="text-base font-semibold">
            {t("Workspace overview")}
          </h2>
          <div className="grid min-w-0 auto-rows-auto grid-cols-1 gap-px overflow-hidden rounded-lg border border-line bg-[color:var(--workspace-rail,var(--color-line))] @min-[660px]:auto-cols-fr @min-[660px]:grid-flow-col @min-[660px]:grid-cols-none">
            <MetricColumn
              area="explorations"
              total={metrics.explorations.active}
              description="Active explorations"
              breakdown={[
                { label: "With a flow", count: metrics.explorations.withFlow },
                { label: "Without a flow", count: metrics.explorations.withoutFlow },
                { label: "Parked", count: metrics.explorations.parked },
                { label: "Finished", count: metrics.explorations.finished },
              ]}
              locale={locale}
            />
            {metrics.consultancy && (
              <MetricColumn
                area="consultancy"
                total={metrics.consultancy.active}
                description="Active in pipeline"
                breakdown={[
                  ...(metrics.consultancy.foundThisWeek === null
                    ? []
                    : [
                        {
                          label: "Prospects found this week",
                          count: metrics.consultancy.foundThisWeek,
                        },
                      ]),
                  ...metrics.consultancy.stages,
                ]}
                locale={locale}
              />
            )}
            {metrics.jobs && (
              <MetricColumn
                area="jobs"
                total={metrics.jobs.active}
                description="Tracked roles"
                breakdown={[
                  ...(metrics.jobs.foundThisWeek === null
                    ? []
                    : [{ label: "Jobs added this week", count: metrics.jobs.foundThisWeek }]),
                  ...metrics.jobs.stages,
                ]}
                locale={locale}
              />
            )}
          </div>
        </section>
        <section aria-labelledby="home-recent-activity" className="grid min-w-0 grid-cols-1 gap-6">
          <h2 id="home-recent-activity" className="text-base font-semibold">
            {t("Recent activity")}
          </h2>
          {activity.length === 0 ? (
            <div className="py-2">
              <p className="font-medium">{t("No recent activity yet.")}</p>
              <p className="mt-1 text-muted">
                {t("Meaningful updates will appear here as work happens.")}
              </p>
            </div>
          ) : (
            Array.from(days, ([day, events]) => (
              <div key={day}>
                <h3 className="mb-2 flex items-center gap-3 text-xs font-medium text-muted after:h-px after:min-w-0 after:flex-1 after:bg-line">
                  {day}
                </h3>
                <ol className="m-0 min-w-0 list-none p-0">
                  {events.map((item) => {
                    const { label, icon } = areas[item.source];
                    const action = t(
                      item.action,
                      Object.fromEntries(
                        Object.entries(item.actionValues ?? {}).map(([key, value]) => [
                          key,
                          t(value),
                        ]),
                      ),
                    );
                    const date = new Date(item.occurredAt);
                    const timestamp = item.dateOnly
                      ? calendarDate.format(date)
                      : formatDate(date, locale);
                    return (
                      <li
                        key={item.id}
                        className="relative min-w-0 before:pointer-events-none before:absolute before:top-1/2 before:-bottom-1/2 before:left-7 before:border-l before:border-solid before:border-line last:before:hidden"
                      >
                        <Link
                          href={item.href}
                          prefetch={false}
                          className="relative grid min-h-12 min-w-0 grid-cols-[1.5rem_minmax(0,1fr)_3.5rem] items-center gap-3 rounded-md px-4 py-1 text-xs hover:bg-[var(--theme-selected)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-lime sm:gap-4 sm:text-sm"
                        >
                          <span
                            className="grid size-6 shrink-0 place-items-center rounded-full border border-line bg-bg text-muted"
                            title={t(label)}
                          >
                            <Icon name={icon} size={14} />
                            <span className="sr-only">{t(label)}: </span>
                          </span>
                          <span className="min-w-0 truncate" title={`${item.title} ${action}`}>
                            <span className="font-semibold text-ink">{item.title}</span>{" "}
                            <span className="text-muted">{action}</span>
                          </span>
                          <time
                            dateTime={item.occurredAt}
                            title={timestamp}
                            className="shrink-0 whitespace-nowrap text-right text-[11px] text-muted tabular-nums sm:text-xs"
                          >
                            <span aria-hidden="true">
                              {item.dateOnly ? "" : compactTime.format(date)}
                            </span>
                            <span className="sr-only">{timestamp}</span>
                          </time>
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))
          )}
        </section>
      </div>
    </main>
  );
}

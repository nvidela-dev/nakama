import Link from "next/link";
import type { ReportPeriod } from "../schemas";
import { translator, type Locale } from "@/shared/i18n";
import { Badge, PageHeading } from "@/shared/ui/workspace-layout";
import { EmptyState } from "@/shared/ui/panel";
import {
  WorkspaceTableFrame,
  workspaceRegisterLayout,
  workspaceTableLink,
} from "@/shared/ui/workspace-table";
import { Icon } from "@/shared/ui/icon";
import { units } from "../money";
import { reportPeriod } from "../schemas";
import type { FinanceReport } from "../model";

const titles = { weekly: "Weekly", monthly: "Monthly", quarterly: "Quarterly", yearly: "Yearly" };
const states = {
  fresh: "Source fresh at publication",
  stale: "Source stale at publication",
  unknown: "Source freshness unknown",
};
const lifecycle = { active: "Active", archived: "Archived", unknown: "Unknown" };
type Props = {
  locale: Locale;
  kind: ReportPeriod;
  report: FinanceReport | null;
  catalogue: boolean;
};

function amount(value: string, locale: Locale) {
  // Never round a decimal string through a binary floating point number.
  const [whole, part = ""] = value.split(".");
  return (
    new Intl.NumberFormat(locale === "es" ? "es-UY" : "en-US").format(BigInt(whole!)) +
    (locale === "es" ? "," : ".") +
    part.replace(/0+$/, "").padEnd(2, "0")
  );
}
function periodLabel(start: string, end: string, locale: Locale) {
  const format = new Intl.DateTimeFormat(locale === "es" ? "es-UY" : "en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return format.formatRange(new Date(start), new Date(Date.parse(end) - 86400000));
}

export function FinanceView({ locale, kind, report, catalogue }: Props) {
  const t = translator(locale);
  const h = report?.header;
  const link = (id: string) => "/finance?kind=" + kind + "&report=" + id;
  const tabs = [
    { text: "Spending history", active: false, href: "/finance" },
    ...reportPeriod.options.map((value) => ({
      text: titles[value],
      active: value === kind && !catalogue,
      href: catalogue && value === kind && h ? link(h.id) : "/finance?kind=" + value,
    })),
    ...(h
      ? [{ text: "Categories", active: catalogue, href: link(h.id) + "&view=categories" }]
      : []),
  ];
  return (
    <main id="main" className={workspaceRegisterLayout}>
      <PageHeading compact className="mb-0!">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{t("Finance")}</h1>
          <Badge>{t("Private")}</Badge>
        </div>
        <p className="mt-1 text-sm text-muted">
          {t(
            "Purchases recorded from local notifications. Bank balances and income are unavailable.",
          )}
        </p>
      </PageHeading>
      <nav
        aria-label={t("Report periods")}
        className="flex flex-wrap justify-between border-b border-line sm:justify-start sm:gap-x-3"
      >
        {tabs.map((item) => (
          <Link
            key={item.text}
            href={item.href}
            prefetch={false}
            aria-current={item.active ? "page" : undefined}
            className="inline-flex min-h-11 items-center border-b-2 border-transparent text-xs text-muted sm:px-1 sm:text-sm hover:text-ink focus-visible:outline-2 focus-visible:outline-lime aria-[current=page]:border-lime aria-[current=page]:font-semibold aria-[current=page]:text-ink"
          >
            {t(item.text)}
          </Link>
        ))}
      </nav>
      {!report || !h ? (
        <section>
          <h2 className="sr-only">{t(titles[kind])}</h2>
          <EmptyState title={t("No reports for this period yet.")}>
            <p>{t("This view updates after a validated publication from your Mac.")}</p>
          </EmptyState>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold tabular-nums">
                  {periodLabel(h.period_start, h.period_end, locale)}
                </h2>
                <Badge>{t(h.data_cutoff === h.period_end ? "Closed" : "Partial")}</Badge>
                <Badge>{t("Revision {n}", { n: h.revision })}</Badge>
                {h.next_revision && <Badge>{t("Superseded")}</Badge>}
              </div>
              <p className="mt-1 text-xs text-muted">
                {t("Cutoff at midnight on {date} in Montevideo", { date: h.data_cutoff })}
              </p>
            </div>
            <nav
              aria-label={t("Report history")}
              className="flex flex-wrap items-center gap-x-4 text-sm"
            >
              {[
                [h.older_period, "Earlier period"],
                [h.previous_id, "Earlier revision"],
                [h.next_revision, "Newer revision"],
                [h.newer_period, "Next period"],
              ].map(
                ([target, label]) =>
                  target &&
                  label && (
                    <Link
                      key={label}
                      prefetch={false}
                      href={link(target) + (catalogue ? "&view=categories" : "")}
                      className={workspaceTableLink + " inline-flex min-h-11 items-center"}
                    >
                      {t(label)}
                    </Link>
                  ),
              )}
            </nav>
          </div>
          <ReportBody report={report} locale={locale} catalogue={catalogue} />
        </>
      )}
    </main>
  );
}

function ReportBody({
  report,
  locale,
  catalogue,
}: Pick<Props, "locale" | "catalogue"> & { report: FinanceReport }) {
  const t = translator(locale),
    h = report.header;
  const format = new Intl.DateTimeFormat(locale === "es" ? "es-UY" : "en-US", {
    timeZone: "America/Montevideo",
    dateStyle: "medium",
    timeStyle: "short",
  });
  const labels = new Map(report.categories.map((row) => [row.category_id, row.display_name]));
  const panel = "min-w-0 rounded-xl border border-line bg-panel p-4";
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-muted">
        <span
          className={
            "flex items-center gap-1 font-medium " +
            (h.source_state === "fresh" ? "text-ink" : "text-solar")
          }
        >
          <Icon name={h.source_state === "fresh" ? "answered" : "warning"} size={14} />
          {t(states[h.source_state])}
        </span>
        <span>
          {t("Source checked")} ·{" "}
          {h.source_checked_at ? format.format(h.source_checked_at) : t("Unknown")}
        </span>
        <span>
          {t("Last publication")} · {format.format(h.last_publication)}
        </span>
      </div>
      {catalogue ? (
        <WorkspaceTableFrame label={t("Categories")}>
          <table className="w-full table-fixed text-left text-sm">
            <thead>
              <tr className="border-b border-line text-muted">
                <th scope="col">{t("Category")}</th>
                <th className="hidden sm:table-cell" scope="col">
                  {t("Original label")}
                </th>
                <th scope="col">{t("Budget group")}</th>
                <th className="hidden sm:table-cell" scope="col">
                  {t("Lifecycle")}
                </th>
              </tr>
            </thead>
            <tbody>
              {report.categories.map((c) => (
                <tr key={c.category_id} className="border-b border-line last:border-0">
                  <th scope="row" className="font-medium wrap-anywhere">
                    {c.display_name}
                    <span className="block text-xs font-normal text-muted sm:hidden">
                      {c.legacy_key !== c.display_name && (
                        <>
                          {t("Original label")} · {c.legacy_key}
                          <br />
                        </>
                      )}
                      {t("Lifecycle")} · {t(lifecycle[c.lifecycle_state])}
                    </span>
                  </th>
                  <td className="hidden wrap-anywhere sm:table-cell">{c.legacy_key}</td>
                  <td className="wrap-anywhere">
                    {c.budget_parent_category_id ? labels.get(c.budget_parent_category_id) : "—"}
                  </td>
                  <td className="hidden sm:table-cell">{t(lifecycle[c.lifecycle_state])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </WorkspaceTableFrame>
      ) : (
        <>
          {h.data_cutoff === h.period_start ? (
            <p className={panel}>{t("The period had just started at this cutoff.")}</p>
          ) : (
            <div className="grid items-start gap-4 lg:grid-cols-2 [&>section:only-child]:col-span-full">
              {report.currencies.map((c) => {
                const rows = report.details.filter((row) => row.currency === c.currency);
                const total = units(c.purchases);
                return (
                  <section key={c.currency} className={panel}>
                    <h3 className="text-sm font-medium text-muted">
                      {t("Recorded purchases")} · {c.currency}
                    </h3>
                    <p className="my-2 text-3xl font-semibold tracking-tight tabular-nums wrap-anywhere">
                      {amount(c.purchases, locale)}
                    </p>
                    <table className="w-full table-fixed text-left text-sm">
                      <caption className="sr-only">
                        {t("Purchases by category")} · {c.currency}
                      </caption>
                      <tbody>
                        {rows.map((row) => {
                          const pct = total
                            ? Number((units(row.purchases) * 10000n) / total) / 100
                            : 0;
                          return (
                            <tr key={row.category_id} className="border-t border-line">
                              <th scope="row" className="w-2/5 py-3 pr-2 font-medium wrap-anywhere">
                                {labels.get(row.category_id)}
                              </th>
                              <td className="w-1/5">
                                <div
                                  aria-hidden="true"
                                  className="h-1.5 overflow-hidden rounded-full bg-line"
                                >
                                  <div
                                    className="h-full rounded-full bg-solar"
                                    style={{ width: pct + "%" }}
                                  />
                                </div>
                              </td>
                              <td className="py-3 pl-2 text-right tabular-nums wrap-anywhere">
                                {amount(row.purchases, locale)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </section>
                );
              })}
            </div>
          )}
          {report.budgets.length > 0 && (
            <section className={panel}>
              <h3 className="mb-2 font-semibold">{t("Budget cycles")}</h3>
              {report.budgets.map((b) => (
                <div
                  key={b.category_id + b.currency}
                  className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-3 text-sm"
                >
                  <div>
                    <p className="font-medium wrap-anywhere">
                      {labels.get(b.category_id)} ·{" "}
                      {t(b.basis === "payday" ? "Payday" : "Calendar")}
                    </p>
                    <p className="text-xs text-muted">
                      {format.format(b.starts_at)} –{" "}
                      {b.ends_at ? format.format(b.ends_at) : t("Ongoing")}
                    </p>
                  </div>
                  <span className="tabular-nums wrap-anywhere">
                    {b.currency} · {t("Used")} {amount(b.used, locale)} / {t("Limit")}{" "}
                    {b.limit_amount === null ? t("Not configured") : amount(b.limit_amount, locale)}
                  </span>
                </div>
              ))}
            </section>
          )}
        </>
      )}
      <details className="text-xs text-muted">
        <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1 underline underline-offset-4">
          {t("Publication details")}
        </summary>
        <dl className="grid gap-2 wrap-anywhere">
          {[
            [t("Generated"), format.format(h.generated_at)],
            [t("Category version"), h.taxonomy_version],
            [t("Classification version"), h.classification_version],
          ].map(([name, value]) => (
            <div key={name}>
              <dt className="font-semibold">{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </details>
    </>
  );
}

"use client";
import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { Select } from "@/shared/ui/controls";
import { Dialog } from "@/shared/ui/dialog";
import { useLocale, useT } from "@/shared/i18n/provider";
import type { History } from "../model";
import {
  aggregate,
  composeCategories,
  exactPrice,
  trailingMean,
  asUSD,
  combinedUSD,
  displayCurrency,
  length,
  observations,
  price,
  quickRange,
  samples,
  shift,
  summarize,
  type Group,
  type Metric,
  type Range,
} from "../history";
import { DateControls, groupStyle, picker, secondary, Toggle } from "./history-controls";
import { Breakdown, eyebrow, PointTable, WeekdayPattern } from "./history-detail";
import { IsometricPlot } from "./history-isometric";
import { categoryColor } from "./history-colors";
import { HistoryOverview } from "./history-overview";
import { dateLabel, HistoryPlot, rangeLabel } from "./history-plot";

const groups = [
  ["daily", "Day"],
  ["weekly", "Week"],
  ["monthly", "Month"],
  ["quarterly", "Quarter"],
  ["yearly", "Year"],
] as const;
const metrics = [
  ["sum", "Total"],
  ["average", "Daily average"],
  ["peak", "Peak day"],
  ["running", "Cumulative"],
] as const;
const chartTheme = {
  "--color-bg": "#0d1520",
  "--color-panel": "#111b28",
  "--color-ink": "#c8d7e5",
  "--color-muted": "#aabacf",
  "--color-line": "#2c3a4a",
  "--color-lime": "#43dfc4",
  "--color-solar": "#ffbf68",
  "--color-pink": "#ffac90",
  colorScheme: "dark",
} as CSSProperties;
const panel = "min-w-0 overflow-hidden border border-line bg-bg text-white tabular-nums";
function ReportsLink() {
  const t = useT();
  return (
    <Link
      href="/finance?kind=weekly"
      prefetch={false}
      className="inline-flex min-h-10 items-center gap-1 text-xs font-medium text-ink hover:underline"
    >
      {t("Published reports")}
      <Icon name="chevronRight" size={14} />
    </Link>
  );
}
type ChartView = "area" | "bar" | "stack" | "iso";
export function HistoryExplorer({
  data,
  initialView = "area",
}: {
  data: History;
  initialView?: ChartView;
}) {
  const t = useT();
  return (
    <main style={chartTheme} id="main" className="mx-auto w-full min-w-0 p-2 sm:p-4 lg:p-5">
      {data.days.length ? (
        <Terminal data={data} initialView={initialView} />
      ) : (
        <div className={panel + " rounded-xl p-6"}>
          <h1 className="mb-3 text-xl font-semibold">{t("Spending history")}</h1>
          <p className="text-ink">
            {t("Daily history will appear here after the first backfill from your Mac.")}
          </p>
          <ReportsLink />
        </div>
      )}
    </main>
  );
}

function Terminal({ data, initialView }: { data: History; initialView: ChartView }) {
  const t = useT(),
    locale = useLocale();
  const bounds = { from: data.days[0]!.date, to: data.days.at(-1)!.date };
  const currencies = useMemo(
    () => [...new Set(data.days.flatMap((d) => d.totals.map((c) => c.currency)))].sort(),
    [data],
  );
  const [showDates, setShowDates] = useState(false);
  const [mode, setMode] = useState(currencies.includes("UYU") ? "UYU" : (currencies[0] ?? "UYU"));
  const [range, setRange] = useState<Range>(() =>
    length(bounds) < length(quickRange(bounds.to, 1)) ? bounds : quickRange(bounds.to, 1),
  );
  const [past, setPast] = useState<Range[]>([]);
  const [group, setGroup] = useState<Group>("daily");
  const [metric, setMetric] = useState<Metric>("sum");
  const [category, setCategory] = useState<number | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<ChartView>(initialView),
    [trend, setTrend] = useState(true),
    [expanded, setExpanded] = useState(false);
  const layered = view === "iso" || view === "stack";
  const filter = layered ? null : category;
  const measure = layered ? "sum" : metric;
  const unit = displayCurrency(mode);
  const index = useMemo(() => observations(data, mode), [data, mode]);
  const days = useMemo(() => samples(index, range, filter), [index, range, filter]);
  const timeline = useMemo(
    () => samples(index, { from: bounds.from, to: bounds.to }, filter),
    [index, bounds.from, bounds.to, filter],
  );
  const stats = useMemo(() => summarize(days), [days]);
  const previous = useMemo(
    () =>
      summarize(
        samples(
          index,
          { from: shift(range.from, -length(range)), to: shift(range.from, -1) },
          filter,
        ),
      ),
    [index, range, filter],
  );
  const buckets = useMemo(() => aggregate(days, group, measure), [days, group, measure]);
  const layers = useMemo(
    () => (layered ? composeCategories(days, buckets, stats.categories) : null),
    [layered, days, buckets, stats.categories],
  );
  const difference =
    stats.covered === days.length && previous.covered === days.length && previous.sum > 0n
      ? Number(((stats.sum - previous.sum) * 1000n) / previous.sum) / 10
      : null;
  const selection = selected
    ? buckets.findIndex((b) => selected >= b.from && selected <= b.to)
    : -1;
  const chosen = buckets[selection] ?? null;
  const label =
    stats.categories.find((c) => c.key === category)?.name ??
    data.labels.find((c) => c.key === category)?.name;
  const formatted = (value: bigint | null) => (value === null ? "—" : price(value, locale));
  function goDay(date: string) {
    setGroup("daily");
    setSelected(date);
  }
  function change(next: Range) {
    if (range.from === next.from && range.to === next.to) return;
    setPast((list) => [...list.slice(-15), range]);
    setSelected(null);
    setRange(next);
  }
  function undo() {
    setRange(past.at(-1)!);
    setPast(past.slice(0, -1));
    setSelected(null);
  }
  function choose(index: number, key?: number | null) {
    if (layered && key !== undefined) setCategory(key);
    setSelected(buckets[index]!.from);
  }
  const showTrend = view !== "iso" && measure !== "running" && buckets.length >= 7;
  const mean = showTrend && trend ? trailingMean(buckets, selection) : null;
  const focused = layers?.columns[selection]?.find((c) => c.key === category);
  const plottedIndex = selection < 0 ? buckets.length - 1 : selection;
  const content = (
    <div className={panel + (expanded ? " min-h-dvh" : " rounded-xl shadow-xl")}>
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-3 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
            <Icon name="curve" className="text-lime" size={21} />
            {t("Spending history")}
          </h1>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
            <Icon name="admin" size={13} />
            {t("Private")} · {t("Through {date}", { date: dateLabel(bounds.to, locale) })}
          </span>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          {!expanded && (
            <div className="hidden sm:block">
              <ReportsLink />
            </div>
          )}
          <Select
            aria-label={t("Display currency")}
            className={picker + " max-w-full font-mono"}
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              setCategory(null);
            }}
          >
            {(currencies.length ? currencies : ["UYU"]).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
            {currencies.includes("UYU") && <option value={asUSD}>UYU → USD</option>}
            {currencies.includes("UYU") && currencies.includes("USD") && (
              <option value={combinedUSD}>UYU + USD → USD</option>
            )}
          </Select>
          <Button
            aria-label={expanded ? t("Exit full screen") : t("Full screen")}
            title={expanded ? t("Exit full screen") : t("Full screen")}
            onClick={() => setExpanded(!expanded)}
            className={secondary}
          >
            <Icon name={expanded ? "minimize" : "maximize"} />
          </Button>
        </div>
      </header>
      <div className="grid gap-2 border-b border-line p-3 sm:hidden">
        <Button
          className={secondary + " h-auto! justify-between! whitespace-normal!"}
          aria-expanded={showDates}
          onClick={() => setShowDates(!showDates)}
        >
          <Icon name="calendar" size={14} />
          <span>
            {rangeLabel(range, locale)} · {t(groups.find(([key]) => key === group)![1])}
          </span>
          <Icon name="filters" size={15} />
        </Button>
      </div>
      <div
        className={
          (showDates ? "flex" : "hidden") +
          " flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:flex sm:px-5"
        }
      >
        <DateControls
          range={range}
          bounds={bounds}
          change={change}
          undo={past.length ? undo : null}
        />
        <div className={groupStyle} aria-label={t("Group by")} role="group">
          {groups.map(([key, name]) => (
            <Toggle
              key={key}
              active={key === group}
              action={() => {
                setGroup(key);
              }}
            >
              {t(name)}
            </Toggle>
          ))}
        </div>
      </div>
      <div className="grid min-w-0 grid-cols-2 gap-y-2 border-b border-line bg-panel py-3 sm:gap-y-4 sm:py-4 sm:grid-cols-4">
        <div className="min-w-0 px-4 sm:px-5">
          <p className={eyebrow}>
            {t("Recorded purchases")} · {unit}
          </p>
          <p
            style={{ fontSize: "clamp(19px,2vw,30px)" }}
            className="mt-1 font-semibold tracking-tight wrap-anywhere"
          >
            {formatted(stats.covered ? stats.sum : null)}
          </p>
          <p className="text-[11px] text-muted">
            {difference === null ? (
              t("Comparison unavailable")
            ) : (
              <>
                <span className={difference > 0 ? "text-pink" : "text-lime"}>
                  {difference > 0 ? "+" : ""}
                  {difference.toFixed(1)}%
                </span>{" "}
                {t("vs previous {n} days", { n: days.length })}
              </>
            )}
          </p>
        </div>
        <div className="min-w-0 border-l border-line px-4 sm:px-5">
          <p className={eyebrow}>{t("Daily average")}</p>
          <p
            style={{ fontSize: "clamp(19px,2vw,30px)" }}
            className="mt-1 font-medium tracking-tight wrap-anywhere"
          >
            {formatted(stats.average)}
          </p>
          <p className="text-[11px] text-muted">{t("Covered days only")}</p>
        </div>
        <div className="min-w-0 border-line px-4 sm:border-l sm:px-5">
          <p className={eyebrow}>{t("Peak day")}</p>
          <p
            style={{ fontSize: "clamp(19px,2vw,30px)" }}
            className="mt-1 font-medium tracking-tight wrap-anywhere"
          >
            {formatted(stats.peak?.amount ?? null)}
          </p>
          {stats.peak && (
            <Button
              variant="ghost"
              className="h-auto! px-0! text-xs! text-lime! hover:underline!"
              onClick={() => goDay(stats.peak!.date)}
            >
              {dateLabel(stats.peak.date, locale)} ↗
            </Button>
          )}
        </div>
        <div className="min-w-0 border-l border-line px-4 sm:px-5">
          <p className={eyebrow}>{t("Covered days")}</p>
          <p
            style={{ fontSize: "clamp(19px,2vw,30px)" }}
            className="mt-1 font-medium tracking-tight"
          >
            {stats.covered}
            <span className="text-base text-muted"> / {days.length}</span>
          </p>
          <p
            className={"text-[11px] " + (stats.covered < days.length ? "text-solar" : "text-muted")}
          >
            {stats.missingRates
              ? t("{n} days without a usable rate", { n: stats.missingRates })
              : stats.covered === days.length
                ? t("All dates reported")
                : t("Partial totals · gaps excluded")}
          </p>
        </div>
      </div>
      <div className="grid min-w-0 lg:grid-cols-[minmax(0,1fr)_minmax(300px,26%)]">
        <section className="min-w-0 px-4 py-4 sm:px-5" aria-label={t("Spending over time")}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="contents min-w-0 flex-wrap items-center gap-2 sm:flex">
              <Select
                className={picker}
                aria-label={t("Aggregation")}
                value={measure}
                disabled={layered}
                title={layered ? t("Category views show total spending") : undefined}
                onChange={(e) => {
                  const item = metrics.find(([key]) => key === e.target.value);
                  if (item) setMetric(item[0]);
                }}
              >
                {metrics.map(([key, name]) => (
                  <option key={key} value={key}>
                    {t(name)}
                  </option>
                ))}
              </Select>
              {label ? (
                <Button className={secondary + " max-w-full"} onClick={() => setCategory(null)}>
                  {category !== null && (
                    <span
                      className="size-2 rounded-xs"
                      style={{ background: categoryColor(category) }}
                    />
                  )}
                  <span className="truncate">{label}</span>
                  <Icon name="close" size={12} />
                </Button>
              ) : (
                <span className="order-1 flex items-center gap-2 text-xs text-ink sm:order-none">
                  <span className="h-0.5 w-4 bg-lime" />
                  {t("All categories")}
                </span>
              )}
              {showTrend && (
                <Toggle active={trend} action={() => setTrend(!trend)}>
                  <span className="w-4 border-t-2 border-dashed border-solar" />
                  {t("7-point mean")}
                </Toggle>
              )}
            </div>
            <div className={groupStyle + " max-sm:-order-1"}>
              <Toggle
                label={t("Area chart")}
                active={view === "area"}
                action={() => {
                  setView("area");
                  if (layered) setCategory(null);
                }}
              >
                <Icon name="curve" />
              </Toggle>
              <Toggle
                label={t("Bar chart")}
                active={view === "bar"}
                action={() => {
                  setView("bar");
                  if (layered) setCategory(null);
                }}
              >
                <Icon name="finance" />
              </Toggle>
              <Toggle
                label={t("Stacked bars")}
                active={view === "stack"}
                action={() => {
                  setView("stack");
                  if (!layered) setCategory(null);
                }}
              >
                <Icon name="stacked" />
              </Toggle>
              <Toggle
                label={t("Isometric view")}
                active={view === "iso"}
                action={() => {
                  setView("iso");
                  if (!layered) setCategory(null);
                }}
              >
                <Icon name="isometric" />
              </Toggle>
            </div>
          </div>
          {view === "iso" && layers ? (
            <IsometricPlot
              key={range.from + range.to + group}
              buckets={buckets}
              layers={layers}
              unit={unit}
              expanded={expanded}
              selected={plottedIndex}
              focus={category}
              select={choose}
            />
          ) : (
            <HistoryPlot
              key={range.from + range.to + group}
              buckets={buckets}
              unit={unit}
              selected={plottedIndex}
              select={choose}
              zoom={change}
              bars={view !== "area"}
              layers={layers}
              focus={category}
              trend={showTrend && trend}
              expanded={expanded}
            />
          )}
          <div
            className={
              (view === "iso" ? "mt-3" : "mt-14") +
              " flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted"
            }
          >
            {chosen && view !== "iso" ? (
              <div aria-live="polite" className="flex flex-wrap gap-2 font-mono">
                <span>{rangeLabel(chosen, locale)}</span>
                <strong className="text-white">
                  {chosen.value === null
                    ? t("No data")
                    : exactPrice(chosen.value, locale) + " " + unit}
                </strong>
                {category !== null && layers && chosen.value !== null && (
                  <span style={{ color: categoryColor(category) }}>
                    {focused?.name ?? label} · {exactPrice(focused?.amount ?? 0n, locale)} {unit}
                  </span>
                )}
                {mean !== null && (
                  <span className="text-solar">
                    {t("7-point mean")} · {exactPrice(mean, locale)} {unit}
                  </span>
                )}
              </div>
            ) : (
              <span>
                {view === "iso"
                  ? t("Select a column · Arrow keys move between dates and categories")
                  : t("Select a point for details · Drag to zoom")}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span
                className="size-2.5 border"
                style={{
                  background: "repeating-linear-gradient(135deg,#43546a 0 1px,transparent 1px 3px)",
                }}
              />
              {t("Missing")}
              <span className="ml-2 h-0.5 w-3 bg-solar" />
              {t("Partial")}
            </span>
          </div>
          <HistoryOverview
            unit={unit}
            inspect={goDay}
            days={timeline}
            range={range}
            change={change}
          />
        </section>
        <Breakdown
          days={days}
          selected={chosen}
          layered={layered}
          category={category}
          filter={setCategory}
          unit={unit}
          goDay={goDay}
          reset={() => setSelected(null)}
        />
      </div>
      <WeekdayPattern stats={stats} unit={unit} />
      <PointTable
        key={range.from + range.to + group}
        buckets={buckets}
        unit={unit}
        select={choose}
      />
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-panel px-4 py-3 text-[11px] text-muted sm:px-5">
        {!expanded && (
          <div className="sm:hidden">
            <ReportsLink />
          </div>
        )}
        <span>{t("Local notification totals · Montevideo calendar · Excludes bank balances")}</span>
        {(mode === asUSD || mode === combinedUSD) && (
          <span className="text-solar">
            {t("BCU reference · Latest prior quote up to 7 days · Estimated USD")}
          </span>
        )}
      </footer>
    </div>
  );
  return expanded ? (
    <Dialog
      open
      size="fullscreen"
      label={t("Spending history")}
      onClose={() => setExpanded(false)}
      style={{
        position: "fixed",
        inset: 0,
        margin: 0,
        maxHeight: "none",
        maxWidth: "none",
        borderRadius: 0,
        border: 0,
        background: "#0d1520",
        padding: 0,
      }}
    >
      {content}
    </Dialog>
  ) : (
    content
  );
}

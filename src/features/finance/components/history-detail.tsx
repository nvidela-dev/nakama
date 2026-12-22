"use client";
import { useState } from "react";
import { useLocale, useT } from "@/shared/i18n/provider";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/controls";
import { Icon } from "@/shared/ui/icon";
import { divide, exactPrice, price, shift, summarize, type Bucket, type Sample } from "../history";
import { dateLabel, rangeLabel } from "./history-plot";
import { categoryColor } from "./history-colors";
import { picker, secondary } from "./history-controls";

export const eyebrow = "text-[10px] font-semibold uppercase tracking-widest text-muted";
const ratio = (n: bigint, total: bigint) => (total ? Number(divide(n * 1000n, total)) / 10 : 0);

export function Breakdown({
  days,
  selected,
  layered,
  category,
  filter,
  unit,
  goDay,
  reset,
}: {
  days: Sample[];
  selected: Bucket | null;
  category: number | null;
  layered: boolean;
  filter: (id: number | null) => void;
  unit: string;
  goDay: (date: string) => void;
  reset: () => void;
}) {
  const locale = useLocale(),
    t = useT();
  const data = selected ? days.slice(selected.offset, selected.offset + selected.days) : days;
  const summary = summarize(
    category === null || layered
      ? data
      : data.map((day) => ({
          ...day,
          amount:
            day.amount === null ? null : day.categories.reduce((sum, c) => sum + c.amount, 0n),
        })),
  );
  const day = selected?.days === 1 ? data[0] : undefined;
  return (
    <aside
      className="flex min-w-0 flex-col gap-3 border-t border-line bg-panel p-4 lg:border-t-0 lg:border-l lg:p-5"
      aria-label={t("Category analysis")}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className={eyebrow}>{t("Spending by category")}</h2>
        {selected && (
          <Button variant="ghost" className="h-6! px-1! text-xs! text-lime!" onClick={reset}>
            {t("Entire range")}
          </Button>
        )}
      </div>
      <div aria-live="polite" aria-atomic="true">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink">
          <span>{selected ? rangeLabel(selected, locale) : t("All selected dates")}</span>
          {day && day.revision > 1 && (
            <span className="text-xs text-solar">{t("Revision {n}", { n: day.revision })}</span>
          )}
        </div>
        <p className="mt-1 flex flex-wrap items-baseline gap-2 text-2xl font-semibold tracking-tight wrap-anywhere">
          {summary.covered ? price(summary.sum, locale) : "—"}{" "}
          <span className="font-mono text-xs text-muted">{unit}</span>
        </p>
        {summary.covered < data.length && (
          <p className="mt-1 text-xs text-solar">
            {summary.covered === 0
              ? t("No data for this selection")
              : t("{n} days missing", { n: data.length - summary.covered })}
          </p>
        )}
        {summary.covered === data.length && summary.sum === 0n && (
          <p className="mt-1 text-xs text-muted">{t("Confirmed zero spending")}</p>
        )}
        {day?.quote && (
          <p className="mt-1 text-xs text-muted">
            {t("BCU rate")} · 1 USD ={" "}
            {Number(day.quote.rate).toLocaleString(locale === "es" ? "es-UY" : "en-US", {
              maximumFractionDigits: 6,
            })}{" "}
            UYU
            <br />
            {t("Quote date")} · {dateLabel(day.quote.date, locale)}
          </p>
        )}
        {summary.missingRates > 0 && (
          <p className="mt-1 text-xs text-solar">
            {t("{n} days without a usable rate", { n: summary.missingRates })}
          </p>
        )}
      </div>
      {summary.categories.length > 0 && (
        <>
          <div
            className="flex h-2 cursor-crosshair overflow-hidden rounded-xs"
            aria-hidden="true"
            onPointerUp={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const percent = (e.clientX - rect.left) / rect.width;
              let end = 0n;
              const row = summary.categories.find((c) => {
                end += c.amount;
                return Number(end) / Number(summary.sum) >= percent;
              });
              if (row) filter(row.key === category ? null : row.key);
            }}
          >
            {summary.categories.map((row) => (
              <span
                key={row.key}
                style={{
                  width: (Number(row.amount) / Number(summary.sum)) * 100 + "%",
                  background: categoryColor(row.key),
                }}
              />
            ))}
          </div>
          <ul className="grid max-h-72 content-start divide-y divide-line overflow-y-auto lg:max-h-[35vh]">
            {summary.categories.map((row) => (
              <li key={row.key} className="min-w-0">
                <Button
                  variant="ghost"
                  aria-pressed={category === row.key}
                  style={{ gridTemplateColumns: "8px minmax(0,1fr) auto 42px" }}
                  onClick={() => filter(category === row.key ? null : row.key)}
                  className={
                    "grid! h-auto! min-h-10! w-full! gap-2! px-0.5! py-2! text-xs! font-normal! text-ink! hover:bg-bg! " +
                    (category === row.key ? "bg-bg! text-solar!" : "")
                  }
                >
                  <span
                    className="size-2 rounded-xs"
                    style={{ background: categoryColor(row.key) }}
                  />
                  <span className="text-left wrap-anywhere whitespace-normal">{row.name}</span>
                  <span className="font-mono">
                    {category === row.key
                      ? exactPrice(row.amount, locale)
                      : price(row.amount, locale)}
                  </span>
                  <span className="text-right text-[11px] text-muted">
                    {ratio(row.amount, summary.sum).toLocaleString(
                      locale === "es" ? "es-UY" : "en-US",
                    )}
                    %
                  </span>
                </Button>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">
            {layered
              ? t("Select a category to highlight it across time.")
              : t("Select a category to isolate it on the chart.")}
          </p>
        </>
      )}
      {selected && (
        <div className="mt-1 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <label className="grid gap-1 text-xs text-muted">
            {t("Inspect a day")}
            <Input
              type="date"
              className={picker}
              min={days[0]!.date}
              max={days.at(-1)!.date}
              key={selected.from}
              defaultValue={selected.from}
              onChange={(e) => {
                if (e.target.value && e.target.validity.valid) goDay(e.target.value);
              }}
            />
          </label>
          <div className="flex items-end gap-1 self-end">
            <Button
              className={secondary}
              aria-label={t("Previous day")}
              disabled={selected.from <= days[0]!.date}
              onClick={() => goDay(shift(selected.from, -1))}
            >
              <Icon name="chevronLeft" />
            </Button>
            <Button
              className={secondary}
              aria-label={t("Next day")}
              disabled={selected.from >= days.at(-1)!.date}
              onClick={() => goDay(shift(selected.from, 1))}
            >
              <Icon name="chevronRight" />
            </Button>
          </div>
          {selected.days > 1 && (
            <Button className={secondary} onClick={() => goDay(selected.from)}>
              {t("Show daily points")}
            </Button>
          )}
        </div>
      )}
    </aside>
  );
}

export function WeekdayPattern({
  stats,
  unit,
}: {
  stats: ReturnType<typeof summarize>;
  unit: string;
}) {
  const t = useT(),
    locale = useLocale();
  const [selected, setSelected] = useState<number | null>(null);
  const week = stats.weekdays.map((d) => (d.count ? divide(d.sum, BigInt(d.count)) : null));
  const max = week.reduce<bigint>((a, b) => (b !== null && b > a ? b : a), 0n);
  return (
    <section className="grid gap-3 border-t border-line px-4 py-4 sm:px-5">
      <h2 className={eyebrow}>
        {t("Average by weekday")} · {unit}
      </h2>
      <div className="grid grid-cols-3 gap-x-4  gap-y-3 sm:grid-cols-7">
        {week.map((n, i) => (
          <Button
            key={i}
            variant="ghost"
            aria-pressed={selected === i}
            onClick={() => setSelected(selected === i ? null : i)}
            className="block! h-auto! min-w-0! px-0! text-ink! hover:bg-line!"
          >
            <span style={{ display: "block", width: "100%" }}>
              <span className="flex flex-wrap items-baseline justify-between gap-x-1 text-[11px]">
                <span className="text-muted">
                  {new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(
                    Date.UTC(2024, 0, 1 + i),
                  )}
                </span>
                <span className="font-mono wrap-anywhere">
                  {n === null ? "—" : price(n, locale)}
                </span>
              </span>
              <span className="mt-1.5 block h-1 rounded bg-line">
                <span
                  className={"block h-full rounded " + (n === max ? "bg-solar" : "bg-lime")}
                  style={{ width: ratio(n ?? 0n, max) + "%" }}
                />
              </span>
            </span>
          </Button>
        ))}
      </div>
      {selected !== null && (
        <div aria-live="polite" className="text-xs text-muted">
          {new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(
            Date.UTC(2024, 0, 1 + selected),
          )}{" "}
          · {t("Covered days")} {stats.weekdays[selected]!.count} · {t("Total")}{" "}
          {stats.weekdays[selected]!.count
            ? exactPrice(stats.weekdays[selected]!.sum, locale) +
              " " +
              unit +
              " · " +
              t("Daily average") +
              " " +
              exactPrice(week[selected]!, locale) +
              " " +
              unit
            : "—"}
        </div>
      )}
    </section>
  );
}

export function PointTable({
  buckets,
  unit,
  select,
}: {
  buckets: Bucket[];
  unit: string;
  select: (i: number) => void;
}) {
  const t = useT(),
    locale = useLocale();
  const [page, setPage] = useState(0);
  const start = page * 24;
  return (
    <details className="border-t border-line px-4 text-xs sm:px-5">
      <summary className="cursor-pointer py-4 text-ink">
        {t("Chart data")} · {buckets.length}
      </summary>
      <table className="w-full text-left">
        <thead>
          <tr className="text-ink">
            <th scope="col">{t("Period")}</th>
            <th scope="col">{t("Covered days")}</th>
            <th scope="col" className="text-right">
              {unit}
            </th>
          </tr>
        </thead>
        <tbody>
          {buckets.slice(start, start + 24).map((b, i) => (
            <tr key={b.from} className="border-t border-line">
              <th scope="row">
                <Button
                  variant="ghost"
                  className="h-auto! px-0! py-2! text-xs! whitespace-normal! text-lime!"
                  onClick={() => select(start + i)}
                >
                  {rangeLabel(b, locale)}
                </Button>
              </th>
              <td>
                {b.covered}/{b.days}
              </td>
              <td className="text-right font-mono">
                {b.value === null ? "—" : price(b.value, locale)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {buckets.length > 24 && (
        <div className="flex gap-2 py-3">
          <Button disabled={!page} className={secondary} onClick={() => setPage(page - 1)}>
            {t("Previous")}
          </Button>
          <Button
            disabled={start + 24 >= buckets.length}
            className={secondary}
            onClick={() => setPage(page + 1)}
          >
            {t("Next")}
          </Button>
        </div>
      )}
    </details>
  );
}

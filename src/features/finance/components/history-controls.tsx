"use client";
import { useState, type ReactNode } from "react";
import { useT, useLocale } from "@/shared/i18n/provider";
import { Button } from "@/shared/ui/button";
import { Input, Select } from "@/shared/ui/controls";
import { Icon } from "@/shared/ui/icon";
import { monthRange, quickRange, type Range } from "../history";
import { rangeLabel } from "./history-plot";

export const secondary =
  "h-8! rounded-md! border! border-line! bg-panel! px-2.5! text-xs! text-ink! shadow-none! hover:border-muted! disabled:opacity-40 focus-visible:outline-2! focus-visible:outline-lime!";
export const picker = "min-w-0 rounded-md border-line! bg-panel! text-xs! text-ink!";
export function Toggle({
  active,
  children,
  action,
  label,
}: {
  active: boolean;
  children: ReactNode;
  action: () => void;
  label?: string;
}) {
  return (
    <Button
      aria-pressed={active}
      aria-label={label}
      title={label}
      onClick={action}
      variant="ghost"
      className={
        "h-8! rounded-md! border-0! px-2.5! text-xs! font-medium! shadow-none! focus-visible:outline-2! focus-visible:outline-lime! " +
        (active
          ? "bg-lime! text-dark! hover:bg-lime! hover:text-dark!"
          : "text-muted! hover:bg-line! hover:text-ink!")
      }
    >
      {children}
    </Button>
  );
}
export const groupStyle =
  "inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-lg border border-line bg-bg p-0.5";

export function DateControls({
  bounds,
  range,
  change,
  undo,
}: {
  bounds: Range;
  range: Range;
  change: (r: Range) => void;
  undo: (() => void) | null;
}) {
  const t = useT(),
    locale = useLocale();
  const [edit, setEdit] = useState(false);
  const month = range.to.slice(0, 7);
  const whole = monthRange(month);
  const aligned = whole.from === range.from && whole.to === range.to;
  const firstYear = Number(bounds.from.slice(0, 4)),
    lastYear = Number(bounds.to.slice(0, 4));
  function pick(next: Range) {
    setEdit(false);
    change(next);
  }
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className={groupStyle} role="group" aria-label={t("Quick ranges")}>
          {[
            [0, "7D"],
            [1, "1M"],
            [3, "3M"],
            [12, locale === "es" ? "1A" : "1Y"],
            [-1, t("All")],
          ].map(([n, label]) => {
            const choice = n === -1 ? bounds : quickRange(bounds.to, Number(n));
            return (
              <Toggle
                key={n}
                active={range.from === choice.from && range.to === choice.to}
                action={() => pick(choice)}
              >
                {label}
              </Toggle>
            );
          })}
        </div>
        <div className="flex max-w-full items-center gap-1">
          <Button
            variant="ghost"
            className={secondary}
            aria-label={t("Previous month")}
            disabled={month <= bounds.from.slice(0, 7)}
            onClick={() => pick(monthRange(month, -1))}
          >
            <Icon name="chevronLeft" />
          </Button>
          <Select
            aria-label={t("Calendar month")}
            value={aligned ? month.slice(5) : ""}
            className={picker + " w-20"}
            onChange={(e) => pick(monthRange(month.slice(0, 5) + e.target.value))}
          >
            {!aligned && (
              <option value="" disabled>
                {t("Month")}
              </option>
            )}
            {Array.from({ length: 12 }, (_, i) => (
              <option value={String(i + 1).padStart(2, "0")} key={i}>
                {new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }).format(
                  Date.UTC(2024, i, 1),
                )}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t("Calendar year")}
            value={month.slice(0, 4)}
            className={picker + " w-20"}
            onChange={(e) => pick(monthRange(e.target.value + month.slice(4)))}
          >
            {Array.from({ length: lastYear - firstYear + 1 }, (_, n) => (
              <option key={n}>{lastYear - n}</option>
            ))}
          </Select>
          <Button
            variant="ghost"
            className={secondary}
            aria-label={t("Next month")}
            disabled={month >= bounds.to.slice(0, 7)}
            onClick={() => pick(monthRange(month, 1))}
          >
            <Icon name="chevronRight" />
          </Button>
        </div>
        <Button
          className={secondary + " max-w-full"}
          aria-label={t("Custom dates") + " · " + rangeLabel(range, locale)}
          title={t("Custom dates")}
          aria-expanded={edit}
          onClick={() => setEdit(!edit)}
        >
          <Icon name="calendar" size={14} />
          {rangeLabel(range, locale)}
          <Icon name="chevronDown" size={14} />
        </Button>
        {undo && (
          <Button
            variant="ghost"
            className={secondary}
            aria-label={t("Undo range change")}
            title={t("Undo range change")}
            onClick={undo}
          >
            <Icon name="rotateLeft" />
          </Button>
        )}
      </div>
      {edit && (
        <form
          className="flex flex-wrap items-end gap-2 text-xs text-muted"
          key={range.from + range.to}
          onSubmit={(e) => {
            e.preventDefault();
            const inputs = new FormData(e.currentTarget);
            const from = String(inputs.get("from")),
              to = String(inputs.get("to"));
            if (from <= to) pick({ from, to });
          }}
        >
          <div className="flex w-full flex-wrap items-center gap-2">
            <Button
              className={secondary}
              onClick={() =>
                pick({ from: month.slice(0, 4) + "-01-01", to: month.slice(0, 4) + "-12-31" })
              }
            >
              {month.slice(0, 4)}
            </Button>
            {[1, 2, 3, 4].map((quarter) => {
              const january = month.slice(0, 4) + "-01";
              return (
                <Button
                  key={quarter}
                  className={secondary}
                  onClick={() =>
                    pick({
                      from: monthRange(january, 3 * quarter - 3).from,
                      to: monthRange(january, 3 * quarter - 1).to,
                    })
                  }
                >
                  {locale === "es" ? "T" : "Q"}
                  {quarter}
                </Button>
              );
            })}
          </div>
          <DateInputs range={range} bounds={bounds} />
          <Button type="submit" className={secondary}>
            {t("Apply range")}
          </Button>
        </form>
      )}
    </div>
  );
}
function DateInputs({ range, bounds }: { range: Range; bounds: Range }) {
  const t = useT();
  const [start, setStart] = useState(range.from);
  return (
    <>
      <label className="grid gap-1">
        {t("From date")}
        <Input
          type="date"
          name="from"
          required
          min={range.from < bounds.from ? range.from : bounds.from.slice(0, 4) + "-01-01"}
          max={bounds.to.slice(0, 4) + "-12-31"}
          defaultValue={range.from}
          onChange={(e) => setStart(e.target.value)}
          className={picker}
        />
      </label>
      <label className="grid gap-1">
        {t("Through date")}
        <Input
          type="date"
          name="to"
          required
          min={start}
          max={bounds.to.slice(0, 4) + "-12-31"}
          defaultValue={range.to}
          className={picker}
        />
      </label>
    </>
  );
}

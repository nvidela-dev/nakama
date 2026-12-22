"use client";
import { useMemo, useState, type PointerEvent } from "react";
import { useLocale, useT } from "@/shared/i18n/provider";
import { DataPlot } from "@/shared/ui/data-plot";
import { exactPrice, length, shift, type Range, type Sample } from "../history";
import { dateLabel, rangeLabel } from "./history-plot";

// Compress the full timeline into at most 500 vertical strokes, keeping gaps empty.
function overview(days: Sample[]) {
  const size = Math.ceil(days.length / 500);
  const means: number[] = [];
  let high = 0;
  for (let start = 0; start < days.length; start += size) {
    let total = 0,
      count = 0;
    for (const day of days.slice(start, start + size)) {
      if (day.amount === null) continue;
      total += Number(day.amount);
      count++;
    }
    means.push(count ? total / count : -1);
    high = Math.max(high, means.at(-1)!);
  }
  return means
    .map((v, i) =>
      v < 0 ? "" : "M" + ((i + 0.5) * 1000) / means.length + ",39v-" + (1 + (36 * v) / (high || 1)),
    )
    .join("");
}

export function HistoryOverview({
  days,
  range,
  change,
  unit,
  inspect,
}: {
  unit: string;
  inspect: (date: string) => void;
  days: Sample[];
  range: Range;
  change: (r: Range) => void;
}) {
  const locale = useLocale(),
    t = useT();
  const chart = useMemo(() => overview(days), [days]);
  const [drag, setDrag] = useState<{ grab: number; offset: number; startX: number } | null>(null);
  const [under, setUnder] = useState<Sample | null>(null);
  const from = days[0]!.date,
    to = days.at(-1)!.date;
  const span = length(range),
    n = days.length;
  const limit = Math.max(0, n - span);
  const clamp = (value: number) => Math.max(0, Math.min(value, limit));
  const start = clamp(length({ from, to: range.from }) - 1);
  const at = drag?.offset ?? start;
  const windowAt = (i: number) => ({ from: shift(from, i), to: shift(from, i + span - 1) });
  const hit = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(n - 1, Math.floor((n * (e.clientX - rect.left)) / rect.width)));
  };
  if (n < 2) return null;
  return (
    <div className="mt-3">
      <div
        role="slider"
        aria-label={t("Pan across history")}
        tabIndex={limit ? 0 : -1}
        aria-disabled={!limit}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={at}
        aria-valuetext={rangeLabel(drag ? windowAt(at) : range, locale)}
        className={
          "relative h-11 touch-pan-y overflow-hidden rounded border border-line bg-panel outline-offset-2 select-none focus-visible:outline-2 focus-visible:outline-lime " +
          (limit ? "cursor-ew-resize" : "")
        }
        onKeyDown={(e) => {
          if (!limit) return;
          const step = {
            ArrowLeft: -1,
            ArrowRight: 1,
            PageUp: span,
            PageDown: -span,
            Home: -n,
            End: n,
          }[e.key];
          if (step === undefined) return;
          e.preventDefault();
          change(windowAt(clamp(start + step)));
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const pos = hit(e);
          const grab = pos >= start && pos < start + span ? pos - start : Math.floor(span / 2);
          setDrag({ startX: e.clientX, grab, offset: clamp(pos - grab) });
        }}
        onPointerMove={(e) => {
          setUnder(days[hit(e)]!);
          if (drag) setDrag({ ...drag, offset: clamp(hit(e) - drag.grab) });
        }}
        onPointerLeave={() => setUnder(null)}
        onPointerCancel={() => {
          setUnder(null);
          setDrag(null);
        }}
        onPointerUp={(e) => {
          if (drag) {
            if (limit) change(windowAt(clamp(hit(e) - drag.grab)));
            if (Math.abs(e.clientX - drag.startX) < 4) inspect(days[hit(e)]!.date);
            setDrag(null);
          }
        }}
      >
        <DataPlot className="absolute size-full" viewBox="0 0 1000 40" preserveAspectRatio="none">
          <path
            d={chart}
            stroke="var(--color-ink)"
            strokeOpacity=".72"
            strokeWidth={Math.max(1, 750 / Math.min(n, 500))}
          />
        </DataPlot>
        <div
          className="absolute inset-y-0 min-w-0.5 rounded-xs border border-solar bg-solar/15"
          style={{
            boxShadow: "0 0 0 200vw color-mix(in srgb, var(--color-bg) 55%, transparent)",
            left: (100 * at) / n + "%",
            width: Math.min(100, (100 * span) / n) + "%",
          }}
        >
          {!!limit && (
            <>
              <span className="absolute top-1/4 -left-0.5 h-1/2 w-1 rounded bg-solar" />
              <span className="absolute top-1/4 -right-0.5 h-1/2 w-1 rounded bg-solar" />
            </>
          )}
        </div>
      </div>
      <div className="mt-1 flex flex-wrap justify-between gap-x-2 text-[10px] text-muted">
        <span>{dateLabel(from, locale)}</span>
        <span className={drag ? "text-lime" : ""}>
          {drag && limit
            ? rangeLabel(windowAt(at), locale)
            : under
              ? dateLabel(under.date, locale) +
                " · " +
                (under.amount === null
                  ? t("No data")
                  : exactPrice(under.amount, locale) + " " + unit)
              : limit
                ? t("Drag to pan")
                : t("Full history")}
        </span>
        <span>{dateLabel(to, locale)}</span>
      </div>
    </div>
  );
}

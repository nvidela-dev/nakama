"use client";
import { useId, useMemo, useState, useRef, useEffect, type PointerEvent } from "react";
import { useT, useLocale } from "@/shared/i18n/provider";
import { DataPlot } from "@/shared/ui/data-plot";
import { categoryColor, categoryText, spendingColor } from "./history-colors";
import { exactPrice, trailingMean, type Composition, type Bucket, type Range } from "../history";

export function dateLabel(day: string, locale: string, year = true) {
  return new Intl.DateTimeFormat(locale === "es" ? "es-UY" : "en-US", {
    month: "short",
    day: "numeric",
    ...(year ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(new Date(day));
}
export function rangeLabel(r: Range, locale: string) {
  return r.from === r.to
    ? dateLabel(r.from, locale)
    : new Intl.DateTimeFormat(locale === "es" ? "es-UY" : "en-US", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).formatRange(new Date(r.from), new Date(r.to));
}
const ink = "var(--color-ink)";
const W = 1000,
  H = 300;
const x = (index: number, n: number) => (W * (index + 0.5)) / n;
export function chartCeiling(max: number) {
  const power = 10 ** Math.floor(Math.log10((max || 1) / 4));
  const step = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((v) => v * power * 4 >= max) ?? 10;
  return step * power * 4;
}
function stackedPaths(layers: Composition | null, ceiling: number) {
  const paths = new Map<number, string>();
  if (!layers) return paths;
  const n = layers.columns.length;
  const w = Math.min(70, (0.78 * W) / n);
  for (const [i, column] of layers.columns.entries()) {
    for (const c of column) {
      const y = H - (H * Number(c.top)) / 1e6 / ceiling;
      const height = (H * Number(c.amount)) / 1e6 / ceiling;
      paths.set(
        c.key,
        (paths.get(c.key) ?? "") +
          "M" +
          (x(i, n) - w / 2) +
          "," +
          y +
          "h" +
          w +
          "v" +
          height +
          "h-" +
          w +
          "Z",
      );
    }
  }
  return paths;
}
function geometry(buckets: Bucket[], bars: boolean) {
  const n = buckets.length;
  const values = buckets.map((b) => (b.value === null ? null : Number(b.value) / 1e6));
  const max = values.reduce<number>((m, v) => Math.max(m, v ?? 0), 0);
  const ceiling = chartCeiling(max);
  const y = (v: number) => H - (H * v) / ceiling;
  let stroke = "",
    area = "",
    average = "",
    missing = "",
    partial = "",
    dots = "",
    start = 0;
  let run = 0,
    sum = 0,
    avgRun = 0;
  for (let i = 0; i < n; i++) {
    const b = buckets[i]!,
      v = values[i]!,
      cx = x(i, n);
    if (v === null) {
      missing += `M${(i * W) / n},0h${W / n}v${H}h-${W / n}Z`;
      run = 0;
      sum = 0;
      avgRun = 0;
      continue;
    }
    if (b.days !== b.covered) partial += `M${(i * W) / n},${H}h${W / n}`;
    const cy = y(v);
    if (bars) {
      const w = Math.min(66, (W / n) * 0.74);
      area += `M${cx - w / 2},${H}V${cy}h${w}V${H}Z`;
      stroke += `M${cx - w / 2},${cy}h${w}`;
    } else {
      const pt = `${cx},${cy}`;
      if (!run) start = cx;
      stroke += (run ? "L" : "M") + pt;
      area += (run ? "L" : `M${cx},${H}L`) + pt;
      if (values[i + 1] == null) area += `L${cx},${H}L${start},${H}Z`;
      if (n <= 62 || (!run && values[i + 1] == null)) dots += `M${pt}h0.01`;
    }
    run++;
    if (b.covered !== b.days) {
      sum = 0;
      avgRun = 0;
      continue;
    }
    sum += v;
    avgRun++;
    if (avgRun > 7) sum -= values[i - 7]!;
    if (avgRun >= 7) average += (avgRun === 7 ? "M" : "L") + cx + "," + y(sum / 7);
  }
  return { ceiling, area, stroke, average, missing, partial, dots };
}
type Props = {
  buckets: Bucket[];
  unit: string;
  selected: number;
  bars: boolean;
  layers: Composition | null;
  focus: number | null;
  trend: boolean;
  expanded: boolean;
  select: (index: number, key?: number | null) => void;
  zoom: (range: Range) => void;
};
export function HistoryPlot({
  buckets,
  unit,
  selected,
  bars,
  layers,
  focus,
  trend,
  expanded,
  select,
  zoom,
}: Props) {
  const t = useT(),
    locale = useLocale(),
    uid = useId();
  const [hover, setHover] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [start, setStart] = useState<number | null>(null);
  const accent = !layers && focus !== null ? categoryColor(focus) : spendingColor;
  const n = buckets.length;
  const g = useMemo(() => geometry(buckets, bars), [buckets, bars]);
  const paths = useMemo(() => stackedPaths(layers, g.ceiling), [layers, g.ceiling]);
  const index = hover !== null && hover < n ? hover : selected;
  const point = buckets[index]!;
  const highlight = hover === null ? focus : over;
  const segment = layers?.columns[index]?.find((c) => c.key === highlight);
  const mean = trend ? trailingMean(buckets, index) : null;
  const target = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const amount = (1 - (e.clientY - box.top) / box.height) * g.ceiling * 1e6;
    return (
      layers?.columns[hit(e)]?.find(
        (row) => Number(row.top) >= amount && Number(row.bottom) <= amount,
      )?.key ?? null
    );
  };
  const offset = x(index, n) / 10;
  const position =
    point.value === null ? null : 100 - (Number(point.value) / 1e6 / g.ceiling) * 100;
  const value = (b: Bucket) =>
    b.value === null ? t("No data") : exactPrice(b.value, locale) + " " + unit;
  const hit = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(n - 1, Math.floor((n * (event.clientX - box.left)) / box.width)));
  };
  const tick = new Intl.NumberFormat(locale === "es" ? "es-UY" : "en-US", {
    notation: "compact",
    maximumSignificantDigits: 4,
  });
  return (
    <div className="relative my-5 mr-2 mb-10 ml-14 select-none sm:ml-16">
      <div
        role="slider"
        tabIndex={0}
        aria-label={t("Spending chart")}
        aria-valuemin={1}
        aria-valuemax={n}
        aria-valuenow={selected + 1}
        aria-valuetext={rangeLabel(buckets[selected]!, locale) + " · " + value(buckets[selected]!)}
        aria-describedby={uid + "hint"}
        className="relative cursor-crosshair touch-pan-y outline-offset-4 focus-visible:outline-2 focus-visible:outline-lime"
        style={{
          height: expanded ? "clamp(285px,calc(100dvh - 470px),900px)" : "clamp(245px,32vh,440px)",
        }}
        onKeyDown={(event) => {
          const move = {
            ArrowLeft: -1,
            ArrowRight: 1,
            ArrowDown: -1,
            ArrowUp: 1,
            PageUp: 7,
            PageDown: -7,
          }[event.key];
          if (move === undefined && event.key !== "Home" && event.key !== "End") return;
          event.preventDefault();
          setHover(null);
          select(
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? n - 1
                : Math.max(0, Math.min(n - 1, selected + (move ?? 0))),
          );
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setStart(hit(e));
          setHover(hit(e));
          setOver(target(e));
        }}
        onPointerMove={(e) => {
          if (e.pointerType !== "touch" || start !== null) {
            setHover(hit(e));
            setOver(target(e));
          }
        }}
        onPointerLeave={() => {
          if (start === null) setHover(null);
        }}
        onPointerCancel={() => {
          setStart(null);
          setHover(null);
        }}
        onPointerUp={(e) => {
          if (start === null) return;
          const end = hit(e);
          if (Math.abs(start - end) >= 2)
            zoom({
              from: buckets[Math.min(start, end)]!.from,
              to: buckets[Math.max(start, end)]!.to,
            });
          else select(end, target(e));
          setStart(null);
          setHover(null);
        }}
      >
        <span className="sr-only" id={uid + "hint"}>
          {t("Arrow keys select a point. Drag across the chart to narrow the range.")}
        </span>
        {/* One dot per fifth of a labeled step. Split wide time buckets and thin dense ones. */}
        <ReferenceGrid count={n} />
        {[0, 1, 2, 3, 4].map((j) => (
          <div
            key={j}
            className="pointer-events-none absolute inset-x-0 border-t border-line"
            style={{ top: j * 25 + "%" }}
          >
            <span className="absolute right-full -translate-y-1/2 pr-3 font-mono text-[11px] text-muted">
              {tick.format((g.ceiling * (4 - j)) / 4)}
            </span>
          </div>
        ))}
        <DataPlot
          viewBox="0 0 1000 300"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 size-full overflow-visible"
        >
          <defs>
            <linearGradient id={uid + "fill"} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={accent} stopOpacity={bars ? 0.95 : 0.26} />
              <stop offset="100%" stopColor={accent} stopOpacity={bars ? 0.22 : 0.015} />
            </linearGradient>
            <pattern id={uid + "gap"} width="10" height="10" patternUnits="userSpaceOnUse">
              <path d="M0 10L10 0" stroke="var(--color-muted)" opacity=".6" />
            </pattern>
          </defs>
          <path d={g.missing} fill={`url(#${uid}gap)`} />
          {layers ? (
            [...paths.entries()].map(([key, d]) => (
              <path
                key={key}
                data-layer={key}
                d={d}
                fill={categoryColor(key)}
                fillOpacity={highlight === null ? 0.93 : highlight === key ? 1 : 0.37}
              />
            ))
          ) : (
            <path d={g.area} fill={`url(#${uid}fill)`} />
          )}
          <path
            d={g.stroke}
            fill="none"
            vectorEffect="non-scaling-stroke"
            stroke={layers ? ink : accent}
            strokeWidth={layers ? 0.9 : 2.25}
            strokeLinejoin="round"
          />
          <path
            d={g.dots}
            stroke={accent}
            vectorEffect="non-scaling-stroke"
            strokeWidth={n === 1 ? 10 : 4.5}
            strokeLinecap="round"
          />
          <path
            d={g.partial}
            stroke="var(--color-solar)"
            strokeWidth="4"
            vectorEffect="non-scaling-stroke"
          />
          {trend && layers && (
            <path
              d={g.average}
              fill="none"
              stroke="var(--color-panel)"
              strokeOpacity=".82"
              strokeWidth="4"
              strokeDasharray="5 4"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {trend && (
            <path
              d={g.average}
              fill="none"
              stroke={ink}
              strokeWidth="1.8"
              vectorEffect="non-scaling-stroke"
              strokeDasharray="5 4"
            />
          )}
        </DataPlot>
        {start !== null && (
          <div
            className="absolute inset-y-0 border-x border-solar bg-solar/15"
            style={{
              left: (100 * Math.min(start, index)) / n + "%",
              width: (100 * (Math.abs(start - index) + 1)) / n + "%",
            }}
          />
        )}
        <div
          className="pointer-events-none absolute inset-y-0 border-l border-dashed border-ink/45"
          style={{ left: offset + "%" }}
        />
        {position !== null && (
          <>
            <div
              className="pointer-events-none absolute inset-x-0 border-t border-dashed border-solar/30"
              style={{ top: position + "%" }}
            />
            <span
              className="pointer-events-none absolute size-3 -translate-1/2 rounded-full border-2 border-panel"
              style={{
                background: accent,
                boxShadow: "0 0 0 5px color-mix(in srgb, " + accent + " 18%, transparent)",
                left: offset + "%",
                top: position + "%",
              }}
            />
          </>
        )}
        {hover !== null && (
          <div
            className="pointer-events-none absolute z-10 w-max max-w-full rounded-md border border-line bg-panel px-3 py-2 text-xs text-ink shadow-xl"
            style={{
              left: `clamp(0px, calc(${offset}% - 85px), max(0px, 100% - 180px))`,
              ...(position !== null && position < 45 ? { bottom: "5%" } : { top: "5%" }),
            }}
          >
            {rangeLabel(point, locale)}
            <strong className="mt-1 block font-mono text-sm text-ink">{value(point)}</strong>
            {segment && (
              <p style={{ color: categoryText(segment.key) }} className="wrap-anywhere">
                {segment.name} · {exactPrice(segment.amount, locale)} {unit}
              </p>
            )}
            {mean !== null && (
              <p className="text-ink">
                {t("7-point mean")} · {exactPrice(mean, locale)} {unit}
              </p>
            )}
            {point.covered < point.days && (
              <span className="text-solar">
                {t("{n} days missing", { n: point.days - point.covered })}
              </span>
            )}
          </div>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-full mt-2 h-5 font-mono text-[11px] text-muted"
        >
          {Array.from({ length: Math.min(n, 6) }, (_, i) => {
            const j = Math.round((i * (n - 1)) / Math.max(1, Math.min(n, 6) - 1));
            const b = buckets[j]!;
            const span = Date.parse(buckets.at(-1)!.to) - Date.parse(buckets[0]!.from);
            const label =
              span > 2200 * 86400000 || b.days > 300
                ? b.from.slice(0, 4)
                : span > 125 * 86400000
                  ? new Intl.DateTimeFormat(locale, {
                      month: "short",
                      year: "2-digit",
                      timeZone: "UTC",
                    }).format(new Date(b.from))
                  : dateLabel(b.from, locale, false);
            return (
              <span
                key={j}
                style={{
                  left: x(j, n) / 10 + "%",
                  translate: j === 0 && n > 8 ? "-25%" : j === n - 1 && n > 8 ? "-85%" : "-50%",
                }}
                className={
                  "absolute whitespace-nowrap " +
                  (j === 0 || j === n - 1 ? "" : i === 2 ? "hidden sm:inline" : "hidden md:inline")
                }
              >
                {label}
              </span>
            );
          })}
        </div>
      </div>
      <div className="absolute top-full right-0 mt-8 flex items-center gap-1 font-mono text-[10px] text-muted">
        <span aria-hidden="true" className="text-muted">
          ⠿
        </span>
        {t("{amount} per grid step", { amount: tick.format(g.ceiling / 20) + " " + unit })}
      </div>
    </div>
  );
}

function ReferenceGrid({ count }: { count: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  const bucket = Math.max(width, 1) / count;
  const spacing =
    bucket >= 17 ? bucket / Math.round(bucket / 17) : bucket * Math.round(17 / bucket);
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={{
        backgroundImage:
          "radial-gradient(circle, color-mix(in srgb, var(--color-muted) 36%, transparent) 0.65px, transparent 1.15px)",
        backgroundSize: spacing + "px 5%",
        backgroundPositionX: (bucket - spacing) / 2 + "px",
        backgroundPositionY: "center",
      }}
    />
  );
}

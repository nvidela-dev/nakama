"use client";

import { memo, useMemo, useState, type PointerEvent } from "react";
import { useLocale, useT } from "@/shared/i18n/provider";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { DataPlot } from "@/shared/ui/data-plot";
import { exactPrice, isometricRows, type Bucket, type Composition } from "../history";
import { categoryColor, categoryText } from "./history-colors";
import { chartCeiling, dateLabel, rangeLabel } from "./history-plot";
import { secondary } from "./history-controls";

type Pick = { index: number; key: number | null };
type Props = {
  buckets: Bucket[];
  layers: Composition;
  unit: string;
  selected: number;
  focus: number | null;
  select: (index: number, key?: number | null) => void;
  expanded: boolean;
};

// Orthographic projection. Both horizontal axes recede at fixed angles. Only the
// vertical axis encodes money, with one common scale across pages and categories.
const project = (time: number, depth: number, height = 0) => [
  214 + 720 * time - 154 * depth,
  246 + 112 * time + 128 * depth - 212 * height,
];
const point = (time: number, depth: number, height = 0) => project(time, depth, height).join(",");
const face = (...corners: string[]) => "M" + corners.join("L") + "Z";
const windowSize = 31,
  rowCount = 8;
const Walls = memo(function Walls({ ceiling, unit }: { ceiling: number; unit: string }) {
  const locale = useLocale();
  const ticks = new Intl.NumberFormat(locale === "es" ? "es-UY" : "en-US", {
    notation: "compact",
    maximumSignificantDigits: 4,
  });
  // The floor deliberately has no reference dots. Both walls share the same five subdivisions.
  let dots = "";
  for (const side of [0, 1])
    for (let i = 1; i < (side ? 43 : 11); i++)
      for (let j = 1; j < 20; j++) {
        dots += "M" + point(side ? i / 43 : 0, side ? 0 : i / 11, j / 20) + "h.01";
      }
  return (
    <g pointerEvents="none">
      <path
        d={face(point(0, 0), point(1, 0), point(1, 0, 1), point(0, 0, 1))}
        fill="var(--color-bg)"
      />
      <path
        d={face(point(0, 0), point(0, 1), point(0, 1, 1), point(0, 0, 1))}
        fill="var(--theme-surface)"
      />
      <path
        d={face(point(0, 0), point(0, 1), point(1, 1), point(1, 0))}
        fill="var(--theme-surface)"
        stroke="var(--theme-border)"
      />
      <path
        d={dots}
        stroke="var(--color-muted)"
        strokeOpacity=".33"
        strokeWidth="1.85"
        strokeLinecap="round"
      />
      {[0, 0.25, 0.5, 0.75, 1].map((h) => (
        <g key={h}>
          <path
            d={"M" + point(0, 1, h) + "L" + point(0, 0, h) + "L" + point(1, 0, h)}
            fill="none"
            stroke="var(--theme-border)"
            strokeOpacity=".49"
          />
          <text
            x={50}
            y={project(0, 1, h)[1]! + 5}
            textAnchor="end"
            fill="var(--color-muted)"
            fontSize={13}
          >
            {ticks.format(ceiling * h)}
          </text>
          <text x={948} y={project(1, 0, h)[1]! + 5} fill="var(--color-muted)" fontSize={13}>
            {ticks.format(ceiling * h)}
          </text>
        </g>
      ))}
      <text x={50} y={144} textAnchor="end" fill="var(--color-muted)" fontSize={13}>
        {unit}
      </text>
      <text x={948} y={128} fill="var(--color-muted)" fontSize={13}>
        {unit}
      </text>
    </g>
  );
});

function Column({
  i,
  z,
  n,
  rows,
  ratio,
  color,
  active,
  dim,
  missing,
  partial,
}: {
  i: number;
  z: number;
  n: number;
  rows: number;
  ratio: number;
  color: string;
  active: boolean;
  dim: boolean;
  missing: boolean;
  partial: boolean;
}) {
  const x = (i + 0.5) / n,
    d = (z + 0.5) / rows,
    dx = Math.min(0.37 / n, 0.044),
    dz = Math.min(0.36 / rows, 0.13);
  const back = point(x - dx, d - dz, ratio),
    left = point(x - dx, d + dz, ratio),
    right = point(x + dx, d - dz, ratio);
  const front = point(x + dx, d + dz, ratio),
    foot = point(x + dx, d + dz);
  const top = face(back, right, front, left);
  const near = face(left, front, foot, point(x - dx, d + dz));
  const side = face(front, right, point(x + dx, d - dz), foot);
  return (
    <>
      <path
        d={face(
          point(i / n, z / rows),
          point((i + 1) / n, z / rows),
          point((i + 1) / n, (z + 1) / rows),
          point(i / n, (z + 1) / rows),
        )}
        fill={active ? color : missing ? "var(--color-muted)" : "var(--color-panel)"}
        fillOpacity={active ? 0.48 : missing ? 0.6 : 0.4}
        stroke={partial ? "var(--color-solar)" : "var(--color-line)"}
        strokeWidth=".7"
      />
      <g
        opacity={dim ? 0.19 : 1}
        fill={color}
        stroke={color}
        strokeWidth=".9"
        strokeLinejoin="round"
      >
        {ratio > 0 && (
          <>
            <path
              data-face="front"
              d={near}
              fillOpacity={active ? 0.65 : 0.46}
              strokeOpacity=".81"
            />
            <path data-face="side" d={side} fillOpacity={active ? 0.4 : 0.21} strokeOpacity=".65" />
          </>
        )}
        <path
          data-face="top"
          d={top}
          fillOpacity={ratio > 0 ? 0.68 : 0.04}
          strokeOpacity={ratio > 0 ? 0.95 : 0.12}
        />
        {ratio > 0 && (
          <path
            pointerEvents="none"
            d={top}
            fill="var(--color-dark)"
            fillOpacity=".10"
            stroke="var(--color-dark)"
            strokeOpacity=".38"
          />
        )}
        {active && (
          <path
            pointerEvents="none"
            d={near + side + top}
            fill="none"
            stroke="var(--color-ink)"
            strokeWidth="1.4"
          />
        )}
      </g>
    </>
  );
}

export function IsometricPlot({ buckets, layers, unit, selected, focus, select, expanded }: Props) {
  const locale = useLocale(),
    t = useT();
  const [hover, setHover] = useState<Pick | null>(null);
  const end =
    buckets.length - Math.floor((buckets.length - 1 - selected) / windowSize) * windowSize;
  const first = Math.max(0, end - windowSize);
  const visible = buckets.slice(first, end);
  const all = useMemo(() => isometricRows(layers), [layers]);
  const row = Math.max(
    0,
    all.findIndex((c) => c.key === focus),
  );
  const begin = Math.floor(row / rowCount) * rowCount;
  const categories = all.slice(begin, begin + rowCount);
  // Paint from the back so the nearest translucent face overlays the farther rows.
  const backToFront = categories.slice().reverse();
  const high = useMemo(
    () =>
      layers.columns.reduce(
        (max, col) => col.reduce((v, c) => Math.max(v, Number(c.amount) / 1e6), max),
        0,
      ),
    [layers],
  );
  const ceiling = chartCeiling(high);
  const pick =
    hover && hover.index >= first && hover.index < first + visible.length
      ? hover
      : { index: selected, key: focus };
  const bucket = buckets[pick.index]!;
  const part = layers.columns[pick.index]?.find((c) => c.key === pick.key);
  const category = part ?? all.find((c) => c.key === pick.key);
  const n = visible.length;
  const tick = new Intl.NumberFormat(locale === "es" ? "es-UY" : "en-US", {
    notation: "compact",
    maximumSignificantDigits: 4,
  });
  function hit(e: PointerEvent) {
    const cell = (e.target as Element).closest("[data-time]");
    if (!cell) return null;
    return {
      index: Number(cell.getAttribute("data-time")),
      key: cell.hasAttribute("data-category") ? Number(cell.getAttribute("data-category")) : null,
    };
  }
  const label =
    rangeLabel(bucket, locale) +
    " · " +
    (bucket.value === null
      ? t("No data")
      : (category
          ? category.name + " · " + exactPrice(part?.amount ?? 0n, locale) + " " + unit + " · "
          : "") +
        t("Total") +
        " " +
        exactPrice(bucket.sum, locale) +
        " " +
        unit);
  return (
    <div className="mt-3 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>{rangeLabel({ from: visible[0]!.from, to: visible.at(-1)!.to }, locale)}</span>
        {buckets.length > windowSize && (
          <div className="flex gap-1">
            <Button
              aria-label={t("Earlier periods")}
              className={secondary}
              disabled={!first}
              onClick={() => select(first - 1, focus)}
            >
              <Icon name="chevronLeft" />
            </Button>
            <Button
              aria-label={t("Later periods")}
              className={secondary}
              disabled={first + n >= buckets.length}
              onClick={() => select(first + n, focus)}
            >
              <Icon name="chevronRight" />
            </Button>
          </div>
        )}
        <span>
          {t("{amount} per grid step", { amount: tick.format(ceiling / 20) + " " + unit })}
        </span>
      </div>
      <div className="overflow-x-auto">
        <div
          role="slider"
          aria-label={t("Spending chart")}
          aria-valuemin={1}
          aria-valuemax={buckets.length}
          aria-valuenow={selected + 1}
          aria-valuetext={label}
          tabIndex={0}
          className="cursor-crosshair select-none focus-visible:outline-2 focus-visible:outline-lime"
          style={{ minWidth: 610, outlineOffset: -2 }}
          onKeyDown={(e) => {
            const horizontal = {
              ArrowLeft: -1,
              ArrowRight: 1,
              PageUp: windowSize,
              PageDown: -windowSize,
              Home: -buckets.length,
              End: buckets.length,
            }[e.key];
            if (horizontal === undefined && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
            e.preventDefault();
            setHover(null);
            if (horizontal !== undefined)
              select(Math.max(0, Math.min(buckets.length - 1, selected + horizontal)), focus);
            else
              select(
                selected,
                all[
                  focus === null
                    ? 0
                    : Math.max(0, Math.min(all.length - 1, row + (e.key === "ArrowUp" ? 1 : -1)))
                ]?.key ?? null,
              );
          }}
          onPointerMove={(e) => {
            if (e.pointerType !== "touch") setHover(hit(e));
          }}
          onPointerLeave={() => setHover(null)}
          onPointerUp={(e) => {
            const mark = hit(e);
            if (mark) {
              setHover(null);
              select(mark.index, mark.key);
            }
          }}
        >
          <DataPlot
            viewBox="0 0 1000 535"
            className="block w-full"
            style={{ maxHeight: expanded ? "max(380px,calc(100dvh - 500px))" : 560 }}
          >
            <Walls ceiling={ceiling} unit={unit} />
            {visible.map((b, i) => (
              <g key={b.from} data-time={i + first}>
                <path
                  d={face(
                    point(i / n, 0),
                    point((i + 1) / n, 0),
                    point((i + 1) / n, 1),
                    point(i / n, 1),
                  )}
                  fill={
                    pick.index === first + i
                      ? "var(--color-line)"
                      : b.covered
                        ? "var(--theme-surface)"
                        : "var(--color-muted)"
                  }
                  stroke="var(--color-line)"
                />
                <path
                  d={"M" + point(i / n, 1) + "L" + point((i + 1) / n, 1)}
                  stroke={
                    b.covered < b.days
                      ? "var(--color-solar)"
                      : pick.index === first + i
                        ? "var(--color-ink)"
                        : "var(--theme-border)"
                  }
                  strokeWidth="3"
                />
                {(i === n - 1 || (i % Math.ceil(n / 7) === 0 && i < n - Math.ceil(n / 10))) && (
                  <text
                    x={project((i + 0.5) / n, 1)[0]}
                    y={project((i + 0.5) / n, 1)[1]! + 25}
                    textAnchor="middle"
                    fontSize="14"
                    fill="var(--color-muted)"
                  >
                    {b.days > 270 ? b.from.slice(0, 4) : dateLabel(b.from, locale, false)}
                  </text>
                )}
              </g>
            ))}
            {backToFront.map((c, z) =>
              visible.map((b, i) => {
                const index = i + first;
                const block = layers.columns[index]!.find((r) => r.key === c.key);
                const active = index === pick.index && (!category || category.key === c.key);
                return (
                  <g key={index + "-" + c.key} data-time={index} data-category={c.key}>
                    <Column
                      i={i}
                      z={z}
                      n={n}
                      rows={categories.length}
                      ratio={Number(block?.amount ?? 0n) / 1e6 / ceiling}
                      color={categoryColor(c.key)}
                      active={active}
                      dim={!!category && category.key !== c.key}
                      missing={!b.covered}
                      partial={!!b.covered && b.covered < b.days}
                    />
                  </g>
                );
              }),
            )}
          </DataPlot>
        </div>
      </div>
      <div
        aria-live="polite"
        className="text-xs font-mono wrap-anywhere"
        style={{ color: category ? categoryText(category.key) : "var(--color-ink)" }}
      >
        {label}
      </div>
      <div
        className="mt-2 flex flex-wrap items-center gap-1"
        role="group"
        aria-label={t("Categories from front to back")}
      >
        <span className="text-[11px] text-muted">{t("Front → back")}</span>
        {all.length > rowCount && (
          <Button
            className={secondary}
            disabled={!begin}
            aria-label={t("Previous categories")}
            onClick={() => select(selected, all[begin - rowCount]!.key)}
          >
            <Icon name="chevronLeft" />
          </Button>
        )}
        {categories.map((c) => (
          <Button
            key={c.key}
            variant="ghost"
            aria-pressed={focus === c.key}
            title={
              t("Average per active period") + " · " + exactPrice(c.average, locale) + " " + unit
            }
            className={secondary + " max-w-full aria-pressed:border-solar!"}
            onClick={() => select(selected, focus === c.key ? null : c.key)}
          >
            <span className="size-2 rounded-xs" style={{ background: categoryColor(c.key) }} />
            <span className="truncate">{c.name}</span>
          </Button>
        ))}
        {all.length > rowCount && (
          <Button
            className={secondary}
            disabled={begin + rowCount >= all.length}
            aria-label={t("Next categories")}
            onClick={() => select(selected, all[begin + rowCount]!.key)}
          >
            <Icon name="chevronRight" />
          </Button>
        )}
      </div>
    </div>
  );
}

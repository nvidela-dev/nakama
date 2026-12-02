"use client";

import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/controls";
import { DataPlot } from "@/shared/ui/data-plot";
import { useState, type ReactNode } from "react";
import type { JobHeuristicsTechnology, JobHeuristicsWeek } from "../heuristics-model";

const copy = {
  en: {
    week: "Week of",
    jobs: "Unique jobs found",
    range: "Observed in selected weeks",
    match: "Average skill match",
    matchNote: "Historical jobs scored against your current profile. Unscored jobs are excluded.",
    scored: "scored",
    roles: "Role mix",
    frontend: "Frontend",
    backend: "Backend",
    fullstack: "Full-stack",
    other: "Other / unknown",
    technologies: "Technologies mentioned",
    technologiesNote:
      "Each technology counts once per job. Shares use only jobs with usable technology evidence.",
    usable: "with usable technology evidence",
    language: "Languages only",
    choose: "Choose technology series",
    none: "No technology mentions in this range.",
    noneSelected: "Select one or more technologies to chart.",
    details: "View chart data as a table",
    coverage: "Scan coverage",
    complete: "Complete",
    partial: "Partial",
    unavailable: "Unavailable",
    unknown: "Unknown",
    valueUnavailable: "No value",
    noWeeks: "No weeks in the selected range.",
    noJobs: "No jobs were found in these weeks.",
  },
  es: {
    week: "Semana del",
    jobs: "Ofertas únicas encontradas",
    range: "Observadas en las semanas seleccionadas",
    match: "Coincidencia promedio de habilidades",
    matchNote:
      "Las ofertas históricas se comparan con tu perfil actual. Se excluyen las ofertas sin puntuación.",
    scored: "con puntuación",
    roles: "Tipos de roles",
    frontend: "Frontend",
    backend: "Backend",
    fullstack: "Full-stack",
    other: "Otro / desconocido",
    technologies: "Tecnologías mencionadas",
    technologiesNote:
      "Cada tecnología cuenta una vez por oferta. Los porcentajes solo incluyen ofertas con evidencia de tecnologías.",
    usable: "con evidencia de tecnologías",
    language: "Solo lenguajes",
    choose: "Elegir series de tecnologías",
    none: "No hay menciones de tecnologías en este período.",
    noneSelected: "Elegí una o más tecnologías para graficar.",
    details: "Ver los datos en una tabla",
    coverage: "Cobertura de búsqueda",
    complete: "Completa",
    partial: "Parcial",
    unavailable: "No disponible",
    unknown: "Desconocida",
    valueUnavailable: "Sin valor",
    noWeeks: "No hay semanas en el período seleccionado.",
    noJobs: "No se encontraron ofertas en estas semanas.",
  },
} as const;

const roles = ["frontend", "backend", "fullstack", "other"] as const;
const roleColors = {
  frontend: "#0d9488",
  backend: "#2563eb",
  fullstack: "#9333ea",
  other: "#71717a",
};
const techColors = ["#0d9488", "#2563eb", "#9333ea", "#ca8a04", "#dc2626", "#0284c7"];
const techDashes = ["", "6 3", "2 3", "8 3 2 3", "1 2", "5 2 1 2"];
type Point = {
  label: string;
  detail: string;
  marks?: { value: number; color: string }[];
  missing?: boolean;
  partial?: boolean;
};
type Line = { values: (number | null)[]; color: string; dash?: string };

function formatters(locale: string) {
  const short = new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const long = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  return {
    short: (week: string) => short.format(new Date(week + "T00:00:00Z")),
    long: (week: string) => long.format(new Date(week + "T00:00:00Z")),
    number: (value: number) => number.format(value),
    percent: (value: number) => percent.format(value / 100),
  };
}

function lineSegments(values: (number | null)[], max: number) {
  const segments: string[][] = [];
  let segment: string[] = [];
  values.forEach((value, index) => {
    if (value === null) {
      if (segment.length) segments.push(segment);
      segment = [];
      return;
    }
    segment.push([index * 100 + 50, 100 - (value / max) * 100].join(","));
  });
  if (segment.length) segments.push(segment);
  return segments;
}

function Chart({
  title,
  description,
  points,
  max,
  maxLabel,
  lines,
  children,
}: {
  title: string;
  description?: string;
  points: Point[];
  max: number;
  maxLabel: string;
  lines?: Line[];
  children?: ReactNode;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const current = points[focus ?? hover ?? -1];
  return (
    <section className="min-w-0 rounded-xl border border-line bg-panel p-3 sm:p-4">
      <header className="mb-3 space-y-1">
        <h2 className="text-sm font-semibold">{title}</h2>
        {description ? <p className="text-xs text-muted">{description}</p> : null}
      </header>
      {children}
      <div className="flex min-w-0 gap-2">
        <div
          aria-hidden="true"
          className="flex h-32 shrink-0 flex-col justify-between py-px text-right text-xs tabular-nums text-muted"
        >
          <span>{maxLabel}</span>
          <span>0</span>
        </div>
        <div className="min-w-0 flex-1 overflow-x-auto pb-1">
          <div className="relative" style={{ minWidth: Math.max(points.length * 42, 150) }}>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-32 border-y border-line"
            >
              <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-line" />
              {lines ? (
                <DataPlot
                  className="absolute inset-0 h-full w-full overflow-visible"
                  viewBox={"0 0 " + points.length * 100 + " 100"}
                  preserveAspectRatio="none"
                >
                  {lines.map((line, index) =>
                    lineSegments(line.values, max).map((segment, count) => (
                      <polyline
                        key={index + "-" + count}
                        points={segment.join(" ")}
                        fill="none"
                        stroke={line.color}
                        strokeDasharray={line.dash}
                        strokeWidth="2"
                        vectorEffect="non-scaling-stroke"
                      />
                    )),
                  )}
                </DataPlot>
              ) : null}
            </div>
            <div
              className="grid"
              style={{ gridTemplateColumns: "repeat(" + points.length + ", minmax(0, 1fr))" }}
            >
              {points.map((point, index) => (
                <div key={index} className="min-w-0 text-center">
                  <div
                    role="img"
                    tabIndex={0}
                    aria-label={point.detail}
                    title={point.detail}
                    onPointerEnter={() => setHover(index)}
                    onPointerLeave={() => setHover(null)}
                    onFocus={() => setFocus(index)}
                    onBlur={() => setFocus(null)}
                    className="relative flex h-32 flex-col-reverse items-center justify-start rounded-sm hover:bg-ink/5 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current"
                  >
                    {lines
                      ? lines.map((line, i) => {
                          const value = line.values[index];
                          return value == null ? null : (
                            <span
                              key={i}
                              aria-hidden="true"
                              className="absolute left-1/2 h-2 w-2 -translate-x-1/2 translate-y-1/2 rounded-full border border-panel"
                              style={{
                                bottom: (value / max) * 100 + "%",
                                backgroundColor: line.color,
                              }}
                            />
                          );
                        })
                      : point.marks?.map((mark, i) => (
                          <span
                            key={i}
                            aria-hidden="true"
                            className="block w-1/2 max-w-10"
                            style={{
                              height: (mark.value / max) * 100 + "%",
                              backgroundColor: mark.color,
                            }}
                          />
                        ))}
                    {point.missing ? (
                      <span aria-hidden="true" className="mb-1 text-xs text-muted">
                        ·
                      </span>
                    ) : null}
                  </div>
                  <span
                    aria-hidden="true"
                    className="mt-1 block whitespace-nowrap text-[10px] tabular-nums text-muted"
                  >
                    {point.partial ? "*" : ""}
                    {point.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <p aria-hidden="true" className="mt-2 min-h-8 text-xs text-muted">
        {current?.detail ?? ""}
      </p>
    </section>
  );
}

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
      {items.map(({ label, color }) => (
        <li key={label} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-sm"
            style={{ backgroundColor: color }}
          />
          {label}
        </li>
      ))}
    </ul>
  );
}

export function JobHeuristicsCharts({
  weeks,
  technologies,
  locale = "en",
}: {
  weeks: JobHeuristicsWeek[];
  technologies: JobHeuristicsTechnology[];
  locale?: string;
}) {
  const t = locale.startsWith("es") ? copy.es : copy.en;
  const fmt = formatters(locale);
  const [languagesOnly, setLanguagesOnly] = useState(false);
  const [selection, setSelection] = useState<string[] | null>(null);
  if (!weeks.length)
    return <p className="rounded-lg border border-line p-4 text-sm text-muted">{t.noWeeks}</p>;
  const observed = weeks.reduce((sum, week) => sum + (week.total ?? 0), 0);
  const maxJobs = Math.max(1, ...weeks.map((week) => week.total ?? 0));
  const weekPoint = (week: JobHeuristicsWeek) => ({
    label: fmt.short(week.week),
    detail: t.week + " " + fmt.long(week.week),
    partial: week.coverage === "partial",
  });
  const coverage = (week: JobHeuristicsWeek) => t[week.coverage ?? "unknown"];
  const display = (value: number | null) =>
    value === null ? t.valueUnavailable : fmt.number(value);
  const match = (week: JobHeuristicsWeek) =>
    week.matched === null ? t.valueUnavailable : fmt.percent(week.matched);
  const techCount = (week: JobHeuristicsWeek, id: string) =>
    week.techUsable > 0 ? (week.technology[id] ?? 0) : null;
  const techDetail = (week: JobHeuristicsWeek, id: string) => {
    const count = techCount(week, id);
    return count === null
      ? t.valueUnavailable
      : fmt.number(count) +
          " / " +
          fmt.number(week.techUsable) +
          " (" +
          fmt.percent((count / week.techUsable) * 100) +
          ")";
  };
  const eligible = technologies
    .filter(
      (tech) =>
        !languagesOnly || ["language", "languages", "programming_language"].includes(tech.category),
    )
    .map((tech) => ({
      ...tech,
      count: weeks.reduce((sum, week) => sum + (week.technology[tech.id] ?? 0), 0),
    }))
    .filter((tech) => tech.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, locale));
  const selectedIds = selection ?? eligible.slice(0, 4).map(({ id }) => id);
  const selected = selectedIds.flatMap((id) => eligible.find((tech) => tech.id === id) ?? []);
  const maxTech = Math.max(
    1,
    ...selected.flatMap(({ id }) => weeks.map((week) => techCount(week, id) ?? 0)),
  );
  function toggle(id: string) {
    setSelection(
      selectedIds.includes(id) ? selectedIds.filter((value) => value !== id) : [...selectedIds, id],
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid min-w-0 gap-3 xl:grid-cols-2">
        <Chart
          title={t.jobs}
          description={t.range + ": " + fmt.number(observed) + " · * " + t.partial.toLowerCase()}
          max={maxJobs}
          maxLabel={fmt.number(maxJobs)}
          points={weeks.map((week) => ({
            ...weekPoint(week),
            detail:
              weekPoint(week).detail +
              " · " +
              t.jobs +
              ": " +
              display(week.total) +
              " · " +
              t.coverage +
              ": " +
              coverage(week),
            marks: week.total === null ? [] : [{ value: week.total, color: roleColors.frontend }],
            missing: week.total === null,
          }))}
        />
        <Chart
          title={t.roles}
          max={maxJobs}
          maxLabel={fmt.number(maxJobs)}
          points={weeks.map((week) => ({
            ...weekPoint(week),
            detail:
              weekPoint(week).detail +
              " · " +
              (week.total === null
                ? t.valueUnavailable
                : roles.map((role) => t[role] + ": " + fmt.number(week.roles[role])).join(", ")),
            marks:
              week.total === null
                ? []
                : roles.map((role) => ({
                    value: week.roles[role],
                    color: roleColors[role],
                  })),
            missing: week.total === null,
          }))}
        >
          <Legend items={roles.map((role) => ({ label: t[role], color: roleColors[role] }))} />
        </Chart>
        <Chart
          title={t.match}
          description={t.matchNote}
          max={100}
          maxLabel={fmt.percent(100)}
          lines={[{ color: roleColors.backend, values: weeks.map((week) => week.matched) }]}
          points={weeks.map((week) => ({
            ...weekPoint(week),
            detail:
              weekPoint(week).detail +
              " · " +
              match(week) +
              " · " +
              fmt.number(week.scored) +
              " / " +
              display(week.total) +
              " " +
              t.scored,
            missing: week.matched === null,
          }))}
        />
        <Chart
          title={t.technologies}
          description={t.technologiesNote}
          max={maxTech}
          maxLabel={fmt.number(maxTech)}
          lines={selected.map(({ id }, index) => ({
            color: techColors[index % techColors.length] ?? "#0d9488",
            dash: techDashes[index % techDashes.length] ?? "",
            values: weeks.map((week) => techCount(week, id)),
          }))}
          points={weeks.map((week) => ({
            ...weekPoint(week),
            detail:
              weekPoint(week).detail +
              " · " +
              fmt.number(week.techUsable) +
              " " +
              t.usable +
              (selected.length
                ? " · " +
                  selected.map(({ label, id }) => label + ": " + techDetail(week, id)).join(", ")
                : ""),
            missing: week.techUsable === 0,
          }))}
        >
          <label className="mb-2 flex items-center gap-2 text-xs">
            <Input
              type="checkbox"
              checked={languagesOnly}
              onChange={(event) => {
                setLanguagesOnly(event.currentTarget.checked);
                setSelection(null);
              }}
            />
            {t.language}
          </label>
          <details className="mb-2 text-xs">
            <summary className="cursor-pointer rounded-sm">{t.choose}</summary>
            <ul className="mt-2 flex max-h-28 flex-wrap gap-1 overflow-auto p-1">
              {eligible.map(({ id, label }) => (
                <li key={id}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="small"
                    aria-pressed={selectedIds.includes(id)}
                    onClick={() => toggle(id)}
                    className="rounded-md border border-line px-2 py-1 aria-pressed:border-current aria-pressed:font-semibold"
                  >
                    {label}
                  </Button>
                </li>
              ))}
            </ul>
          </details>
          {selected.length ? (
            <Legend
              items={selected.map(({ label }, index) => ({
                label,
                color: techColors[index % techColors.length] ?? "#0d9488",
              }))}
            />
          ) : (
            <p className="mb-2 text-xs text-muted">{eligible.length ? t.noneSelected : t.none}</p>
          )}
        </Chart>
      </div>
      {observed === 0 && weeks.every((week) => week.total !== null) ? (
        <p className="text-sm text-muted">{t.noJobs}</p>
      ) : null}
      <details className="rounded-xl border border-line bg-panel p-3 sm:p-4">
        <summary className="cursor-pointer rounded-sm text-sm font-medium">{t.details}</summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <caption className="sr-only">{t.details}</caption>
            <thead>
              <tr className="border-b border-line align-bottom">
                {[
                  t.week,
                  t.jobs,
                  t.coverage,
                  ...roles.map((role) => t[role]),
                  t.match,
                  t.scored,
                  t.usable,
                  ...selected.map(({ label }) => label),
                ].map((label, i) => (
                  <th key={i} scope="col" className="min-w-20 px-2 py-2 font-semibold">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((week) => (
                <tr key={week.week} className="border-b border-line">
                  <th scope="row" className="whitespace-nowrap px-2 py-2 font-medium">
                    {fmt.long(week.week)}
                  </th>
                  {[
                    display(week.total),
                    coverage(week),
                    ...roles.map((role) =>
                      week.total === null ? t.valueUnavailable : display(week.roles[role]),
                    ),
                    match(week),
                    fmt.number(week.scored) + " / " + display(week.total),
                    fmt.number(week.techUsable),
                    ...selected.map(({ id }) => techDetail(week, id)),
                  ].map((value, i) => (
                    <td key={i} className="px-2 py-2">
                      {value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

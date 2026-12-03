"use client";

import { Button, IconButton } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { Icon } from "@/shared/ui/icon";
import { JobHeuristicsActions } from "./job-heuristics-actions";
import { Input } from "@/shared/ui/controls";
import { DataPlot } from "@/shared/ui/data-plot";
import { useId, useState, type ReactNode } from "react";
import type { JobHeuristicsTechnology, JobHeuristicsDay } from "../heuristics-model";

const copy = {
  en: {
    day: "Date",
    jobs: "Jobs seen",
    fresh: "New jobs",
    repeats: "Previously seen",
    range: "New jobs in selected days",
    sightingsNote:
      "New uses the first documented date, including imports. Previously seen counts distinct logged repeats, including rechecks.",
    match: "Average skill match",
    matchNote: "Historical jobs scored against your current profile. Unscored jobs are excluded.",
    scored: "scored",
    roles: "Role mix",
    frontend: "Frontend",
    backend: "Backend",
    fullstack: "Full-stack",
    other: "Other / unknown",
    technologies: "Share of jobs mentioning each technology",
    technologiesNote:
      "Share of all new jobs that day. Jobs without usable technology evidence stay in the denominator; days with no usable evidence have no value.",
    usable: "with usable technology evidence",
    language: "Languages only",
    choose: "Choose technology series",
    none: "No technology mentions in this range.",
    noneSelected: "Select one or more technologies to chart.",
    details: "View chart data as a table",
    filterLabel: "Date filters",
    close: "Close",
    coverage: "Scan coverage",
    complete: "Complete",
    partial: "Partial",
    unavailable: "Unavailable",
    unknown: "Unknown",
    valueUnavailable: "No value",
    noDays: "No days in the selected range.",
    noPlot: "No data to plot on these dates.",
    skipped:
      "Days without data for a chart are omitted. Dates are shown in order, not spaced by elapsed time.",
    noJobs: "No jobs were found on these dates.",
  },
  es: {
    day: "Fecha",
    jobs: "Ofertas vistas",
    fresh: "Ofertas nuevas",
    repeats: "Vistas anteriormente",
    range: "Ofertas nuevas en las días seleccionados",
    sightingsNote:
      "Para las nuevas se usa la primera fecha documentada, incluidas las importaciones. Cada oferta repetida se cuenta una vez, incluidas las verificaciones.",
    match: "Coincidencia promedio de habilidades",
    matchNote:
      "Las ofertas históricas se comparan con tu perfil actual. Se excluyen las ofertas sin puntuación.",
    scored: "con puntuación",
    roles: "Tipos de roles",
    frontend: "Frontend",
    backend: "Backend",
    fullstack: "Full-stack",
    other: "Otro / desconocido",
    technologies: "Porcentaje de ofertas que mencionan cada tecnología",
    technologiesNote:
      "Porcentaje sobre todas las ofertas nuevas del día, incluidas las que no tienen evidencia de tecnologías. Los días sin evidencia no tienen valor.",
    usable: "con evidencia de tecnologías",
    language: "Solo lenguajes",
    choose: "Elegir series de tecnologías",
    none: "No hay menciones de tecnologías en este período.",
    noneSelected: "Elegí una o más tecnologías para graficar.",
    details: "Ver los datos en una tabla",
    filterLabel: "Filtros de fecha",
    close: "Cerrar",
    coverage: "Cobertura de búsqueda",
    complete: "Completa",
    partial: "Parcial",
    unavailable: "No disponible",
    unknown: "Desconocida",
    valueUnavailable: "Sin valor",
    noDays: "No hay días en el período seleccionado.",
    noPlot: "No hay datos para graficar en estas fechas.",
    skipped:
      "Cada gráfico omite los días sin datos. Las fechas se muestran en orden, sin representar el tiempo transcurrido.",
    noJobs: "No se encontraron ofertas en estas fechas.",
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
const shortDesktopNote = "lg:[@media(min-height:740px)_and_(max-height:820px)]:sr-only";
type Point = {
  label: string;
  detail: string;
  marks?: { value: number; color: string }[];
  partial?: boolean;
};
type Series = { values: (number | null)[]; color: string; dash?: string };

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
    short: (day: string) => short.format(new Date(day + "T00:00:00Z")),
    long: (day: string) => long.format(new Date(day + "T00:00:00Z")),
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
  ticks,
  series,
  emptyLabel,
  titleHint,
  children,
}: {
  title: string;
  description?: string;
  points: Point[];
  max: number;
  ticks: string[];
  series?: Series[];
  emptyLabel: string;
  titleHint?: string;
  children?: ReactNode;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const current = points[focus ?? hover ?? -1];
  const tickEvery = Math.max(1, Math.ceil(Math.min(points.length, 42) / 5));
  return (
    <section className="flex min-h-52 min-w-0 flex-col rounded-xl border border-line bg-panel p-3 lg:[@media(min-height:740px)]:min-h-0">
      <header className="mb-2 space-y-0.5" title={titleHint ?? description}>
        <h2 className="text-sm font-semibold">{title}</h2>
        {description ? (
          <p className={"text-xs text-muted " + shortDesktopNote}>{description}</p>
        ) : null}
      </header>
      {children}
      {points.length ? (
        <div className="flex min-h-16 min-w-0 flex-1 gap-2">
          <div
            aria-hidden="true"
            className="mb-5 flex shrink-0 flex-col justify-between py-px text-right text-xs tabular-nums text-muted"
          >
            {ticks.map((tick) => (
              <span key={tick}>{tick}</span>
            ))}
          </div>
          <div className="min-w-0 flex-1 overflow-x-auto">
            <div
              className="relative h-full"
              style={{ minWidth: Math.max(points.length * 11, 150) }}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 bottom-5 border-y border-line"
              >
                {ticks.slice(1, -1).map((tick, index) => (
                  <span
                    key={tick}
                    className="absolute inset-x-0 border-t border-dashed border-line"
                    style={{ top: (100 * (index + 1)) / (ticks.length - 1) + "%" }}
                  />
                ))}
                {series ? (
                  <DataPlot
                    className="absolute inset-0 h-full w-full overflow-visible"
                    viewBox={"0 0 " + points.length * 100 + " 100"}
                    preserveAspectRatio="none"
                  >
                    {series.map((line, index) =>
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
                className="grid h-full"
                style={{ gridTemplateColumns: "repeat(" + points.length + ", minmax(0, 1fr))" }}
              >
                {points.map((point, index) => (
                  <div key={index} className="flex h-full min-w-0 flex-col text-center">
                    <div
                      role="img"
                      tabIndex={0}
                      aria-label={point.detail}
                      title={point.detail}
                      onPointerEnter={() => setHover(index)}
                      onPointerLeave={() => setHover(null)}
                      onFocus={() => setFocus(index)}
                      onBlur={() => setFocus(null)}
                      className="relative flex min-h-0 flex-1 flex-col-reverse items-center justify-start rounded-sm hover:bg-ink/5 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current"
                    >
                      {series
                        ? series.map((line, i) => {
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
                              className="block w-1/2 max-w-10 shrink-0"
                              style={{
                                height: (mark.value / max) * 100 + "%",
                                backgroundColor: mark.color,
                              }}
                            />
                          ))}
                    </div>
                    <span
                      aria-hidden="true"
                      className="block h-5 shrink-0 whitespace-nowrap pt-0.5 text-[13px] tabular-nums text-muted"
                    >
                      {index % tickEvery === 0 ||
                      (index === points.length - 1 &&
                        index % tickEvery >= Math.min(3, tickEvery - 1))
                        ? (point.partial ? "*" : "") + point.label
                        : ""}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <p className="grid min-h-16 flex-1 place-items-center text-center text-xs text-muted">
          {emptyLabel}
        </p>
      )}
      <p aria-hidden="true" className="mt-1.5 h-8 shrink-0 overflow-y-auto text-xs text-muted">
        {current?.detail ?? ""}
      </p>
    </section>
  );
}

function countTicks(max: number, format: (value: number) => string) {
  const rough = Math.max(1, max / 4);
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const normalized = [1, 2, 2.5, 5, 10].find((value) => value * magnitude >= rough) ?? 10;
  const step = Math.ceil(normalized * magnitude);
  const slots = Math.max(2, Math.ceil(max / step));
  const ceiling = slots * step;
  return {
    max: ceiling,
    ticks: Array.from({ length: slots + 1 }, (_, i) => format(ceiling - i * step)),
  };
}

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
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
  days,
  technologies,
  locale = "en",
  views,
  dateFilters,
  filtersActive = false,
  summary,
}: {
  days: JobHeuristicsDay[];
  technologies: JobHeuristicsTechnology[];
  locale?: string;
  views?: ReactNode;
  dateFilters?: ReactNode;
  filtersActive?: boolean;
  summary?: ReactNode;
}) {
  const t = locale.startsWith("es") ? copy.es : copy.en;
  const fmt = formatters(locale);
  const [languagesOnly, setLanguagesOnly] = useState(false);
  const [selection, setSelection] = useState<string[] | null>(null);
  const [dataOpen, setDataOpen] = useState(false);
  const modalId = useId();
  if (!days.length)
    return <p className="rounded-lg border border-line p-4 text-sm text-muted">{t.noDays}</p>;
  const observed = days.reduce((sum, day) => sum + (day.total ?? 0), 0);
  // A zero with a recorded sighting or confirmed coverage is not a missing day.
  const sightingsDays = days.filter(
    (day) =>
      (day.total ?? 0) > 0 ||
      day.duplicateSightings !== null ||
      (day.total === 0 && day.coverage === "complete"),
  );
  const roleDays = sightingsDays.filter((day) => day.total !== null);
  const matchDays = days.filter((day) => day.matched !== null);
  const jobsAxis = countTicks(Math.max(1, ...days.map((day) => day.total ?? 0)), fmt.number);
  const repeatColor = "#64748b";
  const sightingsAxis = countTicks(
    Math.max(1, ...days.map((day) => (day.total ?? 0) + (day.duplicateSightings ?? 0))),
    fmt.number,
  );
  const percentTicks = [100, 75, 50, 25, 0].map(fmt.percent);
  const dayPoint = (day: JobHeuristicsDay) => ({
    label: fmt.short(day.date),
    detail: t.day + ": " + fmt.long(day.date),
    partial: day.coverage === "partial",
  });
  const coverage = (day: JobHeuristicsDay) => t[day.coverage ?? "unknown"];
  const display = (value: number | null) =>
    value === null ? t.valueUnavailable : fmt.number(value);
  const match = (day: JobHeuristicsDay) =>
    day.matched === null ? t.valueUnavailable : fmt.percent(day.matched);
  const techCount = (day: JobHeuristicsDay, id: string) =>
    day.total && day.techUsable > 0 ? (day.technology[id] ?? 0) : null;
  const techShare = (day: JobHeuristicsDay, id: string) => {
    const count = techCount(day, id);
    return count === null || !day.total ? null : (count / day.total) * 100;
  };
  const techDetail = (day: JobHeuristicsDay, id: string) => {
    const count = techCount(day, id);
    const share = techShare(day, id);
    return count === null || share === null || day.total === null
      ? t.valueUnavailable
      : fmt.number(count) + " / " + fmt.number(day.total) + " (" + fmt.percent(share) + ")";
  };
  const eligible = technologies
    .filter(
      (tech) =>
        !languagesOnly || ["language", "languages", "programming_language"].includes(tech.category),
    )
    .map((tech) => ({
      ...tech,
      count: days.reduce((sum, day) => sum + (day.technology[tech.id] ?? 0), 0),
    }))
    .filter((tech) => tech.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, locale));
  const selectedIds = selection ?? eligible.slice(0, 4).map(({ id }) => id);
  const selected = selectedIds.flatMap((id) => eligible.find((tech) => tech.id === id) ?? []);
  const techDays = selected.length
    ? days.filter((day) => (day.total ?? 0) > 0 && day.techUsable > 0)
    : [];
  function toggle(id: string) {
    setSelection(
      selectedIds.includes(id) ? selectedIds.filter((value) => value !== id) : [...selectedIds, id],
    );
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2 lg:[@media(min-height:740px)]:min-h-0">
      <JobHeuristicsActions
        views={views}
        dateFilters={dateFilters}
        filtersActive={filtersActive}
        filterLabel={t.filterLabel}
        dataLabel={t.details}
        dataOpen={dataOpen}
        openData={() => setDataOpen(true)}
      />
      {summary}
      <p className="shrink-0 text-xs text-muted">{t.skipped}</p>
      <div
        className="grid min-w-0 flex-1 gap-3 md:grid-cols-2 lg:[@media(min-height:740px)]:min-h-0 lg:[@media(min-height:740px)]:grid-rows-2"
        data-heuristics-grid
      >
        <Chart
          title={t.jobs}
          description={t.range + ": " + fmt.number(observed) + " · * " + t.partial.toLowerCase()}
          titleHint={t.sightingsNote}
          {...sightingsAxis}
          emptyLabel={t.noPlot}
          points={sightingsDays.map((day) => ({
            ...dayPoint(day),
            detail:
              dayPoint(day).detail +
              " · " +
              t.fresh +
              ": " +
              display(day.total) +
              " · " +
              t.repeats +
              ": " +
              display(day.duplicateSightings) +
              " · " +
              t.coverage +
              ": " +
              coverage(day),
            marks: [
              ...(day.total === null ? [] : [{ value: day.total, color: roleColors.frontend }]),
              ...(day.duplicateSightings === null
                ? []
                : [{ value: day.duplicateSightings, color: repeatColor }]),
            ],
          }))}
        >
          <Legend
            items={[
              { label: t.fresh, color: roleColors.frontend },
              { label: t.repeats, color: repeatColor },
            ]}
          />
          <p className={"mb-2 text-xs text-muted " + shortDesktopNote} title={t.sightingsNote}>
            {t.sightingsNote}
          </p>
        </Chart>
        <Chart
          title={t.roles}
          {...jobsAxis}
          emptyLabel={t.noPlot}
          points={roleDays.map((day) => ({
            ...dayPoint(day),
            detail:
              dayPoint(day).detail +
              " · " +
              (day.total === null
                ? t.valueUnavailable
                : roles.map((role) => t[role] + ": " + fmt.number(day.roles[role])).join(", ")),
            marks:
              day.total === null
                ? []
                : roles.map((role) => ({
                    value: day.roles[role],
                    color: roleColors[role],
                  })),
          }))}
        >
          <Legend items={roles.map((role) => ({ label: t[role], color: roleColors[role] }))} />
        </Chart>
        <Chart
          title={t.match}
          description={t.matchNote}
          max={100}
          ticks={percentTicks}
          emptyLabel={t.noPlot}
          series={[{ color: roleColors.backend, values: matchDays.map((day) => day.matched) }]}
          points={matchDays.map((day) => ({
            ...dayPoint(day),
            detail:
              dayPoint(day).detail +
              " · " +
              match(day) +
              " · " +
              fmt.number(day.scored) +
              " / " +
              display(day.total) +
              " " +
              t.scored,
          }))}
        />
        <Chart
          title={t.technologies}
          description={t.technologiesNote}
          max={100}
          ticks={percentTicks}
          emptyLabel={t.noPlot}
          series={selected.map(({ id }, index) => ({
            color: techColors[index % techColors.length] ?? "#0d9488",
            dash: techDashes[index % techDashes.length] ?? "",
            values: techDays.map((day) => techShare(day, id)),
          }))}
          points={techDays.map((day) => ({
            ...dayPoint(day),
            detail:
              dayPoint(day).detail +
              " · " +
              fmt.number(day.techUsable) +
              " / " +
              display(day.total) +
              " " +
              t.usable +
              (selected.length
                ? " · " +
                  selected.map(({ label, id }) => label + ": " + techDetail(day, id)).join(", ")
                : ""),
          }))}
        >
          <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <label className="flex items-center gap-2 text-xs">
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
            <details className="relative text-xs">
              <summary className="cursor-pointer rounded-sm">{t.choose}</summary>
              <ul className="absolute left-0 z-20 mt-1 flex max-h-32 w-40 sm:w-52 flex-wrap gap-1 overflow-auto rounded-lg border border-line bg-panel p-2 shadow-lg">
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
          </div>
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
      {observed === 0 && days.every((day) => day.total !== null) ? (
        <p className="text-sm text-muted">{t.noJobs}</p>
      ) : null}
      <Dialog
        open={dataOpen}
        onClose={() => setDataOpen(false)}
        labelledBy={modalId}
        className="m-auto max-h-[92dvh] w-[min(92rem,calc(100vw-1.5rem))] overflow-hidden border border-line p-0 shadow-xl backdrop:bg-black/55"
      >
        {dataOpen ? (
          <div className="flex max-h-[92dvh] min-w-0 flex-col">
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-3 py-2 sm:px-4">
              <h2 id={modalId} className="text-base font-semibold">
                {t.details}
              </h2>
              <IconButton variant="ghost" label={t.close} onClick={() => setDataOpen(false)}>
                <Icon name="close" />
              </IconButton>
            </header>
            <div
              className="min-h-0 overflow-auto"
              role="region"
              aria-label={t.details}
              tabIndex={0}
            >
              <table className="w-full border-collapse text-left text-xs tabular-nums">
                <caption className="sr-only">{t.details}</caption>
                <thead className="sticky top-0 z-10 bg-panel">
                  <tr className="border-b border-line align-bottom">
                    {[
                      t.day,
                      t.fresh,
                      t.repeats,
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
                  {days.map((day) => (
                    <tr key={day.date} className="border-b border-line">
                      <th scope="row" className="whitespace-nowrap px-2 py-2 font-medium">
                        {fmt.long(day.date)}
                      </th>
                      {[
                        display(day.total),
                        display(day.duplicateSightings),
                        coverage(day),
                        ...roles.map((role) =>
                          day.total === null ? t.valueUnavailable : display(day.roles[role]),
                        ),
                        match(day),
                        fmt.number(day.scored) + " / " + display(day.total),
                        fmt.number(day.techUsable),
                        ...selected.map(({ id }) => techDetail(day, id)),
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
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

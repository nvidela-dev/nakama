import { units } from "./money";
import { z } from "zod";
import { FinancePeriodValues } from "@/shared/contracts/database.generated";

export const period = z.enum(FinancePeriodValues);
export const reportPeriod = period.exclude(["daily"]);
export type ReportPeriod = z.infer<typeof reportPeriod>;
export const sourceState = z.enum(["fresh", "stale", "unknown"]);
export const basis = z.enum(["calendar", "payday"]);
export const id = z.uuid().refine((value) => value === value.toLowerCase());
export const digest = z.string().regex(/^[0-9a-f]{64}$/);
const timestamp = z.iso.datetime({ precision: 0 });
const currencies = new Set(Intl.supportedValuesOf("currency"));
export const currency = z
  .string()
  .length(3)
  .refine((value) => currencies.has(value));
// Canonicalize equivalent decimals before hashing so formatting changes cannot create revisions.
export const money = z
  .string()
  .regex(/^(0|[1-9]\d{0,15})(\.\d{1,6})?$/)
  .transform((value) => {
    const [whole, fraction = ""] = value.split(".");
    return whole + "." + fraction.padEnd(6, "0");
  });
const label = z
  .string()
  .min(1)
  .max(100)
  .refine((s) => s.trim() === s && !/\p{Cc}/u.test(s));

export const category = z.strictObject({
  category_id: id,
  legacy_key: label,
  display_name: label,
  lifecycle_state: z.enum(["unknown", "active", "archived"]),
  parent_category_id: id.nullable(),
  budget_parent_category_id: id.nullable(),
});

function unique<T>(rows: T[], key: (row: T) => string) {
  return new Set(rows.map(key)).size === rows.length;
}
function byCategory(a: { category_id: string }, b: { category_id: string }) {
  return a.category_id.localeCompare(b.category_id);
}
export const taxonomy = z
  .array(category)
  .min(1)
  .max(256)
  .refine((rows) => {
    const all = new Map(rows.map((row) => [row.category_id, row]));
    if (all.size !== rows.length || !unique(rows, (row) => row.legacy_key)) return false;
    for (const row of rows) {
      const budget = row.budget_parent_category_id;
      // A budget membership is a single lookup, independent of the category tree.
      if (budget && all.get(budget)?.budget_parent_category_id !== null) return false;
      const seen = new Set([row.category_id]);
      let parent = row.parent_category_id;
      while (parent) {
        if (seen.has(parent) || !all.has(parent)) return false;
        seen.add(parent);
        parent = all.get(parent)!.parent_category_id;
      }
    }
    return true;
  })
  .transform((rows) => rows.sort(byCategory));

const totals = z
  .array(z.strictObject({ category_id: id, purchases: money }))
  .max(256)
  .refine((rows) => unique(rows, (row) => row.category_id))
  .transform((rows) => rows.sort(byCategory));
const purchases = z.strictObject({ currency, purchases: money, categories: totals });
const budget = z.strictObject({
  category_id: id,
  currency,
  basis,
  starts_at: timestamp,
  ends_at: timestamp.nullable(),
  limit_amount: money.nullable(),
  used: money,
  // Direct spending in this budget's own window, never added to calendar purchases.
  components: totals,
});
const snapshot = z.strictObject({
  kind: reportPeriod,
  period_start: z.iso.date(),
  period_end: z.iso.date(),
  timezone: z.literal("America/Montevideo"),
  data_cutoff: z.iso.date(),
  previous_id: id.nullable(),
  source_state: sourceState,
  source_checked_at: timestamp.nullable(),
  currencies: z
    .array(purchases)
    .min(1)
    .max(16)
    .transform((rows) => rows.sort((a, b) => a.currency.localeCompare(b.currency))),
  budgets: z
    .array(budget)
    .max(128)
    .transform((rows) =>
      rows.sort((a, b) => a.currency.localeCompare(b.currency) || byCategory(a, b)),
    ),
});
export const publication = z.strictObject({
  schema_version: z.literal(1),
  publication_id: id,
  generated_at: timestamp,
  classification_version: id,
  taxonomy,
  reports: z
    .array(snapshot)
    .min(1)
    .max(16)
    .transform((rows) =>
      rows.sort(
        (a, b) => a.kind.localeCompare(b.kind) || a.period_start.localeCompare(b.period_start),
      ),
    ),
});
// A backfill carries only complete, locally reconciled currency/day totals. Explicit
// missing days can also withdraw an earlier observation without destroying its history.
const dayKey = z.iso.date().refine((value) => !value.startsWith("0000") && value < "9999-12-31");
const day = z.discriminatedUnion("coverage", [
  z.strictObject({
    date: dayKey,
    previous_id: id.nullable(),
    coverage: z.literal("covered"),
    currencies: snapshot.shape.currencies,
  }),
  z.strictObject({ date: dayKey, previous_id: id.nullable(), coverage: z.literal("missing") }),
]);
export const dailyEnvelope = publication.omit({ reports: true, schema_version: true }).extend({
  schema_version: z.literal(2),
  timezone: snapshot.shape.timezone,
  source_checked_at: timestamp,
  days: z.array(day).min(1),
});
export const maxDaysPerPublication = 366;
export const maxPublicationBytes = 512 * 1024;
export const dailyPublication = dailyEnvelope.extend({
  days: dailyEnvelope.shape.days
    .max(maxDaysPerPublication)
    .refine((days) => days.every((d) => d.date.slice(0, 4) === days[0]?.date.slice(0, 4))),
});
export type DailyEnvelope = z.infer<typeof dailyEnvelope>;
export type Publication = z.infer<typeof publication> | ReturnType<typeof normalizeDays>;
export function normalizeDays(batch: DailyEnvelope) {
  const { days, timezone, source_checked_at, ...header } = batch;
  return {
    ...header,
    reports: days
      .map((d) => {
        const end = new Date(Date.parse(d.date) + 86400000).toISOString().slice(0, 10);
        return {
          kind: "daily" as const,
          period_start: d.date,
          period_end: end,
          timezone,
          data_cutoff: end,
          previous_id: d.previous_id,
          source_state: d.coverage === "covered" ? ("fresh" as const) : ("unknown" as const),
          source_checked_at,
          currencies: d.coverage === "covered" ? d.currencies : [],
          budgets: [],
        };
      })
      .sort((a, b) => a.period_start.localeCompare(b.period_start)),
  };
}
export type PublishedSnapshot = Publication["reports"][number];
export type Snapshot = z.infer<typeof snapshot>;

function sum(rows: z.infer<typeof totals>) {
  return rows.reduce((value, row) => value + units(row.purchases), 0n);
}
const localTime = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Montevideo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
function local(utc: string) {
  const parts = Object.fromEntries(
    localTime.formatToParts(new Date(utc)).map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}
function calendar(report: PublishedSnapshot) {
  const { kind, period_start: start, period_end: end, data_cutoff: cutoff } = report;
  if (start > cutoff || cutoff > end) return false;
  // Calendar arithmetic on date keys only. Instants are converted to local time separately.
  const next = new Date(start + "T00:00:00Z");
  if (kind === "daily") {
    if (cutoff !== end) return false;
    next.setUTCDate(next.getUTCDate() + 1);
  } else if (kind === "weekly") {
    if (next.getUTCDay() !== 1 || cutoff !== end) return false;
    next.setUTCDate(next.getUTCDate() + 7);
  } else {
    const months = { monthly: 1, quarterly: 3, yearly: 12 }[kind];
    if (next.getUTCDate() !== 1 || next.getUTCMonth() % months !== 0) return false;
    next.setUTCMonth(next.getUTCMonth() + months);
  }
  return next.toISOString().slice(0, 10) === end;
}

// Run only on structurally validated input, so malformed dates or decimals cannot throw.
export function reconciles(batch: Publication, now = Date.now()) {
  const parents = new Map(
    batch.taxonomy.map((row) => [
      row.category_id,
      row.budget_parent_category_id ?? row.category_id,
    ]),
  );
  if (
    Date.parse(batch.generated_at) > now ||
    !unique<PublishedSnapshot>(batch.reports, (r) => r.kind + r.period_start)
  )
    return false;
  for (const r of batch.reports) {
    const cutoff = r.data_cutoff + " 00:00:00";
    if (
      !calendar(r) ||
      cutoff > local(batch.generated_at) ||
      (r.source_checked_at && r.source_checked_at > batch.generated_at) ||
      ((r.source_state === "fresh" || r.kind === "daily") &&
        (!r.source_checked_at || local(r.source_checked_at) < cutoff)) ||
      !unique(r.currencies, (c) => c.currency) ||
      !unique(r.budgets, (b) => b.currency + b.category_id)
    )
      return false;
    for (const c of r.currencies) {
      if (
        c.categories.some((row) => !parents.has(row.category_id)) ||
        sum(c.categories) !== units(c.purchases) ||
        (r.data_cutoff === r.period_start && units(c.purchases) !== 0n)
      )
        return false;
    }
    for (const b of r.budgets) {
      if (
        parents.get(b.category_id) !== b.category_id ||
        b.components.some((row) => parents.get(row.category_id) !== b.category_id) ||
        sum(b.components) !== units(b.used) ||
        local(b.starts_at) > cutoff ||
        (b.ends_at && b.ends_at <= b.starts_at) ||
        (local(b.starts_at) === cutoff && units(b.used) !== 0n)
      )
        return false;
      if (b.basis === "calendar") {
        const c = r.currencies.find((c) => c.currency === b.currency);
        if (
          !c ||
          local(b.starts_at) !== r.period_start + " 00:00:00" ||
          !b.ends_at ||
          local(b.ends_at) !== r.period_end + " 00:00:00"
        )
          return false;
        const direct = c.categories.filter((row) => parents.get(row.category_id) === b.category_id);
        if (
          direct.length !== b.components.length ||
          direct.some(
            (row, index) =>
              row.category_id !== b.components[index]?.category_id ||
              units(row.purchases) !== units(b.components[index]!.purchases),
          )
        )
          return false;
      }
    }
  }
  return true;
}

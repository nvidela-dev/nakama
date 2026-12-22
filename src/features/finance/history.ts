import type { FinancePeriod } from "@/shared/contracts/database.generated";
import type { History } from "./model";
import { units } from "./money";

export type Range = { from: string; to: string };
export type Group = FinancePeriod;
export type Metric = "sum" | "average" | "peak" | "running";
export type CategoryAmount = { key: number; name: string; amount: bigint };
export type Sample = {
  date: string;
  revision: number;
  amount: bigint | null;
  categories: CategoryAmount[];
  quote?: { date: string; rate: string };
  missingRate?: boolean;
};
export type Bucket = Range & {
  value: bigint | null;
  sum: bigint;
  covered: number;
  days: number;
  offset: number;
};
const dayMs = 86400000;
export const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const shift = (date: string, n: number) => iso(Date.parse(date) + dayMs * n);
export const length = (r: Range) => 1 + Math.round((Date.parse(r.to) - Date.parse(r.from)) / dayMs);
export function monthRange(key: string, delta = 0): Range {
  const d = new Date(key.slice(0, 7) + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + delta);
  const from = iso(d.valueOf());
  d.setUTCMonth(d.getUTCMonth() + 1, 0);
  return { from, to: iso(d.valueOf()) };
}
export function quickRange(end: string, months: number): Range {
  if (!months) return { from: shift(end, -6), to: end };
  const prior = monthRange(end, -months);
  const lastOfMonth = monthRange(end).to === end;
  const day = Math.min(Number(end.slice(-2)), Number(prior.to.slice(-2)));
  return { from: shift(lastOfMonth ? prior.to : shift(prior.from, day - 1), 1), to: end };
}
function firstDay(date: string, group: Group) {
  const month = Number(date.slice(5, 7));
  switch (group) {
    case "daily":
      return date;
    case "weekly":
      return shift(date, -((new Date(date).getUTCDay() + 6) % 7));
    case "monthly":
      return date.slice(0, 7);
    case "quarterly":
      return date.slice(0, 4) + "Q" + Math.ceil(month / 3);
    case "yearly":
      return date.slice(0, 4);
  }
}
export function divide(n: bigint, d: bigint) {
  return (n + d / 2n) / d;
}
export function price(n: bigint, locale: string) {
  const cents = divide(n, 10000n);
  const whole = new Intl.NumberFormat(locale === "es" ? "es-UY" : "en-US").format(cents / 100n);
  return whole + (locale === "es" ? "," : ".") + (cents % 100n).toString().padStart(2, "0");
}
export const asUSD = "UYU-USD",
  combinedUSD = "UYU+USD";
export const displayCurrency = (mode: string) =>
  mode === asUSD || mode === combinedUSD ? "USD" : mode;

// Direct currency amounts only. Never forward-fill spending, interpolate or look ahead for FX.
export function observations(data: History, mode: string) {
  const quotes = new Map(data.rates.map((q) => [q.date, q]));
  const result = new Map<string, Sample>();
  const convert = mode === asUSD || mode === combinedUSD;
  for (const day of data.days) {
    const original = day.totals.find((row) => row.currency === (convert ? "UYU" : mode));
    const dollars = day.totals.find((row) => row.currency === "USD");
    if (!original || (mode === combinedUSD && !dollars)) continue;
    const sample: Sample = { date: day.date, revision: day.revision, amount: 0n, categories: [] };
    result.set(day.date, sample);
    let rate = 1000000n;
    if (convert) {
      let quote = quotes.get(day.date);
      for (let n = 1; !quote && n <= 7; n++) quote = quotes.get(shift(day.date, -n));
      if (quote) {
        sample.quote = quote;
        rate = units(quote.rate);
      } else if (original.categories.some(([, value]) => units(value) > 0n)) {
        sample.amount = null;
        sample.missingRate = true;
        continue;
      }
    }
    const categories = new Map<number, CategoryAmount>();
    let native = 0n,
      converted = 0n;
    // Allocate the rounding remainder across components so their sum always equals the converted day.
    for (const [index, decimal] of original.categories) {
      const label = data.labels[index]!;
      native += units(decimal);
      const total = divide(native * 1000000n, rate);
      categories.set(label.key, { ...label, amount: total - converted });
      converted = total;
    }
    if (mode === combinedUSD && dollars)
      for (const [index, decimal] of dollars.categories) {
        const label = data.labels[index]!;
        const direct = units(decimal);
        categories.set(label.key, {
          ...label,
          amount: (categories.get(label.key)?.amount ?? 0n) + direct,
        });
        converted += direct;
      }
    sample.amount = converted;
    sample.categories = [...categories.values()].filter((row) => row.amount > 0n);
  }
  return result;
}
export function samples(
  index: Map<string, Sample>,
  range: Range,
  category: number | null,
): Sample[] {
  const start = Date.parse(range.from);
  return Array.from({ length: length(range) }, (_, offset) => {
    const date = iso(start + offset * dayMs);
    const sample = index.get(date);
    if (!sample) return { date, revision: 0, amount: null, categories: [] };
    if (category === null || sample.amount === null) return sample;
    return { ...sample, amount: sample.categories.find((c) => c.key === category)?.amount ?? 0n };
  });
}
export function aggregate(input: Sample[], group: Group, metric: Metric) {
  const result: Bucket[] = [];
  let last = "",
    running = 0n,
    peak = 0n;
  for (const [offset, row] of input.entries()) {
    const key = firstDay(row.date, group);
    if (key !== last) {
      result.push({
        from: row.date,
        to: row.date,
        days: 0,
        covered: 0,
        sum: 0n,
        value: null,
        offset,
      });
      peak = 0n;
      last = key;
    }
    const b = result.at(-1)!;
    b.days++;
    b.to = row.date;
    if (row.amount === null) continue;
    b.covered++;
    b.sum += row.amount;
    running += row.amount;
    if (row.amount > peak) peak = row.amount;
    b.value =
      metric === "running"
        ? running
        : metric === "peak"
          ? peak
          : metric === "average"
            ? divide(b.sum, BigInt(b.covered))
            : b.sum;
  }
  return result;
}
export function summarize(input: Sample[]) {
  const categories = new Map<number, CategoryAmount>();
  let sum = 0n,
    peak: Sample | undefined,
    covered = 0,
    missingRates = 0;
  const weekdays = Array.from({ length: 7 }, () => ({ sum: 0n, count: 0 }));
  for (const day of input) {
    if (day.missingRate) missingRates++;
    if (day.amount === null) continue;
    sum += day.amount;
    covered++;
    if (!peak || day.amount > peak.amount!) peak = day;
    const weekday = weekdays[(new Date(day.date).getUTCDay() + 6) % 7]!;
    weekday.sum += day.amount;
    weekday.count++;
    for (const row of day.categories) {
      categories.set(row.key, {
        ...row,
        amount: row.amount + (categories.get(row.key)?.amount ?? 0n),
      });
    }
  }
  return {
    sum,
    covered,
    peak,
    missingRates,
    weekdays,
    average: covered ? divide(sum, BigInt(covered)) : null,
    categories: [...categories.values()].sort((a, b) =>
      a.amount === b.amount ? 0 : a.amount > b.amount ? -1 : 1,
    ),
  };
}

export type Layer = CategoryAmount & { bottom: bigint; top: bigint };
export type Composition = { categories: CategoryAmount[]; columns: Layer[][] };

// Same stable order for every column. Missing buckets stay empty and retain their coverage metadata.
export function composeCategories(
  days: Sample[],
  buckets: Bucket[],
  categories: CategoryAmount[],
): Composition {
  const rank = new Map(categories.map((c, i) => [c.key, i]));
  const columns = buckets.map((b) => {
    const sums = new Map<number, CategoryAmount>();
    for (let i = b.offset; i < b.offset + b.days; i++) {
      for (const row of days[i]!.categories) {
        sums.set(row.key, { ...row, amount: (sums.get(row.key)?.amount ?? 0n) + row.amount });
      }
    }
    let top = 0n;
    return [...sums.values()]
      .sort((a, b) => rank.get(a.key)! - rank.get(b.key)!)
      .map((row) => {
        const bottom = top;
        top += row.amount;
        return { ...row, bottom, top };
      });
  });
  return { categories, columns };
}

// Order by the height of actual columns. Including empty intervals would rank
// by total spend and put infrequent, tall columns in front of shorter ones.
export function isometricRows({ categories, columns }: Composition) {
  const counts = new Map<number, bigint>();
  for (const column of columns) {
    for (const row of column) {
      if (row.amount > 0n) counts.set(row.key, (counts.get(row.key) ?? 0n) + 1n);
    }
  }
  return categories
    .map((c) => {
      const count = counts.get(c.key) ?? 0n;
      return { ...c, count, average: count ? divide(c.amount, count) : 0n };
    })
    .sort((a, b) => {
      // Compare fractions before rounding to preserve the order for small differences.
      const difference = a.amount * (b.count || 1n) - b.amount * (a.count || 1n);
      return difference === 0n ? a.key - b.key : difference < 0n ? -1 : 1;
    });
}

export function trailingMean(buckets: Bucket[], i: number) {
  if (i < 6) return null;
  const rows = buckets.slice(i - 6, i + 1);
  if (rows.some((b) => b.value === null || b.covered !== b.days)) return null;
  return divide(
    rows.reduce((sum, b) => sum + b.value!, 0n),
    7n,
  );
}

export function exactPrice(amount: bigint, locale: string) {
  const rest = amount % 10000n;
  return (
    price(amount - rest, locale) + (rest ? rest.toString().padStart(4, "0").replace(/0+$/, "") : "")
  );
}

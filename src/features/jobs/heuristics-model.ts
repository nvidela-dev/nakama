import { jobSearchEarliest } from "./discovery-weeks";

export type JobHeuristicsCoverage = "complete" | "partial" | "unavailable" | "unknown";

export type JobHeuristicsTechnology = { id: string; label: string; category: string };

export type JobHeuristicsDay = {
  date: string;
  total: number | null;
  /** Distinct jobs first found before this date and observed again; null means no dated evidence. */
  duplicateSightings: number | null;
  roles: { frontend: number; backend: number; fullstack: number; other: number };
  matched: number | null;
  scored: number;
  techUsable: number;
  technology: Record<string, number>;
  coverage: JobHeuristicsCoverage;
};

export type JobHeuristicsRange = { from: string; to: string; today: string };
const day = 86_400_000;
export const jobHeuristicsEarliest = jobSearchEarliest;
function time(date: string) {
  return Date.parse(date + "T00:00:00Z");
}
function iso(value: number) {
  return new Date(value).toISOString().slice(0, 10);
}
function valid(date: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(time(date)) && iso(time(date)) === date
  );
}
export function jobHeuristicsRange(from: string, to: string, today: string): JobHeuristicsRange {
  if (!valid(today) || today < jobHeuristicsEarliest) throw new Error("Invalid reference date");
  const upper =
    valid(to) && to <= today ? (to < jobHeuristicsEarliest ? jobHeuristicsEarliest : to) : today;
  const lower =
    valid(from) && from >= jobHeuristicsEarliest && from <= upper ? from : jobHeuristicsEarliest;
  const cappedLower = iso(Math.max(time(lower), time(upper) - 727 * day));
  return { from: cappedLower, to: upper, today };
}
export function jobHeuristicsDays(range: JobHeuristicsRange) {
  const first = time(range.from);
  const last = time(range.to);
  return Array.from({ length: (last - first) / day + 1 }, (_, i) => iso(first + i * day));
}

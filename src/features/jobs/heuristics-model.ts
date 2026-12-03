export type JobHeuristicsCoverage = "complete" | "partial" | "unavailable" | "unknown";

export type JobHeuristicsTechnology = { id: string; label: string; category: string };

export type JobHeuristicsWeek = {
  week: string;
  total: number | null;
  roles: { frontend: number; backend: number; fullstack: number; other: number };
  matched: number | null;
  scored: number;
  techUsable: number;
  technology: Record<string, number>;
  coverage: JobHeuristicsCoverage;
};

export type JobHeuristicsRange = { from: string; to: string; today: string };
const weekMs = 604_800_000;
const day = 86_400_000;
export const jobHeuristicsEarliest = "1900-01-01";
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
export function mondayOf(date: string) {
  const value = time(date);
  return iso(value - ((new Date(value).getUTCDay() + 6) % 7) * day);
}
export function jobHeuristicsRange(from: string, to: string, today: string): JobHeuristicsRange {
  if (!valid(today) || today < jobHeuristicsEarliest) throw new Error("Invalid reference date");
  const defaultFrom = iso(time(mondayOf(today)) - 11 * weekMs);
  const upper = valid(to) && to >= jobHeuristicsEarliest && to <= today ? to : today;
  const lower =
    valid(from) && from >= jobHeuristicsEarliest && from <= upper
      ? from
      : upper === today
        ? defaultFrom
        : iso(time(mondayOf(upper)) - 11 * weekMs);
  const cappedLower = iso(Math.max(time(lower), time(mondayOf(upper)) - 103 * weekMs));
  return {
    from: mondayOf(cappedLower),
    to: iso(Math.min(time(mondayOf(upper)) + 6 * day, time(today))),
    today,
  };
}
export function jobHeuristicsWeeks(range: JobHeuristicsRange) {
  const first = time(range.from),
    last = time(mondayOf(range.to));
  return Array.from({ length: (last - first) / weekMs + 1 }, (_, i) => iso(first + i * weekMs));
}

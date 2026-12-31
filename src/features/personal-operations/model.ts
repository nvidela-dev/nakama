export type Group =
  "floors" | "surfaces" | "bed" | "bathroom" | "dishes" | "laundry" | "food" | "plants" | "windows";
export type Kind =
  | "floor"
  | "rug"
  | "sofa"
  | "tv"
  | "table"
  | "desk"
  | "chair"
  | "shelf"
  | "wardrobe"
  | "bed"
  | "dresser"
  | "guitars"
  | "plant"
  | "window"
  | "counter"
  | "fridge"
  | "stove"
  | "sink"
  | "shower"
  | "toilet"
  | "bidet"
  | "washer"
  | "rack"
  | "cabinet"
  | "door"
  | "ac"
  | "poster"
  | "mirror"
  | "lamp"
  | "fan"
  | "microwave"
  | "hatstand"
  | "speaker";
export type Room = {
  id: string;
  name: string;
  x: number;
  z: number;
  w: number;
  d: number;
  finish: "wood" | "tile" | "balcony";
  doors?: { side: "n" | "s" | "e" | "w"; offset: number; width: number }[];
};
export type Item = {
  id: string;
  room: string;
  name: string;
  kind: Kind;
  x: number;
  z: number;
  w: number;
  d: number;
  h?: number;
  rot?: number;
  color?: string;
  variant?: string;
  group?: Group;
};
export type Routine = {
  id: string;
  item: string;
  targets?: string[];
  name: string;
  group: Group;
  mode: "interval" | "daily" | "check" | "weekly";
  weekdays?: number[];
  everyWeeks?: number;
  startDate?: string | undefined;
  days: number;
  times: string[];
  last: string | null;
  enabled: boolean;
};
export type House = {
  review?: { time: string; last: string | null };
  version: 1;
  rooms: Room[];
  items: Item[];
  routines: Routine[];
  disabled: Group[];
};
export const groups: Group[] = [
  "floors",
  "surfaces",
  "bed",
  "bathroom",
  "dishes",
  "laundry",
  "food",
  "plants",
  "windows",
];
export const emptyHouse: House = {
  version: 1,
  rooms: [],
  items: [],
  routines: [],
  disabled: ["windows"],
};
const groupSet = new Set(groups);
const kinds = new Set<Kind>([
  "floor",
  "rug",
  "sofa",
  "tv",
  "table",
  "desk",
  "chair",
  "shelf",
  "wardrobe",
  "bed",
  "dresser",
  "guitars",
  "plant",
  "window",
  "counter",
  "fridge",
  "stove",
  "sink",
  "shower",
  "toilet",
  "bidet",
  "washer",
  "rack",
  "cabinet",
  "door",
  "ac",
  "poster",
  "mirror",
  "lamp",
  "fan",
  "microwave",
  "hatstand",
  "speaker",
]);
export function validHouse(v: unknown): v is House {
  if (!v || typeof v !== "object") return false;
  const h = v as House;
  const str = (x: unknown) => typeof x === "string" && x.length > 0 && x.length < 160;
  const num = (x: unknown) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) < 100;
  const dim = (x: unknown) => num(x) && Number(x) > 0;
  if (
    h.version !== 1 ||
    (h.review !== undefined &&
      (!h.review ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(h.review.time) ||
        (h.review.last !== null && !Number.isFinite(Date.parse(h.review.last))))) ||
    !Array.isArray(h.rooms) ||
    h.rooms.length > 50 ||
    !Array.isArray(h.items) ||
    h.items.length > 500 ||
    !Array.isArray(h.routines) ||
    h.routines.length > 1000 ||
    !Array.isArray(h.disabled) ||
    !h.disabled.every((g) => groupSet.has(g))
  )
    return false;
  if (
    !h.rooms.every(
      (r) =>
        r &&
        str(r.id) &&
        str(r.name) &&
        num(r.x) &&
        num(r.z) &&
        dim(r.w) &&
        dim(r.d) &&
        ["wood", "tile", "balcony"].includes(r.finish) &&
        (!r.doors ||
          (Array.isArray(r.doors) &&
            r.doors.every(
              (d) => d && ["n", "s", "e", "w"].includes(d.side) && num(d.offset) && dim(d.width),
            ))),
    )
  )
    return false;
  const roomIds = new Set(h.rooms.map((r) => r.id));
  if (roomIds.size !== h.rooms.length) return false;
  if (
    !h.items.every(
      (i) =>
        i &&
        str(i.id) &&
        str(i.name) &&
        roomIds.has(i.room) &&
        kinds.has(i.kind) &&
        num(i.x) &&
        num(i.z) &&
        dim(i.w) &&
        dim(i.d) &&
        (i.h === undefined || dim(i.h)) &&
        (i.rot === undefined || num(i.rot)) &&
        (i.variant === undefined || str(i.variant)) &&
        (i.color === undefined || /^#[0-9a-f]{6}$/i.test(i.color)) &&
        (!i.group || groupSet.has(i.group)),
    )
  )
    return false;
  const itemIds = new Set(h.items.map((i) => i.id));
  if (itemIds.size !== h.items.length) return false;
  return (
    new Set(h.routines.map((t) => t.id)).size === h.routines.length &&
    h.routines.every(
      (t) =>
        t &&
        str(t.id) &&
        itemIds.has(t.item) &&
        (t.targets === undefined ||
          (Array.isArray(t.targets) &&
            t.targets.length > 0 &&
            t.targets.length <= 500 &&
            t.targets.every((id) => itemIds.has(id)) &&
            t.targets.includes(t.item))) &&
        str(t.name) &&
        groupSet.has(t.group) &&
        ["interval", "daily", "check", "weekly"].includes(t.mode) &&
        (t.mode !== "weekly" ||
          (Array.isArray(t.weekdays) &&
            t.weekdays.length > 0 &&
            t.weekdays.every((d) => Number.isInteger(d) && d >= 0 && d <= 6))) &&
        (t.everyWeeks === undefined ||
          (Number.isInteger(t.everyWeeks) && t.everyWeeks >= 1 && t.everyWeeks <= 52)) &&
        (t.startDate === undefined ||
          (/^\d{4}-\d{2}-\d{2}$/.test(t.startDate) && Number.isFinite(Date.parse(t.startDate)))) &&
        typeof t.days === "number" &&
        Number.isFinite(t.days) &&
        t.days > 0 &&
        t.days <= 365 &&
        Array.isArray(t.times) &&
        t.times.length > 0 &&
        t.times.length <= 6 &&
        t.times.every((x) => /^([01]\d|2[0-3]):[0-5]\d$/.test(x)) &&
        (t.last === null || (typeof t.last === "string" && Number.isFinite(Date.parse(t.last)))) &&
        typeof t.enabled === "boolean",
    )
  );
}
const dayMs = 86400000;
const montevideoOffset = 3 * 3600000;

/** Local wall-clock date, independent of the browser's timezone. */
export function localDateKey(ms: number): string {
  return new Date(ms - montevideoOffset).toISOString().slice(0, 10);
}

export function localDayStart(date: string): number {
  return Date.parse(date + "T03:00:00Z");
}

/** Identical weekday/alternate-week anchors for tickets and calendar occurrences. */
export function routineDayAllowed(t: Routine, dayStart: number): boolean {
  const anchor = t.startDate ? localDayStart(t.startDate) : undefined;
  if (anchor !== undefined && dayStart < anchor) return false;
  if (t.mode !== "weekly") return true;
  if (!t.weekdays?.includes(new Date(dayStart - montevideoOffset).getUTCDay())) return false;
  const weeks = t.everyWeeks ?? 1;
  const weekIndex = (d: number) => Math.floor((d - montevideoOffset + 4 * dayMs) / (7 * dayMs));
  return (
    anchor === undefined ||
    (((weekIndex(dayStart) - weekIndex(anchor)) % weeks) + weeks) % weeks === 0
  );
}

export type CalendarOccurrence = {
  id: string;
  routineId: string | null;
  name: string;
  group: Group | "review";
  roomId: string | null;
  at: number;
  status: "planned" | "due" | "past" | "recorded";
  projected: boolean;
};

/** A schedule preview, not invented completion history. Interval dates assume timely completion. */
export function calendarOccurrences(
  h: House,
  from: string,
  until: string,
  now: number,
): CalendarOccurrence[] {
  const start = localDayStart(from),
    end = localDayStart(until);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || end - start > 62 * dayMs)
    return [];
  const result: CalendarOccurrence[] = [];
  const itemRooms = new Map(h.items.map((i) => [i.id, i.room]));
  const routines = h.routines.filter((t) => t.enabled && !h.disabled.includes(t.group));
  const append = (
    t: Routine,
    roomId: string | null,
    at: number,
    status: CalendarOccurrence["status"],
    projected = false,
    review = false,
  ) => {
    if (at < start || at >= end) return;
    result.push({
      id: t.id + ":" + at + ":" + status,
      routineId: review ? null : t.id,
      name: t.name,
      group: review ? "review" : t.group,
      roomId,
      at,
      status,
      projected,
    });
  };
  const addRoutine = (t: Routine, review = false) => {
    const roomId = itemRooms.get(t.item) ?? null;
    const next = nextDue(t, now);
    const last = t.last ? Date.parse(t.last) : null;
    if (last !== null) append(t, roomId, last, "recorded", false, review);
    if (t.mode === "interval") {
      // A rolling overdue ticket remains due; future intervals are hypothetical.
      const first = Math.max(next, now);
      if (next <= now) append(t, roomId, now, "due", false, review);
      else append(t, roomId, first, "planned", false, review);
      const period = t.days * dayMs;
      const offset = Math.max(1, Math.ceil((start - first) / period));
      for (let at = first + offset * period; at < end; at += period)
        append(t, roomId, at, "planned", true, review);
      return;
    }
    const overdue = next < localDayStart(localDateKey(now));
    if (overdue) append(t, roomId, now, "due", false, review);
    for (let day = start; day < end; day += dayMs) {
      if (!routineDayAllowed(t, day)) continue;
      for (const time of new Set(t.times)) {
        const [hh = 0, mm = 0] = time.split(":").map(Number);
        const at = day + (hh * 60 + mm) * 60000;
        // A prior scheduled slot alone tells us nothing about its completion.
        append(
          t,
          roomId,
          at,
          at > now ? "planned" : at === next && !overdue ? "due" : "past",
          false,
          review,
        );
      }
    }
  };
  for (const t of routines) addRoutine(t);
  if (h.review)
    addRoutine(
      {
        id: "evening-review",
        item: "",
        name: "Evening room review",
        group: "surfaces",
        mode: "daily",
        days: 1,
        times: [h.review.time],
        last: h.review.last,
        startDate: localDateKey(now),
        enabled: true,
      },
      true,
    );
  return result.sort((a, b) => a.at - b.at || a.name.localeCompare(b.name));
}

export function nextDue(t: Routine, now = Date.now()): number {
  if (t.mode === "interval") return t.last ? Date.parse(t.last) + t.days * 86400000 : now;
  // Montevideo UTC-3: wall-clock inspections, one unresolved ticket at a time.
  const last = t.last ? Date.parse(t.last) : 0;
  const local = new Date(now - 3 * 3600000);
  const midnight =
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + 3 * 3600000;
  const anchor = t.startDate ? Date.parse(t.startDate + "T03:00:00Z") : undefined;
  const weeks = t.everyWeeks ?? 1;
  const range = Math.max(7, weeks * 7 + 7);
  const allowed = (day: number) => routineDayAllowed(t, midnight + day * dayMs);
  const days = Array.from({ length: range * 2 + 1 }, (_, i) => i - range);
  if (anchor !== undefined && anchor > midnight + range * 86400000) {
    const offset = Math.round((anchor - midnight) / 86400000);
    for (let i = 0; i <= range; i++) days.push(offset + i);
  }
  const slots = days
    .filter(allowed)
    .flatMap((day) =>
      t.times.map((time) => {
        const [hh = 0, mm = 0] = time.split(":").map(Number);
        return midnight + day * 86400000 + (hh * 60 + mm) * 60000;
      }),
    )
    .sort((a, b) => a - b);
  if (!t.last) return slots.filter((v) => v <= now).at(-1) ?? slots[0] ?? midnight;
  return slots.find((v) => v > last) ?? midnight + 86400000;
}
export function isDue(t: Routine, h: House, now = Date.now()) {
  return t.enabled && !h.disabled.includes(t.group) && nextDue(t, now) <= now;
}
export function dueLabel(ms: number, now = Date.now()) {
  if (ms <= now) return "Due now";
  const hrs = Math.ceil((ms - now) / 3600000);
  return hrs < 24 ? `In ${hrs}h` : `In ${Math.ceil(hrs / 24)}d`;
}

export function routineIncludes(t: Routine, id: string | null) {
  return id !== null && (t.item === id || t.targets?.includes(id) === true);
}

/** Read only at event/effect boundaries, never when deriving the rendered view. */
export function readClock() {
  return Date.now();
}

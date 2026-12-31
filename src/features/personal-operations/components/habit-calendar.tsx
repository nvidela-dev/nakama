"use client";

import { useMemo, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Select } from "@/shared/ui/controls";
import {
  calendarOccurrences,
  localDateKey,
  localDayStart,
  type CalendarOccurrence,
  type Group,
  type House,
} from "../model";

const day = 86400000;
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const label = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "America/Montevideo" }).format(
    localDayStart(date),
  );
const addDays = (date: string, count: number) => localDateKey(localDayStart(date) + count * day);
const weekStart = (date: string) =>
  addDays(date, -((new Date(date + "T00:00Z").getUTCDay() + 6) % 7));
const monthStart = (date: string) => date.slice(0, 7) + "-01";
const shiftMonth = (date: string, n: number) => {
  const d = new Date(date.slice(0, 7) + "-01T00:00Z");
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};
const statusLabels: Record<CalendarOccurrence["status"], string> = {
  planned: "Scheduled",
  due: "Due",
  past: "Past slot",
  recorded: "Last recorded completion",
};
type Props = {
  house: House;
  now: number;
  groupLabels: Record<Group, string>;
  onComplete: (id: string | null) => void;
  onInspect: (id: string) => void;
};

export function HabitCalendar({ house, now, groupLabels, onComplete, onInspect }: Props) {
  const today = localDateKey(now);
  const [selected, setSelected] = useState(today);
  const [period, setPeriod] = useState<"week" | "month">("week");
  const [group, setGroup] = useState("");
  const [room, setRoom] = useState("");
  const start = period === "week" ? weekStart(selected) : weekStart(monthStart(selected));
  const end = period === "week" ? addDays(start, 7) : addDays(start, 42);
  const dates = useMemo(
    () => Array.from({ length: period === "week" ? 7 : 42 }, (_, i) => addDays(start, i)),
    [start, period],
  );
  const entries = useMemo(
    () =>
      calendarOccurrences(house, start, end, now).filter(
        (e) => (!group || e.group === group) && (!room || e.roomId === room),
      ),
    [house, start, end, now, group, room],
  );
  const byDate = useMemo(() => {
    const m = new Map<string, CalendarOccurrence[]>();
    for (const e of entries) {
      const key = localDateKey(e.at);
      const list = m.get(key) ?? [];
      list.push(e);
      m.set(key, list);
    }
    return m;
  }, [entries]);
  const agenda = byDate.get(selected) ?? [];
  const title =
    period === "month"
      ? label(selected, { month: "long", year: "numeric" })
      : label(start, { day: "numeric", month: "short" }) +
        " – " +
        label(addDays(start, 6), { day: "numeric", month: "short", year: "numeric" });
  const navigate = (n: number) =>
    setSelected(period === "week" ? addDays(selected, n * 7) : shiftMonth(selected, n));
  return (
    <section
      aria-label="Personal habits calendar"
      className="grid min-w-0 gap-4 rounded-lg border border-line bg-panel p-3 sm:p-4"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="text-xs font-bold tracking-widest text-solar">
            PERSONAL OPERATIONS / SCHEDULE
          </span>
          <h2 className="text-2xl font-bold">{title}</h2>
          <p className="text-muted">Montevideo time · All enabled routines and meal prep.</p>
        </div>
        <div className="flex flex-wrap gap-1">
          <Button variant="secondary" onClick={() => navigate(-1)} aria-label="Previous period">
            ‹
          </Button>
          <Button variant="secondary" onClick={() => setSelected(today)}>
            Today
          </Button>
          <Button variant="secondary" onClick={() => navigate(1)} aria-label="Next period">
            ›
          </Button>
          <Button
            variant={period === "week" ? "primary" : "secondary"}
            aria-pressed={period === "week"}
            onClick={() => setPeriod("week")}
          >
            Week
          </Button>
          <Button
            variant={period === "month" ? "primary" : "secondary"}
            aria-pressed={period === "month"}
            onClick={() => setPeriod("month")}
          >
            Month
          </Button>
        </div>
      </header>
      <div className="flex flex-wrap gap-2">
        <Select
          aria-label="Filter habit category"
          value={group}
          onChange={(e) => setGroup(e.target.value)}
        >
          <option value="">All categories</option>
          {Object.entries(groupLabels)
            .filter(([g]) => !house.disabled.includes(g as Group))
            .map(([g, name]) => (
              <option key={g} value={g}>
                {name}
              </option>
            ))}
          {house.review && <option value="review">Evening review</option>}
        </Select>
        <Select
          aria-label="Filter calendar room"
          value={room}
          onChange={(e) => setRoom(e.target.value)}
        >
          <option value="">Whole home</option>
          {house.rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
      </div>
      <div className="overflow-x-auto min-w-0">
        <div
          className="grid grid-cols-7 gap-1 text-center text-xs text-muted"
          style={{ minWidth: 350 }}
        >
          {weekdays.map((w) => (
            <span key={w} className="py-1 font-semibold">
              {w}
            </span>
          ))}
          {dates.map((date) => {
            const list = byDate.get(date) ?? [];
            const count = list.filter((e) => e.status !== "recorded").length;
            const due = list.some((e) => e.status === "due");
            const active = date === selected;
            return (
              <Button
                variant="ghost"
                key={date}
                aria-pressed={active}
                aria-label={
                  label(date, { weekday: "long", day: "numeric", month: "long" }) +
                  ", " +
                  count +
                  " routines"
                }
                onClick={() => setSelected(date)}
                style={{ minHeight: period === "week" ? 108 : 64, alignItems: "flex-start" }}
                className={
                  "min-w-0 h-auto! w-full justify-start! whitespace-normal! rounded-md border p-1.5 text-left " +
                  (active ? "border-solar bg-bg text-ink " : "border-line bg-bg text-muted ") +
                  (period === "month" && date.slice(0, 7) !== selected.slice(0, 7)
                    ? "opacity-50"
                    : "")
                }
              >
                <span className="block w-full min-w-0">
                  <span className="flex items-center justify-between gap-1">
                    <span className={"font-bold " + (date === today ? "text-solar" : "")}>
                      {Number(date.slice(-2))}
                    </span>
                    {due && (
                      <span className="size-2 shrink-0 rounded-full bg-solar" title="Due routine" />
                    )}
                  </span>
                  <span className="block truncate text-[10px] sm:text-xs">
                    {count ? count + " scheduled" : "—"}
                  </span>
                  {period === "week" && (
                    <span className="hidden space-y-0.5 pt-2 sm:block">
                      {list
                        .filter((e) => e.status !== "recorded")
                        .slice(0, 3)
                        .map((e) => (
                          <span
                            key={e.id}
                            className="block truncate rounded border border-line px-1 py-0.5 text-[10px]"
                            title={e.name}
                          >
                            {e.name}
                          </span>
                        ))}
                      {count > 3 && <span>+{count - 3} more</span>}
                    </span>
                  )}
                </span>
              </Button>
            );
          })}
        </div>
      </div>
      <div className="border-t border-line pt-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-lg font-semibold">
            {label(selected, { weekday: "long", day: "numeric", month: "long" })}
          </h3>
          <span className="text-xs text-muted">{agenda.length} entries</span>
        </div>
        {agenda.length === 0 ? (
          <p className="py-5 text-muted">No enabled routines scheduled for this day.</p>
        ) : (
          agenda.map((e) => {
            const routine = house.routines.find((t) => t.id === e.routineId);
            const roomName = house.rooms.find((r) => r.id === e.roomId)?.name;
            return (
              <article
                key={e.id}
                className="flex flex-wrap items-center gap-2 border-b border-line py-2.5 last:border-b-0"
              >
                <span className="w-12 shrink-0 tabular-nums text-muted">
                  {new Intl.DateTimeFormat("en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: "America/Montevideo",
                  }).format(e.at)}
                </span>
                <div className="min-w-0 flex-1">
                  <b>{e.name}</b>
                  <p className="text-xs text-muted">
                    {[
                      roomName,
                      e.group === "review" ? "Daily review" : groupLabels[e.group],
                      e.projected ? "Projected after completion" : statusLabels[e.status],
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                {routine && (
                  <Button variant="secondary" onClick={() => onInspect(routine.item)}>
                    Details
                  </Button>
                )}
                {e.status === "due" && (
                  <Button variant="primary" onClick={() => onComplete(e.routineId)}>
                    Done
                  </Button>
                )}
              </article>
            );
          })
        )}
      </div>
      <p className="text-xs text-muted">
        Past scheduled slots are not completion history. Only the last logged completion is shown;
        rolling dates are projections until completed.
      </p>
    </section>
  );
}

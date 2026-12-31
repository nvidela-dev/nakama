"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { House, Group, Routine } from "../model";
import {
  dueLabel,
  emptyHouse,
  groups,
  isDue,
  nextDue,
  validHouse,
  routineIncludes,
  readClock,
} from "../model";
import { Button } from "@/shared/ui/button";
import { Input, Select } from "@/shared/ui/controls";
import type { CameraPose } from "./scene";
import { HabitCalendar } from "./habit-calendar";
type Props = {
  initial?: House;
  ownerKey?: string;
  persist?: (house: House, revision: number) => Promise<{ revision: number }>;
  initialRevision?: number;
  initialNow?: number;
};
const groupLabels: Record<Group, string> = {
  floors: "Floors & rugs",
  surfaces: "Surfaces",
  bed: "Bed",
  bathroom: "Bathroom",
  dishes: "Dishes",
  laundry: "Laundry",
  plants: "Plants",
  food: "Meal prep",
  windows: "Windows",
};
export function HomeMap({
  initial = emptyHouse,
  ownerKey = "preview",
  persist,
  initialRevision = 0,
  initialNow = 0,
}: Props) {
  const [house, setHouse] = useState(initial),
    [selected, setSelected] = useState<string | null>(null),
    [focusedRoom, setFocusedRoom] = useState<string | null>(null),
    [view, setView] = useState<"3d" | "top">("3d"),
    [walls, setWalls] = useState(false),
    [furniture, setFurniture] = useState(true),
    [alarms, setAlarms] = useState(true),
    [mode, setMode] = useState<"map" | "tickets" | "calendar">("map"),
    [now, setNow] = useState(initialNow),
    [error, setError] = useState(""),
    [saveStatus, setSaveStatus] = useState(""),
    [showLayout, setShowLayout] = useState(false);
  const host = useRef<HTMLDivElement>(null),
    file = useRef<HTMLInputElement>(null),
    rev = useRef(initialRevision),
    change = useRef(false),
    latest = useRef(house),
    saving = useRef(false),
    hydrated = useRef(false);
  const pose = useMemo(
    () => ({ current: null as CameraPose | null, scope: focusedRoom }),
    [focusedRoom],
  );
  const dueSignature = house.routines
    .filter((r) => isDue(r, house, now))
    .map((r) => r.id)
    .join(",");
  const sceneHouse = useMemo(
    () =>
      focusedRoom
        ? {
            ...house,
            rooms: house.rooms.filter((r) => r.id === focusedRoom),
            items: house.items.filter((i) => i.room === focusedRoom),
            routines: house.routines.filter((t) =>
              house.items.some((i) => i.id === t.item && i.room === focusedRoom),
            ),
          }
        : house,
    [house, focusedRoom],
  );
  function focusRoom(id: string | null) {
    setFocusedRoom(id);
    setSelected(null);
    setMode("map");
  }
  const localKey = "nakama:personal-operations:" + ownerKey;
  useEffect(() => {
    const setup = window.setTimeout(() => {
      if (!persist) {
        try {
          const saved = JSON.parse(localStorage.getItem(localKey) || "null");
          if (validHouse(saved)) setHouse(saved);
        } catch {}
      }
      hydrated.current = true;
      if (window.matchMedia("(max-width: 760px)").matches) setMode("tickets");
      setNow(Date.now());
    }, 0);
    const interval = window.setInterval(() => setNow(Date.now()), 30000);
    return () => {
      clearTimeout(setup);
      clearInterval(interval);
    };
  }, [localKey, persist]);
  useEffect(() => {
    if (!hydrated.current || !change.current) return;
    latest.current = house;
    const id = window.setTimeout(async () => {
      if (!persist) {
        try {
          localStorage.setItem(localKey, JSON.stringify(house));
          setSaveStatus("Saved on this device");
        } catch {
          setError("Could not save on this device");
        }
        return;
      }
      if (saving.current) return;
      saving.current = true;
      let submitted = latest.current;
      try {
        while (true) {
          setSaveStatus("Saving…");
          const result = await persist(submitted, rev.current);
          rev.current = result.revision;
          if (submitted === latest.current) break;
          submitted = latest.current;
        }
        setSaveStatus("Saved to database");
      } catch {
        setError("Save failed or this map changed elsewhere. Export your map before reloading.");
        setSaveStatus("Unsaved changes");
      } finally {
        saving.current = false;
      }
    }, 200);
    return () => clearTimeout(id);
  }, [house, localKey, persist]);
  function mutate(fn: (h: House) => House) {
    change.current = true;
    setHouse((h) => fn(h));
  }
  const [graphicsError, setGraphicsError] = useState("");
  useEffect(() => {
    if (mode !== "map" || !host.current || !sceneHouse.rooms.length) return;
    let dispose: (() => void) | undefined,
      abort = false;
    const el = host.current;
    import("./scene")
      .then(({ mountScene }) => {
        if (!abort)
          try {
            dispose = mountScene(
              el,
              sceneHouse,
              setSelected,
              selected,
              walls,
              view,
              furniture,
              alarms,
              pose,
            );
          } catch {
            setGraphicsError("3D unavailable in this browser. You can still use the ticket list.");
          }
      })
      .catch(() => setGraphicsError("Could not load the 3D model."));
    return () => {
      abort = true;
      dispose?.();
    };
  }, [sceneHouse, selected, view, walls, furniture, alarms, mode, dueSignature, pose]);
  const due = house.routines.filter((r) => isDue(r, house, now)),
    enabled = house.routines.filter((r) => r.enabled && !house.disabled.includes(r.group));
  const item = house.items.find((i) => i.id === selected),
    room = house.rooms.find((r) => r.id === item?.room),
    routines = house.routines.filter((r) => routineIncludes(r, selected));
  const currentRoom = house.rooms.find((r) => r.id === focusedRoom) ?? room;
  const roomTaskList = currentRoom
    ? house.routines.filter((t) =>
        house.items.some((i) => i.id === t.item && i.room === currentRoom.id),
      )
    : [];
  const roomDue = roomTaskList.filter((t) => isDue(t, house, now));
  const visibleDue = focusedRoom
    ? due.filter((t) => house.items.some((i) => i.id === t.item && i.room === focusedRoom))
    : due;
  function completeRoom(timestamp: number) {
    if (!currentRoom || !roomDue.length) return;
    const ids = new Set(roomDue.map((t) => t.id));
    setNow(timestamp);
    mutate((h) => ({
      ...h,
      routines: h.routines.map((t) =>
        ids.has(t.id) ? { ...t, last: new Date(timestamp).toISOString() } : t,
      ),
    }));
  }
  function changeRoutine(id: string, patch: Partial<Routine>) {
    mutate((h) => ({
      ...h,
      routines: h.routines.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
  }
  function complete(t: Routine, timestamp: number) {
    setNow(timestamp);
    changeRoutine(t.id, { last: new Date(timestamp).toISOString() });
  }
  function exportMap() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(house, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "home-map.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importMap(f?: File) {
    if (!f) return;
    try {
      if (f.size > 1000000) throw Error();
      const h: unknown = JSON.parse(await f.text());
      if (!validHouse(h)) throw Error();
      if (
        house.rooms.length &&
        !window.confirm("Replace the current house and routines with this file?")
      )
        return;
      mutate(() => h);
      setSelected(null);
      setFocusedRoom(null);
      setError("");
    } catch {
      setError("Invalid map file. Your existing map was not changed.");
    } finally {
      if (file.current) file.current.value = "";
    }
  }
  const fmt = (n: number) =>
    new Intl.DateTimeFormat("en-UY", {
      timeZone: "America/Montevideo",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      month: "short",
      day: "numeric",
    }).format(n);
  return (
    <section className="min-h-full grid content-start gap-3 bg-bg p-3 text-ink text-sm sm:p-5">
      <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <span className="text-xs tracking-widest font-bold text-solar">
            NAKAMA / PERSONAL OPERATIONS / HOUSEKEEPING
          </span>
          <h1 className="text-3xl font-bold">Home control room</h1>
          <p className="text-muted">Manage the house by room and object.</p>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <div className="rounded-lg border border-line bg-panel px-3 py-2 grid">
            <strong className="text-2xl">{house.rooms.length}</strong>
            <span className="text-xs text-muted">Zones</span>
          </div>
          <div className="rounded-lg border border-line bg-panel px-3 py-2 grid">
            <strong className="text-2xl">{enabled.length}</strong>
            <span className="text-xs text-muted">Active routines</span>
          </div>
          <div className="rounded-lg border border-line bg-panel px-3 py-2 grid text-solar">
            <strong className="text-2xl">{due.length}</strong>
            <span className="text-xs text-muted">Due</span>
          </div>
        </div>
      </header>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex gap-1">
          <Button
            variant={mode === "map" ? "primary" : "secondary"}
            aria-pressed={mode === "map"}
            onClick={() => setMode("map")}
          >
            3D house
          </Button>
          <Button
            variant={mode === "tickets" ? "primary" : "secondary"}
            aria-pressed={mode === "tickets"}
            onClick={() => setMode("tickets")}
          >
            Tickets · {due.length}
          </Button>
          <Button
            variant={mode === "calendar" ? "primary" : "secondary"}
            aria-pressed={mode === "calendar"}
            onClick={() => setMode("calendar")}
          >
            Calendar
          </Button>
        </div>
        <div className="flex items-center flex-wrap gap-2 text-xs text-muted">
          <Select
            aria-label="Focus room"
            value={focusedRoom ?? ""}
            onChange={(e) => focusRoom(e.target.value || null)}
          >
            <option value="">Whole house</option>
            {house.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
          <Input
            type="file"
            accept=".json,application/json"
            ref={file}
            hidden
            onChange={(e) => void importMap(e.target.files?.[0])}
          />
          <Button variant="secondary" onClick={() => file.current?.click()}>
            Import map
          </Button>
          <Button variant="secondary" onClick={exportMap} disabled={!house.rooms.length}>
            Export
          </Button>
          <span>{saveStatus || "Private workspace"}</span>
        </div>
      </div>
      {house.review && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-panel p-3">
          <b>Evening room review</b>
          <span>
            {house.review.time} ·{" "}
            {dueLabel(
              nextDue(
                {
                  id: "review",
                  item: "",
                  name: "Review",
                  group: "surfaces",
                  mode: "daily",
                  days: 1,
                  times: [house.review.time],
                  startDate: new Date(now - 3 * 3600000).toISOString().slice(0, 10),
                  last: house.review.last,
                  enabled: true,
                },
                now,
              ),
              now,
            )}
          </span>
          <Button
            variant="secondary"
            onClick={() => {
              setFocusedRoom(null);
              setMode("tickets");
            }}
          >
            Open room overview
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              mutate((h) =>
                h.review ? { ...h, review: { ...h.review, last: new Date().toISOString() } } : h,
              )
            }
          >
            Reviewed
          </Button>
          <Input
            aria-label="Evening review time"
            type="time"
            value={house.review.time}
            onChange={(e) => {
              if (e.target.value)
                mutate((h) =>
                  h.review ? { ...h, review: { ...h.review, time: e.target.value } } : h,
                );
            }}
          />
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-md border border-solar p-3 text-solar">
          {error}
        </div>
      )}
      {mode === "calendar" ? (
        <HabitCalendar
          house={house}
          now={now}
          groupLabels={groupLabels}
          onComplete={(id) => {
            if (id === null)
              mutate((h) =>
                h.review
                  ? { ...h, review: { ...h.review, last: new Date(readClock()).toISOString() } }
                  : h,
              );
            else {
              const t = house.routines.find((r) => r.id === id);
              if (t && isDue(t, house, now)) complete(t, readClock());
            }
          }}
          onInspect={(id) => {
            setFocusedRoom(null);
            setSelected(id);
            setMode("map");
          }}
        />
      ) : !house.rooms.length ? (
        <div className="rounded-lg border border-line bg-panel p-4">
          <h2 className="text-lg font-semibold">Start with your floor plan</h2>
          <p className="text-muted">
            Import a private home-map JSON to create the room model and routines. Nothing is shared
            with collaborators.
          </p>
          <Button variant="secondary" onClick={() => file.current?.click()}>
            Import map
          </Button>
        </div>
      ) : (
        <>
          <div
            className={
              "grid gap-3 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(300px,26%)] " +
              (mode === "tickets" ? "" : "")
            }
          >
            {mode === "map" ? (
              <div className="flex flex-col min-h-0 rounded-lg overflow-hidden border border-line bg-panel">
                <div className="flex flex-wrap items-center justify-between gap-2 p-2">
                  <div className="flex gap-1">
                    <Button
                      variant="secondary"
                      aria-pressed={view === "3d"}
                      onClick={() => setView("3d")}
                    >
                      Isometric
                    </Button>
                    <Button
                      variant="secondary"
                      aria-pressed={view === "top"}
                      onClick={() => setView("top")}
                    >
                      Top view
                    </Button>
                  </div>
                  <label className="grid gap-1 text-muted">
                    <Input
                      type="checkbox"
                      checked={walls}
                      onChange={(e) => setWalls(e.target.checked)}
                    />{" "}
                    Full walls
                  </label>
                  <label className="grid gap-1 text-muted">
                    <Input
                      type="checkbox"
                      checked={furniture}
                      onChange={(e) => setFurniture(e.target.checked)}
                    />{" "}
                    Furniture
                  </label>
                  <label className="grid gap-1 text-muted">
                    <Input
                      type="checkbox"
                      checked={alarms}
                      onChange={(e) => setAlarms(e.target.checked)}
                    />{" "}
                    Alarms
                  </label>
                </div>
                <div
                  className="relative min-h-80 h-[70vh] bg-panel overflow-hidden touch-none"
                  ref={host}
                />
                {graphicsError && (
                  <p className="rounded-md border border-solar p-3 text-solar">{graphicsError}</p>
                )}
                <div className="flex flex-wrap justify-between items-center gap-2 px-3 py-2 text-xs text-muted">
                  <span>
                    <i className="inline-block size-2 rounded-full bg-solar" /> Due marker
                  </span>
                  <span>Drag to orbit · Scroll to zoom · Click an item</span>
                  <span>Approximate step-based geometry</span>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-line bg-panel p-4">
                <h2 className="text-lg font-semibold">Action queue</h2>
                <p className="text-muted">
                  Only due, enabled routines appear here. Inspections and actual cleaning stay
                  separate.
                </p>
                {visibleDue.length === 0 ? (
                  <div className="rounded-lg border border-line bg-panel p-4">
                    You&apos;re up to date.
                  </div>
                ) : (
                  visibleDue.map((t) => {
                    const i = house.items.find((i) => i.id === t.item);
                    return (
                      <article
                        key={t.id}
                        className="flex items-center justify-between gap-3 border-b border-line py-3"
                      >
                        <div>
                          <b>{t.name}</b>
                          <small className="text-muted">
                            {house.rooms.find((r) => r.id === i?.room)?.name} · {i?.name}
                          </small>
                        </div>
                        <Button variant="secondary" onClick={() => complete(t, Date.now())}>
                          {t.mode === "check" ? "Checked" : "Done"}
                        </Button>
                      </article>
                    );
                  })
                )}
              </div>
            )}
            <aside
              className={
                "grid content-start gap-3 rounded-lg border border-line bg-panel p-3 max-h-[90dvh] overflow-auto " +
                (mode === "tickets" ? "hidden lg:grid" : "")
              }
            >
              <div className="border-b border-line pb-3">
                <span className="text-xs tracking-widest font-bold text-solar">INSPECTOR</span>
                <h2 className="text-lg font-semibold">{item?.name || "Choose an object"}</h2>
                <p className="text-muted">
                  {room?.name || "Select a floor, fixture, or surface in the map or list."}
                </p>
              </div>
              {currentRoom && (
                <div className="grid gap-2 rounded-lg border border-line p-3">
                  <h2 className="text-lg font-semibold">{currentRoom.name}</h2>
                  <p className="text-muted">
                    {roomDue.length} due ·{" "}
                    {
                      roomTaskList.filter((t) => t.enabled && !house.disabled.includes(t.group))
                        .length
                    }{" "}
                    active routines
                  </p>
                  <Button
                    variant="secondary"
                    onClick={() => focusRoom(focusedRoom ? null : currentRoom.id)}
                  >
                    {focusedRoom ? "Whole house" : "Focus this room"}
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={!roomDue.length}
                    onClick={() => completeRoom(readClock())}
                  >
                    Complete room · {roomDue.length} due
                  </Button>
                  <details open={!!focusedRoom}>
                    <summary className="cursor-pointer font-semibold py-2">All room chores</summary>
                    <div className="grid gap-1">
                      {roomTaskList.map((t) => (
                        <Button variant="secondary" key={t.id} onClick={() => setSelected(t.item)}>
                          {t.name} ·{" "}
                          {house.disabled.includes(t.group) || !t.enabled
                            ? "Off"
                            : dueLabel(nextDue(t, now), now)}
                        </Button>
                      ))}
                    </div>
                  </details>
                </div>
              )}
              {routines.map((t) => {
                const off = !t.enabled || house.disabled.includes(t.group),
                  deadline = nextDue(t, now);
                return (
                  <div className="grid gap-2 rounded-lg border border-line p-2.5" key={t.id}>
                    <div className="flex items-center justify-between gap-2">
                      <b>
                        {t.name}
                        {t.targets && t.targets.length > 1
                          ? " (" +
                            t.targets.length +
                            (t.group === "surfaces" ? " surfaces)" : " items)")
                          : ""}
                      </b>
                      <span
                        className={
                          !off && deadline <= now
                            ? "text-xs font-semibold text-solar rounded border border-solar px-2 py-1"
                            : "text-xs text-muted rounded border border-line px-2 py-1"
                        }
                      >
                        {off ? "Disabled" : dueLabel(deadline, now)}
                      </span>
                    </div>
                    <label className="flex! items-center gap-2 my-1.5">
                      <Input
                        type="checkbox"
                        checked={t.enabled}
                        onChange={(e) => changeRoutine(t.id, { enabled: e.target.checked })}
                      />{" "}
                      Enabled
                    </label>
                    <label className="grid gap-1 text-muted">
                      Schedule
                      <Select
                        value={t.mode}
                        onChange={(e) =>
                          changeRoutine(t.id, {
                            mode: e.target.value as Routine["mode"],
                            weekdays: t.weekdays ?? [2, 6],
                          })
                        }
                      >
                        <option value="interval">After completion</option>
                        <option value="daily">Daily</option>
                        <option value="weekly">Selected weekdays</option>
                        <option value="check">Condition check</option>
                      </Select>
                    </label>
                    {t.mode === "weekly" && (
                      <div className="grid grid-cols-4 gap-1">
                        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day, index) => (
                          <label key={day}>
                            <Input
                              type="checkbox"
                              checked={(t.weekdays ?? [2, 6]).includes(index)}
                              onChange={(e) => {
                                const days = t.weekdays ?? [2, 6];
                                const next = e.target.checked
                                  ? [...days, index]
                                  : days.filter((d) => d !== index);
                                if (next.length) changeRoutine(t.id, { weekdays: next });
                              }}
                            />
                            {day}
                          </label>
                        ))}
                      </div>
                    )}
                    {t.mode === "weekly" && (
                      <div className="grid gap-2">
                        <label className="grid gap-1 text-muted">
                          Every (weeks)
                          <Input
                            type="number"
                            min="1"
                            max="52"
                            value={t.everyWeeks ?? 1}
                            onChange={(e) => {
                              const n = Number(e.target.value);
                              if (Number.isInteger(n) && n >= 1 && n <= 52)
                                changeRoutine(t.id, {
                                  everyWeeks: n,
                                  startDate: t.startDate ?? new Date().toISOString().slice(0, 10),
                                });
                            }}
                          />
                        </label>
                        <label className="grid gap-1 text-muted">
                          First eligible date
                          <Input
                            type="date"
                            value={t.startDate ?? ""}
                            onChange={(e) =>
                              changeRoutine(t.id, { startDate: e.target.value || undefined })
                            }
                          />
                        </label>
                      </div>
                    )}
                    {t.mode === "interval" ? (
                      <label className="grid gap-1 text-muted">
                        Every (days)
                        <Input
                          type="number"
                          min=".25"
                          max="365"
                          step=".25"
                          value={t.days}
                          onChange={(e) => {
                            const n = Number(e.target.value);
                            if (n > 0 && n <= 365) changeRoutine(t.id, { days: n });
                          }}
                        />
                      </label>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {t.times.map((v, index) => (
                          <Input
                            aria-label={"Reminder time " + (index + 1)}
                            type="time"
                            key={index}
                            value={v}
                            onChange={(e) => {
                              if (e.target.value)
                                changeRoutine(t.id, {
                                  times: t.times.map((a, i) => (i === index ? e.target.value : a)),
                                });
                            }}
                          />
                        ))}
                        {t.times.length < 6 && (
                          <Button
                            variant="secondary"
                            onClick={() => changeRoutine(t.id, { times: [...t.times, "16:00"] })}
                          >
                            + Time
                          </Button>
                        )}
                      </div>
                    )}
                    <small className="text-muted">
                      {t.last ? "Last: " + fmt(Date.parse(t.last)) : "Not yet logged"} · Next:{" "}
                      {off ? "—" : fmt(deadline)}
                    </small>
                    <Button
                      variant="primary"
                      className="w-full font-semibold"
                      disabled={off}
                      onClick={() => complete(t, Date.now())}
                    >
                      {t.mode === "check" ? "Mark checked" : "Mark complete"}
                    </Button>
                  </div>
                );
              })}
              {item && !routines.length && (
                <p className="text-muted">No maintenance routine assigned to this item.</p>
              )}
              <details open={!selected}>
                <summary className="cursor-pointer font-semibold py-2">Rooms & objects</summary>
                {house.rooms.map((r) => (
                  <details
                    className="ml-1 border-t border-line"
                    key={r.id}
                    open={room?.id === r.id || undefined}
                  >
                    <summary className="cursor-pointer font-semibold py-2">
                      {r.name}{" "}
                      <small className="text-muted">
                        {
                          house.routines.filter(
                            (t) =>
                              house.items.some((i) => i.id === t.item && i.room === r.id) &&
                              isDue(t, house, now),
                          ).length
                        }{" "}
                        due
                      </small>
                    </summary>
                    {house.items
                      .filter((i) => i.room === r.id)
                      .map((i) => (
                        <Button
                          variant="secondary"
                          className="w-full justify-start! mt-1 text-left"
                          aria-pressed={selected === i.id}
                          key={i.id}
                          onClick={() => {
                            setSelected(i.id);
                            setMode("map");
                          }}
                        >
                          {i.name}
                        </Button>
                      ))}
                  </details>
                ))}
              </details>
              <details>
                <summary className="cursor-pointer font-semibold py-2">Chore groups</summary>
                {groups.map((g) => (
                  <label key={g} className="flex! items-center gap-2 my-1.5">
                    <Input
                      type="checkbox"
                      checked={!house.disabled.includes(g)}
                      onChange={(e) =>
                        mutate((h) => ({
                          ...h,
                          disabled: e.target.checked
                            ? h.disabled.filter((x) => x !== g)
                            : [...h.disabled, g],
                        }))
                      }
                    />
                    {groupLabels[g]}
                  </label>
                ))}
              </details>
              <details open={showLayout} onToggle={(e) => setShowLayout(e.currentTarget.open)}>
                <summary className="cursor-pointer font-semibold py-2">Adjust floor plan</summary>
                <p className="text-muted">
                  Dimensions in your steps. Furniture position is relative to the room.
                </p>
                {house.rooms.map((r) => (
                  <div key={r.id} className="grid grid-cols-2 gap-1.5 my-2">
                    <b>{r.name}</b>
                    {(["x", "z", "w", "d"] as const).map((k) => (
                      <label key={k}>
                        {{ x: "X", z: "Z", w: "Width", d: "Length" }[k]}
                        <Input
                          aria-label={r.name + " " + k}
                          type="number"
                          min={k === "w" || k === "d" ? 0.5 : -50}
                          max="50"
                          step=".25"
                          value={r[k]}
                          onChange={(e) => {
                            const n = Number(e.target.value);
                            if (
                              Number.isFinite(n) &&
                              Math.abs(n) < 50 &&
                              (k === "x" || k === "z" || n >= 0.5)
                            )
                              mutate((h) => ({
                                ...h,
                                rooms: h.rooms.map((x) => (x.id === r.id ? { ...x, [k]: n } : x)),
                                items: h.items.map((i) =>
                                  i.id === "floor-" + r.id
                                    ? {
                                        ...i,
                                        w: k === "w" ? n : i.w,
                                        d: k === "d" ? n : i.d,
                                        x: k === "w" ? n / 2 : i.x,
                                        z: k === "d" ? n / 2 : i.z,
                                      }
                                    : i,
                                ),
                              }));
                          }}
                        />
                      </label>
                    ))}
                  </div>
                ))}
              </details>
            </aside>
          </div>
        </>
      )}
    </section>
  );
}

import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyHouse,
  isDue,
  nextDue,
  validHouse,
  type House,
  type Routine,
} from "../src/features/personal-operations/model";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
const weekly: Routine = {
  id: "sweep",
  item: "floor-demo",
  name: "Sweep",
  group: "floors",
  mode: "weekly",
  weekdays: [2, 6],
  days: 3,
  times: ["09:00"],
  last: "2026-12-29T13:00:00Z",
  enabled: true,
};
const demo: House = {
  ...emptyHouse,
  rooms: [{ id: "demo", name: "Example", x: 0, z: 0, w: 4, d: 4, finish: "wood" }],
  items: [{ id: "floor-demo", room: "demo", name: "Floor", kind: "floor", x: 2, z: 2, w: 4, d: 4 }],
  routines: [weekly],
};
test("Tuesday and Saturday stays anchored after completion", () => {
  assert(validHouse(demo));
  assert.equal(nextDue(weekly, Date.parse("2026-12-30T12:00Z")), Date.parse("2027-01-02T12:00Z"));
  assert.equal(isDue(weekly, demo, Date.parse("2027-01-02T11:59Z")), false);
  assert.equal(isDue(weekly, demo, Date.parse("2027-01-02T12:00Z")), true);
  assert.equal(
    nextDue({ ...weekly, last: "2027-01-02T13:00:00Z" }, Date.parse("2027-01-02T13:00Z")),
    Date.parse("2027-01-05T12:00Z"),
  );
});
test("disabling a group suppresses tickets without losing schedule", () => {
  assert.equal(
    isDue(weekly, { ...demo, disabled: ["floors"] }, Date.parse("2027-01-02T14:00Z")),
    false,
  );
  assert.equal(isDue(weekly, demo, Date.parse("2027-01-02T14:00Z")), true);
});
test("invalid schedules and orphan objects are rejected", () => {
  assert.equal(validHouse({ ...demo, routines: [{ ...weekly, weekdays: [] }] }), false);
  assert.equal(validHouse({ ...demo, routines: [{ ...weekly, item: "missing" }] }), false);
});
test("owner rows are separate and optimistic revision rejects stale edits", async () => {
  const db = new PGlite();
  try {
    await db.exec(await readFile("migrations/042_personal_operations_home.sql", "utf8"));
    const q =
      "INSERT INTO personal_operations_home(owner_id,state,revision) SELECT $1,$2::jsonb,1 WHERE $3=0 OR EXISTS (SELECT 1 FROM personal_operations_home WHERE owner_id=$1) ON CONFLICT(owner_id) DO UPDATE SET state=EXCLUDED.state,revision=personal_operations_home.revision+1,updated_at=now() WHERE personal_operations_home.revision=$3 RETURNING revision";
    const state = JSON.stringify(demo);
    assert.equal((await db.query(q, ["a", state, 0])).rows.length, 1);
    assert.equal((await db.query(q, ["b", "{}", 0])).rows.length, 1);
    assert.equal((await db.query(q, ["a", state, 1])).rows.length, 1);
    assert.equal((await db.query(q, ["a", state, 1])).rows.length, 0);
    assert.equal(
      (
        await db.query<{ revision: number }>(
          "SELECT revision FROM personal_operations_home WHERE owner_id=$1",
          ["b"],
        )
      ).rows[0]?.revision,
      1,
    );
  } finally {
    await db.close();
  }
});
test("biweekly anchors do not generate pre-start occurrences", () => {
  const routine: Routine = {
    ...weekly,
    weekdays: [0],
    everyWeeks: 2,
    startDate: "2027-01-10",
    last: null,
  };
  assert.equal(nextDue(routine, Date.parse("2026-12-31T12:00Z")), Date.parse("2027-01-10T12:00Z"));
  assert.equal(
    nextDue({ ...routine, last: "2027-01-10T15:00:00Z" }, Date.parse("2027-01-11T12:00Z")),
    Date.parse("2027-01-24T12:00Z"),
  );
});

test("calendar shares weekly schedule anchors and disabled groups", async () => {
  const { calendarOccurrences } = await import("../src/features/personal-operations/model");
  const now = Date.parse("2026-12-31T13:00:00Z");
  const tasks = calendarOccurrences(demo, "2027-01-01", "2027-01-10", now);
  assert.deepEqual(
    tasks.map((t) => new Date(t.at).toISOString()),
    ["2027-01-02T12:00:00.000Z", "2027-01-05T12:00:00.000Z", "2027-01-09T12:00:00.000Z"],
  );
  assert.equal(
    calendarOccurrences({ ...demo, disabled: ["floors"] }, "2027-01-01", "2027-01-10", now).length,
    0,
  );
  const biweekly = { ...weekly, weekdays: [0], everyWeeks: 2, startDate: "2027-01-10", last: null };
  assert.deepEqual(
    calendarOccurrences({ ...demo, routines: [biweekly] }, "2027-01-01", "2027-02-01", now).map(
      (t) => new Date(t.at).toISOString(),
    ),
    ["2027-01-10T12:00:00.000Z", "2027-01-24T12:00:00.000Z"],
  );
});
test("daily reminders and last logged completion stay distinct", async () => {
  const { calendarOccurrences } = await import("../src/features/personal-operations/model");
  const routine: Routine = {
    ...weekly,
    mode: "daily",
    times: ["14:00", "19:00"],
    last: "2026-12-31T17:10:00Z",
  };
  const tasks = calendarOccurrences(
    { ...demo, routines: [routine] },
    "2026-12-31",
    "2027-01-01",
    Date.parse("2026-12-31T18:00:00Z"),
  );
  assert.deepEqual(
    tasks.map((t) => t.status),
    ["past", "recorded", "planned"],
  );
  assert.equal(tasks[2]?.at, Date.parse("2026-12-31T22:00:00Z"));
});
test("interval schedule shows one actionable overdue entry and projected future dates", async () => {
  const { calendarOccurrences } = await import("../src/features/personal-operations/model");
  const routine: Routine = { ...weekly, mode: "interval", days: 3, last: "2026-12-20T14:00:00Z" };
  const now = Date.parse("2026-12-31T18:00:00Z");
  const tasks = calendarOccurrences(
    { ...demo, routines: [routine] },
    "2026-12-31",
    "2027-01-10",
    now,
  );
  assert.equal(tasks[0]?.status, "due");
  assert.equal(tasks[0]?.at, now);
  assert(tasks.slice(1).every((t) => t.projected && t.status === "planned"));
});

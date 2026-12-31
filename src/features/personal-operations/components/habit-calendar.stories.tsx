import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { HabitCalendar } from "./habit-calendar";
import { emptyHouse, type House, type Group } from "../model";

const now = Date.parse("2027-01-01T18:00:00Z");
const sample: House = {
  ...emptyHouse,
  rooms: [{ id: "example", name: "Example room", x: 0, z: 0, w: 4, d: 4, finish: "wood" }],
  items: [
    { id: "example-floor", name: "Floor", room: "example", kind: "floor", x: 2, z: 2, w: 4, d: 4 },
  ],
  routines: [
    {
      id: "sample-sweep",
      item: "example-floor",
      name: "Sweep room",
      group: "floors",
      mode: "weekly",
      weekdays: [2, 5],
      days: 3,
      times: ["12:00"],
      last: "2026-12-29T16:00:00Z",
      enabled: true,
    },
  ],
  review: { time: "19:00", last: null },
};
const labels: Record<Group, string> = {
  floors: "Floors",
  surfaces: "Surfaces",
  bed: "Bed",
  bathroom: "Bathroom",
  dishes: "Dishes",
  laundry: "Laundry",
  food: "Food",
  plants: "Plants",
  windows: "Windows",
};
const meta = {
  title: "Personal Operations/Habit Calendar",
  component: HabitCalendar,
  args: {
    house: sample,
    now,
    groupLabels: labels,
    onComplete: () => {},
    onInspect: () => {},
  },
} satisfies Meta<typeof HabitCalendar>;
export default meta;
type Story = StoryObj<typeof meta>;
function InteractiveCalendar() {
  const [house, setHouse] = useState(sample);
  const [inspected, setInspected] = useState("");
  return (
    <>
      <HabitCalendar
        house={house}
        now={now}
        groupLabels={labels}
        onInspect={setInspected}
        onComplete={(id) =>
          setHouse((h) => ({
            ...h,
            routines: h.routines.map((r) =>
              r.id === id ? { ...r, last: new Date(now).toISOString() } : r,
            ),
          }))
        }
      />
      {inspected && <p role="status">Selected: {inspected}</p>}
    </>
  );
}
export const Interactive: Story = { render: () => <InteractiveCalendar /> };

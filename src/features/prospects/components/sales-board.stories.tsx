import type { Meta } from "@storybook/nextjs-vite";
import { useState } from "react";
import { SalesBoard } from "./sales-board";
import type { BusinessCard } from "../filters";
const business: BusinessCard = {
  id: "example",
  name: "Cooperativa de Investigación y Desarrollo de Herramientas Internacionales",
  status: "ready",
  revision: 1,
  assignee_name: "Example",
  city: "Montevideo",
  industry: "",
  called: false,
  latest_outcome: null,
  latest_call_note: null,
  latest_call_outcome: null,
  next_follow_up: null,
  open_todos: 0,
  image: null,
  mine: true,
  unassigned: false,
  on_board: true,
};
function Example() {
  const [card, setCard] = useState(business);
  return (
    <SalesBoard
      listing={{
        cards: [card],
        counts: { [card.status]: 1 },
      }}
      businessLink={(record) => <a href={`/prospects?business=${record.id}`}>{record.name}</a>}
      availableStages={["ready", "attempted_contact", "negotiating"]}
      onMove={async (record, status) => {
        if (status === "negotiating") return { error: "Unable to save. Please try again." };
        setCard({ ...record, status, revision: record.revision + 1 });
        return { success: "Saved." };
      }}
    />
  );
}
export default { title: "Features/Prospects/Mobile board" } satisfies Meta;
export const Lanes = { render: () => <Example /> };

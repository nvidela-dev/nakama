import type { Meta } from "@storybook/nextjs-vite";
import { useState } from "react";
import { CatalogueBrowser } from "./catalogue-browser";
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
    <CatalogueBrowser
      listing={{
        cards: [card],
        counts: { [card.status]: 1 },
        facets: { regions: [], cities: [], industries: [], services: [], owners: [] },
      }}
      query="view=board"
      page={1}
      owner
      availableStages={["ready", "attempted_contact", "negotiating"]}
      saveMove={async (cmd) => {
        if (cmd.type !== "stage" || cmd.status === "negotiating")
          return { error: "Unable to save. Please try again." };
        setCard({ ...card, status: cmd.status, revision: card.revision + 1 });
        return { success: "Saved" };
      }}
    />
  );
}
export default { title: "Features/Prospects/Mobile board" } satisfies Meta;
export const Lanes = { render: () => <Example /> };

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { WikiView } from "./wiki-view";

const meta = { title: "Features/Company Wiki", component: WikiView } satisfies Meta<
  typeof WikiView
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const PrivateWorkspace: Story = {
  args: {
    locale: "en",
    wiki: {
      updated: "2026-12-01",
      title: "Company operating handbook",
      summary:
        "Illustrative data only. A clear home for strategy, principles, and working decisions.",
      highlights: [
        { label: "First priority", text: "Validate a small offer" },
        { label: "Working style", text: "Evidence before expansion" },
        { label: "Scope", text: "Owner-only workspace" },
      ],
      sections: [
        {
          id: "direction",
          title: "Direction",
          intro: "Keep the goal clear enough to explain in one sentence.",
          rows: [
            { label: "Mission", text: "Make the first operating decision concrete." },
            { label: "Evidence", text: "Separate assumptions from verified outcomes." },
          ],
        },
        {
          id: "operating-loop",
          title: "Operating loop",
          intro: "Make the work repeatable by sequencing the decisions.",
          diagram: {
            title: "From hypothesis to decision",
            steps: [
              { label: "Understand", text: "Record the problem and possible customer." },
              { label: "Test", text: "Test one scoped assumption at a time." },
              { label: "Review", text: "Decide whether to continue, change, or stop." },
            ],
          },
          rows: [{ label: "Weekly review", text: "Record what changed and what prompted it." }],
        },
      ],
    },
  },
};

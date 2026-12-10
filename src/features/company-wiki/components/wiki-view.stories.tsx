import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { WikiView } from "./wiki-view";

const meta = { title: "Features/Company Wiki", component: WikiView } satisfies Meta<
  typeof WikiView
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const PrivateWorkspace = {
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
          id: "portfolio",
          title: "Portfolio",
          intro: "Give each branch a distinct role.",
          rows: [
            {
              label: "Services · first",
              text: "Validate a small offer and collect customer feedback.",
            },
            { label: "Games · research", text: "Test demand before spending on production." },
            { label: "Mobile apps · research", text: "Confirm a real problem before building." },
            { label: "Other ventures · optional", text: "Compare evidence and downside." },
          ],
        },
        {
          id: "cash",
          title: "Cash rules",
          intro: "Reinvest only what the business can afford.",
          diagram: {
            title: "Profit to experiments",
            steps: [
              { label: "Collect", text: "Count cash received." },
              { label: "Set aside", text: "Cover obligations." },
              { label: "Protect", text: "Keep a reserve." },
              { label: "Reinvest", text: "Fund a small test." },
            ],
          },
          rows: [{ label: "Reserve", text: "Decide what to retain." }],
        },
        {
          id: "rhythm",
          title: "Operating rhythm",
          intro: "Plan around decision points, not arbitrary activity.",
          rows: [
            {
              label: "Milestone snapshot · Jan 1",
              text: "Discovery: Jan 4 target. Planning: Jan 13 target. Launch readiness: Feb 1 target. These are not completion dates.",
            },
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
} satisfies Story;

export const WithoutMilestoneTimeline: Story = {
  args: {
    ...PrivateWorkspace.args,
    wiki: {
      ...PrivateWorkspace.args.wiki,
      sections: PrivateWorkspace.args.wiki.sections.filter(({ id }) => id !== "rhythm"),
    },
  },
};

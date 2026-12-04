import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { activeBoardStages, jobStages } from "@/features/jobs/model";
import { salesStages, statusLabel } from "@/features/prospects/model";
import { HomeDigest } from "./home-digest";

const meta = { title: "Features/Shell/Home digest", component: HomeDigest } satisfies Meta<
  typeof HomeDigest
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Recent: Story = {
  args: {
    locale: "es",
    metrics: {
      explorations: { active: 3, withFlow: 2, withoutFlow: 1, parked: 1, finished: 2 },
      jobs: {
        active: 2,
        foundThisWeek: 14,
        stages: activeBoardStages(true, false).map((stage) => ({
          stage,
          label: jobStages[stage],
          count: stage === "interview" ? 2 : 0,
        })),
      },
      consultancy: {
        active: 1,
        foundThisWeek: 0,
        stages: salesStages
          .filter((stage) => stage !== "deal" && stage !== "rejected")
          .map((stage) => ({
            stage,
            label: statusLabel[stage],
            count: stage === "assess_fit" ? 1 : 0,
          })),
      },
    },
    activity: [
      {
        id: "jobs:1",
        source: "jobs",
        title: "Long job title " + "TextoSinSeparación".repeat(20),
        action: "Interview logged",
        href: "/jobs?role=example",
        occurredAt: "2026-11-24T18:00:00.000Z",
      },
      {
        id: "consultancy:2",
        source: "consultancy",
        title: "Example business",
        action: "changed from {from} to {to}",
        actionValues: { from: "Ready to call", to: "Negotiating" },
        href: "/prospects?business=example",
        occurredAt: "2026-11-24T17:00:00.000Z",
      },
      {
        id: "explorations:3",
        source: "explorations",
        title: "Example exploration",
        action: "Answer saved",
        href: "/projects/example",
        occurredAt: "2026-11-23T16:00:00.000Z",
      },
    ],
  },
};
export const Empty: Story = {
  args: {
    locale: "en",
    activity: [],
    metrics: {
      explorations: { active: 0, withFlow: 0, withoutFlow: 0, parked: 0, finished: 0 },
      jobs: null,
      consultancy: null,
    },
  },
};

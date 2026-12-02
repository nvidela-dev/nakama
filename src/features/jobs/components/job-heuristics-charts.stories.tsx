import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { JobHeuristicsCharts } from "./job-heuristics-charts";
import type { JobHeuristicsWeek } from "../heuristics-model";

const observed: JobHeuristicsWeek[] = [
  {
    week: "2026-10-05",
    total: 3,
    roles: { frontend: 1, backend: 1, fullstack: 0, other: 1 },
    matched: 16.5,
    scored: 2,
    techUsable: 2,
    technology: { typescript: 1, react: 2 },
    coverage: "complete",
  },
  {
    week: "2026-10-12",
    total: 0,
    roles: { frontend: 0, backend: 0, fullstack: 0, other: 0 },
    matched: null,
    scored: 0,
    techUsable: 0,
    technology: {},
    coverage: "partial",
  },
  {
    week: "2026-10-19",
    total: null,
    roles: { frontend: 0, backend: 0, fullstack: 0, other: 0 },
    matched: null,
    scored: 0,
    techUsable: 0,
    technology: {},
    coverage: "unavailable",
  },
  {
    week: "2026-10-26",
    total: 4,
    roles: { frontend: 0, backend: 1, fullstack: 2, other: 1 },
    matched: 0,
    scored: 3,
    techUsable: 3,
    technology: { typescript: 3, react: 2 },
    coverage: "complete",
  },
  {
    week: "2026-11-02",
    total: 2,
    roles: { frontend: 2, backend: 0, fullstack: 0, other: 0 },
    matched: 75,
    scored: 1,
    techUsable: 1,
    technology: { typescript: 1 },
    coverage: "unknown",
  },
  {
    week: "2026-11-09",
    total: 1,
    roles: { frontend: 0, backend: 0, fullstack: 1, other: 0 },
    matched: 100,
    scored: 1,
    techUsable: 1,
    technology: { typescript: 1, react: 1 },
    coverage: "partial",
  },
];

const meta = {
  title: "Jobs/Job heuristics charts",
  component: JobHeuristicsCharts,
  args: {
    weeks: observed,
    technologies: [
      { id: "typescript", label: "TypeScript", category: "language" },
      { id: "react", label: "React", category: "framework" },
    ],
  },
} satisfies Meta<typeof JobHeuristicsCharts>;

export default meta;
export const Weekly: StoryObj<typeof meta> = {};
export const Spanish: StoryObj<typeof meta> = { args: { locale: "es" } };
export const Empty: StoryObj<typeof meta> = { args: { weeks: [], technologies: [] } };

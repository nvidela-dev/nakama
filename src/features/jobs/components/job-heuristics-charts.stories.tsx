import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { JobHeuristicsCharts } from "./job-heuristics-charts";
import type { JobHeuristicsDay } from "../heuristics-model";

const observed: JobHeuristicsDay[] = [
  {
    date: "2026-11-02",
    duplicateSightings: 2,
    total: 3,
    roles: { frontend: 1, backend: 1, fullstack: 0, other: 1 },
    matched: 16.5,
    scored: 2,
    techUsable: 2,
    technology: { typescript: 1, react: 2 },
    coverage: "complete",
  },
  {
    date: "2026-11-03",
    duplicateSightings: 0,
    total: 0,
    roles: { frontend: 0, backend: 0, fullstack: 0, other: 0 },
    matched: null,
    scored: 0,
    techUsable: 0,
    technology: {},
    coverage: "partial",
  },
  {
    date: "2026-11-04",
    duplicateSightings: null,
    total: null,
    roles: { frontend: 0, backend: 0, fullstack: 0, other: 0 },
    matched: null,
    scored: 0,
    techUsable: 0,
    technology: {},
    coverage: "unavailable",
  },
  {
    date: "2026-11-05",
    duplicateSightings: 3,
    total: 4,
    roles: { frontend: 0, backend: 1, fullstack: 2, other: 1 },
    matched: 0,
    scored: 3,
    techUsable: 3,
    technology: { typescript: 3, react: 2 },
    coverage: "complete",
  },
  {
    date: "2026-11-06",
    duplicateSightings: null,
    total: 2,
    roles: { frontend: 2, backend: 0, fullstack: 0, other: 0 },
    matched: 75,
    scored: 1,
    techUsable: 1,
    technology: { typescript: 1 },
    coverage: "unknown",
  },
  {
    date: "2026-11-07",
    duplicateSightings: 4,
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
    days: observed,
    technologies: [
      { id: "typescript", label: "TypeScript", category: "language" },
      { id: "react", label: "React", category: "framework" },
    ],
  },
} satisfies Meta<typeof JobHeuristicsCharts>;

export default meta;
export const Daily: StoryObj<typeof meta> = {};
export const Spanish: StoryObj<typeof meta> = { args: { locale: "es" } };
export const Empty: StoryObj<typeof meta> = { args: { days: [], technologies: [] } };

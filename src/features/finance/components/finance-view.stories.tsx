import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { FinanceReport } from "../model";
import { FinanceView } from "./finance-view";

const meta = { title: "Features/Finance/Reports", component: FinanceView } satisfies Meta<
  typeof FinanceView
>;
export default meta;
type Story = StoryObj<typeof meta>;
const report: FinanceReport = {
  header: {
    kind: "weekly",
    period_start: "2024-02-26",
    period_end: "2024-03-04",
    data_cutoff: "2024-03-04",
    source_state: "stale",
    source_checked_at: new Date("2024-03-02T09:20:00Z"),
    generated_at: new Date("2024-03-04T12:00:00Z"),
    last_publication: new Date("2024-03-04T12:00:00Z"),
    taxonomy_version: "0".repeat(64),
    classification_version: "sample",
    id: "sample",
    revision: 2,
    previous_id: "previous",
    next_revision: null,
    older_period: "older",
    newer_period: null,
  },
  categories: ["Workshop", "Materials", "Equipment", "Classes", "Unused / sample"].map(
    (name, i) => ({
      category_id: String(i),
      display_name: name,
      legacy_key: name,
      lifecycle_state: "unknown",
      budget_parent_category_id: i === 1 ? "0" : null,
      parent_category_id: null,
    }),
  ),
  currencies: [
    { currency: "USD", purchases: "150" },
    { currency: "UYU", purchases: "2400" },
  ],
  details: [
    { currency: "USD", category_id: "2", purchases: "90" },
    { currency: "USD", category_id: "3", purchases: "60" },
    { currency: "UYU", category_id: "1", purchases: "1800" },
    { currency: "UYU", category_id: "0", purchases: "600" },
  ],
  budgets: [
    {
      currency: "UYU",
      category_id: "0",
      basis: "payday",
      starts_at: new Date("2024-02-21T11:00:00Z"),
      ends_at: null,
      limit_amount: "3500",
      used: "2900",
    },
  ],
};
export const Weekly: Story = { args: { kind: "weekly", locale: "en", catalogue: false, report } };
export const Categories: Story = { args: { ...Weekly.args, locale: "es", catalogue: true } };
export const Empty: Story = { args: { ...Weekly.args, kind: "monthly", report: null } };

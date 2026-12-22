import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { History, HistoryDay } from "../model";
import { shift } from "../history";
import { HistoryExplorer } from "./history-explorer";

const meta = {
  title: "Features/Finance/History",
  component: HistoryExplorer,
  parameters: { layout: "fullscreen", controls: { disable: true } },
} satisfies Meta<typeof HistoryExplorer>;
export default meta;
type Story = StoryObj<typeof meta>;

// Entirely synthetic, including the reference quotes. Never load publisher data into Storybook.
const labels = [
  "Market",
  "Transport",
  "Dining",
  "Subscriptions",
  "Equipment",
  "Events",
  "Travel",
  "Supplies",
].map((name, key) => ({ key, name }));
const history: History = { labels, days: [], rates: [] };
for (let i = 0; i < 1461; i++) {
  const date = shift("2024-09-30", i - 1460);
  const day = new Date(date).getUTCDay();
  const value = (seed: number) => Math.abs(Math.sin(i * 37.1 + seed * 7.1) * 578.83) % 1;
  const amounts = [
    350 + 1200 * value(1),
    240 * value(2),
    day === 5 || day === 6 ? 1250 * value(3) : 155 * value(3),
    i % 7 === 0 ? 590 : 0,
    i % 9 === 1 ? 1920 : 0,
    i % 6 === 4 ? 1300 : 0,
    i % 13 === 0 ? 2540 : 0,
    i % 5 === 1 ? 680 : 0,
  ];
  const categories: [number, string][] =
    i % 27 === 0
      ? []
      : amounts.flatMap((a, k) => (a > 0 ? [[k, a.toFixed(2)] as [number, string]] : []));
  const totals: HistoryDay["totals"] = [
    { currency: "UYU", categories },
    { currency: "USD", categories: i % 4 === 0 ? [[3, "9.99"]] : [] },
  ];
  history.days.push({ date, revision: i % 13 === 5 ? 2 : 1, totals });
  if (day !== 0 && day !== 6)
    history.rates.push({ date, rate: (40 + Math.sin(i / 80) * 1.5 + value(7) / 10).toFixed(6) });
}
export const Explorer: Story = { args: { data: history } };
export const Gaps: Story = {
  args: {
    data: { ...history, days: history.days.filter((d) => d.date !== "2024-09-04"), rates: [] },
  },
};
export const Empty: Story = { args: { data: { labels: [], days: [], rates: [] } } };

export const Stacked: Story = { args: { data: history, initialView: "stack" } };
export const Isometric: Story = { args: { data: history, initialView: "iso" } };

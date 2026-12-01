import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { RegisterLoading } from "./register-loading";

const meta = {
  title: "UI/Register loading",
  component: RegisterLoading,
  args: { register: "explorations", title: "Explorations", label: "Loading…", t: (text) => text },
} satisfies Meta<typeof RegisterLoading>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Explorations: Story = {};
export const Consultancy: Story = { args: { register: "consultancy", title: "Consultancy" } };
export const Jobs: Story = { args: { register: "jobs", title: "Job Search" } };

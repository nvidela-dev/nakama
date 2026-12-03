import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { WorkspaceToolbar } from "../navigation/workspace-toolbar";
import { useT } from "../i18n/provider";
import { Input, Select } from "./controls";
import { WorkspaceFilterField, WorkspaceFilterSearch } from "./workspace-filters";

function Filters() {
  const t = useT();
  return (
    <WorkspaceToolbar
      label={t("Job actions")}
      action="/jobs"
      applyLabel={t("Apply filters")}
      views={null}
    >
      <input type="hidden" name="view" value="board" />
      <WorkspaceFilterSearch label={t("Search roles")} name="q" />
      {(
        [
          ["found", "Found"],
          ["source", "Source"],
          ["availability", "Availability"],
          ["employer", "Employer type"],
          ["startup", "Startup"],
        ] as const
      ).map(([name, label]) => (
        <WorkspaceFilterField key={name} label={t(label)} width="standard">
          <Select name={name}>
            <option value="">{t("All")}</option>
          </Select>
        </WorkspaceFilterField>
      ))}
      <WorkspaceFilterField label={t("Contract terms")} width="standard">
        <Input name="contract" />
      </WorkspaceFilterField>
    </WorkspaceToolbar>
  );
}

const meta = { title: "UI/Workspace filters", component: Filters } satisfies Meta<typeof Filters>;
export default meta;
export const Jobs: StoryObj<typeof meta> = {};

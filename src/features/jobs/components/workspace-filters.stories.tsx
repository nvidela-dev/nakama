import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { jobSearchTypography } from "@/features/jobs/heuristics-layout";
import { WorkspaceMoreFilters } from "@/shared/ui/workspace-more-filters";
import { WorkspaceToolbar } from "@/shared/navigation/workspace-toolbar";
import { useT } from "@/shared/i18n/provider";
import { Input, Select } from "@/shared/ui/controls";
import { WorkspaceFilterField, WorkspaceFilterSearch } from "@/shared/ui/workspace-filters";

function Filters() {
  const t = useT();
  return (
    <div className={jobSearchTypography}>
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
          ] as const
        ).map(([name, label]) => (
          <WorkspaceFilterField key={name} label={t(label)} width="standard">
            <Select name={name}>
              <option value="">{t("All")}</option>
            </Select>
          </WorkspaceFilterField>
        ))}
        <WorkspaceMoreFilters
          label={t("More filters")}
          applyLabel={t("Apply filters")}
          activeCount={0}
          activeDescription=""
        >
          <WorkspaceFilterField label={t("Contract terms")} width="standard">
            <Input name="contract" />
          </WorkspaceFilterField>
        </WorkspaceMoreFilters>
      </WorkspaceToolbar>
    </div>
  );
}

const meta = { title: "Features/Jobs/Workspace filters", component: Filters } satisfies Meta<
  typeof Filters
>;
export default meta;
export const Jobs: StoryObj<typeof meta> = {};

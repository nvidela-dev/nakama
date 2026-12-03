import type { Meta } from "@storybook/nextjs-vite";
import { MobileLeads } from "./mobile-leads";
import { BoardHand } from "@/shared/ui/board-hand";
import { useT } from "@/shared/i18n/provider";
function Example() {
  const t = useT();
  return (
    <MobileLeads
      rows={[
        {
          id: "example",
          title: "Senior engineer for international research infrastructure and accessibility",
          company: "Cooperativa de Investigación y Desarrollo de Herramientas Internacionales",
          stage: "pursuing",
          found_on: "2026-11-01",
        },
      ]}
      renderBoardEntry={(role) => (
        <BoardHand selected={role.stage !== null} addAction={async () => ({})} />
      )}
      postingDates={new Map([["example", "2026-10-30"]])}
      matches={new Map()}
      sort="date"
      direction="desc"
      today="2026-11-28"
      t={t}
      path={(changes) => "/jobs?" + new URLSearchParams({ q: "research", ...changes }).toString()}
    />
  );
}
export default { title: "Features/Jobs/Mobile leads" } satisfies Meta;
export const LongTitle = { render: () => <Example /> };

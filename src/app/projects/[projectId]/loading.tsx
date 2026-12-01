import { workspaceRegisterLayout } from "@/shared/ui/workspace-table";
import { LoadingState } from "@/shared/ui/loading-state";
import { getT } from "@/shared/i18n/server";
export default async function Loading() {
  const t = await getT();
  return (
    <main id="main" className={workspaceRegisterLayout}>
      <LoadingState label={t("Loading…")} variant="workspace" lines={3} />
    </main>
  );
}

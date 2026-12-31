import { notFound } from "next/navigation";
import { currentAdmittedActor, currentIsAdmin } from "@/features/access/server/auth";
import { HomeMap } from "@/features/personal-operations/components/home-map";
import { readHouse, saveHouse } from "@/features/personal-operations/server/owner";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Personal Operations" };
export default async function PersonalOperationsPage() {
  const actor = await currentAdmittedActor();
  if (!actor || !(await currentIsAdmin())) notFound();
  const row = await readHouse();
  return (
    <HomeMap
      initial={row.house}
      initialRevision={row.revision}
      initialNow={row.now}
      ownerKey={actor.userId}
      persist={saveHouse}
    />
  );
}

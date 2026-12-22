import { notFound } from "next/navigation";
import { FinanceView } from "@/features/finance/components/finance-view";
import { HistoryExplorer } from "@/features/finance/components/history-explorer";
import { ownerHistory, ownerReport } from "@/features/finance/server/owner";
import { id, reportPeriod } from "@/features/finance/schemas";
import { getLocale } from "@/shared/i18n/server";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  if (!query.kind && !query.report && !query.view)
    return <HistoryExplorer data={await ownerHistory()} />;
  const kind = reportPeriod.safeParse(query.kind ?? "weekly");
  const requested = id.optional().safeParse(query.report);
  if (!kind.success || !requested.success) notFound();
  const report = await ownerReport(kind.data, requested.data);
  if (requested.data && !report) notFound();
  return (
    <FinanceView
      locale={await getLocale()}
      kind={kind.data}
      report={report}
      catalogue={query.view === "categories"}
    />
  );
}

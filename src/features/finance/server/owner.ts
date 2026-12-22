import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { currentAdmittedActor } from "@/features/access/server/auth";
import { database } from "@/server/database/db";
import type { FinancePeriod } from "@/shared/contracts/database.generated";
import { readHistory } from "./history";
import { isFinanceOwner, readReport } from "./read";

export const canViewFinance = cache(async () => {
  const owner = process.env.FINANCE_OWNER_USER_ID;
  if (!owner || !process.env.FINANCE_DATABASE_URL) return false;
  return isFinanceOwner(await currentAdmittedActor(), owner);
});

export async function ownerReport(kind: FinancePeriod, reportId?: string) {
  if (!(await canViewFinance())) notFound();
  return readReport(
    () => database("finance"),
    await currentAdmittedActor(),
    process.env.FINANCE_OWNER_USER_ID,
    kind,
    reportId,
  );
}

export async function ownerHistory() {
  if (!(await canViewFinance())) notFound();
  const history = await readHistory(
    () => database("finance"),
    await currentAdmittedActor(),
    process.env.FINANCE_OWNER_USER_ID,
  );
  if (!history) notFound();
  return history;
}

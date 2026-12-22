import "server-only";
import { after } from "next/server";
import { quoteMonths, syncRates } from "./rates";
import { telemetry } from "@/server/observability/observability";
import { database } from "@/server/database/db";
import { publicationRequest } from "./publisher";

export function financePublication(request: Request, receiptId?: string) {
  return publicationRequest(
    request,
    {
      owner: process.env.FINANCE_OWNER_USER_ID,
      credentialHash: process.env.FINANCE_PUBLISHER_SHA256,
      taxonomyHash: process.env.FINANCE_TAXONOMY_SHA256,
      connect: () => database("finance"),
      onDailyPublication(dates) {
        // Public rates are independent of the receipt. Outages must never roll back accepted data.
        after(async () => {
          try {
            const missed = await syncRates(database("finance"), quoteMonths(dates));
            if (missed)
              telemetry.diagnostic({
                family: "dependency",
                code: "DEPENDENCY_UNAVAILABLE",
                provider: "bcu",
                operation: "quotes.month",
              });
          } catch (error) {
            telemetry.reportError(error);
          }
        });
      },
    },
    receiptId,
  );
}

import type { Actor } from "@/shared/contracts/actor";
import type { FinancePeriod } from "@/shared/contracts/database.generated";
import type { Database } from "@/server/database/database";
import { queryRows } from "@/server/database/query";
import { budgetRow, currencyRow, detailRow, reportHeader, type FinanceReport } from "../model";
import { category, id } from "../schemas";

export function isFinanceOwner(admitted: Actor | null, owner: string | undefined) {
  return Boolean(owner?.trim() && admitted?.userId === owner);
}

// The caller must supply Nakama's currently admitted actor. No email or app-admin fallback.
export async function readReport(
  connect: () => Database,
  admitted: Actor | null,
  owner: string | undefined,
  kind: FinancePeriod,
  reportId?: string,
): Promise<FinanceReport | null> {
  if (
    !isFinanceOwner(admitted, owner) ||
    (reportId !== undefined && !id.safeParse(reportId).success)
  )
    return null;
  const db = connect();
  // Once selected, each immutable child lookup is pinned to this exact revision and owner.
  const [header] = await queryRows(
    db,
    reportHeader,
    `
    SELECT r.id,r.kind,r.period_start::text,r.period_end::text,r.data_cutoff::text,r.generated_at,
      r.source_state,r.taxonomy_version,r.classification_version,r.revision,r.previous_id,
      latest.source_checked_at,latest.persisted_at AS last_publication,
      (SELECT id FROM nakama_finance.reports n WHERE n.owner_id=r.owner_id AND n.kind=r.kind
        AND n.period_start=r.period_start AND n.revision=r.revision+1) AS next_revision,
      (SELECT id FROM nakama_finance.reports n WHERE n.owner_id=r.owner_id AND n.kind=r.kind
        AND n.period_start<r.period_start ORDER BY n.period_start DESC,n.revision DESC LIMIT 1) AS older_period,
      (SELECT id FROM nakama_finance.reports n WHERE n.owner_id=r.owner_id AND n.kind=r.kind
        AND n.period_start>r.period_start ORDER BY n.period_start,n.revision DESC LIMIT 1) AS newer_period
    FROM nakama_finance.reports r
    JOIN LATERAL (
      SELECT p.persisted_at,pr.source_checked_at FROM nakama_finance.publication_reports pr
      JOIN nakama_finance.publications p USING(owner_id,publication_id)
      WHERE pr.owner_id=r.owner_id AND pr.report_id=r.id
      ORDER BY p.generated_at DESC,p.persisted_at DESC LIMIT 1
    ) latest ON true
    WHERE r.owner_id=$1 AND r.kind=$2 AND ($3::uuid IS NULL OR r.id=$3)
    ORDER BY r.period_start DESC,r.revision DESC LIMIT 1
  `,
    [owner, kind, reportId ?? null],
  );
  if (!header) return null;
  const key = [owner, header.id];
  const [categories, currencies, details, budgets] = await Promise.all([
    queryRows(
      db,
      category,
      `SELECT category_id,legacy_key,display_name,lifecycle_state,
      parent_category_id,budget_parent_category_id FROM nakama_finance.categories
      WHERE owner_id=$1 AND version=$2 ORDER BY display_name,category_id`,
      [owner, header.taxonomy_version],
    ),
    queryRows(
      db,
      currencyRow,
      `SELECT currency,purchases::text FROM nakama_finance.currency_totals
      WHERE owner_id=$1 AND report_id=$2 ORDER BY currency`,
      key,
    ),
    queryRows(
      db,
      detailRow,
      `SELECT currency,category_id,purchases::text FROM nakama_finance.category_totals
      WHERE owner_id=$1 AND report_id=$2 ORDER BY currency,category_totals.purchases DESC,category_id`,
      key,
    ),
    queryRows(
      db,
      budgetRow,
      `SELECT currency,category_id,basis,starts_at,ends_at,limit_amount::text,used::text
      FROM nakama_finance.budgets WHERE owner_id=$1 AND report_id=$2 ORDER BY currency,category_id`,
      key,
    ),
  ]);
  return { header, categories, currencies, details, budgets };
}

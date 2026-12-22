import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { Database, Queryable } from "@/server/database/database";
import { queryRows, required } from "@/server/database/query";
import { ProjectError } from "@/shared/contracts/errors";
import { digest, id, period, type Publication } from "../schemas";

export class PublicationConflict extends ProjectError {
  override readonly diagnosticCategory = "conflict";
}

export function fingerprint(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

const receiptItem = z.object({
  report_id: id,
  kind: period,
  period_start: z.iso.date(),
  period_end: z.iso.date(),
  revision: z.int().positive(),
  content_hash: digest,
});

export async function receipt(tx: Queryable, owner: string, publicationId: string) {
  const [row] = await queryRows(
    tx,
    z.object({
      publication_id: id,
      taxonomy_version: digest,
      persisted_at: z.date(),
    }),
    `SELECT publication_id,taxonomy_version,persisted_at FROM nakama_finance.publications
    WHERE owner_id=$1 AND publication_id=$2`,
    [owner, publicationId],
  );
  if (!row) return null;
  const reports = await queryRows(
    tx,
    receiptItem,
    `
    SELECT r.id AS report_id, r.kind, r.period_start::text, r.period_end::text,
      r.revision, r.content_hash
    FROM nakama_finance.publication_reports p
    JOIN nakama_finance.reports r ON r.owner_id=p.owner_id AND r.id=p.report_id
    WHERE p.owner_id=$1 AND p.publication_id=$2 ORDER BY r.kind,r.period_start
  `,
    [owner, publicationId],
  );
  return { ...row, reports };
}

// Bound network round trips per publication, even for a full year of daily totals.
async function saveRevisions(tx: Queryable, owner: string, batch: Publication, version: string) {
  const keys = batch.reports.map(({ kind, period_start }) => ({ kind, period_start }));
  const heads = await queryRows(
    tx,
    z.object({
      id,
      kind: period,
      period_start: z.iso.date(),
      revision: z.int().positive(),
      content_hash: digest,
      data_cutoff: z.iso.date(),
      generated_at: z.date(),
    }),
    `SELECT r.id,r.kind,r.period_start::text,r.revision,r.content_hash,r.data_cutoff::text,
    (SELECT max(p.generated_at) FROM nakama_finance.publication_reports pr
      JOIN nakama_finance.publications p USING(owner_id,publication_id)
      WHERE pr.owner_id=r.owner_id AND pr.report_id=r.id) AS generated_at
    FROM jsonb_to_recordset($2) AS k(kind nakama_finance.finance_period,period_start date)
    CROSS JOIN LATERAL (SELECT * FROM nakama_finance.reports
      WHERE owner_id=$1 AND kind=k.kind AND period_start=k.period_start
      ORDER BY revision DESC LIMIT 1) r`,
    [owner, JSON.stringify(keys)],
  );
  const current = new Map(heads.map((row) => [row.kind + row.period_start, row]));
  const links: { report_id: string; source_checked_at: string | null }[] = [];
  const changed = batch.reports.flatMap((report) => {
    const head = current.get(report.kind + report.period_start);
    // Source checks can advance without a new spending revision.
    const { previous_id, source_checked_at, ...snapshot } = report;
    const hash = fingerprint([
      batch.schema_version,
      version,
      batch.classification_version,
      snapshot,
    ]);
    if (
      head &&
      (report.data_cutoff < head.data_cutoff ||
        Date.parse(batch.generated_at) < head.generated_at.getTime())
    )
      throw new PublicationConflict();
    if (head?.content_hash === hash) {
      links.push({ report_id: head.id, source_checked_at });
      return [];
    }
    if ((head?.id ?? null) !== previous_id) throw new PublicationConflict();
    const report_id = randomUUID();
    links.push({ report_id, source_checked_at });
    return [
      {
        ...snapshot,
        report_id,
        content_hash: hash,
        previous_id,
        revision: (head?.revision ?? 0) + 1,
      },
    ];
  });
  if (changed.length) {
    const rows = JSON.stringify(changed);
    await tx.query(
      `INSERT INTO nakama_finance.reports
      (owner_id,id,kind,period_start,period_end,timezone,data_cutoff,generated_at,
      source_state,taxonomy_version,classification_version,content_hash,revision,previous_id)
      SELECT $1,report_id,kind,period_start,period_end,timezone,data_cutoff,$2,
        source_state,$3,$4,content_hash,revision,previous_id
      FROM jsonb_to_recordset($5) AS r(report_id uuid,kind nakama_finance.finance_period,
        period_start date,period_end date,timezone text,data_cutoff date,source_state text,
        content_hash text,revision int,previous_id uuid)`,
      [owner, batch.generated_at, version, batch.classification_version, rows],
    );
    const currencies = `FROM jsonb_to_recordset($2) AS r(report_id uuid,currencies jsonb)
      CROSS JOIN LATERAL jsonb_to_recordset(r.currencies) AS c(currency text,purchases numeric,categories jsonb)`;
    await tx.query(
      `INSERT INTO nakama_finance.currency_totals(owner_id,report_id,currency,purchases)
      SELECT $1,r.report_id,c.currency,c.purchases ${currencies}`,
      [owner, rows],
    );
    await tx.query(
      `INSERT INTO nakama_finance.category_totals
      (owner_id,report_id,taxonomy_version,currency,category_id,purchases)
      SELECT $1,r.report_id,$3,c.currency,d.category_id,d.purchases ${currencies}
      CROSS JOIN LATERAL jsonb_to_recordset(c.categories) AS d(category_id uuid,purchases numeric)`,
      [owner, rows, version],
    );
    if (changed.some((r) => r.budgets.length))
      await tx.query(
        `INSERT INTO nakama_finance.budgets
      (owner_id,report_id,taxonomy_version,category_id,currency,basis,starts_at,ends_at,limit_amount,used)
      SELECT $1,report_id,$2,category_id,currency,basis,starts_at,ends_at,limit_amount,used
      FROM jsonb_to_recordset($3) AS r(report_id uuid,budgets jsonb)
      CROSS JOIN LATERAL jsonb_to_recordset(r.budgets) AS b(category_id uuid,currency text,basis text,
        starts_at timestamptz,ends_at timestamptz,limit_amount numeric,used numeric)`,
        [owner, version, rows],
      );
  }
  await tx.query(
    `INSERT INTO nakama_finance.publication_reports(owner_id,publication_id,report_id,source_checked_at)
    SELECT $1,$2,report_id,source_checked_at FROM jsonb_to_recordset($3) AS p(report_id uuid,source_checked_at timestamptz)`,
    [owner, batch.publication_id, JSON.stringify(links)],
  );
}

// Internal persistence adapter. Only the authenticated publisher supplies a validated batch.
export async function publish(db: Database, owner: string, batch: Publication, version: string) {
  const hash = fingerprint([
    batch.schema_version,
    version,
    batch.classification_version,
    batch.reports,
  ]);
  return db.transaction(async (tx) => {
    // Serialize even concurrent first publications, for which no head row exists to lock yet.
    await tx.query("SELECT pg_advisory_xact_lock(578231,hashtext($1))", [owner]);
    const [existing] = await queryRows(
      tx,
      z.object({ request_hash: digest }),
      "SELECT request_hash FROM nakama_finance.publications WHERE owner_id=$1 AND publication_id=$2",
      [owner, batch.publication_id],
    );
    if (existing) {
      if (existing.request_hash !== hash) throw new PublicationConflict();
      return required(await receipt(tx, owner, batch.publication_id));
    }
    const [inserted] = await queryRows(
      tx,
      z.object({ version: digest }),
      "INSERT INTO nakama_finance.taxonomies(owner_id,version) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING version",
      [owner, version],
    );
    if (inserted) {
      await tx.query(
        `INSERT INTO nakama_finance.categories
          (owner_id,version,category_id,legacy_key,display_name,lifecycle_state,parent_category_id,budget_parent_category_id)
        SELECT $1,$2,category_id,legacy_key,display_name,lifecycle_state,parent_category_id,budget_parent_category_id
        FROM jsonb_to_recordset($3) AS c(category_id uuid,legacy_key text,display_name text,
          lifecycle_state text,parent_category_id uuid,budget_parent_category_id uuid)`,
        [owner, version, JSON.stringify(batch.taxonomy)],
      );
    }
    await tx.query(
      `INSERT INTO nakama_finance.publications(owner_id,publication_id,request_hash,taxonomy_version,generated_at)
        VALUES($1,$2,$3,$4,$5)`,
      [owner, batch.publication_id, hash, version, batch.generated_at],
    );
    await saveRevisions(tx, owner, batch, version);
    return required(await receipt(tx, owner, batch.publication_id));
  });
}

import { z } from "zod";
import type { Actor } from "@/shared/contracts/actor";
import type { Database } from "@/server/database/database";
import { queryRows } from "@/server/database/query";
import { currency, id, money, category } from "../schemas";
import type { History, HistoryDay } from "../model";
import { isFinanceOwner } from "./read";
import { quote } from "./rates";

const row = z.object({
  date: z.iso.date(),
  revision: z.int().positive(),
  currency: currency.nullable(),
  category_id: id.nullable(),
  display_name: category.shape.display_name.nullable(),
  purchases: money.nullable(),
});

export async function readHistory(
  connect: () => Database,
  admitted: Actor | null,
  owner: string | undefined,
): Promise<History | null> {
  if (!isFinanceOwner(admitted, owner)) return null;
  const db = connect();
  // Select heads *before* joining totals, so a correction can remove a currency or an entire day.
  const rows = await queryRows(
    db,
    row,
    `
    WITH latest AS (
      SELECT DISTINCT ON (period_start) owner_id,id,period_start,revision FROM nakama_finance.reports
      WHERE owner_id=$1 AND kind='daily' ORDER BY period_start,revision DESC
    )
    SELECT r.period_start::text AS date,r.revision,c.currency,d.category_id,t.display_name,d.purchases::text
    FROM latest r
    LEFT JOIN nakama_finance.currency_totals c ON c.owner_id=r.owner_id AND c.report_id=r.id
    LEFT JOIN nakama_finance.category_totals d ON d.owner_id=c.owner_id AND d.report_id=c.report_id AND d.currency=c.currency
    LEFT JOIN nakama_finance.categories t ON t.owner_id=d.owner_id AND t.version=d.taxonomy_version AND t.category_id=d.category_id
    ORDER BY r.period_start,c.currency,d.category_id`,
    [owner],
  );
  const days: HistoryDay[] = [],
    labels: History["labels"] = [];
  const keys = new Map<string, number>(),
    index = new Map<string, number>();
  for (const item of rows) {
    let day = days.at(-1);
    if (!day || day.date !== item.date) {
      day = { date: item.date, revision: item.revision, totals: [] };
      days.push(day);
    }
    if (!item.currency) continue;
    let total = day.totals.at(-1);
    if (!total || total.currency !== item.currency) {
      total = { currency: item.currency, categories: [] };
      day.totals.push(total);
    }
    if (item.category_id && item.display_name && item.purchases) {
      const key = keys.get(item.category_id) ?? keys.size;
      keys.set(item.category_id, key);
      const tag = key + ":" + item.display_name;
      if (!index.has(tag)) {
        index.set(tag, labels.length);
        labels.push({ key, name: item.display_name });
      }
      total.categories.push([index.get(tag)!, item.purchases]);
    }
  }
  const rates = days.length
    ? await queryRows(
        db,
        quote,
        `
    SELECT quoted_on::text AS date,uyu_per_usd::text AS rate FROM nakama_finance.bcu_usd
    WHERE quoted_on BETWEEN $1::date-7 AND $2::date ORDER BY quoted_on`,
        [days[0]!.date, days.at(-1)!.date],
      )
    : [];
  return { days, labels, rates };
}

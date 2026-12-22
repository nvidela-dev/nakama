import { z } from "zod";
import { basis, type category, currency, digest, id, money, period, sourceState } from "./schemas";

export const reportHeader = z.object({
  id,
  kind: period,
  period_start: z.iso.date(),
  period_end: z.iso.date(),
  data_cutoff: z.iso.date(),
  generated_at: z.date(),
  source_state: sourceState,
  source_checked_at: z.date().nullable(),
  last_publication: z.date(),
  taxonomy_version: digest,
  classification_version: id,
  revision: z.int().positive(),
  previous_id: id.nullable(),
  next_revision: id.nullable(),
  older_period: id.nullable(),
  newer_period: id.nullable(),
});
export const currencyRow = z.object({ currency, purchases: money });
export const detailRow = currencyRow.extend({ category_id: id });
export const budgetRow = z.object({
  currency,
  category_id: id,
  basis,
  starts_at: z.date(),
  ends_at: z.date().nullable(),
  limit_amount: money.nullable(),
  used: money,
});
export type FinanceReport = {
  header: z.infer<typeof reportHeader>;
  categories: z.infer<typeof category>[];
  currencies: z.infer<typeof currencyRow>[];
  details: z.infer<typeof detailRow>[];
  budgets: z.infer<typeof budgetRow>[];
};

// The browser receives daily aggregates and a dictionary of published labels.
// Multiple names for one stable category can coexist across historical revisions.
export type HistoryDay = {
  date: string;
  revision: number;
  totals: { currency: string; categories: [number, string][] }[];
};
export type History = {
  days: HistoryDay[];
  labels: { key: number; name: string }[];
  rates: { date: string; rate: string }[];
};

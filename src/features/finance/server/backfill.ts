import { createHash } from "node:crypto";
import {
  dailyEnvelope,
  maxPublicationBytes,
  normalizeDays,
  reconciles,
  type DailyEnvelope,
} from "../schemas";

// A fresh source UUID identifies an export. Each chunk needs a stable receipt ID across retries.
function publicationId(source: string, index: number) {
  const hex = createHash("sha256")
    .update("nakama/finance/v2/" + source + "/" + index)
    .digest("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    "8" + hex.slice(13, 16),
    "a" + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join("-");
}

export function prepareBackfill(input: unknown): DailyEnvelope[] {
  const checked = dailyEnvelope.safeParse(input);
  if (!checked.success || !reconciles(normalizeDays(checked.data)))
    throw new Error("Invalid daily export");
  const { days, ...header } = checked.data;
  const result: DailyEnvelope[] = [];
  // Serialized UUIDs have the same length. Account for commas as well as multibyte labels.
  const base = Buffer.byteLength(JSON.stringify({ ...header, days: [] }));
  let bytes = base;
  for (const day of days.sort((a, b) => a.date.localeCompare(b.date))) {
    const added = Buffer.byteLength(JSON.stringify(day));
    if (base + added > maxPublicationBytes)
      throw new Error("Daily export exceeds publication size");
    let batch = result.at(-1);
    if (
      !batch ||
      batch.days[0]!.date.slice(0, 4) !== day.date.slice(0, 4) ||
      bytes + 1 + added > maxPublicationBytes
    ) {
      batch = {
        ...header,
        publication_id: publicationId(header.publication_id, result.length),
        days: [],
      };
      result.push(batch);
      bytes = base;
    }
    bytes += added + (batch.days.length ? 1 : 0);
    batch.days.push(day);
  }
  return result;
}

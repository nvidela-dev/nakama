import { createHash, timingSafeEqual } from "node:crypto";
import type { Database } from "@/server/database/database";
import {
  digest,
  id,
  publication,
  reconciles,
  dailyPublication,
  normalizeDays,
  maxPublicationBytes,
} from "../schemas";
import { fingerprint, PublicationConflict, publish, receipt } from "./publish";

function reply(status: number, body: unknown = null) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}
async function readBatch(request: Request) {
  if (
    request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !==
      "application/json" ||
    request.headers.has("content-encoding")
  )
    return reply(415);
  if (Number(request.headers.get("content-length")) > maxPublicationBytes) return reply(413);
  const reader = request.body?.getReader();
  if (!reader) return reply(400);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let json = "",
    size = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > maxPublicationBytes) {
        await reader.cancel();
        return reply(413);
      }
      json += decoder.decode(chunk.value, { stream: true });
    }
    const body: unknown = JSON.parse(json + decoder.decode());
    const parsed =
      typeof body === "object" && body && "schema_version" in body && body.schema_version === 2
        ? dailyPublication.safeParse(body)
        : publication.safeParse(body);
    if (parsed.success) {
      const batch = parsed.data.schema_version === 2 ? normalizeDays(parsed.data) : parsed.data;
      if (reconciles(batch)) return batch;
    }
  } catch {
    // Never echo a parser error. It may include request content.
  }
  return reply(400);
}

type PublisherConfig = {
  owner: string | undefined;
  credentialHash: string | undefined;
  taxonomyHash: string | undefined;
  connect: () => Database;
  onDailyPublication?: (dates: string[]) => void;
};

export async function publicationRequest(
  request: Request,
  config: PublisherConfig,
  receiptId?: string,
) {
  const { owner, credentialHash, taxonomyHash, connect } = config;
  const token = /^Bearer ([A-Za-z0-9_-]{43,128})$/.exec(
    request.headers.get("authorization") ?? "",
  )?.[1];
  if (
    !owner?.trim() ||
    !token ||
    !credentialHash ||
    !digest.safeParse(credentialHash).success ||
    !timingSafeEqual(
      Buffer.from(credentialHash, "hex"),
      createHash("sha256")
        .update(owner + "\n" + token)
        .digest(),
    )
  )
    return reply(404);
  try {
    if (request.method === "GET" && receiptId && id.safeParse(receiptId).success) {
      const result = await receipt(connect(), owner, receiptId);
      return result ? reply(200, result) : reply(404);
    }
    if (request.method !== "POST" || receiptId !== undefined) return reply(404);
    if (!digest.safeParse(taxonomyHash).success) return reply(503);
    const batch = await readBatch(request);
    if (batch instanceof Response) return batch;
    const version = fingerprint(batch.taxonomy);
    if (version !== taxonomyHash) return reply(422);
    const result = await publish(connect(), owner, batch, version);
    if (batch.schema_version === 2) {
      const dates = batch.reports
        .filter((report) =>
          report.currencies.some((c) => c.currency === "UYU" && c.purchases !== "0.000000"),
        )
        .map((report) => report.period_start);
      if (dates.length) config.onDailyPublication?.(dates);
    }
    return reply(200, result);
  } catch (error) {
    // The database wrapper records safe diagnostics. An unknown commit must be checked by receipt.
    return reply(error instanceof PublicationConflict ? 409 : 503);
  }
}

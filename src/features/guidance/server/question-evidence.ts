import { normalizeFilename, truncateFilename } from "@/shared/contracts/download-filename";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { queryRows } from "@/server/database/query";
import { id, positive } from "@/server/database/row-schemas";
import { artifactMediaTypeSchema } from "@/shared/contracts/domain-schemas";
import { ProjectError } from "@/shared/contracts/errors";
import { withProjectRead } from "@/server/database/membership";
import type { Actor } from "@/shared/contracts/actor";
import type { Database, Queryable } from "@/server/database/database";

const maxBytes = 2 * 1024 * 1024;
const types = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
} as const;

export async function validatedQuestionEvidence(file: { name: string; data: Uint8Array }) {
  let name = normalizeFilename(file.name);
  if (!name || !file.data.length || file.data.length > maxBytes)
    throw new ProjectError("Choose a file up to 2 MB.");
  if (/\.(md|markdown)$/i.test(name)) {
    try {
      if (file.data.length > 512_000) throw new Error();
      const text = new TextDecoder("utf-8", { fatal: true }).decode(file.data);
      if (!text.trim() || text.includes("\0")) throw new Error();
      return { name, mediaType: "text/markdown" as const, bytes: Buffer.from(file.data) };
    } catch {
      throw new ProjectError("Choose a UTF-8 Markdown file up to 500 KB.");
    }
  }
  try {
    const sharp = (await import("sharp")).default;
    const image = await sharp(file.data, { limitInputPixels: 40_000_000 }).metadata();
    const format = z.enum(["png", "jpeg", "webp", "gif"]).parse(image.format);
    if (
      !image.width ||
      !image.height ||
      image.width * (image.pageHeight ?? image.height) * (image.pages ?? 1) > 40_000_000
    )
      throw new Error();
    const extension = format === "jpeg" ? "jpg" : format;
    if (!(format === "jpeg" ? /\.jpe?g$/i : new RegExp("\\." + extension + "$", "i")).test(name))
      name = truncateFilename(name.replace(/\.[^.]*$/, ""), 170) + "." + extension;
    return { name, mediaType: types[format], bytes: Buffer.from(file.data) };
  } catch {
    throw new ProjectError("Choose a valid PNG, JPEG, WebP, or GIF image up to 2 MB.");
  }
}

export async function insertQuestionEvidence(
  tx: Queryable,
  actor: Actor,
  projectId: string,
  nodeId: string,
  revision: number,
  file: Awaited<ReturnType<typeof validatedQuestionEvidence>>,
) {
  await tx.query(
    "INSERT INTO question_evidence (id,project_id,node_id,revision,name,media_type,data,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
    [
      randomUUID(),
      projectId,
      nodeId,
      revision,
      file.name,
      file.mediaType,
      file.bytes,
      actor.userId,
    ],
  );
}

const evidenceSchema = z.object({
  id,
  name: z.string(),
  media_type: artifactMediaTypeSchema,
  size: positive,
  revision: positive,
});
export function readQuestionEvidence(
  tx: Queryable,
  projectId: string,
  nodeId: string,
  revisions: number[],
) {
  return queryRows(
    tx,
    evidenceSchema,
    "SELECT id,name,media_type,size,revision FROM question_evidence WHERE project_id=$1 AND node_id=$2 AND revision=ANY($3::integer[])",
    [projectId, nodeId, revisions],
  );
}

export function openQuestionEvidence(
  db: Database,
  actor: Actor,
  projectId: string,
  nodeId: string,
  id: string,
) {
  return withProjectRead(db, actor, projectId, async ({ tx }) => {
    if (!z.uuid().safeParse(id).success || !nodeId || nodeId.length > 100)
      throw new ProjectError("Evidence file not found.");
    const [file] = await queryRows(
      tx,
      evidenceSchema.extend({ data: z.instanceof(Uint8Array) }),
      "SELECT id,name,media_type,size,revision,data FROM question_evidence WHERE project_id=$1 AND node_id=$2 AND id=$3",
      [projectId, nodeId, id],
    );
    if (!file) throw new ProjectError("Evidence file not found.");
    return file;
  });
}

import { artifactUploadByteLimit } from "@/features/artifacts/model";
import { artifactDetailRowSchema } from "./schemas";
import { lockProject } from "@/server/database/membership";
import { normalizeFilename, truncateFilename } from "@/shared/contracts/download-filename";
import { listPage, listPageSize, readListCursor } from "@/server/database/list-page";
import { emptyArtifactFilters, type ArtifactPage } from "../model";
import { selectedFlowSchema } from "@/features/guidance/server/schemas";
import { artifactRowSchema, artifactFileSchema } from "@/features/artifacts/server/schemas";
import { countSchema } from "@/server/database/row-schemas";
import {
  artifactKindSchema,
  artifactStatusSchema,
  artifactTaskSchema,
} from "@/shared/contracts/domain-schemas";
import { queryRows, required } from "@/server/database/query";
import type { ArtifactMediaType } from "@/shared/contracts/database.generated";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Database, Queryable } from "@/server/database/database";
import { withProjectRead, type ProjectRead, membership } from "@/server/database/membership";
import { ProjectError } from "@/shared/contracts/errors";
import { type Actor } from "@/shared/contracts/actor";
import { flows } from "@/features/guidance/model/flows";
import { recordActivity } from "@/server/database/activity-log";
import type { ArtifactDetail, ArtifactKind } from "@/features/artifacts/model";

import { hasPrint } from "../shirts/texture";
import { shirtSchema, shirtCoverSchema } from "./shirt-schema";
import { emptyLayout } from "../shirts/design";
const uuid = z.uuid();
const metadata = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(4000).default(""),
  stageId: z.string().min(1).max(100).nullable().default(null),
  status: artifactStatusSchema.default("in_progress"),
  githubUrl: z.string().trim().max(500).default(""),
});
const tasksSchema = z
  .array(artifactTaskSchema)
  .max(100)
  .refine((items) => new Set(items.map((t) => t.id)).size === items.length);
export class ArtifactConflictError extends ProjectError {
  override readonly diagnosticType = "ArtifactConflictError";
  override readonly diagnosticCategory = "conflict";
  constructor(public current: ArtifactDetail) {
    super(
      "This artifact changed. Your draft is still here. Review the latest version before saving.",
    );
  }
}
const versionSchema = z.object({
  version: z.number().int().positive(),
  files: z.array(artifactFileSchema.extend({ author: z.string().nullable() })),
  github_url: z.string().nullable(),
});
async function versions(tx: Queryable, projectId: string, artifactId: string) {
  return queryRows(
    tx,
    versionSchema,
    `SELECT v.version,v.github_url,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('id',f.id,'name',f.name,'media_type',f.media_type,'size',f.size,'author',COALESCE(m.display_name,former.display_name)) ORDER BY ids.position)
        FROM unnest(v.file_ids) WITH ORDINALITY AS ids(id,position)
        JOIN LATERAL (
          SELECT id,name,media_type,size,created_by FROM artifact_files WHERE project_id=v.project_id AND artifact_id=v.artifact_id AND id=ids.id
          UNION ALL
          SELECT id,name,media_type,size,created_by FROM artifact_retired_files WHERE project_id=v.project_id AND artifact_id=v.artifact_id AND id=ids.id
        ) f ON true
        LEFT JOIN project_memberships m ON m.project_id=v.project_id AND m.user_id=f.created_by
        LEFT JOIN project_former_members former ON former.project_id=v.project_id AND former.user_id=f.created_by),'[]'::jsonb) AS files
    FROM artifact_versions v WHERE v.project_id=$1 AND v.artifact_id=$2 ORDER BY v.version DESC`,
    [projectId, artifactId],
  );
}
async function snapshot(tx: Queryable, person: Actor, current: ArtifactDetail) {
  if (!current.github_url && !current.files.length) return;
  await tx.query(
    `INSERT INTO artifact_versions (project_id,artifact_id,version,file_ids,github_url,superseded_by)
    SELECT $1,$2,COALESCE(MAX(version),0)+1,$3,$4,$5
    FROM artifact_versions WHERE project_id=$1 AND artifact_id=$2`,
    [
      current.project_id,
      current.id,
      current.files.map((f) => f.id),
      current.github_url,
      person.userId,
    ],
  );
}
async function retireFiles(tx: Queryable, projectId: string, artifactId: string, ids: string[]) {
  if (!ids.length) return;
  await tx.query(
    `WITH retired AS (
       DELETE FROM artifact_files WHERE project_id=$1 AND artifact_id=$2 AND id=ANY($3::uuid[])
       RETURNING id,project_id,artifact_id,name,media_type,data,created_at,created_by
     )
     INSERT INTO artifact_retired_files (id,project_id,artifact_id,name,media_type,data,created_at,created_by)
     SELECT id,project_id,artifact_id,name,media_type,data,created_at,created_by FROM retired`,
    [projectId, artifactId, ids],
  );
}
const columns =
  "a.id,a.project_id,p.name AS project_name,a.flow_id,a.stage_id,a.name,a.description,a.kind,a.status,a.github_url,a.revision,a.updated_at";
async function detail(
  tx: Queryable,
  projectId: string,
  artifactId: string,
): Promise<ArtifactDetail> {
  if (!uuid.safeParse(artifactId).success) throw new ProjectError("Artifact not found.");
  const artifact = (
    await queryRows(
      tx,
      artifactDetailRowSchema,
      `SELECT ${columns},
      (SELECT COALESCE(jsonb_agg(jsonb_build_object('id',f.id,'name',f.name,'media_type',f.media_type,'size',f.size,'author',COALESCE(m.display_name,former.display_name)) ORDER BY f.created_at,f.id),'[]'::jsonb)
         FROM artifact_files f LEFT JOIN project_memberships m ON m.project_id=f.project_id AND m.user_id=f.created_by LEFT JOIN project_former_members former ON former.project_id=f.project_id AND former.user_id=f.created_by WHERE f.project_id=a.project_id AND f.artifact_id=a.id) AS files,
      (SELECT COALESCE(jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'status',t.status) ORDER BY t.position),'[]'::jsonb)
         FROM artifact_tasks t WHERE t.project_id=a.project_id AND t.artifact_id=a.id) AS tasks,
      (SELECT f.data FROM artifact_files f WHERE a.kind='markdown' AND f.project_id=a.project_id AND f.artifact_id=a.id ORDER BY f.created_at,f.id LIMIT 1) AS markdown_bytes
     FROM project_artifacts a JOIN projects p ON p.id=a.project_id WHERE a.project_id=$1 AND a.id=$2`,
      [projectId, artifactId],
    )
  )[0];
  if (!artifact) throw new ProjectError("Artifact not found.");
  const { files, tasks, markdown_bytes, ...metadata } = artifact;
  const markdown = markdown_bytes ? Buffer.from(markdown_bytes).toString("utf8") : null;
  const shirt =
    artifact.kind === "image"
      ? ((
          await queryRows(
            tx,
            shirtSchema,
            "SELECT collection,layout FROM shirt_designs WHERE project_id=$1 AND artifact_id=$2",
            [projectId, artifactId],
          )
        )[0] ?? null)
      : null;
  return {
    ...metadata,
    tasks,
    files,
    markdown,
    shirt,
    versions: await versions(tx, projectId, artifactId),
  };
}
async function lock(
  tx: Queryable,
  person: Actor,
  projectId: string,
  artifactId: string,
  revision: number,
) {
  await lockProject(tx, person, projectId, "write");
  const current = await detail(tx, projectId, artifactId);
  if (!Number.isSafeInteger(revision) || revision !== current.revision)
    throw new ArtifactConflictError(current);
  return current;
}
async function validateUpload(kind: ArtifactKind, file: { name: string; data: Uint8Array }) {
  let name = normalizeFilename(file.name);
  if (!name || !file.data.length || file.data.length > artifactUploadByteLimit)
    throw new ProjectError("Choose a file up to 2 MB.");
  let mediaType: ArtifactMediaType;
  if (kind === "software") throw new ProjectError("Software artifacts use a GitHub link.");
  if (kind === "markdown") {
    if (!/\.(md|markdown)$/i.test(name) || file.data.length > 512_000)
      throw new ProjectError("Choose a UTF-8 Markdown file up to 500 KB.");
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(file.data);
      if (!text.trim() || text.includes("\0")) throw new Error();
    } catch {
      throw new ProjectError("Choose a UTF-8 Markdown file up to 500 KB.");
    }
    mediaType = "text/markdown";
  } else {
    try {
      const sharp = (await import("sharp")).default;
      const image = await sharp(file.data, { limitInputPixels: 40_000_000 }).metadata();
      const types: Partial<Record<string, ArtifactMediaType>> = {
        png: "image/png",
        jpeg: "image/jpeg",
        webp: "image/webp",
        gif: "image/gif",
      };
      const detectedType = types[image.format ?? ""];
      if (
        !detectedType ||
        !image.width ||
        !image.height ||
        image.width * (image.pageHeight ?? image.height) * (image.pages ?? 1) > 40_000_000
      )
        throw new Error();
      mediaType = detectedType;
      const extension = image.format === "jpeg" ? "jpg" : required(image.format);
      if (
        !(image.format === "jpeg" ? /\.jpe?g$/i : new RegExp("\\." + extension + "$", "i")).test(
          name,
        )
      )
        name = truncateFilename(name.replace(/\.[^.]*$/, ""), 170) + "." + extension;
    } catch {
      throw new ProjectError("Choose a valid PNG, JPEG, WebP, or GIF image up to 2 MB.");
    }
  }
  return { name, mediaType };
}
function github(input: string) {
  if (!input) return null;
  try {
    const url = new URL(input);
    if (
      url.protocol !== "https:" ||
      url.hostname !== "github.com" ||
      url.port ||
      url.username ||
      url.password ||
      !/^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/.*)?$/.test(url.pathname) ||
      /\/(\.\.?)(\/|$)/.test(url.pathname)
    )
      throw new Error();
    return url.toString();
  } catch {
    throw new ProjectError("Use an HTTPS GitHub repository, release, or source link.");
  }
}
async function stageFlow(tx: Queryable, projectId: string, stageId: string | null) {
  if (!stageId) return null;
  const row = (
    await queryRows(
      tx,
      selectedFlowSchema.pick({ flow_id: true }),
      "SELECT flow_id FROM project_flows WHERE project_id=$1",
      [projectId],
    )
  )[0];
  if (!row || !flows[row.flow_id]?.stages.some((stage) => stage.id === stageId))
    throw new ProjectError("Choose a stage from this project.");
  return row.flow_id;
}
function ready(
  kind: ArtifactKind,
  status: string,
  githubUrl: string | null,
  fileCount: number,
  painted = false,
) {
  if (status !== "ready") return;
  if (kind === "software" && !githubUrl)
    throw new ProjectError("Add a GitHub link before marking software ready.");
  if (kind !== "software" && !fileCount && !painted)
    throw new ProjectError(
      "Upload the required image or Markdown file before marking this artifact ready.",
    );
}
async function updated(tx: Queryable, person: Actor, projectId: string, artifactId: string) {
  await tx.query(
    "UPDATE project_artifacts SET revision=revision+1,updated_at=now(),updated_by=$3 WHERE project_id=$1 AND id=$2",
    [projectId, artifactId, person.userId],
  );
  await recordActivity(tx, person, projectId, "artifact_updated");
  return detail(tx, projectId, artifactId);
}
const artifactFilters = z.object({
  search: z.string().trim().max(200),
  kind: z.enum(["all", "shirt", "image", "markdown", "software"]),
  project: z.union([z.literal("all"), z.uuid()]),
  status: z.enum(["all", "in_progress", "ready"]),
});
async function artifactCards(
  tx: Queryable,
  person: Actor,
  projectId?: string,
  page?: { filters: z.infer<typeof artifactFilters>; after?: string | undefined },
) {
  const [time, id] = readListCursor(page?.after);

  const rows = (
    await queryRows(
      tx,
      artifactRowSchema.extend({
        cursor_time: z.string(),
        collection: z.string().nullable(),
        shirt_poster: z.string().nullable(),
        shirt_cover: shirtCoverSchema.nullable(),
        task_count: z.number().int().nonnegative(),
        done_task_count: z.number().int().nonnegative(),
        cover_id: z.uuid().nullable(),
        file_count: z.number().int().nonnegative(),
      }),
      `SELECT ${columns}, to_char(a.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_time,s.collection,s.layout->>'poster' AS shirt_poster, CASE WHEN s.artifact_id IS NOT NULL AND NOT s.layout ? 'poster' THEN jsonb_build_object('color',s.layout->'color','layers',s.layout->'layers','ink',COALESCE(s.layout->'ink','[]'::jsonb)) END AS shirt_cover,
        tasks.task_count,tasks.done_task_count,files.cover_id,files.file_count
        FROM project_artifacts a JOIN projects p ON p.id=a.project_id
        CROSS JOIN LATERAL (SELECT count(*)::int AS task_count,
          (count(*) FILTER (WHERE t.status='done'))::int AS done_task_count
          FROM artifact_tasks t WHERE (t.project_id,t.artifact_id)=(a.project_id,a.id)) tasks
        CROSS JOIN LATERAL (SELECT count(*)::int AS file_count,
          (array_agg(f.id ORDER BY f.created_at,f.id) FILTER (WHERE f.media_type::text LIKE 'image/%'))[1] AS cover_id
          FROM artifact_files f WHERE (f.project_id,f.artifact_id)=(a.project_id,a.id)) files
        LEFT JOIN shirt_designs s ON (s.project_id,s.artifact_id)=(a.project_id,a.id)
        JOIN project_memberships m ON m.project_id=a.project_id AND m.user_id=$1
        WHERE ($2::uuid IS NULL OR a.project_id=$2) ${
          page
            ? `AND ($3='all' OR (CASE WHEN s.artifact_id IS NULL THEN a.kind::text ELSE 'shirt' END)=$3)
          AND ($4='all' OR a.status::text=$4)
          AND strpos(lower(concat_ws(' ',a.name,p.name,coalesce(s.collection,''),a.description)),lower($5))>0
          AND ($6::timestamptz IS NULL OR a.updated_at<$6 OR (a.updated_at=$6 AND a.id>$7::uuid))`
            : ""
        }
        ORDER BY a.updated_at DESC,a.id ${page ? "LIMIT $8" : ""}`,
      [
        person.userId,
        projectId ?? null,
        ...(page
          ? [
              page.filters.kind,
              page.filters.status,
              page.filters.search,
              time,
              id,
              listPageSize + 1,
            ]
          : []),
      ],
    )
  ).map((item) => ({
    ...item,
    stage_name: item.flow_id
      ? (flows[item.flow_id]?.stages.find((stage) => stage.id === item.stage_id)?.name ?? null)
      : null,
  }));
  return listPage(rows, page ? listPageSize : rows.length);
}
export function readArtifactChoices({ tx, projectId }: ProjectRead) {
  return queryRows(
    tx,
    artifactRowSchema.pick({ id: true, name: true, status: true }),
    "SELECT id,name,status FROM project_artifacts WHERE project_id=$1 ORDER BY updated_at DESC,id",
    [projectId],
  );
}
export async function readProjectArtifacts({ tx, actor, projectId }: ProjectRead) {
  return (await artifactCards(tx, actor, projectId)).items;
}
export function artifactService(db: Database) {
  return {
    async page(
      person: Actor,
      input: unknown = emptyArtifactFilters,
      after?: string,
    ): Promise<ArtifactPage> {
      if (!person.userId) throw new ProjectError("Sign in first.");
      const parsed = artifactFilters.safeParse(input);
      if (!parsed.success) throw new ProjectError("Invalid artifact filters.");
      const projectId = parsed.data.project === "all" ? undefined : parsed.data.project;
      return artifactCards(db, person, projectId, { filters: parsed.data, after });
    },
    async list(person: Actor, projectId?: string) {
      if (!person.userId) throw new ProjectError("Sign in first.");
      return projectId !== undefined
        ? withProjectRead(db, person, projectId, readProjectArtifacts)
        : db.transaction(async (tx) => (await artifactCards(tx, person)).items);
    },
    get: (person: Actor, projectId: string, artifactId: string) =>
      db.transaction(async (tx) => {
        await lockProject(tx, person, projectId, "read");
        return detail(tx, projectId, artifactId);
      }),
    create: (person: Actor, projectId: string, input: unknown) =>
      db.transaction(async (tx) => {
        await lockProject(tx, person, projectId, "write");
        const parsed = metadata
          .extend({
            kind: z.union([artifactKindSchema, z.literal("shirt")]),
            collection: shirtSchema.shape.collection.optional(),
          })
          .safeParse(input);
        if (!parsed.success)
          throw new ProjectError("Check the artifact name, description, and type.");
        const data = parsed.data,
          url = github(data.githubUrl);
        if (url && data.kind !== "software")
          throw new ProjectError("Only software artifacts use a GitHub link.");
        const isShirt = data.kind === "shirt";
        const kind = data.kind === "shirt" ? "image" : data.kind;
        if (
          isShirt &&
          !(
            await tx.query(
              "SELECT 1 FROM project_flows WHERE project_id=$1 AND flow_id='shirt-eshop'",
              [projectId],
            )
          ).rows.length
        )
          throw new ProjectError("Shirt designs belong to Shirt E-shop projects.");
        ready(kind, data.status, url, 0);
        if (
          required(
            (
              await queryRows(
                tx,
                countSchema,
                "SELECT count(*)::int AS count FROM project_artifacts WHERE project_id=$1",
                [projectId],
              )
            )[0],
          ).count >= 200
        )
          throw new ProjectError("This project has reached the 200-artifact limit.");
        const flowId = await stageFlow(tx, projectId, data.stageId),
          id = randomUUID();
        await tx.query(
          "INSERT INTO project_artifacts(id,project_id,flow_id,stage_id,name,description,kind,status,github_url,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10)",
          [
            id,
            projectId,
            flowId,
            data.stageId,
            data.name,
            data.description,
            kind,
            data.status,
            url,
            person.userId,
          ],
        );
        if (isShirt)
          await tx.query(
            "INSERT INTO shirt_designs(project_id,artifact_id,collection,layout) VALUES($1,$2,$3,$4)",
            [projectId, id, data.collection ?? "Collection 01", JSON.stringify(emptyLayout)],
          );
        await recordActivity(tx, person, projectId, "artifact_created");
        return id;
      }),
    save: (
      person: Actor,
      projectId: string,
      artifactId: string,
      revision: number,
      input: unknown,
    ) =>
      db.transaction(async (tx) => {
        const current = await lock(tx, person, projectId, artifactId, revision);
        const parsed = metadata.safeParse(input);
        if (!parsed.success)
          throw new ProjectError("Check the artifact name, description, and type.");
        const data = parsed.data,
          url = github(data.githubUrl);
        if (url && current.kind !== "software")
          throw new ProjectError("Only software artifacts use a GitHub link.");
        if (current.shirt && data.status === "ready" && !hasPrint(current.shirt.layout))
          throw new ProjectError("Add artwork or paint before marking this shirt ready.");
        ready(
          current.kind,
          data.status,
          url,
          current.files.length,
          current.shirt?.layout.ink?.some((s) => s.tool === "paint"),
        );
        const flowId = await stageFlow(tx, projectId, data.stageId);
        if (current.kind === "software" && url !== current.github_url) {
          await snapshot(tx, person, current);
        }
        await tx.query(
          "UPDATE project_artifacts SET name=$3,description=$4,flow_id=$5,stage_id=$6,status=$7,github_url=$8 WHERE project_id=$1 AND id=$2",
          [
            projectId,
            artifactId,
            data.name,
            data.description,
            flowId,
            data.stageId,
            data.status,
            url,
          ],
        );
        return updated(tx, person, projectId, artifactId);
      }),
    shirt: (
      person: Actor,
      projectId: string,
      artifactId: string,
      revision: number,
      input: unknown,
    ) =>
      db.transaction(async (tx) => {
        const current = await lock(tx, person, projectId, artifactId, revision);
        const parsed = shirtSchema
          .extend({
            poster: z
              .string()
              .max(90000)
              .regex(/^data:image\/webp;base64,[a-zA-Z0-9+/]+=*$/)
              .optional(),
          })
          .safeParse(input);
        if (!current.shirt || !parsed.success)
          throw new ProjectError("Check the shirt design and collection.");
        const { collection, layout } = parsed.data;
        if (layout.layers.some((layer) => !current.files.some((file) => file.id === layer.fileId)))
          throw new ProjectError("Choose artwork from this design.");
        if (current.status === "ready" && !hasPrint(layout))
          throw new ProjectError("A ready shirt needs artwork or paint.");
        let poster: string | undefined;
        if (parsed.data.poster) {
          try {
            const source = Buffer.from(parsed.data.poster.split(",")[1]!, "base64");
            const sharp = (await import("sharp")).default;
            const image = sharp(source, { limitInputPixels: 256 * 256 });
            const meta = await image.metadata();
            if (
              meta.format !== "webp" ||
              meta.width !== 224 ||
              meta.height !== 224 ||
              (meta.pages ?? 1) !== 1
            )
              throw new Error();
            poster =
              "data:image/webp;base64," +
              (await image.webp({ quality: 80 }).toBuffer()).toString("base64");
          } catch {
            throw new ProjectError("The shirt preview could not be saved.");
          }
        }
        await tx.query(
          "UPDATE shirt_designs SET collection=$3,layout=$4 WHERE project_id=$1 AND artifact_id=$2",
          [projectId, artifactId, collection, JSON.stringify({ ...layout, poster })],
        );
        return updated(tx, person, projectId, artifactId);
      }),
    tasks: (
      person: Actor,
      projectId: string,
      artifactId: string,
      revision: number,
      input: unknown,
    ) =>
      db.transaction(async (tx) => {
        await lock(tx, person, projectId, artifactId, revision);
        const parsed = tasksSchema.safeParse(input);
        if (!parsed.success)
          throw new ProjectError(
            "Use up to 100 artifact tasks with titles of up to 300 characters.",
          );
        const ids = parsed.data.map((task) => task.id);
        await tx.query(
          "DELETE FROM artifact_tasks WHERE project_id=$1 AND artifact_id=$2 AND NOT (id=ANY($3::uuid[]))",
          [projectId, artifactId, ids],
        );
        await tx.query(
          `INSERT INTO artifact_tasks(project_id,artifact_id,id,position,title,status)
      SELECT $1,$2,id,position,title,status::task_status FROM jsonb_to_recordset($3::jsonb) AS tasks(id uuid,position integer,title text,status text)
      ON CONFLICT(project_id,artifact_id,id) DO UPDATE SET position=EXCLUDED.position,title=EXCLUDED.title,status=EXCLUDED.status`,
          [
            projectId,
            artifactId,
            JSON.stringify(parsed.data.map((task, position) => ({ ...task, position }))),
          ],
        );
        return updated(tx, person, projectId, artifactId);
      }),
    upload: async (
      person: Actor,
      projectId: string,
      artifactId: string,
      revision: number,
      file: { name: string; data: Uint8Array },
    ) => {
      // Artifact kind is immutable. Check membership before parsing bytes, then verify membership and revision again at the write.
      const kind = await withProjectRead(db, person, projectId, async ({ tx }) => {
        if (!uuid.safeParse(artifactId).success) throw new ProjectError("Artifact not found.");
        const [artifact] = await queryRows(
          tx,
          artifactRowSchema.pick({ kind: true }),
          "SELECT kind FROM project_artifacts WHERE project_id=$1 AND id=$2",
          [projectId, artifactId],
        );
        if (!artifact) throw new ProjectError("Artifact not found.");
        return artifact.kind;
      });
      const { name, mediaType } = await validateUpload(kind, file);
      return db.transaction(async (tx) => {
        const current = await lock(tx, person, projectId, artifactId, revision);
        if (current.kind === "image" && current.files.length >= 6)
          throw new ProjectError("An image artifact can contain up to six images.");
        await snapshot(tx, person, current);
        if (current.kind === "markdown")
          await retireFiles(
            tx,
            projectId,
            artifactId,
            current.files.map((file) => file.id),
          );
        await tx.query(
          "INSERT INTO artifact_files(id,project_id,artifact_id,name,media_type,data,created_by) VALUES($1,$2,$3,$4,$5,$6,$7)",
          [
            randomUUID(),
            projectId,
            artifactId,
            name,
            mediaType,
            Buffer.from(file.data),
            person.userId,
          ],
        );
        return updated(tx, person, projectId, artifactId);
      });
    },
    removeFile: (
      person: Actor,
      projectId: string,
      artifactId: string,
      revision: number,
      fileId: string,
    ) =>
      db.transaction(async (tx) => {
        const current = await lock(tx, person, projectId, artifactId, revision);
        if (!current.files.some((file) => file.id === fileId))
          throw new ProjectError("Artifact file not found.");
        if (current.shirt?.layout.layers.some((layer) => layer.fileId === fileId))
          throw new ProjectError("Remove this artwork from its print areas first.");
        ready(
          current.kind,
          current.status,
          current.github_url,
          current.files.length - 1,
          current.shirt?.layout.ink?.some((s) => s.tool === "paint"),
        );
        await snapshot(tx, person, current);
        await retireFiles(tx, projectId, artifactId, [fileId]);
        return updated(tx, person, projectId, artifactId);
      }),
    file: (person: Actor, projectId: string, artifactId: string, fileId: string) =>
      db.transaction(async (tx) => {
        await membership(tx, person, projectId);
        if (!uuid.safeParse(artifactId).success || !uuid.safeParse(fileId).success)
          throw new ProjectError("Artifact file not found.");
        const row = (
          await queryRows(
            tx,
            artifactFileSchema.extend({ data: z.instanceof(Uint8Array) }),
            `SELECT id,name,media_type,size,data FROM artifact_files WHERE project_id=$1 AND artifact_id=$2 AND id=$3
            UNION ALL
            SELECT id,name,media_type,size,data FROM artifact_retired_files WHERE project_id=$1 AND artifact_id=$2 AND id=$3`,
            [projectId, artifactId, fileId],
          )
        )[0];
        if (!row) throw new ProjectError("Artifact file not found.");
        return row;
      }),
    remove: (
      person: Actor,
      projectId: string,
      artifactId: string,
      revision: number,
      confirmation: string,
    ) =>
      db.transaction(async (tx) => {
        const current = await lock(tx, person, projectId, artifactId, revision);
        if (confirmation !== current.name)
          throw new ProjectError("Enter the exact artifact name to delete it.");
        await tx.query("DELETE FROM project_artifacts WHERE project_id=$1 AND id=$2", [
          projectId,
          artifactId,
        ]);
        await recordActivity(tx, person, projectId, "artifact_deleted");
      }),
  };
}

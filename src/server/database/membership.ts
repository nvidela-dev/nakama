import { z } from "zod";
import type { Actor } from "@/shared/contracts/actor";
import { ProjectError } from "@/shared/contracts/errors";
import { membershipSchema } from "./row-schemas";
import { queryRows } from "./query";
import type { Database, Queryable } from "./database";

const uuid = z.uuid();
export function requireActor(actor: Actor) {
  if (!actor.userId) throw new ProjectError("Please sign in to continue.");
}
export async function membership(
  tx: Queryable,
  actor: Actor,
  projectId: string,
  ownerOnly = false,
) {
  requireActor(actor);
  if (!uuid.safeParse(projectId).success) throw new ProjectError("Project not found.");
  const rows = await queryRows(
    tx,
    membershipSchema,
    "SELECT role FROM project_memberships WHERE project_id = $1 AND user_id = $2 FOR SHARE",
    [projectId, actor.userId],
  );
  if (!rows[0] || (ownerOnly && rows[0].role !== "owner"))
    throw new ProjectError("Project not found or access is no longer available.");
  return rows[0];
}
export async function requireProjectEditor(tx: Queryable, actor: Actor, projectId: string) {
  const member = await membership(tx, actor, projectId);
  if (member.role === "viewer")
    throw new ProjectError("You have read-only access to this project.");
  return member;
}
/** Only the signed-in member's active roster entries can change. */
export async function refreshMemberLabel(db: Queryable, actor: Actor, projectId?: string) {
  requireActor(actor);
  if (!actor.displayName || !actor.profileLabelUpdatedAt) return;
  if (projectId !== undefined && !uuid.safeParse(projectId).success)
    throw new ProjectError("Project not found.");
  await db.query(
    `UPDATE project_memberships SET display_name=$2,profile_label_updated_at=$3
    WHERE user_id=$1 AND (profile_label_updated_at IS NULL OR profile_label_updated_at<$3)
    ${projectId === undefined ? "" : "AND project_id=$4"}`,
    projectId === undefined
      ? [actor.userId, actor.displayName, actor.profileLabelUpdatedAt]
      : [actor.userId, actor.displayName, actor.profileLabelUpdatedAt, projectId],
  );
}
const verifiedProject = Symbol("verified project membership");
export type ProjectRead = {
  readonly [verifiedProject]: true;
  readonly tx: Queryable;
  readonly actor: Actor;
  readonly projectId: string;
  readonly role: Awaited<ReturnType<typeof membership>>["role"];
};
export function withProjectRead<T>(
  db: Database,
  actor: Actor,
  projectId: string,
  read: (scope: ProjectRead) => Promise<T>,
  options?: { refreshMemberLabel: boolean },
) {
  return db.transaction(async (tx) => {
    if (options?.refreshMemberLabel) await refreshMemberLabel(tx, actor, projectId);
    const { role } = await membership(tx, actor, projectId);
    return read({ [verifiedProject]: true, tx, actor, projectId, role });
  });
}

export async function lockProject(
  tx: Queryable,
  person: Actor,
  projectId: string,
  mode: "read" | "write",
) {
  const member =
    mode === "write"
      ? await requireProjectEditor(tx, person, projectId)
      : await membership(tx, person, projectId);
  await tx.query(
    mode === "write"
      ? "SELECT id FROM projects WHERE id=$1 FOR UPDATE"
      : "SELECT id FROM projects WHERE id=$1 FOR SHARE",
    [projectId],
  );
  return member;
}

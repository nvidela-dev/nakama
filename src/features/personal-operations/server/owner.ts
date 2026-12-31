"use server";
import { notFound } from "next/navigation";
import { currentAdmittedActor, currentIsAdmin } from "@/features/access/server/auth";
import { database } from "@/server/database/db";
import { observeAction } from "@/server/observability/request-observability";
import { z } from "zod";
import { emptyHouse, validHouse, type House } from "../model";
async function owner() {
  const actor = await currentAdmittedActor();
  if (!actor || !(await currentIsAdmin())) notFound();
  return actor.userId;
}
export async function readHouse() {
  return observeAction("personal-operations.read", async () => {
    const user = await owner();
    const { rows } = await database().query(
      "SELECT state, revision FROM personal_operations_home WHERE owner_id=$1",
      [user],
    );
    const row = rows.length
      ? z.object({ state: z.unknown(), revision: z.number().int().positive() }).parse(rows[0])
      : undefined;
    if (!row) return { house: emptyHouse, revision: 0, now: Date.now() };
    if (!validHouse(row.state) || !Number.isInteger(row.revision))
      throw Error("Invalid home state");
    return { house: row.state, revision: row.revision, now: Date.now() };
  });
}
export async function saveHouse(house: House, revision: number) {
  return observeAction("personal-operations.save", async () => {
    const user = await owner();
    if (
      !validHouse(house) ||
      !Number.isInteger(revision) ||
      revision < 0 ||
      JSON.stringify(house).length > 1000000
    )
      throw Error("Invalid home state");
    const { rows } = await database().query(
      "INSERT INTO personal_operations_home(owner_id,state,revision) SELECT $1,$2::jsonb,1 WHERE $3=0 OR EXISTS (SELECT 1 FROM personal_operations_home WHERE owner_id=$1) ON CONFLICT(owner_id) DO UPDATE SET state=EXCLUDED.state,revision=personal_operations_home.revision+1,updated_at=now() WHERE personal_operations_home.revision=$3 RETURNING revision",
      [user, JSON.stringify(house), revision],
    );
    const row = rows.length
      ? z.object({ revision: z.number().int().positive() }).parse(rows[0])
      : undefined;
    if (!row || !Number.isInteger(row.revision)) throw Error("Home changed in another session");
    return { revision: row.revision };
  });
}

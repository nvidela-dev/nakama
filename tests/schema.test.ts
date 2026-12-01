import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { projectService } from "../src/features/projects/server/projects";
import { artifactService } from "../src/features/artifacts/server/artifacts";
import type { Database } from "../src/server/database/database";
import { queryRows, required } from "../src/server/database/query";
import { projectTaskSchema } from "@/features/tasks/server/schemas";
const actor = { userId: "schema-owner", verifiedEmails: [] };
const files = async () => (await readdir("migrations")).filter((f) => f.endsWith(".sql")).sort();
const migrate = async (sql: PGlite, through = "999") => {
  for (const name of await files())
    if (name <= through) await sql.exec(await readFile(`migrations/${name}`, "utf8"));
};
const database = (sql: PGlite): Database => ({
  query: (q, v) => sql.query(q, v),
  transaction: (work) => sql.transaction((tx) => work(tx)),
});
test("generated table types and enum values exactly match a fresh database built from migrations", () => {
  execFileSync(process.execPath, ["--import", "tsx", "scripts/database-types.ts", "--check"], {
    stdio: "pipe",
  });
});
test("populated migration preserves artifact tasks, ordering, file bytes, revisions and unrelated project data", async () => {
  const sql = new PGlite();
  try {
    await migrate(sql, "009_project_lineage.sql");
    const db = database(sql),
      project = await projectService(db).create(actor, {
        name: "Migration fixture",
        description: "Synthetic only",
      });
    const artifact = randomUUID(),
      file = randomUUID(),
      tasks = [
        { id: randomUUID(), title: "First", status: "in_progress" },
        { id: randomUUID(), title: "Second", status: "done" },
      ];
    await sql.query(
      "INSERT INTO project_artifacts(id,project_id,name,kind,status,tasks,revision,created_by,updated_by) VALUES($1,$2,'Images','image','ready',$3::jsonb,7,$4,$4)",
      [artifact, project, JSON.stringify(tasks), actor.userId],
    );
    const bytes = Buffer.from("Synthetic stored file bytes");
    await sql.query(
      "INSERT INTO artifact_files(id,project_id,artifact_id,name,media_type,data,size,created_by) VALUES($1,$2,$3,'fixture.png','image/png',$4,$5,$6)",
      [file, project, artifact, bytes, bytes.length, actor.userId],
    );
    const before = (
      await sql.query("SELECT id,name,description,created_at FROM projects ORDER BY id")
    ).rows;
    for (const name of await files())
      if (name > "009_project_lineage.sql") {
        const migration = await readFile(`migrations/${name}`, "utf8");
        await sql.transaction((tx) => tx.exec(migration));
      }
    assert.deepEqual(
      (await sql.query("SELECT id,name,description,created_at FROM projects ORDER BY id")).rows,
      before,
    );
    assert.equal((await projectService(db).get(actor, project)).archived, false);
    await projectService(db).setArchived(actor, project, true);
    const directReferences = await sql.query<{ name: string; action: string }>(
      "SELECT conname AS name, confdeltype AS action FROM pg_constraint WHERE contype='f' AND confrelid='projects'::regclass",
    );
    assert.ok(directReferences.rows.length > 0);
    assert.deepEqual(
      directReferences.rows.filter((row) => row.action !== "c"),
      [],
    );
    const detail = await artifactService(db).get(actor, project, artifact);
    assert.deepEqual(detail.tasks, tasks);
    assert.equal(detail.revision, 7);
    assert.equal(detail.status, "ready");
    assert.deepEqual(
      Buffer.from((await artifactService(db).file(actor, project, artifact, file)).data),
      bytes,
    );
    assert.equal(required(detail.files[0]).size, bytes.length);
    const reordered = await artifactService(db).tasks(actor, project, artifact, 7, [
      required(tasks[1]),
      required(tasks[0]),
    ]);
    assert.deepEqual(reordered.tasks, [tasks[1], tasks[0]]);
    assert.equal(reordered.revision, 8);
    assert.equal(
      (
        await sql.query(
          "SELECT 1 FROM information_schema.columns WHERE table_name='project_artifacts' AND column_name='tasks'",
        )
      ).rows.length,
      0,
    );
    await assert.rejects(sql.query("UPDATE artifact_files SET size=1 WHERE id=$1", [file]));
    await projectService(db).deleteProject(actor, project, "Migration fixture");
    assert.equal((await sql.query("SELECT 1 FROM artifact_tasks")).rows.length, 0);
    assert.equal((await sql.query("SELECT 1 FROM artifact_files")).rows.length, 0);
  } finally {
    await sql.close();
  }
});
test("invalid legacy JSON fails migration atomically without discarding the original tasks", async () => {
  const sql = new PGlite();
  try {
    await migrate(sql, "009_project_lineage.sql");
    const project = await projectService(database(sql)).create(actor, {
        name: "Invalid migration fixture",
        description: "Synthetic only",
      }),
      artifact = randomUUID();
    const tasks = [{ id: "not-a-uuid", title: "Original preserved", status: "ready" }];
    await sql.query(
      "INSERT INTO project_artifacts(id,project_id,name,kind,tasks,created_by,updated_by) VALUES($1,$2,'Draft','image',$3::jsonb,$4,$4)",
      [artifact, project, JSON.stringify(tasks), actor.userId],
    );
    const migration = await readFile("migrations/010_relational_artifact_tasks.sql", "utf8");
    await assert.rejects(sql.transaction((tx) => tx.exec(migration)));
    assert.deepEqual(
      required(
        (
          await sql.query<{ tasks: unknown }>("SELECT tasks FROM project_artifacts WHERE id=$1", [
            artifact,
          ])
        ).rows[0],
      ).tasks,
      tasks,
    );
    assert.equal(
      required(
        (
          await sql.query<{ table_name: string | null }>(
            "SELECT to_regclass('artifact_tasks')::text AS table_name",
          )
        ).rows[0],
      ).table_name,
      null,
    );
  } finally {
    await sql.close();
  }
});
test("database guards reject invalid statuses, cross-project references, cycles and missing ready outputs", async () => {
  const sql = new PGlite();
  try {
    await migrate(sql);
    const db = database(sql),
      projects = projectService(db),
      artifacts = artifactService(db);
    const a = await projects.create(actor, {
        name: "Integrity A",
        description: "Synthetic only",
      }),
      b = await projects.create(actor, {
        name: "Integrity B",
        description: "Synthetic only",
      }),
      c = await projects.create(actor, {
        name: "Integrity C",
        description: "Synthetic only",
      });
    await assert.rejects(
      sql.query("UPDATE project_memberships SET role='admin' WHERE project_id=$1", [a]),
    );
    await sql.query(
      "INSERT INTO project_links(source_id,child_id,created_by) VALUES($1,$2,$4),($2,$3,$4)",
      [a, b, c, actor.userId],
    );
    await assert.rejects(
      sql.query("INSERT INTO project_links(source_id,child_id,created_by) VALUES($1,$2,$3)", [
        c,
        a,
        actor.userId,
      ]),
    );
    const parent = randomUUID(),
      child = randomUUID();
    await sql.query(
      "INSERT INTO project_tasks(project_id,id,parent_id,title,created_by,updated_by) VALUES($1,$2,NULL,'Parent',$4,$4),($1,$3,$2,'Child',$4,$4)",
      [a, parent, child, actor.userId],
    );
    await assert.rejects(
      sql.query("UPDATE project_tasks SET parent_id=$1 WHERE project_id=$2 AND id=$3", [
        child,
        a,
        parent,
      ]),
    );
    await assert.rejects(
      sql.query("UPDATE project_tasks SET parent_id=id WHERE project_id=$1", [a]),
    );
    const comment = randomUUID();
    await sql.query(
      "INSERT INTO project_comments(id,project_id,author_id,author_name,content) VALUES($1,$2,$3,'Owner','Synthetic')",
      [comment, a, actor.userId],
    );
    await assert.rejects(
      sql.query(
        "INSERT INTO project_activity(id,project_id,kind,actor_id,actor_name,comment_id) VALUES($1,$2,'comment_created',$3,'Owner',$4)",
        [randomUUID(), b, actor.userId, comment],
      ),
    );
    const artifact = await artifacts.create(actor, a, {
      name: "Draft",
      kind: "image",
    });
    await assert.rejects(
      sql.query("UPDATE project_artifacts SET status='ready' WHERE id=$1", [artifact]),
    );
    assert.equal((await artifacts.get(actor, a, artifact)).status, "in_progress");
    await assert.rejects(
      sql.query("UPDATE project_artifacts SET kind='markdown' WHERE id=$1", [artifact]),
    );
    const file = randomUUID();
    await assert.rejects(
      sql.query(
        "INSERT INTO artifact_files(id,project_id,artifact_id,name,media_type,data,created_by) VALUES($1,$2,$3,'bad.md','text/markdown',$4,$5)",
        [file, a, artifact, Buffer.from("Bad image kind"), actor.userId],
      ),
    );
    await sql.transaction(async (tx) => {
      await tx.query("UPDATE project_artifacts SET status='ready' WHERE id=$1", [artifact]);
      await tx.query(
        "INSERT INTO artifact_files(id,project_id,artifact_id,name,media_type,data,created_by) VALUES($1,$2,$3,'fixture.png','image/png',$4,$5)",
        [file, a, artifact, Buffer.from("Synthetic bytes"), actor.userId],
      );
    });
    await assert.rejects(sql.query("DELETE FROM artifact_files WHERE id=$1", [file]));
    assert.equal((await artifacts.get(actor, a, artifact)).files.length, 1);
    await sql.transaction(async (tx) => {
      await tx.query("DELETE FROM artifact_files WHERE id=$1", [file]);
      await tx.query("UPDATE project_artifacts SET status='in_progress' WHERE id=$1", [artifact]);
    });
    assert.equal((await artifacts.get(actor, a, artifact)).files.length, 0);
    await assert.rejects(
      sql.query(
        "INSERT INTO artifact_tasks(project_id,artifact_id,id,position,title,status) VALUES($1,$2,$3,0,'Wrong project','ready')",
        [b, artifact, randomUUID()],
      ),
    );
    await assert.rejects(
      sql.query(
        "INSERT INTO artifact_tasks(project_id,artifact_id,id,position,title,status) VALUES($1,$2,$3,100,'Too many','ready')",
        [a, artifact, randomUUID()],
      ),
    );
  } finally {
    await sql.close();
  }
});
test("query decoders fail closed without including row contents in errors", async () => {
  const tx = {
    query: async () => ({
      rows: [
        {
          id: randomUUID(),
          parent_id: null,
          title: "PRIVATE SYNTHETIC TITLE",
          status: "forged",
          collapsed: false,
          created_at: new Date(),
          updated_at: new Date(),
        },
      ],
    }),
  };
  await assert.rejects(queryRows(tx, projectTaskSchema, "Synthetic query"), (error: Error) => {
    assert.equal(error.message, "Database result does not match its declared schema.");
    assert.ok(!error.message.includes("PRIVATE"));
    return true;
  });
});

test("artifact library returns task counts without titles and bulk saves have bounded round trips", async () => {
  const sql = new PGlite();
  try {
    await migrate(sql);
    const db = database(sql),
      project = await projectService(db).create(actor, {
        name: "Payload fixture",
        description: "Synthetic only",
      });
    const artifact = await artifactService(db).create(actor, project, {
      name: "Task summary",
      kind: "image",
    });
    let calls = 0;
    const measured: Database = {
      query: db.query,
      transaction: (work) =>
        db.transaction((tx) =>
          work({
            query: (q, v) => {
              calls++;
              return tx.query(q, v);
            },
          }),
        ),
    };
    const tasks = Array.from({ length: 100 }, (_, i) => ({
      id: randomUUID(),
      title: `SYNTHETIC PRIVATE TASK ${i} ` + "x".repeat(250),
      status: i % 2 ? "ready" : "done",
    }));
    const saved = await artifactService(measured).tasks(actor, project, artifact, 1, tasks);
    assert.equal(saved.tasks.length, 100);
    assert.ok(calls <= 20, `100 tasks required ${calls} queries`);
    const card = required((await artifactService(db).list(actor, project))[0]);
    assert.equal(card.task_count, 100);
    assert.equal(card.done_task_count, 50);
    assert.ok(!("tasks" in card));
    assert.ok(!JSON.stringify(card).includes("SYNTHETIC PRIVATE TASK"));
    const reordered = await artifactService(db).tasks(
      actor,
      project,
      artifact,
      saved.revision,
      [...tasks].reverse(),
    );
    assert.deepEqual(
      reordered.tasks.map((task) => task.id),
      tasks.map((task) => task.id).reverse(),
    );
  } finally {
    await sql.close();
  }
});

test("redundant-index migration preserves task data, ordering and unique positions", async () => {
  const sql = new PGlite();
  try {
    await migrate(sql, "012_graph_and_artifact_guards.sql");
    const projectId = await projectService(database(sql)).create(actor, {
      name: "Index fixture",
      description: "Synthetic only",
    });
    await sql.query(
      "INSERT INTO project_tasks(id,project_id,title,created_by,updated_by) VALUES($1,$3,'First',$4,$4),($2,$3,'Second',$4,$4)",
      [randomUUID(), randomUUID(), projectId, actor.userId],
    );
    const before = (await sql.query("SELECT * FROM project_tasks ORDER BY position")).rows;
    const migration = await readFile("migrations/013_remove_redundant_task_index.sql", "utf8");
    await sql.transaction((tx) => tx.exec(migration));
    assert.deepEqual(
      (await sql.query("SELECT * FROM project_tasks ORDER BY position")).rows,
      before,
    );
    const indexes = (
      await sql.query<{ indexname: string }>(
        "SELECT indexname FROM pg_indexes WHERE tablename='project_tasks'",
      )
    ).rows.map((row) => row.indexname);
    assert.ok(!indexes.includes("project_tasks_order"));
    assert.ok(indexes.includes("task_sibling_order"));
    await assert.rejects(
      sql.query(
        "INSERT INTO project_tasks(id,project_id,position,title,created_by,updated_by) OVERRIDING SYSTEM VALUE SELECT $1,project_id,position,'Duplicate',$2,$2 FROM project_tasks WHERE project_id=$3 ORDER BY position LIMIT 1",
        [randomUUID(), actor.userId, projectId],
      ),
      (error: unknown) => {
        assert.ok(error && typeof error === "object" && "code" in error);
        return error.code === "23505";
      },
    );
  } finally {
    await sql.close();
  }
});

test("workspace upgrade normalizes legacy section comments and retains their scope for older writers", async () => {
  const sql = new PGlite();
  try {
    await migrate(sql, "034_private_prospect_review.sql");
    const db = database(sql);
    const project = await projectService(db).create(actor, {
      name: "Legacy comments",
      description: "Synthetic migration fixture",
    });
    const { guidanceService } = await import("../src/features/guidance/server/guidance");
    await guidanceService(db).select(actor, project, "creative");
    const insert = `INSERT INTO project_comments (id,project_id,flow_id,stage_id,node_id,author_id,author_name,content)
      VALUES($1,$2,'creative',$3,$4,'historical-author','Original name','Original comment')`;
    const task = randomUUID(),
      artifact = randomUUID(),
      node = randomUUID();
    for (const [id, stage, child] of [
      [task, "tasks", null],
      [artifact, "artifacts", null],
      [node, "spark", "spark-name"],
    ]) {
      await sql.query(insert, [id, project, stage, child]);
    }
    await sql.exec(await readFile("migrations/035_workspace_read_integrity.sql", "utf8"));
    const rolling = randomUUID();
    await sql.query(insert, [rolling, project, "tasks", null]);
    for (const id of [task, artifact, rolling, node]) {
      const row = required(
        (
          await sql.query("SELECT flow_id,author_name,content FROM project_comments WHERE id=$1", [
            id,
          ])
        ).rows[0],
      );
      assert.deepEqual(row, {
        flow_id: id === node ? "creative" : null,
        author_name: "Original name",
        content: "Original comment",
      });
    }
    await assert.rejects(sql.query(insert, [randomUUID(), project, "artifacts", "invalid-child"]));
    assert.deepEqual(
      (
        await sql.query(
          "SELECT is_nullable FROM information_schema.columns WHERE table_name='artifact_files' AND column_name='size'",
        )
      ).rows,
      [{ is_nullable: "NO" }],
    );
    assert.equal(
      (
        await sql.query(
          "SELECT indexname FROM pg_indexes WHERE indexname IN ('invitations_by_project','comments_by_project_active')",
        )
      ).rows.length,
      2,
    );
    await sql.exec(await readFile("migrations/036_membership_profile_label.sql", "utf8"));
    const captured = await sql.query<{ author_name: string }>(
      "SELECT author_name FROM answer_revisions WHERE project_id=$1",
      [project],
    );
    assert.ok(captured.rows.length > 0);
    const label = required(
      (
        await sql.query<{ display_name: string }>(
          "SELECT display_name FROM project_memberships WHERE project_id=$1 AND user_id=$2",
          [project, actor.userId],
        )
      ).rows[0],
    ).display_name;
    assert.ok(captured.rows.every((row) => row.author_name === label));
    await projectService(db).deleteProject(actor, project, "Legacy comments");
    assert.deepEqual(
      (await sql.query("SELECT id FROM project_comments WHERE project_id=$1", [project])).rows,
      [],
    );
  } finally {
    await sql.close();
  }
});

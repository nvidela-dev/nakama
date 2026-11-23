import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { projectService } from "../src/features/projects/server/projects";
import { projectLinksService } from "../src/features/projects/server/project-links";
import { openQuestionEvidence } from "../src/features/guidance/server/question-evidence";
import { guidanceService } from "../src/features/guidance/server/guidance";
import { collaborationService } from "../src/features/collaboration/server/collaboration";
import { taskService } from "../src/features/tasks/server/tasks";
import { artifactService } from "../src/features/artifacts/server/artifacts";
import { experimentService } from "../src/features/experiments/server/experiments";
import { required } from "../src/server/database/query";
import type { Database } from "../src/server/database/database";

const sql = new PGlite();
const db: Database = {
  query: (query, values) => sql.query(query, values),
  transaction: (work) => sql.transaction((tx) => work(tx)),
};
const projects = projectService(db);
const guidance = guidanceService(db);
const collaboration = collaborationService(db);
const tasks = taskService(db);
const artifacts = artifactService(db);
const experiments = experimentService(db);
const links = projectLinksService(db);
const user = (name: string) => ({
  userId: name.toLowerCase(),
  displayName: name,
  verifiedEmails: [name.toLowerCase() + "@example.com"],
});
const owner = user("Owner"),
  bob = user("Bob"),
  lead = user("Lead"),
  viewer = user("Reader");
const readonly = /read-only access/;
const answer = (content: string, revision = 0) => ({
  content,
  status: "answered",
  choice: "",
  revision,
});
before(async () => {
  for (const file of (await readdir("migrations")).filter((name) => name.endsWith(".sql")).sort())
    await sql.exec(await readFile(`migrations/${file}`, "utf8"));
});
after(() => sql.close());

test("Viewer invitation and downgrade gate shared writes; removed contributors keep attributed records and lose direct reads", async () => {
  const id = await projects.create(owner, {
    name: "Shared",
    description: "Synthetic project fixture",
  });
  const foreignId = await projects.create(bob, {
    name: "Foreign",
    description: "Unrelated project",
  });
  await guidance.select(owner, id, "creative");
  await projects.accept(bob, (await projects.invite(owner, id, bob.verifiedEmails[0])).token);
  assert.equal((await projects.get(bob, id)).role, "member");
  const invitation = await projects.invite(owner, id, viewer.verifiedEmails[0], "viewer");
  await assert.rejects(projects.get(viewer, id));
  await assert.rejects(projects.accept(lead, invitation.token));
  await projects.accept(viewer, invitation.token);
  assert.equal((await projects.get(viewer, id)).role, "viewer");
  await assert.rejects(projects.get(viewer, foreignId));
  await guidance.save(bob, id, "inspiration", answer("Contributor answer"), {
    name: "😀".repeat(200) + ".md",
    data: Buffer.from("# Evidence"),
  });
  const evidence = required((await guidance.history(bob, id, "inspiration"))[0]?.evidence);
  const extraEvidence = { name: "another.md", data: Buffer.from("# Must not write") };
  const commentId = await collaboration.post(bob, id, {}, "Contributor comment");
  const artifactId = await artifacts.create(bob, id, {
    name: "Contributor upload",
    kind: "markdown",
  });
  const art = await artifacts.upload(bob, id, artifactId, 1, {
    name: "note.md",
    data: Buffer.from("# Kept"),
  });
  const fileId = required(art.files[0]).id;
  const replacement = await artifacts.upload(bob, id, artifactId, art.revision, {
    name: "😀".repeat(200) + ".md",
    data: Buffer.from("# Current"),
  });
  const currentId = required(replacement.files[0]).id;
  const current = await artifacts.get(viewer, id, artifactId);
  assert.equal(current.files[0]?.name, "😀".repeat(177) + ".md");
  assert.equal(current.markdown, "# Current");
  assert.equal(current.versions?.[0]?.files[0]?.id, fileId);
  assert.equal(
    (await openQuestionEvidence(db, viewer, id, "inspiration", evidence.id)).name,
    "😀".repeat(177) + ".md",
  );
  assert.ok((await tasks.list(viewer, id)).tasks instanceof Array);
  assert.ok((await experiments.list(viewer, id)) instanceof Array);
  assert.equal(
    (await guidance.history(viewer, id, "inspiration"))[0]?.content,
    "Contributor answer",
  );
  assert.equal(
    (await collaboration.comments(viewer, id, {})).items[0]?.content,
    "Contributor comment",
  );
  assert.equal(
    Buffer.from((await artifacts.file(viewer, id, artifactId, fileId)).data).toString(),
    "# Kept",
  );
  await projects.changeMemberRole(owner, id, bob.userId, "viewer");
  await Promise.all([
    assert.rejects(guidance.save(bob, id, "inspiration", answer("No", 1), extraEvidence), readonly),
    assert.rejects(collaboration.change(bob, id, commentId, 1, "delete", ""), readonly),
    assert.rejects(collaboration.post(viewer, id, {}, "No edit"), readonly),
    assert.rejects(tasks.change(viewer, id, 0, { kind: "add", title: "No edit" }), readonly),
    assert.rejects(artifacts.create(viewer, id, { name: "No edit", kind: "markdown" }), readonly),
    assert.rejects(
      artifacts.upload(bob, id, artifactId, art.revision, {
        name: "replacement.md",
        data: Buffer.from("# No"),
      }),
      readonly,
    ),
    assert.rejects(experiments.create(viewer, id, {}), readonly),
    assert.rejects(links.change(bob, id, foreignId), readonly),
    assert.rejects(projects.remove(bob, id, viewer.userId)),
  ]);
  await projects.changeMemberRole(owner, id, bob.userId, "member");
  await guidance.save(bob, id, "inspiration", answer("Contributor update", 1));
  await projects.remove(owner, id, bob.userId);
  await assert.rejects(projects.get(bob, id));
  await assert.rejects(guidance.history(bob, id, "inspiration"));
  await assert.rejects(collaboration.comments(bob, id, {}));
  await assert.rejects(artifacts.get(bob, id, artifactId));
  await assert.rejects(artifacts.file(bob, id, artifactId, fileId));
  await assert.rejects(artifacts.file(bob, id, artifactId, currentId));
  await assert.rejects(openQuestionEvidence(db, bob, id, "inspiration", evidence.id));
  await assert.rejects(openQuestionEvidence(db, viewer, foreignId, "inspiration", evidence.id));
  await assert.rejects(openQuestionEvidence(db, viewer, id, "wrong-node", evidence.id));
  assert.equal(
    Buffer.from(
      (await openQuestionEvidence(db, viewer, id, "inspiration", evidence.id)).data,
    ).toString(),
    "# Evidence",
  );
  assert.equal(
    (await artifacts.get(viewer, id, artifactId)).versions?.[0]?.files[0]?.author,
    bob.displayName,
  );
  assert.equal((await guidance.history(viewer, id, "inspiration"))[0]?.author_id, bob.userId);
  assert.equal(
    (await projects.people(viewer, id)).formerMembers.find((m) => m.user_id === bob.userId)
      ?.display_name,
    bob.displayName,
  );
  assert.equal(
    (await collaboration.activity(viewer, id)).items.find((a) => a.kind === "answer_saved")
      ?.actor_name,
    bob.displayName,
  );
  assert.equal(
    (await collaboration.comments(viewer, id, {})).items[0]?.author_name,
    bob.displayName,
  );
  assert.equal((await artifacts.get(viewer, id, artifactId)).files[0]?.author, bob.displayName);
  assert.equal(
    Buffer.from((await artifacts.file(viewer, id, artifactId, fileId)).data).toString(),
    "# Kept",
  );
});
test("ownership changes only between the current owner and an active collaborator and retains project invitations", async () => {
  const id = await projects.create(owner, {
    name: "Ownership",
    description: "Synthetic transfer fixture",
  });
  const recipient = user("Receiver"),
    uninvolved = user("Uninvolved"),
    newMember = user("Pending");
  for (const person of [recipient, uninvolved]) {
    await projects.accept(
      person,
      (await projects.invite(owner, id, person.verifiedEmails[0])).token,
    );
  }
  await projects.accept(
    viewer,
    (await projects.invite(owner, id, viewer.verifiedEmails[0], "viewer")).token,
  );
  const pending = await projects.invite(owner, id, newMember.verifiedEmails[0], "viewer");
  for (const invalid of [owner, newMember, viewer, lead])
    await assert.rejects(projects.transferOwnership(owner, id, invalid.userId));
  await assert.rejects(projects.transferOwnership(recipient, id, owner.userId));
  const results = await Promise.allSettled([
    projects.transferOwnership(owner, id, recipient.userId),
    projects.transferOwnership(owner, id, uninvolved.userId),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const selected = results[0]?.status === "fulfilled" ? recipient : uninvolved;
  const other = selected === recipient ? uninvolved : recipient;
  assert.equal((await projects.get(selected, id)).role, "owner");
  assert.equal((await projects.get(owner, id)).role, "member");
  assert.equal((await projects.get(other, id)).role, "member");
  assert.equal((await projects.get(viewer, id)).role, "viewer");
  assert.equal(
    (await projects.people(selected, id)).members.filter((x) => x.role === "owner").length,
    1,
  );
  await assert.rejects(projects.invite(owner, id, "unauthorized@example.com"));
  await projects.accept(newMember, pending.token);
  assert.equal((await projects.get(newMember, id)).role, "viewer");
  assert.equal(
    (await collaboration.activity(selected, id)).items.find(
      (a) => a.kind === "ownership_transferred",
    )?.subject_name,
    selected.displayName,
  );
});

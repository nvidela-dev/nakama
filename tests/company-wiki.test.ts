import assert from "node:assert/strict";
import test from "node:test";
import { readPrivateWiki } from "../src/features/company-wiki/model";
import { privateRoute } from "../src/server/auth-config";

const row = { label: "Example", text: "An internal example only." };
const wiki = {
  updated: "2026-12-01",
  title: "Fixture only",
  summary: "Private strategy sample.",
  highlights: [row],
  sections: [
    { id: "direction", title: "Direction", intro: "Direction example.", rows: [row] },
    {
      id: "execution",
      title: "Execution",
      intro: "Execution example.",
      rows: [row],
      diagram: { title: "Workflow", steps: [row, { ...row, label: "Second" }] },
    },
  ],
};

test("the Company Wiki cannot read its data until the owner check succeeds", async () => {
  let reads = 0;
  const read = () => (++reads, JSON.stringify(wiki));
  const unauthorized = new Error("Not found");
  await assert.rejects(
    readPrivateWiki(async () => {
      throw unauthorized;
    }, read),
    unauthorized,
  );
  assert.equal(reads, 0);
  assert.deepEqual(await readPrivateWiki(async () => undefined, read), wiki);
  assert.equal(reads, 1);
  assert.ok(privateRoute("/company-wiki"));
  assert.ok(privateRoute("/company-wiki/example"));
  assert.equal(privateRoute("/company-wiki-public"), false);
});

test("the wiki fails closed on missing or malformed snapshots and ignores unrecognized fields", async () => {
  const owner = async () => undefined;
  assert.equal(await readPrivateWiki(owner, () => undefined), null);
  assert.equal(await readPrivateWiki(owner, () => "{"), null);
  assert.equal(await readPrivateWiki(owner, () => " ".repeat(56001)), null);
  const duplicate = { ...wiki, sections: [wiki.sections[0], wiki.sections[0]] };
  assert.equal(await readPrivateWiki(owner, () => JSON.stringify(duplicate)), null);
  assert.deepEqual(
    await readPrivateWiki(owner, () => JSON.stringify({ ...wiki, attachment: "no" })),
    wiki,
  );
});

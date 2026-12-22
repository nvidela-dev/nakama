import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { Database } from "@/server/database/database";
import {
  publication,
  reconciles,
  taxonomy,
  type Publication,
  type Snapshot,
} from "@/features/finance/schemas";
import { fingerprint } from "@/features/finance/server/publish";
import { publicationRequest } from "@/features/finance/server/publisher";
import { readReport } from "@/features/finance/server/read";
import { privateRoute } from "@/server/auth-config";

const owner = "synthetic-owner",
  actor = { userId: owner, verifiedEmails: [] };
const token = randomBytes(32).toString("base64url");
const parent = randomUUID(),
  child = randomUUID();
const categories = ["Example group", "Example child", "Unused / label"].map((name, i) => ({
  category_id: [parent, child][i] ?? randomUUID(),
  display_name: name,
  legacy_key: name,
  parent_category_id: null,
  budget_parent_category_id: i === 1 ? parent : null,
  lifecycle_state: "unknown" as const,
}));
const example: Snapshot = {
  kind: "weekly",
  period_start: "2024-02-26",
  period_end: "2024-03-04",
  data_cutoff: "2024-03-04",
  timezone: "America/Montevideo",
  source_state: "fresh",
  source_checked_at: "2024-03-04T04:00:00Z",
  previous_id: null,
  currencies: [
    {
      currency: "USD",
      purchases: "0.30",
      categories: [
        { category_id: parent, purchases: "0.10" },
        { category_id: child, purchases: "0.20" },
      ],
    },
    {
      currency: "UYU",
      purchases: "9007199254740993.000001",
      categories: [{ category_id: child, purchases: "9007199254740993.000001" }],
    },
  ],
  budgets: [
    {
      category_id: parent,
      currency: "USD",
      basis: "payday",
      starts_at: "2024-02-20T10:00:00Z",
      ends_at: null,
      limit_amount: "0",
      used: "0.50",
      components: [
        { category_id: parent, purchases: "0.30" },
        { category_id: child, purchases: "0.20" },
      ],
    },
  ],
};
function batch(): Extract<Publication, { schema_version: 1 }> {
  return {
    schema_version: 1,
    classification_version: randomUUID(),
    generated_at: "2024-03-04T05:00:00Z",
    publication_id: randomUUID(),
    taxonomy: structuredClone(categories),
    reports: [structuredClone(example)],
  };
}
function config(connect: () => Database) {
  return {
    connect,
    owner,
    credentialHash: createHash("sha256")
      .update(owner + "\n" + token)
      .digest("hex"),
    taxonomyHash: fingerprint(taxonomy.parse(categories)),
  };
}
function request(data?: unknown, credential = token) {
  return new Request("https://example.invalid/api/finance/publications", {
    headers: { "content-type": "application/json", authorization: "Bearer " + credential },
    ...(data === undefined
      ? {}
      : { method: "POST", body: typeof data === "string" ? data : JSON.stringify(data) }),
  });
}
const noDatabase = () => {
  throw new Error("Unexpected database access");
};

test("finance denies unconfigured, signed-out, other admitted and admin users before connecting", async () => {
  assert.ok(privateRoute("/finance"));
  const other = { userId: "other", verifiedEmails: ["admin@example.invalid"] };
  for (const user of [null, other])
    assert.equal(await readReport(noDatabase, user, owner, "weekly"), null);
  assert.equal(await readReport(noDatabase, actor, undefined, "weekly"), null);
  const settings = config(noDatabase);
  for (const bad of [
    { ...settings, owner: other.userId },
    { ...settings, credentialHash: undefined },
    settings,
  ]) {
    const result = await publicationRequest(
      request(batch(), bad === settings ? "browser" : token),
      bad,
    );
    assert.equal(result.status, 404);
    assert.equal(await result.text(), "null");
  }
  assert.equal(
    (await publicationRequest(request(undefined, "wrong"), settings, randomUUID())).status,
    404,
  );
  assert.equal(
    (await publicationRequest(request(batch()), { ...settings, taxonomyHash: undefined })).status,
    503,
  );
});

test("invalid shapes, identifiers, totals, privacy leaks and oversized bodies fail before storage", async () => {
  const settings = config(noDatabase);
  const b = batch(),
    r = b.reports[0]!,
    c = r.currencies[0]!,
    budget = r.budgets[0]!;
  const report = (changes: object) => ({ ...b, reports: [{ ...r, ...changes }] });
  const money = (changes: object) => report({ currencies: [{ ...c, ...changes }] });
  for (const bad of [
    "{",
    { ...b, owner_id: "not-allowed" },
    { ...b, transactions: [] },
    report({ notes: "private" }),
    { ...b, taxonomy: [{ ...categories[0], description: "private" }, ...categories.slice(1)] },
    { ...b, taxonomy: [...categories, categories[0]] },
    { ...b, reports: [r, r] },
    money({ categories: [{ ...c.categories[0], merchant: "private" }, c.categories[1]] }),
    money({ categories: [{ category_id: randomUUID(), purchases: "0.30" }] }),
    money({ categories: [c.categories[0], c.categories[0]], purchases: "0.20" }),
    money({ purchases: "0.31" }),
    money({ currency: "ZZZ" }),
    money({ purchases: 0.3 }),
    money({ purchases: "3e-1" }),
    money({ purchases: "0.3000001" }),
    report({ currencies: [c, c] }),
    report({ source_checked_at: null }),
    report({ source_checked_at: "2024-03-04T02:59:59Z" }),
    report({ period_start: "2024-02-27" }),
    report({ data_cutoff: "2024-03-03" }),
    report({ budgets: [{ ...budget, used: "0.60" }] }),
    report({ budgets: [{ ...budget, category_id: child }] }),
    report({
      budgets: [
        {
          ...budget,
          components: [{ category_id: parent, purchases: "0.50", message_id: "private" }],
        },
      ],
    }),
    report({
      budgets: [
        { ...budget, components: [{ category_id: categories[2]!.category_id, purchases: "0.50" }] },
      ],
    }),
    { ...b, generated_at: "2024-03-04T02:59:59Z" },
    { ...b, generated_at: "9999-12-31T00:00:00Z" },
  ]) {
    const response = await publicationRequest(request(bad), settings);
    assert.equal(response.status, 400);
    assert.equal(await response.text(), "null");
  }
  b.taxonomy[0]!.display_name = "An unapproved name";
  assert.equal((await publicationRequest(request(b), settings)).status, 422);
  assert.equal((await publicationRequest(request("x".repeat(524289)), settings)).status, 413);
});

test("calendar boundaries use exclusive local ends and zero elapsed windows have zero purchases", () => {
  const b = batch();
  function valid(
    kind: Snapshot["kind"],
    period_start: string,
    period_end: string,
    data_cutoff: string,
  ) {
    const parsed = publication.parse({
      ...b,
      reports: [{ ...example, kind, period_start, period_end, data_cutoff }],
    });
    return reconciles(parsed);
  }
  assert.ok(valid("monthly", "2024-02-01", "2024-03-01", "2024-03-01"));
  assert.ok(!valid("monthly", "2024-02-01", "2024-02-29", "2024-02-29"));
  assert.ok(!valid("quarterly", "2024-02-01", "2024-05-01", "2024-03-04"));
  assert.ok(valid("quarterly", "2024-01-01", "2024-04-01", "2024-03-04"));
  assert.ok(valid("yearly", "2024-01-01", "2025-01-01", "2024-03-04"));
  assert.ok(!valid("yearly", "2024-01-01", "2025-01-01", "2024-01-01"));
  const first = publication.parse({
    ...b,
    reports: [
      {
        ...example,
        kind: "yearly",
        period_start: "2024-01-01",
        period_end: "2025-01-01",
        data_cutoff: "2024-01-01",
        currencies: [{ currency: "USD", categories: [], purchases: "0" }],
        budgets: [],
      },
    ],
  });
  assert.ok(reconciles(first));
});

test("calendar budget rollups must match direct amounts exactly once in the same currency", () => {
  const b = batch();
  const budget = b.reports[0]!.budgets[0]!;
  budget.basis = "calendar";
  budget.starts_at = "2024-02-26T03:00:00Z";
  budget.ends_at = "2024-03-04T03:00:00Z";
  assert.equal(reconciles(publication.parse(b)), false);
  budget.used = "0.30";
  budget.components[0]!.purchases = "0.10";
  assert.ok(reconciles(publication.parse(b)));
  budget.components[0]!.purchases = "0.30";
  budget.components.pop();
  assert.equal(reconciles(publication.parse(b)), false);
});

test("private report storage is atomic, append-only, owner-scoped and retry-safe under the runtime grants", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(await readFile("integrations/finance/001_reports.sql", "utf8"));
    await pg.exec(await readFile("integrations/finance/002_daily.sql", "utf8"));
    await pg.exec("CREATE ROLE nakama_finance_app; CREATE ROLE outsider");
    await pg.exec(await readFile("integrations/finance/runtime-grants.sql", "utf8"));
    await pg.exec("SET ROLE outsider");
    await assert.rejects(pg.query("SELECT * FROM nakama_finance.reports"), /permission denied/);
    await pg.exec("RESET ROLE; SET ROLE nakama_finance_app");
    const db: Database = {
      query: (q, v) => pg.query(q, v),
      transaction: (fn) => pg.transaction(fn),
    };
    const settings = config(() => db);
    const post = (b: Publication) => publicationRequest(request(b), settings);
    const read = (reportId?: string) => readReport(() => db, actor, owner, "weekly", reportId);
    assert.equal(await read(), null);
    const b = batch();
    const response = await post(b);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    const receipt = await response.json();
    assert.equal(receipt.reports.length, 1);
    const firstId = receipt.reports[0].report_id;
    assert.ok(firstId);
    assert.doesNotMatch(JSON.stringify(receipt), /Example|USD|purchases|categories/);
    const reordered = structuredClone(b);
    reordered.reports[0]!.currencies[0]!.purchases = "0.3";
    reordered.reports[0]!.currencies.reverse();
    reordered.taxonomy.reverse();
    assert.deepEqual(await (await post(reordered)).json(), receipt);
    assert.deepEqual(
      await (await publicationRequest(request(), settings, b.publication_id)).json(),
      receipt,
    );
    assert.equal((await post({ ...b, classification_version: randomUUID() })).status, 409);
    assert.equal(
      await readReport(
        () => db,
        { userId: "other", verifiedEmails: [] },
        "other",
        "weekly",
        firstId,
      ),
      null,
    );
    const first = await read();
    assert.equal(first?.header.id, firstId);
    assert.equal(first?.categories.length, 3);
    assert.equal(first?.currencies[1]?.purchases, "9007199254740993.000001");
    assert.equal(first?.budgets[0]?.ends_at, null);
    assert.equal(first?.budgets[0]?.limit_amount, "0.000000");
    assert.equal(first?.details.length, 3);
    const recheck = {
      ...structuredClone(b),
      publication_id: randomUUID(),
      generated_at: "2024-03-05T05:00:00Z",
    };
    recheck.reports[0]!.source_checked_at = "2024-03-05T04:00:00Z";
    const rechecked = await (await post(recheck)).json();
    assert.deepEqual(rechecked.reports, receipt.reports);
    const checked = (await read())!.header;
    assert.equal(checked.last_publication.toISOString(), rechecked.persisted_at);
    assert.equal(checked.source_checked_at?.toISOString(), "2024-03-05T04:00:00.000Z");
    const change = {
      ...recheck,
      classification_version: randomUUID(),
      publication_id: randomUUID(),
    };
    const month: Snapshot = {
      ...example,
      kind: "monthly",
      period_start: "2024-03-01",
      period_end: "2024-04-01",
    };
    assert.equal((await post({ ...change, reports: [month, example] })).status, 409);
    assert.equal(await readReport(() => db, actor, owner, "monthly"), null);
    assert.equal(
      (await publicationRequest(request(), settings, change.publication_id)).status,
      404,
    );
    change.reports[0]!.previous_id = firstId;
    const race = await Promise.all([
      post(change),
      post({ ...change, classification_version: randomUUID(), publication_id: randomUUID() }),
    ]);
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
    const second = (await read())!.header;
    assert.equal(second.revision, 2);
    assert.equal(second.previous_id, firstId);
    assert.equal((await read(firstId))?.header.next_revision, second.id);
    assert.deepEqual(await (await post(b)).json(), receipt);
    assert.equal((await read())?.header.id, second.id);
    assert.equal(
      (
        await post({
          ...b,
          publication_id: randomUUID(),
          reports: [{ ...example, previous_id: second.id }],
        })
      ).status,
      409,
    );
    const rename = structuredClone(change);
    rename.publication_id = randomUUID();
    rename.taxonomy[0]!.display_name = "Revised group";
    rename.reports[0]!.previous_id = second.id;
    rename.reports[0]!.budgets[0]!.limit_amount = null;
    settings.taxonomyHash = fingerprint(taxonomy.parse(rename.taxonomy));
    assert.equal((await post(rename)).status, 200);
    assert.ok((await read())?.categories.some((c) => c.display_name === "Revised group"));
    assert.ok((await read(firstId))?.categories.some((c) => c.display_name === "Example group"));
    assert.equal((await read())?.budgets[0]?.limit_amount, null);
    const otherPeriods = batch();
    otherPeriods.taxonomy = rename.taxonomy;
    otherPeriods.reports = [
      month,
      { ...month, kind: "quarterly", period_start: "2024-01-01" },
      { ...month, kind: "yearly", period_start: "2024-01-01", period_end: "2025-01-01" },
    ];
    const closed = await post(otherPeriods);
    assert.equal(closed.status, 200);
    assert.equal((await closed.json()).reports.length, 3);
    for (const kind of ["monthly", "quarterly", "yearly"] as const) {
      const summary = await readReport(() => db, actor, owner, kind);
      assert.equal(summary?.header.kind, kind);
      assert.equal(summary?.header.data_cutoff, "2024-03-04");
    }
    await assert.rejects(pg.query("DELETE FROM nakama_finance.reports"), /permission denied/);
    await assert.rejects(
      pg.query("UPDATE nakama_finance.categories SET display_name='x'"),
      /permission denied/,
    );
  } finally {
    await pg.close();
  }
});

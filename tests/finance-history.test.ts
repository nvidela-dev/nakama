import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { Database } from "@/server/database/database";
import { dailyPublication, maxPublicationBytes, taxonomy } from "@/features/finance/schemas";
import {
  aggregate,
  composeCategories,
  isometricRows,
  exactPrice,
  trailingMean,
  asUSD,
  combinedUSD,
  monthRange,
  observations,
  price,
  quickRange,
  samples,
  shift,
  summarize,
} from "@/features/finance/history";
import { prepareBackfill } from "@/features/finance/server/backfill";
import { readHistory } from "@/features/finance/server/history";
import { fingerprint } from "@/features/finance/server/publish";
import { publicationRequest } from "@/features/finance/server/publisher";
import { monthEnd, parseQuotes, quoteMonths, syncRates } from "@/features/finance/server/rates";

const category_id = randomUUID();
const header = {
  schema_version: 2,
  classification_version: randomUUID(),
  publication_id: randomUUID(),
  generated_at: "2025-01-01T04:00:00Z",
  source_checked_at: "2025-01-01T03:00:00Z",
  timezone: "America/Montevideo",
  taxonomy: [
    {
      category_id,
      display_name: "Example",
      legacy_key: "Sample",
      lifecycle_state: "active",
      parent_category_id: null,
      budget_parent_category_id: null,
    },
  ],
};
function day(date: string, purchases = "10", previous_id: string | null = null) {
  return {
    date,
    previous_id,
    coverage: "covered",
    currencies: [
      {
        currency: "UYU",
        purchases,
        categories: purchases === "0" ? [] : [{ category_id, purchases }],
      },
    ],
  };
}
test("backfill validates the whole export before splitting, including calendar boundaries, exact amounts and forbidden fields", () => {
  const row = day("2024-12-31");
  const good = { ...header, days: [row] };
  for (const bad of [
    { ...good, source_checked_at: "2025-01-01T02:59:59Z" },
    { ...good, days: [row, row] },
    { ...good, days: [day("2024-02-30")] },
    { ...good, days: [day("2025-01-01")] },
    { ...good, days: [{ ...row, currencies: [{ ...row.currencies[0], purchases: "10.000001" }] }] },
    { ...good, days: [{ ...row, merchant: "forbidden" }] },
    { ...good, days: [{ ...row, coverage: "missing" }] },
    { ...good, transactions: [] },
  ])
    assert.throws(() => prepareBackfill(bad), /Invalid daily export/);
  assert.equal(
    dailyPublication.safeParse({ ...good, days: [day("2023-12-31"), row] }).success,
    false,
  );
  const many = Array.from({ length: 28 }, (_, i) => ({
    ...header.taxonomy[0],
    category_id: randomUUID(),
    legacy_key: "Cat " + i,
    display_name: "Ejemplo áéíóú",
  }));
  const days = Array.from({ length: 366 }, (_, i) => ({
    ...day(shift("2024-01-01", i)),
    currencies: [
      {
        currency: "UYU",
        purchases: "28",
        categories: many.map((c) => ({ category_id: c.category_id, purchases: "1" })),
      },
    ],
  }));
  const chunks = prepareBackfill({ ...header, taxonomy: many, days });
  assert.ok(chunks.length > 1);
  assert.equal(chunks.flatMap((b) => b.days).length, 366);
  for (const chunk of chunks) {
    assert.ok(Buffer.byteLength(JSON.stringify(chunk)) <= maxPublicationBytes);
    assert.ok(dailyPublication.safeParse(chunk).success);
  }
});
test("independent calendar buckets keep clipped boundaries, partial coverage, zeroes and cumulative totals", () => {
  assert.deepEqual(quickRange("2024-02-29", 1), monthRange("2024-02"));
  assert.deepEqual(quickRange("2024-09-04", 3), { from: "2024-06-05", to: "2024-09-04" });
  assert.deepEqual(quickRange("2024-09-04", 12), { from: "2023-09-05", to: "2024-09-04" });
  assert.deepEqual(quickRange("2024-09-04", 0), { from: "2024-08-29", to: "2024-09-04" });
  const series = [30n, null, 0n, 60n, null, 20n].map((amount, i) => ({
    amount,
    date: shift("2023-12-29", i),
    revision: 1,
    categories: [],
  }));
  for (const period of ["weekly", "monthly", "quarterly", "yearly"] as const) {
    const points = aggregate(series, period, "sum");
    assert.deepEqual(
      points.map((b) => [b.from, b.to, b.days, b.covered, b.value]),
      [
        ["2023-12-29", "2023-12-31", 3, 2, 30n],
        ["2024-01-01", "2024-01-03", 3, 2, 80n],
      ],
    );
    assert.deepEqual(
      aggregate(series, period, "average").map((b) => b.value),
      [15n, 40n],
    );
    assert.deepEqual(
      aggregate(series, period, "peak").map((b) => b.value),
      [30n, 60n],
    );
  }
  assert.deepEqual(
    aggregate(series, "daily", "running").map((b) => b.value),
    [30n, null, 30n, 90n, null, 110n],
  );
  assert.equal(summarize(series).weekdays[0]?.sum, 60n);
  assert.equal(summarize(series).average, 28n);
  assert.equal(price(9007199254740993000001n, "en"), "9,007,199,254,740,993.00");
});
test("BCU parser accepts only positive, unique USD reference quotes in the requested month", () => {
  const item =
    "<datoscotizaciones.dato><Fecha>2024-09-04</Fecha><Moneda>2222</Moneda><CodigoISO>USD</CodigoISO><TCC>40.367000</TCC></datoscotizaciones.dato>";
  const xml =
    "<SOAP-ENV:Envelope><codigoerror>0</codigoerror><status>1</status>" +
    item +
    "</SOAP-ENV:Envelope>";
  assert.equal(monthEnd("2024-02"), "2024-02-29");
  assert.deepEqual(quoteMonths(["2024-01-03", "2024-02-15"]), ["2023-12", "2024-01", "2024-02"]);
  assert.deepEqual(parseQuotes(xml, "2024-09"), [{ date: "2024-09-04", rate: "40.367000" }]);
  for (const bad of [
    xml.replace("USD", "EUR"),
    xml.replace("40.367", "0.000"),
    xml.replace("2222", "1234"),
    xml.replace(item, item + item),
    xml.replace("-09", "-10"),
    xml.slice(0, -1),
  ])
    assert.throws(() => parseQuotes(bad, "2024-09"));
});
test("USD uses each day's quote or at most seven prior days, preserves native USD and reconciles category rounding", () => {
  const data = {
    labels: [
      { key: 0, name: "First" },
      { key: 1, name: "Second" },
    ],
    rates: [
      { date: "2024-09-06", rate: "40.000000" },
      { date: "2024-09-09", rate: "41.000000" },
    ],
    days: Array.from({ length: 14 }, (_, i) => ({
      date: shift("2024-09-05", i),
      revision: 1,
      totals: [
        {
          currency: "UYU",
          categories: (i === 13
            ? []
            : [
                [0, "30.123456"],
                [1, "9.876544"],
              ]) as [number, string][],
        },
        ...(i === 5 ? [] : [{ currency: "USD", categories: [[0, "2.00"]] as [number, string][] }]),
      ],
    })),
  };
  const index = observations(data, asUSD);
  const days = samples(index, { from: "2024-09-05", to: "2024-09-18" }, null);
  assert.equal(days[0]!.amount, null);
  assert.equal(days[3]!.quote?.date, "2024-09-06");
  assert.equal(days[3]!.amount, 1000000n);
  assert.equal(days[4]!.amount, 975610n);
  assert.equal(days[11]!.amount, 975610n);
  assert.ok(days[12]!.missingRate);
  assert.equal(days[13]!.amount, 0n);
  assert.equal(summarize(days).missingRates, 2);
  assert.equal(summarize(days).covered, 12);
  assert.equal(summarize(days).sum, 10804880n);
  assert.equal(
    summarize(days).categories.reduce((n, c) => n + c.amount, 0n),
    10804880n,
  );
  assert.equal(observations(data, "USD").get("2024-09-06")?.amount, 2000000n);
  const combined = observations(data, combinedUSD);
  assert.equal(combined.get("2024-09-06")?.amount, 3000000n);
  assert.equal(combined.get("2024-09-10"), undefined);
  assert.equal(samples(combined, { from: "2024-09-06", to: "2024-09-06" }, 0)[0]?.amount, 2753086n);
});
test("three-year Mac simulation persists 1,096 daily reports, verifies retry receipts and corrects only current heads", async () => {
  const pg = new PGlite();
  try {
    await pg.exec("CREATE ROLE nakama_finance_app");
    for (const file of ["001_reports", "002_daily", "runtime-grants"])
      await pg.exec(await readFile("integrations/finance/" + file + ".sql", "utf8"));
    await pg.exec("SET ROLE nakama_finance_app");
    const db: Database = {
      query: (q, v) => pg.query(q, v),
      transaction: (fn) => pg.transaction(fn),
    };
    const owner = "synthetic",
      actor = { userId: owner, verifiedEmails: [] };
    const token = randomBytes(32).toString("base64url");
    let scheduled = 0;
    const settings = {
      owner,
      connect: () => db,
      credentialHash: createHash("sha256")
        .update(owner + "\n" + token)
        .digest("hex"),
      taxonomyHash: fingerprint(taxonomy.parse(header.taxonomy)),
      onDailyPublication: (dates: string[]) => {
        scheduled += dates.length;
      },
    };
    const post = (b: unknown) =>
      publicationRequest(
        new Request("https://example.invalid", {
          method: "POST",
          body: JSON.stringify(b),
          headers: { "content-type": "application/json", authorization: "Bearer " + token },
        }),
        settings,
      );
    const read = () => readHistory(() => db, actor, owner);
    const source = {
      ...header,
      days: Array.from({ length: 1096 }, (_, i) =>
        day(shift("2022-01-01", i), i === 0 ? "0" : "10"),
      ),
    };
    assert.equal((await post(source)).status, 400);
    const batches = prepareBackfill(source);
    assert.deepEqual(
      batches.map((b) => b.days.length),
      [365, 365, 366],
    );
    assert.deepEqual(prepareBackfill({ ...source, days: source.days.toReversed() }), batches);
    const ids = new Map<string, string>();
    for (const batch of batches) {
      const response = await post(batch);
      assert.equal(response.status, 200);
      const receipt = await response.json();
      assert.equal(receipt.reports.length, batch.days.length);
      assert.deepEqual(await (await post(batch)).json(), receipt);
      for (const r of receipt.reports) ids.set(r.period_start, r.report_id);
    }
    assert.equal(scheduled, 2190);
    assert.equal(ids.size, 1096);
    assert.equal(
      await readHistory(
        () => {
          throw new Error();
        },
        null,
        owner,
      ),
      null,
    );
    assert.equal(
      await readHistory(
        () => {
          throw new Error();
        },
        { ...actor, userId: "other" },
        owner,
      ),
      null,
    );
    assert.deepEqual(
      (await readHistory(() => db, { ...actor, userId: "other" }, "other"))?.days,
      [],
    );
    const data = await read();
    assert.equal(data?.days.length, 1096);
    assert.equal(data?.days[0]?.totals[0]?.categories.length, 0);
    const current = "2024-09-04",
      removed = "2024-02-29";
    const corrected = day(current, "20", ids.get(current)!);
    const correction = {
      ...header,
      publication_id: randomUUID(),
      days: [corrected, { date: removed, coverage: "missing", previous_id: null as string | null }],
    };
    assert.equal((await post(correction)).status, 409);
    assert.equal((await read())!.days.find((d) => d.date === current)?.revision, 1);
    correction.days[1] = { date: removed, coverage: "missing", previous_id: ids.get(removed)! };
    assert.equal((await post(correction)).status, 200);
    assert.equal((await post({ ...correction, days: [day(current)] })).status, 409);
    assert.equal(
      (await post({ ...correction, publication_id: randomUUID(), days: [day(current)] })).status,
      409,
    );
    let calls = 0;
    const load = async (month: string) => {
      calls++;
      if (month !== "2024-09") throw Error();
      return [{ date: current, rate: "40.000000" }];
    };
    assert.equal(await syncRates(db, ["2024-09", "2024-08"], load), 1);
    assert.equal(await syncRates(db, ["2024-09"], load), 0);
    assert.equal(calls, 2);
    const updated = (await read())!;
    const latest = observations(updated, "UYU");
    assert.equal(latest.get(current)!.revision, 2);
    assert.equal(latest.get(current)!.amount, 20000000n);
    assert.equal(latest.has(removed), false);
    assert.equal(latest.get("2022-01-01")!.amount, 0n);
    assert.equal(observations(updated, asUSD).get(current)!.amount, 500000n);
    assert.equal(JSON.stringify(updated).includes(category_id), false);
    await assert.rejects(pg.query("DELETE FROM nakama_finance.bcu_usd"), /permission denied/);
  } finally {
    await pg.close();
  }
});

test("stacked bars and isometric columns reconcile by stable category across renames, coverage gaps and zoom levels", () => {
  const days = Array.from({ length: 10 }, (_, i) => ({
    date: shift("2024-03-29", i),
    revision: 1,
    amount: i === 1 ? null : i === 2 ? 0n : 3000001n,
    categories:
      i === 1 || i === 2
        ? []
        : [
            { key: 0, name: i ? "First" : "Old", amount: 1000000n },
            { key: 1, name: "Second", amount: 2000001n },
          ],
  }));
  const stats = summarize(days);
  assert.equal(stats.categories[1]?.name, "First");
  for (const group of ["daily", "weekly", "monthly", "quarterly", "yearly"] as const) {
    const buckets = aggregate(days, group, "sum");
    const split = composeCategories(days, buckets, stats.categories);
    split.columns.forEach((column, index) => {
      assert.equal(column.at(-1)?.top ?? 0n, buckets[index]!.sum);
      assert.equal(
        column.reduce((n, c) => n + c.amount, 0n),
        buckets[index]!.sum,
      );
      assert.ok(
        column.every(
          (c, i) => c.top - c.bottom === c.amount && c.bottom === (column[i - 1]?.top ?? 0n),
        ),
      );
    });
  }
  const daily = aggregate(days, "daily", "sum");
  assert.equal(trailingMean(daily, 7), null);
  assert.equal(trailingMean(daily, 9), 3000001n);
  assert.equal(exactPrice(3000001n, "en"), "3.000001");
  assert.equal(exactPrice(2999999n, "es"), "2,999999");
});

test("3D ranks actual column heights from the front, independent of spending totals and stable on ties", () => {
  const series = [[10n, 10n, 26n], [10n, 10n, 0n], [10n, 10n, 0n], null, [0n, 0n, 0n]];
  const days = series.map((values, i) => ({
    date: shift("2024-09-01", i),
    revision: 1,
    amount: values ? values.reduce((x, y) => x + y, 0n) : null,
    categories: (values ?? [])
      .map((amount, key) => ({ key, name: String(key), amount }))
      .filter((c) => c.amount > 0n)
      .reverse(),
  }));
  const stats = summarize(days);
  const daily = composeCategories(days, aggregate(days, "daily", "sum"), stats.categories);
  const original = structuredClone(daily);
  assert.deepEqual(
    isometricRows(daily).map((c) => [c.key, c.average]),
    [
      [0, 10n],
      [1, 10n],
      [2, 26n],
    ],
  );
  assert.deepEqual(daily, original);
  const monthly = composeCategories(days, aggregate(days, "monthly", "sum"), stats.categories);
  assert.deepEqual(
    isometricRows(monthly).map((c) => [c.key, c.average]),
    [
      [2, 26n],
      [0, 30n],
      [1, 30n],
    ],
  );
  assert.deepEqual(isometricRows({ categories: [], columns: [[]] }), []);
});

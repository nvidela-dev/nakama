import { Pool } from "pg";
import { syncRates, monthEnd } from "../src/features/finance/server/rates";

// Manually retry or pre-load public calendar months without reading any spending records.
async function run() {
  const [first, last, ...rest] = process.argv.slice(2);
  const connectionString = process.env.FINANCE_DATABASE_URL;
  if (!connectionString || !first || !last || rest.length || monthEnd(first) > monthEnd(last))
    throw Error();
  const start = new Date(first + "-01T00:00:00Z");
  const end = Date.parse(last + "-01T00:00:00Z");
  const months: string[] = [];
  while (start.getTime() <= end) {
    months.push(start.toISOString().slice(0, 7));
    start.setUTCMonth(start.getUTCMonth() + 1);
  }
  const db = new Pool({ connectionString, max: 1 });
  db.on("error", () => {
    process.exitCode = 1;
  });
  try {
    if (await syncRates(db, months)) throw Error();
    console.log("BCU reference months checked.");
  } finally {
    await db.end();
  }
}
run().catch(() => {
  console.error(
    "Reference data incomplete. Check FINANCE_DATABASE_URL, two YYYY-MM arguments, and BCU availability.",
  );
  process.exitCode = 1;
});

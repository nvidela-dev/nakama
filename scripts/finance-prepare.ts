import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prepareBackfill } from "../src/features/finance/server/backfill";

// Local validation and packaging only. No network, credentials or ledger adapters.
try {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== "--out" || !args[1])) throw new Error();
  const chunks = prepareBackfill(
    JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(0))),
  );
  const out = args[1];
  if (out) {
    mkdirSync(out, { mode: 0o700 });
    for (const [i, batch] of chunks.entries()) {
      writeFileSync(join(out, String(i + 1).padStart(5, "0") + ".json"), JSON.stringify(batch), {
        mode: 0o600,
        flag: "wx",
      });
    }
  }
  console.log(
    out
      ? "Prepared private publication files. Nothing sent."
      : "Daily export validated. Nothing written or sent.",
  );
} catch {
  console.error(
    "Preparation failed. Check the version 2 aggregate export and use --out with a new writable directory. Discard any partial output.",
  );
  process.exitCode = 1;
}

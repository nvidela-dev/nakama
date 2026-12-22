import { readFileSync } from "node:fs";
import { taxonomy } from "../src/features/finance/schemas";
import { fingerprint } from "../src/features/finance/server/publish";

// Offline review helper. Print only the digest, even for invalid or sensitive input.
try {
  const rows = taxonomy.parse(JSON.parse(readFileSync(0, "utf8")));
  console.log(fingerprint(rows));
} catch {
  console.error("Expected a valid Finance category manifest on standard input.");
  process.exitCode = 1;
}

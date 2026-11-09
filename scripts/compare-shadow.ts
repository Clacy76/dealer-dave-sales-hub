import { readFile } from "node:fs/promises";
import { compareShadow, type ShadowSnapshot } from "../src/lib/feeds/shadow-compare";
const [legacyPath, shadowPath] = process.argv.slice(2);
if (!legacyPath || !shadowPath) {
  console.error("Usage: bun scripts/compare-shadow.ts <local-legacy.json> <local-shadow.json>");
  process.exit(1);
}
try {
  const a = JSON.parse(await readFile(legacyPath,"utf8")) as ShadowSnapshot;
  const b = JSON.parse(await readFile(shadowPath,"utf8")) as ShadowSnapshot;
  console.log(JSON.stringify(compareShadow(a,b),null,2));
} catch {
  console.error("Comparison rejected: check local snapshot structure, tenant scope, non-demo identities and duplicates. No data was changed.");
  process.exitCode=1;
}
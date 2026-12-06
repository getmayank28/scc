/**
 * Import a CashKaro MIS file from disk — the same code as the admin upload.
 *
 * Dry run by default: reads the file, picks the bank's reader, matches rows to
 * our clicks and prints the summary without writing. `--commit` imports it; a
 * database whose name contains "prod" also needs `--yes-prod`.
 *
 *   npx tsx --env-file=.env.local scripts/cashkaro-import-mis.ts ~/Downloads/kiwi.csv
 *   npx tsx --env-file=.env.local scripts/cashkaro-import-mis.ts ~/Downloads/kiwi.csv --commit
 */
import { readFileSync } from "fs";
import { basename } from "path";
import mongoose from "mongoose";
import { dbGuard } from "./cuelinks-shared";
import { importReport } from "../src/lib/mis/import";

const commit = process.argv.includes("--commit");
const path = process.argv.slice(2).find((a) => !a.startsWith("--"));

async function main() {
  if (!path) {
    console.error("Usage: scripts/cashkaro-import-mis.ts <file.csv> [--commit] [--yes-prod]");
    process.exitCode = 1;
    return;
  }
  await mongoose.connect(process.env.MONGODB_URI!);
  dbGuard(mongoose.connection.db!.databaseName, commit);

  const summary = await importReport({
    partner: "cashkaro",
    fileName: basename(path),
    content: readFileSync(path),
    receivedVia: "upload",
    receivedBy: "script",
    dryRun: !commit,
  });
  console.log(JSON.stringify(summary, null, 2));
  if (!commit) console.log("\nDry run — nothing written. Re-run with --commit to import.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

/**
 * One-off: bring CampaignClaim's indexes in line with its schema so festive
 * claims can come from CashKaro as well as Cuelinks.
 *
 * The live `cuelinksId_1` index is a plain unique index from when every claim
 * had a cuelinksId. A CashKaro claim has none, so under that index the second
 * one collides on null and is never created. The schema now declares
 * `cuelinksId` and `partnerApplicationId` as partial unique indexes.
 *
 * Dry run by default: prints which indexes would be dropped and created.
 * `--commit` applies it (Model.syncIndexes); a database whose name contains
 * "prod" also needs `--yes-prod`. Run before switching on any festive card in
 * the CashKaro tab. Idempotent: a second run changes nothing.
 *
 *   npx tsx --env-file=.env.local scripts/campaign-claim-indexes.ts
 *   npx tsx --env-file=.env.local scripts/campaign-claim-indexes.ts --commit
 */
import mongoose from "mongoose";
import { dbGuard } from "./cuelinks-shared";
import CampaignClaim from "../src/models/CampaignClaim";

const commit = process.argv.includes("--commit");

async function main() {
  await mongoose.connect(process.env.MONGODB_URI!, { autoIndex: false });
  dbGuard(mongoose.connection.db!.databaseName, commit);

  const diff = await CampaignClaim.diffIndexes();
  console.log("To drop:  ", diff.toDrop.length ? diff.toDrop : "nothing");
  console.log("To create:", diff.toCreate.length ? JSON.stringify(diff.toCreate) : "nothing");
  if (!diff.toDrop.length && !diff.toCreate.length) {
    console.log("Indexes already match the schema.");
    return;
  }
  if (!commit) {
    console.log("\nDry run — nothing changed. Re-run with --commit to apply.");
    return;
  }
  const dropped = await CampaignClaim.syncIndexes();
  console.log("Done. Dropped:", dropped.length ? dropped : "nothing");
  console.log("Now:", (await CampaignClaim.listIndexes()).map((i) => i.name).join(", "));
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

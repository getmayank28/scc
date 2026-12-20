/**
 * Pull CashKaro's card catalogue and match it to our cards.
 *
 * Dry run by default: fetches the catalogue, runs the matcher against our
 * cards and prints what the sync would store — auto matches, cards that need
 * review, and anything it would switch off. `--commit` runs the real sync
 * (same code as the daily cron); a database whose name contains "prod" also
 * needs `--yes-prod`. Nothing here ever switches a card on.
 *
 *   npx tsx --env-file=.env.local scripts/cashkaro-catalogue.ts
 *   npx tsx --env-file=.env.local scripts/cashkaro-catalogue.ts --commit
 *
 * Needs CASHKARO_API_KEY and CASHKARO_PARTNER_SECRET (CASHKARO_BASE_URL for UAT).
 */
import mongoose from "mongoose";
import { dbGuard } from "./cuelinks-shared";
import { fetchCatalogue } from "../src/lib/cashkaro/client";
import { matchCard } from "../src/lib/cashkaro/match";
import { loadOurCards, offReason, syncCatalogue } from "../src/lib/cashkaro/sync";
import PartnerCard from "../src/models/PartnerCard";
import { SYNC_KEYS, touchSyncState } from "../src/models/SyncState";

const commit = process.argv.includes("--commit");

async function main() {
  await mongoose.connect(process.env.MONGODB_URI!);
  dbGuard(mongoose.connection.db!.databaseName, commit);
  console.log(`CashKaro API: ${process.env.CASHKARO_BASE_URL || "production (default)"}`);

  const feed = await fetchCatalogue();

  if (commit) {
    const result = await syncCatalogue(async () => feed);
    await touchSyncState(SYNC_KEYS.cashkaroCatalogue, { lastResult: { ...result, ok: true } });
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  const ours = await loadOurCards();
  const earning = (c: (typeof feed)[number]) => c.active && c.commissionable && c.campaignId !== null;
  let auto = 0;
  const review: string[] = [];
  for (const c of feed) {
    const m = matchCard({ name: c.name, bank: c.bankName }, ours);
    if (m.cardSlug) {
      auto++;
      continue;
    }
    if (!earning(c)) continue;
    const top = m.candidates[0];
    review.push(
      `  ${c.bankName ?? "?"} | ${c.name}  →  ${top ? `${top.name} (${Math.round(top.score * 100)}%)` : "no candidate"}`,
    );
  }
  console.log(`\n${feed.length} cards from CashKaro, ${feed.filter(earning).length} active and paying.`);
  console.log(`Auto-matched: ${auto}. Paying cards needing review: ${review.length}`);
  console.log(review.sort().join("\n"));

  // What the sync would switch off: enabled cards that this feed makes unroutable.
  const ourSlugs = new Set(ours.map((c) => c.slug));
  const byId = new Map(feed.map((c) => [c.partnerCardId, c]));
  const enabled = await PartnerCard.find(
    { partner: "cashkaro", enabled: true },
    "partnerCardId name cardSlug",
  ).lean<{ partnerCardId: string; name: string; cardSlug: string | null }[]>();
  const off = enabled.flatMap((e) => {
    const c = byId.get(e.partnerCardId);
    const reason = c
      ? offReason({ partnerActive: c.active, commissionable: c.commissionable, campaignId: c.campaignId, cardSlug: e.cardSlug }, ourSlugs)
      : "No longer in CashKaro's catalogue";
    return reason ? [`  ${e.name}: ${reason}`] : [];
  });
  console.log(`\nEnabled cards the sync would switch off: ${off.length}`);
  if (off.length) console.log(off.join("\n"));
  console.log("\nDry run — nothing written. Re-run with --commit to store.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

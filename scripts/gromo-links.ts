/**
 * Load GroMo's card links (sent for 14 Dec 2026 onwards) into the GroMo tab.
 *
 * Dry run by default: prints each entry and where the per-click code will go.
 * `--commit` adds them (or updates the link of an existing entry for the same
 * card) through the same code as the admin tab, switched off; `--enable` also
 * switches them on. A database whose name contains "prod" also needs `--yes-prod`.
 *
 *   npx tsx --env-file=.env.local scripts/gromo-links.ts
 *   npx tsx --env-file=.env.local scripts/gromo-links.ts --commit [--enable]
 *
 * Later link changes are easier in the admin GroMo tab.
 */
import mongoose from "mongoose";
import { dbGuard } from "./cuelinks-shared";
import Card from "../src/models/Card";
import PartnerCard from "../src/models/PartnerCard";
import { applyGroMoAction } from "../src/lib/gromo/admin";
import { fillTemplate, prepareTemplate } from "../src/lib/gromo/link";

const commit = process.argv.includes("--commit");
const enable = process.argv.includes("--enable");
const ADMIN = "script:gromo-links";

const LINKS: { name: string; cardSlug: string; link: string }[] = [
  {
    name: "Uni GoldX Credit Card_03",
    cardSlug: "uni-goldx-bobcard-credit-card-bank-of-baroda",
    link: "https://www.uni.cards/campaign/?type=ltf_1&utm_source=vrk&utm_medium=vrk&utm_campaign=C6E03",
  },
  {
    name: "SBM Novio Secured CC_03",
    cardSlug: "sbm-novio-credit-card-sbm-bank-india",
    link: "https://customer.credilio.in/v2/sbm-credilio-rupay-credit-card-on-upi?utm_org_code=ORG03997&utm_advisor_code=CRD0210585&utm_source=gromo&utm_campaign_name=C6E03",
  },
  {
    name: "Scapia Credit Card_02",
    cardSlug: "scapia-federal-credit-card-federal-bank",
    link: "https://apply.scapia.cards/landing_page?utm_source=Aadvik&utm_medium=DSA&utm_campaign=web_263_C6E02&utm_content=other",
  },
  {
    name: "HDFC Bank Pixel Play Credit Card_01",
    cardSlug: "pixel-play-credit-card-hdfc-bank",
    link: "https://applyonline.hdfc.bank.in/cards/credit-cards.html?CHANNELSOURCE=ZETA&CHANNEL=DSA&DSACode=XVRK&LGcode=XVRK&LCcode=C6E01&LC2=C6E01&SMcode=A45076",
  },
  {
    name: "KIWI YES LINK_02",
    cardSlug: "kiwi-card-yes-bank",
    link: "https://gokiwi.sng.link/E5owq/gl1jd/qdr2?utm_source=gromo&utm_campaign=C6E02&utm_medium=apply&utm_term=C6E02&utm_content=C6E02",
  },
];

async function main() {
  await mongoose.connect(process.env.MONGODB_URI!);
  dbGuard(mongoose.connection.db!.databaseName, commit);

  let failed = 0;
  for (const l of LINKS) {
    const prepared = prepareTemplate(l.link);
    const card = await Card.findOne({ slug: l.cardSlug, is_active: { $ne: false } }, "name").lean<{
      name: string;
    } | null>();
    const existing = await PartnerCard.findOne(
      { partner: "gromo", partnerCardId: l.cardSlug },
      "_id enabled",
    ).lean<{ _id: unknown; enabled: boolean } | null>();

    console.log(`\n${l.name} → ${card?.name ?? `MISSING CARD ${l.cardSlug}`}`);
    if (!prepared.ok) {
      console.log(`  ✗ ${prepared.error}`);
      failed++;
      continue;
    }
    console.log(`  ${prepared.slots} code slot(s); example: ${fillTemplate(prepared.template, "AB12CD34")}`);
    console.log(`  ${existing ? `exists (${existing.enabled ? "on" : "off"}), link will be updated` : "new"}`);
    if (!commit) continue;

    const saved = await applyGroMoAction(
      { action: "save", ...(existing ? { id: String(existing._id) } : {}), ...l },
      ADMIN,
    );
    if (!saved.ok) {
      console.log(`  ✗ ${saved.error}`);
      failed++;
      continue;
    }
    if (enable) {
      const on = await applyGroMoAction({ action: "enable", id: saved.id }, ADMIN);
      console.log(on.ok ? "  ✓ saved and switched on" : `  ✗ saved, but switching on failed: ${on.error}`);
      if (!on.ok) failed++;
    } else {
      console.log(`  ✓ saved${existing?.enabled ? " (still on)" : " (off)"}`);
    }
  }

  if (!commit) console.log("\nDry run — nothing written. Re-run with --commit (and --enable to switch on).");
  if (failed) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

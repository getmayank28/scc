import type { Types } from "mongoose";
import AffiliateTransaction, {
  type AffiliateTransactionProps,
  type TxnStatus,
} from "@/models/AffiliateTransaction";
import CampaignClaim, {
  type CampaignClaimProps,
  type ClaimSource,
  type ClaimStatus,
} from "@/models/CampaignClaim";
import PartnerApplication, { type PartnerApplicationProps } from "@/models/PartnerApplication";
import Card from "@/models/Card";
import OutboundClick from "@/models/OutboundClick";
import User from "@/models/User";
import UserCard from "@/models/UserCard";
import { trackServerEvent } from "@/lib/analytics/server";
import { CAMPAIGN_SURFACE, FESTIVE, festiveCard, isSameBankSlug } from "./festive";
import { notifyClaim } from "./notify";

/**
 * Keeps a `CampaignClaim` in step with the application behind it, reported
 * either by a Cuelinks transaction (webhook and sync) or by CashKaro's daily
 * MIS (import and reconcile). Cheap, and a no-op for anything that isn't a
 * festive-card application from the campaign page.
 *
 *   Cuelinks pending                   │ CashKaro: in the report        → applied
 *   validated / payable / … / paid     │ card issued (Card_Created)     → approved
 *   rejected                           │ rejected                       → rejected
 *
 * Approved starts the 48h voucher clock; rejected after issue only flags a
 * clawback. A claim never moves backwards: a report that walks back leaves an
 * approved claim approved. Every transition is a single conditional update on
 * the current status, so two writers racing on one claim can't both apply it.
 */

type Txn = Pick<
  AffiliateTransactionProps,
  "cuelinksId" | "status" | "kind" | "userId" | "surface" | "cardSlug" | "attribution" | "clickId"
>;

type Target = "applied" | "approved" | "rejected";

const TARGET: Record<TxnStatus, Target> = {
  pending: "applied",
  validated: "approved",
  payable: "approved",
  invoice_raised: "approved",
  paid: "approved",
  rejected: "rejected",
};

/** One reported application, whichever network reported it. */
interface ClaimInput {
  source: ClaimSource;
  key: { cuelinksId: number } | { partnerApplicationId: Types.ObjectId };
  userId: string;
  cardSlug: string;
  clickId: Types.ObjectId | null;
  matchType: "subid" | "inferred";
  target: Target;
}

export async function syncClaimForTransaction(cuelinksId: number): Promise<void> {
  const txn = await AffiliateTransaction.findOne(
    { cuelinksId },
    "cuelinksId status kind userId surface cardSlug attribution clickId",
  ).lean<Txn | null>();
  if (!txn || txn.kind !== "card_application" || !txn.userId || !txn.cardSlug) return;
  if (txn.surface !== CAMPAIGN_SURFACE || txn.attribution === "none") return;
  await syncClaim({
    source: "cuelinks",
    key: { cuelinksId },
    userId: txn.userId,
    cardSlug: txn.cardSlug,
    clickId: txn.clickId,
    matchType: txn.attribution === "inferred" ? "inferred" : "subid",
    target: TARGET[txn.status],
  });
}

/**
 * The same for a CashKaro MIS application. Only applications matched to our
 * click (p2) count, and only clicks from the campaign page — the click, not
 * the report, says where the user came from. "Approved" means the card was
 * issued, not just approved in principle.
 */
export async function syncClaimForApplication(applicationId: Types.ObjectId): Promise<void> {
  const app = await PartnerApplication.findById(
    applicationId,
    "attribution clickId userId cardSlug outcome",
  ).lean<Pick<PartnerApplicationProps, "attribution" | "clickId" | "userId" | "cardSlug" | "outcome"> | null>();
  if (!app || app.attribution !== "subid" || !app.clickId) return;
  if (!app.userId || app.userId === "anon") return;
  if (app.outcome === "not_started") return; // clicked through, no application yet
  const click = await OutboundClick.findById(app.clickId, "surface cardSlug").lean<{
    surface?: string;
    cardSlug?: string | null;
  } | null>();
  if (!click || click.surface !== CAMPAIGN_SURFACE) return;
  const cardSlug = app.cardSlug ?? click.cardSlug;
  if (!cardSlug) return;
  await syncClaim({
    source: "cashkaro",
    key: { partnerApplicationId: applicationId },
    userId: app.userId,
    cardSlug,
    clickId: app.clickId,
    matchType: "subid",
    target: app.outcome === "issued" ? "approved" : app.outcome === "rejected" ? "rejected" : "applied",
  });
}

async function syncClaim(input: ClaimInput): Promise<void> {
  const card = festiveCard(input.cardSlug);
  if (!card) return;
  let claim = await CampaignClaim.findOne(input.key).lean<ClaimDoc | null>();
  if (!claim) {
    claim = await createClaim(input, card.bank, card.voucher);
    if (!claim) return;
  }
  if (input.target === "approved") await approve(claim);
  else if (input.target === "rejected") await reject(claim);
}

type ClaimDoc = CampaignClaimProps & { _id: Types.ObjectId };

async function createClaim(input: ClaimInput, bank: string, amount: number): Promise<ClaimDoc | null> {
  const now = new Date();
  // Born "applied" whatever the report says; approve()/reject() then move
  // it on. "Received" is only worth a message when that's still the news.
  const flags: string[] = [];
  if (input.matchType === "inferred") flags.push("inferred_match");
  if (await holdsOtherBankCard(input.userId, bank, input.cardSlug)) flags.push("holds_bank_card");

  let created: ClaimDoc;
  try {
    created = (
      await CampaignClaim.create({
        userId: input.userId,
        campaign: FESTIVE,
        cardSlug: input.cardSlug,
        bank,
        amount,
        source: input.source,
        cuelinksId: "cuelinksId" in input.key ? input.key.cuelinksId : null,
        partnerApplicationId:
          "partnerApplicationId" in input.key ? input.key.partnerApplicationId : null,
        clickId: input.clickId,
        matchType: input.matchType,
        status: "applied",
        appliedAt: now,
        flags,
      })
    ).toObject() as ClaimDoc;
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      // Two writers raced to create it; use the winner's row.
      const winner = await CampaignClaim.findOne(input.key).lean<ClaimDoc | null>();
      if (!winner && input.source === "cashkaro") {
        // Not a race: the old plain-unique cuelinksId index rejects a second
        // claim without a cuelinksId. Fix the index; the next import retries.
        console.error(
          "[campaign/claims] CashKaro claim blocked by the old cuelinksId index — run scripts/campaign-claim-indexes.ts",
        );
      }
      return winner;
    }
    throw err;
  }

  if (input.target === "applied") await notifyClaim(created, "received");
  await trackServerEvent("cashback.application_received", created.userId, {
    ...(await eventBase(created)),
    matchType: created.matchType,
    source: input.source,
  });
  return created;
}

async function approve(claim: ClaimDoc): Promise<void> {
  if (claim.status !== "applied" && claim.status !== "rejected") return;
  const now = new Date();
  let updated: ClaimDoc | null;
  try {
    updated = await CampaignClaim.findOneAndUpdate(
      { _id: claim._id, status: claim.status },
      { $set: { status: "approved", approvedAt: now, rejectedAt: null, bankLock: claim.bank } },
      { new: true },
    ).lean<ClaimDoc | null>();
  } catch (err) {
    if ((err as { code?: number }).code !== 11000) throw err;
    // Another card from this bank is already approved for this user.
    await CampaignClaim.updateOne(
      { _id: claim._id, status: claim.status },
      { $set: { status: "duplicate_bank" satisfies ClaimStatus, bankLock: null } },
    );
    return;
  }
  if (!updated) return; // lost the race; the winner did the side effects

  await addToWallet(updated.userId, updated.cardSlug);
  await notifyClaim(updated, "approved");

  const click = updated.clickId
    ? await OutboundClick.findById(updated.clickId, "createdAt").lean<{ createdAt: Date } | null>()
    : null;
  await trackServerEvent("cashback.card_approved", updated.userId, {
    ...(await eventBase(updated)),
    daysFromClick: click ? Math.round((now.getTime() - click.createdAt.getTime()) / 864e5) : null,
  });
}

async function reject(claim: ClaimDoc): Promise<void> {
  if (claim.status === "issued") {
    // Can't take a revealed voucher back: record it as a write-off for admin.
    await CampaignClaim.updateOne({ _id: claim._id }, { $addToSet: { flags: "clawback" } });
    return;
  }
  if (claim.status !== "applied" && claim.status !== "approved") return;
  const updated = await CampaignClaim.findOneAndUpdate(
    { _id: claim._id, status: claim.status },
    { $set: { status: "rejected", rejectedAt: new Date(), bankLock: null } },
    { new: true },
  ).lean<ClaimDoc | null>();
  if (!updated) return;

  await notifyClaim(updated, "rejected");
  await trackServerEvent("cashback.card_rejected", updated.userId, await eventBase(updated));
}

/** The approved card goes straight into the wallet so the rest of the app knows it. */
async function addToWallet(userId: string, slug: string): Promise<void> {
  try {
    const card = await Card.findOne({ slug }, "_id").lean<{ _id: Types.ObjectId } | null>();
    if (!card) {
      console.warn("[campaign/claims] approved card not in catalog", slug);
      return;
    }
    await UserCard.updateOne(
      { userId, cardId: card._id },
      { $setOnInsert: { userId, cardId: card._id } },
      { upsert: true },
    );
  } catch (err) {
    // Unique index race with a manual add — the card is in the wallet either way.
    if ((err as { code?: number }).code !== 11000) {
      console.error("[campaign/claims] wallet add failed", err);
    }
  }
}

/** Whether the wallet already holds a different card from this bank (the bank may reject). */
async function holdsOtherBankCard(userId: string, bank: string, slug: string): Promise<boolean> {
  const rows = await UserCard.find({ userId }, "cardId")
    .populate("cardId", "slug")
    .lean<{ cardId: { slug?: string } | null }[]>();
  return rows.some((r) => {
    const s = r.cardId?.slug;
    return !!s && s !== slug && isSameBankSlug(bank, s);
  });
}

async function eventBase(claim: Pick<CampaignClaimProps, "userId" | "cardSlug" | "bank">) {
  const user = await User.findById(claim.userId, "signupAttribution").lean<{
    signupAttribution?: { utm_source?: string; utm_campaign?: string; utm_content?: string };
  } | null>();
  const a = user?.signupAttribution;
  return {
    campaign: FESTIVE,
    cardSlug: claim.cardSlug,
    bank: claim.bank,
    utm_source: a?.utm_source ?? null,
    utm_campaign: a?.utm_campaign ?? null,
    utm_content: a?.utm_content ?? null,
  };
}

export { eventBase as claimEventBase };

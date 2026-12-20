import { Types } from "mongoose";
import Card from "@/models/Card";
import PartnerCard, { isRoutable } from "@/models/PartnerCard";
import type { ReviewAction, ReviewResult } from "@/types/cashkaro";

/**
 * Admin decisions on the card mapping. Each action reports what it did and,
 * per card, why it skipped anything, so a bulk "confirm and enable" can't
 * silently half-apply.
 *
 * Invariants kept here (the sync never switches anything on):
 *   - only a confirmed match can be enabled (the model's validator also checks);
 *   - at most one enabled CashKaro entry per card of ours, since CashKaro's
 *     catalogue has duplicates ("Axis Neo" active and inactive);
 *   - changing or clearing a match switches the card off.
 */

type Doc = InstanceType<typeof PartnerCard>;

const notFound = (id: string) => ({ id, reason: "Not found" });

export async function applyReview(action: ReviewAction, admin: string): Promise<ReviewResult> {
  const result: ReviewResult = { done: [], skipped: [] };
  const ids = action.action === "set" ? [action.id] : action.ids;
  const valid = ids.filter((id) => Types.ObjectId.isValid(id));
  result.skipped.push(...ids.filter((id) => !Types.ObjectId.isValid(id)).map(notFound));

  // CashKaro rows only: GroMo entries are managed in their own tab.
  const docs: Doc[] = await PartnerCard.find({ _id: { $in: valid }, partner: "cashkaro" });
  const found = new Set(docs.map((d) => String(d._id)));
  result.skipped.push(...valid.filter((id) => !found.has(id)).map(notFound));

  const reviewed = (d: Doc) => {
    d.reviewedBy = admin;
    d.reviewedAt = new Date();
  };

  if (action.action === "set") {
    // Active only, like the matcher: the sync would switch a deactivated card off anyway.
    const exists = await Card.exists({ slug: action.cardSlug, is_active: { $ne: false } });
    if (!exists) {
      result.skipped.push({ id: action.id, reason: `No active card with slug "${action.cardSlug}"` });
      return result;
    }
  }

  // Slugs already served by an enabled entry, so a batch can't enable two for one card.
  const taken =
    action.action === "enable"
      ? new Map(
          (
            await PartnerCard.find(
              {
                partner: "cashkaro",
                enabled: true,
                cardSlug: { $in: docs.map((d) => d.cardSlug).filter(Boolean) },
              },
              "_id cardSlug",
            ).lean<{ _id: Types.ObjectId; cardSlug: string }[]>()
          ).map((r) => [r.cardSlug, String(r._id)]),
        )
      : new Map<string, string>();

  for (const d of docs) {
    const id = String(d._id);
    switch (action.action) {
      case "set":
        if (d.enabled && d.cardSlug !== action.cardSlug) {
          d.enabled = false;
          d.disabledReason = `Re-pointed to another card by ${admin}; switch it on again to route`;
        }
        d.cardSlug = action.cardSlug;
        d.match = "confirmed";
        reviewed(d);
        break;

      case "confirm":
        if (!d.cardSlug) {
          result.skipped.push({ id, reason: "No card picked yet" });
          continue;
        }
        if (d.match === "ignored") {
          result.skipped.push({ id, reason: "Ignored; pick a card for it instead" });
          continue;
        }
        if (d.cardSlug !== action.expect[id]) {
          result.skipped.push({
            id,
            reason: "The suggested card changed since you loaded the page; reload and check it",
          });
          continue;
        }
        d.match = "confirmed";
        reviewed(d);
        break;

      case "ignore":
        if (d.enabled) d.disabledReason = `Ignored by ${admin}`;
        d.match = "ignored";
        d.enabled = false;
        reviewed(d);
        break;

      case "reset":
        if (d.enabled) d.disabledReason = `Match cleared by ${admin}`;
        d.cardSlug = null;
        d.match = "unmatched";
        d.enabled = false;
        reviewed(d);
        break;

      case "enable": {
        if (d.enabled) continue;
        if (!isRoutable(d)) {
          result.skipped.push({ id, reason: whyNotRoutable(d) });
          continue;
        }
        const holder = taken.get(d.cardSlug!);
        if (holder && holder !== id) {
          result.skipped.push({ id, reason: "Another CashKaro entry is already on for this card" });
          continue;
        }
        taken.set(d.cardSlug!, id);
        d.enabled = true;
        d.disabledReason = null;
        break;
      }

      case "disable":
        if (!d.enabled) continue;
        d.enabled = false;
        d.disabledReason = `Switched off by ${admin}`;
        break;
    }

    try {
      await d.save();
      result.done.push(id);
    } catch (err) {
      const reason =
        (err as { code?: number }).code === 11000
          ? "Another CashKaro entry is already on for this card"
          : err instanceof Error
            ? err.message
            : String(err);
      result.skipped.push({ id, reason });
    }
  }
  return result;
}

function whyNotRoutable(d: Doc): string {
  if (d.match !== "confirmed" || !d.cardSlug) return "Confirm the match first";
  if (d.campaignId === null) return "CashKaro's link has no campaign";
  if (!d.partnerActive) return "CashKaro marks it inactive";
  return "CashKaro doesn't pay for it";
}

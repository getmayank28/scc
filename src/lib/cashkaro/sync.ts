import type { AnyBulkWriteOperation } from "mongoose";
import Bank from "@/models/Bank";
import Card from "@/models/Card";
import PartnerCard, { type PartnerCardProps } from "@/models/PartnerCard";
import { fetchCatalogue, type CatalogueCard } from "./client";
import { matchCard, type OurCard } from "./match";

/**
 * Daily mirror of CashKaro's card catalogue into PartnerCard.
 *
 *   - Every card's link, campaign and paid/active flags are refreshed.
 *   - Rows nobody has reviewed (`auto`/`unmatched`) are re-matched, since our
 *     catalogue may have grown; `confirmed`/`ignored` rows are left alone.
 *   - An enabled card that stops being routable is switched off with a reason.
 *     Nothing here ever switches a card on — that takes a person.
 *   - Cards gone from the feed are marked inactive and switched off.
 *
 * A feed far smaller than what we already hold is treated as a broken
 * response, not as CashKaro retiring most of its cards.
 */

const PARTNER = "cashkaro" as const;
// Refuse a feed with fewer than this share of the cards we last saw active.
const MIN_FEED_SHARE = 0.5;

export interface CatalogueSyncResult {
  fetched: number;
  created: number;
  updated: number;
  autoMatched: number;
  needsReview: number;
  removed: number;
  switchedOff: { partnerCardId: string; name: string; reason: string }[];
}

type Existing = Pick<
  PartnerCardProps,
  "partnerCardId" | "name" | "match" | "cardSlug" | "enabled" | "partnerActive" | "commissionable"
>;

/**
 * Our live cards in the shape the matcher wants. Deactivated cards are left
 * out: they mustn't be suggested, and a CashKaro card pointing at one is
 * switched off by the sync (`offReason`).
 */
export async function loadOurCards(): Promise<OurCard[]> {
  const [cards, banks] = await Promise.all([
    Card.find(
      { slug: { $exists: true, $ne: "" }, is_active: { $ne: false } },
      "slug name bankId bankName",
    ).lean<
      { slug: string; name: string; bankId?: unknown; bankName?: string }[]
    >(),
    Bank.find({}, "name").lean<{ _id: unknown; name: string }[]>(),
  ]);
  const bankName = new Map(banks.map((b) => [String(b._id), b.name]));
  return cards.map((c) => ({
    slug: c.slug,
    name: c.name,
    bank: (c.bankId ? bankName.get(String(c.bankId)) : null) ?? null,
  }));
}

/** Why a card can't stay enabled, or null if it can. Mirrors `isRoutable` minus the match. */
export function offReason(
  card: Pick<PartnerCardProps, "partnerActive" | "commissionable" | "campaignId" | "cardSlug">,
  ourSlugs: Set<string>,
): string | null {
  if (!card.partnerActive) return "CashKaro marked the card inactive";
  if (!card.commissionable) return "CashKaro stopped paying for the card";
  if (card.campaignId === null) return "CashKaro's link has no campaign";
  if (!card.cardSlug || !ourSlugs.has(card.cardSlug)) {
    return "Our card is no longer active (or was removed)";
  }
  return null;
}

export async function syncCatalogue(
  load: () => Promise<CatalogueCard[]> = fetchCatalogue,
): Promise<CatalogueSyncResult> {
  const [feed, existing, ours] = await Promise.all([
    load(),
    PartnerCard.find(
      { partner: PARTNER },
      "partnerCardId name match cardSlug enabled partnerActive commissionable",
    ).lean<Existing[]>(),
    loadOurCards(),
  ]);

  // Two ways a broken response looks: cards missing, or cards all present but
  // suddenly inactive/unpaid. Either would switch off every enabled card.
  const activeBefore = existing.filter((e) => e.partnerActive).length;
  const payingBefore = existing.filter((e) => e.partnerActive && e.commissionable).length;
  const payingNow = feed.filter((c) => c.active && c.commissionable).length;
  if (feed.length < activeBefore * MIN_FEED_SHARE) {
    throw new Error(
      `CashKaro returned ${feed.length} cards but ${activeBefore} were active last sync; not syncing a partial catalogue`,
    );
  }
  if (payingNow < payingBefore * MIN_FEED_SHARE) {
    throw new Error(
      `CashKaro marks only ${payingNow} cards active and paying, down from ${payingBefore}; not syncing what looks like a broken response`,
    );
  }

  const now = new Date();
  const ourSlugs = new Set(ours.map((c) => c.slug));
  const byId = new Map(existing.map((e) => [e.partnerCardId, e]));
  const seen = new Set<string>();
  const ops: AnyBulkWriteOperation<PartnerCardProps>[] = [];
  const result: CatalogueSyncResult = {
    fetched: feed.length,
    created: 0,
    updated: 0,
    autoMatched: 0,
    needsReview: 0,
    removed: 0,
    switchedOff: [],
  };

  for (const card of feed) {
    // CashKaro has the odd duplicate alias; the first one wins.
    if (seen.has(card.partnerCardId)) continue;
    seen.add(card.partnerCardId);
    const prev = byId.get(card.partnerCardId);

    const set: Partial<PartnerCardProps> = {
      name: card.name,
      bankName: card.bankName,
      linkTemplate: card.linkTemplate,
      campaignId: card.campaignId,
      partnerActive: card.active,
      commissionable: card.commissionable,
      lastSeenAt: now,
      raw: card.raw,
    };

    if (!prev || prev.match === "auto" || prev.match === "unmatched") {
      const m = matchCard({ name: card.name, bank: card.bankName }, ours);
      const rematch: Partial<PartnerCardProps> = {
        candidates: m.candidates,
        cardSlug: m.cardSlug,
        match: m.cardSlug ? "auto" : "unmatched",
      };
      if (m.cardSlug) result.autoMatched++;
      else result.needsReview++;
      if (!prev) {
        Object.assign(set, rematch);
      } else {
        // Written only while the row is still unreviewed, so an admin's
        // confirm/set made while CashKaro was answering isn't overwritten.
        ops.push({
          updateOne: {
            filter: {
              partner: PARTNER,
              partnerCardId: card.partnerCardId,
              match: { $in: ["auto", "unmatched"] },
            },
            update: { $set: rematch },
          },
        });
      }
    }

    if (prev?.enabled) {
      const reason = offReason(
        { ...card, partnerActive: card.active, cardSlug: prev.cardSlug },
        ourSlugs,
      );
      if (reason) {
        set.enabled = false;
        set.disabledReason = reason;
        result.switchedOff.push({ partnerCardId: card.partnerCardId, name: card.name, reason });
      }
    }

    if (prev) result.updated++;
    else result.created++;

    // Defaults for a new row. MongoDB rejects an update that names a field in
    // both $set and $setOnInsert, so skip any default $set already covers.
    const defaults: Partial<PartnerCardProps> = {
      partner: PARTNER,
      partnerCardId: card.partnerCardId,
      enabled: false,
      disabledReason: null,
      reviewedBy: null,
      reviewedAt: null,
    };
    const setOnInsert = Object.fromEntries(
      Object.entries(defaults).filter(([k]) => !(k in set)),
    );

    ops.push({
      updateOne: {
        filter: { partner: PARTNER, partnerCardId: card.partnerCardId },
        update: { $set: set, $setOnInsert: setOnInsert },
        upsert: true,
      },
    });
  }

  for (const prev of existing) {
    if (seen.has(prev.partnerCardId) || !prev.partnerActive) continue;
    result.removed++;
    const reason = "No longer in CashKaro's catalogue";
    if (prev.enabled) {
      result.switchedOff.push({ partnerCardId: prev.partnerCardId, name: prev.name, reason });
    }
    ops.push({
      updateOne: {
        filter: { partner: PARTNER, partnerCardId: prev.partnerCardId },
        update: {
          $set: {
            partnerActive: false,
            enabled: false,
            ...(prev.enabled ? { disabledReason: reason } : {}),
          },
        },
      },
    });
  }

  if (ops.length) await PartnerCard.bulkWrite(ops, { ordered: false });
  return result;
}

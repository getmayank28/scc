import PartnerCard, { isRoutable, type PartnerCardProps } from "@/models/PartnerCard";

/**
 * Routing side of CashKaro: is a card switched on, and what link does a click
 * go to.
 *
 * CashKaro reserves p1 for itself, so it's sent empty; our click id goes in p2
 * and our user id in p3. Both come back on every row of their daily MIS,
 * which is how a report row is matched to the click.
 */

export type RoutableCard = Pick<
  PartnerCardProps,
  "partnerCardId" | "linkTemplate" | "campaignId" | "cardSlug"
>;

/**
 * The CashKaro entry Apply clicks for `cardSlug` should use, or null. Re-checks
 * `isRoutable` because `enabled` is only validated on document saves.
 */
export async function routableCashKaroCard(cardSlug: string): Promise<RoutableCard | null> {
  const card = await PartnerCard.findOne(
    { partner: "cashkaro", cardSlug, enabled: true },
    "partnerCardId linkTemplate campaignId cardSlug match partnerActive commissionable",
  ).lean<PartnerCardProps | null>();
  return card && isRoutable(card) ? card : null;
}

/** CashKaro's link with our ids in place of its placeholders. */
export function buildTrackingUrl(
  template: string,
  ids: { clickId: string; userId: string },
): string {
  const url = new URL(template);
  url.searchParams.set("p1", "");
  url.searchParams.set("p2", ids.clickId);
  url.searchParams.set("p3", ids.userId);
  return url.toString();
}

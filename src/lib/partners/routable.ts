import PartnerCard, {
  isRoutable,
  type Partner,
  type PartnerCardProps,
} from "@/models/PartnerCard";

export type RoutableCard = Pick<
  PartnerCardProps,
  "partner" | "partnerCardId" | "linkTemplate" | "campaignId" | "cardSlug"
>;

/**
 * The `partner` entry Apply clicks for `cardSlug` should use, or null. Re-checks
 * `isRoutable` because `enabled` is only validated on document saves.
 */
export async function routablePartnerCard(
  partner: Partner,
  cardSlug: string,
): Promise<RoutableCard | null> {
  const card = await PartnerCard.findOne(
    { partner, cardSlug, enabled: true },
    "partner partnerCardId linkTemplate campaignId cardSlug match partnerActive commissionable",
  ).lean<PartnerCardProps | null>();
  return card && isRoutable(card) ? card : null;
}

import mongoose, { Schema } from "mongoose";

/**
 * One row per card an affiliate partner sells, mirrored from the partner's
 * catalogue by the daily sync. It answers "which tracking link does this card
 * use?" for `/api/out`.
 *
 * Partner-generic: CashKaro rows come from its catalogue API (the daily sync);
 * GroMo has no API, so an admin enters its links by hand in the GroMo tab.
 * `partnerCardId` is the partner's own id (CashKaro's `card_alias`, which they
 * guarantee never changes; for GroMo, our card slug, one entry per card) and
 * `cardSlug` is ours.
 *
 * Routing safety: the sync may switch a card off on its own (partner marks it
 * inactive or non-commissionable), but only a person confirming the match can
 * switch it on — a wrong match sends users to apply for the wrong card.
 */

export type Partner = "cashkaro" | "gromo";
export const PARTNERS: Partner[] = ["cashkaro", "gromo"];

/**
 * Order `/api/out` tries partners in for a card; the first switched-on entry
 * wins and Cuelinks comes after all of them. GroMo only has entries for the
 * few cards it should serve, so those go GroMo → CashKaro → Cuelinks and
 * every other card CashKaro → Cuelinks.
 */
export const PARTNER_PRIORITY: Partner[] = ["gromo", "cashkaro"];

/** How `cardSlug` was set. Only `confirmed` rows may be enabled. */
export type CardMatch = "auto" | "confirmed" | "unmatched" | "ignored";
export const CARD_MATCHES: CardMatch[] = [
  "auto",
  "confirmed",
  "unmatched",
  "ignored",
];

export interface PartnerCardProps {
  partner: Partner;
  partnerCardId: string;
  /** The partner's card and bank names, kept for matching and review. */
  name: string;
  bankName: string | null;

  cardSlug: string | null;
  match: CardMatch;
  /** Best guesses from the matcher, shown on the review page. */
  candidates: {
    slug: string;
    name: string;
    score: number;
    sameBank: boolean;
  }[];
  /** Admin who last confirmed, ignored or re-pointed this row. */
  reviewedBy: string | null;
  reviewedAt: Date | null;

  /**
   * The partner's tracking link with its placeholders, filled per click.
   * CashKaro: exactly as their API returns it (`…&p1=…&p2=…&p3=…`).
   * GroMo: the admin-pasted link with `{sub}` after each partner code.
   */
  linkTemplate: string;
  /**
   * CashKaro's campaign; null when their link has none (some ship
   * `campaign_id=null`), which makes the card unroutable. GroMo has no
   * campaign ids, so it's always null there.
   */
  campaignId: number | null;

  // Copied from the partner each sync. Either false means don't route.
  partnerActive: boolean;
  commissionable: boolean;

  /** Our switch: route this card's Apply clicks through the partner. */
  enabled: boolean;
  /** Why the sync last switched this card off, e.g. "CashKaro stopped paying for it". */
  disabledReason: string | null;

  lastSeenAt: Date;
  raw: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

/** Everything that must hold, besides `enabled`, before a card's clicks go through the partner. */
export function isRoutable(
  card: Pick<
    PartnerCardProps,
    "partner" | "match" | "cardSlug" | "campaignId" | "partnerActive" | "commissionable"
  >,
): boolean {
  return (
    card.match === "confirmed" &&
    !!card.cardSlug &&
    (card.partner !== "cashkaro" || card.campaignId !== null) &&
    card.partnerActive &&
    card.commissionable
  );
}

const PartnerCardSchema = new Schema<PartnerCardProps>(
  {
    partner: { type: String, enum: PARTNERS, required: true },
    partnerCardId: { type: String, required: true },
    name: { type: String, required: true },
    bankName: { type: String, default: null },

    cardSlug: { type: String, default: null },
    match: {
      type: String,
      enum: CARD_MATCHES,
      required: true,
      default: "unmatched",
    },
    candidates: [
      {
        _id: false,
        slug: { type: String, required: true },
        name: { type: String, required: true },
        score: { type: Number, required: true },
        sameBank: { type: Boolean, required: true },
      },
    ],
    reviewedBy: { type: String, default: null },
    reviewedAt: { type: Date, default: null },

    linkTemplate: { type: String, required: true },
    campaignId: { type: Number, default: null },

    partnerActive: { type: Boolean, required: true },
    commissionable: { type: Boolean, required: true },

    enabled: {
      type: Boolean,
      default: false,
      // Guards document saves. Update queries can't see the other fields, so
      // `/api/out` applies the same conditions when it looks a card up.
      validate: {
        validator(this: unknown, on: boolean) {
          if (!on || this instanceof mongoose.Query) return true;
          return isRoutable(this as PartnerCardProps);
        },
        message:
          "Only a confirmed, matched card that the partner marks active and commissionable (and, for CashKaro, with a campaign) can be enabled",
      },
    },
    disabledReason: { type: String, default: null },

    lastSeenAt: { type: Date, required: true },
    raw: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, minimize: false },
);

PartnerCardSchema.index({ partner: 1, partnerCardId: 1 }, { unique: true });
// `/api/out` looks up the routable row for a card.
PartnerCardSchema.index({ cardSlug: 1, enabled: 1 });
// At most one enabled entry per partner per card of ours (CashKaro's catalogue
// has duplicates). Enforced here so two admins switching on two duplicates at
// once can't both win. Different partners may both be on for a card: then
// PARTNER_PRIORITY decides, and the other is the fallback.
PartnerCardSchema.index(
  { partner: 1, cardSlug: 1 },
  { unique: true, partialFilterExpression: { enabled: true } },
);

export default mongoose.models.PartnerCard ||
  mongoose.model<PartnerCardProps>("PartnerCard", PartnerCardSchema);

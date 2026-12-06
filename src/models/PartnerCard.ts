import mongoose, { Schema } from "mongoose";

/**
 * One row per card an affiliate partner sells, mirrored from the partner's
 * catalogue by the daily sync. It answers "which tracking link does this card
 * use?" for `/api/out`.
 *
 * Partner-generic so GroMo or later networks fit the same table; CashKaro is
 * the first. `partnerCardId` is the partner's own id (CashKaro's `card_alias`,
 * which they guarantee never changes) and `cardSlug` is ours.
 *
 * Routing safety: the sync may switch a card off on its own (partner marks it
 * inactive or non-commissionable), but only a person confirming the match can
 * switch it on — a wrong match sends users to apply for the wrong card.
 */

export type Partner = "cashkaro";
export const PARTNERS: Partner[] = ["cashkaro"];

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
   * The partner's tracking link exactly as their API returns it, placeholders
   * included (CashKaro: `…&p1={click_id}&p2={user_id}`). Filled per click.
   */
  linkTemplate: string;
  /** Null when the partner's link has no campaign (CashKaro ships some `campaign_id=null`). */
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
    "match" | "cardSlug" | "campaignId" | "partnerActive" | "commissionable"
  >,
): boolean {
  return (
    card.match === "confirmed" &&
    !!card.cardSlug &&
    card.campaignId !== null &&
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
          "Only a confirmed, matched card with a campaign that the partner marks active and commissionable can be enabled",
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
// At most one enabled entry per card of ours (CashKaro's catalogue has
// duplicates). Enforced here so two admins switching on two duplicates at
// once can't both win.
PartnerCardSchema.index(
  { partner: 1, cardSlug: 1 },
  { unique: true, partialFilterExpression: { enabled: true } },
);

export default mongoose.models.PartnerCard ||
  mongoose.model<PartnerCardProps>("PartnerCard", PartnerCardSchema);

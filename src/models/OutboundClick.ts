import mongoose, { Schema } from "mongoose";
import type { Attribution } from "@/lib/analytics/attribution";
import { AttributionSchema } from "./attributionSchema";
import type { Partner } from "./PartnerCard";

/**
 * One row per outbound click through `/api/out`. This is our own record of the
 * click; Phase 2 joins Cuelinks transactions back onto it via the sub IDs.
 *
 * `step` records which rung of the resolution ladder produced the destination,
 * so we can see how much traffic actually earns versus falls through.
 */
export type OutboundStep =
  | "cuelinks" // converted through Cuelinks and affiliated
  | "cuelinks_static" // pre-made Cuelinks link, redirected as-is
  | "gromo" // GroMo: a PartnerCard link carrying our sub code, or an older Link-table link as-is
  | "cashkaro" // CashKaro tracking link (PartnerCard), our ids in p2/p3
  | "partner" // another affiliate network's link, redirected as-is
  | "direct" // raw destination, nothing affiliated
  | "bank_site" // card fell back to its bank's website
  | "internal"; // nothing usable; sent back into our app

export interface OutboundClickProps {
  userId: string;
  type: "card" | "portal" | "voucher" | "offer";
  targetId: string;
  surface: string;
  cardSlug?: string;
  /** Portal or giftor slug the click went to; for offers, the deal's portal. */
  merchantSlug?: string | null;
  channelId?: number;
  step: OutboundStep;
  destination: string;
  redirectUrl: string;
  affiliated: boolean;
  /** Cuelinks campaign. A CashKaro click's campaign is in `partnerCampaignId`. */
  campaignId?: number | null;
  /** Set when a PartnerCard entry (CashKaro, GroMo) served the click. */
  partner?: Partner | null;
  /** The partner's card id (CashKaro's `card_alias`) and campaign. */
  partnerCardId?: string | null;
  partnerCampaignId?: number | null;
  /**
   * GroMo clicks: the 8-character code we appended to GroMo's partner code in
   * the link. GroMo's links can't take our 24-character click id, so their
   * report will name this code instead.
   */
  subCode?: string | null;
  device: "mobile" | "desktop";
  /** The visitor's ad attribution at click time — covers anonymous clicks too. */
  attribution?: Attribution;
  createdAt: Date;
}

const OutboundClickSchema = new Schema<OutboundClickProps>(
  {
    userId: { type: String, required: true, index: true },
    type: { type: String, enum: ["card", "portal", "voucher", "offer"], required: true },
    targetId: { type: String, required: true },
    surface: { type: String, required: true },
    cardSlug: { type: String },
    merchantSlug: { type: String, default: null },
    channelId: { type: Number },
    step: {
      type: String,
      enum: [
        "cuelinks",
        "cuelinks_static",
        "gromo",
        "cashkaro",
        "partner",
        "direct",
        "bank_site",
        "internal",
      ],
      required: true,
    },
    destination: { type: String, required: true },
    redirectUrl: { type: String, required: true },
    affiliated: { type: Boolean, required: true },
    campaignId: { type: Number, default: null },
    partner: { type: String, enum: ["cashkaro", "gromo", null], default: null },
    partnerCardId: { type: String, default: null },
    partnerCampaignId: { type: Number, default: null },
    subCode: { type: String, default: null },
    device: { type: String, enum: ["mobile", "desktop"], required: true },
    attribution: { type: AttributionSchema, required: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

OutboundClickSchema.index({ type: 1, targetId: 1, createdAt: -1 });
// A GroMo report row names only the sub code, so it must point at one click.
OutboundClickSchema.index(
  { subCode: 1 },
  { unique: true, partialFilterExpression: { subCode: { $type: "string" } } },
);

export default mongoose.models.OutboundClick ||
  mongoose.model<OutboundClickProps>("OutboundClick", OutboundClickSchema);

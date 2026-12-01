import "server-only";
import { Types } from "mongoose";
import User from "@/models/User";
import UserCard from "@/models/UserCard";
import Card from "@/models/Card";
import CampaignClaim from "@/models/CampaignClaim";
import WhatsAppConversation from "@/models/WhatsAppConversation";
import { TEMPLATE_VARIABLES, type TemplateVariableKey } from "@/types/whatsappInbox";
import { toLocal } from "./phone";

/**
 * Fills template {{n}} from what we know about the user on a number.
 * A value is null when there's nothing to fill it with (no account, no
 * cards, …); the admin then types it in, and the send API refuses blanks.
 */

type Resolved = Record<TemplateVariableKey, string | null>;

const humanize = (v?: string | null) =>
  v ? (v.charAt(0).toUpperCase() + v.slice(1)).replace(/_/g, " ") : null;

const firstWord = (v?: string | null) => v?.trim().split(/\s+/)[0] || null;

export async function resolveVariables(phone: string): Promise<Resolved> {
  const empty = Object.fromEntries(TEMPLATE_VARIABLES.map((v) => [v.key, null])) as Resolved;

  const conv = await WhatsAppConversation.findOne({ phone }, "displayName userId").lean<{
    displayName?: string;
    userId?: string;
  } | null>();

  const local = toLocal(phone);
  const user = local
    ? await User.findOne({ phoneNumber: local, isPhoneVerified: true }, "name employmentType").lean<{
        _id: Types.ObjectId;
        name?: string;
        employmentType?: string;
      } | null>()
    : null;

  // Without an account the WhatsApp profile name is the best guess for a first name.
  const result: Resolved = { ...empty, firstName: firstWord(conv?.displayName) };
  if (!user) return result;

  const uid = user._id.toString();
  const [cards, claim] = await Promise.all([
    UserCard.find({ userId: uid }, "cardId createdAt").sort({ createdAt: -1 }).lean<{ cardId: Types.ObjectId }[]>(),
    CampaignClaim.findOne({ userId: uid }, "cardSlug amount status")
      .sort({ appliedAt: -1 })
      .lean<{ cardSlug: string; amount: number; status: string } | null>(),
  ]);

  const [latestCard, claimCard] = await Promise.all([
    cards[0] ? Card.findById(cards[0].cardId, "name").lean<{ name: string } | null>() : null,
    claim ? Card.findOne({ slug: claim.cardSlug }, "name").lean<{ name: string } | null>() : null,
  ]);

  return {
    firstName: firstWord(user.name) ?? result.firstName,
    fullName: user.name?.trim() || null,
    latestCardName: latestCard?.name ?? null,
    cardCount: String(cards.length),
    employmentType: humanize(user.employmentType),
    claimCardName: claim ? (claimCard?.name ?? claim.cardSlug) : null,
    claimAmount: claim ? `₹${claim.amount.toLocaleString("en-IN")}` : null,
    claimStatus: claim ? humanize(claim.status) : null,
  };
}

/** Per {{n}}: the mapped variable's value, or null for unmapped / unknown. */
export function fillParams(variables: string[], paramCount: number, resolved: Resolved): (string | null)[] {
  return Array.from({ length: paramCount }, (_, i) => {
    const key = variables[i] as TemplateVariableKey | undefined;
    return key && key in resolved ? resolved[key] : null;
  });
}

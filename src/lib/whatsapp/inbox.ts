import "server-only";
import { Types } from "mongoose";
import WhatsAppConversation from "@/models/WhatsAppConversation";
import WhatsAppMessage from "@/models/WhatsAppMessage";
import User from "@/models/User";
import UserCard from "@/models/UserCard";
import Card from "@/models/Card";
import CampaignClaim from "@/models/CampaignClaim";
import type {
  InboxConversation,
  InboxConversationDetail,
  InboxMessage,
  InboxView,
} from "@/types/whatsappInbox";
import { toLocal, toWa } from "./phone";

/** Read side of the admin WhatsApp inbox. Routes under /api/admin/whatsapp/* wrap these. */

const MAX_CONVERSATIONS = 300;
export const MAX_MESSAGES = 500;

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A path segment → WhatsApp-form number, or null if it isn't a phone number. */
export function parsePhoneParam(raw: string): string | null {
  const digits = decodeURIComponent(raw).replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15 ? toWa(digits) : null;
}

type ConvLean = {
  phone: string;
  userId?: string;
  displayName?: string;
  lastInboundAt?: Date;
  lastMessageAt?: Date;
  lastMessagePreview?: string;
  lastDirection?: "inbound" | "outbound";
  unreadCount?: number;
  status?: "open" | "waiting" | "closed";
  optedOutAt?: Date;
  notes?: string;
};

const iso = (d?: Date | null) => (d ? new Date(d).toISOString() : null);

function toInboxConversation(c: ConvLean, userName?: string): InboxConversation {
  return {
    phone: c.phone,
    userId: c.userId ?? null,
    displayName: c.displayName ?? null,
    userName: userName ?? null,
    lastInboundAt: iso(c.lastInboundAt),
    lastMessageAt: iso(c.lastMessageAt),
    lastMessagePreview: c.lastMessagePreview ?? "",
    lastDirection: c.lastDirection ?? null,
    unreadCount: c.unreadCount ?? 0,
    status: c.status ?? "open",
    optedOut: Boolean(c.optedOutAt),
  };
}

async function userNames(userIds: (string | undefined)[]): Promise<Map<string, string>> {
  const ids = [...new Set(userIds.filter((id): id is string => !!id && Types.ObjectId.isValid(id)))];
  if (!ids.length) return new Map();
  const users = await User.find({ _id: { $in: ids } }, "name").lean<{ _id: Types.ObjectId; name?: string }[]>();
  return new Map(users.filter((u) => u.name).map((u) => [u._id.toString(), u.name!]));
}

export async function listConversations(args: {
  view: InboxView;
  q?: string;
  /** Newest `limit` conversations; the UI raises it for "Load more" so polling keeps working. */
  limit: number;
}): Promise<{ conversations: InboxConversation[]; hasMore: boolean }> {
  const n = Math.min(MAX_CONVERSATIONS, Math.max(1, args.limit));
  const filter: Record<string, unknown> = {};
  if (args.view === "unread") filter.unreadCount = { $gt: 0 };
  if (args.view === "open") filter.status = { $ne: "closed" };
  if (args.view === "closed") filter.status = "closed";

  const q = args.q?.trim();
  if (q) {
    const digits = q.replace(/\D/g, "");
    if (digits.length >= 3 && digits.length === q.replace(/[\s+()-]/g, "").length) {
      filter.phone = { $regex: escapeRegex(digits) };
    } else {
      const rx = new RegExp(escapeRegex(q), "i");
      const matches = await User.find({ name: rx }, "_id").limit(50).lean<{ _id: Types.ObjectId }[]>();
      filter.$or = [
        { displayName: rx },
        { userId: { $in: matches.map((u) => u._id.toString()) } },
      ];
    }
  }

  const rows = await WhatsAppConversation.find(filter)
    .sort({ lastMessageAt: -1 })
    .limit(n + 1)
    .lean<ConvLean[]>();
  const page = rows.slice(0, n);
  const names = await userNames(page.map((c) => c.userId));

  return {
    conversations: page.map((c) => toInboxConversation(c, c.userId ? names.get(c.userId) : undefined)),
    hasMore: rows.length > n,
  };
}

export async function unreadConversationCount(): Promise<number> {
  return WhatsAppConversation.countDocuments({ unreadCount: { $gt: 0 } });
}

/** The conversation (or a blank one for a number that hasn't talked to us) plus who the user is. */
export async function getConversationDetail(phone: string): Promise<InboxConversationDetail> {
  const conv = await WhatsAppConversation.findOne({ phone }).lean<ConvLean | null>();

  let userId = conv?.userId;
  if (!userId) {
    const local = toLocal(phone);
    const u = local
      ? await User.findOne({ phoneNumber: local, isPhoneVerified: true }, "_id").lean<{ _id: Types.ObjectId } | null>()
      : null;
    userId = u?._id.toString();
  }

  const user = userId && Types.ObjectId.isValid(userId)
    ? await User.findById(
        userId,
        "name email phoneNumber employmentType salaryRange informationConsent promotionalConsent signupAttribution createdAt",
      ).lean<{
        _id: Types.ObjectId;
        name?: string;
        email?: string;
        phoneNumber?: string;
        employmentType?: string;
        salaryRange?: string;
        informationConsent?: boolean;
        promotionalConsent?: boolean;
        signupAttribution?: { utm_source?: string; utm_campaign?: string };
        createdAt?: Date;
      } | null>()
    : null;

  let cards: InboxConversationDetail["cards"] = [];
  let claims: InboxConversationDetail["claims"] = [];
  if (user) {
    const uid = user._id.toString();
    const [userCards, userClaims] = await Promise.all([
      UserCard.find({ userId: uid }, "cardId").lean<{ cardId: Types.ObjectId }[]>(),
      CampaignClaim.find({ userId: uid }, "cardSlug bank status amount appliedAt")
        .sort({ appliedAt: -1 })
        .limit(10)
        .lean<{ cardSlug: string; bank: string; status: string; amount: number; appliedAt: Date }[]>(),
    ]);

    const slugs = userClaims.map((c) => c.cardSlug);
    const cardDocs = await Card.find(
      { $or: [{ _id: { $in: userCards.map((c) => c.cardId) } }, { slug: { $in: slugs } }] },
      "name bankName slug",
    ).lean<{ _id: Types.ObjectId; name: string; bankName?: string; slug: string }[]>();
    const byId = new Map(cardDocs.map((c) => [c._id.toString(), c]));
    const bySlug = new Map(cardDocs.map((c) => [c.slug, c]));

    cards = userCards
      .map((uc) => byId.get(uc.cardId.toString()))
      .filter((c): c is NonNullable<typeof c> => !!c)
      .map((c) => ({ name: c.name, slug: c.slug }));
    claims = userClaims.map((c) => ({
      cardName: bySlug.get(c.cardSlug)?.name ?? c.cardSlug,
      status: c.status,
      amount: c.amount,
      appliedAt: iso(c.appliedAt),
    }));
  }

  const base: ConvLean = conv ?? { phone, unreadCount: 0, status: "open" };
  return {
    conversation: toInboxConversation({ ...base, userId }, user?.name),
    exists: Boolean(conv),
    notes: conv?.notes ?? "",
    user: user
      ? {
          id: user._id.toString(),
          name: user.name ?? null,
          email: user.email ?? null,
          phoneNumber: user.phoneNumber ?? null,
          employmentType: user.employmentType ?? null,
          salaryRange: user.salaryRange ?? null,
          informationConsent: Boolean(user.informationConsent),
          promotionalConsent: Boolean(user.promotionalConsent),
          signupSource: user.signupAttribution?.utm_source ?? null,
          signupCampaign: user.signupAttribution?.utm_campaign ?? null,
          createdAt: iso(user.createdAt),
        }
      : null,
    cards,
    claims,
  };
}

type MsgLean = {
  _id: Types.ObjectId;
  direction: "inbound" | "outbound";
  status: string;
  text?: string;
  messageType?: string;
  templateId?: string;
  origin?: string;
  category?: string;
  sentBy?: string;
  media?: { type: string; url?: string; caption?: string };
  errorCode?: string;
  errorReason?: string;
  createdAt: Date;
};

/** The newest `limit` messages, returned oldest first. */
export async function listMessages(
  phone: string,
  limit: number,
): Promise<{ messages: InboxMessage[]; hasMore: boolean }> {
  const n = Math.min(MAX_MESSAGES, Math.max(1, limit));
  const rows = await WhatsAppMessage.find(
    { phone, status: { $ne: "other" } },
    "direction status text messageType templateId origin category sentBy media errorCode errorReason createdAt",
  )
    .sort({ createdAt: -1 })
    .limit(n + 1)
    .lean<MsgLean[]>();

  const page = rows.slice(0, n).reverse();
  return {
    hasMore: rows.length > n,
    messages: page.map((m) => ({
      id: m._id.toString(),
      direction: m.direction,
      status: m.status,
      text: m.text ?? null,
      messageType: m.messageType ?? null,
      templateId: m.templateId ?? null,
      origin: m.origin ?? null,
      category: m.category ?? null,
      sentBy: m.sentBy ?? null,
      media: m.media ?? null,
      errorCode: m.errorCode ?? null,
      errorReason: m.errorReason ?? null,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

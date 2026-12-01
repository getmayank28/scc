import WhatsAppConversation, {
  type IWhatsAppConversation,
} from "@/models/WhatsAppConversation";
import User from "@/models/User";
import { toLocal, toWa } from "./phone";

/** WhatsApp's customer-service window: free text is allowed this long after the user's last message. */
export const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;

const PREVIEW_LENGTH = 140;

const preview = (text: string) =>
  text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH - 1)}…` : text;

/** Milliseconds left to send free text, 0 when the window is closed. */
export function windowRemainingMs(
  conv: Pick<IWhatsAppConversation, "lastInboundAt"> | null | undefined,
  now = Date.now(),
): number {
  if (!conv?.lastInboundAt) return 0;
  return Math.max(0, conv.lastInboundAt.getTime() + SERVICE_WINDOW_MS - now);
}

/** The verified FiSense account on this number, if any. */
export async function findUserIdByPhone(phone: string): Promise<string | undefined> {
  const local = toLocal(phone);
  if (!local) return undefined;
  const user = await User.findOne({ phoneNumber: local, isPhoneVerified: true }, "_id").lean<{
    _id: { toString(): string };
  } | null>();
  return user?._id.toString();
}

export async function recordInbound(args: {
  phone: string;
  at: Date;
  preview: string;
  displayName?: string;
  userId?: string;
}): Promise<void> {
  await WhatsAppConversation.updateOne(
    { phone: toWa(args.phone) },
    {
      $setOnInsert: { phone: toWa(args.phone) },
      $set: {
        lastInboundAt: args.at,
        lastMessageAt: args.at,
        lastMessagePreview: preview(args.preview),
        lastDirection: "inbound",
        // A new message reopens a closed conversation.
        status: "open",
        ...(args.displayName ? { displayName: args.displayName } : {}),
        ...(args.userId ? { userId: args.userId } : {}),
      },
      $inc: { unreadCount: 1 },
    },
    { upsert: true },
  );
}

export async function recordOutbound(args: {
  phone: string;
  at: Date;
  preview: string;
  userId?: string;
}): Promise<void> {
  await WhatsAppConversation.updateOne(
    { phone: toWa(args.phone) },
    {
      $setOnInsert: { phone: toWa(args.phone), unreadCount: 0, status: "open" },
      $set: {
        lastOutboundAt: args.at,
        lastMessageAt: args.at,
        lastMessagePreview: preview(args.preview),
        lastDirection: "outbound",
        ...(args.userId ? { userId: args.userId } : {}),
      },
    },
    { upsert: true },
  );
}

/**
 * STOP / START from the user. The opt-out lives on the conversation (so a
 * later login, which re-ticks consent, doesn't undo it) and is checked by
 * every template sender: lib/whatsapp/policy.ts, lib/campaign/notify.ts and
 * the campaign route. It also mirrors into users.promotionalConsent.
 */
export async function setOptOut(phone: string, optedOut: boolean): Promise<void> {
  await WhatsAppConversation.updateOne(
    { phone: toWa(phone) },
    optedOut
      ? { $set: { optedOutAt: new Date() }, $setOnInsert: { phone: toWa(phone) } }
      : { $unset: { optedOutAt: "" }, $setOnInsert: { phone: toWa(phone) } },
    { upsert: true },
  );
  const local = toLocal(phone);
  if (local) {
    await User.updateOne(
      { phoneNumber: local, isPhoneVerified: true },
      { $set: { promotionalConsent: !optedOut } },
    );
  }
}

/** True if the user on this number sent STOP (and not START since). */
export async function isOptedOut(phone: string): Promise<boolean> {
  const conv = await WhatsAppConversation.findOne({ phone: toWa(phone) }, "optedOutAt").lean<{
    optedOutAt?: Date;
  } | null>();
  return Boolean(conv?.optedOutAt);
}

const STOP_WORDS = new Set(["stop", "unsubscribe", "stop all", "opt out", "optout"]);
const START_WORDS = new Set(["start", "subscribe", "unstop"]);

/** "STOP" / "start" etc. as a whole message, or null. */
export function optKeyword(text: string | undefined): "stop" | "start" | null {
  const t = text?.trim().toLowerCase().replace(/[.!]+$/, "");
  if (!t) return null;
  if (STOP_WORDS.has(t)) return "stop";
  if (START_WORDS.has(t)) return "start";
  return null;
}

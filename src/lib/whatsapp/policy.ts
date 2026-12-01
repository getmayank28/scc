import WhatsAppConversation from "@/models/WhatsAppConversation";
import WhatsAppMessage, { type WhatsAppOrigin } from "@/models/WhatsAppMessage";
import User from "@/models/User";
import { toLocal, toWa } from "./phone";
import { windowRemainingMs } from "./conversation";

/**
 * Who may be sent what. Checked before any admin send (and anything else that
 * starts a conversation); OTP and claim updates keep their own rules.
 *
 *  - free text            → only inside the 24h window the user's last message opened
 *  - marketing template   → users.promotionalConsent, not opted out, ≤ 2 per user per 7 days
 *  - utility template     → users.informationConsent, not opted out
 *  - authentication       → always (the user asked for it)
 *
 * A number with no FiSense account has no consent on record, so it can only
 * get free-text replies inside the window.
 */

export const MARKETING_CAP = 2;
export const MARKETING_CAP_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export type TemplateCategory = "marketing" | "utility" | "authentication";

export type SendIntent =
  | { kind: "text" }
  | { kind: "template"; category: TemplateCategory };

export type BlockReason =
  | "window_closed"
  | "opted_out"
  | "no_account"
  | "no_promotional_consent"
  | "no_information_consent"
  | "marketing_cap";

export type PolicyResult =
  | { ok: true }
  | { ok: false; reason: BlockReason; message: string };

const block = (reason: BlockReason, message: string): PolicyResult => ({
  ok: false,
  reason,
  message,
});

export async function checkSend(phone: string, intent: SendIntent): Promise<PolicyResult> {
  const wa = toWa(phone);
  const conv = await WhatsAppConversation.findOne({ phone: wa }, "lastInboundAt optedOutAt").lean();

  if (intent.kind === "text") {
    return windowRemainingMs(conv) > 0
      ? { ok: true }
      : block(
          "window_closed",
          "The user hasn't messaged in the last 24 hours. Send a template instead.",
        );
  }

  if (intent.category === "authentication") return { ok: true };

  if (conv?.optedOutAt) {
    return block("opted_out", "The user replied STOP. They can send START to opt back in.");
  }

  const local = toLocal(wa);
  const user = local
    ? await User.findOne(
        { phoneNumber: local, isPhoneVerified: true },
        "informationConsent promotionalConsent",
      ).lean<{ informationConsent?: boolean; promotionalConsent?: boolean } | null>()
    : null;
  if (!user) {
    return block("no_account", "No FiSense account on this number, so there's no consent on record for templates.");
  }

  if (intent.category === "utility") {
    return user.informationConsent
      ? { ok: true }
      : block("no_information_consent", "The user hasn't consented to WhatsApp updates.");
  }

  if (!user.promotionalConsent) {
    return block("no_promotional_consent", "The user hasn't consented to promotional messages.");
  }

  const recent = await WhatsAppMessage.countDocuments({
    phone: wa,
    direction: "outbound",
    category: "marketing",
    status: { $ne: "failed" },
    createdAt: { $gte: new Date(Date.now() - MARKETING_CAP_WINDOW_MS) },
  });
  if (recent >= MARKETING_CAP) {
    return block(
      "marketing_cap",
      `The user already got ${recent} marketing messages in the last 7 days (limit ${MARKETING_CAP}).`,
    );
  }

  return { ok: true };
}

/** Origins a person or bot triggers by hand: these are the ones fenced off outside production. */
const MANUAL_ORIGINS = new Set<WhatsAppOrigin>(["admin", "bot", "autoreply", "campaign"]);

/**
 * Outside production (stage, previews, local, which may point at the prod DB),
 * manual sends only go to WHATSAPP_TEST_PHONES, so testing the inbox can't
 * message real users. OTPs and claim updates are not fenced: stage login needs them.
 */
export function allowedInThisEnv(phone: string, origin: WhatsAppOrigin | undefined): boolean {
  if (process.env.VERCEL_ENV === "production") return true;
  if (!origin || !MANUAL_ORIGINS.has(origin)) return true;
  const allow = new Set(
    (process.env.WHATSAPP_TEST_PHONES ?? "")
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean)
      .map(toWa),
  );
  return allow.has(toWa(phone));
}

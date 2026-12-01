import { issueChatToken } from "@/lib/utils/chatToken";
import { joinTextMessagesByMid } from "@/lib/utils/content";
import { sendTemplate, sendText } from "./send";

/**
 * Zijus studio bot auto-reply to inbound WhatsApp messages.
 *
 * OFF by default: inbound messages are answered by people from the admin
 * inbox. Set WHATSAPP_BOT_ENABLED=true (production only) to switch it back on.
 */

const WHATSAPP_BOT_URL = "https://agent.platform.zijus.com/api/fisensewhatsapp-5768";
const AUTO_REPLY_TEMPLATE_ID = "5da9a967-c168-42f7-8d92-7a48992363d1";

export function botEnabled(): boolean {
  return (
    process.env.WHATSAPP_BOT_ENABLED === "true" &&
    // Gupshup delivers the inbound webhook to every configured callback URL
    // (prod and stage), so only one environment may reply.
    process.env.VERCEL_ENV === "production"
  );
}

// WhatsApp supports a lighter markdown than the bot emits: single `*` for
// bold (the bot uses `**`). Normalise so replies render correctly.
function toWhatsAppMarkdown(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, "*$1*");
}

type StudioMessage = {
  m_id: string;
  content: string;
  ts: string;
  type?: string;
};

// Ask the studio bot for a reply and return the joined text, or undefined if
// the bot errors or has nothing to say.
async function getBotReply(message: string, userId?: string): Promise<string | undefined> {
  const token = issueChatToken({ userId: userId ?? "" });

  const res = await fetch(WHATSAPP_BOT_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ messages: [{ content: message }] }),
  });

  if (!res.ok) {
    console.error(
      "[whatsapp-bot] reply http error:",
      res.status,
      await res.text().catch(() => ""),
    );
    return undefined;
  }

  // Raw fetch returns the body directly; RTK wraps it in `.data`. Accept either.
  const data = (await res.json()) as {
    messages?: StudioMessage[];
    data?: { messages?: StudioMessage[] };
  };

  // The bot streams its answer as several TextMessage chunks sharing an m_id.
  const rawMessages = data?.data?.messages ?? data?.messages ?? [];
  const textMessages = rawMessages.filter((m) => m?.type === "TextMessage");
  const reply = joinTextMessagesByMid(textMessages)
    .map((m) => m?.content)
    .filter(Boolean)
    .join("\n\n")
    .trim();
  return reply || undefined;
}

/**
 * Reply with the bot's answer as free text (the inbound message opened the
 * 24h window), falling back to the generic template so the user is never
 * left without a response. Never throws.
 */
export async function replyWithBot(args: {
  phone: string;
  text?: string;
  senderName?: string;
  userId?: string;
}): Promise<void> {
  try {
    if (args.text) {
      const reply = await getBotReply(args.text, args.userId);
      if (reply) {
        const sent = await sendText({
          phoneNumber: args.phone,
          text: toWhatsAppMarkdown(reply),
          origin: "bot",
          userId: args.userId,
        });
        if (sent.ok) return;
      }
    }

    const firstName = args.senderName?.trim().split(/\s+/)[0] || "there";
    await sendTemplate({
      phoneNumber: args.phone,
      templateId: AUTO_REPLY_TEMPLATE_ID,
      params: [firstName],
      origin: "autoreply",
      userId: args.userId,
    });
  } catch (err) {
    console.error("[whatsapp-bot] auto-reply failed:", err);
  }
}

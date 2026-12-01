import type { Types } from "mongoose";
import WhatsAppMessage, {
  type IWhatsAppMessage,
  type WhatsAppCategory,
  type WhatsAppOrigin,
} from "@/models/WhatsAppMessage";
import { toWa } from "./phone";
import { recordOutbound } from "./conversation";
import { allowedInThisEnv } from "./policy";

/**
 * The one Gupshup sender. Every outbound message goes through here and is
 * logged as a `WhatsAppMessage`, which the Gupshup webhook then moves through
 * sent → delivered → read / failed by `gsId`.
 *
 * Consent and the 24h window are the caller's job: run `checkSend` from
 * ./policy before an admin send. OTPs need none; claim updates check
 * `informationConsent` themselves (lib/campaign/notify.ts).
 *
 * Messages from an admin, the bot or the auto-reply also update the
 * WhatsAppConversation; OTPs and claim updates don't, so logins don't fill the inbox.
 */

const GUPSHUP_TEMPLATE_URL = "https://api.gupshup.io/wa/api/v1/template/msg";
const GUPSHUP_MESSAGE_URL = "https://api.gupshup.io/wa/api/v1/msg";

const CONVERSATION_ORIGINS = new Set<WhatsAppOrigin>(["admin", "bot", "autoreply"]);

interface CommonArgs {
  /** 10-digit Indian number, or already prefixed with 91. */
  phoneNumber: string;
  origin: WhatsAppOrigin;
  /** Admin phone number, for messages an admin sent. */
  sentBy?: string;
  userId?: string;
  claimId?: Types.ObjectId;
}

export interface SendTemplateArgs extends CommonArgs {
  templateId: string;
  params: string[];
  category?: Exclude<WhatsAppCategory, "service">;
  /** Readable copy of the rendered message for the admin log. */
  text?: string;
}

export interface SendTextArgs extends CommonArgs {
  text: string;
}

export type SendResult =
  | { ok: true; message: IWhatsAppMessage | null; messageId?: string }
  | { ok: false; message: IWhatsAppMessage | null; error: string };

export function sendTemplate(args: SendTemplateArgs): Promise<SendResult> {
  return send(
    GUPSHUP_TEMPLATE_URL,
    { template: JSON.stringify({ id: args.templateId, params: args.params }) },
    {
      ...args,
      messageType: "template",
      templateId: args.templateId,
      params: args.params,
      category: args.category,
      text: args.text,
    },
  );
}

/** Free text. Only delivered inside the 24h window; outside it Gupshup accepts it and the webhook reports it failed. */
export function sendText(args: SendTextArgs): Promise<SendResult> {
  return send(
    GUPSHUP_MESSAGE_URL,
    { channel: "whatsapp", message: JSON.stringify({ type: "text", text: args.text }) },
    { ...args, messageType: "text", category: "service", text: args.text },
  );
}

type LogFields = CommonArgs & {
  messageType: string;
  templateId?: string;
  params?: string[];
  category?: WhatsAppCategory;
  text?: string;
};

async function send(
  url: string,
  payload: Record<string, string>,
  fields: LogFields,
): Promise<SendResult> {
  const destination = toWa(fields.phoneNumber);
  const source = process.env.GUPSHUP_SOURCE_NUMBER!;
  const base = {
    direction: "outbound" as const,
    phone: destination,
    source,
    destination,
    origin: fields.origin,
    category: fields.category,
    sentBy: fields.sentBy,
    messageType: fields.messageType,
    templateId: fields.templateId,
    params: fields.params,
    text: fields.text,
    userId: fields.userId,
    claimId: fields.claimId,
  };

  if (!allowedInThisEnv(destination, fields.origin)) {
    const error = `Not sent: ${destination} is not in WHATSAPP_TEST_PHONES (non-production)`;
    return { ok: false, message: null, error };
  }

  let res: Response;
  let body = "";
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        apikey: process.env.GUPSHUP_API_KEY!,
      },
      body: new URLSearchParams({
        source,
        destination,
        "src.name": process.env.GUPSHUP_APP_NAME!,
        ...payload,
      }).toString(),
    });
    body = await res.text();
  } catch (err) {
    const message = await logFailure(base, String(err));
    await touchConversation(fields, destination);
    return { ok: false, message, error: String(err) };
  }

  let data: { messageId?: string; status?: string; message?: string; details?: string } = {};
  try {
    data = JSON.parse(body);
  } catch {
    // Gupshup occasionally returns non-JSON on success — skip id capture.
  }

  if (!res.ok) {
    const error = `Gupshup ${res.status}: ${data.details ?? data.message ?? body}`;
    const message = await logFailure(base, error);
    await touchConversation(fields, destination);
    return { ok: false, message, error };
  }

  // Without an id the webhook can't update the row, so only log what we can follow.
  let message: IWhatsAppMessage | null = null;
  if (data.messageId) {
    message = await WhatsAppMessage.create({
      ...base,
      gsId: data.messageId,
      status: "enqueued",
      statusHistory: [{ status: "enqueued", at: new Date() }],
      raw: data,
    });
  }
  await touchConversation(fields, destination);
  return { ok: true, message, messageId: data.messageId };
}

async function touchConversation(fields: LogFields, destination: string) {
  if (!CONVERSATION_ORIGINS.has(fields.origin)) return;
  try {
    await recordOutbound({
      phone: destination,
      at: new Date(),
      preview: fields.text ?? `[template ${fields.templateId ?? ""}]`.trim(),
      userId: fields.userId,
    });
  } catch (err) {
    console.error("[whatsapp/send] conversation update failed", err);
  }
}

async function logFailure(
  base: Record<string, unknown>,
  error: string,
): Promise<IWhatsAppMessage | null> {
  try {
    return await WhatsAppMessage.create({
      ...base,
      status: "failed",
      errorReason: error.slice(0, 500),
      statusHistory: [{ status: "failed", at: new Date(), reason: error.slice(0, 500) }],
    });
  } catch {
    return null;
  }
}

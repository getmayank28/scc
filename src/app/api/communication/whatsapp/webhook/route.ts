import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/utils/dbConnet";
import WhatsAppMessage, {
  type WhatsAppMedia,
  type WhatsAppStatus,
} from "@/models/WhatsAppMessage";
import { toWa } from "@/lib/whatsapp/phone";
import {
  findUserIdByPhone,
  optKeyword,
  recordInbound,
  setOptOut,
} from "@/lib/whatsapp/conversation";
import { botEnabled, replyWithBot } from "@/lib/whatsapp/bot";
import { applyTemplateChange } from "@/lib/whatsapp/templates";
import { isSafeMediaUrl } from "@/types/whatsappInbox";

// Gupshup webhook receiver.
// Configure this URL in the Gupshup dashboard:
//   https://<host>/api/communication/whatsapp/webhook
// Authenticated by GUPSHUP_WEBHOOK_SECRET (see verifySecret for the rollout order).
//
// Inbound messages are stored and surfaced in the admin inbox
// (WhatsAppConversation). Nobody replies automatically unless
// WHATSAPP_BOT_ENABLED=true (see lib/whatsapp/bot.ts).

export const dynamic = "force-dynamic";

const KNOWN_STATUSES = new Set<WhatsAppStatus>([
  "enqueued",
  "sent",
  "delivered",
  "read",
  "failed",
  "received",
  "deleted",
  "other",
]);

const MEDIA_TYPES = new Set(["image", "video", "audio", "file", "sticker"]);

function normalizeStatus(value: unknown): WhatsAppStatus {
  if (typeof value !== "string") return "other";
  const v = value.toLowerCase();
  if (KNOWN_STATUSES.has(v as WhatsAppStatus)) return v as WhatsAppStatus;
  return "other";
}

function toDate(ts: unknown): Date | undefined {
  if (ts == null) return undefined;
  const n = typeof ts === "string" ? Number(ts) : (ts as number);
  if (!Number.isFinite(n)) return undefined;
  // Gupshup sends ms-epoch
  return new Date(n);
}

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);

// Text of a text message, the label of a tapped button / list item, or a media caption.
function extractText(inner: Record<string, unknown> | undefined): string | undefined {
  if (!inner) return undefined;
  return str(inner.text) ?? str(inner.title) ?? str(inner.caption);
}

function extractMedia(
  type: string | undefined,
  inner: Record<string, unknown> | undefined,
): WhatsAppMedia | undefined {
  if (!type || !MEDIA_TYPES.has(type) || !inner) return undefined;
  const url = str(inner.url);
  return {
    type,
    // The URL arrives in the webhook body, so keep it only if it's a real WhatsApp media link.
    url: isSafeMediaUrl(url) ? url : undefined,
    caption: str(inner.caption),
    contentType: str(inner.contentType),
  };
}

/**
 * The secret can come as a header or as `?secret=` on the callback URL
 * (simplest to set in the Gupshup dashboard). Roll out in this order:
 *   1) add `?secret=<value>` to the callback URL in Gupshup,
 *   2) set GUPSHUP_WEBHOOK_SECRET to the same value and redeploy.
 *
 * Production refuses every callback while the secret is unset (503, so
 * Gupshup retries once it's configured): an unauthenticated webhook lets
 * anyone forge inbound messages, including STOPs, into the admin inbox.
 * Other environments accept unsigned callbacks when it's unset.
 */
function verifySecret(req: NextRequest): "ok" | "unauthorized" | "not_configured" {
  const expected = process.env.GUPSHUP_WEBHOOK_SECRET;
  if (!expected) {
    if (process.env.VERCEL_ENV === "production") {
      console.error("[whatsapp-webhook] GUPSHUP_WEBHOOK_SECRET is not set: refusing callbacks in production");
      return "not_configured";
    }
    return "ok";
  }
  const provided =
    req.nextUrl.searchParams.get("secret") ??
    req.headers.get("x-gupshup-secret") ??
    req.headers.get("x-webhook-secret") ??
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!provided) return "unauthorized";
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b) ? "ok" : "unauthorized";
}

type GupshupPayload = {
  // Meta-style envelope Gupshup uses for template status / category events.
  object?: string;
  entry?: { changes?: { field?: string; value?: Record<string, unknown> }[] }[];
  app?: string;
  timestamp?: number | string;
  version?: number;
  type?: string; // "message-event" | "message" | "user-event" | ...
  payload?: {
    id?: string;
    gsId?: string;
    type?: string; // "sent" | "delivered" | "read" | "failed" | "text" | "image" | ...
    destination?: string;
    source?: string;
    payload?: Record<string, unknown>;
    sender?: { phone?: string; name?: string };
    context?: { id?: string; gsId?: string };
    reason?: string;
    code?: string | number;
  };
};

async function handleMessageEvent(body: GupshupPayload) {
  const p = body.payload ?? {};
  const gsId = p.gsId ?? p.id;
  if (!gsId) return;

  const status = normalizeStatus(p.type);
  const providerTimestamp = toDate(body.timestamp);
  // Gupshup nests error details inside payload.payload for failed events,
  // but older/other event shapes put them at payload.code / payload.reason.
  const inner = p.payload as Record<string, unknown> | undefined;
  const rawCode = inner?.code ?? p.code;
  const rawReason = inner?.reason ?? p.reason;
  const errorCode = rawCode != null ? String(rawCode) : undefined;
  const errorReason = typeof rawReason === "string" ? rawReason : undefined;

  const historyEntry = {
    status,
    at: providerTimestamp ?? new Date(),
    code: errorCode,
    reason: errorReason,
  };

  await WhatsAppMessage.findOneAndUpdate(
    { gsId },
    {
      // A status event can beat the sender's insert; this row is then completed by it.
      $setOnInsert: {
        gsId,
        direction: "outbound",
        destination: p.destination,
        source: p.source,
        ...(p.destination ? { phone: toWa(p.destination) } : {}),
      },
      $set: {
        status,
        errorCode,
        errorReason,
        providerTimestamp,
        raw: body,
      },
      $push: { statusHistory: historyEntry },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

/**
 * Template status / category changes (Meta can re-categorise or pause a
 * template after approval). Documented as a Meta-style envelope; a Gupshup
 * "template-event" with { id, status | category } is handled too, since the
 * docs aren't consistent. Unknown templates are ignored: the next sync adds them.
 */
async function handleTemplateEvent(body: GupshupPayload) {
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field && change.value) await applyTemplateChange(change.field, change.value);
    }
  }
  if (body.type === "template-event") {
    const p = (body.payload ?? {}) as Record<string, unknown>;
    const id = typeof p.id === "string" ? p.id : undefined;
    const category = p.new_category ?? p.category;
    if (id && typeof category === "string") {
      await applyTemplateChange("template_category_update", { gs_template_id: id, new_category: category });
    }
    if (id && typeof p.status === "string") {
      await applyTemplateChange("message_template_status_update", { gs_template_id: id, event: p.status });
    }
  }
}

async function handleInboundMessage(body: GupshupPayload) {
  const p = body.payload ?? {};
  const externalId = p.id ?? p.gsId;
  const senderPhone = p.sender?.phone ?? p.source;
  if (!senderPhone) return;

  const phone = toWa(senderPhone);
  const senderName = p.sender?.name;
  const inner = p.payload;
  const text = extractText(inner);
  const media = extractMedia(p.type, inner);
  const at = toDate(body.timestamp) ?? new Date();
  const userId = await findUserIdByPhone(phone);

  const doc = {
    externalId,
    direction: "inbound" as const,
    status: "received" as const,
    phone,
    source: p.destination, // business number (receiver)
    destination: p.destination,
    senderPhone,
    senderName,
    messageType: p.type,
    text,
    media,
    replyTo: p.context?.gsId ?? p.context?.id,
    userId,
    providerTimestamp: toDate(body.timestamp),
    statusHistory: [{ status: "received" as const, at }],
    raw: body,
  };

  // Gupshup retries deliveries (and we ask it to, by failing, when processing
  // breaks). Store each message id once; `processedAt` marks it fully handled,
  // so a retry after a half-finished attempt completes it instead of skipping it.
  let messageId;
  if (externalId) {
    const res = await WhatsAppMessage.findOneAndUpdate(
      { externalId, direction: "inbound" },
      { $setOnInsert: doc },
      { upsert: true, new: true, includeResultMetadata: true },
    );
    if (res.value?.processedAt) return;
    messageId = res.value?._id;
  } else {
    messageId = (await WhatsAppMessage.create(doc))._id;
  }

  await recordInbound({
    phone,
    at,
    preview: text ?? `[${p.type ?? "message"}]`,
    displayName: senderName,
    userId,
  });

  const keyword = optKeyword(text);
  if (keyword) await setOptOut(phone, keyword === "stop");

  await WhatsAppMessage.updateOne({ _id: messageId }, { $set: { processedAt: new Date() } });

  if (botEnabled() && !keyword) {
    await replyWithBot({ phone, text, senderName, userId });
  }
}

export async function POST(req: NextRequest) {
  const auth = verifySecret(req);
  if (auth === "not_configured") {
    return NextResponse.json({ message: "Webhook secret not configured" }, { status: 503 });
  }
  if (auth === "unauthorized") {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  let body: GupshupPayload;
  try {
    body = (await req.json()) as GupshupPayload;
  } catch {
    return NextResponse.json({ message: "Invalid JSON" }, { status: 400 });
  }

  try {
    await dbConnect();

    // Template status / category change; the raw event is still stored below for audit.
    if (body.type === "template-event" || Array.isArray(body.entry)) await handleTemplateEvent(body);

    switch (body.type) {
      case "message-event":
      case "msg-event":
        await handleMessageEvent(body);
        break;
      case "message":
        await handleInboundMessage(body);
        break;
      default:
        // user-event, template-event, billing-event, account-event, etc.
        // Persist minimally for audit without failing the ack.
        await WhatsAppMessage.create({
          direction: "outbound",
          status: "other",
          messageType: body.type ?? (Array.isArray(body.entry) ? "template-event" : "unknown"),
          providerTimestamp: toDate(body.timestamp),
          raw: body,
          statusHistory: [
            { status: "other", at: toDate(body.timestamp) ?? new Date() },
          ],
        });
        break;
    }
  } catch (error) {
    console.error("[whatsapp-webhook] error:", error);
    // A user's message or a delivery status we failed to store would be lost
    // for good on a 200, so ask Gupshup to retry; both handlers are safe to
    // repeat. Other event types are audit-only, so they're acked anyway.
    const retry = body.type === "message" || body.type === "message-event" || body.type === "msg-event";
    return NextResponse.json({ ok: false }, { status: retry ? 500 : 200 });
  }

  return NextResponse.json({ ok: true }, { status: 200 });
}

export async function GET() {
  // Gupshup sometimes pings via GET during setup verification.
  return NextResponse.json({ ok: true });
}

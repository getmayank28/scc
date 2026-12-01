/** Shapes shared by the admin WhatsApp inbox API (/api/admin/whatsapp/*) and its UI. */

export type InboxView = "unread" | "open" | "closed" | "all";

export interface InboxConversation {
  phone: string; // 91XXXXXXXXXX
  userId: string | null;
  displayName: string | null; // WhatsApp profile name
  userName: string | null; // FiSense account name
  lastInboundAt: string | null; // free text allowed until this + 24h
  lastMessageAt: string | null;
  lastMessagePreview: string;
  lastDirection: "inbound" | "outbound" | null;
  unreadCount: number;
  status: "open" | "waiting" | "closed";
  optedOut: boolean;
}

export interface InboxUser {
  id: string;
  name: string | null;
  email: string | null;
  phoneNumber: string | null;
  employmentType: string | null;
  salaryRange: string | null;
  informationConsent: boolean;
  promotionalConsent: boolean;
  signupSource: string | null;
  signupCampaign: string | null;
  createdAt: string | null;
}

export interface InboxConversationDetail {
  conversation: InboxConversation;
  /** False for a number that has never messaged us (no conversation row yet). */
  exists: boolean;
  notes: string;
  user: InboxUser | null;
  cards: { name: string; slug: string }[];
  claims: { cardName: string; status: string; amount: number; appliedAt: string | null }[];
}

export interface InboxMessage {
  id: string;
  direction: "inbound" | "outbound";
  status: string;
  text: string | null;
  messageType: string | null;
  templateId: string | null;
  origin: string | null;
  category: string | null;
  sentBy: string | null;
  media: { type: string; url?: string; caption?: string } | null;
  errorCode: string | null;
  errorReason: string | null;
  createdAt: string;
}

/** User fields a template {{n}} can be filled from. Resolvers live in lib/whatsapp/variables.ts. */
export const TEMPLATE_VARIABLES = [
  { key: "firstName", label: "First name", example: "Rahul" },
  { key: "fullName", label: "Full name", example: "Rahul Sharma" },
  { key: "latestCardName", label: "Latest card added", example: "HDFC Millennia" },
  { key: "cardCount", label: "Number of cards in wallet", example: "3" },
  { key: "employmentType", label: "Employment type", example: "Salaried" },
  { key: "claimCardName", label: "Latest festive claim: card", example: "Axis Flipkart" },
  { key: "claimAmount", label: "Latest festive claim: amount", example: "₹1,500" },
  { key: "claimStatus", label: "Latest festive claim: status", example: "Approved" },
] as const;

export type TemplateVariableKey = (typeof TEMPLATE_VARIABLES)[number]["key"];

export interface InboxTemplate {
  templateId: string;
  elementName: string;
  category: string;
  languageCode: string | null;
  status: string;
  body: string;
  paramCount: number;
  variables: string[]; // per {{n}}: a TemplateVariableKey or ""
  inGupshup: boolean;
  /** Why this template can't be sent from the admin yet, if it can't. */
  unsupportedReason: string | null;
  syncedAt: string;
}

export interface TemplatePreview {
  /** Per {{n}}: the value filled from the user's data, or null when there's nothing to fill it with. */
  params: (string | null)[];
  policy: { ok: true } | { ok: false; reason: string; message: string };
}

/** Body with {{n}} replaced; unfilled ones stay as {{n}}. */
export function renderTemplate(body: string, params: (string | null | undefined)[]): string {
  return body.replace(/\{\{(\d+)\}\}/g, (m, n) => {
    const v = params[Number(n) - 1];
    return v ? v : m;
  });
}

// Hosts WhatsApp media is served from (Gupshup's file manager, Meta's CDNs).
const MEDIA_HOSTS = ["gupshup.io", "whatsapp.net", "fbsbx.com", "fbcdn.net"];

/**
 * Only https links on WhatsApp/Gupshup media hosts are stored and shown.
 * Inbound webhooks carry the URL, so anything else is treated as forged.
 */
export function isSafeMediaUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      MEDIA_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`))
    );
  } catch {
    return false;
  }
}

export const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Milliseconds left to send free text, 0 when closed. */
export function windowLeftMs(lastInboundAt: string | null, now = Date.now()): number {
  if (!lastInboundAt) return 0;
  return Math.max(0, new Date(lastInboundAt).getTime() + SERVICE_WINDOW_MS - now);
}

import "server-only";
import WhatsAppTemplate, { type IWhatsAppTemplate } from "@/models/WhatsAppTemplate";
import type { InboxTemplate } from "@/types/whatsappInbox";

/**
 * Pulls the app's templates from Gupshup:
 *   GET https://api.gupshup.io/wa/app/{GUPSHUP_APP_ID}/template?pageNo=&pageSize=   (header: apikey)
 * → { status: "success", templates: [{ id, elementName, category, languageCode,
 *     status, templateType, buttonSupported, data, containerMeta (JSON string), ... }] }
 *
 * Kept current two ways, because Meta can re-categorise or pause a template
 * after approval:
 *   - Gupshup's template webhook (status / category events) → applyTemplateChange
 *   - a full re-sync before any template send when the last sync is > 24h old
 *     (ensureFreshTemplates), in case those events never reach us.
 */

const PAGE_SIZE = 100;
const MAX_PAGES = 20;
export const TEMPLATE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

type GupshupTemplate = {
  id?: string;
  elementName?: string;
  category?: string;
  languageCode?: string;
  status?: string;
  templateType?: string;
  buttonSupported?: string;
  data?: string;
  containerMeta?: string;
};

export class TemplateSyncError extends Error {}

/** Highest {{n}} in the text. */
export function countParams(text: string): number {
  let max = 0;
  for (const m of text.matchAll(/\{\{(\d+)\}\}/g)) max = Math.max(max, Number(m[1]));
  return max;
}

function parseMeta(t: GupshupTemplate): Record<string, unknown> | null {
  if (!t.containerMeta) return null;
  try {
    const meta = JSON.parse(t.containerMeta);
    return meta && typeof meta === "object" ? (meta as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * The body text. `containerMeta.data` is the body alone; `data` can have the
 * footer and buttons appended, so it's only the fallback.
 */
function bodyOf(t: GupshupTemplate, meta: Record<string, unknown> | null): string {
  if (typeof meta?.data === "string" && meta.data.trim()) return meta.data;
  return t.data ?? "";
}

// Button types that need a value at send time (or a different send API).
const PARAM_BUTTONS = new Set(["COPY_CODE", "OTP", "CATALOG", "MPM", "FLOW", "SPM"]);

/**
 * Why the admin sender can't send this template, or undefined if it can.
 * The sender only passes body {{n}} values (`template.params`); anything that
 * needs more (a media header via `message`, header or dynamic-URL button
 * values, carousel cards) would fail at Gupshup or send the wrong text.
 * Gupshup doesn't document the header/button layout of containerMeta, so
 * every signal is checked defensively.
 */
export function unsupportedReasonOf(
  t: GupshupTemplate,
  body: string,
  meta: Record<string, unknown> | null,
): string | undefined {
  const type = (t.templateType || "TEXT").toUpperCase();
  if (type !== "TEXT") return `${type.toLowerCase()} templates aren't supported yet`;

  const header = meta?.header;
  if (typeof header === "string" && /\{\{\d+\}\}/.test(header)) return "has a variable in the header";

  const buttons = Array.isArray(meta?.buttons) ? (meta.buttons as Record<string, unknown>[]) : [];
  for (const b of buttons) {
    const bType = String(b?.type ?? "").toUpperCase();
    if (PARAM_BUTTONS.has(bType)) return `has a ${bType.toLowerCase().replace(/_/g, " ")} button`;
    if (typeof b?.url === "string" && /\{\{\d+\}\}/.test(b.url)) return "has a link button with a variable";
  }

  // `data` may carry header/footer/buttons as text; a variable outside the body shows up there.
  if (t.data && countParams(t.data) > countParams(body)) return "has variables outside the body (header or button)";
  return undefined;
}

async function fetchAll(appId: string): Promise<GupshupTemplate[]> {
  const all: GupshupTemplate[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const url = `https://api.gupshup.io/wa/app/${encodeURIComponent(appId)}/template?pageNo=${page}&pageSize=${PAGE_SIZE}`;
    const res = await fetch(url, { headers: { apikey: process.env.GUPSHUP_API_KEY! }, cache: "no-store" });
    const text = await res.text();
    let data: { status?: string; templates?: GupshupTemplate[]; message?: string } = {};
    try {
      data = JSON.parse(text);
    } catch {
      /* handled below */
    }
    if (!res.ok || data.status !== "success" || !Array.isArray(data.templates)) {
      throw new TemplateSyncError(`Gupshup ${res.status}: ${data.message ?? text.slice(0, 200)}`);
    }
    all.push(...data.templates);
    if (data.templates.length < PAGE_SIZE) break;
  }
  return all;
}

export async function syncTemplates(): Promise<{ total: number; added: number; removed: number }> {
  const appId = process.env.GUPSHUP_APP_ID?.trim();
  if (!appId) throw new TemplateSyncError("GUPSHUP_APP_ID is not set. Find it in the Gupshup dashboard → your app.");

  const remote = (await fetchAll(appId)).filter((t) => t.id && t.elementName);
  const existing = new Map(
    (await WhatsAppTemplate.find({}, "templateId variables").lean<Pick<IWhatsAppTemplate, "templateId" | "variables">[]>())
      .map((t) => [t.templateId, t.variables ?? []]),
  );
  const now = new Date();
  let added = 0;

  for (const t of remote) {
    const meta = parseMeta(t);
    const body = bodyOf(t, meta);
    const paramCount = countParams(body);
    const unsupportedReason = unsupportedReasonOf(t, body, meta);
    const prev = existing.get(t.id!);
    if (!prev) added++;
    // Keep the admin's mapping; pad or trim it to the current number of params.
    const variables = Array.from({ length: paramCount }, (_, i) => prev?.[i] ?? "");
    await WhatsAppTemplate.updateOne(
      { templateId: t.id },
      {
        $set: {
          elementName: t.elementName,
          category: (t.category ?? "").toLowerCase(),
          languageCode: t.languageCode,
          status: (t.status ?? "").toUpperCase(),
          templateType: t.templateType,
          body,
          paramCount,
          variables,
          inGupshup: true,
          syncedAt: now,
          ...(unsupportedReason ? { unsupportedReason } : {}),
        },
        ...(unsupportedReason ? {} : { $unset: { unsupportedReason: "" } }),
      },
      { upsert: true },
    );
  }

  const seen = remote.map((t) => t.id!);
  const { modifiedCount: removed } = await WhatsAppTemplate.updateMany(
    { templateId: { $nin: seen }, inGupshup: true },
    { $set: { inGupshup: false, syncedAt: now } },
  );

  return { total: remote.length, added, removed };
}

/**
 * Re-sync when the newest sync is older than TEMPLATE_MAX_AGE_MS, so a send
 * never relies on a category or status that Meta may have changed since.
 * Returns an error message when a refresh was needed and failed.
 */
export async function ensureFreshTemplates(): Promise<{ ok: true } | { ok: false; message: string }> {
  const latest = await WhatsAppTemplate.findOne({}, "syncedAt").sort({ syncedAt: -1 }).lean<{ syncedAt: Date } | null>();
  // Nothing synced yet means nothing can be sent anyway; the send path says so.
  if (!latest || Date.now() - new Date(latest.syncedAt).getTime() < TEMPLATE_MAX_AGE_MS) return { ok: true };
  try {
    await syncTemplates();
    return { ok: true };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message: `Templates were last synced over a day ago and refreshing them from Gupshup failed (${reason}). Try Sync in WhatsApp → Templates.`,
    };
  }
}

/**
 * A template change pushed by Gupshup's webhook. Documented shape (Meta-style):
 *   { object: "whatsapp_business_account", gs_app_id, entry: [{ changes: [
 *       { field: "message_template_status_update", value: { gs_template_id, event: "APPROVED" | "REJECTED" | "DELETED" | "DISABLED" | …, reason } },
 *       { field: "template_category_update",       value: { gs_template_id, new_category: "MARKETING" | … } } ] }] }
 * Returns true if it changed a template we know.
 */
export async function applyTemplateChange(field: string, value: Record<string, unknown>): Promise<boolean> {
  const templateId = typeof value.gs_template_id === "string" ? value.gs_template_id : null;
  if (!templateId) return false;
  const now = new Date();

  if (field === "template_category_update" && typeof value.new_category === "string") {
    const res = await WhatsAppTemplate.updateOne(
      { templateId },
      { $set: { category: value.new_category.toLowerCase(), updatedFromWebhookAt: now } },
    );
    return res.modifiedCount > 0;
  }

  if (field === "message_template_status_update" && typeof value.event === "string") {
    const status = value.event.toUpperCase();
    const res = await WhatsAppTemplate.updateOne(
      { templateId },
      { $set: { status, updatedFromWebhookAt: now, ...(status === "DELETED" ? { inGupshup: false } : {}) } },
    );
    return res.modifiedCount > 0;
  }

  return false;
}

export type TemplateLean = Pick<
  IWhatsAppTemplate,
  | "templateId"
  | "elementName"
  | "category"
  | "languageCode"
  | "status"
  | "body"
  | "paramCount"
  | "variables"
  | "inGupshup"
  | "unsupportedReason"
  | "syncedAt"
>;

export function toInboxTemplate(t: TemplateLean): InboxTemplate {
  return {
    templateId: t.templateId,
    elementName: t.elementName,
    category: t.category,
    languageCode: t.languageCode ?? null,
    status: t.status,
    body: t.body,
    paramCount: t.paramCount,
    variables: t.variables ?? [],
    inGupshup: t.inGupshup,
    unsupportedReason: t.unsupportedReason ?? null,
    syncedAt: new Date(t.syncedAt).toISOString(),
  };
}

/** Templates an admin may send by hand: approved, still in Gupshup, marketing/utility, nothing unsupported. */
export function sendable(
  t: Pick<IWhatsAppTemplate, "status" | "inGupshup" | "category" | "unsupportedReason">,
): boolean {
  return (
    t.status === "APPROVED" &&
    t.inGupshup &&
    !t.unsupportedReason &&
    (t.category === "marketing" || t.category === "utility")
  );
}

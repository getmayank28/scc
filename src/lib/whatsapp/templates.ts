import "server-only";
import WhatsAppTemplate, { type IWhatsAppTemplate } from "@/models/WhatsAppTemplate";
import type { InboxTemplate } from "@/types/whatsappInbox";

/**
 * Pulls the app's templates from Gupshup:
 *   GET https://api.gupshup.io/wa/app/{GUPSHUP_APP_ID}/template?pageNo=&pageSize=   (header: apikey)
 * → { status: "success", templates: [{ id, elementName, category, languageCode,
 *     status, templateType, data, containerMeta (JSON string), ... }] }
 */

const PAGE_SIZE = 100;
const MAX_PAGES = 20;

type GupshupTemplate = {
  id?: string;
  elementName?: string;
  category?: string;
  languageCode?: string;
  status?: string;
  templateType?: string;
  data?: string;
  containerMeta?: string;
};

export class TemplateSyncError extends Error {}

/** Highest {{n}} in the body. */
export function countParams(body: string): number {
  let max = 0;
  for (const m of body.matchAll(/\{\{(\d+)\}\}/g)) max = Math.max(max, Number(m[1]));
  return max;
}

/**
 * The body text. `containerMeta.data` is the body alone; `data` can have the
 * footer and buttons appended, so it's only the fallback.
 */
function bodyOf(t: GupshupTemplate): string {
  if (t.containerMeta) {
    try {
      const meta = JSON.parse(t.containerMeta) as { data?: unknown };
      if (typeof meta.data === "string" && meta.data.trim()) return meta.data;
    } catch {
      /* not JSON: fall through */
    }
  }
  return t.data ?? "";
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
    const body = bodyOf(t);
    const paramCount = countParams(body);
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
        },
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
    syncedAt: new Date(t.syncedAt).toISOString(),
  };
}

/** Templates an admin may send by hand: approved, still in Gupshup, not OTP/authentication. */
export function sendable(t: Pick<IWhatsAppTemplate, "status" | "inGupshup" | "category">): boolean {
  return t.status === "APPROVED" && t.inGupshup && (t.category === "marketing" || t.category === "utility");
}
